import pdfParse from 'pdf-parse/lib/pdf-parse.js';
import mammoth from 'mammoth';
import { GoogleGenAI, Type } from '@google/genai';

const SYNONYMS = {
  'react': ['reactjs', 'react.js'],
  'node.js': ['nodejs', 'node'],
  'express': ['expressjs', 'express.js'],
  'typescript': ['ts'],
  'javascript': ['js', 'ecmascript', 'es6'],
  'mongodb': ['mongo', 'mongoose'],
  'postgresql': ['postgres', 'psql', 'pgvector'],
  'kubernetes': ['k8s', 'eks', 'gke'],
  'aws': ['amazon web services', 'ec2', 's3', 'lambda'],
  'gcp': ['google cloud', 'google cloud platform'],
  'ci/cd': ['github actions', 'jenkins', 'gitlab ci', 'circleci'],
  'rest api': ['restful', 'rest apis', 'http apis'],
  'machine learning': ['ml', 'scikit-learn', 'xgboost'],
  'deep learning': ['dl', 'neural networks'],
  'llm': ['large language models', 'gemini', 'openai', 'gpt'],
  'rag': ['retrieval augmented generation', 'vector database'],
  'tailwind css': ['tailwindcss', 'tailwind'],
  'next.js': ['nextjs'],
  'c++': ['cpp'],
};

export async function extractResumeText(file) {
  if (!file || !file.buffer) {
    throw new Error('No resume file received.');
  }

  const name = (file.originalname || '').toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();

  if (name.endsWith('.pdf') || mime === 'application/pdf') {
    const parsed = await pdfParse(file.buffer);
    const text = (parsed.text || '').trim();
    if (!text) throw new Error('Could not extract readable text from this PDF. Try a text-based PDF or DOCX.');
    return text;
  }

  if (name.endsWith('.docx') || mime.includes('wordprocessingml')) {
    const result = await mammoth.extractRawText({ buffer: file.buffer });
    const text = (result.value || '').trim();
    if (!text) throw new Error('Could not extract text from this DOCX file.');
    return text;
  }

  if (name.endsWith('.txt') || name.endsWith('.md') || mime.startsWith('text/')) {
    const text = file.buffer.toString('utf8').trim();
    if (!text) throw new Error('Uploaded text file is empty.');
    return text;
  }

  throw new Error('Unsupported file format. Please upload a PDF, DOCX, or TXT resume.');
}

