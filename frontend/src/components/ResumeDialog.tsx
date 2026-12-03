import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, FileText, Layers, Trash2, Upload, X } from 'lucide-react';
import { api } from '../api';
import type { ResumeVersion } from '../types';

interface ResumeDialogProps {
  open: boolean;
  savedResumeName: string;
  savedResumeText: string;
  isAuthenticated: boolean;
  resumes: ResumeVersion[];
  activeResumeId: string | null;
  onClose: () => void;
  onResumeSaved: (
    text: string,
    fileName: string,
    vault?: { resumes: ResumeVersion[]; activeResumeId: string | null }
  ) => void;
  onResumeCleared: () => void;
}

export const ResumeDialog: React.FC<ResumeDialogProps> = ({
  open,
  savedResumeName,
  savedResumeText,
  isAuthenticated,
  resumes,
  activeResumeId,
  onClose,
  onResumeSaved,
  onResumeCleared,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);
  const [label, setLabel] = useState('');
  const [text, setText] = useState(savedResumeText);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    setText(savedResumeText);
  }, [savedResumeText, open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    setLoading(true);
    setError('');
    setSuccess('');
    try {
      const fd = new FormData();
      fd.append('resume', file);
      if (label.trim()) fd.append('label', label.trim());
      const res = await api.uploadResume(fd);
      onResumeSaved(res.resumeText, res.resumeFileName, {
        resumes: res.resumes || [],
        activeResumeId: res.activeResumeId || null,
      });
      setText(res.resumeText);
      setLabel('');
      setSuccess(`Loaded ${res.resumeFileName} (${res.wordCount} words). Live match scores updated!`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to parse resume file.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) {
      setError('Please upload a file or paste your resume content.');
      return;
    }
    setLoading(true);
    setError('');
    setSuccess('');
    try {
      const res = await api.uploadResume({
        resumeText: text.trim(),
        resumeFileName: label.trim() ? `${label.trim()}.txt` : savedResumeName || 'Pasted Resume',
        label: label.trim() || undefined,
      });
      onResumeSaved(res.resumeText, res.resumeFileName, {
        resumes: res.resumes || [],
        activeResumeId: res.activeResumeId || null,
      });
      setLabel('');
      setSuccess(`Resume active (${res.wordCount} words). Every job card now displays your live match score!`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save resume.');
    } finally {
      setLoading(false);
    }
  };

  const handleActivateVersion = async (id: string) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.activateResume(id);
      onResumeSaved(res.resumeText, res.resumeFileName, {
        resumes: res.resumes,
        activeResumeId: res.activeResumeId,
      });
      setText(res.resumeText);
      setSuccess(res.message);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not switch resume.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteVersion = async (id: string) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.deleteResumeVersion(id);
      onResumeSaved(res.resumeText, res.resumeFileName, {
        resumes: res.resumes,
        activeResumeId: res.activeResumeId,
      });
      setText(res.resumeText);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not delete resume version.');
    } finally {
      setLoading(false);
    }
  };

  const handleClear = async () => {
    setLoading(true);
    try {
      if (isAuthenticated) {
        await api.deleteResume();
      }
      onResumeCleared();
      setText('');
      setSuccess('Active resume cleared.');
    } catch {
      onResumeCleared();
    } finally {
      setLoading(false);
    }
  };

  const isOutside = (e: React.PointerEvent<HTMLDialogElement>) => {
    const d = dialogRef.current;
    if (!d) return false;
    const r = d.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="resume-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => {
        pressedOutsideRef.current = isOutside(e);
      }}
      onPointerUp={(e) => {
        if (pressedOutsideRef.current && isOutside(e)) onClose();
      }}
    >
      <div className="dialog-header">
        <div>
          <h1 id="resume-dialog-title" className="dialog-title">
            Resume Vault &amp; ATS Matcher
          </h1>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Keep multiple tailored resumes and switch versions per role
          </p>
        </div>
        <button type="button" className="icon-btn" aria-label="Close resume dialog" onClick={onClose}>
          <X size={18} />
        </button>
      </div>

      <div className="auth-body">
        {isAuthenticated && resumes.length > 0 && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem', fontWeight: 700, marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>
              <Layers size={14} color="var(--brand-teal)" />
              Saved Resume Versions ({resumes.length}/5)
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              {resumes.map((ver) => {
                const isActive = ver.id === activeResumeId;
                return (
                  <div
                    key={ver.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                      padding: '0.55rem 0.75rem',
                      borderRadius: '10px',
                      background: isActive ? 'var(--brand-teal-soft)' : 'var(--bg-subtle)',
                      border: `1px solid ${isActive ? 'rgba(13, 122, 113, 0.35)' : 'var(--border-subtle)'}`,
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.86rem', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {ver.label} {isActive && <span style={{ color: 'var(--brand-teal)', fontSize: '0.74rem' }}>· Active</span>}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {ver.fileName} · {ver.wordCount} words
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.35rem' }}>
                      {!isActive && (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ minHeight: '30px', padding: '0.2rem 0.6rem', fontSize: '0.76rem' }}
                          disabled={loading}
                          onClick={() => handleActivateVersion(ver.id)}
                        >
                          Use
                        </button>
                      )}
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ minWidth: '30px', minHeight: '30px' }}
                        aria-label={`Delete ${ver.label}`}
                        disabled={loading}
                        onClick={() => handleDeleteVersion(ver.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="field">
          <label htmlFor="resume-version-label">Version Label (optional)</label>
          <input
            id="resume-version-label"
            type="text"
            className="input"
            placeholder="e.g. Full Stack Resume, Data Science CV"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </div>

        <div className="dropzone">
          <input
            id="global-resume-input"
            type="file"
            accept=".pdf,.docx,.txt,.md"
            className="visually-hidden"
            onChange={(e) => handleFileUpload(e.target.files?.[0])}
          />
          <label
            htmlFor="global-resume-input"
            style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.45rem' }}
          >
            <Upload size={24} color="var(--brand-teal)" />
            <span style={{ fontWeight: 600 }}>
              {savedResumeName ? `Active: ${savedResumeName} (Click to upload new)` : 'Upload PDF, DOCX, or TXT Resume'}
            </span>
            <span className="hint-text">Up to 5 MB · Automatically parsed for ATS keywords</span>
          </label>
        </div>

        {error && <div className="alert-banner alert-error">{error}</div>}
        {success && (
          <div className="alert-banner alert-success">
            <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{success}</span>
          </div>
        )}

        <form onSubmit={handleSaveText} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div className="field">
            <label htmlFor="global-resume-textarea">
              <FileText size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              Or paste / edit extracted resume text
            </label>
            <textarea
              id="global-resume-textarea"
              className="textarea"
              rows={6}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Paste your skills, experience, projects, and education..."
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.6rem' }}>
            {savedResumeText ? (
              <button type="button" className="btn btn-secondary" disabled={loading} onClick={handleClear}>
                <Trash2 size={15} />
                Clear Active
              </button>
            ) : (
              <span />
            )}
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Processing...' : 'Save & Match All Jobs'}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
};
