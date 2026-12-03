import express from 'express';
import { Job } from '../models/Job.js';
import { Application } from '../models/Application.js';
import { requireAuth } from '../middleware/auth.js';
import { queryJobs } from '../services/jobService.js';
import { extractSkillsFromJobText } from '../services/atsService.js';
import { sendSavedSearchDigestEmail } from '../services/emailService.js';

const router = express.Router();

// GET /api/tools/salary-insights — Package analytics across role categories & experience levels
router.get('/salary-insights', async (_req, res) => {
  try {
    const jobs = await Job.find({ packageMaxLPA: { $gt: 0 } }).lean();

    const byRoleMap = new Map();
    const byExpMap = new Map();

    for (const job of jobs) {
      const mid = (job.packageMinLPA + job.packageMaxLPA) / 2;
      const role = job.roleCategory || 'Software Engineering';
      if (!byRoleMap.has(role)) byRoleMap.set(role, []);
      byRoleMap.get(role).push(mid);

      const exp = job.experienceLevel || 'Mid-Level';
      if (!byExpMap.has(exp)) byExpMap.set(exp, []);
      byExpMap.get(exp).push(mid);
    }

    const summarize = (map) =>
      Array.from(map.entries())
        .map(([label, vals]) => {
          const sorted = [...vals].sort((a, b) => a - b);
          const avg = Math.round(vals.reduce((s, v) => s + v, 0) / vals.length);
          const median = Math.round(sorted[Math.floor(sorted.length / 2)]);
          const max = Math.round(sorted[sorted.length - 1]);
          return { label, count: vals.length, avgLPA: avg, medianLPA: median, maxLPA: max };
        })
        .sort((a, b) => b.avgLPA - a.avgLPA);

    return res.json({
      totalSamples: jobs.length,
      usdPerInrLPA: 1200, // approx purchasing-adjusted conversion for quick UI toggle ($1.2k ≈ 1 LPA)
      byRole: summarize(byRoleMap),
      byExperience: summarize(byExpMap),
    });
  } catch (err) {
    console.error('Salary insights error:', err);
    return res.status(500).json({ error: 'Failed to calculate salary insights.' });
  }
});

// POST /api/tools/saved-searches — Save a filter preset & alert preference
router.post('/saved-searches', requireAuth, async (req, res) => {
  try {
    const { name, q = '', skill = '', role = 'All', location = 'All', minPackage = 0, remoteOnly = false } = req.body;
    const label = String(name || `${skill || role || q || 'Tech Roles'} (${location})`).trim().slice(0, 80);

    if (req.user.savedSearches.length >= 10) {
      req.user.savedSearches.shift();
    }
    req.user.savedSearches.push({
      name: label,
      q,
      skill,
      role,
      location,
      minPackage: Number(minPackage) || 0,
      remoteOnly: Boolean(remoteOnly),
      emailAlert: true,
    });
    await req.user.save();

    return res.json({
      savedSearches: req.user.savedSearches.map((s) => ({
        id: s._id.toString(),
        name: s.name,
        q: s.q,
        skill: s.skill,
        role: s.role,
        location: s.location,
        minPackage: s.minPackage,
        remoteOnly: s.remoteOnly,
        emailAlert: s.emailAlert,
        createdAt: s.createdAt,
      })),
      message: `Saved search "${label}".`,
    });
  } catch (err) {
    return res.status(500).json({ error: 'Could not save search preset.' });
  }
});

// DELETE /api/tools/saved-searches/:id
router.delete('/saved-searches/:id', requireAuth, async (req, res) => {
  const item = req.user.savedSearches.id(req.params.id);
  if (!item) return res.status(404).json({ error: 'Saved search not found.' });
  item.deleteOne();
  await req.user.save();
  return res.json({
    savedSearches: req.user.savedSearches.map((s) => ({
      id: s._id.toString(),
      name: s.name,
      q: s.q,
      skill: s.skill,
      role: s.role,
      location: s.location,
      minPackage: s.minPackage,
      remoteOnly: s.remoteOnly,
      emailAlert: s.emailAlert,
      createdAt: s.createdAt,
    })),
  });
});

