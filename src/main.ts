import { Actor, log } from "apify";
import { fetchJobsForTarget } from "./adapters/index.js";
import { discoverTargetFromDomainOrUrl } from "./discovery.js";
import { enrichJob } from "./enrichment.js";
import { getPresetTargets } from "./presets.js";
import type { ActorInput, CompanyTarget, EnrichedJob } from "./types.js";

function matchesFilters(job: EnrichedJob, input: Required<Pick<
  ActorInput,
  "keywords" | "excludeKeywords" | "locations" | "departments" | "remoteOnly" | "hasSalaryOnly" | "postedWithinDays"
>>): boolean {
  const searchable = `${job.title} ${job.department ?? ""} ${job.team ?? ""} ${job.skills.join(" ")} ${job.descriptionText ?? job.descriptionSnippet}`.toLowerCase();

  if (input.keywords.length > 0) {
    const matched = input.keywords.some((kw) => searchable.includes(kw.toLowerCase()));
    if (!matched) return false;
  }

  if (input.excludeKeywords.length > 0) {
    const excluded = input.excludeKeywords.some((kw) => searchable.includes(kw.toLowerCase()));
    if (excluded) return false;
  }

  if (input.locations.length > 0) {
    const locHay = [job.location, ...job.additionalLocations].join(" ").toLowerCase();
    const matched = input.locations.some((l) => locHay.includes(l.toLowerCase()));
    if (!matched) return false;
  }

  if (input.departments.length > 0) {
    const deptHay = `${job.department ?? ""} ${job.team ?? ""}`.toLowerCase();
    const matched = input.departments.some((d) => deptHay.includes(d.toLowerCase()));
    if (!matched) return false;
  }

  if (input.remoteOnly && !job.isRemote) {
    return false;
  }

  if (input.hasSalaryOnly && job.salaryMin === null && job.salaryMax === null) {
    return false;
  }

  if (input.postedWithinDays > 0) {
    const dateStr = job.postedAt || job.updatedAt;
    if (!dateStr) return false;
    const ts = Date.parse(dateStr);
    if (!Number.isFinite(ts)) return false;
    const cutoff = Date.now() - input.postedWithinDays * 24 * 60 * 60 * 1000;
    if (ts < cutoff) return false;
  }

  return true;
}

await Actor.init();

