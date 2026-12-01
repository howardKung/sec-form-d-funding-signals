/**
 * End-to-End & Disambiguation Schema Audit Test Suite for `sec-form-d-funding-signals`.
 *
 * Validates:
 * 1. Apify Store `.actor/` schemas (`actor.json` 256MB-512MB, `input_schema.json`, `output_schema.json`, `dataset_schema.json`).
 * 2. Brand stem extraction (`extractCleanBrandStem`) & adversarial address/contact isolation XML test.
 * 3. Live US SEC EDGAR E2E extraction (real newly funded operating startups, pooled-fund exclusion,
 *    `hqCity`, `hqState`, `cleanBrandStem`, `executives`, `website: null`, <= 5 req/s rate compliance).
 * 4. Full Actor (`src/main.js`) subprocess E2E: Zero-Charge Protection (`chargedEvents === 0` on empty query) + live dataset verification.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

import {
  parseFormDXml,
  assertZeroPiiRecord,
  extractCleanBrandStem,
} from '../src/xmlParser.js';
import { collectStartupFundingSignals, matchesIndustryFilter } from '../src/collector.js';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

function scanJsonForForbiddenContacts(records) {
  const forbiddenKeys = [
    'phone',
    'street',
    'relatedperson',
    'signer',
    'signature',
    'zipcode',
    'postal',
    'email',
    'firstname',
    'lastname',
    'address',
  ];

  for (const rec of records) {
    assertZeroPiiRecord(rec);
    const jsonStr = JSON.stringify(rec);
    assert.equal(
      jsonStr.includes('@'),
      false,
      `Output JSON must NEVER contain '@' email character: ${jsonStr}`
    );

    const keyMatches = [...jsonStr.matchAll(/"([^"]+)":/g)].map((m) => m[1].toLowerCase());
    for (const k of keyMatches) {
      for (const bad of forbiddenKeys) {
        assert.equal(
          k.includes(bad),
          false,
          `Forbidden address/contact key "${k}" found in output record`
        );
      }
    }
  }
}

async function testActorSchemas() {
  console.log('1️⃣  Validating .actor/ schemas (256MB-512MB) & Dockerfile...');

  const actorJson = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, '.actor/actor.json'), 'utf8')
  );
  assert.equal(actorJson.actorSpecification, 1);
  assert.equal(actorJson.title, 'US Startup Funding Leads — SEC Form D API (Crunchbase Alternative)');
  assert.equal(actorJson.minMemoryMbytes, 256);
  assert.equal(actorJson.maxMemoryMbytes, 512);
  assert.equal(actorJson.input, './input_schema.json');
  assert.equal(actorJson.output, './output_schema.json');
  assert.equal(actorJson.storages?.dataset, './dataset_schema.json');
  assert.equal(actorJson.dockerfile, '../Dockerfile');

  const outputSchema = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, '.actor/output_schema.json'), 'utf8')
  );
  assert.equal(outputSchema.actorOutputSchemaVersion, 1);
  assert.equal(
    outputSchema.properties?.results?.template,
    '{{links.apiDefaultDatasetUrl}}/items?view=overview'
  );

  const inputSchema = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, '.actor/input_schema.json'), 'utf8')
  );
  const expectedProps = [
    'daysBack',
    'maxResults',
    'minOfferingAmountUsd',
    'minAmountSoldUsd',
    'excludePooledInvestmentFunds',
    'industries',
    'states',
    'includeAmendments',
    'includeExecutives',
    'searchQuery',
  ];
  for (const prop of expectedProps) {
    assert.ok(inputSchema.properties[prop], `Missing input property: ${prop}`);
  }
  assert.equal(inputSchema.properties.maxResults.default, 25);
  assert.equal(inputSchema.properties.maxResults.prefill, 15);
  assert.equal(inputSchema.properties.excludePooledInvestmentFunds.default, true);
  assert.equal(inputSchema.properties.includeExecutives.default, true);

  const datasetSchema = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, '.actor/dataset_schema.json'), 'utf8')
  );
  assert.ok(datasetSchema.views?.overview, 'Missing dataset overview view');
  for (const field of ['cleanBrandStem', 'hqCity', 'hqState', 'executives', 'website']) {
    assert.ok(
      datasetSchema.views.overview.transformation.fields.includes(field),
      `Dataset overview missing field: ${field}`
    );
  }

  const dockerfile = fs.readFileSync(path.join(ROOT_DIR, 'Dockerfile'), 'utf8');
  assert.ok(dockerfile.includes('FROM apify/actor-node:22'));

  console.log('   ✅ .actor/ schemas (256MB-512MB) & Dockerfile passed 100%!\n');
}

async function testDisambiguationAndAddressIsolationXmlParser() {
  console.log('2️⃣  Running Disambiguation Keys & Address Isolation XML Torture Test...');

  assert.equal(extractCleanBrandStem('Clema Inc.'), 'Clema');
  assert.equal(extractCleanBrandStem('Apex Labs, Inc.'), 'Apex');
  assert.equal(extractCleanBrandStem('Nova Holdings Corp.'), 'Nova');
  assert.equal(extractCleanBrandStem('Animas Corporation/DE'), 'Animas');
  assert.equal(extractCleanBrandStem('Holdings, LLC'), 'Holdings');

  const toxicXml = `<?xml version="1.0"?>
  <edgarSubmission>
    <submissionType>D</submissionType>
    <primaryIssuer>
      <cik>0001999888</cik>
      <entityName>HyperScale AI Corp ceo@hyperscale.io 415-555-0199</entityName>
      <issuerAddress>
        <street1>742 Evergreen Terrace Apt 4B</street1>
        <street2>Private Founder Residence</street2>
        <city>SAN FRANCISCO</city>
        <stateOrCountry>CA</stateOrCountry>
        <zipCode>94107</zipCode>
      </issuerAddress>
      <issuerPhoneNumber>(415) 555-0199</issuerPhoneNumber>
      <jurisdictionOfInc>DELAWARE</jurisdictionOfInc>
      <entityType>Corporation</entityType>
      <yearOfInc>
        <withinFiveYears>true</withinFiveYears>
        <value>2025</value>
      </yearOfInc>
    </primaryIssuer>
    <relatedPersonsList>
      <relatedPersonInfo>
        <relatedPersonName>
          <firstName>Jane</firstName>
          <lastName>FounderSecretName</lastName>
        </relatedPersonName>
        <relatedPersonAddress>
          <street1>123 Home Lane</street1>
          <city>Palo Alto</city>
          <stateOrCountry>CA</stateOrCountry>
          <zipCode>94301</zipCode>
        </relatedPersonAddress>
        <relatedPersonRelationshipList>
          <relationship>Executive Officer</relationship>
          <relationship>Director</relationship>
        </relatedPersonRelationshipList>
        <relationshipClarification>Home phone 650-555-0100</relationshipClarification>
      </relatedPersonInfo>
    </relatedPersonsList>
    <offeringData>
      <industryGroup>
        <industryGroupType>Other Technology</industryGroupType>
      </industryGroup>
      <federalExemptionsExclusions>
        <item>06c</item>
      </federalExemptionsExclusions>
      <typeOfFiling>
        <newOrAmendment><isAmendment>false</isAmendment></newOrAmendment>
        <dateOfFirstSale><value>2026-11-20</value></dateOfFirstSale>
      </typeOfFiling>
      <minimumInvestmentAccepted>25000</minimumInvestmentAccepted>
      <salesCompensationList>
        <recipient>
          <recipientName>John BrokerPerson</recipientName>
        </recipient>
      </salesCompensationList>
      <offeringSalesAmounts>
        <totalOfferingAmount>8000000</totalOfferingAmount>
        <totalAmountSold>6500000</totalAmountSold>
        <totalRemaining>1500000</totalRemaining>
        <clarificationOfResponse>Contact secret_cfo@hyperscale.io for details</clarificationOfResponse>
      </offeringSalesAmounts>
      <investors>
        <hasNonAccreditedInvestors>false</hasNonAccreditedInvestors>
        <totalNumberAlreadyInvested>14</totalNumberAlreadyInvested>
      </investors>
      <salesCommissionsFindersFees>
        <salesCommissions><dollarAmount>120000</dollarAmount></salesCommissions>
        <findersFees><dollarAmount>0</dollarAmount></findersFees>
      </salesCommissionsFindersFees>
      <signatureBlock>
        <signature>
          <issuerName>HyperScale AI Corp</issuerName>
          <signatureName>Jane FounderSecretName</signatureName>
          <nameOfSigner>Jane FounderSecretName</nameOfSigner>
          <signatureTitle>Chief Executive Officer</signatureTitle>
          <signatureDate>2026-11-25</signatureDate>
        </signature>
      </signatureBlock>
    </offeringData>
  </edgarSubmission>`;

  // 2A: Default includeExecutives = true
  const { record, isPooledInvestmentFund } = parseFormDXml(toxicXml, {
    filingDate: '2026-11-25',
    accessionNumber: '0001999888-26-000001',
    secFilingUrl: 'https://www.sec.gov/Archives/edgar/data/1999888/000199988826000001/primary_doc.xml',
    referenceDate: new Date('2026-11-26T00:00:00Z'),
  });

  assert.equal(isPooledInvestmentFund, false);
  assert.equal(record.hqCity, 'San Francisco');
  assert.equal(record.hqState, 'CA');
  assert.equal(record.issuerStateOrCountry, 'CA');
  assert.equal(record.cleanBrandStem, 'HyperScale AI');
  assert.equal(record.website, null);
  assert.deepEqual(record.executives, [
    {
      name: 'Jane FounderSecretName',
      roles: ['Executive Officer', 'Director'],
    },
  ]);
  assert.equal(record.gtmSignals.inferredStage, 'Series A-B');
  assert.equal(record.gtmSignals.isFreshFirstSale, true);
  assert.equal(record.gtmSignals.hasSalesCompensation, true);
  assert.deepEqual(record.gtmSignals.federalExemptions, ['06c']);

  const serialized = JSON.stringify(record);
  assert.equal(serialized.includes('Evergreen Terrace'), false);
  assert.equal(serialized.includes('Private Founder Residence'), false);
  assert.equal(serialized.includes('555-0199'), false);
  assert.equal(serialized.includes('555-0100'), false);
  assert.equal(serialized.includes('94107'), false);
  assert.equal(serialized.includes('123 Home Lane'), false);
  assert.equal(serialized.includes('Palo Alto'), false);
  assert.equal(serialized.includes('94301'), false);
  assert.equal(serialized.includes('BrokerPerson'), false);
  assert.equal(serialized.includes('@'), false);
  scanJsonForForbiddenContacts([record]);

  // 2B: includeExecutives = false
  const { record: noExecRecord } = parseFormDXml(toxicXml, {
    filingDate: '2026-11-25',
    accessionNumber: '0001999888-26-000001',
    includeExecutives: false,
    referenceDate: new Date('2026-11-26T00:00:00Z'),
  });
  assert.deepEqual(noExecRecord.executives, []);
  assert.equal(JSON.stringify(noExecRecord).includes('FounderSecretName'), false);

  assert.equal(matchesIndustryFilter('Other Technology', ['Technology']), true);
  assert.equal(matchesIndustryFilter('Other Health Care', ['Healthcare']), true);

  console.log('   ✅ Disambiguation keys & address isolation torture test passed 100%!\n');
}

async function testLiveSecEdgarExtraction() {
  console.log('3️⃣  Running Live US SEC EDGAR Form D Extraction (10 real startups)...');

  const t0 = Date.now();
  const { results, stats } = await collectStartupFundingSignals({
    daysBack: 14,
    maxResults: 10,
    minOfferingAmountUsd: 100000,
    minAmountSoldUsd: 0,
    excludePooledInvestmentFunds: true,
    includeAmendments: true,
    includeExecutives: true,
  });
  const elapsedSec = ((Date.now() - t0) / 1000).toFixed(2);

  console.log(
    `   📊 Live SEC Stats (${elapsedSec}s): EFTS Hits=${stats.totalEftsHits}, XMLs Inspected=${stats.xmlFetchedCount}, Pooled Funds Excluded=${stats.skippedPooledFundsCount}, Startups Extracted=${results.length}`
  );

  assert.ok(results.length >= 8, `Expected >= 8 real startups, got ${results.length}`);
  assert.ok(
    stats.skippedPooledFundsCount > 0,
    'Expected excludePooledInvestmentFunds=true to filter out >0 pooled investment funds'
  );

  const totalRequests = 1 + stats.xmlFetchedCount;
  const effectiveReqPerSec = totalRequests / ((Date.now() - t0) / 1000);
  assert.ok(
    effectiveReqPerSec <= 5.0,
    `Effective request rate ${effectiveReqPerSec.toFixed(2)} req/s exceeded 5 req/s cap`
  );

  let withCityCount = 0;
  let withExecCount = 0;

  for (const item of results) {
    assert.ok(item.companyName && item.companyName.length > 1);
    assert.ok(item.cleanBrandStem && item.cleanBrandStem.length > 1, `Missing cleanBrandStem for ${item.companyName}`);
    assert.equal(item.website, null, `website must be null (no blind guessing), got ${item.website}`);
    assert.equal(item.hqState, item.issuerStateOrCountry, 'hqState must match issuerStateOrCountry');
    assert.ok(Array.isArray(item.executives), 'executives must be an array');
    if (item.hqCity) withCityCount += 1;
    if (item.executives.length > 0) withExecCount += 1;

    assert.ok(/^\d{10}$/.test(item.cik), `Expected 10-digit CIK, got ${item.cik}`);
    assert.ok(item.industryGroupType, 'Missing industryGroupType');
    assert.notEqual(
      item.industryGroupType.toLowerCase(),
      'pooled investment fund',
      `Pooled investment fund leaked through filter: ${item.companyName}`
    );
    assert.equal(
      item.investmentFundType,
      null,
      `investmentFundType should be null for operating startup: ${item.companyName}`
    );
    assert.equal(
      item.gtmSignals.federalExemptions.some((ex) => /^3c/i.test(ex)),
      false,
      `3C exemption fund leaked through filter: ${item.companyName}`
    );
    assert.ok(['D', 'D/A'].includes(item.formType));
    assert.ok(item.secFilingUrl.startsWith('https://www.sec.gov/Archives/edgar/data/'));
    assert.ok(
      ['Pre-Seed / Seed', 'Series A-B', 'Growth / Late'].includes(
        item.gtmSignals.inferredStage
      )
    );
  }

  assert.ok(withCityCount >= 6, `Expected >= 6 startups with hqCity, got ${withCityCount}`);
  assert.ok(withExecCount >= 6, `Expected >= 6 startups with executives, got ${withExecCount}`);

  scanJsonForForbiddenContacts(results);

  console.log(`   📋 Disambiguation Coverage: hqCity=${withCityCount}/${results.length}, executives=${withExecCount}/${results.length}`);
  console.log('   📋 Sample Live Startups Extracted:');
  for (const s of results.slice(0, 5)) {
    const execPreview = s.executives
      .slice(0, 2)
      .map((e) => `${e.name} (${e.roles.join('/') || 'Officer'})`)
      .join(', ');
    console.log(
      `      - ${s.companyName} [Stem: ${s.cleanBrandStem}] (${s.hqCity || 'N/A'}, ${s.hqState}) | ${s.industryGroupType} | Offering=$${s.fundingMetrics.totalOfferingAmountUsd ?? 'Indefinite'} | Execs=[${execPreview}] | website=${s.website}`
    );
  }
  console.log('   ✅ Live SEC EDGAR extraction & disambiguation key verification passed!\n');

  return { results, stats, elapsedSec, effectiveReqPerSec };
}

async function runActorSubprocess(inputObj) {
  const tmpStorage = fs.mkdtempSync(path.join(os.tmpdir(), 'sec-form-d-test-'));
  const kvDir = path.join(tmpStorage, 'key_value_stores', 'default');
  fs.mkdirSync(kvDir, { recursive: true });
  fs.writeFileSync(path.join(kvDir, 'INPUT.json'), JSON.stringify(inputObj));

  try {
    const { stdout, stderr } = await execFileAsync('node', ['src/main.js'], {
      cwd: ROOT_DIR,
      env: {
        ...process.env,
        CRAWLEE_STORAGE_DIR: tmpStorage,
        APIFY_LOCAL_STORAGE_DIR: tmpStorage,
      },
      timeout: 60000,
    });

    const datasetDir = path.join(tmpStorage, 'datasets', 'default');
    let items = [];
    if (fs.existsSync(datasetDir)) {
      const files = fs
        .readdirSync(datasetDir)
        .filter((f) => f.endsWith('.json'))
        .sort();
      items = files.map((f) =>
        JSON.parse(fs.readFileSync(path.join(datasetDir, f), 'utf8'))
      );
    }

    return { stdout: `${stdout}\n${stderr}`, items };
  } finally {
    fs.rmSync(tmpStorage, { recursive: true, force: true });
  }
}

async function testZeroChargeAndActorMain() {
  console.log('4️⃣  Testing Actor Entrypoint (`src/main.js`) & Zero-Charge Protection...');

  const emptyRun = await runActorSubprocess({
    daysBack: 7,
    maxResults: 5,
    searchQuery: 'NonExistentMarsColonyStartupXYZ99999999',
  });
  assert.equal(emptyRun.items.length, 0, 'Expected 0 dataset items for non-matching query');
  assert.ok(
    emptyRun.stdout.includes('ChargedEvents=0'),
    `Expected ChargedEvents=0 in Actor log, got:\n${emptyRun.stdout}`
  );
  console.log('   ✅ Zero-Charge Protection verified (0 results -> ChargedEvents=0)!');

  const liveRun = await runActorSubprocess({
    daysBack: 14,
    maxResults: 3,
    minOfferingAmountUsd: 100000,
    excludePooledInvestmentFunds: true,
    includeExecutives: true,
  });
  assert.equal(liveRun.items.length, 3, `Expected 3 dataset items, got ${liveRun.items.length}`);
  assert.ok(liveRun.stdout.includes('ChargedEvents=3'));
  assert.ok(liveRun.items.every((i) => i.charged === true));
  assert.ok(liveRun.items.every((i) => 'hqCity' in i && 'hqState' in i && 'cleanBrandStem' in i && Array.isArray(i.executives) && i.website === null));
  scanJsonForForbiddenContacts(liveRun.items);
  console.log('   ✅ Full Actor `npm start` E2E run verified (ChargedEvents=3, Clay/Apollo keys present, Zero address leaks)!\n');
}

async function main() {
  console.log('====================================================================');
  console.log('🚀 SEC Form D Startup Funding Leads — E2E & Disambiguation Audit');
  console.log('====================================================================\n');

  await testActorSchemas();
  await testDisambiguationAndAddressIsolationXmlParser();
  await testLiveSecEdgarExtraction();
  await testZeroChargeAndActorMain();

  console.log('🎉 ALL TESTS PASSED 100% (Clay/Apollo Keys Verified, 0 Address/Phone Leaks, 0-Charge Protected)!');
}

main().catch((err) => {
  console.error('❌ Test Suite Failed:', err);
  process.exit(1);
});
