export interface ResumeVersion {
  id: string;
  label: string;
  fileName: string;
  wordCount: number;
  fileUrl?: string;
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
  source: 'curated' | 'remotive' | 'arbeitnow' | 'himalayas' | 'user';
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

export interface ApplicationItem {
  id: string;
  jobId: string;
  status: ApplicationStatus;
  notes: string;
  appliedAt: string | null;
  interviewDate: string | null;
  reminderSent: boolean;
  updatedAt: string;
  job: JobPosting;
}

export interface InterviewQuestion {
  category: string;
  focusTopic: string;
  question: string;
  tip: string;
}
