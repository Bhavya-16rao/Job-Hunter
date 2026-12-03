import express from 'express';
import { Application } from '../models/Application.js';
import { Job } from '../models/Job.js';
import { User } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { sendDeadlineReminderEmail } from '../services/emailService.js';

const router = express.Router();

function formatApp(a) {
  return {
    id: a._id.toString(),
    jobId: a.jobId._id.toString(),
    status: a.status,
    notes: a.notes || '',
    appliedAt: a.appliedAt,
    interviewDate: a.interviewDate,
    reminderSent: Boolean(a.reminderSent),
    atsScoreAtApply: a.atsScoreAtApply ?? null,
    referralContact: a.referralContact || { name: '', role: '', contact: '', followUpDate: null },
    updatedAt: a.updatedAt,
    job: {
      ...a.jobId,
      id: a.jobId._id.toString(),
    },
  };
}

// GET /api/applications — List tracked applications for current user
router.get('/', requireAuth, async (req, res) => {
  try {
    const apps = await Application.find({ userId: req.user._id })
      .populate('jobId')
      .sort({ updatedAt: -1 })
      .lean();

    const formatted = apps.filter((a) => a.jobId).map(formatApp);
    return res.json({ applications: formatted });
  } catch (err) {
    console.error('GET /api/applications error:', err);
    return res.status(500).json({ error: 'Failed to load application tracker.' });
  }
});

