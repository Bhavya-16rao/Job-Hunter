import express from 'express';
import multer from 'multer';
import { Job } from '../models/Job.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import {
  analyzeResumeForJob,
  conductMockInterviewTurn,
  extractResumeText,
  extractSkillsFromJobText,
  generateCoverLetterOrDm,
  generateInterviewPrep,
  generateSkillRoadmap,
} from '../services/atsService.js';

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

function handleUpload(req, res, next) {
  upload.single('resume')(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'Resume file must be 5 MB or smaller.' });
      }
      return res.status(400).json({ error: err.message || 'Resume upload failed.' });
    }
    next();
  });
}

function serializeVault(user) {
  return (user.resumes || []).map((r) => ({
    id: r._id.toString(),
    label: r.label,
    fileName: r.fileName,
    wordCount: r.wordCount,
    fileUrl: r.fileUrl || '',
    createdAt: r.createdAt,
  }));
}

// POST /api/ats/upload-resume — Parse PDF/DOCX/TXT resume & save to Resume Vault if signed in
router.post('/upload-resume', optionalAuth, handleUpload, async (req, res) => {
  try {
    let resumeText = '';
    let resumeFileName = 'Pasted Resume';
    const label = String(req.body?.label || '').trim();

    if (req.file) {
      resumeText = await extractResumeText(req.file);
      resumeFileName = req.file.originalname;
    } else if (req.body?.resumeText && String(req.body.resumeText).trim()) {
      resumeText = String(req.body.resumeText).trim();
      resumeFileName = String(req.body.resumeFileName || 'Pasted Resume');
    } else {
      return res.status(400).json({ error: 'Please upload a PDF/DOCX/TXT resume or paste resume text.' });
    }

    const clipped = resumeText.slice(0, 25000);
    const wordCount = clipped.split(/\s+/).filter(Boolean).length;

    let resumes = [];
    let activeResumeId = null;

    if (req.user) {
      req.user.resumeText = clipped;
      req.user.resumeFileName = resumeFileName;
      req.user.resumeUpdatedAt = new Date();

      const versionLabel = label || resumeFileName.replace(/\.(pdf|docx|txt|md)$/i, '') || 'Resume';
      if (req.user.resumes.length >= 5) {
        req.user.resumes.shift();
      }
      req.user.resumes.push({
        label: versionLabel.slice(0, 80),
        fileName: resumeFileName,
        text: clipped,
        wordCount,
      });
      const added = req.user.resumes[req.user.resumes.length - 1];
      req.user.activeResumeId = added._id.toString();
      await req.user.save();

      resumes = serializeVault(req.user);
      activeResumeId = req.user.activeResumeId;
    }

    return res.json({
      message: 'Resume processed successfully.',
      resumeText: clipped,
      resumeFileName,
      wordCount,
      savedToProfile: Boolean(req.user),
      resumes,
      activeResumeId,
    });
  } catch (err) {
    console.error('Resume upload error:', err);
    return res.status(400).json({ error: err.message || 'Could not process resume.' });
  }
});

// POST /api/ats/analyze — Compute ATS score & right keywords for a selected job role
router.post('/analyze', optionalAuth, handleUpload, async (req, res) => {
  try {
    const jobId = String(req.body?.jobId || '').trim();
    if (!jobId) {
      return res.status(400).json({ error: 'jobId is required to analyze ATS compatibility.' });
    }

    const job = await Job.findById(jobId).lean();
    if (!job) {
      return res.status(404).json({ error: 'Job role not found.' });
    }

    let resumeText = '';
    let resumeFileName = req.user?.resumeFileName || 'Uploaded Resume';

    if (req.file) {
      resumeText = await extractResumeText(req.file);
      resumeFileName = req.file.originalname;
      if (req.user) {
        const clipped = resumeText.slice(0, 25000);
        const wordCount = clipped.split(/\s+/).filter(Boolean).length;
        req.user.resumeText = clipped;
        req.user.resumeFileName = resumeFileName;
        req.user.resumeUpdatedAt = new Date();
        if (req.user.resumes.length >= 5) req.user.resumes.shift();
        req.user.resumes.push({
          label: resumeFileName.replace(/\.(pdf|docx|txt|md)$/i, '').slice(0, 80),
          fileName: resumeFileName,
          text: clipped,
          wordCount,
        });
        req.user.activeResumeId = req.user.resumes[req.user.resumes.length - 1]._id.toString();
        await req.user.save();
      }
    } else if (req.body?.resumeText && String(req.body.resumeText).trim()) {
      resumeText = String(req.body.resumeText).trim();
      if (req.user && req.body?.saveToProfile === 'true') {
        req.user.resumeText = resumeText.slice(0, 25000);
        req.user.resumeFileName = 'Pasted Resume';
        req.user.resumeUpdatedAt = new Date();
        await req.user.save();
      }
    } else if (req.user?.resumeText) {
      resumeText = req.user.resumeText;
    }

    if (!resumeText || resumeText.length < 30) {
      return res.status(400).json({
        error: 'Please upload your resume (PDF, DOCX, TXT) or paste your resume text to run the ATS check.',
      });
    }

    const analysis = await analyzeResumeForJob(resumeText, job);

    return res.json({
      jobId,
      jobTitle: job.title,
      company: job.company,
      resumeFileName,
      resumeText,
      analysis,
    });
  } catch (err) {
    console.error('ATS analyze error:', err);
    return res.status(500).json({ error: err.message || 'ATS analysis failed.' });
  }
});

