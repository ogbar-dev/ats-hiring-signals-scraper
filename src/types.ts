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
  /** Lever EU-hosted board (api.eu.lever.co). */
  eu?: boolean;
}

export interface ActorInput {
  targets?: string[];
  presetPacks?: PresetPackId[];
  /** Search the built-in curated index of 800+ verified public ATS boards. */
  searchAllBoards?: boolean;
  /** Restrict the built-in index to these ATS providers (default: all). */
  seedAtsProviders?: AtsProvider[];
  /** Restrict the built-in index to boards whose company name contains one of these terms. */
  seedCompanies?: string[];
  /** Cap how many boards from the built-in index are scanned (0 = all). */
  maxSeedBoards?: number;
  /** Minimum salary (annualized where the period is known). Jobs without salary are dropped when > 0. */
  salaryMin?: number;
  /** Only output jobs not seen in previous runs that used the same seenJobsStoreName. */
  onlyNewSinceLastRun?: boolean;
  /** Named key-value store that remembers seen job IDs across runs. */
  seenJobsStoreName?: string;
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