// GET /api/applications/analytics — Pipeline conversion metrics & weekly goal
router.get('/analytics', requireAuth, async (req, res) => {
  try {
    const apps = await Application.find({ userId: req.user._id }).lean();
    const byStatus = { Saved: 0, Applied: 0, Interview: 0, Offer: 0, Rejected: 0 };
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    let appliedThisWeek = 0;
    let atsSum = 0;
    let atsCount = 0;

    for (const app of apps) {
      if (byStatus[app.status] !== undefined) byStatus[app.status] += 1;
      if (app.appliedAt && new Date(app.appliedAt).getTime() >= weekAgo) {
        appliedThisWeek += 1;
      }
      if (typeof app.atsScoreAtApply === 'number') {
        atsSum += app.atsScoreAtApply;
        atsCount += 1;
      }
    }

    const totalApplied = byStatus.Applied + byStatus.Interview + byStatus.Offer + byStatus.Rejected;
    const responses = byStatus.Interview + byStatus.Offer + byStatus.Rejected;
    const responseRate = totalApplied > 0 ? Math.round((responses / totalApplied) * 100) : 0;
    const interviewRate = totalApplied > 0 ? Math.round(((byStatus.Interview + byStatus.Offer) / totalApplied) * 100) : 0;

    return res.json({
      totalTracked: apps.length,
      totalApplied,
      byStatus,
      responseRate,
      interviewRate,
      avgAtsScore: atsCount > 0 ? Math.round(atsSum / atsCount) : null,
      appliedThisWeek,
      weeklyGoal: req.user.weeklyGoal || 5,
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to compute analytics.' });
  }
});

// PUT /api/applications/goal — Update weekly application target
router.put('/goal', requireAuth, async (req, res) => {
  const goal = Math.max(1, Math.min(50, Number(req.body?.weeklyGoal) || 5));
  req.user.weeklyGoal = goal;
  await req.user.save();
  return res.json({ weeklyGoal: goal });
});

// PUT /api/applications/:jobId — Upsert status/notes/interviewDate/referralContact
router.put('/:jobId', requireAuth, async (req, res) => {
  try {
    const { jobId } = req.params;
    const { status, notes, interviewDate, atsScoreAtApply, referralContact } = req.body;

    const jobExists = await Job.exists({ _id: jobId });
    if (!jobExists) {
      return res.status(404).json({ error: 'Job role not found.' });
    }

    const validStatuses = ['Saved', 'Applied', 'Interview', 'Offer', 'Rejected'];
    const update = {};
    if (status && validStatuses.includes(status)) {
      update.status = status;
      if (status === 'Applied') {
        update.appliedAt = new Date();
      }
    }
    if (typeof notes === 'string') {
      update.notes = notes.slice(0, 2000);
    }
    if (interviewDate !== undefined) {
      update.interviewDate = interviewDate ? new Date(interviewDate) : null;
    }
    if (typeof atsScoreAtApply === 'number') {
      update.atsScoreAtApply = atsScoreAtApply;
    }
    if (referralContact && typeof referralContact === 'object') {
      update.referralContact = {
        name: String(referralContact.name || '').slice(0, 100),
        role: String(referralContact.role || '').slice(0, 100),
        contact: String(referralContact.contact || '').slice(0, 160),
        followUpDate: referralContact.followUpDate ? new Date(referralContact.followUpDate) : null,
      };
    }

    const app = await Application.findOneAndUpdate(
      { userId: req.user._id, jobId },
      { $set: update, $setOnInsert: { userId: req.user._id, jobId } },
      { new: true, upsert: true }
    )
      .populate('jobId')
      .lean();

    if (!req.user.savedJobIds.includes(jobId)) {
      req.user.savedJobIds.push(jobId);
      await req.user.save();
    }

    return res.json({
      application: formatApp(app),
      savedJobIds: req.user.savedJobIds,
    });
  } catch (err) {
    console.error('PUT /api/applications error:', err);
    return res.status(500).json({ error: 'Failed to update application.' });
  }
});

// DELETE /api/applications/:jobId
router.delete('/:jobId', requireAuth, async (req, res) => {
  try {
    const { jobId } = req.params;
    await Application.deleteOne({ userId: req.user._id, jobId });
    req.user.savedJobIds = req.user.savedJobIds.filter((id) => id !== jobId);
    await req.user.save();
    return res.json({ message: 'Removed from tracker.', savedJobIds: req.user.savedJobIds });
  } catch {
    return res.status(500).json({ error: 'Failed to remove application.' });
  }
});

// POST /api/applications/send-reminders — On-demand deadline alert check for current user
router.post('/send-reminders', requireAuth, async (req, res) => {
  try {
    const now = new Date();
    const horizon = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const apps = await Application.find({
      userId: req.user._id,
      status: 'Saved',
    })
      .populate('jobId')
      .lean();

    const urgentJobs = apps
      .filter((a) => a.jobId && new Date(a.jobId.deadline) >= now && new Date(a.jobId.deadline) <= horizon)
      .map((a) => a.jobId);

    if (urgentJobs.length === 0) {
      return res.json({
        sent: false,
        count: 0,
        message: 'No saved jobs are closing within the next 7 days.',
      });
    }

    await sendDeadlineReminderEmail({
      to: req.user.email,
      name: req.user.name,
      jobs: urgentJobs,
    });

    await Application.updateMany(
      { userId: req.user._id, jobId: { $in: urgentJobs.map((j) => j._id) } },
      { $set: { reminderSent: true } }
    );

    return res.json({
      sent: true,
      count: urgentJobs.length,
      message: `Sent deadline alert for ${urgentJobs.length} upcoming job${urgentJobs.length > 1 ? 's' : ''} to ${req.user.email}.`,
    });
  } catch (err) {
    console.error('Send reminders error:', err);
    return res.status(500).json({ error: err.message || 'Failed to dispatch deadline reminder email.' });
  }
});

export async function runScheduledDeadlineReminders() {
  try {
    const now = new Date();
    const in48h = new Date(now.getTime() + 48 * 60 * 60 * 1000);

    const pendingApps = await Application.find({
      status: 'Saved',
      reminderSent: false,
    })
      .populate('jobId')
      .lean();

    const byUser = new Map();
    for (const app of pendingApps) {
      if (!app.jobId) continue;
      const d = new Date(app.jobId.deadline);
      if (d >= now && d <= in48h) {
        const uid = app.userId.toString();
        if (!byUser.has(uid)) byUser.set(uid, []);
        byUser.get(uid).push(app);
      }
    }

    for (const [uid, apps] of byUser.entries()) {
      const user = await User.findById(uid).lean();
      if (!user?.email) continue;
      await sendDeadlineReminderEmail({
        to: user.email,
        name: user.name,
        jobs: apps.map((a) => a.jobId),
      }).catch(() => {});
      await Application.updateMany(
        { _id: { $in: apps.map((a) => a._id) } },
        { $set: { reminderSent: true } }
      );
    }
  } catch (err) {
    console.warn('Scheduled reminder check skipped:', err.message);
  }
}

export default router;