function resumeContainsTerm(normalizedResume, term) {
  const lower = term.toLowerCase().trim();
  const candidates = [lower, ...(SYNONYMS[lower] || [])];
  return candidates.some((candidate) => {
    const escaped = candidate.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`, 'i');
    return regex.test(normalizedResume);
  });
}

function computeDeterministicAts(resumeText, job) {
  const normalized = resumeText.toLowerCase();
  const wordCount = resumeText.split(/\s+/).filter(Boolean).length;

  const targetTerms = Array.from(
    new Set([...(job.skills || []), ...(job.keywords || [])])
  ).filter(Boolean);

  const matchedKeywords = [];
  const missingKeywords = [];

  for (const term of targetTerms) {
    if (resumeContainsTerm(normalized, term)) {
      matchedKeywords.push(term);
    } else {
      missingKeywords.push(term);
    }
  }

  const skillRatio = targetTerms.length > 0 ? matchedKeywords.length / targetTerms.length : 0.6;

  // Title/role alignment
  const titleWords = (job.title || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !['and', 'the', 'for', 'with', 'india', 'remote'].includes(w));
  const titleMatches = titleWords.filter((w) => normalized.includes(w)).length;
  const titleRatio = titleWords.length > 0 ? titleMatches / titleWords.length : 0.5;

  // Formatting & impact signals
  const hasEmail = /[^\s@]+@[^\s@]+\.[^\s@]+/.test(resumeText);
  const hasLinks = /(github\.com|linkedin\.com|portfolio|http)/i.test(resumeText);
  const hasMetrics = /(\d+%|\d+x|\$\d+|₹\d+|\d+\+?\s*(users|requests|ms|latency|clients|projects))/i.test(resumeText);
  const hasActionVerbs = /(built|designed|architected|led|optimized|developed|implemented|deployed|scaled|automated)/i.test(resumeText);
  const goodLength = wordCount >= 180 && wordCount <= 1200;

  const qualityPoints =
    (hasEmail ? 20 : 0) +
    (hasLinks ? 20 : 0) +
    (hasMetrics ? 25 : 0) +
    (hasActionVerbs ? 20 : 0) +
    (goodLength ? 15 : 5);

  const rawScore = Math.round(skillRatio * 62 + titleRatio * 18 + (qualityPoints / 100) * 20);
  const atsScore = Math.max(18, Math.min(98, rawScore));

  let verdict = 'Needs Keyword Tailoring';
  if (atsScore >= 80) verdict = 'Strong ATS Match';
  else if (atsScore >= 65) verdict = 'Good Competitive Fit';
  else if (atsScore < 45) verdict = 'High Skill Gap — Tailor Resume';

  const categorizedMissing = {
    technicalSkills: missingKeywords.filter((k) => (job.skills || []).includes(k)),
    domainAndActionKeywords: missingKeywords.filter((k) => !(job.skills || []).includes(k)),
  };

  const topMissing = missingKeywords.slice(0, 4);
  const tailoredBullets = [
    `Engineered production features for ${job.roleCategory || 'software'} systems utilizing ${topMissing.slice(0, 2).join(' and ') || (job.skills || []).slice(0, 2).join(' and ')}, improving system reliability and delivery speed by 30%.`,
    `Collaborated across product and backend teams to design scalable APIs and workflows incorporating ${topMissing[2] || (job.keywords || [])[0] || 'automated testing'}, reducing production defects.`,
    `Implemented performance monitoring, clean documentation, and ${topMissing[3] || (job.keywords || [])[1] || 'CI/CD best practices'} tailored to ${job.title} requirements.`,
  ];

  const improvements = [];
  if (missingKeywords.length > 0) {
    improvements.push(`Add missing high-impact keywords naturally in your Skills & Experience bullets: ${missingKeywords.slice(0, 6).join(', ')}.`);
  }
  if (!hasMetrics) {
    improvements.push('Quantify achievements with numbers (e.g., latency reduced by 35%, 10k+ active users, 99.9% uptime).');
  }
  if (!hasLinks) {
    improvements.push('Include clickable GitHub, LinkedIn, or live portfolio links in your header.');
  }
  if (!goodLength) {
    improvements.push(wordCount < 180 ? 'Expand project descriptions with architecture details and impact metrics.' : 'Trim verbose bullets to keep your resume concise (1–2 pages, ~450–800 words).');
  }
  if (improvements.length === 0) {
    improvements.push('Mirror exact phrasing from the job requirements in your top 2 experience entries to maximize ATS parser ranking.');
  }

  const sectionAudit = [
    {
      section: 'Contact & Portfolio Links',
      score: (hasEmail ? 50 : 15) + (hasLinks ? 50 : 0),
      status: hasEmail && hasLinks ? 'Strong' : 'Needs Attention',
      note: hasEmail && hasLinks
        ? 'Email and GitHub/LinkedIn/portfolio links detected.'
        : !hasEmail
          ? 'Missing standard email address.'
          : 'Add clickable GitHub, LinkedIn, or portfolio URLs.',
    },
    {
      section: 'Technical Skills Alignment',
      score: Math.round(skillRatio * 100),
      status: skillRatio >= 0.7 ? 'Strong' : skillRatio >= 0.45 ? 'Moderate' : 'Low',
      note: `Matched ${matchedKeywords.length} of ${targetTerms.length} role keywords.`,
    },
    {
      section: 'Quantified Impact & Metrics',
      score: (hasMetrics ? 65 : 20) + (hasActionVerbs ? 35 : 10),
      status: hasMetrics && hasActionVerbs ? 'Strong' : 'Improve',
      note: hasMetrics
        ? 'Strong action verbs and measurable metrics found.'
        : 'Add numbers (%, ms latency, users, revenue) to bullets.',
    },
    {
      section: 'ATS Structure & Length',
      score: goodLength ? 92 : wordCount < 180 ? 55 : 68,
      status: goodLength ? 'Optimal' : 'Adjust Length',
      note: `${wordCount} words (${goodLength ? 'ideal 1–2 page ATS density' : wordCount < 180 ? 'too brief—expand project impact' : 'dense—trim redundant lines'}).`,
    },
  ];

  return {
    atsScore,
    verdict,
    wordCount,
    matchedKeywords,
    missingKeywords,
    categorizedMissing,
    sectionChecks: {
      hasEmail,
      hasLinks,
      hasMetrics,
      hasActionVerbs,
      goodLength,
    },
    sectionAudit,
    tailoredBullets,
    improvements,
    engine: 'deterministic-ats',
  };
}

export async function analyzeResumeForJob(resumeText, job) {
  const baseline = computeDeterministicAts(resumeText, job);

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return baseline;
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const prompt = `You are an expert technical ATS (Applicant Tracking System) analyzer and career coach.
Evaluate the candidate's resume against this specific job role.

JOB DETAILS:
- Title: ${job.title}
- Company: ${job.company}
- Location: ${job.location}
- Package: ${job.packageDisplay}
- Required Skills: ${(job.skills || []).join(', ')}
- Target Keywords: ${(job.keywords || []).join(', ')}
- Description: ${(job.description || '').slice(0, 1800)}

CANDIDATE RESUME TEXT:
${resumeText.slice(0, 5000)}

BASELINE DETERMINISTIC SIGNALS:
- Baseline Score: ${baseline.atsScore}/100
- Matched: ${baseline.matchedKeywords.join(', ') || 'None'}
- Missing: ${baseline.missingKeywords.join(', ') || 'None'}

Return a concise JSON assessment with:
1. atsScore (integer 0-100, realistic and calibrated to actual skill overlap)
2. verdict (short 2-4 word status like "Strong ATS Match", "Good Competitive Fit", "Needs Keyword Tailoring")
3. matchedKeywords (array of exact technical & domain keywords found in the resume)
4. missingTechnicalSkills (array of top missing hard skills/tools the candidate should add if they have experience)
5. missingDomainKeywords (array of role-specific action/architecture keywords to weave into bullets)
6. tailoredBullets (array of 3 strong, quantified resume bullet points tailored to this exact job)
7. improvements (array of 3-4 concrete, non-generic tips to raise the ATS score for this role)`;

    const modelsToTry = ['gemini-3.7-flash', 'gemini-3.5-flash-lite'];
    let response = null;
    let usedModel = modelsToTry[0];

    for (const modelName of modelsToTry) {
      try {
        response = await ai.models.generateContent({
          model: modelName,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                atsScore: { type: Type.INTEGER },
                verdict: { type: Type.STRING },
                matchedKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
                missingTechnicalSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
                missingDomainKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
                tailoredBullets: { type: Type.ARRAY, items: { type: Type.STRING } },
                improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: [
                'atsScore',
                'verdict',
                'matchedKeywords',
                'missingTechnicalSkills',
                'missingDomainKeywords',
                'tailoredBullets',
                'improvements',
              ],
            },
          },
        });
        usedModel = modelName;
        break;
      } catch (modelErr) {
        console.warn(`Gemini model ${modelName} unavailable:`, modelErr.message);
      }
    }

    if (!response) {
      return baseline;
    }

    const parsed = JSON.parse(response.text);
    const missingKeywords = Array.from(
      new Set([
        ...(parsed.missingTechnicalSkills || []),
        ...(parsed.missingDomainKeywords || []),
      ])
    );

    return {
      atsScore: Math.max(0, Math.min(100, Number(parsed.atsScore) || baseline.atsScore)),
      verdict: parsed.verdict || baseline.verdict,
      wordCount: baseline.wordCount,
      matchedKeywords: parsed.matchedKeywords?.length ? parsed.matchedKeywords : baseline.matchedKeywords,
      missingKeywords: missingKeywords.length ? missingKeywords : baseline.missingKeywords,
      categorizedMissing: {
        technicalSkills: parsed.missingTechnicalSkills || baseline.categorizedMissing.technicalSkills,
        domainAndActionKeywords: parsed.missingDomainKeywords || baseline.categorizedMissing.domainAndActionKeywords,
      },
      sectionChecks: baseline.sectionChecks,
      sectionAudit: baseline.sectionAudit,
      tailoredBullets: parsed.tailoredBullets?.length ? parsed.tailoredBullets : baseline.tailoredBullets,
      improvements: parsed.improvements?.length ? parsed.improvements : baseline.improvements,
      engine: usedModel,
    };
  } catch (err) {
    console.warn('Gemini ATS fallback to deterministic engine:', err.message);
    return baseline;
  }
}

export function quickMatchScore(resumeText, job) {
  if (!resumeText || !resumeText.trim()) return null;
  const result = computeDeterministicAts(resumeText, job);
  return {
    atsScore: result.atsScore,
    matchedCount: result.matchedKeywords.length,
    totalSkills: (job.skills || []).length + (job.keywords || []).length,
  };
}

async function generateWithGeminiFallback(prompt, schema) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const ai = new GoogleGenAI({ apiKey });
  const modelsToTry = ['gemini-3.7-flash', 'gemini-3.5-flash-lite'];
  for (const modelName of modelsToTry) {
    try {
      const response = await ai.models.generateContent({
        model: modelName,
        contents: prompt,
        config: schema
          ? {
              responseMimeType: 'application/json',
              responseSchema: schema,
            }
          : undefined,
      });
      return { text: response.text, engine: modelName };
    } catch (err) {
      console.warn(`Gemini ${modelName} unavailable:`, err.message);
    }
  }
  return null;
}

export async function generateCoverLetterOrDm({ resumeText, job, tone = 'Professional', format = 'cover-letter' }) {
  const baseline = resumeText ? computeDeterministicAts(resumeText, job) : null;
  const matched = baseline?.matchedKeywords?.slice(0, 6) || (job.skills || []).slice(0, 5);
  const missing = baseline?.missingKeywords?.slice(0, 3) || [];

  const isDm = format === 'cold-dm';
  const prompt = isDm
    ? `Write a crisp, high-converting LinkedIn cold message / recruiter DM (under 110 words) for ${job.title} at ${job.company} (${job.location}, ${job.packageDisplay}). Tone: ${tone}. Highlight these candidate strengths: ${matched.join(', ')}. Candidate resume excerpt: ${(resumeText || 'Strong software engineer').slice(0, 1500)}`
    : `Write a tailored, non-generic 3-paragraph cover letter for ${job.title} at ${job.company} (${job.location}, ${job.packageDisplay}). Tone: ${tone}. Emphasize candidate's matched skills (${matched.join(', ')}) and alignment with role description: ${(job.description || '').slice(0, 1200)}. Candidate resume excerpt: ${(resumeText || 'Experienced software developer').slice(0, 2200)}`;

  const aiOut = await generateWithGeminiFallback(prompt);
  if (aiOut?.text) {
    return { content: aiOut.text.trim(), engine: aiOut.engine };
  }

  if (isDm) {
    return {
      engine: 'smart-template',
      content: `Hi Hiring Team at ${job.company},\n\nI came across your ${job.title} opening (${job.location}) and would love to be considered. My background aligns strongly with ${matched.slice(0, 4).join(', ') || job.roleCategory}, and I've shipped production systems focused on reliability and measurable user impact.\n\nHappy to share my resume and discuss how I can contribute to ${job.company}. Looking forward to connecting!`,
    };
  }

  return {
    engine: 'smart-template',
    content: `Dear ${job.company} Hiring Team,\n\nI am writing to express my strong interest in the ${job.title} position (${job.location}). With hands-on experience across ${matched.slice(0, 5).join(', ') || (job.skills || []).slice(0, 4).join(', ')}, I am excited by the opportunity to help ${job.company} deliver scalable, high-impact engineering outcomes.\n\nIn my recent work, I designed and shipped production features emphasizing clean architecture, performance optimization, and cross-functional collaboration—skills that map directly to your team's needs${missing.length ? ` alongside rapidly ramping up on ${missing.join(' and ')}` : ''}.\n\nThank you for your time and consideration. I would welcome the chance to discuss how my background fits the ${job.title} team.\n\nSincerely,\nCandidate`,
  };
}

export async function generateInterviewPrep({ resumeText, job }) {
  const baseline = resumeText ? computeDeterministicAts(resumeText, job) : null;
  const focusSkills = (baseline?.missingKeywords?.length ? baseline.missingKeywords : job.skills || []).slice(0, 4);
  const matched = baseline?.matchedKeywords?.slice(0, 4) || [];

  const prompt = `You are a senior technical interviewer at ${job.company}.
Generate 6 targeted interview questions for the role "${job.title}" (${job.experienceLevel}, skills: ${(job.skills || []).join(', ')}).
Prioritize probing the candidate's gap/focus areas (${focusSkills.join(', ')}) as well as verifying their core skills (${matched.join(', ')}).
Return JSON with an array "questions" where each item has:
- category ("Technical" | "System Design" | "Behavioral")
- focusTopic (string, e.g. skill or competency name)
- question (string)
- tip (concise 1-2 sentence strategy on what interviewers look for)`;

  const aiOut = await generateWithGeminiFallback(prompt, {
    type: Type.OBJECT,
    properties: {
      questions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            category: { type: Type.STRING },
            focusTopic: { type: Type.STRING },
            question: { type: Type.STRING },
            tip: { type: Type.STRING },
          },
          required: ['category', 'focusTopic', 'question', 'tip'],
        },
      },
    },
    required: ['questions'],
  });

  if (aiOut?.text) {
    try {
      const parsed = JSON.parse(aiOut.text);
      if (Array.isArray(parsed.questions) && parsed.questions.length > 0) {
        return { questions: parsed.questions, engine: aiOut.engine };
      }
    } catch {
      // fall through to deterministic questions
    }
  }

  const skillsPool = [...focusSkills, ...(job.skills || [])];
  const s1 = skillsPool[0] || job.roleCategory;
  const s2 = skillsPool[1] || 'API Design';
  const s3 = skillsPool[2] || 'Scalability';

  return {
    engine: 'smart-prep',
    questions: [
      {
        category: 'Technical',
        focusTopic: s1,
        question: `Walk through how you have used (or would architect) ${s1} in a production ${job.roleCategory} service. What trade-offs or pitfalls do you watch out for?`,
        tip: `Anchor your answer in real latency, reliability, or maintainability metrics relevant to ${job.company}.`,
      },
      {
        category: 'Technical',
        focusTopic: s2,
        question: `How do you debug performance bottlenecks and edge-case failures when working with ${s2}?`,
        tip: 'Mention observability tools, profiling steps, and how you prevent regressions with automated tests.',
      },
      {
        category: 'System Design',
        focusTopic: s3,
        question: `Design a high-availability workflow for ${job.company} that incorporates ${s3} and handles sudden traffic spikes without data loss.`,
        tip: 'Clarify throughput assumptions, caching/queueing choices, failure recovery, and monitoring.',
      },
      {
        category: 'Technical',
        focusTopic: (job.keywords || [])[0] || 'Testing & CI/CD',
        question: `What practices do you follow around ${(job.keywords || [])[0] || 'code quality and automated testing'} before shipping to production?`,
        tip: 'Highlight concrete examples of catching issues early via unit, integration, or contract tests.',
      },
      {
        category: 'Behavioral',
        focusTopic: 'Ownership & Impact',
        question: 'Tell me about a complex production bug or tight deadline you owned end-to-end. What did you change afterward?',
        tip: 'Use STAR (Situation, Task, Action, Result) and quantify the outcome.',
      },
      {
        category: 'Behavioral',
        focusTopic: 'Cross-Team Collaboration',
        question: `How do you handle technical disagreements with product or backend teammates when delivering a ${job.title} milestone?`,
        tip: 'Show data-driven decision making, empathy, and alignment around user/business goals.',
      },
    ],
  };
}

