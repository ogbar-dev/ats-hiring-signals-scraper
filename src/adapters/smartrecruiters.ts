import type { CompanyTarget, RawJob, WorkplaceType } from "../types.js";
import { fetchJsonWithRetry } from "./http.js";

interface SmartRecruitersPosting {
  id: string;
  name: string;
  releasedDate?: string;
  location?: {
    city?: string;
    region?: string;
    country?: string;
    remote?: boolean;
    hybrid?: boolean;
    fullLocation?: string;
  };
  department?: { label?: string };
  typeOfEmployment?: { label?: string };
  ref?: string;
}

interface SmartRecruitersListResponse {
  totalFound?: number;
  content?: SmartRecruitersPosting[];
}

interface SmartRecruitersDetailResponse {
  postingUrl?: string;
  applyUrl?: string;
  jobAd?: {
    sections?: {
      companyDescription?: { text?: string };
      jobDescription?: { text?: string };
      qualifications?: { text?: string };
      additionalInformation?: { text?: string };
    };
  };
}

export async function fetchSmartRecruitersJobs(
  target: CompanyTarget,
  maxItems = 100,
  includeDetails = true
): Promise<RawJob[]> {
  const limit = Math.min(Math.max(maxItems, 1), 100);
  const url = `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(target.slug)}/postings?limit=${limit}`;
  const data = await fetchJsonWithRetry<SmartRecruitersListResponse>(url);
  const postings = data.content ?? [];

  // Optionally fetch detail HTML for up to 25 postings concurrently in small batches
  const detailMap = new Map<string, SmartRecruitersDetailResponse>();
  if (includeDetails) {
    const toFetch = postings.slice(0, Math.min(postings.length, 25));
    for (let i = 0; i < toFetch.length; i += 5) {
      const batch = toFetch.slice(i, i + 5);
      const res = await Promise.all(
        batch.map(async (p) => {
          try {
            const detailUrl = `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(target.slug)}/postings/${encodeURIComponent(p.id)}`;
            const detail = await fetchJsonWithRetry<SmartRecruitersDetailResponse>(detailUrl, 1, 10000);
            return [p.id, detail] as const;
          } catch {
            return null;
          }
        })
      );
      for (const item of res) {
        if (item) detailMap.set(item[0], item[1]);
      }
    }
  }

  return postings.map((p) => {
    const loc = p.location;
    const locParts = [loc?.city, loc?.region, loc?.country?.toUpperCase()].filter(Boolean);
    const locationStr = loc?.fullLocation || locParts.join(", ") || "Unspecified";

    let workplaceTypeHint: WorkplaceType = "unknown";
    if (loc?.remote) workplaceTypeHint = "remote";
    else if (loc?.hybrid) workplaceTypeHint = "hybrid";

    const detail = detailMap.get(p.id);
    const sections = detail?.jobAd?.sections;
    const htmlParts = [
      sections?.jobDescription?.text,
      sections?.qualifications?.text,
      sections?.additionalInformation?.text
    ].filter(Boolean);

    const fallbackUrl = `https://jobs.smartrecruiters.com/${encodeURIComponent(target.slug)}/${encodeURIComponent(p.id)}`;
    const jobUrl = detail?.postingUrl || fallbackUrl;

    return {
      jobId: p.id,
      company: target.company,
      companySlug: target.slug,
      ats: "smartrecruiters",
      title: p.name,
      department: p.department?.label ?? null,
      team: null,
      location: locationStr,
      additionalLocations: [],
      workplaceTypeHint,
      employmentType: p.typeOfEmployment?.label ?? null,
      postedAt: p.releasedDate ?? null,
      updatedAt: null,
      applyUrl: detail?.applyUrl || jobUrl,
      jobUrl,
      descriptionHtml: htmlParts.length > 0 ? htmlParts.join("\n") : undefined
    };
  });
}
