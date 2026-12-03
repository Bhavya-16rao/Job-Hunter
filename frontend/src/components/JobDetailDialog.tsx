import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  HelpCircle,
  IndianRupee,
  Mail,
  MapPin,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../api';
import type {
  ApplicationStatus,
  AtsAnalyzeResponse,
  InterviewQuestion,
  JobPosting,
  ResumeVersion,
} from '../types';

interface JobDetailDialogProps {
  job: JobPosting | null;
  savedResumeText: string;
  savedResumeName: string;
  isSaved: boolean;
  isAuthenticated: boolean;
  currentUserId: string | null;
  currentAppStatus: ApplicationStatus | null;
  resumes: ResumeVersion[];
  onClose: () => void;
  onToggleSave: (jobId: string) => void;
  onStatusChange: (jobId: string, status: ApplicationStatus) => void;
  onDeletePostedJob: (jobId: string) => void;
  onResumeUpdated: (
    text: string,
    fileName: string,
    vault?: { resumes: ResumeVersion[]; activeResumeId: string | null }
  ) => void;
}

function formatDeadlineBadge(deadlineIso: string) {
  const diffMs = new Date(deadlineIso).getTime() - Date.now();
  const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  const formatted = new Date(deadlineIso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  if (days <= 0) return { label: `Closes today (${formatted})`, tier: 'critical' };
  if (days <= 5) return { label: `${days}d left · ${formatted}`, tier: 'critical' };
  if (days <= 10) return { label: `${days}d left · ${formatted}`, tier: 'urgent' };
  return { label: `${days}d left · ${formatted}`, tier: 'normal' };
}

export const JobDetailDialog: React.FC<JobDetailDialogProps> = ({
  job,
  savedResumeText,
  savedResumeName,
  isSaved,
  isAuthenticated,
  currentUserId,
  currentAppStatus,
  resumes,
  onClose,
  onToggleSave,
  onStatusChange,
  onDeletePostedJob,
  onResumeUpdated,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);

  const [activeTab, setActiveTab] = useState<'ats' | 'cover' | 'interview'>('ats');

  // ATS state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pasteText, setPasteText] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<AtsAnalyzeResponse | null>(null);
  const [copiedKey, setCopiedKey] = useState('');

  // What-If ATS Simulator state
  const [simulatedKeywords, setSimulatedKeywords] = useState<string[]>([]);

  // Cover letter / Cold DM state
  const [coverTone, setCoverTone] = useState('Professional');
  const [coverFormat, setCoverFormat] = useState<'cover-letter' | 'cold-dm'>('cover-letter');
  const [coverContent, setCoverContent] = useState('');
  const [coverEngine, setCoverEngine] = useState('');
  const [generatingCover, setGeneratingCover] = useState(false);

  // Interview Prep state
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [prepEngine, setPrepEngine] = useState('');
  const [generatingPrep, setGeneratingPrep] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (job && !dialog.open) {
      dialog.showModal();
    } else if (!job && dialog.open) {
      dialog.close();
    }
  }, [job]);

  useEffect(() => {
    setActiveTab('ats');
    setResult(null);
    setError('');
    setSelectedFile(null);
    setCopiedKey('');
    setSimulatedKeywords([]);
    setCoverContent('');
    setQuestions([]);
    if (job && savedResumeText.trim().length > 30) {
      runAnalysis({ useSaved: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.id]);

  const runAnalysis = async (opts?: { file?: File; text?: string; useSaved?: boolean }) => {
    if (!job) return;
    setAnalyzing(true);
    setError('');
    try {
      let resp: AtsAnalyzeResponse;
      if (opts?.file) {
        const fd = new FormData();
        fd.append('jobId', job.id);
        fd.append('resume', opts.file);
        resp = await api.analyzeAts(fd);
        onResumeUpdated(resp.resumeText, resp.resumeFileName);
      } else if (opts?.text && opts.text.trim()) {
        resp = await api.analyzeAts({
          jobId: job.id,
          resumeText: opts.text.trim(),
          saveToProfile: 'true',
        });
        onResumeUpdated(resp.resumeText, 'Pasted Resume');
      } else if (selectedFile) {
        const fd = new FormData();
        fd.append('jobId', job.id);
        fd.append('resume', selectedFile);
        resp = await api.analyzeAts(fd);
        onResumeUpdated(resp.resumeText, resp.resumeFileName);
      } else {
        const textToUse = pasteText.trim() || savedResumeText.trim();
        if (!textToUse) {
          setError('Upload a PDF/DOCX/TXT resume or paste your resume text to calculate ATS score.');
          setAnalyzing(false);
          return;
        }
        resp = await api.analyzeAts({
          jobId: job.id,
          resumeText: textToUse,
          saveToProfile: pasteText.trim() ? 'true' : 'false',
        });
        if (pasteText.trim()) {
          onResumeUpdated(resp.resumeText, 'Pasted Resume');
        }
      }
      setSimulatedKeywords([]);
      setResult(resp);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to run ATS analysis.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleFilePicked = (file: File | undefined) => {
    if (!file) return;
    setSelectedFile(file);
    setShowPasteBox(false);
    runAnalysis({ file });
  };

  const handleSwitchVaultResume = async (id: string) => {
    if (!id) return;
    try {
      const res = await api.activateResume(id);
      onResumeUpdated(res.resumeText, res.resumeFileName, {
        resumes: res.resumes,
        activeResumeId: res.activeResumeId,
      });
      await runAnalysis({ text: res.resumeText });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not switch resume.');
    }
  };

  const handleGenerateCover = async () => {
    if (!job) return;
    setGeneratingCover(true);
    setError('');
    try {
      const res = await api.generateCoverLetter({
        jobId: job.id,
        tone: coverTone,
        format: coverFormat,
        resumeText: savedResumeText || pasteText,
      });
      setCoverContent(res.content);
      setCoverEngine(res.engine);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not generate cover letter.');
    } finally {
      setGeneratingCover(false);
    }
  };

  const handleGenerateInterview = async () => {
    if (!job) return;
    setGeneratingPrep(true);
    setError('');
    try {
      const res = await api.generateInterviewPrep({
        jobId: job.id,
        resumeText: savedResumeText || pasteText,
      });
      setQuestions(res.questions);
      setPrepEngine(res.engine);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not generate interview questions.');
    } finally {
      setGeneratingPrep(false);
    }
  };

  const copyText = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      // Ignore clipboard errors
    }
  };

  const toggleSimKeyword = (kw: string) => {
    setSimulatedKeywords((prev) =>
      prev.includes(kw) ? prev.filter((k) => k !== kw) : [...prev, kw]
    );
  };

  const simulatedScore = useMemo(() => {
    if (!result) return 0;
    const base = result.analysis.atsScore;
    const totalMissing = Math.max(1, result.analysis.missingKeywords.length);
    if (simulatedKeywords.length === 0) return base;
    const headroom = Math.max(0, 96 - base);
    const boost = Math.round((simulatedKeywords.length / totalMissing) * headroom * 0.85);
    return Math.min(98, base + boost);
  }, [result, simulatedKeywords]);

  const exportTailoredBrief = () => {
    if (!job || !result) return;
    const lines = [
      `JOB HUNTER — TAILORED RESUME BRIEF`,
      `Role: ${job.title} at ${job.company}`,
      `Package: ${job.packageDisplay} | Location: ${job.location}`,
      `Current ATS Score: ${result.analysis.atsScore}/100 (Simulated with selected keywords: ${simulatedScore}/100)`,
      ``,
      `MATCHED KEYWORDS:`,
      result.analysis.matchedKeywords.join(', ') || 'None',
      ``,
      `KEYWORDS TO ADD TO RESUME:`,
      (simulatedKeywords.length ? simulatedKeywords : result.analysis.missingKeywords).join(', '),
      ``,
      `TAILORED RESUME BULLETS:`,
      ...result.analysis.tailoredBullets.map((b) => `• ${b}`),
      ``,
      `ACTIONABLE IMPROVEMENTS:`,
      ...result.analysis.improvements.map((t) => `- ${t}`),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${job.company.replace(/\s+/g, '_')}_ATS_Brief.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isOutsideDialog = (e: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog) return false;
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  if (!job) {
    return <dialog ref={dialogRef} className="job-dialog" aria-hidden="true" />;
  }

  const deadlineInfo = formatDeadlineBadge(job.deadline);
  const displayScore = result ? simulatedScore : 0;
  const ringColor = displayScore >= 75 ? '#4f46e5' : displayScore >= 55 ? '#d97706' : '#be123c';
  const canDeletePosted = Boolean(currentUserId && job.postedBy && job.postedBy === currentUserId);

  return (
    <dialog
      ref={dialogRef}
      className="job-dialog"
      aria-labelledby="job-detail-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => {
        pressedOutsideRef.current = isOutsideDialog(e);
      }}
      onPointerUp={(e) => {
        if (pressedOutsideRef.current && isOutsideDialog(e)) {
          onClose();
        }
      }}
    >
      <div className="dialog-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap', marginBottom: '0.35rem' }}>
            <span className="badge badge-source" style={{ textTransform: 'capitalize' }}>
              {job.source} live
            </span>
            <span className="badge badge-package">
              <IndianRupee size={13} />
              {job.packageDisplay}
            </span>
            <span className={`badge badge-deadline ${deadlineInfo.tier}`}>
              <CalendarClock size={13} />
              {deadlineInfo.label}
            </span>
          </div>
          <h1 id="job-detail-title" className="dialog-title">
            {job.title}
          </h1>
          <div className="job-meta-row" style={{ marginTop: '0.4rem' }}>
            <span className="meta-item">
              <Building2 size={15} /> {job.company}
            </span>
            <span className="meta-item">
              <MapPin size={15} /> {job.location}
            </span>
            <span className="meta-item">{job.jobType}</span>
            <span className="meta-item">{job.experienceLevel}</span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          {isAuthenticated && (
            <select
              aria-label="Track application status"
              className="select"
              style={{ width: 'auto', minHeight: '40px', padding: '0.35rem 0.7rem', fontSize: '0.84rem' }}
              value={currentAppStatus || ''}
              onChange={(e) => {
                if (e.target.value) {
                  onStatusChange(job.id, e.target.value as ApplicationStatus);
                }
              }}
            >
              <option value="" disabled>
                Track Status...
              </option>
              <option value="Saved">Saved</option>
              <option value="Applied">Applied</option>
              <option value="Interview">Interview</option>
              <option value="Offer">Offer</option>
              <option value="Rejected">Rejected</option>
            </select>
          )}
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onToggleSave(job.id)}
            aria-pressed={isSaved}
          >
            <Bookmark size={16} fill={isSaved ? 'currentColor' : 'none'} />
            {isSaved ? 'Saved' : 'Save'}
          </button>
          {canDeletePosted && (
            <button
              type="button"
              className="icon-btn"
              title="Delete your posted job"
              aria-label="Delete your posted job"
              onClick={() => onDeletePostedJob(job.id)}
            >
              <Trash2 size={16} color="var(--text-danger)" />
            </button>
          )}
          <button type="button" className="icon-btn" aria-label="Close job details" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
      </div>

      <div className="job-modal-body">
        {/* Left column: Real-time Job Description */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
          <section>
            <h2 style={{ fontSize: '0.95rem', margin: '0 0 0.5rem', color: 'var(--text-primary)' }}>
              Required Skills &amp; Keywords
            </h2>
            <div className="chip-row">
              {job.skills.map((skill) => {
                const matched = result?.analysis.matchedKeywords.some(
                  (m) => m.toLowerCase() === skill.toLowerCase()
                );
                return (
                  <span key={skill} className={`skill-tag ${matched ? 'matched' : ''}`}>
                    {matched && <Check size={12} />}
                    {skill}
                  </span>
                );
              })}
            </div>
          </section>

          <section>
            <h2 style={{ fontSize: '0.95rem', margin: '0 0 0.5rem', color: 'var(--text-primary)' }}>
              Role Description
            </h2>
            <p style={{ margin: 0, fontSize: '0.92rem', color: 'var(--text-secondary)', whiteSpace: 'pre-line' }}>
              {job.description}
            </p>
          </section>

          {job.responsibilities?.length > 0 && (
            <section>
              <h2 style={{ fontSize: '0.95rem', margin: '0 0 0.5rem', color: 'var(--text-primary)' }}>
                Key Responsibilities
              </h2>
              <ul style={{ margin: 0, paddingLeft: '1.2rem', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                {job.responsibilities.map((item, i) => (
                  <li key={i} style={{ marginBottom: '0.35rem' }}>
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {job.requirements?.length > 0 && (
            <section>
              <h2 style={{ fontSize: '0.95rem', margin: '0 0 0.5rem', color: 'var(--text-primary)' }}>
                Requirements
              </h2>
              <ul style={{ margin: 0, paddingLeft: '1.2rem', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                {job.requirements.map((item, i) => (
                  <li key={i} style={{ marginBottom: '0.35rem' }}>
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {job.applyUrl && (
            <div style={{ paddingTop: '0.5rem' }}>
              <a
                href={job.applyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary"
              >
                Apply on Company Portal
                <ExternalLink size={16} />
              </a>
            </div>
          )}
        </div>

        {/* Right column: AI Career Copilot (ATS + Simulator | Cover Letter | Interview Prep) */}
        <aside className="ats-panel" aria-label="ATS Analyzer, Cover Letter, and Interview Prep">
          <div className="tabs tabs-3" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'ats'}
              className={`tab-btn ${activeTab === 'ats' ? 'active' : ''}`}
              onClick={() => setActiveTab('ats')}
            >
              <Sparkles size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              ATS &amp; Sim
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'cover'}
              className={`tab-btn ${activeTab === 'cover' ? 'active' : ''}`}
              onClick={() => setActiveTab('cover')}
            >
              <Mail size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              Cover / DM
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'interview'}
              className={`tab-btn ${activeTab === 'interview' ? 'active' : ''}`}
              onClick={() => setActiveTab('interview')}
            >
              <HelpCircle size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              Interview
            </button>
          </div>

          {error && (
            <div className="alert-banner alert-error" role="alert">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{error}</span>
            </div>
          )}

          {activeTab === 'ats' && (
            <>
              {isAuthenticated && resumes.length > 1 && (
                <div className="field">
                  <label htmlFor="vault-switch-select">Switch Resume from Vault</label>
                  <select
                    id="vault-switch-select"
                    className="select"
                    value=""
                    onChange={(e) => handleSwitchVaultResume(e.target.value)}
                  >
                    <option value="" disabled>
                      Active: {savedResumeName || 'Select saved version...'}
                    </option>
                    {resumes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label} ({r.wordCount} words)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div
                className={`dropzone ${dragging ? 'dragging' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  handleFilePicked(e.dataTransfer.files?.[0]);
                }}
              >
                <input
                  id="job-resume-file"
                  type="file"
                  accept=".pdf,.docx,.txt,.md"
                  className="visually-hidden"
                  onChange={(e) => handleFilePicked(e.target.files?.[0])}
                />
                <label
                  htmlFor="job-resume-file"
                  style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.4rem' }}
                >
                  <Upload size={22} color="var(--brand-teal)" />
                  <span style={{ fontSize: '0.88rem', fontWeight: 600 }}>
                    {selectedFile
                      ? `Selected: ${selectedFile.name}`
                      : savedResumeName
                        ? `Active resume: ${savedResumeName} (click to replace)`
                        : 'Drop PDF, DOCX, or TXT resume here'}
                  </span>
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    Max 5 MB · Instant ATS keyword scoring
                  </span>
                </label>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ flex: 1 }}
                  disabled={analyzing}
                  onClick={() => runAnalysis()}
                >
                  {analyzing ? 'Analyzing Resume...' : result ? 'Re-Run ATS Score' : 'Check ATS Score'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowPasteBox((v) => !v)}
                >
                  <FileText size={16} />
                  {showPasteBox ? 'Hide Text' : 'Paste Text'}
                </button>
              </div>

              {showPasteBox && (
                <div className="field">
                  <label htmlFor="paste-resume-inline">Paste resume text</label>
                  <textarea
                    id="paste-resume-inline"
                    className="textarea"
                    placeholder="Paste your resume content here..."
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={analyzing || !pasteText.trim()}
                    onClick={() => runAnalysis({ text: pasteText })}
                  >
                    Analyze Pasted Resume
                  </button>
                </div>
              )}

              {result && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div className="score-header">
                    <div
                      className="score-ring"
                      style={
                        {
                          '--score': displayScore,
                          '--ring-color': ringColor,
                        } as React.CSSProperties
                      }
                    >
                      <span>{displayScore}</span>
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '1rem', fontWeight: 700 }}>
                        {simulatedKeywords.length > 0
                          ? `Simulated: ${displayScore}/100 (+${displayScore - result.analysis.atsScore})`
                          : result.analysis.verdict}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                        Analyzed <strong>{result.resumeFileName}</strong> ({result.analysis.wordCount} words)
                      </div>
                      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.4rem' }}>
                        <span className="badge badge-source">Engine: {result.analysis.engine}</span>
                        <button
                          type="button"
                          className="badge badge-package"
                          style={{ cursor: 'pointer', border: '1px solid rgba(16,185,129,0.4)' }}
                          onClick={exportTailoredBrief}
                        >
                          <Download size={11} /> Export Brief
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Interactive What-If ATS Simulator */}
                  {result.analysis.missingKeywords.length > 0 && (
                    <div
                      style={{
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '12px',
                        padding: '0.85rem',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                        <h3 style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-warning)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <Sliders size={14} />
                          What-If Simulator: Toggle Keywords to Add ({result.analysis.missingKeywords.length})
                        </h3>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ padding: '0.2rem 0.5rem', minHeight: '26px', fontSize: '0.75rem' }}
                          onClick={() => copyText(result.analysis.missingKeywords.join(', '), 'all-missing')}
                        >
                          {copiedKey === 'all-missing' ? <Check size={12} /> : <Copy size={12} />}
                          {copiedKey === 'all-missing' ? 'Copied' : 'Copy all'}
                        </button>
                      </div>
                      <p style={{ margin: '0 0 0.55rem', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                        Check off missing keywords you can genuinely back up to preview your boosted ATS score:
                      </p>
                      <div className="chip-row">
                        {result.analysis.missingKeywords.map((kw) => {
                          const checked = simulatedKeywords.includes(kw);
                          return (
                            <button
                              key={kw}
                              type="button"
                              className={`skill-tag ${checked ? 'matched' : 'missing'}`}
                              onClick={() => toggleSimKeyword(kw)}
                            >
                              {checked ? <Check size={12} /> : '+'}
                              {kw}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {result.analysis.matchedKeywords.length > 0 && (
                    <div>
                      <h3 style={{ margin: '0 0 0.45rem', fontSize: '0.88rem', color: 'var(--text-success)' }}>
                        Matched Keywords ({result.analysis.matchedKeywords.length})
                      </h3>
                      <div className="chip-row">
                        {result.analysis.matchedKeywords.map((kw) => (
                          <span key={kw} className="skill-tag matched">
                            <CheckCircle2 size={12} />
                            {kw}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {result.analysis.tailoredBullets.length > 0 && (
                    <div>
                      <h3 style={{ margin: '0 0 0.45rem', fontSize: '0.88rem' }}>
                        Tailored Resume Bullets for This Role
                      </h3>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        {result.analysis.tailoredBullets.map((bullet, idx) => (
                          <div key={idx} className="bullet-card">
                            <span>{bullet}</span>
                            <button
                              type="button"
                              className="icon-btn"
                              style={{ minWidth: '32px', minHeight: '32px' }}
                              aria-label="Copy tailored bullet"
                              onClick={() => copyText(bullet, `bullet-${idx}`)}
                            >
                              {copiedKey === `bullet-${idx}` ? <Check size={14} color="var(--brand-teal)" /> : <Copy size={14} />}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {result.analysis.improvements.length > 0 && (
                    <div>
                      <h3 style={{ margin: '0 0 0.45rem', fontSize: '0.88rem' }}>Actionable ATS Tips</h3>
                      <ul style={{ margin: 0, paddingLeft: '1.15rem', fontSize: '0.83rem', color: 'var(--text-secondary)' }}>
                        {result.analysis.improvements.map((tip, i) => (
                          <li key={i} style={{ marginBottom: '0.3rem' }}>
                            {tip}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {activeTab === 'cover' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <p style={{ margin: 0, fontSize: '0.83rem', color: 'var(--text-secondary)' }}>
                Generate a tailored cover letter or crisp LinkedIn recruiter DM using your active resume and this job description.
              </p>

              <div className="form-grid-2">
                <div className="field">
                  <label htmlFor="cover-format">Format</label>
                  <select
                    id="cover-format"
                    className="select"
                    value={coverFormat}
                    onChange={(e) => setCoverFormat(e.target.value as 'cover-letter' | 'cold-dm')}
                  >
                    <option value="cover-letter">Full Cover Letter</option>
                    <option value="cold-dm">LinkedIn Cold DM</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="cover-tone">Tone</label>
                  <select
                    id="cover-tone"
                    className="select"
                    value={coverTone}
                    onChange={(e) => setCoverTone(e.target.value)}
                  >
                    <option value="Professional">Professional</option>
                    <option value="Enthusiastic">Enthusiastic</option>
                    <option value="Concise">Concise &amp; Direct</option>
                  </select>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-primary"
                disabled={generatingCover}
                onClick={handleGenerateCover}
              >
                <Sparkles size={16} />
                {generatingCover
                  ? 'Drafting...'
                  : coverFormat === 'cold-dm'
                    ? 'Generate Recruiter Cold DM'
                    : 'Generate Tailored Cover Letter'}
              </button>

              {coverContent && (
                <div className="field">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="badge badge-source">Engine: {coverEngine}</span>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ minHeight: '32px', padding: '0.25rem 0.65rem', fontSize: '0.78rem' }}
                      onClick={() => copyText(coverContent, 'cover-copy')}
                    >
                      {copiedKey === 'cover-copy' ? <Check size={14} /> : <Copy size={14} />}
                      {copiedKey === 'cover-copy' ? 'Copied' : 'Copy Text'}
                    </button>
                  </div>
                  <textarea
                    aria-label="Generated cover letter"
                    className="textarea"
                    rows={10}
                    value={coverContent}
                    onChange={(e) => setCoverContent(e.target.value)}
                  />
                </div>
              )}
            </div>
          )}

          {activeTab === 'interview' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <p style={{ margin: 0, fontSize: '0.83rem', color: 'var(--text-secondary)' }}>
                Practice targeted technical, system design, and behavioral questions tailored to this role and your skill gaps.
              </p>

              <button
                type="button"
                className="btn btn-primary"
                disabled={generatingPrep}
                onClick={handleGenerateInterview}
              >
                <HelpCircle size={16} />
                {generatingPrep ? 'Generating Questions...' : questions.length ? 'Regenerate Questions' : 'Generate Mock Interview Questions'}
              </button>

              {questions.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  <span className="badge badge-source" style={{ alignSelf: 'flex-start' }}>
                    Engine: {prepEngine}
                  </span>
                  {questions.map((q, idx) => (
                    <div
                      key={idx}
                      style={{
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '12px',
                        padding: '0.85rem',
                      }}
                    >
                      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.4rem' }}>
                        <span className="badge badge-package">{q.category}</span>
                        <span className="badge badge-deadline">{q.focusTopic}</span>
                      </div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 600, marginBottom: '0.4rem' }}>
                        {idx + 1}. {q.question}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        <strong>Strategy:</strong> {q.tip}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </dialog>
  );
};
