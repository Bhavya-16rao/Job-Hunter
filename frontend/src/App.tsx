import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkPlus,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Compass,
  FileUp,
  Globe,
  Kanban,
  LogOut,
  MapPin,
  Moon,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Sun,
  UserCheck,
  Wand2,
} from 'lucide-react';
import { api, setStoredToken } from './api';
import type {
  ApplicationAnalytics,
  ApplicationItem,
  ApplicationStatus,
  JobPosting,
  ReferralContact,
  ResumeVersion,
  SavedSearchPreset,
  UserProfile,
} from './types';
import { AuthPage } from './components/AuthPage';
import { JobDetailDialog } from './components/JobDetailDialog';
import { ResumeDialog } from './components/ResumeDialog';
import { ApplicationTrackerView } from './components/ApplicationTrackerView';
import { CareerStudioView } from './components/CareerStudioView';

const JOB_LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'Hindi (हिन्दी)' },
  { code: 'de', label: 'German (Deutsch)' },
  { code: 'fr', label: 'French (Français)' },
  { code: 'es', label: 'Spanish (Español)' },
  { code: 'pt', label: 'Portuguese' },
  { code: 'ja', label: 'Japanese (日本語)' },
  { code: 'original', label: 'Original (Mixed)' },
];

const QUICK_SKILLS = [
  'React',
  'TypeScript',
  'Node.js',
  'Python',
  'Java',
  'AWS',
  'Docker',
  'MongoDB',
  'SQL',
  'LLM',
  'Flutter',
];

const ROLE_CATEGORIES = [
  'All',
  'Full Stack',
  'Frontend',
  'Backend',
  'Data & AI',
  'DevOps & Cloud',
  'Mobile',
  'Security',
  'QA & Testing',
];

const LOCATIONS = [
  'All',
  'Remote',
  'Bangalore',
  'Hyderabad',
  'Pune',
  'Delhi NCR',
  'Mumbai',
  'Chennai',
  'New York',
  'London',
];

