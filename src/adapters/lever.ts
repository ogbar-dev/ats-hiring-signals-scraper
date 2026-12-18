import type { CompanyTarget, RawJob, WorkplaceType } from "../types.js";
import { fetchJsonWithRetry } from "./http.js";

interface LeverPosting {
  id: string;
  text: string;
  hostedUrl: string;
  applyUrl?: string;
  createdAt?: number;
  workplaceType?: string;
  categories?: {
    commitment?: string;
    department?: string;
    location?: string;
    team?: string;
    allLocations?: string[];
  };
  salaryRange?: {
    currency?: string;
    interval?: string;
    min?: number;
    max?: number;
  };
  descriptionPlain?: string;
  description?: string;
  additionalPlain?: string;
  lists?: { text?: string; content?: string }[];
}

function mapLeverWorkplace(raw?: string): WorkplaceType {
  const v = (raw ?? "").toLowerCase();
  if (v.includes("remote")) return "remote";
  if (v.includes("hybrid")) return "hybrid";
  if (v.includes("on-site") || v.includes("onsite")) return "onsite";
  return "unknown";
}

function mapLeverInterval(raw?: string): "year" | "month" | "hour" | null {
  const v = (raw ?? "").toLowerCase();
  if (v.includes("year") || v.includes("annum")) return "year";
  if (v.includes("month")) return "month";
  if (v.includes("hour")) return "hour";
  return null;
}

export async function fetchLeverJobs(target: CompanyTarget): Promise<RawJob[]> {
  const url = `https://api.lever.co/v0/postings/${encodeURIComponent(target.slug)}?mode=json`;
  const postings = await fetchJsonWithRetry<LeverPosting[]>(url);
  if (!Array.isArray(postings)) return [];

  return postings.map((p) => {
    const primaryLocation = p.categories?.location || p.categories?.allLocations?.[0] || "Unspecified";
    const additionalLocations = (p.categories?.allLocations ?? []).filter((l) => l !== primaryLocation);
    const listText = (p.lists ?? [])
      .map((l) => `${l.text ?? ""}\n${(l.content ?? "").replace(/<[^>]+>/g, " ")}`)
      .join("\n\n");
    const combinedPlain = [p.descriptionPlain, listText, p.additionalPlain].filter(Boolean).join("\n\n");

    const sr = p.salaryRange;
    const nativeSalary =
      sr && (sr.min || sr.max)
        ? {
            salaryMin: sr.min ?? null,
            salaryMax: sr.max ?? null,
            salaryCurrency: sr.currency ?? "USD",
            salaryPeriod: mapLeverInterval(sr.interval) ?? "year",
            salaryRaw: `${sr.currency ?? "USD"} ${sr.min ?? ""} - ${sr.max ?? ""} / ${sr.interval ?? "year"}`.trim()
          }
        : undefined;

    return {
      jobId: p.id,
      company: target.company,
      companySlug: target.slug,
      ats: "lever",
      title: p.text,
      department: p.categories?.department ?? null,
      team: p.categories?.team ?? null,
      location: primaryLocation,
      additionalLocations,
      workplaceTypeHint: mapLeverWorkplace(p.workplaceType),
      employmentType: p.categories?.commitment ?? null,
      postedAt: p.createdAt ? new Date(p.createdAt).toISOString() : null,
      updatedAt: null,
      applyUrl: p.applyUrl || p.hostedUrl,
      jobUrl: p.hostedUrl,
      descriptionPlain: combinedPlain || undefined,
      descriptionHtml: p.description,
      nativeSalary
    };
  });
}
