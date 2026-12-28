# Career Site Jobs Scraper & Search — Greenhouse, Ashby, Lever, SmartRecruiters, Workable

**Search live job postings across 800+ company career sites by keyword — no company list required.** This career site jobs scraper turns public applicant tracking system (ATS) job boards into one searchable jobs index. Enable **Search All Boards** and filter by keywords, location, remote-only, minimum salary, department and posting date, or monitor new jobs with **Only New Jobs Since Last Run**.

It reads jobs straight from the public job-board APIs of **Greenhouse, Ashby, Lever (US & EU), SmartRecruiters and Workable**. There is no login, no headless browser and no proxy, so runs are fast and cheap. Every job is enriched with normalized salary, workplace type, seniority, tech/skill tags and B2B hiring-intent signals.

You can still target specific companies exactly as before: career board URLs, ats:slug shorthand, company domains (auto-discovery) and curated preset packs all keep working.

## What it does

- 🔎 **Keyword job search across 800+ career sites** — a built-in, verified index of company boards (Greenhouse, Ashby, Lever, SmartRecruiters, Workable), typically 140,000+ live jobs.
- 🎯 **Filters**: keywords (title/description/skills), exclude keywords, location, remote only, minimum salary, departments, posted within N days, only jobs with salary.
- 🆕 **Only new jobs since last run** — remembers seen job IDs in a named key-value store, perfect for scheduled daily monitoring and alerts.
- 🏢 **Company targeting (classic mode)** — ATS URLs, greenhouse:stripe style shorthand, company domains, preset packs (AI labs, devtools & SaaS, fintech, enterprise).
- 💰 **Normalized salaries** — min/max, currency, period, parsed from structured compensation or the description.
- 📈 **Hiring signals** — AI/ML investment, enterprise GTM expansion, security/compliance, platform scaling, data analytics, leadership hiring, international expansion and more.
- 🤖 **AI-agent & MCP friendly** — clean JSON output, optional compact mode without full descriptions.

## How to search jobs across all career sites

1. Set **Search All Boards** to true.
2. Add **Keywords**, e.g. "data engineer".
3. Optionally set **Locations**, **Remote jobs only**, **Minimum salary**, **Departments**, **Posted within days**.
4. Raise **Max Total Jobs** (default 200) if you want more results.
5. Run and export JSON, CSV or Excel.

### Example input: remote machine learning jobs

```json
{
  "searchAllBoards": true,
  "keywords": ["machine learning", "ml engineer"],
  "remoteOnly": true,
  "maxJobsPerCompany": 0,
  "maxTotalJobs": 5000
}
```

### Example input: senior product manager jobs in London or Berlin, posted this week

```json
{
  "searchAllBoards": true,
  "keywords": ["product manager"],
  "locations": ["London", "Berlin"],
  "postedWithinDays": 7,
  "maxTotalJobs": 1000
}
```

### Example input: engineering jobs paying at least $180k

```json
{
  "searchAllBoards": true,
  "departments": ["Engineering"],
  "salaryMin": 180000,
  "maxTotalJobs": 2000
}
```

### Example input: daily monitor — only jobs new since the last run

```json
{
  "searchAllBoards": true,
  "keywords": ["security engineer"],
  "onlyNewSinceLastRun": true,
  "seenJobsStoreName": "security-engineer-monitor",
  "maxTotalJobs": 5000
}
```

Schedule this input daily. The first run returns all matching jobs; every later run returns only jobs that were not seen before.

### Example input: specific companies (classic mode, unchanged)

```json
{
  "targets": ["greenhouse:stripe", "ashby:linear", "https://jobs.lever.co/palantir", "vercel.com"],
  "presetPacks": ["ai-labs"],
  "keywords": ["engineer"],
  "maxJobsPerCompany": 50,
  "maxTotalJobs": 200
}
```

## Input

| Field | Type | Description |
|---|---|---|
| `searchAllBoards` | boolean | Search the built-in index of 800+ verified company career boards. |
| `keywords` | string[] | Keep jobs matching at least one keyword in title, description, department or skills. |
| `excludeKeywords` | string[] | Drop jobs containing any of these terms. |
| `locations` | string[] | Keep jobs whose location matches at least one term (e.g. "Remote", "Europe", "London"). |
| `remoteOnly` | boolean | Only remote-friendly postings. |
| `salaryMin` | integer | Minimum disclosed salary (top of range, annualized). Jobs without salary are dropped. |
| `departments` | string[] | Keep jobs whose department or team matches. |
| `postedWithinDays` | integer | Only jobs published/updated within the last N days. |
| `onlyNewSinceLastRun` | boolean | Only jobs not seen in previous runs using the same seen-jobs store. |
| `seenJobsStoreName` | string | Named key-value store for seen job IDs (default `ats-jobs-seen`). |
| `targets` | string[] | Company targets: ATS URLs, `ats:slug` shorthand, or domains. |
| `presetPacks` | string[] | Curated packs: ai-labs, devtools-saas, fintech, enterprise. |
| `seedAtsProviders` | string[] | In Search All Boards mode, limit to certain ATS platforms. |
| `seedCompanies` | string[] | In Search All Boards mode, limit to boards whose company name contains a term. |
| `maxSeedBoards` | integer | In Search All Boards mode, scan at most N boards (0 = all). |
| `hasSalaryOnly` | boolean | Only jobs with a disclosed salary. |
| `includeFullDescription` | boolean | Include full plain-text description (default true). |
| `maxJobsPerCompany` | integer | Cap matching jobs per company (default 50, 0 = unlimited). |
| `maxTotalJobs` | integer | Cap total jobs saved (default 200). |
| `concurrency` | integer | Parallel board requests, 1–25 (default 5; 15 in Search All Boards mode). |

If no targets, preset packs or Search All Boards are given, the Actor falls back to the AI labs preset (same as before).

## Output

Each dataset item is one job:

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

Every run also writes a `RUN_SUMMARY` record to the default key-value store: mode, boards scanned, successes/failures, jobs saved, jobs skipped as already seen, remote and salary counts, ATS breakdown, hiring-signal counts and duration.

## Pricing

Pay per event: **$0.0015 per job saved**, i.e. **$1.50 per 1,000 jobs**, plus a small Actor start fee ($0.00005 per GB of memory). Jobs that are filtered out, duplicates and failed board lookups are **never charged**. Use **Max Total Jobs** to control spend per run.

| Jobs saved | Price |
|---:|---:|
| 100 | $0.15 |
| 1,000 | $1.50 |
| 10,000 | $15.00 |

## Use cases

- **Job seekers & job boards**: search thousands of company career pages at once for roles like "data engineer remote".
- **Recruiters & sourcers**: find fresh openings by keyword, location and salary.
- **B2B sales & lead generation**: detect companies hiring for AI, security, sales or infrastructure roles as buying-intent signals.
- **Market & competitive intelligence**: track hiring velocity of competitors over time with only-new-jobs monitoring.

## Notes & limits

- The built-in index contains 800+ boards verified against public ATS APIs. Boards that disappear are skipped and reported in the run summary.
- SmartRecruiters boards are read from the public postings API (up to 100 postings per company).
- Salary filtering uses the posted currency as-is (most postings are in USD).
- Only public job postings are collected; no personal data.

## Data sources & attribution

The built-in board index was curated and re-verified from public ATS job-board endpoints, partly derived from the open [ATS job boards directory](https://github.com/storesignalhq/ats-job-boards) by storesignalhq (CC BY 4.0).