// POST /api/ats/cover-letter — Generate tailored cover letter or cold DM
router.post('/cover-letter', optionalAuth, async (req, res) => {
  try {
    const { jobId, tone = 'Professional', format = 'cover-letter', resumeText: bodyResume } = req.body;
    const job = await Job.findById(jobId).lean();
    if (!job) return res.status(404).json({ error: 'Job role not found.' });

    const resumeText = (bodyResume && String(bodyResume).trim()) || req.user?.resumeText || '';
    const result = await generateCoverLetterOrDm({ resumeText, job, tone, format });
    return res.json(result);
  } catch (err) {
    console.error('Cover letter error:', err);
    return res.status(500).json({ error: 'Could not generate cover letter.' });
  }
});

// POST /api/ats/interview-prep — Generate targeted mock interview questions
router.post('/interview-prep', optionalAuth, async (req, res) => {
  try {
    const { jobId, resumeText: bodyResume } = req.body;
    const job = await Job.findById(jobId).lean();
    if (!job) return res.status(404).json({ error: 'Job role not found.' });

    const resumeText = (bodyResume && String(bodyResume).trim()) || req.user?.resumeText || '';
    const result = await generateInterviewPrep({ resumeText, job });
    return res.json(result);
  } catch (err) {
    console.error('Interview prep error:', err);
    return res.status(500).json({ error: 'Could not generate interview questions.' });
  }
});

// POST /api/ats/analyze-external — Analyze any pasted external Job Description or URL
router.post('/analyze-external', optionalAuth, async (req, res) => {
  try {
    const title = String(req.body?.title || 'External Role').trim();
    const company = String(req.body?.company || 'External Company').trim();
    const url = String(req.body?.url || '').trim();
    let jobDescription = String(req.body?.jobDescription || '').trim();
    const resumeText = String(req.body?.resumeText || req.user?.resumeText || '').trim();

    if (!jobDescription && url) {
      try {
        const pageRes = await fetch(url, {
          signal: AbortSignal.timeout(4500),
          headers: { 'User-Agent': 'Mozilla/5.0 JobHunterBot/1.0' },
        });
        if (pageRes.ok) {
          const html = await pageRes.text();
          jobDescription = html
            .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
            .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ' ')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s{2,}/g, ' ')
            .trim()
            .slice(0, 5000);
        }
      } catch {
        // Ignore blocked/JS-only pages; ask user to paste text if empty
      }
    }

    if (!jobDescription || jobDescription.length < 30) {
      return res.status(400).json({
        error: 'Could not read text from that URL (many job boards block bots). Please paste the Job Description text directly.',
      });
    }
    if (!resumeText || resumeText.length < 30) {
      return res.status(400).json({
        error: 'Please upload or paste your resume first to score against this external job.',
      });
    }

    const skills = extractSkillsFromJobText(`${title} ${jobDescription}`);
    const virtualJob = {
      title,
      company,
      location: 'External Posting',
      packageDisplay: 'See posting',
      roleCategory: 'Software Engineering',
      skills,
      keywords: skills.slice(0, 6),
      description: jobDescription,
    };

    const analysis = await analyzeResumeForJob(resumeText, virtualJob);
    return res.json({
      title,
      company,
      url,
      extractedSkills: skills,
      analysis,
    });
  } catch (err) {
    console.error('Analyze external JD error:', err);
    return res.status(500).json({ error: 'Failed to analyze external job description.' });
  }
});

