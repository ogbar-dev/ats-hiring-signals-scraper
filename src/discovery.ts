import { log } from "apify";
import type { AtsProvider, CompanyTarget } from "./types.js";

function titleCase(slug: string): string {
  return slug
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export function parseDirectTarget(rawInput: string): CompanyTarget | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  // Format 1: shorthand "ats:slug"
  const shortMatch = trimmed.match(/^(greenhouse|lever|ashby|smartrecruiters|workable):([A-Za-z0-9._-]+)$/i);
  if (shortMatch) {
    const ats = shortMatch[1].toLowerCase() as AtsProvider;
    const slug = shortMatch[2];
    return { company: titleCase(slug), ats, slug, sourceInput: trimmed };
  }

  // Format 2: direct ATS URL
  const ghMatch = trimmed.match(/(?:job-)?boards\.greenhouse\.io\/(?:embed\/job_board\?for=)?([A-Za-z0-9._-]+)/i);
  if (ghMatch) {
    return { company: titleCase(ghMatch[1]), ats: "greenhouse", slug: ghMatch[1], sourceInput: trimmed };
  }

  const leverMatch = trimmed.match(/jobs\.(?:eu\.)?lever\.co\/([A-Za-z0-9._-]+)/i);
  if (leverMatch) {
    return { company: titleCase(leverMatch[1]), ats: "lever", slug: leverMatch[1], sourceInput: trimmed };
  }

  const ashbyMatch = trimmed.match(/jobs\.ashbyhq\.com\/([A-Za-z0-9._-]+)/i);
  if (ashbyMatch) {
    return { company: titleCase(ashbyMatch[1]), ats: "ashby", slug: ashbyMatch[1], sourceInput: trimmed };
  }

  const srMatch = trimmed.match(/(?:jobs|careers)\.smartrecruiters\.com\/([A-Za-z0-9._-]+)/i);
  if (srMatch) {
    return { company: titleCase(srMatch[1]), ats: "smartrecruiters", slug: srMatch[1], sourceInput: trimmed };
  }

  const workableMatch = trimmed.match(/apply\.workable\.com\/([A-Za-z0-9._-]+)/i);
  if (workableMatch) {
    return { company: titleCase(workableMatch[1]), ats: "workable", slug: workableMatch[1], sourceInput: trimmed };
  }

  return null;
}

async function probeAtsJobCount(ats: AtsProvider, slug: string): Promise<number> {
  let url: string;
  switch (ats) {
    case "greenhouse":
      url = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}/jobs`;
      break;
    case "ashby":
      url = `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(slug)}`;
      break;
    case "lever":
      url = `https://api.lever.co/v0/postings/${encodeURIComponent(slug)}?mode=json`;
      break;
    case "smartrecruiters":
      url = `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(slug)}/postings?limit=1`;
      break;
    case "workable":
      url = `https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(slug)}`;
      break;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "ApifyAtsHiringSignals/1.0 (+https://apify.com)" }
    });
    if (!res.ok) return 0;
    const data = (await res.json()) as Record<string, unknown>;
    if (Array.isArray(data)) return data.length;
    if (Array.isArray(data.jobs)) return data.jobs.length;
    if (typeof data.totalFound === "number") return data.totalFound;
    return 0;
  } catch {
    return 0;
  } finally {
    clearTimeout(timer);
  }
}

export async function discoverTargetFromDomainOrUrl(rawInput: string): Promise<CompanyTarget | null> {
  const direct = parseDirectTarget(rawInput);
  if (direct) return direct;

  let normalizedUrl = rawInput.trim();
  if (!/^https?:\/\//i.test(normalizedUrl)) {
    normalizedUrl = `https://${normalizedUrl}`;
  }

  let hostname: string;
  try {
    hostname = new URL(normalizedUrl).hostname.replace(/^www\./i, "");
  } catch {
    return null;
  }

  const baseSlug = hostname.split(".")[0]?.toLowerCase();
  if (!baseSlug || baseSlug.length < 2) return null;

  // Step 1: Probe the 4 fast, public ATS APIs in parallel and pick the active board with the most jobs
  const probeOrder: AtsProvider[] = ["greenhouse", "ashby", "lever", "smartrecruiters"];
  const probeResults = await Promise.all(
    probeOrder.map(async (ats) => ({ ats, count: await probeAtsJobCount(ats, baseSlug) }))
  );
  probeResults.sort((a, b) => b.count - a.count);
  const best = probeResults[0];
  if (best && best.count > 0) {
    log.info(`Auto-discovered ${best.ats}:${baseSlug} (${best.count} live jobs) from ${rawInput}`);
    return { company: titleCase(baseSlug), ats: best.ats, slug: baseSlug, sourceInput: rawInput };
  }

  // Step 2: Check /careers and /jobs HTML for embedded ATS links
  const careerUrls = [normalizedUrl, `https://${hostname}/careers`, `https://${hostname}/jobs`];
  for (const url of careerUrls) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        redirect: "follow",
        headers: { "User-Agent": "Mozilla/5.0 (compatible; ApifyAtsHiringSignals/1.0)" }
      });
      if (!res.ok) continue;
      const finalTarget = parseDirectTarget(res.url);
      if (finalTarget) {
        return { ...finalTarget, company: titleCase(baseSlug), sourceInput: rawInput };
      }
      const html = (await res.text()).slice(0, 150000);
      const patterns = [
        /https?:\/\/(?:job-)?boards\.greenhouse\.io\/[A-Za-z0-9._-]+/i,
        /https?:\/\/jobs\.ashbyhq\.com\/[A-Za-z0-9._-]+/i,
        /https?:\/\/jobs\.(?:eu\.)?lever\.co\/[A-Za-z0-9._-]+/i,
        /https?:\/\/(?:jobs|careers)\.smartrecruiters\.com\/[A-Za-z0-9._-]+/i,
        /https?:\/\/apply\.workable\.com\/[A-Za-z0-9._-]+/i
      ];
      for (const re of patterns) {
        const m = html.match(re);
        if (m) {
          const parsed = parseDirectTarget(m[0]);
          if (parsed) {
            log.info(`Auto-discovered ${parsed.ats}:${parsed.slug} from HTML at ${url}`);
            return { ...parsed, company: titleCase(baseSlug), sourceInput: rawInput };
          }
        }
      }
    } catch {
      // ignore and try next candidate URL
    } finally {
      clearTimeout(timer);
    }
  }

  log.warning(`Could not auto-discover supported ATS board for "${rawInput}"`);
  return null;
}
