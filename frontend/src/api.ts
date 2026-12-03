const rawApiBase = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api')
  .trim()
  .replace(/\/+$/, '');
const API_BASE = rawApiBase.endsWith('/api') ? rawApiBase : `${rawApiBase}/api`;

function getStoredToken() {
  return localStorage.getItem('jh_token');
}

export function setStoredToken(token: string | null) {
  if (token) {
    localStorage.setItem('jh_token', token);
  } else {
    localStorage.removeItem('jh_token');
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`) as Error & {
      status?: number;
      data?: Record<string, unknown>;
    };
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data as T;
}

export const api = {
  register(payload: { name: string; email: string; password: string }) {
    return request<{ message: string; email: string; requiresOtp: boolean }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  verifyOtp(payload: { email: string; otp: string }) {
    return request<{ token: string; user: import('./types').UserProfile; message: string }>('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  resendOtp(email: string) {
    return request<{ message: string }>('/auth/resend-otp', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },
  login(payload: { email: string; password: string }) {
    return request<{ token: string; user: import('./types').UserProfile; message: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  forgotPassword(email: string) {
    return request<{ message: string; email: string }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },
  resetPassword(payload: { email: string; otp: string; newPassword: string }) {
    return request<{ token: string; user: import('./types').UserProfile; message: string }>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  googleAuth(payload: { credential?: string; accessToken?: string; intent?: 'signin' | 'signup' }) {
    return request<{ token: string; user: import('./types').UserProfile; message: string }>('/auth/google', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  getMe() {
    return request<{ user: import('./types').UserProfile }>('/auth/me');
  },
  logout() {
    return request<{ message: string }>('/auth/logout', { method: 'POST' });
  },
  getJobs(params: Record<string, string | number | boolean>) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== '' && v !== false && v !== 0 && v !== 'All') {
        qs.set(k, String(v));
      }
    });
    return request<{
      jobs: import('./types').JobPosting[];
      total: number;
      language?: string;
      lastSyncedAt: string;
    }>(`/jobs?${qs.toString()}`);
  },
  getJobById(id: string, language = 'en') {
    return request<{ job: import('./types').JobPosting }>(
      `/jobs/${id}?language=${encodeURIComponent(language)}`
    );
  },
  syncJobs(query = '') {
    return request<{ message: string; syncedCount: number; syncedAt: string }>('/jobs/sync', {
      method: 'POST',
      body: JSON.stringify({ query }),
    });
  },
  toggleSaveJob(jobId: string) {
    return request<{ saved: boolean; savedJobIds: string[] }>(`/jobs/${jobId}/save`, {
      method: 'POST',
    });
  },
  getApplications() {
    return request<{ applications: import('./types').ApplicationItem[] }>('/applications');
  },
  getApplicationAnalytics() {
    return request<import('./types').ApplicationAnalytics>('/applications/analytics');
  },
  updateWeeklyGoal(weeklyGoal: number) {
    return request<{ weeklyGoal: number }>('/applications/goal', {
      method: 'PUT',
      body: JSON.stringify({ weeklyGoal }),
    });
  },
  upsertApplication(
    jobId: string,
    payload: {
      status?: import('./types').ApplicationStatus;
      notes?: string;
      interviewDate?: string | null;
      atsScoreAtApply?: number | null;
      referralContact?: import('./types').ReferralContact;
    }
  ) {
    return request<{ application: import('./types').ApplicationItem; savedJobIds: string[] }>(
      `/applications/${jobId}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
  },
  deleteApplication(jobId: string) {
    return request<{ message: string; savedJobIds: string[] }>(`/applications/${jobId}`, {
      method: 'DELETE',
    });
  },
  sendDeadlineReminders() {
    return request<{ sent: boolean; count: number; message: string }>('/applications/send-reminders', {
      method: 'POST',
    });
  },
  uploadResume(formDataOrText: FormData | { resumeText: string; resumeFileName?: string; label?: string }) {
    if (formDataOrText instanceof FormData) {
      return request<{
        message: string;
        resumeText: string;
        resumeFileName: string;
        wordCount: number;
        savedToProfile: boolean;
        resumes: import('./types').ResumeVersion[];
        activeResumeId: string | null;
      }>('/ats/upload-resume', {
        method: 'POST',
        body: formDataOrText,
      });
    }
    return request<{
      message: string;
      resumeText: string;
      resumeFileName: string;
      wordCount: number;
      savedToProfile: boolean;
      resumes: import('./types').ResumeVersion[];
      activeResumeId: string | null;
    }>('/ats/upload-resume', {
      method: 'POST',
      body: JSON.stringify(formDataOrText),
    });
  },
  analyzeAts(payload: FormData | { jobId: string; resumeText?: string; saveToProfile?: string }) {
    if (payload instanceof FormData) {
      return request<import('./types').AtsAnalyzeResponse>('/ats/analyze', {
        method: 'POST',
        body: payload,
      });
    }
    return request<import('./types').AtsAnalyzeResponse>('/ats/analyze', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  analyzeExternalJob(payload: {
    title: string;
    company: string;
    url?: string;
    jobDescription?: string;
    resumeText?: string;
  }) {
    return request<{
      title: string;
      company: string;
      url: string;
      extractedSkills: string[];
      analysis: import('./types').AtsAnalysis;
    }>('/ats/analyze-external', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  generateCoverLetter(payload: {
    jobId: string;
    tone?: string;
    format?: 'cover-letter' | 'cold-dm';
    resumeText?: string;
  }) {
    return request<{ content: string; engine: string }>('/ats/cover-letter', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  generateInterviewPrep(payload: { jobId: string; resumeText?: string }) {
    return request<{ questions: import('./types').InterviewQuestion[]; engine: string }>('/ats/interview-prep', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  mockInterviewChat(payload: {
    jobId: string;
    history: Array<{ role: 'interviewer' | 'candidate'; content: string }>;
    candidateAnswer: string;
    resumeText?: string;
  }) {
    return request<{ score: number; feedback: string; nextQuestion: string; engine: string }>(
      '/ats/mock-interview-chat',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },
  generateRoadmap(payload: {
    jobId?: string;
    missingSkills: string[];
    roleTitle?: string;
    company?: string;
  }) {
    return request<{ weeks: import('./types').RoadmapWeek[]; engine: string }>('/ats/roadmap', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  getResume() {
    return request<{
      resumeText: string;
      resumeFileName: string;
      resumeUpdatedAt: string | null;
      activeResumeId: string | null;
      resumes: import('./types').ResumeVersion[];
    }>('/ats/resume');
  },
  activateResume(id: string) {
    return request<{
      resumeText: string;
      resumeFileName: string;
      activeResumeId: string | null;
      resumes: import('./types').ResumeVersion[];
      message: string;
    }>(`/ats/resumes/${id}/activate`, { method: 'PUT' });
  },
  deleteResumeVersion(id: string) {
    return request<{
      resumeText: string;
      resumeFileName: string;
      activeResumeId: string | null;
      resumes: import('./types').ResumeVersion[];
    }>(`/ats/resumes/${id}`, { method: 'DELETE' });
  },
  deleteResume() {
    return request<{ message: string }>('/ats/resume', { method: 'DELETE' });
  },
  getSalaryInsights() {
    return request<{
      totalSamples: number;
      usdPerInrLPA: number;
      byRole: import('./types').SalaryStat[];
      byExperience: import('./types').SalaryStat[];
    }>('/tools/salary-insights');
  },
  saveSearchPreset(payload: {
    name?: string;
    q?: string;
    skill?: string;
    role?: string;
    location?: string;
    minPackage?: number;
    remoteOnly?: boolean;
  }) {
    return request<{ savedSearches: import('./types').SavedSearchPreset[]; message: string }>(
      '/tools/saved-searches',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },
  deleteSearchPreset(id: string) {
    return request<{ savedSearches: import('./types').SavedSearchPreset[] }>(
      `/tools/saved-searches/${id}`,
      { method: 'DELETE' }
    );
  },
  sendSearchDigest(searchId?: string) {
    return request<{ sent: boolean; message: string }>('/tools/saved-searches/send-digest', {
      method: 'POST',
      body: JSON.stringify({ searchId }),
    });
  },
  toggleWatchlistCompany(company: string) {
    return request<{ following: boolean; followedCompanies: string[] }>('/tools/watchlist/toggle', {
      method: 'POST',
      body: JSON.stringify({ company }),
    });
  },
  quickSaveExternalJob(payload: {
    title: string;
    company: string;
    url?: string;
    description?: string;
    location?: string;
    packageDisplay?: string;
  }) {
    return request<{ message: string; jobId: string; savedJobIds: string[] }>(
      '/tools/quick-save-external',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },
};
