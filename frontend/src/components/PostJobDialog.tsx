import React, { useEffect, useRef, useState } from 'react';
import { Briefcase, X } from 'lucide-react';
import { api } from '../api';
import type { JobPosting } from '../types';

interface PostJobDialogProps {
  open: boolean;
  onClose: () => void;
  onJobCreated: (job: JobPosting) => void;
}

export const PostJobDialog: React.FC<PostJobDialogProps> = ({ open, onClose, onJobCreated }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);

  const [title, setTitle] = useState('');
  const [company, setCompany] = useState('');
  const [location, setLocation] = useState('');
  const [isRemote, setIsRemote] = useState(false);
  const [roleCategory, setRoleCategory] = useState('Full Stack');
  const [jobType, setJobType] = useState('Full-time');
  const [experienceLevel, setExperienceLevel] = useState('Mid-Level');
  const [packageDisplay, setPackageDisplay] = useState('');
  const [packageMaxLPA, setPackageMaxLPA] = useState('');
  const [deadline, setDeadline] = useState(() => {
    const d = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
    return d.toISOString().split('T')[0];
  });
  const [skills, setSkills] = useState('');
  const [description, setDescription] = useState('');
  const [applyUrl, setApplyUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await api.createJob({
        title,
        company,
        location,
        isRemote,
        roleCategory,
        jobType,
        experienceLevel,
        packageDisplay,
        packageMinLPA: Number(packageMaxLPA) ? Math.max(1, Number(packageMaxLPA) - 4) : 0,
        packageMaxLPA: Number(packageMaxLPA) || 0,
        deadline,
        skills,
        description,
        applyUrl,
      });
      onJobCreated(res.job);
      setTitle('');
      setCompany('');
      setLocation('');
      setPackageDisplay('');
      setPackageMaxLPA('');
      setSkills('');
      setDescription('');
      setApplyUrl('');
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to publish job.');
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
      className="post-job-dialog"
      aria-labelledby="post-job-title"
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
          <h1 id="post-job-title" className="dialog-title">
            Post a Job Opening
          </h1>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Publish a live role with package, skills, and application deadline
          </p>
        </div>
        <button type="button" className="icon-btn" aria-label="Close post job modal" onClick={onClose}>
          <X size={18} />
        </button>
      </div>

      <form className="auth-body" onSubmit={handleSubmit}>
        {error && <div className="alert-banner alert-error">{error}</div>}

        <div className="form-grid-2">
          <div className="field">
            <label htmlFor="pj-title">Job Title *</label>
            <input
              id="pj-title"
              className="input"
              required
              placeholder="e.g. Full Stack Engineer"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="pj-company">Company *</label>
            <input
              id="pj-company"
              className="input"
              required
              placeholder="e.g. Acme Tech"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
            />
          </div>
        </div>

        <div className="form-grid-3">
          <div className="field">
            <label htmlFor="pj-location">Location *</label>
            <input
              id="pj-location"
              className="input"
              required
              placeholder="Bangalore / Remote"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="pj-package">Package Display *</label>
            <input
              id="pj-package"
              className="input"
              required
              placeholder="₹18–26 LPA"
              value={packageDisplay}
              onChange={(e) => setPackageDisplay(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="pj-lpa">Max Package (LPA)</label>
            <input
              id="pj-lpa"
              type="number"
              min={0}
              className="input"
              placeholder="26"
              value={packageMaxLPA}
              onChange={(e) => setPackageMaxLPA(e.target.value)}
            />
          </div>
        </div>

        <div className="form-grid-4">
          <div className="field">
            <label htmlFor="pj-role">Category</label>
            <select id="pj-role" className="select" value={roleCategory} onChange={(e) => setRoleCategory(e.target.value)}>
              <option value="Full Stack">Full Stack</option>
              <option value="Frontend">Frontend</option>
              <option value="Backend">Backend</option>
              <option value="Data & AI">Data &amp; AI</option>
              <option value="DevOps & Cloud">DevOps &amp; Cloud</option>
              <option value="Mobile">Mobile</option>
              <option value="Security">Security</option>
              <option value="QA & Testing">QA &amp; Testing</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="pj-type">Type</label>
            <select id="pj-type" className="select" value={jobType} onChange={(e) => setJobType(e.target.value)}>
              <option value="Full-time">Full-time</option>
              <option value="Internship">Internship</option>
              <option value="Contract">Contract</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="pj-exp">Experience</label>
            <select id="pj-exp" className="select" value={experienceLevel} onChange={(e) => setExperienceLevel(e.target.value)}>
              <option value="Entry / Fresher">Entry / Fresher</option>
              <option value="Mid-Level">Mid-Level</option>
              <option value="Senior">Senior</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="pj-deadline">Deadline *</label>
            <input
              id="pj-deadline"
              type="date"
              className="input"
              required
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="pj-skills">Technical Skills (comma-separated)</label>
          <input
            id="pj-skills"
            className="input"
            placeholder="React, TypeScript, Node.js, MongoDB, AWS"
            value={skills}
            onChange={(e) => setSkills(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="pj-desc">Job Description *</label>
          <textarea
            id="pj-desc"
            className="textarea"
            rows={4}
            required
            placeholder="Describe responsibilities, tech stack, and candidate expectations..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="form-grid-split">
          <div className="field">
            <label htmlFor="pj-url">Application Link (optional)</label>
            <input
              id="pj-url"
              type="url"
              className="input"
              placeholder="https://company.com/careers/apply"
              value={applyUrl}
              onChange={(e) => setApplyUrl(e.target.value)}
            />
          </div>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', marginTop: '1.2rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={isRemote}
              onChange={(e) => setIsRemote(e.target.checked)}
              style={{ accentColor: '#10b981', width: 17, height: 17 }}
            />
            Remote Eligible
          </label>
        </div>

        <button type="submit" className="btn btn-primary" disabled={loading}>
          <Briefcase size={16} />
          {loading ? 'Publishing...' : 'Publish Job Posting'}
        </button>
      </form>
    </dialog>
  );
};
