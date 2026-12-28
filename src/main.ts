import { Actor, log } from "apify";
import { fetchJobsForTarget } from "./adapters/index.js";
import { discoverTargetFromDomainOrUrl } from "./discovery.js";
import { enrichJob } from "./enrichment.js";
import { getPresetTargets } from "./presets.js";
import { SEED_BOARDS } from "./data/seedBoards.js";
import type { ActorInput, AtsProvider, CompanyTarget, EnrichedJob } from "./types.js";

const DEFAULT_SEEN_STORE = "ats-jobs-seen";
const SEEN_RECORD_KEY = "SEEN_JOBS";
const SEEN_RETENTION_DAYS = 180;

interface FilterInput {
  keywords: string[];
  excludeKeywords: string[];
  locations: string[];
  departments: string[];
  remoteOnly: boolean;
  hasSalaryOnly: boolean;
  postedWithinDays: number;
  salaryMin: number;
}

function annualizedTopSalary(job: EnrichedJob): number | null {
  const top = job.salaryMax ?? job.salaryMin;
  if (top === null || top === undefined) return null;
  if (job.salaryPeriod === "hour") return top * 2080;
  if (job.salaryPeriod === "month") return top * 12;
  // Some boards publish hourly rates without a period; treat small numbers as hourly.
  if (!job.salaryPeriod && top < 1000) return top * 2080;
  return top;
}