try {
  const rawInput = (await Actor.getInput<ActorInput>()) ?? {};

  const input = {
    targets: (rawInput.targets ?? []).map((t) => t.trim()).filter(Boolean),
    presetPacks: rawInput.presetPacks ?? [],
    keywords: (rawInput.keywords ?? []).map((k) => k.trim()).filter(Boolean),
    excludeKeywords: (rawInput.excludeKeywords ?? []).map((k) => k.trim()).filter(Boolean),
    locations: (rawInput.locations ?? []).map((l) => l.trim()).filter(Boolean),
    departments: (rawInput.departments ?? []).map((d) => d.trim()).filter(Boolean),
    remoteOnly: Boolean(rawInput.remoteOnly),
    hasSalaryOnly: Boolean(rawInput.hasSalaryOnly),
    postedWithinDays: Math.max(0, Number(rawInput.postedWithinDays ?? 0)),
    includeFullDescription: rawInput.includeFullDescription ?? true,
    maxJobsPerCompany: Math.max(0, Number(rawInput.maxJobsPerCompany ?? 50)),
    maxTotalJobs: Math.max(1, Number(rawInput.maxTotalJobs ?? 200)),
    concurrency: Math.min(10, Math.max(1, Number(rawInput.concurrency ?? 5)))
  };

  // Fallback to ai-labs preset if user provided neither targets nor presetPacks
  if (input.targets.length === 0 && input.presetPacks.length === 0) {
    log.info("No targets or presetPacks provided; defaulting to presetPacks=['ai-labs'].");
    input.presetPacks = ["ai-labs"];
  }

  // 1. Resolve all targets (custom + preset packs), deduplicating by ats:slug
  const discoveredTargets = await Promise.all(
    input.targets.map((t) => discoverTargetFromDomainOrUrl(t))
  );
  const presetTargets = getPresetTargets(input.presetPacks);

  const uniqueTargetsMap = new Map<string, CompanyTarget>();
  for (const target of [...discoveredTargets, ...presetTargets]) {
    if (!target) continue;
    const key = `${target.ats}:${target.slug.toLowerCase()}`;
    if (!uniqueTargetsMap.has(key)) {
      uniqueTargetsMap.set(key, target);
    }
  }
  const targets = Array.from(uniqueTargetsMap.values());

  if (targets.length === 0) {
    log.warning("No valid ATS targets could be resolved. Check your input targets.");
    await Actor.setValue("RUN_SUMMARY", {
      status: "no_targets",
      totalJobsSaved: 0,
      companiesProcessed: 0
    });
    await Actor.exit();
  }

  log.info(`Starting Multi-ATS Jobs & Hiring Signals extraction across ${targets.length} companies (concurrency=${input.concurrency}, maxTotalJobs=${input.maxTotalJobs}).`);

  const seenJobKeys = new Set<string>();
  let totalSaved = 0;
  let limitReached = false;

  const companyStats: {
    company: string;
    ats: string;
    slug: string;
    fetched: number;
    matched: number;
    saved: number;
    error?: string;
  }[] = [];

  const signalCounts: Record<string, number> = {};
  const atsCounts: Record<string, number> = {};
  let jobsWithSalary = 0;
  let remoteJobs = 0;

  // Worker pool with bounded concurrency
  let cursor = 0;
  async function worker() {
    while (cursor < targets.length && !limitReached) {
      const idx = cursor++;
      const target = targets[idx];
      try {
        const rawJobs = await fetchJobsForTarget(target, {
          maxJobsPerCompany: input.maxJobsPerCompany,
          includeFullDescription: input.includeFullDescription
        });

        let matchedCount = 0;
        const toPush: EnrichedJob[] = [];

        for (const raw of rawJobs) {
          if (limitReached) break;
          const jobKey = `${raw.ats}:${raw.companySlug.toLowerCase()}:${raw.jobId}`;
          if (seenJobKeys.has(jobKey)) continue;

          const enriched = enrichJob(raw, input.includeFullDescription);
          if (!matchesFilters(enriched, input)) continue;

          matchedCount++;
          seenJobKeys.add(jobKey);

          if (input.maxJobsPerCompany > 0 && toPush.length >= input.maxJobsPerCompany) {
            break;
          }

          if (totalSaved + toPush.length >= input.maxTotalJobs) {
            limitReached = true;
            break;
          }

          toPush.push(enriched);
        }

        if (toPush.length > 0) {
          // Charge Pay-Per-Event ('job-result') atomically with Dataset push (no-op in non-PPE/local mode)
          const chargeResult = await Actor.pushData(toPush, "job-result");
          totalSaved += toPush.length;

          for (const item of toPush) {
            atsCounts[item.ats] = (atsCounts[item.ats] ?? 0) + 1;
            if (item.salaryMin !== null || item.salaryMax !== null) jobsWithSalary++;
            if (item.isRemote) remoteJobs++;
            for (const sig of item.hiringSignals) {
              signalCounts[sig] = (signalCounts[sig] ?? 0) + 1;
            }
          }

          if (chargeResult?.eventChargeLimitReached) {
            log.info("Pay-Per-Event user spending limit reached; stopping gracefully.");
            limitReached = true;
          }
        }

        companyStats.push({
          company: target.company,
          ats: target.ats,
          slug: target.slug,
          fetched: rawJobs.length,
          matched: matchedCount,
          saved: toPush.length
        });

        log.info(
          `[${target.ats}] ${target.company}: fetched=${rawJobs.length}, matched=${matchedCount}, saved=${toPush.length} (total=${totalSaved})`
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        log.warning(`[${target.ats}] ${target.company} (${target.slug}) failed: ${msg}`);
        companyStats.push({
          company: target.company,
          ats: target.ats,
          slug: target.slug,
          fetched: 0,
          matched: 0,
          saved: 0,
          error: msg
        });
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(input.concurrency, targets.length) }, () => worker())
  );

  const summary = {
    status: "completed",
    companiesTargeted: targets.length,
    companiesSucceeded: companyStats.filter((c) => !c.error).length,
    companiesFailed: companyStats.filter((c) => Boolean(c.error)).length,
    totalJobsSaved: totalSaved,
    remoteJobs,
    jobsWithSalary,
    atsBreakdown: atsCounts,
    hiringSignalsBreakdown: signalCounts,
    companies: companyStats,
    finishedAt: new Date().toISOString()
  };

  await Actor.setValue("RUN_SUMMARY", summary);
  log.info(`Done! Saved ${totalSaved} enriched jobs across ${summary.companiesSucceeded}/${targets.length} companies (withSalary=${jobsWithSalary}, remote=${remoteJobs}).`);
} finally {
  await Actor.exit();
}
