import type { CompanyTarget, RawJob, WorkplaceType } from "../types.js";
import { fetchJsonWithRetry } from "./http.js";

interface WorkableJob {
  shortcode: string;
  title: string;
  department?: string;
  city?: string;
  state?: string;
  country?: string;
  telecommuting?: boolean;
  employment_type?: string;
  published_on?: string;
  url?: string;
  application_url?: string;
  description?: string;
}

interface WorkableResponse {
  jobs?: WorkableJob[];
}

export async function fetchWorkableJobs(target: CompanyTarget): Promise<RawJob[]> {
  const url = `https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(target.slug)}?details=true`;
  const data = await fetchJsonWithRetry<WorkableResponse>(url, 2, 15000);
  const jobs = data.jobs ?? [];

  return jobs.map((j) => {
    const location = [j.city, j.state, j.country].filter(Boolean).join(", ") || "Unspecified";
    const workplaceTypeHint: WorkplaceType = j.telecommuting ? "remote" : "unknown";
    const jobUrl = j.url || `https://apply.workable.com/${target.slug}/j/${j.shortcode}/`;

    return {
      jobId: j.shortcode,
      company: target.company,
      companySlug: target.slug,
      ats: "workable",
      title: j.title,
      department: j.department ?? null,
      team: null,
      location,
      additionalLocations: [],
      workplaceTypeHint,
      employmentType: j.employment_type ?? null,
      postedAt: j.published_on ? new Date(j.published_on).toISOString() : null,
      updatedAt: null,
      applyUrl: j.application_url || jobUrl,
      jobUrl,
      descriptionHtml: j.description
    };
  });
}
