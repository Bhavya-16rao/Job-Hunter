import React, { useState } from 'react';
import {
  Bell,
  CalendarClock,
  CalendarPlus,
  ExternalLink,
  MapPin,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { downloadIcsEvent } from '../utils/ics';
import type {
  ApplicationAnalytics,
  ApplicationItem,
  ApplicationStatus,
  JobPosting,
  ReferralContact,
} from '../types';

interface ApplicationTrackerViewProps {
  applications: ApplicationItem[];
  analytics: ApplicationAnalytics | null;
  onUpdateApplication: (
    jobId: string,
    payload: {
      status?: ApplicationStatus;
      notes?: string;
      interviewDate?: string | null;
      referralContact?: ReferralContact;
    }
  ) => void;
  onUpdateGoal: (goal: number) => void;
  onDelete: (jobId: string) => void;
  onOpenJob: (job: JobPosting) => void;
  onSendReminders: () => Promise<void>;
}

const STATUSES: ApplicationStatus[] = ['Saved', 'Applied', 'Interview', 'Offer', 'Rejected'];

export const ApplicationTrackerView: React.FC<ApplicationTrackerViewProps> = ({
  applications,
  analytics,
  onUpdateApplication,
  onUpdateGoal,
  onDelete,
  onOpenJob,
  onSendReminders,
}) => {
  const [filterStatus, setFilterStatus] = useState<'All' | ApplicationStatus>('All');
  const [sendingReminders, setSendingReminders] = useState(false);
  const [editingNotesId, setEditingNotesId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [editingReferralId, setEditingReferralId] = useState<string | null>(null);
  const [refDraft, setRefDraft] = useState<ReferralContact>({
    name: '',
    role: '',
    contact: '',
    followUpDate: null,
  });

  const visibleApps =
    filterStatus === 'All' ? applications : applications.filter((a) => a.status === filterStatus);

  const counts = STATUSES.reduce(
    (acc, st) => {
      acc[st] = applications.filter((a) => a.status === st).length;
      return acc;
    },
    {} as Record<ApplicationStatus, number>
  );

  const handleReminders = async () => {
    setSendingReminders(true);
    try {
      await onSendReminders();
    } finally {
      setSendingReminders(false);
    }
  };

  const goalPct = analytics
    ? Math.min(100, Math.round((analytics.appliedThisWeek / Math.max(1, analytics.weeklyGoal)) * 100))
    : 0;

  return (
    <section aria-label="Application Tracker & Analytics">
      {/* Analytics Summary Strip */}
      {analytics && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))',
            gap: '0.8rem',
            marginBottom: '1.1rem',
          }}
        >
          <div className="studio-card" style={{ padding: '0.9rem 1rem', gap: '0.2rem' }}>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>
              Total Applied
            </span>
            <strong style={{ fontSize: '1.35rem', fontFamily: 'var(--font-mono)' }}>
              {analytics.totalApplied}
            </strong>
          </div>
          <div className="studio-card" style={{ padding: '0.9rem 1rem', gap: '0.2rem' }}>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>
              Response Rate
            </span>
            <strong style={{ fontSize: '1.35rem', fontFamily: 'var(--font-mono)', color: 'var(--brand-accent)' }}>
              {analytics.responseRate}%
            </strong>
          </div>
          <div className="studio-card" style={{ padding: '0.9rem 1rem', gap: '0.2rem' }}>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>
              Interview Rate
            </span>
            <strong style={{ fontSize: '1.35rem', fontFamily: 'var(--font-mono)', color: 'var(--text-success)' }}>
              {analytics.interviewRate}%
            </strong>
          </div>
          <div className="studio-card" style={{ padding: '0.9rem 1rem', gap: '0.2rem' }}>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>
              Avg ATS at Apply
            </span>
            <strong style={{ fontSize: '1.35rem', fontFamily: 'var(--font-mono)' }}>
              {analytics.avgAtsScore !== null ? `${analytics.avgAtsScore}%` : '—'}
            </strong>
          </div>
          <div className="studio-card" style={{ padding: '0.9rem 1rem', gap: '0.4rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>
                Weekly Goal
              </span>
              <select
                aria-label="Weekly application goal"
                className="select"
                style={{ width: 'auto', minHeight: '26px', padding: '0.1rem 0.4rem', fontSize: '0.75rem' }}
                value={analytics.weeklyGoal}
                onChange={(e) => onUpdateGoal(Number(e.target.value))}
              >
                {[3, 5, 10, 15, 20].map((g) => (
                  <option key={g} value={g}>
                    {g}/wk
                  </option>
                ))}
              </select>
            </div>
            <div style={{ fontSize: '0.84rem', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
              {analytics.appliedThisWeek} / {analytics.weeklyGoal} applied
            </div>
            <div className="bar-track">
              <div className="bar-fill" style={{ width: `${goalPct}%`, background: '#059669' }} />
            </div>
          </div>
        </div>
      )}

      <div className="tracker-banner">
        <div>
          <h2 style={{ margin: '0 0 0.25rem', fontSize: '1.25rem' }}>Application Pipeline &amp; Referral CRM</h2>
          <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
            Track interviews, log referral contacts, export deadlines to Calendar (`.ics`), and trigger email alerts.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          disabled={sendingReminders}
          onClick={handleReminders}
        >
          <Bell size={15} />
          {sendingReminders ? 'Sending Alerts...' : 'Email Upcoming Deadline Alerts'}
        </button>
      </div>

      {/* Pipeline stage filter pills */}
      <div className="chip-row" style={{ marginBottom: '1.2rem' }}>
        <button
          type="button"
          className={`chip ${filterStatus === 'All' ? 'active' : ''}`}
          onClick={() => setFilterStatus('All')}
        >
          All ({applications.length})
        </button>
        {STATUSES.map((st) => (
          <button
            key={st}
            type="button"
            className={`chip ${filterStatus === st ? 'active' : ''}`}
            onClick={() => setFilterStatus(st)}
          >
            {st} ({counts[st] || 0})
          </button>
        ))}
      </div>

      {visibleApps.length === 0 ? (
        <div
          style={{
            textAlign: 'center',
            padding: '2.5rem',
            background: 'var(--bg-surface)',
            borderRadius: '14px',
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          No applications in this stage yet. Save or track jobs from Explore Jobs or Career Studio!
        </div>
      ) : (
        <div className="jobs-grid">
          {visibleApps.map((app) => {
            const deadlineStr = new Date(app.job.deadline).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            });
            const isEditingNote = editingNotesId === app.jobId;
            const isEditingRef = editingReferralId === app.jobId;
            const interviewInputVal = app.interviewDate
              ? new Date(app.interviewDate).toISOString().split('T')[0]
              : '';

            return (
              <article key={app.id} className="job-card">
                <div className="job-card-top">
                  <div>
                    <div className="job-company-row">
                      <span>{app.job.company}</span>
                      {app.atsScoreAtApply !== null && app.atsScoreAtApply !== undefined && (
                        <span className="badge badge-ats">{app.atsScoreAtApply}% ATS</span>
                      )}
                    </div>
                    <h3 className="job-title">{app.job.title}</h3>
                  </div>
                  <select
                    aria-label={`Status for ${app.job.title}`}
                    className="select"
                    style={{ width: 'auto', minHeight: '34px', padding: '0.25rem 0.55rem', fontSize: '0.8rem' }}
                    value={app.status}
                    onChange={(e) =>
                      onUpdateApplication(app.jobId, { status: e.target.value as ApplicationStatus })
                    }
                  >
                    {STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                  <span className="badge badge-package">
                    {app.job.packageDisplay}
                  </span>
                  <span className="badge badge-deadline">
                    <CalendarClock size={12} /> {deadlineStr}
                  </span>
                  <span className="meta-item" style={{ fontSize: '0.78rem' }}>
                    <MapPin size={13} /> {app.job.location}
                  </span>
                </div>

                {/* Interview Date & Calendar Export */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                  <label style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                    Interview:
                  </label>
                  <input
                    type="date"
                    aria-label={`Interview date for ${app.job.title}`}
                    className="input"
                    style={{ minHeight: '32px', padding: '0.2rem 0.5rem', fontSize: '0.78rem', width: 'auto', flex: 1 }}
                    value={interviewInputVal}
                    onChange={(e) =>
                      onUpdateApplication(app.jobId, { interviewDate: e.target.value || null })
                    }
                  />
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ minWidth: '32px', minHeight: '32px' }}
                    title="Export deadline/interview to Calendar (.ics)"
                    onClick={() =>
                      downloadIcsEvent({
                        title: app.interviewDate
                          ? `Interview: ${app.job.title} at ${app.job.company}`
                          : `Deadline: ${app.job.title} at ${app.job.company}`,
                        description: app.notes || `Package: ${app.job.packageDisplay}`,
                        dateIso: app.interviewDate || app.job.deadline,
                        location: app.job.location,
                        fileName: `${app.job.company.replace(/\s+/g, '_')}.ics`,
                      })
                    }
                  >
                    <CalendarPlus size={14} />
                  </button>
                </div>

                {/* Referral / Outreach Contact */}
                {isEditingRef ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', padding: '0.6rem', background: 'var(--bg-subtle)', borderRadius: '10px' }}>
                    <input
                      className="input"
                      style={{ minHeight: '34px', fontSize: '0.8rem' }}
                      placeholder="Contact Name (e.g. Priya Nair)"
                      value={refDraft.name}
                      onChange={(e) => setRefDraft((d) => ({ ...d, name: e.target.value }))}
                    />
                    <input
                      className="input"
                      style={{ minHeight: '34px', fontSize: '0.8rem' }}
                      placeholder="Role (e.g. Senior Engineer / Recruiter)"
                      value={refDraft.role}
                      onChange={(e) => setRefDraft((d) => ({ ...d, role: e.target.value }))}
                    />
                    <input
                      className="input"
                      style={{ minHeight: '34px', fontSize: '0.8rem' }}
                      placeholder="Email or LinkedIn URL"
                      value={refDraft.contact}
                      onChange={(e) => setRefDraft((d) => ({ ...d, contact: e.target.value }))}
                    />
                    <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'flex-end' }}>
                      <button type="button" className="btn btn-ghost" style={{ minHeight: '30px' }} onClick={() => setEditingReferralId(null)}>
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ minHeight: '30px' }}
                        onClick={() => {
                          onUpdateApplication(app.jobId, { referralContact: refDraft });
                          setEditingReferralId(null);
                        }}
                      >
                        Save Contact
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{
                      justifyContent: 'flex-start',
                      minHeight: '32px',
                      padding: '0.3rem 0.55rem',
                      fontSize: '0.78rem',
                      border: '1px dashed var(--border-subtle)',
                    }}
                    onClick={() => {
                      setEditingReferralId(app.jobId);
                      setRefDraft(
                        app.referralContact || { name: '', role: '', contact: '', followUpDate: null }
                      );
                    }}
                  >
                    <UserPlus size={13} />
                    {app.referralContact?.name
                      ? `Referral: ${app.referralContact.name} (${app.referralContact.role || 'Contact'})`
                      : 'Add referral / recruiter contact'}
                  </button>
                )}

                {/* Notes */}
                {isEditingNote ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                    <textarea
                      className="textarea"
                      rows={3}
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="Add interview rounds or follow-up notes..."
                    />
                    <div style={{ display: 'flex', gap: '0.45rem', justifyContent: 'flex-end' }}>
                      <button type="button" className="btn btn-ghost" onClick={() => setEditingNotesId(null)}>
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => {
                          onUpdateApplication(app.jobId, { notes: noteDraft });
                          setEditingNotesId(null);
                        }}
                      >
                        Save Note
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    onClick={() => {
                      setEditingNotesId(app.jobId);
                      setNoteDraft(app.notes || '');
                    }}
                    style={{
                      background: 'var(--bg-subtle)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '9px',
                      padding: '0.55rem 0.7rem',
                      fontSize: '0.8rem',
                      color: app.notes ? 'var(--text-primary)' : 'var(--text-muted)',
                      cursor: 'pointer',
                    }}
                  >
                    {app.notes || 'Click to add interview or follow-up notes...'}
                  </div>
                )}

                <div className="job-card-footer">
                  <button type="button" className="btn btn-secondary" style={{ flex: 1, minHeight: '36px' }} onClick={() => onOpenJob(app.job)}>
                    Open ATS &amp; Prep
                  </button>
                  {app.job.applyUrl && (
                    <a
                      href={app.job.applyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="icon-btn"
                      style={{ minWidth: '36px', minHeight: '36px' }}
                      aria-label="Open application portal"
                    >
                      <ExternalLink size={14} />
                    </a>
                  )}
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ minWidth: '36px', minHeight: '36px' }}
                    aria-label="Remove from tracker"
                    onClick={() => onDelete(app.jobId)}
                  >
                    <Trash2 size={14} color="var(--text-danger)" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
