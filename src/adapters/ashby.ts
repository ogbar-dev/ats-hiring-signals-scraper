import type { CompanyTarget, RawJob, SalaryInfo, WorkplaceType } from "../types.js";
import { fetchJsonWithRetry } from "./http.js";

interface AshbyCompensationComponent {
  compensationType?: string;
  interval?: string;
  currencyCode?: string;
  minValue?: number;
  maxValue?: number;
}

interface AshbyJob {
  id: string;
  title: string;
  department?: string;
  team?: string;
  location?: string;
  secondaryLocations?: { location?: string }[];
  employmentType?: string;
  isRemote?: boolean;
  workplaceType?: string;
  publishedAt?: string;
  jobUrl?: string;
  applyUrl?: string;
  descriptionHtml?: string;
  descriptionPlain?: string;
  compensation?: {
    compensationTierSummary?: string;
    scrapeableCompensationSalarySummary?: string;
    summaryComponents?: AshbyCompensationComponent[];
  };
}

interface AshbyResponse {
  jobs?: AshbyJob[];
}

function mapAshbyWorkplace(job: AshbyJob): WorkplaceType {
  const wt = (job.workplaceType ?? "").toLowerCase();
  if (wt === "remote" || job.isRemote === true) return "remote";
  if (wt === "hybrid") return "hybrid";
  if (wt === "onsite" || wt === "on-site") return "onsite";
  return "unknown";
}

function extractAshbySalary(job: AshbyJob): Partial<SalaryInfo> | undefined {
  const comp = job.compensation;
  if (!comp) return undefined;
  const salaryComp = (comp.summaryComponents ?? []).find(
    (c) => (c.compensationType ?? "").toLowerCase() === "salary" && (c.minValue || c.maxValue)
  );
  if (!salaryComp) return undefined;

  const interval = (salaryComp.interval ?? "").toLowerCase();
  const period: "year" | "month" | "hour" = interval.includes("hour")
    ? "hour"
    : interval.includes("month")
      ? "month"
      : "year";

  return {
    salaryMin: salaryComp.minValue ?? null,
    salaryMax: salaryComp.maxValue ?? null,
    salaryCurrency: salaryComp.currencyCode ?? "USD",
    salaryPeriod: period,
    salaryRaw: comp.scrapeableCompensationSalarySummary || comp.compensationTierSummary || null
  };
}

export async function fetchAshbyJobs(target: CompanyTarget): Promise<RawJob[]> {
  const url = `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(target.slug)}?includeCompensation=true`;
  const data = await fetchJsonWithRetry<AshbyResponse>(url);
  const jobs = data.jobs ?? [];

  return jobs.map((j) => {
    const primaryLocation = j.location || "Unspecified";
    const additionalLocations = (j.secondaryLocations ?? [])
      .map((s) => s.location || "")
      .filter((l) => Boolean(l) && l !== primaryLocation);

    const jobUrl = j.jobUrl || `https://jobs.ashbyhq.com/${target.slug}/${j.id}`;

    return {
      jobId: j.id,
      company: target.company,
      companySlug: target.slug,
      ats: "ashby",
      title: j.title,
      department: j.department ?? null,
      team: j.team ?? null,
      location: primaryLocation,
      additionalLocations,
      workplaceTypeHint: mapAshbyWorkplace(j),
      employmentType: j.employmentType ?? null,
      postedAt: j.publishedAt ?? null,
      updatedAt: null,
      applyUrl: j.applyUrl || jobUrl,
      jobUrl,
      descriptionPlain: j.descriptionPlain,
      descriptionHtml: j.descriptionHtml,
      nativeSalary: extractAshbySalary(j)
    };
  });
}
