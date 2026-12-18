import type { CompanyTarget, RawJob } from "../types.js";
import { fetchJsonWithRetry } from "./http.js";

interface GreenhouseJob {
  id: number;
  title: string;
  absolute_url: string;
  updated_at?: string;
  first_published?: string;
  location?: { name?: string };
  departments?: { name?: string }[];
  offices?: { name?: string; location?: string }[];
  content?: string;
  metadata?: { name?: string; value?: unknown }[];
}

interface GreenhouseResponse {
  jobs?: GreenhouseJob[];
}

export async function fetchGreenhouseJobs(target: CompanyTarget): Promise<RawJob[]> {
  const url = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(target.slug)}/jobs?content=true`;
  const data = await fetchJsonWithRetry<GreenhouseResponse>(url);
  const jobs = data.jobs ?? [];

  return jobs.map((j) => {
    const dept = j.departments?.[0]?.name ?? null;
    const offices = (j.offices ?? [])
      .map((o) => o.name || o.location || "")
      .filter(Boolean);
    const primaryLocation = j.location?.name || offices[0] || "Unspecified";
    const additionalLocations = offices.filter((loc) => loc !== primaryLocation);

    let employmentType: string | null = null;
    if (Array.isArray(j.metadata)) {
      const emp = j.metadata.find((m) => /employment|type/i.test(m.name ?? "") && typeof m.value === "string");
      if (emp && typeof emp.value === "string") employmentType = emp.value;
    }

    return {
      jobId: String(j.id),
      company: target.company,
      companySlug: target.slug,
      ats: "greenhouse",
      title: j.title,
      department: dept,
      team: j.departments?.[1]?.name ?? null,
      location: primaryLocation,
      additionalLocations,
      employmentType,
      postedAt: j.first_published || j.updated_at || null,
      updatedAt: j.updated_at || null,
      applyUrl: j.absolute_url,
      jobUrl: j.absolute_url,
      descriptionHtml: j.content
    };
  });
}