// POST /api/tools/saved-searches/send-digest — Email latest matches for a saved search
router.post('/saved-searches/send-digest', requireAuth, async (req, res) => {
  try {
    const searchId = String(req.body?.searchId || '');
    const preset = searchId ? req.user.savedSearches.id(searchId) : req.user.savedSearches[0];
    if (!preset) {
      return res.status(404).json({ error: 'Save a search filter first before sending an email digest.' });
    }

    const { jobs } = await queryJobs({
      q: preset.q,
      skill: preset.skill,
      role: preset.role,
      location: preset.location,
      minPackage: preset.minPackage,
      remoteOnly: preset.remoteOnly,
    });

    if (jobs.length === 0) {
      return res.json({ sent: false, message: `No current matches for "${preset.name}".` });
    }

    await sendSavedSearchDigestEmail({
      to: req.user.email,
      name: req.user.name,
      searchName: preset.name,
      jobs,
    });

    return res.json({
      sent: true,
      message: `Sent ${jobs.length} matching roles for "${preset.name}" to ${req.user.email}.`,
    });
  } catch (err) {
    console.error('Saved search digest error:', err);
    return res.status(500).json({ error: err.message || 'Could not send search digest.' });
  }
});

// POST /api/tools/watchlist/toggle — Follow or unfollow a company
router.post('/watchlist/toggle', requireAuth, async (req, res) => {
  const company = String(req.body?.company || '').trim();
  if (!company) return res.status(400).json({ error: 'Company name is required.' });

  const idx = req.user.followedCompanies.findIndex((c) => c.toLowerCase() === company.toLowerCase());
  let following = false;
  if (idx === -1) {
    req.user.followedCompanies.push(company);
    following = true;
  } else {
    req.user.followedCompanies.splice(idx, 1);
    following = false;
  }
  await req.user.save();

  return res.json({ following, followedCompanies: req.user.followedCompanies });
});

// POST /api/tools/quick-save-external — Save any external URL / JD directly to Tracker (used by Career Studio & Chrome Extension)
router.post('/quick-save-external', requireAuth, async (req, res) => {
  try {
    const title = String(req.body?.title || 'External Role').trim();
    const company = String(req.body?.company || 'External Company').trim();
    const url = String(req.body?.url || '').trim();
    const description = String(req.body?.description || `Saved external job from ${url || 'web'}`).trim();
    const location = String(req.body?.location || 'External / Remote').trim();
    const packageDisplay = String(req.body?.packageDisplay || 'Unspecified').trim();

    const skills = extractSkillsFromJobText(`${title} ${description}`);
    const job = await Job.create({
      externalId: `ext-${req.user._id}-${Date.now()}`,
      source: 'external',
      title,
      company,
      location,
      isRemote: /remote/i.test(`${location} ${title}`),
      roleCategory: 'Software Engineering',
      jobType: 'Full-time',
      experienceLevel: 'Mid-Level',
      packageDisplay,
      packageMinLPA: 0,
      packageMaxLPA: 0,
      deadline: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      skills,
      keywords: skills.slice(0, 6),
      description,
      applyUrl: url,
      postedBy: req.user._id,
    });

    const jobId = job._id.toString();
    if (!req.user.savedJobIds.includes(jobId)) {
      req.user.savedJobIds.push(jobId);
      await req.user.save();
    }

    await Application.findOneAndUpdate(
      { userId: req.user._id, jobId: job._id },
      { $setOnInsert: { userId: req.user._id, jobId: job._id, status: 'Saved' } },
      { upsert: true }
    );

    return res.status(201).json({
      message: `Saved "${title}" at ${company} to your Tracker!`,
      jobId,
      savedJobIds: req.user.savedJobIds,
    });
  } catch (err) {
    console.error('Quick save external error:', err);
    return res.status(500).json({ error: 'Could not save external job.' });
  }
});

export default router;
