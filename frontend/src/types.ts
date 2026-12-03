export interface ResumeVersion {
  id: string;
  label: string;
  fileName: string;
  wordCount: number;
  fileUrl?: string;
  createdAt: string;
}

export interface SavedSearchPreset {
  id: string;
  name: string;
  q: string;
  skill: string;
  role: string;
  location: string;
  minPackage: number;
  remoteOnly: boolean;
  emailAlert: boolean;
  createdAt: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  avatar: string;
  authProvider: 'local' | 'google' | 'both';
  isVerified: boolean;
  hasResume: boolean;
  resumeFileName: string;
  resumeUpdatedAt: string | null;
  resumeTextPreview: string;
  activeResumeId?: string | null;
  resumes?: ResumeVersion[];
  savedJobIds: string[];
  followedCompanies?: string[];
  weeklyGoal?: number;
  savedSearches?: SavedSearchPreset[];
}

export interface QuickMatch {
  atsScore: number;
  matchedCount: number;
  totalSkills: number;
}

export interface JobPosting {
  id: string;
  _id?: string;
  externalId?: string;
  source: 'curated' | 'remotive' | 'arbeitnow' | 'himalayas' | 'user' | 'external';
  title: string;
  company: string;
  companyLogo?: string;
  location: string;
  isRemote: boolean;
  roleCategory: string;
  jobType: string;
  experienceLevel: string;
  packageDisplay: string;
  packageMinLPA: number;
  packageMaxLPA: number;
  deadline: string;
  postedAt: string;
  skills: string[];
  keywords: string[];
  description: string;
  responsibilities: string[];
  requirements: string[];
  applyUrl: string;
  postedBy?: string | null;
  quickMatch?: QuickMatch | null;
}

export interface SectionAuditItem {
  section: string;
  score: number;
  status: string;
  note: string;
}

export interface AtsAnalysis {
  atsScore: number;
  verdict: string;
  wordCount: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  categorizedMissing: {
    technicalSkills: string[];
    domainAndActionKeywords: string[];
  };
  sectionChecks: {
    hasEmail: boolean;
    hasLinks: boolean;
    hasMetrics: boolean;
    hasActionVerbs: boolean;
    goodLength: boolean;
  };
  sectionAudit?: SectionAuditItem[];
  tailoredBullets: string[];
  improvements: string[];
  engine: string;
}

export interface AtsAnalyzeResponse {
  jobId: string;
  jobTitle: string;
  company: string;
  resumeFileName: string;
  resumeText: string;
  analysis: AtsAnalysis;
}

export type ApplicationStatus = 'Saved' | 'Applied' | 'Interview' | 'Offer' | 'Rejected';

export interface ReferralContact {
  name: string;
  role: string;
  contact: string;
  followUpDate: string | null;
}

export interface ApplicationItem {
  id: string;
  jobId: string;
  status: ApplicationStatus;
  notes: string;
  appliedAt: string | null;
  interviewDate: string | null;
  reminderSent: boolean;
  atsScoreAtApply?: number | null;
  referralContact?: ReferralContact;
  updatedAt: string;
  job: JobPosting;
}

export interface ApplicationAnalytics {
  totalTracked: number;
  totalApplied: number;
  byStatus: Record<ApplicationStatus, number>;
  responseRate: number;
  interviewRate: number;
  avgAtsScore: number | null;
  appliedThisWeek: number;
  weeklyGoal: number;
}

export interface InterviewQuestion {
  category: string;
  focusTopic: string;
  question: string;
  tip: string;
}

export interface RoadmapWeek {
  week: string;
  focus: string;
  topics: string[];
  miniProject: string;
}

export interface SalaryStat {
  label: string;
  count: number;
  avgLPA: number;
  medianLPA: number;
  maxLPA: number;
}
