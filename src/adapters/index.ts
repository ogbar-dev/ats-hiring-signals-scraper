import type { CompanyTarget, RawJob } from "../types.js";
import { fetchAshbyJobs } from "./ashby.js";
import { fetchGreenhouseJobs } from "./greenhouse.js";
import { fetchLeverJobs } from "./lever.js";
import { fetchSmartRecruitersJobs } from "./smartrecruiters.js";
import { fetchWorkableJobs } from "./workable.js";

export async function fetchJobsForTarget(
  target: CompanyTarget,
  options: { maxJobsPerCompany: number; includeFullDescription: boolean }
): Promise<RawJob[]> {
  switch (target.ats) {
    case "greenhouse":
      return fetchGreenhouseJobs(target);
    case "lever":
      return fetchLeverJobs(target);
    case "ashby":
      return fetchAshbyJobs(target);
    case "smartrecruiters":
      return fetchSmartRecruitersJobs(
        target,
        options.maxJobsPerCompany > 0 ? options.maxJobsPerCompany : 100,
        options.includeFullDescription
      );
    case "workable":
      return fetchWorkableJobs(target);
  }
}
