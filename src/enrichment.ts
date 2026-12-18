import type { EnrichedJob, RawJob, SalaryInfo, SeniorityLevel, WorkplaceType } from "./types.js";

const HTML_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
  "&ndash;": "-",
  "&mdash;": "-",
  "&rsquo;": "'",
  "&lsquo;": "'",
  "&rdquo;": '"',
  "&ldquo;": '"',
  "&bull;": "•"
};

export function htmlToPlainText(input?: string): string {
  if (!input) return "";
  let text = input
    .replace(/<\/(p|div|li|h[1-6]|tr|br)\s*>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ");

  text = text.replace(/&[a-zA-Z0-9#]+;/g, (entity) => {
    if (HTML_ENTITIES[entity]) return HTML_ENTITIES[entity];
    const numMatch = entity.match(/^&#(\d+);$/);
    if (numMatch) {
      const code = Number(numMatch[1]);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : " ";
    }
    const hexMatch = entity.match(/^&#x([0-9a-fA-F]+);$/);
    if (hexMatch) {
      const code = parseInt(hexMatch[1], 16);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : " ";
    }
    return " ";
  });

  // Decode double-encoded HTML if Greenhouse/Lever returned escaped tags
  if (/<(p|div|ul|li|h[1-6]|strong|br)\b/i.test(text)) {
    text = text
      .replace(/<\/(p|div|li|h[1-6]|tr|br)\s*>/gi, "\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, " ");
  }

  return text
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function detectWorkplaceType(
  location: string,
  title: string,
  description: string,
  hint?: WorkplaceType
): WorkplaceType {
  if (hint && hint !== "unknown") return hint;
  const locTitle = `${location} ${title}`.toLowerCase();
  if (/\bhybrid\b/.test(locTitle)) return "hybrid";
  if (/\b(remote|work from home|wfh|distributed|anywhere)\b/.test(locTitle)) return "remote";
  if (/\b(on-?site|in-?office|in-?person)\b/.test(locTitle)) return "onsite";

  const desc = description.slice(0, 2500).toLowerCase();
  if (/\b(fully remote|100% remote|remote-first|remote friendly|work remotely)\b/.test(desc)) return "remote";
  if (/\b(hybrid work|hybrid schedule|days? (?:a|per) week in (?:the )?office)\b/.test(desc)) return "hybrid";
  if (/\b(in-office|on-site role|onsite role)\b/.test(desc)) return "onsite";
  return "unknown";
}

export function detectSeniority(title: string): SeniorityLevel {
  const t = title.toLowerCase();
  if (/\b(chief|ceo|cto|cfo|coo|cmo|cpo|ciso|cro|c-level)\b/.test(t)) return "c-level";
  if (/\b(vp|vice president|svp|evp|avp)\b/.test(t)) return "vp";
  if (/\b(director|head of)\b/.test(t)) return "director";
  if (/\b(manager|mgr|engineering manager|product manager)\b/.test(t)) return "manager";
  if (/\b(principal|distinguished|fellow|staff|architect)\b/.test(t)) return "staff";
  if (/\b(lead|tech lead|team lead|founding)\b/.test(t)) return "lead";
  if (/\b(senior|sr\.?|iii|iv|l5|l6)\b/.test(t)) return "senior";
  if (/\b(intern|internship|co-op|apprentice|student)\b/.test(t)) return "intern";
  if (/\b(junior|jr\.?|entry[- ]level|associate|new grad|graduate|l3)\b/.test(t)) return "junior";
  if (/\b(mid[- ]level|ii|l4)\b/.test(t)) return "mid";
  return "unknown";
}

const CURRENCY_MAP: Record<string, string> = {
  "$": "USD",
  "US$": "USD",
  "USD": "USD",
  "€": "EUR",
  "EUR": "EUR",
  "£": "GBP",
  "GBP": "GBP",
  "CA$": "CAD",
  "CAD": "CAD",
  "A$": "AUD",
  "AUD": "AUD",
  "CHF": "CHF"
};

function parseAmount(numStr: string, hasK: boolean): number | null {
  const cleaned = numStr.replace(/,/g, "");
  const val = Number(cleaned);
  if (!Number.isFinite(val) || val <= 0) return null;
  return hasK ? Math.round(val * 1000) : Math.round(val);
}

export function extractSalary(text: string, native?: Partial<SalaryInfo>): SalaryInfo {
  if (native && (native.salaryMin || native.salaryMax)) {
    return {
      salaryMin: native.salaryMin ?? null,
      salaryMax: native.salaryMax ?? null,
      salaryCurrency: native.salaryCurrency ?? "USD",
      salaryPeriod: native.salaryPeriod ?? "year",
      salaryRaw: native.salaryRaw ?? null
    };
  }

  // Match salary ranges like "$180,000 - $240,000", "$150k - $200k USD", "€85,000 – €110,000", "$65 - $85 / hour"
  const rangeRegex =
    /(US\$|CA\$|A\$|USD|EUR|GBP|CAD|AUD|CHF|[$€£])\s*(\d{2,3}(?:,\d{3})+|\d{2,3}(?:\.\d)?)(k|K)?\s*(?:USD|EUR|GBP|CAD|AUD|CHF)?\s*(?:-|–|—|to)\s*(?:US\$|CA\$|A\$|USD|EUR|GBP|CAD|AUD|CHF|[$€£])?\s*(\d{2,3}(?:,\d{3})+|\d{2,3}(?:\.\d)?)(k|K)?\s*(USD|EUR|GBP|CAD|AUD|CHF)?(?:\s*(?:per|\/)\s*(year|yr|annum|month|mo|hour|hr))?/g;

  let match: RegExpExecArray | null;
  while ((match = rangeRegex.exec(text)) !== null) {
    const rawSymbol = match[1];
    const min = parseAmount(match[2], Boolean(match[3]));
    const max = parseAmount(match[4], Boolean(match[5]));
    const trailingCurr = match[6];
    const periodRaw = match[7]?.toLowerCase();

    if (!min || !max || min > max) continue;

    // Infer period and sanity-check bounds to exclude funding rounds / headcount
    let period: "year" | "month" | "hour" = "year";
    if (periodRaw === "hour" || periodRaw === "hr") {
      period = "hour";
      if (min < 15 || max > 500) continue;
    } else if (periodRaw === "month" || periodRaw === "mo") {
      period = "month";
      if (min < 1500 || max > 60000) continue;
    } else {
      if (min >= 20 && max <= 300 && !match[3] && !match[5]) {
        // Likely hourly if mentioned near "hour"
        const around = text.slice(Math.max(0, match.index - 40), match.index + match[0].length + 40).toLowerCase();
        if (/\b(hour|hourly|\/hr)\b/.test(around)) {
          period = "hour";
        } else {
          continue;
        }
      } else if (min < 25000 || max > 1200000) {
        continue;
      }
    }

    const currency = (trailingCurr && CURRENCY_MAP[trailingCurr]) || CURRENCY_MAP[rawSymbol] || "USD";
    return {
      salaryMin: min,
      salaryMax: max,
      salaryCurrency: currency,
      salaryPeriod: period,
      salaryRaw: match[0].trim()
    };
  }

  return {
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    salaryPeriod: null,
    salaryRaw: null
  };
}

const SKILL_PATTERNS: [string, RegExp][] = [
  ["Python", /\bpython\b/i],
  ["TypeScript", /\btypescript\b/i],
  ["JavaScript", /\bjavascript\b/i],
  ["Go", /\b(?:golang|go\s+(?:engineer|developer|services?|backend))\b/i],
  ["Rust", /\brust\b/i],
  ["Java", /\bjava\b(?!script)/i],
  ["C++", /\bc\+\+/i],
  ["SQL", /\bsql\b/i],
  ["React", /\breact(?:\.js|js)?\b/i],
  ["Next.js", /\bnext\.?js\b/i],
  ["Node.js", /\bnode\.?js\b/i],
  ["PostgreSQL", /\bpostgres(?:ql)?\b/i],
  ["Kubernetes", /\b(?:kubernetes|k8s)\b/i],
  ["Docker", /\bdocker\b/i],
  ["Terraform", /\bterraform\b/i],
  ["AWS", /\b(?:aws|amazon web services)\b/i],
  ["GCP", /\b(?:gcp|google cloud)\b/i],
  ["Azure", /\bazure\b/i],
  ["PyTorch", /\bpytorch\b/i],
  ["LLM / GenAI", /\b(?:llm|llms|large language model|generative ai|genai|foundation model)\b/i],
  ["AI Agents", /\b(?:ai agent|agentic|mcp|model context protocol|rag|retrieval[- ]augmented)\b/i],
  ["Machine Learning", /\b(?:machine learning|deep learning|reinforcement learning|rlhf)\b/i],
  ["Spark", /\b(?:apache spark|pyspark|databricks)\b/i],
  ["Snowflake", /\bsnowflake\b/i],
  ["Kafka", /\bkafka\b/i],
  ["GraphQL", /\bgraphql\b/i],
  ["Redis", /\bredis\b/i],
  ["Swift / iOS", /\b(?:swift|ios)\b/i],
  ["Kotlin / Android", /\b(?:kotlin|android)\b/i],
  ["Salesforce", /\bsalesforce\b/i],
  ["HubSpot", /\bhubspot\b/i],
  ["Figma", /\bfigma\b/i],
  ["SOC 2 / Compliance", /\b(?:soc\s?2|iso\s?27001|hipaa|gdpr|fedramp)\b/i]
];

export function extractSkills(text: string): string[] {
  const found: string[] = [];
  for (const [label, regex] of SKILL_PATTERNS) {
    if (regex.test(text)) found.push(label);
  }
  return found;
}

const SIGNAL_PATTERNS: [string, RegExp][] = [
  ["ai_ml_investment", /\b(ai engineer|machine learning|llm|genai|research scientist|research engineer|agentic|applied ai|mlops)\b/i],
  ["enterprise_gtm_expansion", /\b(enterprise account executive|enterprise sales|solutions architect|sales engineer|revops|revenue operations|partnerships|channel sales)\b/i],
  ["security_compliance", /\b(security engineer|appsec|infosec|ciso|trust & safety|compliance|privacy|soc 2|fedramp|grc)\b/i],
  ["platform_infra_scaling", /\b(site reliability|sre|infrastructure|platform engineer|distributed systems|kubernetes|devops|cloud architect)\b/i],
  ["data_analytics_scaling", /\b(data engineer|analytics engineer|data scientist|bi engineer|data platform)\b/i],
  ["product_design_growth", /\b(product manager|product designer|growth engineer|growth marketing|demand generation)\b/i],
  ["executive_leadership", /\b(vp of|vice president|chief |head of |director of )\b/i],
  ["international_expansion", /\b(emea|apac|latam|dach|international|localization|eu market)\b/i]
];

export function extractHiringSignals(title: string, department: string | null, location: string): string[] {
  const hay = `${title} ${department ?? ""} ${location}`;
  const signals: string[] = [];
  for (const [signal, regex] of SIGNAL_PATTERNS) {
    if (regex.test(hay)) signals.push(signal);
  }
  return signals;
}

export function enrichJob(raw: RawJob, includeFullDescription: boolean): EnrichedJob {
  const plain = raw.descriptionPlain
    ? raw.descriptionPlain.replace(/\u00a0/g, " ").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim()
    : htmlToPlainText(raw.descriptionHtml);

  const workplaceType = detectWorkplaceType(raw.location, raw.title, plain, raw.workplaceTypeHint);
  const salary = extractSalary(`${raw.title}\n${plain}`, raw.nativeSalary);
  const skills = extractSkills(`${raw.title}\n${plain}`);
  const hiringSignals = extractHiringSignals(raw.title, raw.department, raw.location);
  const seniority = detectSeniority(raw.title);

  const snippet = plain.length > 320 ? `${plain.slice(0, 317).trimEnd()}...` : plain;

  const job: EnrichedJob = {
    jobId: raw.jobId,
    company: raw.company,
    companySlug: raw.companySlug,
    ats: raw.ats,
    title: raw.title,
    department: raw.department,
    team: raw.team,
    location: (raw.location || "Unspecified").replace(/,\s*,/g, ",").replace(/\s+,/g, ",").trim(),
    additionalLocations: raw.additionalLocations,
    workplaceType,
    isRemote: workplaceType === "remote",
    employmentType: raw.employmentType,
    seniority,
    salaryMin: salary.salaryMin,
    salaryMax: salary.salaryMax,
    salaryCurrency: salary.salaryCurrency,
    salaryPeriod: salary.salaryPeriod,
    salaryRaw: salary.salaryRaw,
    skills,
    hiringSignals,
    postedAt: raw.postedAt,
    updatedAt: raw.updatedAt,
    applyUrl: raw.applyUrl,
    jobUrl: raw.jobUrl,
    descriptionSnippet: snippet,
    scrapedAt: new Date().toISOString()
  };

  if (includeFullDescription) {
    job.descriptionText = plain;
  }

  return job;
}
