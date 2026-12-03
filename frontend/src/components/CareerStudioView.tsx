import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  BookmarkPlus,
  CheckCircle2,
  Chrome,
  FileText,
  Globe,
  Mail,
  Printer,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { api } from '../api';
import type { AtsAnalysis, SalaryStat, SavedSearchPreset } from '../types';

interface CareerStudioViewProps {
  resumeText: string;
  savedSearches: SavedSearchPreset[];
  followedCompanies: string[];
  onApplySavedSearch: (preset: SavedSearchPreset) => void;
  onDeleteSavedSearch: (id: string) => void;
  onSendDigest: (id?: string) => Promise<void>;
  onToggleCompany: (company: string) => void;
  onExternalJobSaved: () => void;
  onToast: (msg: string) => void;
}

export const CareerStudioView: React.FC<CareerStudioViewProps> = ({
  resumeText,
  savedSearches,
  followedCompanies,
  onApplySavedSearch,
  onDeleteSavedSearch,
  onSendDigest,
  onToggleCompany,
  onExternalJobSaved,
  onToast,
}) => {
  const [studioTab, setStudioTab] = useState<'external' | 'salary' | 'builder' | 'alerts'>('external');

  // External JD analyzer state
  const [extTitle, setExtTitle] = useState('');
  const [extCompany, setExtCompany] = useState('');
  const [extUrl, setExtUrl] = useState('');
  const [extJd, setExtJd] = useState('');
  const [extLoading, setExtLoading] = useState(false);
  const [extResult, setExtResult] = useState<{
    title: string;
    company: string;
    url: string;
    extractedSkills: string[];
    analysis: AtsAnalysis;
  } | null>(null);
  const [extError, setExtError] = useState('');

  // Salary insights state
  const [currency, setCurrency] = useState<'INR' | 'USD'>('INR');
  const [salaryData, setSalaryData] = useState<{
    totalSamples: number;
    usdPerInrLPA: number;
    byRole: SalaryStat[];
    byExperience: SalaryStat[];
  } | null>(null);

  // Resume Builder state
  const [bName, setBName] = useState('Candidate Name');
  const [bContact, setBContact] = useState('email@example.com | github.com/username | linkedin.com/in/username');
  const [bSummary, setBSummary] = useState('Results-driven software engineer focused on scalable web applications and clean architecture.');
  const [bSkills, setBSkills] = useState('React, TypeScript, Node.js, MongoDB, PostgreSQL, Docker, AWS');
  const [bExperience, setBExperience] = useState(resumeText || '• Built full-stack web features reducing API latency by 32% across 10k+ active users.');
  const [bEducation, setBEducation] = useState('B.Tech in Computer Science & Engineering');

  useEffect(() => {
    if (resumeText && !bExperience.includes(resumeText.slice(0, 40))) {
      setBExperience(resumeText);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeText]);

  useEffect(() => {
    if (studioTab === 'salary' && !salaryData) {
      api.getSalaryInsights().then(setSalaryData).catch(() => {});
    }
  }, [studioTab, salaryData]);

  const handleAnalyzeExternal = async (e: React.FormEvent) => {
    e.preventDefault();
    setExtLoading(true);
    setExtError('');
    try {
      const res = await api.analyzeExternalJob({
        title: extTitle.trim() || 'External Role',
        company: extCompany.trim() || 'External Company',
        url: extUrl.trim(),
        jobDescription: extJd.trim(),
        resumeText,
      });
      setExtResult(res);
    } catch (err: unknown) {
      setExtError(err instanceof Error ? err.message : 'Failed to analyze external job.');
    } finally {
      setExtLoading(false);
    }
  };

  const handleSaveExternalToTracker = async () => {
    try {
      const res = await api.quickSaveExternalJob({
        title: extTitle.trim() || extResult?.title || 'External Role',
        company: extCompany.trim() || extResult?.company || 'External Company',
        url: extUrl.trim(),
        description: extJd.trim(),
      });
      onExternalJobSaved();
      onToast(res.message);
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'Could not save job.');
    }
  };

  const formatComp = (lpa: number) => {
    if (currency === 'INR') return `₹${lpa} LPA`;
    const usdK = Math.round((lpa * (salaryData?.usdPerInrLPA || 1200)) / 1000);
    return `$${usdK}k / yr`;
  };

  const maxRoleAvg = salaryData?.byRole?.[0]?.avgLPA || 40;

  return (
    <section aria-label="Career Studio Tools">
      <div className="tracker-banner no-print">
        <div>
          <h1 style={{ margin: '0 0 0.25rem', fontSize: '1.35rem' }}>Career Studio</h1>
          <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
            Analyze any external job posting, explore compensation benchmarks, build an ATS PDF, and manage job alerts.
          </p>
        </div>

        <div className="nav-pills" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'external'}
            className={`nav-pill-btn ${studioTab === 'external' ? 'active' : ''}`}
            onClick={() => setStudioTab('external')}
          >
            <Globe size={14} /> Analyze Any JD
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'salary'}
            className={`nav-pill-btn ${studioTab === 'salary' ? 'active' : ''}`}
            onClick={() => setStudioTab('salary')}
          >
            <BarChart3 size={14} /> Salary Insights
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'builder'}
            className={`nav-pill-btn ${studioTab === 'builder' ? 'active' : ''}`}
            onClick={() => setStudioTab('builder')}
          >
            <FileText size={14} /> Resume Builder
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'alerts'}
            className={`nav-pill-btn ${studioTab === 'alerts' ? 'active' : ''}`}
            onClick={() => setStudioTab('alerts')}
          >
            <Mail size={14} /> Alerts &amp; Clipper
          </button>
        </div>
      </div>

      {studioTab === 'external' && (
        <div className="studio-grid">
          <form className="studio-card" onSubmit={handleAnalyzeExternal}>
            <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Analyze Any External Job / URL</h2>
            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              Paste a job description from LinkedIn, Naukri, Wellfound, or a company portal to score your active resume.
            </p>

            {extError && <div className="alert-banner alert-error">{extError}</div>}

            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="ext-title">Role Title *</label>
                <input
                  id="ext-title"
                  className="input"
                  required
                  placeholder="e.g. Backend Engineer"
                  value={extTitle}
                  onChange={(e) => setExtTitle(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="ext-company">Company *</label>
                <input
                  id="ext-company"
                  className="input"
                  required
                  placeholder="e.g. Stripe"
                  value={extCompany}
                  onChange={(e) => setExtCompany(e.target.value)}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="ext-url">Job URL (optional)</label>
              <input
                id="ext-url"
                type="url"
                className="input"
                placeholder="https://www.linkedin.com/jobs/view/..."
                value={extUrl}
                onChange={(e) => setExtUrl(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="ext-jd">Paste Job Description</label>
              <textarea
                id="ext-jd"
                className="textarea"
                rows={7}
                placeholder="Paste the full job requirements & responsibilities here..."
                value={extJd}
                onChange={(e) => setExtJd(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={extLoading}>
                <Sparkles size={15} />
                {extLoading ? 'Scoring...' : 'Run ATS Score on External Job'}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!extTitle.trim() && !extJd.trim()}
                onClick={handleSaveExternalToTracker}
              >
                <BookmarkPlus size={15} />
                Save to Tracker
              </button>
            </div>
          </form>

          <div className="studio-card">
            <h2 style={{ margin: 0, fontSize: '1.05rem' }}>External ATS Diagnostic</h2>
            {!extResult ? (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem', padding: '2rem 0' }}>
                Submit a job description on the left to inspect its extracted keywords, your ATS score,
                section-by-section audit, and tailored resume bullet points.
              </div>
            ) : (
              <>
                <div className="score-header">
                  <div
                    className="score-ring"
                    style={
                      {
                        '--score': extResult.analysis.atsScore,
                        '--ring-color': extResult.analysis.atsScore >= 75 ? '#4f46e5' : '#d97706',
                      } as React.CSSProperties
                    }
                  >
                    <span>{extResult.analysis.atsScore}</span>
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '1rem' }}>{extResult.analysis.verdict}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      {extResult.title} at {extResult.company}
                    </div>
                  </div>
                </div>

                <div>
                  <h3 style={{ margin: '0 0 0.4rem', fontSize: '0.85rem', color: 'var(--text-warning)' }}>
                    Missing Keywords ({extResult.analysis.missingKeywords.length})
                  </h3>
                  <div className="chip-row">
                    {extResult.analysis.missingKeywords.map((kw) => (
                      <span key={kw} className="skill-tag missing">
                        {kw}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 style={{ margin: '0 0 0.4rem', fontSize: '0.85rem', color: 'var(--text-success)' }}>
                    Matched Keywords ({extResult.analysis.matchedKeywords.length})
                  </h3>
                  <div className="chip-row">
                    {extResult.analysis.matchedKeywords.map((kw) => (
                      <span key={kw} className="skill-tag matched">
                        <CheckCircle2 size={12} /> {kw}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 style={{ margin: '0 0 0.4rem', fontSize: '0.85rem' }}>Tailored Bullet Ideas</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                    {extResult.analysis.tailoredBullets.map((b, i) => (
                      <div key={i} className="bullet-card">
                        <span>{b}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {studioTab === 'salary' && (
        <div className="studio-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Live Compensation &amp; Package Benchmarks</h2>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                Computed from {salaryData?.totalSamples || 0} live job postings in Job Hunter
              </p>
            </div>
            <div className="tabs" style={{ width: 'auto', minWidth: '170px' }}>
              <button type="button" className={`tab-btn ${currency === 'INR' ? 'active' : ''}`} onClick={() => setCurrency('INR')}>
                INR (LPA)
              </button>
              <button type="button" className={`tab-btn ${currency === 'USD' ? 'active' : ''}`} onClick={() => setCurrency('USD')}>
                USD ($/yr)
              </button>
            </div>
          </div>

          {salaryData && (
            <div className="studio-grid">
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <h3 style={{ margin: 0, fontSize: '0.92rem' }}>Average Package by Role Category</h3>
                {salaryData.byRole.map((item) => (
                  <div key={item.label} className="bar-row">
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                      <span style={{ fontWeight: 600 }}>
                        {item.label} <span style={{ color: 'var(--text-muted)' }}>({item.count} roles)</span>
                      </span>
                      <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--text-success)' }}>
                        Avg {formatComp(item.avgLPA)} · Max {formatComp(item.maxLPA)}
                      </span>
                    </div>
                    <div className="bar-track">
                      <div className="bar-fill" style={{ width: `${Math.min(100, Math.round((item.avgLPA / maxRoleAvg) * 100))}%` }} />
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <h3 style={{ margin: 0, fontSize: '0.92rem' }}>Average Package by Experience Level</h3>
                {salaryData.byExperience.map((item) => (
                  <div key={item.label} className="bar-row">
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                      <span style={{ fontWeight: 600 }}>
                        {item.label} <span style={{ color: 'var(--text-muted)' }}>({item.count})</span>
                      </span>
                      <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                        Median {formatComp(item.medianLPA)} · Avg {formatComp(item.avgLPA)}
                      </span>
                    </div>
                    <div className="bar-track">
                      <div
                        className="bar-fill"
                        style={{
                          width: `${Math.min(100, Math.round((item.avgLPA / maxRoleAvg) * 100))}%`,
                          background: '#059669',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {studioTab === 'builder' && (
        <div className="studio-grid">
          <div className="studio-card no-print">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: '1.05rem' }}>ATS Resume Builder</h2>
              <button type="button" className="btn btn-primary" onClick={() => window.print()}>
                <Printer size={15} /> Export ATS PDF
              </button>
            </div>

            <div className="field">
              <label htmlFor="rb-name">Full Name</label>
              <input id="rb-name" className="input" value={bName} onChange={(e) => setBName(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="rb-contact">Contact &amp; Links</label>
              <input id="rb-contact" className="input" value={bContact} onChange={(e) => setBContact(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="rb-summary">Professional Summary</label>
              <textarea id="rb-summary" className="textarea" rows={2} value={bSummary} onChange={(e) => setBSummary(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="rb-skills">Technical Skills</label>
              <input id="rb-skills" className="input" value={bSkills} onChange={(e) => setBSkills(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="rb-exp">Experience &amp; Projects (paste tailored bullets here)</label>
              <textarea id="rb-exp" className="textarea" rows={7} value={bExperience} onChange={(e) => setBExperience(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="rb-edu">Education</label>
              <input id="rb-edu" className="input" value={bEducation} onChange={(e) => setBEducation(e.target.value)} />
            </div>
          </div>

          {/* Printable Clean ATS Sheet */}
          <div
            className="studio-card"
            style={{
              background: '#ffffff',
              color: '#0f172a',
              fontFamily: 'Georgia, serif',
              lineHeight: 1.5,
            }}
          >
            <div style={{ borderBottom: '2px solid #0f172a', paddingBottom: '0.6rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.4rem', color: '#0f172a' }}>{bName}</h2>
              <div style={{ fontSize: '0.82rem', color: '#475569', marginTop: '0.2rem' }}>{bContact}</div>
            </div>
            <div>
              <h3 style={{ margin: '0 0 0.25rem', fontSize: '0.9rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Summary
              </h3>
              <p style={{ margin: 0, fontSize: '0.88rem', color: '#1e293b' }}>{bSummary}</p>
            </div>
            <div>
              <h3 style={{ margin: '0 0 0.25rem', fontSize: '0.9rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Technical Skills
              </h3>
              <p style={{ margin: 0, fontSize: '0.88rem', color: '#1e293b' }}>{bSkills}</p>
            </div>
            <div>
              <h3 style={{ margin: '0 0 0.25rem', fontSize: '0.9rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Experience &amp; Projects
              </h3>
              <p style={{ margin: 0, fontSize: '0.86rem', color: '#1e293b', whiteSpace: 'pre-line' }}>
                {bExperience}
              </p>
            </div>
            <div>
              <h3 style={{ margin: '0 0 0.25rem', fontSize: '0.9rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Education
              </h3>
              <p style={{ margin: 0, fontSize: '0.88rem', color: '#1e293b' }}>{bEducation}</p>
            </div>
          </div>
        </div>
      )}

      {studioTab === 'alerts' && (
        <div className="studio-grid">
          {/* Saved Searches & Email Digests */}
          <div className="studio-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Saved Searches &amp; Email Digests</h2>
              {savedSearches.length > 0 && (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ minHeight: '34px', padding: '0.3rem 0.7rem', fontSize: '0.78rem' }}
                  onClick={() => onSendDigest()}
                >
                  <Mail size={13} /> Send Digest Now
                </button>
              )}
            </div>
            {savedSearches.length === 0 ? (
              <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                Use the &quot;Save Search&quot; button in Explore Jobs to save filter presets and email yourself matching roles.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {savedSearches.map((s) => (
                  <div
                    key={s.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.5rem',
                      padding: '0.65rem 0.8rem',
                      borderRadius: '10px',
                      background: 'var(--bg-subtle)',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{s.name}</div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                        {[s.skill, s.role !== 'All' ? s.role : '', s.location !== 'All' ? s.location : '']
                          .filter(Boolean)
                          .join(' · ') || 'All roles'}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.35rem' }}>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ minHeight: '32px', padding: '0.2rem 0.6rem', fontSize: '0.76rem' }}
                        onClick={() => onApplySavedSearch(s)}
                      >
                        Apply
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ minWidth: '32px', minHeight: '32px' }}
                        onClick={() => onSendDigest(s.id)}
                        title="Email matches for this search"
                      >
                        <Mail size={13} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ minWidth: '32px', minHeight: '32px' }}
                        onClick={() => onDeleteSavedSearch(s.id)}
                        aria-label={`Delete ${s.name}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Company Watchlist & Chrome Extension */}
          <div className="studio-card">
            <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Company Watchlist ({followedCompanies.length})</h2>
            {followedCompanies.length === 0 ? (
              <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                Click the star icon on any job card or modal to follow a company.
              </p>
            ) : (
              <div className="chip-row">
                {followedCompanies.map((comp) => (
                  <button
                    key={comp}
                    type="button"
                    className="chip active"
                    onClick={() => onToggleCompany(comp)}
                    title="Click to unfollow"
                  >
                    <Star size={12} fill="currentColor" /> {comp} ×
                  </button>
                ))}
              </div>
            )}

            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.9rem', marginTop: '0.35rem' }}>
              <h3 style={{ margin: '0 0 0.35rem', fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Chrome size={16} color="var(--brand-accent)" /> Chrome Extension Job Clipper
              </h3>
              <p style={{ margin: '0 0 0.5rem', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                A ready-to-load Manifest V3 Chrome Extension is included in your repo at <code>extension/</code>.
                Load it in <strong>chrome://extensions</strong> (Developer Mode → Load unpacked) to clip jobs from LinkedIn, Indeed, or Wellfound straight into your Tracker!
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
