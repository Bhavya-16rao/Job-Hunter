import React, { useState } from 'react';
import { Bell, CalendarClock, ExternalLink, IndianRupee, MapPin, Trash2 } from 'lucide-react';
import type { ApplicationItem, ApplicationStatus, JobPosting } from '../types';

interface ApplicationTrackerViewProps {
  applications: ApplicationItem[];
  onUpdateStatus: (jobId: string, status: ApplicationStatus, notes?: string) => void;
  onDelete: (jobId: string) => void;
  onOpenJob: (job: JobPosting) => void;
  onSendReminders: () => Promise<void>;
}

const STATUSES: ApplicationStatus[] = ['Saved', 'Applied', 'Interview', 'Offer', 'Rejected'];

export const ApplicationTrackerView: React.FC<ApplicationTrackerViewProps> = ({
  applications,
  onUpdateStatus,
  onDelete,
  onOpenJob,
  onSendReminders,
}) => {
  const [filterStatus, setFilterStatus] = useState<'All' | ApplicationStatus>('All');
  const [sendingReminders, setSendingReminders] = useState(false);
  const [editingNotesId, setEditingNotesId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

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

  return (
    <section aria-label="Application Tracker">
      <div className="tracker-banner">
        <div>
          <h2 style={{ margin: '0 0 0.25rem', fontSize: '1.3rem' }}>Application Pipeline Tracker</h2>
          <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
            Track every saved and applied role from bookmark to offer, and trigger email deadline alerts.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          disabled={sendingReminders}
          onClick={handleReminders}
        >
          <Bell size={16} />
          {sendingReminders ? 'Sending Alerts...' : 'Email Me Upcoming Deadline Alerts'}
        </button>
      </div>

      {/* Pipeline stage filter pills */}
      <div className="chip-row" style={{ marginBottom: '1.25rem' }}>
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
            borderRadius: '16px',
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          No applications in this stage yet. Save or track jobs from the Explore Jobs tab!
        </div>
      ) : (
        <div className="jobs-grid">
          {visibleApps.map((app) => {
            const deadlineStr = new Date(app.job.deadline).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            });
            const isEditing = editingNotesId === app.jobId;

            return (
              <article key={app.id} className="job-card">
                <div className="job-card-top">
                  <div>
                    <div className="job-company-row">
                      <span>{app.job.company}</span>
                    </div>
                    <h3 className="job-title">{app.job.title}</h3>
                  </div>
                  <select
                    aria-label={`Status for ${app.job.title}`}
                    className="select"
                    style={{ width: 'auto', minHeight: '34px', padding: '0.25rem 0.55rem', fontSize: '0.8rem' }}
                    value={app.status}
                    onChange={(e) => onUpdateStatus(app.jobId, e.target.value as ApplicationStatus)}
                  >
                    {STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <span className="badge badge-package">
                    <IndianRupee size={12} /> {app.job.packageDisplay}
                  </span>
                  <span className="badge badge-deadline">
                    <CalendarClock size={12} /> {deadlineStr}
                  </span>
                  <span className="meta-item" style={{ fontSize: '0.78rem' }}>
                    <MapPin size={13} /> {app.job.location}
                  </span>
                </div>

                {isEditing ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <textarea
                      className="textarea"
                      rows={3}
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="Add recruiter name, interview rounds, or follow-up notes..."
                    />
                    <div style={{ display: 'flex', gap: '0.45rem', justifyContent: 'flex-end' }}>
                      <button type="button" className="btn btn-ghost" onClick={() => setEditingNotesId(null)}>
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => {
                          onUpdateStatus(app.jobId, app.status, noteDraft);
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
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '10px',
                      padding: '0.6rem 0.75rem',
                      fontSize: '0.82rem',
                      color: app.notes ? 'var(--text-primary)' : 'var(--text-muted)',
                      cursor: 'pointer',
                    }}
                  >
                    {app.notes || 'Click to add interview or follow-up notes...'}
                  </div>
                )}

                <div className="job-card-footer">
                  <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={() => onOpenJob(app.job)}>
                    Open ATS &amp; Prep
                  </button>
                  {app.job.applyUrl && (
                    <a
                      href={app.job.applyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="icon-btn"
                      aria-label="Open application portal"
                    >
                      <ExternalLink size={15} />
                    </a>
                  )}
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="Remove from tracker"
                    onClick={() => onDelete(app.jobId)}
                  >
                    <Trash2 size={15} color="var(--text-danger)" />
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