function getDeadlineBadge(deadlineIso: string) {
  const days = Math.ceil((new Date(deadlineIso).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  const dateText = new Date(deadlineIso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
  if (days <= 0) return { text: `Closes today · ${dateText}`, cls: 'critical' };
  if (days <= 5) return { text: `${days}d left · ${dateText}`, cls: 'critical' };
  if (days <= 10) return { text: `${days}d left · ${dateText}`, cls: 'urgent' };
  return { text: `${days}d left · ${dateText}`, cls: '' };
}

function resumeHasSkill(resumeText: string, skill: string) {
  if (!resumeText) return false;
  return resumeText.toLowerCase().includes(skill.toLowerCase());
}

function clientQuickMatch(resumeText: string, job: JobPosting) {
  if (!resumeText || resumeText.trim().length < 20) return null;
  const terms = Array.from(new Set([...(job.skills || []), ...(job.keywords || [])]));
  if (terms.length === 0) return null;
  const lower = resumeText.toLowerCase();
  const matched = terms.filter((t) => lower.includes(t.toLowerCase())).length;
  const score = Math.max(22, Math.min(96, Math.round((matched / terms.length) * 75 + 20)));
  return { atsScore: score, matchedCount: matched, totalSkills: terms.length };
}

export function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(
    () => (localStorage.getItem('jh_theme') as 'light' | 'dark') || 'light'
  );
  const [language, setLanguage] = useState<string>(
    () => localStorage.getItem('jh_language') || 'en'
  );
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(() => Boolean(localStorage.getItem('jh_token')));
  const [activeView, setActiveView] = useState<'explore' | 'tracker' | 'studio'>('explore');

  const [resumeDialogOpen, setResumeDialogOpen] = useState(false);
  const [selectedJob, setSelectedJob] = useState<JobPosting | null>(null);
  const [showMoreFilters, setShowMoreFilters] = useState(false);

  // Saved resume + Vault state
  const [resumeText, setResumeText] = useState<string>(
    () => localStorage.getItem('jh_resume_text') || ''
  );
  const [resumeFileName, setResumeFileName] = useState<string>(
    () => localStorage.getItem('jh_resume_name') || ''
  );
  const [resumeVault, setResumeVault] = useState<ResumeVersion[]>([]);
  const [activeResumeId, setActiveResumeId] = useState<string | null>(null);

  // Tracker & Analytics state
  const [applications, setApplications] = useState<ApplicationItem[]>([]);
  const [analytics, setAnalytics] = useState<ApplicationAnalytics | null>(null);
  const [savedSearches, setSavedSearches] = useState<SavedSearchPreset[]>([]);
  const [followedCompanies, setFollowedCompanies] = useState<string[]>([]);

  // Filters
  const [query, setQuery] = useState('');
  const [skillFilter, setSkillFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');
  const [locationFilter, setLocationFilter] = useState('All');
  const [jobTypeFilter, setJobTypeFilter] = useState('All');
  const [experienceFilter, setExperienceFilter] = useState('All');
  const [minPackage, setMinPackage] = useState(0);
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [sortBy, setSortBy] = useState('deadline');
  const [savedOnly, setSavedOnly] = useState(false);
  const [topMatchesOnly, setTopMatchesOnly] = useState(false);
  const [watchlistOnly, setWatchlistOnly] = useState(false);

  // Jobs data
  const [jobs, setJobs] = useState<JobPosting[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [syncingLive, setSyncingLive] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');
  const [toast, setToast] = useState<string>('');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('jh_theme', theme);
  }, [theme]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3800);
  };

  const loadUserExtras = useCallback(async () => {
    try {
      const [resumeRes, appsRes, analyticsRes] = await Promise.all([
        api.getResume().catch(() => null),
        api.getApplications().catch(() => null),
        api.getApplicationAnalytics().catch(() => null),
      ]);
      if (resumeRes) {
        if (resumeRes.resumeText) {
          setResumeText(resumeRes.resumeText);
          setResumeFileName(resumeRes.resumeFileName);
          localStorage.setItem('jh_resume_text', resumeRes.resumeText);
          localStorage.setItem('jh_resume_name', resumeRes.resumeFileName);
        }
        setResumeVault(resumeRes.resumes || []);
        setActiveResumeId(resumeRes.activeResumeId || null);
      }
      if (appsRes) {
        setApplications(appsRes.applications || []);
      }
      if (analyticsRes) {
        setAnalytics(analyticsRes);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('jh_token');
    if (!token) {
      setAuthChecking(false);
      return;
    }
    api
      .getMe()
      .then((res) => {
        setUser(res.user);
        setResumeVault(res.user.resumes || []);
        setActiveResumeId(res.user.activeResumeId || null);
        setSavedSearches(res.user.savedSearches || []);
        setFollowedCompanies(res.user.followedCompanies || []);
        loadUserExtras();
      })
      .catch(() => {
        setStoredToken(null);
      })
      .finally(() => {
        setAuthChecking(false);
      });
  }, [loadUserExtras]);

  const loadJobs = useCallback(
    async (forceSync = false) => {
      if (forceSync) setSyncingLive(true);
      else setLoadingJobs(true);

      try {
        const res = await api.getJobs({
          q: query,
          skill: skillFilter,
          role: roleFilter,
          location: locationFilter,
          jobType: jobTypeFilter,
          experience: experienceFilter,
          minPackage,
          remoteOnly,
          sort: sortBy,
          sync: forceSync,
          language,
        });
        setJobs(res.jobs);
        setLastSyncedAt(res.lastSyncedAt);
        if (forceSync) {
          showToast(`Live job feeds synced · ${res.total} matching roles`);
        }
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : 'Unable to load jobs');
      } finally {
        setLoadingJobs(false);
        setSyncingLive(false);
      }
    },
    [query, skillFilter, roleFilter, locationFilter, jobTypeFilter, experienceFilter, minPackage, remoteOnly, sortBy, language]
  );

  useEffect(() => {
    if (!user) return;
    const timer = setTimeout(() => {
      loadJobs(false);
    }, 220);
    return () => clearTimeout(timer);
  }, [loadJobs, user]);

  const handleResumeSaved = (
    text: string,
    name: string,
    vault?: { resumes: ResumeVersion[]; activeResumeId: string | null }
  ) => {
    setResumeText(text);
    setResumeFileName(name);
    if (text) {
      localStorage.setItem('jh_resume_text', text);
      localStorage.setItem('jh_resume_name', name);
    } else {
      localStorage.removeItem('jh_resume_text');
      localStorage.removeItem('jh_resume_name');
    }
    if (vault) {
      setResumeVault(vault.resumes);
      setActiveResumeId(vault.activeResumeId);
    }
    loadJobs(false);
  };

  const handleResumeCleared = () => {
    setResumeText('');
    setResumeFileName('');
    setActiveResumeId(null);
    localStorage.removeItem('jh_resume_text');
    localStorage.removeItem('jh_resume_name');
    loadJobs(false);
  };

  const handleToggleSave = async (jobId: string) => {
    if (!user) return;
    try {
      const res = await api.toggleSaveJob(jobId);
      setUser((prev) => (prev ? { ...prev, savedJobIds: res.savedJobIds } : prev));
      loadUserExtras();
      showToast(res.saved ? 'Saved to Application Tracker.' : 'Removed from saved jobs.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to save job.');
    }
  };

  const handleUpdateApplication = async (
    jobId: string,
    payload: {
      status?: ApplicationStatus;
      notes?: string;
      interviewDate?: string | null;
      atsScoreAtApply?: number | null;
      referralContact?: ReferralContact;
    }
  ) => {
    if (!user) return;
    try {
      const res = await api.upsertApplication(jobId, payload);
      setUser((prev) => (prev ? { ...prev, savedJobIds: res.savedJobIds } : prev));
      setApplications((prev) => {
        const exists = prev.some((a) => a.jobId === jobId);
        if (exists) return prev.map((a) => (a.jobId === jobId ? res.application : a));
        return [res.application, ...prev];
      });
      api.getApplicationAnalytics().then(setAnalytics).catch(() => {});
      if (payload.status) showToast(`Application moved to "${payload.status}".`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not update tracker.');
    }
  };

  const handleUpdateGoal = async (goal: number) => {
    try {
      const res = await api.updateWeeklyGoal(goal);
      setAnalytics((prev) => (prev ? { ...prev, weeklyGoal: res.weeklyGoal } : prev));
      showToast(`Weekly goal updated to ${res.weeklyGoal} applications.`);
    } catch {
      // ignore
    }
  };

  const handleDeleteApplication = async (jobId: string) => {
    try {
      const res = await api.deleteApplication(jobId);
      setApplications((prev) => prev.filter((a) => a.jobId !== jobId));
      setUser((prev) => (prev ? { ...prev, savedJobIds: res.savedJobIds } : prev));
      api.getApplicationAnalytics().then(setAnalytics).catch(() => {});
      showToast('Removed from tracker.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to remove application.');
    }
  };

  const handleSendReminders = async () => {
    try {
      const res = await api.sendDeadlineReminders();
      showToast(res.message);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not send deadline reminders.');
    }
  };

  const handleSaveCurrentSearch = async () => {
    try {
      const res = await api.saveSearchPreset({
        q: query,
        skill: skillFilter,
        role: roleFilter,
        location: locationFilter,
        minPackage,
        remoteOnly,
      });
      setSavedSearches(res.savedSearches);
      showToast(res.message);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not save search.');
    }
  };

  const handleDeleteSavedSearch = async (id: string) => {
    try {
      const res = await api.deleteSearchPreset(id);
      setSavedSearches(res.savedSearches);
    } catch {
      // ignore
    }
  };

  const handleSendDigest = async (id?: string) => {
    try {
      const res = await api.sendSearchDigest(id);
      showToast(res.message);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not send digest.');
    }
  };

  const handleToggleFollowCompany = async (company: string) => {
    try {
      const res = await api.toggleWatchlistCompany(company);
      setFollowedCompanies(res.followedCompanies);
      showToast(res.following ? `Following ${company}` : `Unfollowed ${company}`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not update watchlist.');
    }
  };

  const handleLogout = async () => {
    await api.logout().catch(() => {});
    setStoredToken(null);
    setUser(null);
    setApplications([]);
    setAnalytics(null);
    setResumeVault([]);
    setActiveResumeId(null);
    setSavedOnly(false);
    setActiveView('explore');
    showToast('Signed out.');
  };

  const handleSkillChipClick = (skill: string) => {
    const current = skillFilter
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const exists = current.some((s) => s.toLowerCase() === skill.toLowerCase());
    const next = exists
      ? current.filter((s) => s.toLowerCase() !== skill.toLowerCase())
      : [...current, skill];
    setSkillFilter(next.join(', '));
  };

  const displayedJobs = useMemo(() => {
    let list = [...jobs];
    if (savedOnly && user) {
      list = list.filter((j) => user.savedJobIds.includes(j.id));
    }
    if (watchlistOnly) {
      list = list.filter((j) =>
        followedCompanies.some((c) => c.toLowerCase() === j.company.toLowerCase())
      );
    }
    if (topMatchesOnly && resumeText) {
      list = list
        .map((j) => ({
          job: j,
          score: (j.quickMatch || clientQuickMatch(resumeText, j))?.atsScore || 0,
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 10)
        .map((x) => x.job);
    }
    return list;
  }, [jobs, savedOnly, watchlistOnly, topMatchesOnly, user, followedCompanies, resumeText]);

  const closingSoonCount = useMemo(
    () =>
      jobs.filter((j) => {
        const days = (new Date(j.deadline).getTime() - Date.now()) / (1000 * 60 * 60 * 24);
        return days >= 0 && days <= 7;
      }).length,
    [jobs]
  );

  const avgPackageLPA = useMemo(() => {
    const valid = jobs.filter((j) => j.packageMaxLPA > 0);
    if (!valid.length) return '—';
    const avg = Math.round(
      valid.reduce((acc, j) => acc + (j.packageMinLPA + j.packageMaxLPA) / 2, 0) / valid.length
    );
    return `₹${avg} LPA`;
  }, [jobs]);

  const selectedJobStatus = useMemo(() => {
    if (!selectedJob) return null;
    return applications.find((a) => a.jobId === selectedJob.id)?.status || null;
  }, [selectedJob, applications]);

  if (authChecking) {
    return (
      <main
        style={{
          minHeight: '100dvh',
          display: 'grid',
          placeItems: 'center',
          background: 'var(--bg-root)',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
          <div className="brand-mark">
            <Compass size={18} />
          </div>
          <div style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>Loading Job Hunter...</div>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <AuthPage
        onAuthenticated={(u, msg) => {
          setUser(u);
          setResumeVault(u.resumes || []);
          setActiveResumeId(u.activeResumeId || null);
          setSavedSearches(u.savedSearches || []);
          setFollowedCompanies(u.followedCompanies || []);
          if (msg) showToast(msg);
          loadUserExtras();
        }}
      />
    );
  }

  return (
    <div>
      {/* Clean Sticky Navigation */}
      <header className="topbar no-print">
        <div className="topbar-inner">
          <div className="topbar-left">
            <a
              href="#top"
              className="brand"
              onClick={(e) => {
                e.preventDefault();
                setActiveView('explore');
              }}
            >
              <div className="brand-mark">
                <Compass size={18} />
              </div>
              <span className="brand-name">Job Hunter</span>
            </a>

            <nav aria-label="Main sections" className="nav-pills">
              <button
                type="button"
                className={`nav-pill-btn ${activeView === 'explore' ? 'active' : ''}`}
                onClick={() => setActiveView('explore')}
              >
                <Briefcase size={14} />
                Explore Jobs
              </button>
              <button
                type="button"
                className={`nav-pill-btn ${activeView === 'tracker' ? 'active' : ''}`}
                onClick={() => setActiveView('tracker')}
              >
                <Kanban size={14} />
                Tracker ({applications.length})
              </button>
              <button
                type="button"
                className={`nav-pill-btn ${activeView === 'studio' ? 'active' : ''}`}
                onClick={() => setActiveView('studio')}
              >
                <Wand2 size={14} />
                Career Studio
              </button>
            </nav>
          </div>

          <div className="topbar-actions">
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0 0.55rem',
                minHeight: '36px',
                borderRadius: '9px',
                border: '1px solid var(--border-strong)',
                background: 'var(--bg-surface)',
              }}
              title="Translate all job cards to your preferred language"
            >
              <Globe size={14} color="var(--text-secondary)" />
              <select
                aria-label="Job cards language"
                value={language}
                onChange={(e) => {
                  const nextLang = e.target.value;
                  setLanguage(nextLang);
                  localStorage.setItem('jh_language', nextLang);
                  const chosen = JOB_LANGUAGES.find((l) => l.code === nextLang)?.label || nextLang;
                  showToast(`Showing all job cards in ${chosen}`);
                }}
                style={{
                  border: 0,
                  background: 'transparent',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  color: 'var(--text-primary)',
                  outline: 'none',
                  cursor: 'pointer',
                }}
              >
                {JOB_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code} style={{ background: 'var(--bg-surface)', color: 'var(--text-primary)' }}>
                    {lang.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              className="icon-btn"
              style={{ minWidth: '36px', minHeight: '36px' }}
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
              title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            >
              {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
            </button>

            <button
              type="button"
              className="btn btn-secondary"
              style={{ minHeight: '36px', padding: '0.35rem 0.75rem', fontSize: '0.82rem' }}
              onClick={() => setResumeDialogOpen(true)}
            >
              {resumeText ? <CheckCircle2 size={15} color="var(--text-success)" /> : <FileUp size={15} />}
              {resumeText ? resumeFileName || 'Resume Active' : 'Upload Resume'}
            </button>

            <div className="user-pill">
              {user.avatar ? (
                <img
                  src={user.avatar}
                  alt={user.name}
                  width={22}
                  height={22}
                  style={{ borderRadius: '50%', objectFit: 'cover' }}
                />
              ) : (
                <UserCheck size={14} color="var(--text-primary)" />
              )}
              <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>{user.name.split(' ')[0]}</span>
            </div>

            <button
              type="button"
              className="icon-btn"
              style={{ minWidth: '36px', minHeight: '36px' }}
              onClick={handleLogout}
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="container">
        {activeView === 'tracker' ? (
          <ApplicationTrackerView
            applications={applications}
            analytics={analytics}
            onUpdateApplication={handleUpdateApplication}
            onUpdateGoal={handleUpdateGoal}
            onDelete={handleDeleteApplication}
            onOpenJob={(job) => setSelectedJob(job)}
            onSendReminders={handleSendReminders}
          />
        ) : activeView === 'studio' ? (
          <CareerStudioView
            resumeText={resumeText}
            savedSearches={savedSearches}
            followedCompanies={followedCompanies}
            onApplySavedSearch={(preset) => {
              setQuery(preset.q);
              setSkillFilter(preset.skill);
              setRoleFilter(preset.role);
              setLocationFilter(preset.location);
              setMinPackage(preset.minPackage);
              setRemoteOnly(preset.remoteOnly);
              setActiveView('explore');
              showToast(`Applied saved search "${preset.name}".`);
            }}
            onDeleteSavedSearch={handleDeleteSavedSearch}
            onSendDigest={handleSendDigest}
            onToggleCompany={handleToggleFollowCompany}
            onExternalJobSaved={loadUserExtras}
            onToast={showToast}
          />
        ) : (
          <>
            {/* Focused Workspace Header */}
            <section className="workspace-header">
              <div>
                <h1>Live Opportunities</h1>
                <p>
                  Real-time descriptions, compensation packages, and deadlines matched to your resume.
                </p>
              </div>

              <div className="kpi-strip">
                <span className="kpi-pill">
                  Roles <strong>{displayedJobs.length}</strong>
                </span>
                <span className="kpi-pill">
                  Avg Package <strong style={{ color: 'var(--text-success)' }}>{avgPackageLPA}</strong>
                </span>
                <span className="kpi-pill">
                  Closing ≤7d <strong style={{ color: 'var(--text-warning)' }}>{closingSoonCount}</strong>
                </span>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ minHeight: '36px', padding: '0.35rem 0.75rem', fontSize: '0.82rem' }}
                  disabled={syncingLive}
                  onClick={() => loadJobs(true)}
                >
                  <RefreshCw size={14} />
                  {syncingLive ? 'Syncing...' : 'Sync Live'}
                </button>
              </div>
            </section>

            {/* Unified Command Search Bar */}
            <search>
              <form
                className="search-panel"
                onSubmit={(e) => {
                  e.preventDefault();
                  loadJobs(false);
                }}
              >
                <div className="search-grid">
                  <div className="field">
                    <label htmlFor="search-q">Role or Company</label>
                    <input
                      id="search-q"
                      name="q"
                      type="search"
                      className="input"
                      placeholder="e.g. Full Stack, Razorpay..."
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="search-skill">Technical Skills</label>
                    <input
                      id="search-skill"
                      name="skill"
                      type="text"
                      className="input"
                      placeholder="React, Node.js, AWS..."
                      value={skillFilter}
                      onChange={(e) => setSkillFilter(e.target.value)}
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="search-role">Category</label>
                    <select
                      id="search-role"
                      name="role"
                      className="select"
                      value={roleFilter}
                      onChange={(e) => setRoleFilter(e.target.value)}
                    >
                      {ROLE_CATEGORIES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field">
                    <label htmlFor="search-location">Location</label>
                    <input
                      id="search-location"
                      name="location"
                      list="location-options"
                      className="input"
                      placeholder="All or city..."
                      value={locationFilter === 'All' ? '' : locationFilter}
                      onChange={(e) => setLocationFilter(e.target.value || 'All')}
                    />
                    <datalist id="location-options">
                      {LOCATIONS.filter((l) => l !== 'All').map((loc) => (
                        <option key={loc} value={loc} />
                      ))}
                    </datalist>
                  </div>

                  <button
                    type="button"
                    className={`btn ${showMoreFilters ? 'btn-accent' : 'btn-secondary'}`}
                    style={{ height: '42px' }}
                    aria-expanded={showMoreFilters}
                    onClick={() => setShowMoreFilters((v) => !v)}
                  >
                    <SlidersHorizontal size={15} />
                    Filters
                  </button>

                  <button type="submit" className="btn btn-primary" style={{ height: '42px' }}>
                    <Search size={15} />
                    Search
                  </button>
                </div>

                {showMoreFilters && (
                  <div className="filter-drawer">
                    <div className="chip-row" aria-label="Quick technical skill filters">
                      <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                        Quick Skills:
                      </span>
                      {QUICK_SKILLS.map((skill) => {
                        const active = skillFilter
                          .split(',')
                          .map((s) => s.trim().toLowerCase())
                          .includes(skill.toLowerCase());
                        return (
                          <button
                            key={skill}
                            type="button"
                            className={`chip ${active ? 'active' : ''}`}
                            onClick={() => handleSkillChipClick(skill)}
                          >
                            {skill}
                          </button>
                        );
                      })}
                    </div>

                    <div className="secondary-selects">
                      <select
                        aria-label="Job Type"
                        className="select"
                        style={{ width: 'auto', minHeight: '36px', padding: '0.35rem 0.65rem', fontSize: '0.82rem' }}
                        value={jobTypeFilter}
                        onChange={(e) => setJobTypeFilter(e.target.value)}
                      >
                        <option value="All">All Types</option>
                        <option value="Full-time">Full-time</option>
                        <option value="Internship">Internship</option>
                        <option value="Contract">Contract</option>
                      </select>

                      <select
                        aria-label="Experience Level"
                        className="select"
                        style={{ width: 'auto', minHeight: '36px', padding: '0.35rem 0.65rem', fontSize: '0.82rem' }}
                        value={experienceFilter}
                        onChange={(e) => setExperienceFilter(e.target.value)}
                      >
                        <option value="All">All Levels</option>
                        <option value="Entry / Fresher">Entry / Fresher</option>
                        <option value="Mid-Level">Mid-Level</option>
                        <option value="Senior">Senior</option>
                      </select>

                      <select
                        aria-label="Minimum Package"
                        className="select"
                        style={{ width: 'auto', minHeight: '36px', padding: '0.35rem 0.65rem', fontSize: '0.82rem' }}
                        value={minPackage}
                        onChange={(e) => setMinPackage(Number(e.target.value))}
                      >
                        <option value={0}>Any Package</option>
                        <option value={10}>₹10+ LPA</option>
                        <option value={20}>₹20+ LPA</option>
                        <option value={30}>₹30+ LPA</option>
                      </select>

                      <select
                        aria-label="Sort jobs"
                        className="select"
                        style={{ width: 'auto', minHeight: '36px', padding: '0.35rem 0.65rem', fontSize: '0.82rem' }}
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value)}
                      >
                        <option value="deadline">Sort: Urgent Deadline</option>
                        <option value="package">Sort: Highest Package</option>
                        <option value="newest">Sort: Recently Posted</option>
                      </select>

                      <label
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                          fontSize: '0.82rem',
                          cursor: 'pointer',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={remoteOnly}
                          onChange={(e) => setRemoteOnly(e.target.checked)}
                          style={{ accentColor: '#4f46e5', width: 15, height: 15 }}
                        />
                        Remote only
                      </label>

                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ minHeight: '34px', padding: '0.25rem 0.65rem', fontSize: '0.78rem' }}
                        onClick={handleSaveCurrentSearch}
                      >
                        <BookmarkPlus size={14} /> Save Search Alert
                      </button>
                    </div>
                  </div>
                )}
              </form>
            </search>

            {/* Results Subheader */}
            <div className="jobs-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>
                  {topMatchesOnly
                    ? 'Top 10 Resume Matches'
                    : watchlistOnly
                      ? 'Followed Companies'
                      : savedOnly
                        ? 'Saved Shortlist'
                        : `Showing ${displayedJobs.length} roles`}
                </span>
                {lastSyncedAt && (
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    · Updated {new Date(lastSyncedAt).toLocaleTimeString()}
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
                {resumeText && (
                  <button
                    type="button"
                    className={`btn ${topMatchesOnly ? 'btn-accent' : 'btn-secondary'}`}
                    style={{ minHeight: '34px', padding: '0.3rem 0.7rem', fontSize: '0.8rem' }}
                    onClick={() => setTopMatchesOnly((v) => !v)}
                  >
                    <Sparkles size={13} />
                    Top Matches
                  </button>
                )}
                {followedCompanies.length > 0 && (
                  <button
                    type="button"
                    className={`btn ${watchlistOnly ? 'btn-accent' : 'btn-secondary'}`}
                    style={{ minHeight: '34px', padding: '0.3rem 0.7rem', fontSize: '0.8rem' }}
                    onClick={() => setWatchlistOnly((v) => !v)}
                  >
                    <Star size={13} />
                    Watchlist ({followedCompanies.length})
                  </button>
                )}
                <button
                  type="button"
                  className={`btn ${savedOnly ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ minHeight: '34px', padding: '0.3rem 0.7rem', fontSize: '0.8rem' }}
                  onClick={() => setSavedOnly((v) => !v)}
                >
                  <Bookmark size={13} />
                  Saved ({user.savedJobIds.length})
                </button>
                {(query || skillFilter || roleFilter !== 'All' || locationFilter !== 'All' || remoteOnly || minPackage > 0 || savedOnly || topMatchesOnly || watchlistOnly) && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ minHeight: '34px', padding: '0.3rem 0.65rem', fontSize: '0.8rem' }}
                    onClick={() => {
                      setQuery('');
                      setSkillFilter('');
                      setRoleFilter('All');
                      setLocationFilter('All');
                      setJobTypeFilter('All');
                      setExperienceFilter('All');
                      setMinPackage(0);
                      setRemoteOnly(false);
                      setSavedOnly(false);
                      setTopMatchesOnly(false);
                      setWatchlistOnly(false);
                    }}
                  >
                    Clear filters
                  </button>
                )}
              </div>
            </div>

            {/* Jobs Grid */}
            {loadingJobs ? (
              <div className="jobs-grid">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div key={n} className="job-card" style={{ minHeight: 220, opacity: 0.55 }}>
                    <div style={{ height: 18, width: '60%', background: 'var(--border-subtle)', borderRadius: 6 }} />
                    <div style={{ height: 14, width: '40%', background: 'var(--border-subtle)', borderRadius: 6 }} />
                    <div style={{ height: 48, width: '100%', background: 'var(--border-subtle)', borderRadius: 8 }} />
                  </div>
                ))}
              </div>
            ) : displayedJobs.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: '3rem 1.5rem',
                  background: 'var(--bg-surface)',
                  borderRadius: '14px',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <Briefcase size={34} color="#64748b" style={{ marginBottom: '0.6rem' }} />
                <h3 style={{ margin: '0 0 0.4rem' }}>No matching jobs found</h3>
                <p style={{ margin: '0 0 1rem', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                  Adjust your filters or sync live external feeds to pull new openings.
                </p>
                <button type="button" className="btn btn-primary" onClick={() => loadJobs(true)}>
                  Sync Live External Jobs
                </button>
              </div>
            ) : (
              <div className="jobs-grid">
                {displayedJobs.map((job) => {
                  const deadline = getDeadlineBadge(job.deadline);
                  const isSaved = Boolean(user.savedJobIds.includes(job.id));
                  const isFollowing = followedCompanies.some(
                    (c) => c.toLowerCase() === job.company.toLowerCase()
                  );
                  const matchInfo = job.quickMatch || clientQuickMatch(resumeText, job);

                  return (
                    <article key={job.id} className="job-card">
                      <div className="job-card-top">
                        <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'flex-start', minWidth: 0 }}>
                          <div className="company-monogram" aria-hidden="true">
                            {job.company
                              .split(/\s+/)
                              .slice(0, 2)
                              .map((w) => w[0]?.toUpperCase() || '')
                              .join('') || 'JH'}
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <div className="job-company-row">
                              <span>{job.company}</span>
                              <span style={{ color: 'var(--border-strong)' }}>·</span>
                              <span style={{ textTransform: 'capitalize' }}>{job.source}</span>
                            </div>
                            <h3 className="job-title">{job.title}</h3>
                          </div>
                        </div>
                        {matchInfo && (
                          <span className="badge badge-ats" title="Estimated ATS score based on your active resume">
                            {matchInfo.atsScore}% ATS
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                        <span className="badge badge-package">
                          {job.packageDisplay}
                        </span>
                        <span className={`badge badge-deadline ${deadline.cls}`}>
                          <CalendarClock size={12} />
                          {deadline.text}
                        </span>
                      </div>

                      <div className="job-meta-row">
                        <span className="meta-item">
                          <MapPin size={13} /> {job.location}
                        </span>
                        <span className="meta-item">{job.jobType}</span>
                        <span className="meta-item">{job.experienceLevel}</span>
                      </div>

                      <p className="job-desc-snippet">{job.description}</p>

                      <div className="chip-row">
                        {job.skills.slice(0, 4).map((skill) => {
                          const matched = resumeHasSkill(resumeText, skill);
                          return (
                            <span key={skill} className={`skill-tag ${matched ? 'matched' : ''}`}>
                              {skill}
                            </span>
                          );
                        })}
                        {job.skills.length > 4 && (
                          <span className="skill-tag">+{job.skills.length - 4}</span>
                        )}
                      </div>

                      <div className="job-card-footer">
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ flex: 1, minHeight: '38px' }}
                          onClick={() => {
                            setSelectedJob(job);
                            if (language !== 'original') {
                              api
                                .getJobById(job.id, language)
                                .then((r) => setSelectedJob(r.job))
                                .catch(() => {});
                            }
                          }}
                        >
                          <Sparkles size={14} />
                          Open Role &amp; ATS Score
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ minWidth: '38px', minHeight: '38px' }}
                          aria-label={isFollowing ? `Unfollow ${job.company}` : `Follow ${job.company}`}
                          aria-pressed={isFollowing}
                          title={isFollowing ? `Following ${job.company}` : `Follow ${job.company}`}
                          onClick={() => handleToggleFollowCompany(job.company)}
                        >
                          <Star size={15} fill={isFollowing ? '#d97706' : 'none'} color={isFollowing ? '#d97706' : 'currentColor'} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ minWidth: '38px', minHeight: '38px' }}
                          aria-label={isSaved ? 'Remove saved job' : 'Save job'}
                          aria-pressed={isSaved}
                          onClick={() => handleToggleSave(job.id)}
                        >
                          <Bookmark size={16} fill={isSaved ? '#4f46e5' : 'none'} color={isSaved ? '#4f46e5' : 'currentColor'} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </main>

      {toast && (
        <div role="status" aria-live="polite" className="toast-floating no-print">
          <Sparkles size={15} color="#a5b4fc" style={{ flexShrink: 0 }} />
          <span>{toast}</span>
        </div>
      )}

      {/* Modals */}
      <ResumeDialog
        open={resumeDialogOpen}
        savedResumeName={resumeFileName}
        savedResumeText={resumeText}
        isAuthenticated={Boolean(user)}
        resumes={resumeVault}
        activeResumeId={activeResumeId}
        onClose={() => setResumeDialogOpen(false)}
        onResumeSaved={handleResumeSaved}
        onResumeCleared={handleResumeCleared}
      />

      <JobDetailDialog
        job={selectedJob}
        savedResumeText={resumeText}
        savedResumeName={resumeFileName}
        isSaved={Boolean(selectedJob && user.savedJobIds.includes(selectedJob.id))}
        isFollowingCompany={Boolean(
          selectedJob &&
            followedCompanies.some((c) => c.toLowerCase() === selectedJob.company.toLowerCase())
        )}
        isAuthenticated={Boolean(user)}
        currentAppStatus={selectedJobStatus}
        resumes={resumeVault}
        onClose={() => setSelectedJob(null)}
        onToggleSave={handleToggleSave}
        onToggleFollowCompany={handleToggleFollowCompany}
        onStatusChange={(jobId, status, atsScore) =>
          handleUpdateApplication(jobId, { status, atsScoreAtApply: atsScore })
        }
        onResumeUpdated={handleResumeSaved}
      />
    </div>
  );
}

export default App;
