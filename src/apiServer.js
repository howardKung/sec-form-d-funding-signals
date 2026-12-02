import http from 'node:http';
import { collectStartupFundingSignals } from './collector.js';

const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '0.0.0.0';
const CACHE_TTL_MS = Number(process.env.CACHE_TTL_MS || 15 * 60 * 1000);
const PROXY_SECRET = (process.env.ZYLA_PROXY_SECRET || '').trim();

const cache = new Map();

function clampInt(val, fallback, min, max) {
    const n = Number.parseInt(String(val ?? ''), 10);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
}

function parseBool(val, fallback) {
    if (val === undefined || val === null || val === '') return fallback;
    const s = String(val).trim().toLowerCase();
    if (s === 'true' || s === '1') return true;
    if (s === 'false' || s === '0') return false;
    return fallback;
}

function parseCsvList(val) {
    if (!val) return [];
    return String(val)
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
    const body = JSON.stringify(payload);
    res.writeHead(statusCode, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
        ...extraHeaders,
    });
    res.end(body);
}

function isAuthorized(req) {
    if (!PROXY_SECRET) return true;
    const zylaHeader = String(req.headers['x-zyla-secret'] || '').trim();
    const rapidHeader = String(req.headers['x-rapidapi-proxy-secret'] || '').trim();
    const authHeader = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    return zylaHeader === PROXY_SECRET || rapidHeader === PROXY_SECRET || authHeader === PROXY_SECRET;
}

export function createApiServer() {
    return http.createServer(async (req, res) => {
        const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

        if (req.method === 'GET' && url.pathname === '/health') {
            return sendJson(res, 200, {
                status: 'ok',
                service: 'sec-form-d-funding-signals-api',
                cacheEntries: cache.size,
                timestamp: new Date().toISOString(),
            });
        }

        if (req.method === 'GET' && url.pathname === '/v1/sec/form-d') {
            if (!isAuthorized(req)) {
                return sendJson(res, 401, { error: 'Unauthorized proxy secret' });
            }

            const params = {
                daysBack: clampInt(url.searchParams.get('daysBack'), 7, 1, 30),
                maxResults: clampInt(url.searchParams.get('maxResults'), 15, 1, 50),
                minOfferingAmountUsd: clampInt(url.searchParams.get('minOfferingAmountUsd'), 100000, 0, 1000000000),
                industries: parseCsvList(url.searchParams.get('industries')),
                states: parseCsvList(url.searchParams.get('states')).map((s) => s.toUpperCase()),
                excludePooledInvestmentFunds: parseBool(url.searchParams.get('excludePooledInvestmentFunds'), true),
                includeExecutives: parseBool(url.searchParams.get('includeExecutives'), true),
            };

            const cacheKey = JSON.stringify(params);
            const now = Date.now();
            const cached = cache.get(cacheKey);
            if (cached && cached.expiresAt > now) {
                return sendJson(res, 200, cached.payload, { 'X-Cache': 'HIT' });
            }

            try {
                const { results, stats } = await collectStartupFundingSignals(params);
                const payload = {
                    meta: {
                        source: 'SEC EDGAR Form D (US Federal Public Domain, 17 U.S.C. § 105)',
                        returnedCount: results.length,
                        params,
                        stats,
                        generatedAt: new Date().toISOString(),
                    },
                    data: results,
                };
                cache.set(cacheKey, { expiresAt: now + CACHE_TTL_MS, payload });
                if (cache.size > 100) {
                    const oldestKey = cache.keys().next().value;
                    cache.delete(oldestKey);
                }
                return sendJson(res, 200, payload, { 'X-Cache': 'MISS' });
            } catch (err) {
                return sendJson(res, 502, {
                    error: 'Upstream SEC EDGAR fetch failed',
                    detail: err?.message || String(err),
                });
            }
        }

        return sendJson(res, 404, {
            error: 'Not Found',
            endpoints: ['GET /health', 'GET /v1/sec/form-d'],
        });
    });
}

if (import.meta.url === `file://${process.argv[1]}`) {
    const server = createApiServer();
    server.listen(PORT, HOST, () => {
        console.log(`[sec-form-d-api] Listening on http://${HOST}:${PORT} (TTL=${CACHE_TTL_MS}ms)`);
    });
}
