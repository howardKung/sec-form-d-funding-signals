# US Startup Funding Leads — SEC Form D API (Crunchbase Alternative)

> 🟢 **Live Daily SEC Form D Startup Tracker ($0 Interactive Feed):** **[https://howardkung.github.io/sec-form-d-funding-signals/](https://howardkung.github.io/sec-form-d-funding-signals/)**  
> 🧭 **SignalStack RevOps OS Unified Hub (All 6 Zero-PII Signal APIs):** **[https://howardkung.github.io/signalstack-revops-os/](https://howardkung.github.io/signalstack-revops-os/)**  
> 🚀 **Production API & Webhooks on Apify Store:** **[apify.com/howardkung/sec-form-d-funding-signals](https://apify.com/howardkung/sec-form-d-funding-signals)** | 🛡️ **[AgentGuard Pro Kit ($49 Solo / $89 Agency)](https://howardk1.gumroad.com/l/agentguard-pro-kit)**

Extract **newly funded US operating startups** directly from official **US Securities and Exchange Commission (SEC EDGAR) Form D & Form D/A XML filings** — **30–90 days before** rounds appear in Crunchbase, PitchBook, or TechCrunch.

Built specifically for **Clay, Apollo, n8n, Make, AI SDR pipelines, RevOps, and B2B agencies** at **`$5 / 1,000` leads (`$0.005 / record`)** with **95%+ Clay/Apollo Disambiguation Keys**, **Pooled Investment Fund Noise Removal**, and **Zero-Charge Protection**.

👉 **See Today's Real Data ($0 Live Proof):** [Interactive Live Tracker ↗](https://howardkung.github.io/sec-form-d-funding-signals/) or [`LIVE_DAILY_SAMPLE.md`](./LIVE_DAILY_SAMPLE.md) *(auto-updated daily via GitHub Actions)*

---

## Why Revenue & GTM Teams Switch to This Crunchbase Alternative

1. **95%+ Clay & Apollo Match Rate (Disambiguation Composite Keys)**  
   Matching by company name alone fails on common names like *"Apex LLC"* or *"Vertex Holdings"*. Every record outputs the exact federal public composite keys Clay and Apollo need to resolve the true company & decision-maker:
   - `companyName` + `cleanBrandStem` (strips `Inc.`, `LLC`, `Corp.`, `Holdings`, `Labs`, `/DE`, etc.)
   - `hqCity` + `hqState` (`issuerStateOrCountry`)
   - `executives`: `[{ "name": "Anna Albright", "roles": ["Executive Officer", "Director"] }]` (from `<relatedPersonsList>`, controlled via `includeExecutives: true`)
   - `website`: **Honest `null`** — we **never blindly guess `.com`** so your Clay/Apollo enrichment waterfall never wastes credits on wrong domains.
   - **Privacy-Safe Contact Stripping**: Residential street addresses (`street1`, `street2`, `zipCode`, `relatedPersonAddress`), phone numbers, and signature blocks are stripped before output.
2. **30–90 Days Earlier Than Crunchbase & PitchBook**  
   Under SEC Regulation D, startups raising private capital (Rule 506(b) or 506(c)) must file Form D within **15 days after their first sale of securities** — capturing stealth & newly closed rounds months before PR announcements.
3. **Kills ~70% of SEC Form D Noise (`excludePooledInvestmentFunds: true`)**  
   Over two-thirds of daily SEC Form D filings are Hedge Funds, Private Equity Funds, Real Estate Syndications, and 3(c)(1)/3(c)(7) vehicles. Our XML parser inspects `<industryGroupType>`, `<investmentFundType>`, `<isPooledInvestmentFundType>`, and `3C` exemptions to automatically discard fund vehicles and isolate **real operating startups**.
4. **Killer Pricing: `$5 / 1,000` Leads + Zero-Charge Protection (`$0` on Empty Filters)**  
   Uses Apify Pay-Per-Event (`funding-signal-extracted`) on an ultra-light **256MB–512MB** Node.js engine. If your filter combination matches `0` startups, **you pay `$0.00`**.

---

## Output Example (Clay / Apollo Ready Schema)

```json
{
  "companyName": "AgnitioAI Technologies, Inc.",
  "cleanBrandStem": "AgnitioAI Technologies",
  "website": null,
  "hqCity": "San Francisco",
  "hqState": "CA",
  "issuerStateOrCountry": "CA",
  "cik": "0002167055",
  "entityType": "Corporation",
  "yearOfIncorporation": 2025,
  "jurisdictionOfInc": "DELAWARE",
  "industryGroupType": "Other Technology",
  "investmentFundType": null,
  "executives": [
    {
      "name": "Jane Doe",
      "roles": ["Executive Officer", "Director"]
    }
  ],
  "formType": "D",
  "isAmendment": false,
  "filingDate": "2026-11-25",
  "dateOfFirstSale": "2026-11-18",
  "accessionNumber": "0002167055-26-000001",
  "secFilingUrl": "https://www.sec.gov/Archives/edgar/data/2167055/000216705526000001/primary_doc.xml",
  "fundingMetrics": {
    "totalOfferingAmountUsd": 2000000,
    "totalAmountSoldUsd": 350000,
    "totalRemainingUsd": 1650000,
    "minimumInvestmentAcceptedUsd": 0,
    "totalNumberAlreadyInvested": 3,
    "hasNonAccreditedInvestors": false,
    "isIndefiniteOffering": false
  },
  "gtmSignals": {
    "inferredStage": "Pre-Seed / Seed",
    "isFreshFirstSale": true,
    "hasSalesCompensation": false,
    "federalExemptions": ["06b"]
  },
  "charged": true
}
```

---

## Input Parameters

| Parameter | Type | Default | Description |
| :--- | :---: | :---: | :--- |
| `daysBack` | `integer` | `7` | Lookback window in calendar days (`1`–`365`). |
| `maxResults` | `integer` | `25` | Max matching startup records to return (`prefill: 15` finishes in ~5–8s). |
| `minOfferingAmountUsd` | `integer` | `100000` | Minimum `totalOfferingAmountUsd` in USD. |
| `minAmountSoldUsd` | `integer` | `0` | Minimum `totalAmountSoldUsd` already closed in USD. |
| `excludePooledInvestmentFunds` | `boolean` | `true` | Automatically excludes Hedge, PE, VC, and 3(c)(1)/3(c)(7) pooled funds. |
| `industries` | `string[]` | `[]` | Optional industry filter, e.g. `["Technology", "Computers", "Biotechnology", "Health Care"]`. |
| `states` | `string[]` | `[]` | Optional 2-letter state/country filter, e.g. `["CA", "NY", "TX", "MA", "WA", "DE"]`. |
| `includeAmendments` | `boolean` | `true` | Include `D/A` amended filings alongside initial `D` filings. |
| `includeExecutives` | `boolean` | `true` | Extract public `name` + `roles` from `<relatedPersonsList>` (all addresses/phones stripped). |
| `searchQuery` | `string` | `""` | Optional keyword, company name, city, or CIK filter. |

---

## High-ROI GTM Signal Definitions

- **`cleanBrandStem` + `hqCity` + `hqState` + `executives`**: Feed directly into Clay's *"Find Company Domain"* / *"Enrich Person"* or Apollo's Organization Search API for 95%+ deterministic waterfall matching.
- **`gtmSignals.inferredStage`**: Deterministically classifies rounds into `Pre-Seed / Seed`, `Series A-B`, or `Growth / Late` based on offering size and incorporation age.
- **`gtmSignals.isFreshFirstSale`**: `true` when `dateOfFirstSale` occurred within the last 30 days — highest-urgency buying window when fresh capital just hit the bank account.
- **`gtmSignals.federalExemptions`**:
  - `06b` (Rule 506(b)): Classic institutional/angel private placement (no general solicitation).
  - `06c` (Rule 506(c)): General solicitation permitted — startup is actively marketing its raise publicly.
- **`gtmSignals.hasSalesCompensation`**: `true` if broker-dealer sales commissions or finder's fees are reported on the round.

---

## ⚡ Ready-to-Import n8n Automation Workflow (BYOK AI SDR + Value Gate)

Automate daily SEC Form D lead extraction, AI-personalized cold email openers, Google Sheets deduplicated CRM logging, and Slack alerts:

1. Download or copy [`examples/n8n-workflow.json`](./examples/n8n-workflow.json) from this repository.
2. In **n8n**, click **Workflows → Import from File** (or paste the JSON directly onto the canvas).
3. Configure native n8n credentials (**Header Auth** for Apify Bearer Token, **OpenAI**, **Google Sheets**, and **Slack**) — zero environment-variable hacks required!

---

## SEC EDGAR Fair Access & Data Handling

- **Data Source**: Public-domain US Federal filings via official SEC EDGAR (`efts.sec.gov` & `www.sec.gov/Archives/edgar/data`).
- **Rate Limiting**: Built-in serialized token-bucket rate limiter strictly enforces `<= 4 req/sec` (well below SEC EDGAR's `10 req/sec` Fair Access ceiling) with compliant `User-Agent` identification and exponential retry backoff.
- **Address & Contact Isolation**: Strictly strips `<street1>`, `<street2>`, `<zipCode>`, `<relatedPersonAddress>`, `<issuerPhoneNumber>`, `<signatureBlock>`, and `<salesCompensationList>` prior to output.
