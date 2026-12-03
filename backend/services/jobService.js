import { Job } from '../models/Job.js';
import { detectJobLanguage } from './translationService.js';

const KNOWN_SKILLS = [
  'React', 'Next.js', 'TypeScript', 'JavaScript', 'Node.js', 'Express', 'MongoDB',
  'PostgreSQL', 'MySQL', 'Redis', 'Python', 'Django', 'FastAPI', 'Flask', 'Java',
  'Spring Boot', 'Go', 'Rust', 'C++', 'AWS', 'Azure', 'GCP', 'Docker', 'Kubernetes',
  'Terraform', 'CI/CD', 'GraphQL', 'REST API', 'Tailwind CSS', 'HTML', 'CSS',
  'Machine Learning', 'Deep Learning', 'PyTorch', 'TensorFlow', 'NLP', 'LLM',
  'LangChain', 'RAG', 'Pandas', 'NumPy', 'SQL', 'Power BI', 'Tableau', 'Spark',
  'Kafka', 'Flutter', 'React Native', 'Swift', 'Kotlin', 'Cybersecurity', 'Linux',
  'Git', 'Microservices', 'System Design', 'Playwright', 'Cypress', 'Jest', 'Figma'
];

function daysFromNow(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

function daysAgo(days) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

function stripHtml(html = '') {
  return String(html)
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>|<\/li>|<\/h[1-6]>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function extractSkillsFromText(text = '', extraTags = []) {
  const found = new Set();
  const normalized = text.toLowerCase();

  for (const tag of extraTags) {
    if (tag && typeof tag === 'string' && tag.trim().length > 1) {
      found.add(tag.trim());
    }
  }

  for (const skill of KNOWN_SKILLS) {
    const escaped = skill.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`, 'i');
    if (regex.test(normalized)) {
      found.add(skill);
    }
  }

  return Array.from(found).slice(0, 12);
}

function inferRoleCategory(title = '', skills = []) {
  const t = `${title} ${skills.join(' ')}`.toLowerCase();
  if (/data scien|machine learning|ml |ai |genai|llm|deep learning|nlp/.test(t)) return 'Data & AI';
  if (/devops|sre|cloud|kubernetes|terraform|platform|infrastructure/.test(t)) return 'DevOps & Cloud';
  if (/full[- ]?stack|mern|mean/.test(t)) return 'Full Stack';
  if (/front[- ]?end|react|vue|angular|ui engineer/.test(t)) return 'Frontend';
  if (/back[- ]?end|node|django|spring|golang|rust|api/.test(t)) return 'Backend';
  if (/android|ios|flutter|react native|mobile/.test(t)) return 'Mobile';
  if (/security|soc|appsec|pentest|cyber/.test(t)) return 'Security';
  if (/qa|sdet|test|automation/.test(t)) return 'QA & Testing';
  return 'Software Engineering';
}

function estimatePackageFromTitle(title = '', isRemoteGlobal = false) {
  const t = title.toLowerCase();
  if (/intern|trainee|apprentice/.test(t)) {
    return isRemoteGlobal
      ? { display: '$24k–$36k / yr (Est.)', minLPA: 6, maxLPA: 10 }
      : { display: '₹4–8 LPA (Est.)', minLPA: 4, maxLPA: 8 };
  }
  if (/staff|principal|lead|architect/.test(t)) {
    return isRemoteGlobal
      ? { display: '$155k–$210k / yr (Est.)', minLPA: 42, maxLPA: 65 }
      : { display: '₹38–58 LPA (Est.)', minLPA: 38, maxLPA: 58 };
  }
  if (/senior|sr\.|iii/.test(t)) {
    return isRemoteGlobal
      ? { display: '$125k–$165k / yr (Est.)', minLPA: 28, maxLPA: 44 }
      : { display: '₹24–38 LPA (Est.)', minLPA: 24, maxLPA: 38 };
  }
  if (/junior|jr\.|fresher|entry|associate|i\b/.test(t)) {
    return isRemoteGlobal
      ? { display: '$65k–$90k / yr (Est.)', minLPA: 10, maxLPA: 16 }
      : { display: '₹7–13 LPA (Est.)', minLPA: 7, maxLPA: 13 };
  }
  return isRemoteGlobal
    ? { display: '$95k–$135k / yr (Est.)', minLPA: 18, maxLPA: 30 }
    : { display: '₹14–24 LPA (Est.)', minLPA: 14, maxLPA: 24 };
}

const SEED_JOBS = [
  {
    externalId: 'curated-jh-1',
    source: 'curated',
    title: 'Full Stack Engineer (MERN + TypeScript)',
    company: 'Razorpay',
    location: 'Bangalore, India',
    isRemote: false,
    roleCategory: 'Full Stack',
    jobType: 'Full-time',
    experienceLevel: 'Mid-Level',
    packageDisplay: '₹22–32 LPA',
    packageMinLPA: 22,
    packageMaxLPA: 32,
    deadline: daysFromNow(9),
    postedAt: daysAgo(2),
    skills: ['React', 'TypeScript', 'Node.js', 'Express', 'MongoDB', 'Redis', 'Docker', 'AWS'],
    keywords: ['REST API', 'Microservices', 'Payment Systems', 'CI/CD', 'System Design', 'Unit Testing', 'Agile', 'Performance Optimization'],
    description: 'Build high-throughput checkout dashboards and merchant settlement APIs handling millions of daily transactions. You will own end-to-end product features across React/TypeScript frontends and Node.js/MongoDB distributed services.',
    responsibilities: [
      'Architect responsive React and TypeScript dashboards with sub-100ms interaction latency.',
      'Design scalable Node.js and Express microservices backed by MongoDB and Redis caching.',
      'Implement automated CI/CD pipelines, observability metrics, and fault-tolerant APIs.'
    ],
    requirements: [
      '2+ years of production experience with React, TypeScript, and Node.js.',
      'Strong grasp of MongoDB indexing, Redis caching, and distributed API security.',
      'Experience deploying containerized workloads on AWS with Docker.'
    ],
    applyUrl: 'https://razorpay.com/jobs/',
  },
  {
    externalId: 'curated-jh-2',
    source: 'curated',
    title: 'AI / GenAI Software Engineer',
    company: 'Atlassian',
    location: 'Bangalore / Remote',
    isRemote: true,
    roleCategory: 'Data & AI',
    jobType: 'Full-time',
    experienceLevel: 'Mid-Level',
    packageDisplay: '₹30–44 LPA',
    packageMinLPA: 30,
    packageMaxLPA: 44,
    deadline: daysFromNow(14),
    postedAt: daysAgo(1),
    skills: ['Python', 'LLM', 'RAG', 'FastAPI', 'TypeScript', 'React', 'PostgreSQL', 'Docker'],
    keywords: ['Prompt Engineering', 'Vector Databases', 'Embeddings', 'Evaluation Pipelines', 'Semantic Search', 'Fine-tuning', 'Latency Optimization'],
    description: 'Join Atlassian Intelligence to build production RAG workflows, agentic code assistants, and structured LLM evaluation harnesses serving enterprise engineering teams globally.',
    responsibilities: [
      'Design hybrid retrieval-augmented generation (RAG) pipelines using vector and keyword search.',
      'Build Python FastAPI inference orchestration services and TypeScript UI copilots.',
      'Create automated LLM evaluation benchmarks for accuracy, hallucination rate, and latency.'
    ],
    requirements: [
      'Strong proficiency in Python, FastAPI, and modern LLM APIs (Gemini / OpenAI).',
      'Hands-on experience with embeddings, chunking strategies, and PostgreSQL/pgvector.',
      'Solid software engineering fundamentals with Docker and automated testing.'
    ],
    applyUrl: 'https://www.atlassian.com/company/careers',
  },
  {
    externalId: 'curated-jh-3',
    source: 'curated',
    title: 'Frontend Engineer (React & Next.js)',
    company: 'Swiggy',
    location: 'Bangalore, India',
    isRemote: false,
    roleCategory: 'Frontend',
    jobType: 'Full-time',
    experienceLevel: 'Entry / Fresher',
    packageDisplay: '₹12–18 LPA',
    packageMinLPA: 12,
    packageMaxLPA: 18,
    deadline: daysFromNow(5),
    postedAt: daysAgo(3),
    skills: ['React', 'Next.js', 'TypeScript', 'JavaScript', 'Tailwind CSS', 'HTML', 'CSS', 'Jest'],
    keywords: ['Core Web Vitals', 'SSR', 'Accessibility', 'State Management', 'Web Performance', 'Code Splitting', 'Responsive Design'],
    description: 'Craft ultra-fast consumer ordering flows and real-time live-tracking interfaces on Swiggy Web. Focus heavily on Core Web Vitals, accessibility, and clean component architecture.',
    responsibilities: [
      'Develop server-rendered Next.js pages and reusable accessible UI component primitives.',
      'Optimize bundle size, LCP, and INP metrics across low-end mobile devices.',
      'Write comprehensive unit and integration tests using Jest and Playwright.'
    ],
    requirements: [
      '0–2 years experience building modern web apps with React, Next.js, and TypeScript.',
      'Deep understanding of semantic HTML, CSS Grid/Flexbox, and browser rendering.',
      'Familiarity with REST APIs, caching, and frontend performance profiling.'
    ],
    applyUrl: 'https://careers.swiggy.com/',
  },
  {
    externalId: 'curated-jh-4',
    source: 'curated',
    title: 'Backend Engineer (Go & Distributed Systems)',
    company: 'Uber',
    location: 'Hyderabad, India',
    isRemote: false,
    roleCategory: 'Backend',
    jobType: 'Full-time',
    experienceLevel: 'Senior',
    packageDisplay: '₹42–60 LPA',
    packageMinLPA: 42,
    packageMaxLPA: 60,
    deadline: daysFromNow(18),
    postedAt: daysAgo(1),
    skills: ['Go', 'Kafka', 'PostgreSQL', 'Redis', 'Kubernetes', 'Docker', 'Microservices', 'System Design'],
    keywords: ['High Throughput', 'Event-Driven Architecture', 'gRPC', 'Distributed Tracing', 'SLA', 'Concurrency', 'Database Sharding'],
    description: 'Scale real-time trip pricing, dispatch matching, and geospatial streaming pipelines at Uber Hyderabad. Work on low-latency Go services processing hundreds of thousands of events per second.',
    responsibilities: [
      'Design fault-tolerant Go microservices communicating via gRPC and Apache Kafka.',
      'Optimize PostgreSQL and Redis data models for sub-20ms p99 read/write latency.',
      'Lead architecture reviews, incident postmortems, and Kubernetes deployment automation.'
    ],
    requirements: [
      '4+ years of backend engineering experience in Go, Java, or C++.',
      'Proven track record building event-driven microservices with Kafka and Kubernetes.',
      'Strong distributed systems debugging and capacity planning skills.'
    ],
    applyUrl: 'https://www.uber.com/careers',
  },
  {
    externalId: 'curated-jh-5',
    source: 'curated',
    title: 'Cloud & DevOps Engineer (AWS + Kubernetes)',
    company: 'CRED',
    location: 'Bangalore, India',
    isRemote: false,
    roleCategory: 'DevOps & Cloud',
    jobType: 'Full-time',
    experienceLevel: 'Mid-Level',
    packageDisplay: '₹24–35 LPA',
    packageMinLPA: 24,
    packageMaxLPA: 35,
    deadline: daysFromNow(11),
    postedAt: daysAgo(4),
    skills: ['AWS', 'Kubernetes', 'Terraform', 'Docker', 'CI/CD', 'Linux', 'Python', 'Git'],
    keywords: ['Infrastructure as Code', 'EKS', 'Prometheus', 'Grafana', 'Zero-Downtime Deployment', 'IAM Security', 'FinOps'],
    description: 'Automate multi-region AWS infrastructure, EKS clusters, and zero-downtime GitOps deployments powering CRED financial services.',
    responsibilities: [
      'Manage production EKS clusters and Infrastructure-as-Code modules with Terraform.',
      'Harden AWS IAM policies, VPC networking, and container runtime security.',
      'Build self-service CI/CD pipelines and Grafana/Prometheus alerting.'
    ],
    requirements: [
      '2–5 years of experience with AWS, Kubernetes, Docker, and Terraform.',
      'Proficiency in Linux internals, shell/Python scripting, and GitOps workflows.',
      'Experience optimizing cloud costs and maintaining 99.99% uptime.'
    ],
    applyUrl: 'https://careers.cred.club/',
  },
  {
    externalId: 'curated-jh-6',
    source: 'curated',
    title: 'Data Scientist (ML & Forecasting)',
    company: 'Flipkart',
    location: 'Bangalore, India',
    isRemote: false,
    roleCategory: 'Data & AI',
    jobType: 'Full-time',
    experienceLevel: 'Mid-Level',
    packageDisplay: '₹26–36 LPA',
    packageMinLPA: 26,
    packageMaxLPA: 36,
    deadline: daysFromNow(7),
    postedAt: daysAgo(2),
    skills: ['Python', 'Machine Learning', 'SQL', 'Pandas', 'NumPy', 'PyTorch', 'Spark', 'AWS'],
    keywords: ['Demand Forecasting', 'A/B Testing', 'Feature Engineering', 'XGBoost', 'Statistical Modeling', 'Experimentation', 'MLOps'],
    description: 'Build supply-chain demand forecasting and dynamic pricing models across millions of e-commerce SKUs using Python, PySpark, and deep learning.',
    responsibilities: [
      'Train and deploy time-series and gradient-boosted models for inventory optimization.',
      'Design online A/B experiments and uplift metrics with product stakeholders.',
      'Productionize Spark ETL feature pipelines feeding real-time inference APIs.'
    ],
    requirements: [
      '2+ years in applied Machine Learning with Python, SQL, Pandas, and Spark.',
      'Strong foundation in statistics, causal inference, and PyTorch or TensorFlow.',
      'Experience deploying and monitoring ML models in production.'
    ],
    applyUrl: 'https://www.flipkartcareers.com/',
  },
  {
    externalId: 'curated-jh-7',
    source: 'curated',
    title: 'Software Development Engineer - Backend (Java / Spring Boot)',
    company: 'PhonePe',
    location: 'Pune, India',
    isRemote: false,
    roleCategory: 'Backend',
    jobType: 'Full-time',
    experienceLevel: 'Entry / Fresher',
    packageDisplay: '₹14–20 LPA',
    packageMinLPA: 14,
    packageMaxLPA: 20,
    deadline: daysFromNow(4),
    postedAt: daysAgo(5),
    skills: ['Java', 'Spring Boot', 'MySQL', 'Redis', 'Kafka', 'REST API', 'Docker', 'Git'],
    keywords: ['Concurrency', 'OOP', 'Data Structures', 'SQL Optimization', 'Spring Security', 'Transaction Integrity', 'JUnit'],
    description: 'Build resilient UPI ledger services and merchant onboarding APIs using Java, Spring Boot, and distributed messaging.',
    responsibilities: [
      'Implement clean, well-tested Spring Boot REST services with idempotent transaction handling.',
      'Tune MySQL queries and Redis caching layers for high-concurrency payment flows.',
      'Participate in code reviews, design docs, and on-call operational excellence.'
    ],
    requirements: [
      'Strong proficiency in Core Java, Spring Boot, and relational databases (MySQL/PostgreSQL).',
      'Solid understanding of Data Structures, Algorithms, and multithreading.',
      'Exposure to Kafka, Redis, and Docker is a strong plus.'
    ],
    applyUrl: 'https://www.phonepe.com/careers/',
  },
  {
    externalId: 'curated-jh-8',
    source: 'curated',
    title: 'Remote Senior Full Stack Developer (Next.js + Node.js)',
    company: 'Vercel Labs Partner',
    location: 'Remote (Worldwide)',
    isRemote: true,
    roleCategory: 'Full Stack',
    jobType: 'Full-time',
    experienceLevel: 'Senior',
    packageDisplay: '$130k–$165k / yr',
    packageMinLPA: 36,
    packageMaxLPA: 46,
    deadline: daysFromNow(21),
    postedAt: daysAgo(1),
    skills: ['Next.js', 'React', 'TypeScript', 'Node.js', 'PostgreSQL', 'GraphQL', 'Tailwind CSS', 'AWS'],
    keywords: ['Edge Functions', 'Server Components', 'Prisma', 'Design Systems', 'WebSockets', 'OAuth', 'SaaS Architecture'],
    description: 'Lead end-to-end engineering for a developer analytics SaaS platform built on Next.js App Router, TypeScript, Node.js, and PostgreSQL.',
    responsibilities: [
      'Architect multi-tenant SaaS features using Next.js, TypeScript, and PostgreSQL.',
      'Build real-time telemetry dashboards and GraphQL/REST endpoints.',
      'Mentor engineers and establish strong automated testing and CI standards.'
    ],
    requirements: [
      '4+ years building production full-stack TypeScript web applications.',
      'Expertise in React, Next.js, Node.js, and PostgreSQL query optimization.',
      'Strong async communication skills in a remote-first environment.'
    ],
    applyUrl: 'https://vercel.com/careers',
  },
  {
    externalId: 'curated-jh-9',
    source: 'curated',
    title: 'Software Engineering Intern (Full Stack / AI)',
    company: 'Postman',
    location: 'Bangalore / Hybrid',
    isRemote: true,
    roleCategory: 'Full Stack',
    jobType: 'Internship',
    experienceLevel: 'Entry / Fresher',
    packageDisplay: '₹6–9 LPA (₹50k–₹75k/mo)',
    packageMinLPA: 6,
    packageMaxLPA: 9,
    deadline: daysFromNow(6),
    postedAt: daysAgo(2),
    skills: ['JavaScript', 'TypeScript', 'React', 'Node.js', 'REST API', 'Git', 'MongoDB', 'HTML'],
    keywords: ['API Testing', 'OpenAPI', 'JSON Schema', 'Problem Solving', 'Debugging', 'Agile', 'Full Stack Projects'],
    description: '6-month engineering internship with PPO opportunity. Work alongside core Postman teams on API workspaces, automated test runners, and AI assistant tooling.',
    responsibilities: [
      'Build interactive React/TypeScript workspace components and Node.js backend endpoints.',
      'Write automated tests and fix customer-reported edge cases.',
      'Collaborate with mentors in weekly sprint demos and architecture walkthroughs.'
    ],
    requirements: [
      'Final-year B.Tech/MCA/CS student or recent graduate with strong JavaScript/TypeScript projects.',
      'Understanding of HTTP, REST APIs, Git, and MongoDB/SQL.',
      'Ability to debug cleanly and learn fast in a collaborative engineering team.'
    ],
    applyUrl: 'https://www.postman.com/company/careers/',
  },
  {
    externalId: 'curated-jh-10',
    source: 'curated',
    title: 'Data Analyst & BI Engineer',
    company: 'Zomato',
    location: 'Gurugram (Delhi NCR)',
    isRemote: false,
    roleCategory: 'Data & AI',
    jobType: 'Full-time',
    experienceLevel: 'Entry / Fresher',
    packageDisplay: '₹9–14 LPA',
    packageMinLPA: 9,
    packageMaxLPA: 14,
    deadline: daysFromNow(10),
    postedAt: daysAgo(3),
    skills: ['SQL', 'Python', 'Pandas', 'Power BI', 'Tableau', 'PostgreSQL', 'NumPy'],
    keywords: ['Cohort Analysis', 'KPI Dashboards', 'Funnel Metrics', 'Data Cleaning', 'ETL', 'Business Intelligence', 'Excel'],
    description: 'Drive marketplace insights across hyperlocal delivery zones, restaurant retention cohorts, and unit economics using SQL, Python, and Tableau.',
    responsibilities: [
      'Write complex SQL queries to uncover order conversion bottlenecks and delivery SLAs.',
      'Build executive Tableau and Power BI dashboards refreshed via automated Python pipelines.',
      'Partner with city operations teams to size growth experiments.'
    ],
    requirements: [
      'Strong SQL (window functions, CTEs) and Python (Pandas) proficiency.',
      'Experience building clear dashboards in Tableau or Power BI.',
      'Analytical mindset with strong storytelling from messy real-world datasets.'
    ],
    applyUrl: 'https://www.zomato.com/careers',
  },
  {
    externalId: 'curated-jh-11',
    source: 'curated',
    title: 'Flutter & Mobile App Developer',
    company: 'Groww',
    location: 'Bangalore, India',
    isRemote: false,
    roleCategory: 'Mobile',
    jobType: 'Full-time',
    experienceLevel: 'Mid-Level',
    packageDisplay: '₹18–28 LPA',
    packageMinLPA: 18,
    packageMaxLPA: 28,
    deadline: daysFromNow(15),
    postedAt: daysAgo(2),
    skills: ['Flutter', 'Kotlin', 'Swift', 'REST API', 'Git', 'TypeScript', 'CI/CD'],
    keywords: ['Dart', 'Bloc / Riverpod', '60fps Animations', 'Offline Caching', 'Biometric Auth', 'App Store Release', 'Unit Testing'],
    description: 'Build silky-smooth wealth-tech charts, mutual fund SIP flows, and real-time stock watchlists for 10M+ active investors on Groww mobile.',
    responsibilities: [
      'Architect clean Flutter modules with predictable state management (Bloc/Riverpod).',
      'Integrate WebSocket market feeds and biometric security bridges in Kotlin/Swift.',
      'Eliminate UI jank and maintain crash-free sessions above 99.8%.'
    ],
    requirements: [
      '2+ years shipping production Flutter apps to Google Play and Apple App Store.',
      'Experience with native Android (Kotlin) or iOS (Swift) platform channels.',
      'Strong attention to mobile UX, state management, and memory profiling.'
    ],
    applyUrl: 'https://groww.in/careers',
  },
  {
    externalId: 'curated-jh-12',
    source: 'curated',
    title: 'Cybersecurity & AppSec Engineer',
    company: 'Cloudflare',
    location: 'Remote / London / Hybrid',
    isRemote: true,
    roleCategory: 'Security',
    jobType: 'Full-time',
    experienceLevel: 'Mid-Level',
    packageDisplay: '$115k–$150k / yr',
    packageMinLPA: 32,
    packageMaxLPA: 42,
    deadline: daysFromNow(25),
    postedAt: daysAgo(1),
    skills: ['Cybersecurity', 'Python', 'Go', 'Linux', 'Docker', 'Kubernetes', 'AWS', 'CI/CD'],
    keywords: ['OWASP Top 10', 'Threat Modeling', 'SAST / DAST', 'Zero Trust', 'OAuth2 / OIDC', 'Penetration Testing', 'Vulnerability Management'],
    description: 'Secure edge compute APIs, conduct threat modeling across developer platforms, and automate security guardrails in CI/CD pipelines.',
    responsibilities: [
      'Perform threat modeling and code security reviews for Go, Rust, and TypeScript services.',
      'Automate SAST, DAST, and container vulnerability scanning in CI/CD.',
      'Lead red-team exercises and remediate OWASP Top 10 security findings.'
    ],
    requirements: [
      '2+ years in Application Security, Product Security, or Security Engineering.',
      'Deep knowledge of web authentication (JWT, OAuth2, CSRF, XSS) and Linux/Kubernetes security.',
      'Ability to write security automation tooling in Python or Go.'
    ],
    applyUrl: 'https://www.cloudflare.com/careers/',
  },
  {
    externalId: 'curated-jh-13',
    source: 'curated',
    title: 'SDET / QA Automation Engineer',
    company: 'Freshworks',
    location: 'Chennai / Hyderabad',
    isRemote: false,
    roleCategory: 'QA & Testing',
    jobType: 'Full-time',
    experienceLevel: 'Mid-Level',
    packageDisplay: '₹14–21 LPA',
    packageMinLPA: 14,
    packageMaxLPA: 21,
    deadline: daysFromNow(12),
    postedAt: daysAgo(3),
    skills: ['Playwright', 'Cypress', 'TypeScript', 'JavaScript', 'Java', 'REST API', 'CI/CD', 'Docker'],
    keywords: ['Test Automation Framework', 'Regression Suite', 'API Contract Testing', 'Load Testing', 'k6', 'Page Object Model', 'Jenkins / GitHub Actions'],
    description: 'Own end-to-end E2E and API quality engineering across Freshworks CRM suites using Playwright, TypeScript, and containerized CI runners.',
    responsibilities: [
      'Build scalable Playwright + TypeScript test suites integrated with GitHub Actions.',
      'Design API contract and performance load tests to catch regressions before release.',
      'Partner with developers to improve testability and reduce flaky tests.'
    ],
    requirements: [
      '2+ years building automated UI and API testing frameworks in Playwright or Cypress.',
      'Strong programming skills in TypeScript/JavaScript or Java.',
      'Experience running parallelized test matrices in Docker and CI/CD.'
    ],
    applyUrl: 'https://www.freshworks.com/company/careers/',
  },
  {
    externalId: 'curated-jh-14',
    source: 'curated',
    title: 'Python Backend & FastAPI Engineer',
    company: 'Zepto',
    location: 'Mumbai, India',
    isRemote: false,
    roleCategory: 'Backend',
    jobType: 'Full-time',
    experienceLevel: 'Mid-Level',
    packageDisplay: '₹20–30 LPA',
    packageMinLPA: 20,
    packageMaxLPA: 30,
    deadline: daysFromNow(8),
    postedAt: daysAgo(2),
    skills: ['Python', 'FastAPI', 'PostgreSQL', 'Redis', 'Docker', 'Kubernetes', 'Kafka', 'AWS'],
    keywords: ['AsyncIO', 'SQLAlchemy', 'Microservices', 'Inventory Sync', 'Low Latency', 'Pydantic', 'Observability'],
    description: 'Power 10-minute dark-store inventory routing and rider allocation services using async Python, FastAPI, PostgreSQL, and Redis.',
    responsibilities: [
      'Build high-concurrency async FastAPI services backed by PostgreSQL and Redis.',
      'Stream real-time inventory stock updates across dark stores via Kafka.',
      'Maintain strict observability with structured logging and distributed tracing.'
    ],
    requirements: [
      '2+ years of backend development in Python (FastAPI or Django).',
      'Strong SQL modeling, async programming, and caching experience.',
      'Production familiarity with Docker, Kubernetes, and AWS.'
    ],
    applyUrl: 'https://www.zeptonow.com/careers',
  },
  {
    externalId: 'curated-jh-15',
    source: 'curated',
    title: 'Product UI/UX & Frontend Developer',
    company: 'Figma Partner Studio',
    location: 'Remote (India / Global)',
    isRemote: true,
    roleCategory: 'Frontend',
    jobType: 'Contract',
    experienceLevel: 'Mid-Level',
    packageDisplay: '₹16–24 LPA',
    packageMinLPA: 16,
    packageMaxLPA: 24,
    deadline: daysFromNow(16),
    postedAt: daysAgo(1),
    skills: ['React', 'TypeScript', 'Tailwind CSS', 'Figma', 'HTML', 'CSS', 'Next.js'],
    keywords: ['Design Systems', 'WCAG Accessibility', 'Motion Design', 'Component Tokens', 'Prototyping', 'Responsive Layouts'],
    description: 'Bridge design and frontend engineering by turning complex Figma design systems into accessible, pixel-accurate React + TypeScript component libraries.',
    responsibilities: [
      'Translate Figma tokens and interactive prototypes into accessible React components.',
      'Ensure keyboard navigation, ARIA compliance, and fluid responsive layouts.',
      'Collaborate directly with product designers on micro-interactions.'
    ],
    requirements: [
      'Strong portfolio demonstrating both Figma design sensibility and React/TypeScript code.',
      'Mastery of modern CSS, Tailwind CSS, and WCAG 2.1 accessibility standards.',
      'Experience documenting component libraries.'
    ],
    applyUrl: 'https://www.figma.com/careers/',
  },
  {
    externalId: 'curated-jh-16',
    source: 'curated',
    title: 'Software Engineer (Node.js + GraphQL + AWS)',
    company: 'NYT Digital Tech',
    location: 'New York / Remote',
    isRemote: true,
    roleCategory: 'Backend',
    jobType: 'Full-time',
    experienceLevel: 'Mid-Level',
    packageDisplay: '$120k–$155k / yr',
    packageMinLPA: 33,
    packageMaxLPA: 43,
    deadline: daysFromNow(22),
    postedAt: daysAgo(2),
    skills: ['Node.js', 'TypeScript', 'GraphQL', 'AWS', 'PostgreSQL', 'Docker', 'Redis'],
    keywords: ['Federation', 'Caching', 'API Gateway', 'Serverless', 'Observability', 'CI/CD', 'Schema Design'],
    description: 'Build federated GraphQL APIs and high-availability Node.js services powering content delivery and subscriber personalization.',
    responsibilities: [
      'Develop and optimize federated GraphQL schemas in TypeScript and Node.js.',
      'Implement multi-layer Redis and CDN caching strategies on AWS.',
      'Monitor latency, error budgets, and schema evolution across product squads.'
    ],
    requirements: [
      '3+ years building Node.js/TypeScript backend APIs with GraphQL or REST.',
      'Experience with AWS, PostgreSQL, Redis, and CI/CD.',
      'Strong testing discipline and collaborative code review practices.'
    ],
    applyUrl: 'https://www.nytco.com/careers/',
  }
];

export async function seedCuratedJobsIfEmpty() {
  const count = await Job.countDocuments({ source: 'curated' });
  if (count === 0) {
    await Job.insertMany(SEED_JOBS);
    console.log(`Seeded ${SEED_JOBS.length} curated real-time jobs into MongoDB`);
  }
}

async function fetchRemotiveJobs(query = '') {
  const url = `https://remotive.com/api/remote-jobs?limit=15${query ? `&search=${encodeURIComponent(query)}` : ''}`;
  const resp = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!resp.ok) throw new Error(`Remotive status ${resp.status}`);
  const data = await resp.json();
  const jobs = Array.isArray(data.jobs) ? data.jobs : [];

  return jobs.map((item) => {
    const cleanDesc = stripHtml(item.description || '').slice(0, 2600);
    const skills = extractSkillsFromText(`${item.title} ${cleanDesc}`, item.tags || []);
    const est = estimatePackageFromTitle(item.title, true);
    const postedDate = item.publication_date ? new Date(item.publication_date) : new Date();
    const deadlineDate = new Date(postedDate.getTime() + 25 * 24 * 60 * 60 * 1000);
    const finalDeadline = deadlineDate.getTime() > Date.now() ? deadlineDate : daysFromNow(14);

    return {
      externalId: `remotive-${item.id}`,
      source: 'remotive',
      title: item.title,
      company: item.company_name || 'Remote Company',
      companyLogo: item.company_logo || '',
      location: item.candidate_required_location || 'Remote',
      isRemote: true,
      roleCategory: inferRoleCategory(item.title, skills),
      jobType: item.job_type === 'contract' ? 'Contract' : 'Full-time',
      experienceLevel: /senior|sr|lead|staff/i.test(item.title)
        ? 'Senior'
        : /junior|intern|entry/i.test(item.title)
          ? 'Entry / Fresher'
          : 'Mid-Level',
      packageDisplay: item.salary && item.salary.trim() ? item.salary.trim() : est.display,
      packageMinLPA: est.minLPA,
      packageMaxLPA: est.maxLPA,
      deadline: finalDeadline,
      postedAt: postedDate,
      skills: skills.length ? skills : ['Software Engineering', 'Git', 'REST API'],
      keywords: skills.slice(0, 6),
      description: cleanDesc || `Join ${item.company_name} as ${item.title}.`,
      responsibilities: [],
      requirements: [],
      applyUrl: item.url || '',
      language: detectJobLanguage(item.title, cleanDesc),
    };
  });
}

async function fetchArbeitnowJobs() {
  const resp = await fetch('https://www.arbeitnow.com/api/job-board-api', {
    signal: AbortSignal.timeout(5000),
  });
  if (!resp.ok) throw new Error(`Arbeitnow status ${resp.status}`);
  const data = await resp.json();
  const jobs = Array.isArray(data.data) ? data.data.slice(0, 15) : [];

  return jobs.map((item) => {
    const cleanDesc = stripHtml(item.description || '').slice(0, 2600);
    const skills = extractSkillsFromText(`${item.title} ${cleanDesc}`, item.tags || []);
    const est = estimatePackageFromTitle(item.title, true);
    const postedDate = item.created_at ? new Date(item.created_at * 1000) : new Date();
    const deadlineDate = new Date(postedDate.getTime() + 21 * 24 * 60 * 60 * 1000);
    const finalDeadline = deadlineDate.getTime() > Date.now() ? deadlineDate : daysFromNow(12);

    return {
      externalId: `arbeitnow-${item.slug}`,
      source: 'arbeitnow',
      title: item.title,
      company: item.company_name || 'Tech Company',
      companyLogo: '',
      location: item.remote ? `${item.location || 'Europe'} (Remote)` : item.location || 'Remote',
      isRemote: Boolean(item.remote),
      roleCategory: inferRoleCategory(item.title, skills),
      jobType: Array.isArray(item.job_types) && item.job_types[0] ? item.job_types[0] : 'Full-time',
      experienceLevel: /senior|sr|lead|staff/i.test(item.title)
        ? 'Senior'
        : /junior|intern|entry|working student/i.test(item.title)
          ? 'Entry / Fresher'
          : 'Mid-Level',
      packageDisplay: est.display,
      packageMinLPA: est.minLPA,
      packageMaxLPA: est.maxLPA,
      deadline: finalDeadline,
      postedAt: postedDate,
      skills: skills.length ? skills : ['Software Engineering', 'Problem Solving', 'Git'],
      keywords: skills.slice(0, 6),
      description: cleanDesc || `Apply for ${item.title} at ${item.company_name}.`,
      responsibilities: [],
      requirements: [],
      applyUrl: item.url || '',
      language: detectJobLanguage(item.title, cleanDesc),
    };
  });
}

let lastLiveSyncAt = 0;

export async function syncLiveExternalJobs({ force = false, query = '' } = {}) {
  const now = Date.now();
  if (!force && now - lastLiveSyncAt < 5 * 60 * 1000) {
    return { syncedCount: 0, cached: true, syncedAt: new Date(lastLiveSyncAt) };
  }

  const results = await Promise.allSettled([
    fetchRemotiveJobs(query),
    fetchArbeitnowJobs(),
  ]);

  const fetched = [];
  for (const res of results) {
    if (res.status === 'fulfilled' && Array.isArray(res.value)) {
      fetched.push(...res.value);
    }
  }

  let upserted = 0;
  for (const job of fetched) {
    await Job.updateOne(
      { externalId: job.externalId },
      { $set: job },
      { upsert: true }
    );
    upserted += 1;
  }

  lastLiveSyncAt = now;
  return {
    syncedCount: upserted,
    cached: false,
    syncedAt: new Date(lastLiveSyncAt),
  };
}

export async function queryJobs({
  q = '',
  skill = '',
  role = '',
  location = '',
  jobType = '',
  experience = '',
  minPackage = 0,
  remoteOnly = false,
  sort = 'deadline',
  sync = false,
} = {}) {
  if (sync) {
    try {
      await syncLiveExternalJobs({ force: true, query: q || role || skill });
    } catch (err) {
      console.warn('Live job sync warning:', err.message);
    }
  } else {
    // Non-blocking background refresh if stale
    syncLiveExternalJobs({ force: false }).catch(() => {});
  }

  const filter = {
    deadline: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
  };

  const andConditions = [];

  if (q.trim()) {
    const rx = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    andConditions.push({
      $or: [
        { title: rx },
        { company: rx },
        { description: rx },
        { skills: rx },
        { keywords: rx },
        { roleCategory: rx },
        { location: rx },
      ],
    });
  }

  if (skill.trim()) {
    const skillParts = skill
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (skillParts.length > 0) {
      andConditions.push({
        $or: skillParts.flatMap((part) => {
          const rx = new RegExp(part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
          return [{ skills: rx }, { keywords: rx }, { title: rx }, { description: rx }];
        }),
      });
    }
  }

  if (role.trim() && role !== 'All') {
    const rx = new RegExp(role.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    andConditions.push({
      $or: [{ roleCategory: rx }, { title: rx }],
    });
  }

  if (location.trim() && location !== 'All') {
    const rx = new RegExp(location.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    andConditions.push({ location: rx });
  }

  if (jobType.trim() && jobType !== 'All') {
    filter.jobType = new RegExp(`^${jobType.trim()}$`, 'i');
  }

  if (experience.trim() && experience !== 'All') {
    filter.experienceLevel = new RegExp(experience.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  }

  if (Number(minPackage) > 0) {
    filter.packageMaxLPA = { $gte: Number(minPackage) };
  }

  if (remoteOnly === true || remoteOnly === 'true') {
    filter.isRemote = true;
  }

  if (andConditions.length > 0) {
    filter.$and = andConditions;
  }

  let sortStage = { deadline: 1, postedAt: -1 };
  if (sort === 'package') sortStage = { packageMaxLPA: -1, deadline: 1 };
  if (sort === 'newest') sortStage = { postedAt: -1, deadline: 1 };

  const jobs = await Job.find(filter).sort(sortStage).limit(60).lean();
  return {
    jobs,
    lastSyncedAt: lastLiveSyncAt ? new Date(lastLiveSyncAt) : new Date(),
  };
}
