import { Job } from '../models/Job.js';

export function detectJobLanguage(title = '', description = '') {
  const sample = `${title} ${description.slice(0, 500)}`.toLowerCase();

  // Devanagari script -> Hindi
  if (/[\u0900-\u097F]/.test(sample)) return 'hi';
  // Japanese Kana/Kanji
  if (/[\u3040-\u30FF\u4E00-\u9FAF]/.test(sample)) return 'ja';

  // German indicators (common in Arbeitnow feed)
  if (
    /\(m\/w\/d\)|\(w\/m\/d\)|\(d\/m\/w\)|\b(entwickler|mitarbeiter|werkstudent|gesucht|für unser|wir suchen|und|mit|sowie|kenntnisse|erfahrung|deutschland|vollzeit|teilzeit)\b/i.test(
      sample
    )
  ) {
    return 'de';
  }

  // French indicators
  if (/\b(développeur|ingénieur|nous recherchons|avec|pour|poste|expérience|compétences|temps plein)\b/i.test(sample)) {
    return 'fr';
  }

  // Spanish indicators
  if (/\b(desarrollador|ingeniero|buscamos|requisitos|experiencia|empresa|tiempo completo|conocimiento)\b/i.test(sample)) {
    return 'es';
  }

  // Portuguese indicators
  if (/\b(desenvolvedor|engenheiro|vaga|requisitos|experiência|conhecimento|tempo integral)\b/i.test(sample)) {
    return 'pt';
  }

  return 'en';
}

export async function translateText(text, targetLang) {
  const input = String(text || '').trim();
  if (!input || !targetLang || targetLang === 'original') return input;

  const trimmed = input.slice(0, 1800);
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
    targetLang
  )}&dt=t&q=${encodeURIComponent(trimmed)}`;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
    if (!res.ok) return input;
    const data = await res.json();
    if (!Array.isArray(data?.[0])) return input;
    const translated = data[0].map((seg) => (Array.isArray(seg) ? seg[0] : '')).join('');
    return translated.trim() || input;
  } catch {
    return input;
  }
}

async function runPool(items, concurrency, fn) {
  const results = new Array(items.length);
  let idx = 0;

  async function worker() {
    while (idx < items.length) {
      const current = idx++;
      results[current] = await fn(items[current], current);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

export async function localizeJobs(jobs, targetLang = 'en', { fullDetails = false } = {}) {
  if (!targetLang || targetLang === 'original' || !Array.isArray(jobs) || jobs.length === 0) {
    return jobs;
  }

  return runPool(jobs, 6, async (job) => {
    const sourceLang = job.language || detectJobLanguage(job.title, job.description);
    if (sourceLang === targetLang) {
      return { ...job, language: sourceLang };
    }

    const existing = job.translations?.[targetLang];
    const hasDetailsCached =
      !fullDetails ||
      ((!job.responsibilities?.length || existing?.responsibilities?.length) &&
        (!job.requirements?.length || existing?.requirements?.length));

    if (existing?.title && existing?.description && hasDetailsCached) {
      return {
        ...job,
        language: sourceLang,
        title: existing.title,
        description: existing.description,
        location: existing.location || job.location,
        jobType: existing.jobType || job.jobType,
        experienceLevel: existing.experienceLevel || job.experienceLevel,
        responsibilities: existing.responsibilities?.length ? existing.responsibilities : job.responsibilities,
        requirements: existing.requirements?.length ? existing.requirements : job.requirements,
      };
    }

    // Translate core card fields in parallel
    const [tTitle, tDesc, tLoc, tType, tExp] = await Promise.all([
      existing?.title ? Promise.resolve(existing.title) : translateText(job.title, targetLang),
      existing?.description
        ? Promise.resolve(existing.description)
        : translateText((job.description || '').slice(0, 1400), targetLang),
      existing?.location ? Promise.resolve(existing.location) : translateText(job.location, targetLang),
      existing?.jobType ? Promise.resolve(existing.jobType) : translateText(job.jobType, targetLang),
      existing?.experienceLevel
        ? Promise.resolve(existing.experienceLevel)
        : translateText(job.experienceLevel, targetLang),
    ]);

    let tResp = existing?.responsibilities || [];
    let tReq = existing?.requirements || [];

    if (fullDetails) {
      if (job.responsibilities?.length && !tResp.length) {
        tResp = await Promise.all(job.responsibilities.map((r) => translateText(r, targetLang)));
      }
      if (job.requirements?.length && !tReq.length) {
        tReq = await Promise.all(job.requirements.map((r) => translateText(r, targetLang)));
      }
    }

    const cachedPayload = {
      title: tTitle,
      description: tDesc,
      location: tLoc,
      jobType: tType,
      experienceLevel: tExp,
      responsibilities: tResp,
      requirements: tReq,
    };

    // Persist translation cache in MongoDB asynchronously
    Job.updateOne(
      { _id: job._id || job.id },
      { $set: { language: sourceLang, [`translations.${targetLang}`]: cachedPayload } }
    ).catch(() => {});

    return {
      ...job,
      language: sourceLang,
      title: tTitle,
      description: tDesc,
      location: tLoc,
      jobType: tType,
      experienceLevel: tExp,
      responsibilities: tResp.length ? tResp : job.responsibilities,
      requirements: tReq.length ? tReq : job.requirements,
    };
  });
}