function matchesFilters(job: EnrichedJob, input: FilterInput): boolean {
  const searchable = (job.title + " " + (job.department ?? "") + " " + (job.team ?? "") + " " + job.skills.join(" ") + " " + (job.descriptionText ?? job.descriptionSnippet)).toLowerCase();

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
    const deptHay = ((job.department ?? "") + " " + (job.team ?? "")).toLowerCase();
    const matched = input.departments.some((d) => deptHay.includes(d.toLowerCase()));
    if (!matched) return false;
  }

  if (input.remoteOnly && !job.isRemote) {
    return false;
  }

  if (input.hasSalaryOnly && job.salaryMin === null && job.salaryMax === null) {
    return false;
  }

  if (input.salaryMin > 0) {
    const top = annualizedTopSalary(job);
    if (top === null || top < input.salaryMin) return false;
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

function cleanList(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((x) => String(x).trim()).filter(Boolean);
}

function getSeedTargets(input: {
  seedAtsProviders: string[];
  seedCompanies: string[];
  maxSeedBoards: number;
}): CompanyTarget[] {
  const atsFilter = new Set(input.seedAtsProviders.map((a) => a.toLowerCase()));
  const companyFilter = input.seedCompanies.map((c) => c.toLowerCase());
  let boards = SEED_BOARDS.filter((b) => atsFilter.size === 0 || atsFilter.has(b.ats));
  if (companyFilter.length > 0) {
    boards = boards.filter((b) => {
      const hay = (b.company + " " + b.slug).toLowerCase();
      return companyFilter.some((c) => hay.includes(c));
    });
  }
  if (input.maxSeedBoards > 0) boards = boards.slice(0, input.maxSeedBoards);
  return boards.map((b) => ({
    company: b.company,
    ats: b.ats as AtsProvider,
    slug: b.slug,
    eu: b.eu,
    sourceInput: "seed:all-boards"
  }));
}

interface SeenState {
  updatedAt: string;
  jobs: Record<string, string>; // jobKey -> ISO date first seen
}

await Actor.init();

try {
  const rawInput = (await Actor.getInput<ActorInput>()) ?? {};

  const searchAllBoards = Boolean(rawInput.searchAllBoards);
  const input = {
    targets: cleanList(rawInput.targets),
    presetPacks: rawInput.presetPacks ?? [],
    searchAllBoards,
    seedAtsProviders: cleanList(rawInput.seedAtsProviders),
    seedCompanies: cleanList(rawInput.seedCompanies),
    maxSeedBoards: Math.max(0, Number(rawInput.maxSeedBoards ?? 0)),
    keywords: cleanList(rawInput.keywords),
    excludeKeywords: cleanList(rawInput.excludeKeywords),
    locations: cleanList(rawInput.locations),
    departments: cleanList(rawInput.departments),
    remoteOnly: Boolean(rawInput.remoteOnly),
    hasSalaryOnly: Boolean(rawInput.hasSalaryOnly),
    salaryMin: Math.max(0, Number(rawInput.salaryMin ?? 0) || 0),
    postedWithinDays: Math.max(0, Number(rawInput.postedWithinDays ?? 0)),
    onlyNewSinceLastRun: Boolean(rawInput.onlyNewSinceLastRun),
    seenJobsStoreName: (rawInput.seenJobsStoreName ?? "").trim() || DEFAULT_SEEN_STORE,
    includeFullDescription: rawInput.includeFullDescription ?? true,
    maxJobsPerCompany: Math.max(0, Number(rawInput.maxJobsPerCompany ?? 50)),
    maxTotalJobs: Math.max(1, Number(rawInput.maxTotalJobs ?? 200)),
    // Search-all mode scans hundreds of boards, so use higher default parallelism there.
    concurrency: Math.min(
      25,
      Math.max(
        1,
        // The input schema prefill (5) counts as "not set"; search-all mode then defaults to 15 parallel boards.
        rawInput.concurrency === undefined || rawInput.concurrency === null || (searchAllBoards && Number(rawInput.concurrency) === 5)
          ? (searchAllBoards ? 15 : 5)
          : Number(rawInput.concurrency)
      )
    )
  };

  // Backward compatible fallback: if nothing is specified, use the ai-labs preset.
  if (input.targets.length === 0 && input.presetPacks.length === 0 && !input.searchAllBoards) {
    log.info("No targets, presetPacks or searchAllBoards provided; defaulting to presetPacks=['ai-labs'].");
    input.presetPacks = ["ai-labs"];
  }

  // 1. Resolve all targets (custom + preset packs + seed index), deduplicating by ats:slug
  const discoveredTargets = await Promise.all(
    input.targets.map((t) => discoverTargetFromDomainOrUrl(t))
  );
  const presetTargets = getPresetTargets(input.presetPacks);
  const seedTargets = input.searchAllBoards ? getSeedTargets(input) : [];
  if (input.searchAllBoards) {
    log.info("Search-all-boards mode: " + seedTargets.length + " boards from the built-in index of " + SEED_BOARDS.length + " verified boards.");
  }

  const uniqueTargetsMap = new Map<string, CompanyTarget>();
  for (const target of [...discoveredTargets, ...presetTargets, ...seedTargets]) {
    if (!target) continue;
    const key = target.ats + ":" + target.slug.toLowerCase();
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

  // 2. Load cross-run "seen jobs" state (always tracked so later runs can use onlyNewSinceLastRun)
  const startedAt = new Date();
  const today = startedAt.toISOString().slice(0, 10);
  let seenStore: Awaited<ReturnType<typeof Actor.openKeyValueStore>> | null = null;
  let previousSeen: Record<string, string> = {};
  try {
    seenStore = await Actor.openKeyValueStore(input.seenJobsStoreName);
    const state = await seenStore.getValue<SeenState>(SEEN_RECORD_KEY);
    if (state?.jobs) previousSeen = state.jobs;
    log.info("Seen-jobs state '" + input.seenJobsStoreName + "': " + Object.keys(previousSeen).length + " previously seen jobs" + (input.onlyNewSinceLastRun ? " (onlyNewSinceLastRun=ON)" : "") + ".");
  } catch (err) {
    log.warning("Could not open seen-jobs store '" + input.seenJobsStoreName + "': " + (err instanceof Error ? err.message : String(err)));
    if (input.onlyNewSinceLastRun) throw err;
  }
  const hadPreviousState = Object.keys(previousSeen).length > 0;
  const newlySeen: Record<string, string> = {};

  log.info("Starting Multi-ATS Jobs & Hiring Signals extraction across " + targets.length + " companies (concurrency=" + input.concurrency + ", maxTotalJobs=" + input.maxTotalJobs + ").");

  const seenJobKeys = new Set<string>();
  let totalSaved = 0;
  let reserved = 0;
  let skippedAlreadySeen = 0;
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
        const observedKeys: string[] = [];
        const deferredKeys = new Set<string>(); // matched but not saved because of limits -> keep "new" for next run

        for (const raw of rawJobs) {
          const jobKey = raw.ats + ":" + raw.companySlug.toLowerCase() + ":" + raw.jobId;
          if (seenJobKeys.has(jobKey)) continue;
          seenJobKeys.add(jobKey);
          observedKeys.push(jobKey);

          if (limitReached) {
            deferredKeys.add(jobKey);
            continue;
          }

          const enriched = enrichJob(raw, input.includeFullDescription);
          if (!matchesFilters(enriched, input)) continue;

          if (input.onlyNewSinceLastRun && previousSeen[jobKey]) {
            skippedAlreadySeen++;
            continue;
          }

          matchedCount++;

          if (input.maxJobsPerCompany > 0 && toPush.length >= input.maxJobsPerCompany) {
            deferredKeys.add(jobKey);
            continue;
          }

          if (reserved >= input.maxTotalJobs) {
            limitReached = true;
            deferredKeys.add(jobKey);
            continue;
          }

          reserved++;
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

        for (const k of observedKeys) {
          if (!deferredKeys.has(k) && !previousSeen[k]) newlySeen[k] = today;
        }

        companyStats.push({
          company: target.company,
          ats: target.ats,
          slug: target.slug,
          fetched: rawJobs.length,
          matched: matchedCount,
          saved: toPush.length
        });

        if (!input.searchAllBoards || companyStats.length % 50 === 0) {
          log.info(
            "[" + target.ats + "] " + target.company + ": fetched=" + rawJobs.length + ", matched=" + matchedCount + ", saved=" + toPush.length + " (total=" + totalSaved + ", boards done=" + companyStats.length + "/" + targets.length + ")"
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        log.warning("[" + target.ats + "] " + target.company + " (" + target.slug + ") failed: " + msg);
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

  // 3. Persist seen-jobs state (merge + prune entries older than retention window)
  let seenStateSize = Object.keys(previousSeen).length;
  if (seenStore) {
    try {
      const cutoff = new Date(startedAt.getTime() - SEEN_RETENTION_DAYS * 86400000).toISOString().slice(0, 10);
      const merged: Record<string, string> = {};
      for (const [k, v] of Object.entries(previousSeen)) {
        if (v >= cutoff) merged[k] = v;
      }
      Object.assign(merged, newlySeen);
      await seenStore.setValue(SEEN_RECORD_KEY, { updatedAt: new Date().toISOString(), jobs: merged } satisfies SeenState);
      seenStateSize = Object.keys(merged).length;
    } catch (err) {
      log.warning("Could not save seen-jobs state: " + (err instanceof Error ? err.message : String(err)));
    }
  }

  const summary = {
    status: "completed",
    mode: input.searchAllBoards ? "search-all-boards" : "targets",
    seedBoardsAvailable: SEED_BOARDS.length,
    companiesTargeted: targets.length,
    companiesSucceeded: companyStats.filter((c) => !c.error).length,
    companiesFailed: companyStats.filter((c) => Boolean(c.error)).length,
    totalJobsSaved: totalSaved,
    onlyNewSinceLastRun: input.onlyNewSinceLastRun,
    skippedAlreadySeen: input.onlyNewSinceLastRun ? skippedAlreadySeen : 0,
    hadPreviousSeenState: hadPreviousState,
    seenJobsStoreName: input.seenJobsStoreName,
    seenJobsTracked: seenStateSize,
    remoteJobs,
    jobsWithSalary,
    atsBreakdown: atsCounts,
    hiringSignalsBreakdown: signalCounts,
    companies: companyStats,
    durationSecs: Math.round((Date.now() - startedAt.getTime()) / 100) / 10,
    finishedAt: new Date().toISOString()
  };

  await Actor.setValue("RUN_SUMMARY", summary);
  log.info("Done! Saved " + totalSaved + " enriched jobs across " + summary.companiesSucceeded + "/" + targets.length + " companies (withSalary=" + jobsWithSalary + ", remote=" + remoteJobs + ", skippedAlreadySeen=" + summary.skippedAlreadySeen + ") in " + summary.durationSecs + "s.");
} finally {
  await Actor.exit();
}