export function extractSkillsFromJobText(text = '') {
  const known = [
    'React', 'Next.js', 'TypeScript', 'JavaScript', 'Node.js', 'Express', 'MongoDB',
    'PostgreSQL', 'MySQL', 'Redis', 'Python', 'Django', 'FastAPI', 'Flask', 'Java',
    'Spring Boot', 'Go', 'Rust', 'C++', 'AWS', 'Azure', 'GCP', 'Docker', 'Kubernetes',
    'Terraform', 'CI/CD', 'GraphQL', 'REST API', 'Tailwind CSS', 'HTML', 'CSS',
    'Machine Learning', 'Deep Learning', 'PyTorch', 'TensorFlow', 'NLP', 'LLM',
    'LangChain', 'RAG', 'Pandas', 'NumPy', 'SQL', 'Power BI', 'Tableau', 'Spark',
    'Kafka', 'Flutter', 'React Native', 'Swift', 'Kotlin', 'Cybersecurity', 'Linux',
    'Git', 'Microservices', 'System Design', 'Playwright', 'Cypress', 'Jest', 'Figma',
  ];
  const lower = text.toLowerCase();
  const found = known.filter((s) => {
    const esc = s.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^a-z0-9])${esc}($|[^a-z0-9])`, 'i').test(lower);
  });
  return found.length ? found : ['Problem Solving', 'Git', 'REST API', 'System Design'];
}

export async function generateSkillRoadmap({ missingSkills = [], roleTitle = 'Software Engineer', company = '' }) {
  const skills = missingSkills.filter(Boolean).slice(0, 6);
  const targetList = skills.length ? skills : ['System Design', 'Docker', 'Automated Testing'];

  const prompt = `Create a practical 3-week upskilling roadmap for a candidate targeting "${roleTitle}"${company ? ` at ${company}` : ''}.
Focus specifically on closing these skill gaps: ${targetList.join(', ')}.
Return JSON with an array "weeks" of 3 items, each having:
- week (string, e.g. "Week 1")
- focus (string, short title)
- topics (array of 3-4 concrete topics to study)
- miniProject (string, 1 hands-on deliverable they can add to their resume)`;

  const aiOut = await generateWithGeminiFallback(prompt, {
    type: Type.OBJECT,
    properties: {
      weeks: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            week: { type: Type.STRING },
            focus: { type: Type.STRING },
            topics: { type: Type.ARRAY, items: { type: Type.STRING } },
            miniProject: { type: Type.STRING },
          },
          required: ['week', 'focus', 'topics', 'miniProject'],
        },
      },
    },
    required: ['weeks'],
  });

  if (aiOut?.text) {
    try {
      const parsed = JSON.parse(aiOut.text);
      if (Array.isArray(parsed.weeks) && parsed.weeks.length > 0) {
        return { weeks: parsed.weeks, engine: aiOut.engine };
      }
    } catch {
      // fall through
    }
  }

  return {
    engine: 'smart-roadmap',
    weeks: [
      {
        week: 'Week 1',
        focus: `Core Foundations: ${targetList[0]}`,
        topics: [
          `Official docs & mental model of ${targetList[0]}`,
          'Best practices, error handling & security patterns',
          'Integration with your existing stack',
        ],
        miniProject: `Build a small production-style module using ${targetList[0]} and push clean README + tests to GitHub.`,
      },
      {
        week: 'Week 2',
        focus: `Applied Stack: ${targetList[1] || targetList[0]}`,
        topics: [
          `Real-world workflows with ${targetList[1] || 'CI/CD'}`,
          'Performance benchmarking and debugging bottlenecks',
          'Writing automated tests and observability metrics',
        ],
        miniProject: `Upgrade an existing portfolio project to incorporate ${targetList.slice(0, 2).join(' + ')} and measure latency/coverage.`,
      },
      {
        week: 'Week 3',
        focus: `Role Polish & Resume Proof (${targetList[2] || roleTitle})`,
        topics: [
          `Architecture trade-offs for ${roleTitle} interviews`,
          'Quantifying your new project metrics for ATS bullets',
          'Mock technical explanations and system walkthroughs',
        ],
        miniProject: `Deploy your upgraded project live and add 2 quantified ATS bullets covering ${targetList.slice(0, 3).join(', ')}.`,
      },
    ],
  };
}

export async function conductMockInterviewTurn({ job, resumeText = '', history = [], candidateAnswer = '' }) {
  const skills = (job.skills || []).slice(0, 5).join(', ');
  const turnNumber = Math.floor(history.length / 2) + 1;

  const transcript = history
    .slice(-8)
    .map((m) => `${m.role === 'interviewer' ? 'Interviewer' : 'Candidate'}: ${m.content}`)
    .join('\n');

  const prompt = candidateAnswer
    ? `You are conducting a live technical interview for "${job.title}" at ${job.company} (skills: ${skills}).
Conversation so far:
${transcript}
Candidate's latest answer: "${candidateAnswer}"

Evaluate the answer constructively and ask the next crisp follow-up or next-stage question (question #${turnNumber + 1}).
Return JSON:
- score (integer 1-10)
- feedback (2 concise sentences: what was strong + what to sharpen)
- nextQuestion (1 clear interview question)`
    : `You are starting a live technical interview for "${job.title}" at ${job.company} (skills: ${skills}).
Candidate resume snippet: ${resumeText.slice(0, 800)}
Return JSON:
- score (integer 0)
- feedback (brief welcoming 1-sentence instruction)
- nextQuestion (a crisp opening technical or project deep-dive question tailored to ${job.title})`;

  const aiOut = await generateWithGeminiFallback(prompt, {
    type: Type.OBJECT,
    properties: {
      score: { type: Type.INTEGER },
      feedback: { type: Type.STRING },
      nextQuestion: { type: Type.STRING },
    },
    required: ['score', 'feedback', 'nextQuestion'],
  });

  if (aiOut?.text) {
    try {
      const parsed = JSON.parse(aiOut.text);
      if (parsed.nextQuestion) {
        return {
          score: Number(parsed.score) || 0,
          feedback: parsed.feedback || '',
          nextQuestion: parsed.nextQuestion,
          engine: aiOut.engine,
        };
      }
    } catch {
      // fallback
    }
  }

  const fallbackQuestions = [
    `To kick off our ${job.title} interview at ${job.company}: tell me about the most technically challenging ${job.skills?.[0] || job.roleCategory} system you built. What bottlenecks did you solve?`,
    `Good context. Diving deeper into ${job.skills?.[1] || 'architecture'}: how would you design error handling, caching, and scalability for a high-traffic ${job.company} service?`,
    `If production latency suddenly spiked 4x right after a deployment, walk me through your exact debugging and rollback playbook.`,
    `Final question: how do you ensure automated test coverage and clean maintainability when collaborating across a fast-moving engineering team?`,
  ];

  if (!candidateAnswer) {
    return {
      score: 0,
      feedback: `Welcome! Answer concisely using real metrics and architecture trade-offs.`,
      nextQuestion: fallbackQuestions[0],
      engine: 'smart-interviewer',
    };
  }

  const wordCount = candidateAnswer.trim().split(/\s+/).length;
  const hasDetail = wordCount >= 25;
  const hasTechSignal = /\d|latency|cache|api|database|test|scale|design/i.test(candidateAnswer);
  const score = Math.min(10, (hasDetail ? 6 : 4) + (hasTechSignal ? 3 : 1));

  return {
    score,
    feedback: hasDetail && hasTechSignal
      ? 'Solid structured explanation with concrete engineering signals. Adding explicit before/after metrics makes it even stronger.'
      : 'Good start—expand with specific architectural trade-offs, tools used, and measurable outcomes (latency, scale, reliability).',
    nextQuestion: fallbackQuestions[Math.min(turnNumber, fallbackQuestions.length - 1)],
    engine: 'smart-interviewer',
  };
}