// POST /api/ats/roadmap — 3-week skill gap learning roadmap
router.post('/roadmap', optionalAuth, async (req, res) => {
  try {
    const { jobId, missingSkills = [], roleTitle, company } = req.body;
    let resolvedTitle = roleTitle || 'Software Engineer';
    let resolvedCompany = company || '';
    if (jobId) {
      const job = await Job.findById(jobId).lean();
      if (job) {
        resolvedTitle = job.title;
        resolvedCompany = job.company;
      }
    }
    const result = await generateSkillRoadmap({
      missingSkills,
      roleTitle: resolvedTitle,
      company: resolvedCompany,
    });
    return res.json(result);
  } catch (err) {
    console.error('Roadmap error:', err);
    return res.status(500).json({ error: 'Could not generate skill roadmap.' });
  }
});

// POST /api/ats/mock-interview-chat — Interactive live Q&A turn
router.post('/mock-interview-chat', optionalAuth, async (req, res) => {
  try {
    const { jobId, history = [], candidateAnswer = '', resumeText: bodyResume } = req.body;
    const job = await Job.findById(jobId).lean();
    if (!job) return res.status(404).json({ error: 'Job role not found.' });

    const resumeText = (bodyResume && String(bodyResume).trim()) || req.user?.resumeText || '';
    const turn = await conductMockInterviewTurn({
      job,
      resumeText,
      history,
      candidateAnswer: String(candidateAnswer || '').trim(),
    });
    return res.json(turn);
  } catch (err) {
    console.error('Mock interview chat error:', err);
    return res.status(500).json({ error: 'Mock interview turn failed.' });
  }
});

// GET /api/ats/resume — Fetch saved active resume & vault versions
router.get('/resume', requireAuth, async (req, res) => {
  return res.json({
    resumeText: req.user.resumeText || '',
    resumeFileName: req.user.resumeFileName || '',
    resumeUpdatedAt: req.user.resumeUpdatedAt || null,
    activeResumeId: req.user.activeResumeId || null,
    resumes: serializeVault(req.user),
  });
});

// PUT /api/ats/resumes/:id/activate — Switch active resume version from vault
router.put('/resumes/:id/activate', requireAuth, async (req, res) => {
  const version = req.user.resumes.id(req.params.id);
  if (!version) {
    return res.status(404).json({ error: 'Resume version not found in vault.' });
  }
  req.user.resumeText = version.text;
  req.user.resumeFileName = version.fileName;
  req.user.resumeUpdatedAt = version.createdAt;
  req.user.activeResumeId = version._id.toString();
  await req.user.save();

  return res.json({
    resumeText: version.text,
    resumeFileName: version.fileName,
    activeResumeId: req.user.activeResumeId,
    resumes: serializeVault(req.user),
    message: `Switched active resume to ${version.label}.`,
  });
});

// DELETE /api/ats/resumes/:id — Delete a resume version from vault
router.delete('/resumes/:id', requireAuth, async (req, res) => {
  const version = req.user.resumes.id(req.params.id);
  if (!version) {
    return res.status(404).json({ error: 'Resume version not found.' });
  }
  version.deleteOne();
  if (req.user.activeResumeId === req.params.id) {
    const latest = req.user.resumes[req.user.resumes.length - 1];
    req.user.activeResumeId = latest ? latest._id.toString() : null;
    req.user.resumeText = latest ? latest.text : '';
    req.user.resumeFileName = latest ? latest.fileName : '';
  }
  await req.user.save();

  return res.json({
    resumeText: req.user.resumeText,
    resumeFileName: req.user.resumeFileName,
    activeResumeId: req.user.activeResumeId,
    resumes: serializeVault(req.user),
  });
});

// DELETE /api/ats/resume — Remove active saved resume
router.delete('/resume', requireAuth, async (req, res) => {
  req.user.resumeText = '';
  req.user.resumeFileName = '';
  req.user.resumeUpdatedAt = null;
  req.user.activeResumeId = null;
  await req.user.save();
  return res.json({ message: 'Saved resume removed.' });
});

export default router;
