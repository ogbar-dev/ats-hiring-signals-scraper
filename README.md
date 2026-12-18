# Multi-ATS Jobs & Hiring Signals Scraper

Extract structured, enriched job postings, normalized salaries, tech stacks, and B2B hiring intent signals directly from official public ATS career APIs — **Greenhouse, Ashby, Lever, SmartRecruiters, and Workable** — with **zero login, zero headless browser, and zero proxy costs**.

Built for **B2B GTM / RevOps teams**, **recruiters**, **job aggregators**, and **AI / MCP agents** that need fresh, structured career-site data in seconds.

---

## Why This Actor?

- **5 Official Public ATS APIs**: Queries Greenhouse, Ashby, Lever, SmartRecruiters, and Workable directly over JSON APIs (no fragile DOM scraping).
- **Automatic ATS Discovery from Plain Domains**: Pass `vercel.com` or `ramp.com` and the Actor automatically probes ATS endpoints (selecting the board with the highest active job count) and inspects `/careers` & `/jobs` pages if needed.
- **26+ Verified Preset Companies Built-In**: Start immediately with curated packs (`ai-labs`, `devtools-saas`, `fintech`, `enterprise`) covering Anthropic, OpenAI, Perplexity, Scale AI, Cohere, ElevenLabs, Stripe, Linear, Vercel, Cloudflare, Figma, Databricks, Notion, Supabase, Ramp, Plaid, Brex, Mercury, Coinbase, Wise, Palantir, and more.
- **Normalized Compensation**: Pulls native structured compensation from Ashby & Lever and extracts salary ranges (`salaryMin`, `salaryMax`, `salaryCurrency`, `salaryPeriod`) from Greenhouse/SmartRecruiters/Workable descriptions.
- **B2B Hiring Intent Signals**: Automatically tags postings with actionable buying/expansion signals (`ai_ml_investment`, `enterprise_gtm_expansion`, `security_compliance`, `platform_infra_scaling`, `data_analytics_scaling`, `executive_leadership`, `international_expansion`, `product_design_growth`).
- **AI & MCP Friendly**: Toggle `includeFullDescription: false` for compact, token-efficient payloads ready for Claude, Cursor, Clay, n8n, or Make workflows.

---

## Use Cases

1. **B2B Sales & GTM Intent (Clay / n8n / HubSpot)**: Monitor target accounts' career pages weekly to spot hiring surges in AI, Security/SOC 2, Enterprise Sales, or Platform Infrastructure.
2. **Tech Recruiting & Talent Sourcing**: Track remote or high-compensation engineering roles across top AI labs and SaaS companies with normalized salary & tech-stack filters.
3. **AI Agents & MCP Tools**: Plug directly into an AI agent workflow to answer "Which Series B+ fintechs are hiring remote Rust/Kubernetes engineers paying $200k+?"
4. **Competitive Intelligence**: Track competitors' hiring velocity by department, seniority, and geography via `RUN_SUMMARY` in the Key-Value Store.

---

## Input Example

```json
{
  "targets": [
    "greenhouse:anthropic",
    "ashby:linear",
    "lever:palantir",
    "smartrecruiters:Wise",
    "vercel.com",
    "ramp.com"
  ],
  "presetPacks": ["ai-labs"],
  "keywords": ["engineer", "ai"],
  "remoteOnly": false,
  "hasSalaryOnly": true,
  "postedWithinDays": 30,
  "includeFullDescription": false,
  "maxJobsPerCompany": 25,
  "maxTotalJobs": 200,
  "concurrency": 5
}
```

### Supported Target Formats

| Format | Example |
|---|---|
| Shorthand `ats:slug` | `greenhouse:stripe`, `ashby:linear`, `lever:palantir`, `smartrecruiters:Wise` |
| Direct ATS URL | `https://boards.greenhouse.io/anthropic`, `https://jobs.ashbyhq.com/openai` |
| Plain Company Domain | `vercel.com`, `ramp.com` (auto-discovers the active ATS board) |

---

## Output Example (Dataset Item)

```json
{
  "jobId": "8a976851-9bef-4b07-8d36-567fa9540aef",
  "company": "Perplexity",
  "companySlug": "perplexity",
  "ats": "ashby",
  "title": "Member of Technical Staff (AI Inference Engineer)",
  "department": "AI Research & Systems",
  "team": "AI Research & Systems",
  "location": "San Francisco",
  "additionalLocations": ["Palo Alto", "New York City"],
  "workplaceType": "unknown",
  "isRemote": false,
  "employmentType": "FullTime",
  "seniority": "staff",
  "salaryMin": 220000,
  "salaryMax": 485000,
  "salaryCurrency": "USD",
  "salaryPeriod": "year",
  "salaryRaw": "$220K - $485K",
  "skills": ["Python", "Rust", "Kubernetes", "PyTorch", "LLM / GenAI", "Machine Learning"],
  "hiringSignals": ["ai_ml_investment"],
  "postedAt": "2026-04-13T19:39:49.104+00:00",
  "updatedAt": null,
  "applyUrl": "https://jobs.ashbyhq.com/Perplexity/8a976851-9bef-4b07-8d36-567fa9540aef/application",
  "jobUrl": "https://jobs.ashbyhq.com/Perplexity/8a976851-9bef-4b07-8d36-567fa9540aef",
  "descriptionSnippet": "We build and run the inference engine behind every Perplexity query...",
  "scrapedAt": "2026-12-18T20:43:01.106Z"
}
```

Every run also writes a structured `RUN_SUMMARY` JSON object to the default Key-Value Store containing per-company counts, ATS breakdown, remote/salary totals, and aggregated hiring signals.

---

## Pricing (Pay-Per-Event)

- **Recommended Store Pricing**: **Pay-Per-Event (PPE)** — **$0.0015 per job saved** (`$1.50 / 1,000 jobs`), primary event: `job-result`.
- Duplicates, filtered-out jobs, and failed company lookups are **never charged**.
- Because the Actor uses lightweight native HTTP JSON fetches (no Playwright/Chrome, no residential proxies), compute cost per 1,000 jobs is fractions of a cent — delivering ~95%+ gross margin while undercutting competing ATS scrapers ($2–$7 / 1,000 jobs).

---

## Local Development & Deployment

```bash
npm install
npm run build
npm start
```

To publish to Apify Store once authenticated with Apify CLI:

```bash
npm i -g apify-cli
apify login
apify push
```
