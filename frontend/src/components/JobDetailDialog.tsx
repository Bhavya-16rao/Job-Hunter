import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  Building2,
  CalendarClock,
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  HelpCircle,
  Mail,
  MapPin,
  MessageSquare,
  Send,
  Sliders,
  Sparkles,
  Star,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../api';
import { downloadIcsEvent } from '../utils/ics';
import type {
  ApplicationStatus,
  AtsAnalyzeResponse,
  InterviewQuestion,
  JobPosting,
  ResumeVersion,
  RoadmapWeek,
} from '../types';

interface JobDetailDialogProps {
  job: JobPosting | null;
  savedResumeText: string;
  savedResumeName: string;
  isSaved: boolean;
  isFollowingCompany: boolean;
  isAuthenticated: boolean;
  currentAppStatus: ApplicationStatus | null;
  resumes: ResumeVersion[];
  onClose: () => void;
  onToggleSave: (jobId: string) => void;
  onToggleFollowCompany: (company: string) => void;
  onStatusChange: (jobId: string, status: ApplicationStatus, atsScore?: number | null) => void;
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
  isFollowingCompany,
  isAuthenticated,
  currentAppStatus,
  resumes,
  onClose,
  onToggleSave,
  onToggleFollowCompany,
  onStatusChange,
  onResumeUpdated,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);

  const [activeTab, setActiveTab] = useState<'ats' | 'cover' | 'interview' | 'roadmap'>('ats');

  // ATS state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pasteText, setPasteText] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<AtsAnalyzeResponse | null>(null);
  const [copiedKey, setCopiedKey] = useState('');
  const [simulatedKeywords, setSimulatedKeywords] = useState<string[]>([]);

  // Cover letter / Cold DM state
  const [coverTone, setCoverTone] = useState('Professional');
  const [coverFormat, setCoverFormat] = useState<'cover-letter' | 'cold-dm'>('cover-letter');
  const [coverContent, setCoverContent] = useState('');
  const [coverEngine, setCoverEngine] = useState('');
  const [generatingCover, setGeneratingCover] = useState(false);

  // Interview Prep + Live Mock Chat state
  const [interviewMode, setInterviewMode] = useState<'questions' | 'chat'>('questions');
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [prepEngine, setPrepEngine] = useState('');
  const [generatingPrep, setGeneratingPrep] = useState(false);

  const [chatHistory, setChatHistory] = useState<Array<{ role: 'interviewer' | 'candidate'; content: string; score?: number; feedback?: string }>>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  // Roadmap state
  const [roadmapWeeks, setRoadmapWeeks] = useState<RoadmapWeek[]>([]);
  const [roadmapEngine, setRoadmapEngine] = useState('');
  const [generatingRoadmap, setGeneratingRoadmap] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (job && !dialog.open) dialog.showModal();
    else if (!job && dialog.open) dialog.close();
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
    setChatHistory([]);
    setRoadmapWeeks([]);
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

  const handleStartMockChat = async () => {
    if (!job) return;
    setChatLoading(true);
    setError('');
    try {
      const res = await api.mockInterviewChat({
        jobId: job.id,
        history: [],
        candidateAnswer: '',
        resumeText: savedResumeText || pasteText,
      });
      setChatHistory([{ role: 'interviewer', content: res.nextQuestion, feedback: res.feedback }]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not start mock interview.');
    } finally {
      setChatLoading(false);
    }
  };

  const handleSendChatAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!job || !chatInput.trim()) return;
    const answer = chatInput.trim();
    const updatedHistory = [...chatHistory, { role: 'candidate' as const, content: answer }];
    setChatHistory(updatedHistory);
    setChatInput('');
    setChatLoading(true);
    try {
      const res = await api.mockInterviewChat({
        jobId: job.id,
        history: updatedHistory.map((m) => ({ role: m.role, content: m.content })),
        candidateAnswer: answer,
        resumeText: savedResumeText || pasteText,
      });
      setChatHistory((prev) => [
        ...prev,
        {
          role: 'interviewer',
          content: res.nextQuestion,
          score: res.score,
          feedback: res.feedback,
        },
      ]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not evaluate answer.');
    } finally {
      setChatLoading(false);
    }
  };

  const handleGenerateRoadmap = async () => {
    if (!job) return;
    setGeneratingRoadmap(true);
    setError('');
    try {
      const missing = result?.analysis.missingKeywords.length
        ? result.analysis.missingKeywords
        : job.skills.slice(0, 4);
      const res = await api.generateRoadmap({
        jobId: job.id,
        missingSkills: missing,
        roleTitle: job.title,
        company: job.company,
      });
      setRoadmapWeeks(res.weeks);
      setRoadmapEngine(res.engine);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not generate roadmap.');
    } finally {
      setGeneratingRoadmap(false);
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
      `ATS Score: ${result.analysis.atsScore}/100 (Simulated: ${simulatedScore}/100)`,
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
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.35rem' }}>
            <span className="badge badge-source" style={{ textTransform: 'capitalize' }}>
              {job.source} live
            </span>
            <span className="badge badge-package">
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

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
          {isAuthenticated && (
            <select
              aria-label="Track application status"
              className="select"
              style={{ width: 'auto', minHeight: '38px', padding: '0.3rem 0.65rem', fontSize: '0.82rem' }}
              value={currentAppStatus || ''}
              onChange={(e) => {
                if (e.target.value) {
                  onStatusChange(
                    job.id,
                    e.target.value as ApplicationStatus,
                    result?.analysis.atsScore ?? null
                  );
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
            className="icon-btn"
            title={isFollowingCompany ? `Unfollow ${job.company}` : `Follow ${job.company}`}
            aria-label={`Follow ${job.company}`}
            aria-pressed={isFollowingCompany}
            onClick={() => onToggleFollowCompany(job.company)}
          >
            <Star size={16} fill={isFollowingCompany ? '#d97706' : 'none'} color={isFollowingCompany ? '#d97706' : 'currentColor'} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="Export deadline to Calendar (.ics)"
            aria-label="Export deadline to calendar"
            onClick={() =>
              downloadIcsEvent({
                title: `Deadline: ${job.title} at ${job.company}`,
                description: `Package: ${job.packageDisplay}\nApply: ${job.applyUrl || 'Job Hunter'}`,
                dateIso: job.deadline,
                location: job.location,
                fileName: `${job.company.replace(/\s+/g, '_')}_deadline.ics`,
              })
            }
          >
            <CalendarPlus size={16} />
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ minHeight: '38px', padding: '0.35rem 0.75rem', fontSize: '0.82rem' }}
            onClick={() => onToggleSave(job.id)}
            aria-pressed={isSaved}
          >
            <Bookmark size={15} fill={isSaved ? 'currentColor' : 'none'} />
            {isSaved ? 'Saved' : 'Save'}
          </button>
          <button type="button" className="icon-btn" aria-label="Close job details" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
      </div>

      <div className="job-modal-body">
        {/* Left column: Real-time Job Description */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
          <section>
            <h2 style={{ fontSize: '0.95rem', margin: '0 0 0.5rem' }}>Required Skills &amp; Keywords</h2>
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
            <h2 style={{ fontSize: '0.95rem', margin: '0 0 0.5rem' }}>Role Description</h2>
            <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-secondary)', whiteSpace: 'pre-line' }}>
              {job.description}
            </p>
          </section>

          {job.responsibilities?.length > 0 && (
            <section>
              <h2 style={{ fontSize: '0.95rem', margin: '0 0 0.5rem' }}>Key Responsibilities</h2>
              <ul style={{ margin: 0, paddingLeft: '1.2rem', color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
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
              <h2 style={{ fontSize: '0.95rem', margin: '0 0 0.5rem' }}>Requirements</h2>
              <ul style={{ margin: 0, paddingLeft: '1.2rem', color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
                {job.requirements.map((item, i) => (
                  <li key={i} style={{ marginBottom: '0.35rem' }}>
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {job.applyUrl && (
            <div style={{ paddingTop: '0.4rem' }}>
              <a
                href={job.applyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary"
              >
                Apply on Company Portal
                <ExternalLink size={15} />
              </a>
            </div>
          )}
        </div>

        {/* Right column: AI Career Copilot */}
        <aside className="ats-panel" aria-label="ATS Analyzer, Cover Letter, Interview, and Roadmap">
          <div className="tabs" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }} role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'ats'}
              className={`tab-btn ${activeTab === 'ats' ? 'active' : ''}`}
              onClick={() => setActiveTab('ats')}
            >
              <Sparkles size={13} style={{ verticalAlign: 'middle', marginRight: 3 }} />
              ATS
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'cover'}
              className={`tab-btn ${activeTab === 'cover' ? 'active' : ''}`}
              onClick={() => setActiveTab('cover')}
            >
              <Mail size={13} style={{ verticalAlign: 'middle', marginRight: 3 }} />
              Cover
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'interview'}
              className={`tab-btn ${activeTab === 'interview' ? 'active' : ''}`}
              onClick={() => setActiveTab('interview')}
            >
              <HelpCircle size={13} style={{ verticalAlign: 'middle', marginRight: 3 }} />
              Interview
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'roadmap'}
              className={`tab-btn ${activeTab === 'roadmap' ? 'active' : ''}`}
              onClick={() => setActiveTab('roadmap')}
            >
              <GraduationCap size={13} style={{ verticalAlign: 'middle', marginRight: 3 }} />
              Roadmap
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
                  style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.35rem' }}
                >
                  <Upload size={21} color="var(--brand-accent)" />
                  <span style={{ fontSize: '0.86rem', fontWeight: 600 }}>
                    {selectedFile
                      ? `Selected: ${selectedFile.name}`
                      : savedResumeName
                        ? `Active resume: ${savedResumeName} (click to replace)`
                        : 'Drop PDF, DOCX, or TXT resume here'}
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
                  {analyzing ? 'Analyzing...' : result ? 'Re-Run ATS Score' : 'Check ATS Score'}
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => setShowPasteBox((v) => !v)}>
                  <FileText size={15} />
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
                      style={{ '--score': displayScore, '--ring-color': ringColor } as React.CSSProperties}
                    >
                      <span>{displayScore}</span>
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '0.98rem', fontWeight: 700 }}>
                        {simulatedKeywords.length > 0
                          ? `Simulated: ${displayScore}/100 (+${displayScore - result.analysis.atsScore})`
                          : result.analysis.verdict}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.12rem' }}>
                        {result.resumeFileName} · {result.analysis.wordCount} words
                      </div>
                      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.4rem' }}>
                        <span className="badge badge-source">Engine: {result.analysis.engine}</span>
                        <button
                          type="button"
                          className="badge badge-package"
                          style={{ cursor: 'pointer' }}
                          onClick={exportTailoredBrief}
                        >
                          <Download size={11} /> Export Brief
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Section-by-Section Audit */}
                  {result.analysis.sectionAudit && result.analysis.sectionAudit.length > 0 && (
                    <div
                      style={{
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '12px',
                        padding: '0.85rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.6rem',
                      }}
                    >
                      <h3 style={{ margin: 0, fontSize: '0.84rem' }}>Section-by-Section Resume Audit</h3>
                      {result.analysis.sectionAudit.map((sec) => (
                        <div key={sec.section} className="bar-row">
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                            <span style={{ fontWeight: 600 }}>{sec.section}</span>
                            <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>
                              {sec.score}% · {sec.status}
                            </span>
                          </div>
                          <div className="bar-track">
                            <div
                              className="bar-fill"
                              style={{
                                width: `${sec.score}%`,
                                background: sec.score >= 70 ? '#059669' : sec.score >= 45 ? '#d97706' : '#be123c',
                              }}
                            />
                          </div>
                          <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{sec.note}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* What-If Simulator */}
                  {result.analysis.missingKeywords.length > 0 && (
                    <div
                      style={{
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '12px',
                        padding: '0.85rem',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                        <h3 style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-warning)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <Sliders size={14} />
                          Missing Keywords ({result.analysis.missingKeywords.length})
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
                      <h3 style={{ margin: '0 0 0.4rem', fontSize: '0.85rem', color: 'var(--text-success)' }}>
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
                      <h3 style={{ margin: '0 0 0.4rem', fontSize: '0.85rem' }}>Tailored Resume Bullets</h3>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                        {result.analysis.tailoredBullets.map((bullet, idx) => (
                          <div key={idx} className="bullet-card">
                            <span>{bullet}</span>
                            <button
                              type="button"
                              className="icon-btn"
                              style={{ minWidth: '30px', minHeight: '30px' }}
                              aria-label="Copy tailored bullet"
                              onClick={() => copyText(bullet, `bullet-${idx}`)}
                            >
                              {copiedKey === `bullet-${idx}` ? <Check size={13} color="var(--text-success)" /> : <Copy size={13} />}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {activeTab === 'cover' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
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
                    <option value="Concise">Concise</option>
                  </select>
                </div>
              </div>

              <button type="button" className="btn btn-primary" disabled={generatingCover} onClick={handleGenerateCover}>
                <Sparkles size={15} />
                {generatingCover ? 'Drafting...' : 'Generate Draft'}
              </button>

              {coverContent && (
                <div className="field">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="badge badge-source">Engine: {coverEngine}</span>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ minHeight: '30px', padding: '0.2rem 0.6rem', fontSize: '0.76rem' }}
                      onClick={() => copyText(coverContent, 'cover-copy')}
                    >
                      {copiedKey === 'cover-copy' ? <Check size={13} /> : <Copy size={13} />}
                      {copiedKey === 'cover-copy' ? 'Copied' : 'Copy'}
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
              <div className="tabs">
                <button
                  type="button"
                  className={`tab-btn ${interviewMode === 'questions' ? 'active' : ''}`}
                  onClick={() => setInterviewMode('questions')}
                >
                  <HelpCircle size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  Practice Questions
                </button>
                <button
                  type="button"
                  className={`tab-btn ${interviewMode === 'chat' ? 'active' : ''}`}
                  onClick={() => setInterviewMode('chat')}
                >
                  <MessageSquare size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  Live Mock Chat
                </button>
              </div>

              {interviewMode === 'questions' ? (
                <>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={generatingPrep}
                    onClick={handleGenerateInterview}
                  >
                    {generatingPrep ? 'Generating...' : questions.length ? 'Regenerate Questions' : 'Generate Role Questions'}
                  </button>
                  {questions.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                      <span className="badge badge-source" style={{ alignSelf: 'flex-start' }}>
                        Engine: {prepEngine}
                      </span>
                      {questions.map((q, idx) => (
                        <div
                          key={idx}
                          style={{
                            background: 'var(--bg-surface)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: '10px',
                            padding: '0.8rem',
                          }}
                        >
                          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.35rem' }}>
                            <span className="badge badge-package">{q.category}</span>
                            <span className="badge badge-deadline">{q.focusTopic}</span>
                          </div>
                          <div style={{ fontSize: '0.88rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                            {idx + 1}. {q.question}
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                            <strong>Tip:</strong> {q.tip}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <>
                  {chatHistory.length === 0 ? (
                    <button type="button" className="btn btn-primary" disabled={chatLoading} onClick={handleStartMockChat}>
                      <MessageSquare size={15} />
                      {chatLoading ? 'Starting Interview...' : 'Start Live AI Mock Interview'}
                    </button>
                  ) : (
                    <>
                      <div className="chat-box">
                        {chatHistory.map((m, i) => (
                          <div key={i} className={`chat-msg ${m.role}`}>
                            {m.score ? (
                              <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-success)', marginBottom: '0.25rem' }}>
                                Answer Score: {m.score}/10 — {m.feedback}
                              </div>
                            ) : m.feedback ? (
                              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>
                                {m.feedback}
                              </div>
                            ) : null}
                            <div>{m.content}</div>
                          </div>
                        ))}
                      </div>
                      <form onSubmit={handleSendChatAnswer} style={{ display: 'flex', gap: '0.45rem' }}>
                        <input
                          type="text"
                          className="input"
                          placeholder="Type your interview answer..."
                          value={chatInput}
                          onChange={(e) => setChatInput(e.target.value)}
                          disabled={chatLoading}
                        />
                        <button type="submit" className="btn btn-primary" disabled={chatLoading || !chatInput.trim()}>
                          <Send size={15} />
                        </button>
                      </form>
                    </>
                  )}
                </>
              )}
            </div>
          )}

          {activeTab === 'roadmap' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                Generate a focused 3-week study &amp; project roadmap to close your skill gaps for {job.title}.
              </p>
              <button type="button" className="btn btn-primary" disabled={generatingRoadmap} onClick={handleGenerateRoadmap}>
                <GraduationCap size={16} />
                {generatingRoadmap ? 'Building Roadmap...' : roadmapWeeks.length ? 'Rebuild Roadmap' : 'Build 3-Week Skill Roadmap'}
              </button>

              {roadmapWeeks.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  <span className="badge badge-source" style={{ alignSelf: 'flex-start' }}>
                    Engine: {roadmapEngine}
                  </span>
                  {roadmapWeeks.map((wk) => (
                    <div
                      key={wk.week}
                      style={{
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '10px',
                        padding: '0.85rem',
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: '0.9rem', marginBottom: '0.35rem' }}>
                        {wk.week}: {wk.focus}
                      </div>
                      <ul style={{ margin: '0 0 0.45rem', paddingLeft: '1.1rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        {wk.topics.map((t, idx) => (
                          <li key={idx}>{t}</li>
                        ))}
                      </ul>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-success)', fontWeight: 600 }}>
                        Mini Project: {wk.miniProject}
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
