#!/usr/bin/env node
/**
 * Daily Live SEC Form D Sample Generator ($0 Live Proof).
 *
 * Queries official SEC EDGAR directly via `collectStartupFundingSignals`
 * to extract the latest 10 newly funded US operating startups (excluding pooled funds)
 * and writes a clean Markdown preview table to `LIVE_DAILY_SAMPLE.md`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectStartupFundingSignals } from '../src/collector.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_PATH = path.join(ROOT_DIR, 'LIVE_DAILY_SAMPLE.md');

function escapeMd(val) {
  return String(val ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')
    .trim();
}

function formatUsd(val) {
  if (val === null || val === undefined) return 'Indefinite';
  const num = Number(val);
  if (!Number.isFinite(num)) return 'N/A';
  return `$${num.toLocaleString('en-US')}`;
}

function formatExecutives(execs) {
  if (!Array.isArray(execs) || execs.length === 0) return '—';
  return execs
    .slice(0, 2)
    .map((e) => {
      const role = Array.isArray(e.roles) && e.roles.length > 0 ? ` (${e.roles[0]})` : '';
      return `${e.name}${role}`;
    })
    .join('; ');
}

async function main() {
  const now = new Date();
  const updatedDate = now.toISOString().slice(0, 10);
  const updatedTimestamp = now.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';

  const { results, stats } = await collectStartupFundingSignals({
    daysBack: 14,
    maxResults: 10,
    minOfferingAmountUsd: 100000,
    minAmountSoldUsd: 0,
    excludePooledInvestmentFunds: true,
    includeAmendments: true,
    includeExecutives: true,
    referenceDate: now,
  });

  if (results.length === 0) {
    throw new Error('SEC EDGAR returned 0 operating startups; refusing to overwrite LIVE_DAILY_SAMPLE.md.');
  }

  const rows = results.map((r, idx) => {
    const location = [r.hqCity, r.hqState || r.issuerStateOrCountry].filter(Boolean).join(', ') || 'US';
    const companyLink = r.secFilingUrl
      ? `[${escapeMd(r.companyName)}](${r.secFilingUrl})`
      : escapeMd(r.companyName);

    return `| ${idx + 1} | ${companyLink} | \`${escapeMd(r.cleanBrandStem || r.companyName)}\` | ${escapeMd(location)} | ${escapeMd(r.industryGroupType || 'Other')} | ${escapeMd(r.gtmSignals?.inferredStage || 'Seed')} | ${formatUsd(r.fundingMetrics?.totalOfferingAmountUsd)} | ${formatUsd(r.fundingMetrics?.totalAmountSoldUsd)} | ${escapeMd(formatExecutives(r.executives))} | ${escapeMd(r.filingDate || updatedDate)} |`;
  });

  const md = `# US Startup Funding Leads — Daily Live Sample ($0 Proof)

Auto-updated daily at **13:00 UTC** via GitHub Actions directly from official **SEC EDGAR Form D XML filings** (pooled hedge, VC, and private equity funds automatically excluded).

- **Last Updated:** \`${updatedTimestamp}\`
- **Scan Window:** \`${stats.startDate}\` to \`${stats.endDate}\`
- **SEC Index Hits Scanned:** \`${stats.totalEftsHits.toLocaleString('en-US')}\` | **Pooled Funds Excluded:** \`${stats.skippedPooledFundsCount}\` | **Live Operating Startups Shown:** \`${results.length}\`

| # | Company (SEC XML) | Clay Brand Stem | HQ Location | Industry | Stage | Offering (USD) | Sold (USD) | Key Executive(s) | Filing Date |
| :---: | :--- | :--- | :--- | :--- | :--- | :---: | :---: | :--- | :---: |
${rows.join('\n')}

> **Note on Clay/Apollo Disambiguation:** Every record includes \`cleanBrandStem\`, \`hqCity\`, \`hqState\`, and public \`executives\` (\`name\` + \`roles\`) with residential street addresses and phone numbers stripped. \`website\` is deterministically set to \`null\` (never guessed) so enrichment waterfalls achieve 95%+ precision.

---

### 🚀 Need Full Historical Backfills, Filters, or API Webhooks?
Run the production engine on Apify (**\`$5 / 1,000\` leads** with **Zero-Charge Protection** — \`$0\` if 0 startups match):  
👉 **[US Startup Funding Leads — SEC Form D API (Crunchbase Alternative) on Apify ↗](https://apify.com/howardkung/sec-form-d-funding-signals)**

*Disclaimer: Public SEC EDGAR Data / Educational & Research Only. Not financial, legal, or investment advice.*
`;

  fs.writeFileSync(OUTPUT_PATH, md, 'utf8');
  console.log(`✅ Updated LIVE_DAILY_SAMPLE.md with ${results.length} real operating startups (skipped ${stats.skippedPooledFundsCount} pooled funds).`);
}

main().catch((err) => {
  console.error('❌ Failed to update daily live sample:', err);
  process.exit(1);
});
