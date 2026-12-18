export type AtsProvider =
  | "greenhouse"
  | "lever"
  | "ashby"
  | "smartrecruiters"
  | "workable";

export type PresetPackId = "ai-labs" | "devtools-saas" | "fintech" | "enterprise";

export type WorkplaceType = "remote" | "hybrid" | "onsite" | "unknown";

export type SeniorityLevel =
  | "intern"
  | "junior"
  | "mid"
  | "senior"
  | "staff"
  | "lead"
  | "manager"
  | "director"
  | "vp"
  | "c-level"
  | "unknown";

export interface CompanyTarget {
  company: string;
  ats: AtsProvider;
  slug: string;
  sourceInput: string;
}

export interface ActorInput {
  targets?: string[];
  presetPacks?: PresetPackId[];
  keywords?: string[];
  excludeKeywords?: string[];
  locations?: string[];
  departments?: string[];
  remoteOnly?: boolean;
  hasSalaryOnly?: boolean;
  postedWithinDays?: number;
  includeFullDescription?: boolean;
  maxJobsPerCompany?: number;
  maxTotalJobs?: number;
  concurrency?: number;
}

export interface SalaryInfo {
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  salaryPeriod: "year" | "month" | "hour" | null;
  salaryRaw: string | null;
}

export interface RawJob {
  jobId: string;
  company: string;
  companySlug: string;
  ats: AtsProvider;
  title: string;
  department: string | null;
  team: string | null;
  location: string;
  additionalLocations: string[];
  workplaceTypeHint?: WorkplaceType;
  employmentType: string | null;
  postedAt: string | null;
  updatedAt: string | null;
  applyUrl: string;
  jobUrl: string;
  descriptionHtml?: string;
  descriptionPlain?: string;
  nativeSalary?: Partial<SalaryInfo>;
}

export interface EnrichedJob {
  jobId: string;
  company: string;
  companySlug: string;
  ats: AtsProvider;
  title: string;
  department: string | null;
  team: string | null;
  location: string;
  additionalLocations: string[];
  workplaceType: WorkplaceType;
  isRemote: boolean;
  employmentType: string | null;
  seniority: SeniorityLevel;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  salaryPeriod: "year" | "month" | "hour" | null;
  salaryRaw: string | null;
  skills: string[];
  hiringSignals: string[];
  postedAt: string | null;
  updatedAt: string | null;
  applyUrl: string;
  jobUrl: string;
  descriptionSnippet: string;
  descriptionText?: string;
  scrapedAt: string;
}
