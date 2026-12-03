import express from 'express';
import { Job } from '../models/Job.js';
import { Application } from '../models/Application.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { queryJobs, syncLiveExternalJobs } from '../services/jobService.js';
import { quickMatchScore } from '../services/atsService.js';
import { localizeJobs } from '../services/translationService.js';

const router = express.Router();

// GET /api/jobs — Real-time filtered jobs by skill, role, location, package, deadline
router.get('/', optionalAuth, async (req, res) => {
  try {
    const {
      q = '',
      skill = '',
      role = '',
      location = '',
      jobType = '',
      experience = '',
      minPackage = 0,
      remoteOnly = false,
      sort = 'deadline',
      sync = 'false',
      language = 'en',
    } = req.query;

    const { jobs, lastSyncedAt } = await queryJobs({
      q,
      skill,
      role,
      location,
      jobType,
      experience,
      minPackage: Number(minPackage) || 0,
      remoteOnly: remoteOnly === 'true',
      sort,
      sync: sync === 'true',
    });

    const userResumeText = req.user?.resumeText || '';
    const enriched = jobs.map((job) => ({
      ...job,
      id: job._id.toString(),
      postedBy: job.postedBy ? job.postedBy.toString() : null,
      quickMatch: userResumeText ? quickMatchScore(userResumeText, job) : null,
    }));

    const localized = await localizeJobs(enriched, String(language || 'en'));

    return res.json({
      jobs: localized,
      total: localized.length,
      language: String(language || 'en'),
      lastSyncedAt,
    });
  } catch (err) {
    console.error('GET /api/jobs error:', err);
    return res.status(500).json({ error: 'Failed to fetch live job listings.' });
  }
});

// POST /api/jobs — Recruiter / User Job Posting Portal
router.post('/', requireAuth, async (req, res) => {
  try {
    const {
      title,
      company,
      location,
      isRemote = false,
      roleCategory = 'Software Engineering',
      jobType = 'Full-time',
      experienceLevel = 'Mid-Level',
      packageDisplay,
      packageMinLPA = 0,
      packageMaxLPA = 0,
      deadline,
      skills = [],
      keywords = [],
      description,
      responsibilities = [],
      requirements = [],
      applyUrl = '',
    } = req.body;

    if (!title?.trim() || !company?.trim() || !location?.trim() || !packageDisplay?.trim() || !description?.trim()) {
      return res.status(400).json({
        error: 'Title, company, location, package, and description are required.',
      });
    }

    const deadlineDate = deadline ? new Date(deadline) : new Date(Date.now() + 21 * 24 * 60 * 60 * 1000);
    if (Number.isNaN(deadlineDate.getTime())) {
      return res.status(400).json({ error: 'Invalid deadline date.' });
    }

    const normalizedSkills = Array.isArray(skills)
      ? skills.map((s) => String(s).trim()).filter(Boolean)
      : String(skills).split(',').map((s) => s.trim()).filter(Boolean);

    const normalizedKeywords = Array.isArray(keywords)
      ? keywords.map((s) => String(s).trim()).filter(Boolean)
      : String(keywords).split(',').map((s) => s.trim()).filter(Boolean);

    const job = await Job.create({
      externalId: `user-${req.user._id}-${Date.now()}`,
      source: 'user',
      title: title.trim(),
      company: company.trim(),
      location: location.trim(),
      isRemote: Boolean(isRemote),
      roleCategory,
      jobType,
      experienceLevel,
      packageDisplay: packageDisplay.trim(),
      packageMinLPA: Number(packageMinLPA) || 0,
      packageMaxLPA: Number(packageMaxLPA) || Number(packageMinLPA) || 0,
      deadline: deadlineDate,
      postedAt: new Date(),
      skills: normalizedSkills,
      keywords: normalizedKeywords.length ? normalizedKeywords : normalizedSkills.slice(0, 6),
      description: description.trim(),
      responsibilities: Array.isArray(responsibilities) ? responsibilities.filter(Boolean) : [],
      requirements: Array.isArray(requirements) ? requirements.filter(Boolean) : [],
      applyUrl: applyUrl.trim(),
      postedBy: req.user._id,
    });

    return res.status(201).json({
      message: 'Job role published to live feed!',
      job: {
        ...job.toObject(),
        id: job._id.toString(),
        postedBy: req.user._id.toString(),
      },
    });
  } catch (err) {
    console.error('POST /api/jobs error:', err);
    return res.status(500).json({ error: 'Failed to publish job posting.' });
  }
});

// DELETE /api/jobs/:id — Delete a job posted by the current user
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const job = await Job.findById(req.params.id);
    if (!job) {
      return res.status(404).json({ error: 'Job not found.' });
    }
    if (!job.postedBy || job.postedBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'You can only delete jobs that you posted.' });
    }
    await job.deleteOne();
    await Application.deleteMany({ jobId: req.params.id });
    return res.json({ message: 'Job posting removed.' });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to delete job posting.' });
  }
});

// POST /api/jobs/sync — Trigger live sync from external job feeds
router.post('/sync', async (req, res) => {
  try {
    const query = String(req.body?.query || '');
    const result = await syncLiveExternalJobs({ force: true, query });
    return res.json({
      message: `Synced ${result.syncedCount} live external job postings.`,
      ...result,
    });
  } catch (err) {
    console.error('POST /api/jobs/sync error:', err);
    return res.status(500).json({ error: 'Could not sync external jobs.' });
  }
});

// GET /api/jobs/:id — Full job details
router.get('/:id', optionalAuth, async (req, res) => {
  try {
    const language = String(req.query.language || 'en');
    const job = await Job.findById(req.params.id).lean();
    if (!job) {
      return res.status(404).json({ error: 'Job role not found.' });
    }
    const userResumeText = req.user?.resumeText || '';
    const [localized] = await localizeJobs(
      [
        {
          ...job,
          id: job._id.toString(),
          postedBy: job.postedBy ? job.postedBy.toString() : null,
          quickMatch: userResumeText ? quickMatchScore(userResumeText, job) : null,
        },
      ],
      language,
      { fullDetails: true }
    );
    return res.json({ job: localized });
  } catch {
    return res.status(400).json({ error: 'Invalid job ID.' });
  }
});

// POST /api/jobs/:id/save — Toggle bookmark + sync with Application tracker
router.post('/:id/save', requireAuth, async (req, res) => {
  try {
    const jobId = req.params.id;
    const exists = await Job.exists({ _id: jobId });
    if (!exists) {
      return res.status(404).json({ error: 'Job not found.' });
    }

    const idx = req.user.savedJobIds.indexOf(jobId);
    let saved = false;
    if (idx === -1) {
      req.user.savedJobIds.push(jobId);
      saved = true;
      await Application.findOneAndUpdate(
        { userId: req.user._id, jobId },
        { $setOnInsert: { userId: req.user._id, jobId, status: 'Saved' } },
        { upsert: true }
      );
    } else {
      req.user.savedJobIds.splice(idx, 1);
      saved = false;
      await Application.deleteOne({ userId: req.user._id, jobId, status: 'Saved' });
    }
    await req.user.save();

    return res.json({ saved, savedJobIds: req.user.savedJobIds });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update saved job.' });
  }
});

export default router;
