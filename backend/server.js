import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { connectDB } from './config/db.js';
import { seedCuratedJobsIfEmpty } from './services/jobService.js';
import authRoutes from './routes/authRoutes.js';
import jobRoutes from './routes/jobRoutes.js';
import atsRoutes from './routes/atsRoutes.js';
import applicationRoutes, { runScheduledDeadlineReminders } from './routes/applicationRoutes.js';
import toolsRoutes from './routes/toolsRoutes.js';

const app = express();
const PORT = Number(process.env.PORT) || 5000;

const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      const normalized = origin ? origin.replace(/\/+$/, '') : '';
      if (
        !origin ||
        allowedOrigins.includes(normalized) ||
        /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(normalized) ||
        /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(normalized)
      ) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'Job Hunter API',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/jobs', jobRoutes);
app.use('/api/ats', atsRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/tools', toolsRoutes);

async function start() {
  await connectDB();
  await seedCuratedJobsIfEmpty();
  app.listen(PORT, () => {
    console.log(`Job Hunter backend running at http://localhost:${PORT}`);
  });
  // Check upcoming 48h deadlines on startup & every 6 hours
  setTimeout(() => runScheduledDeadlineReminders(), 15_000);
  setInterval(() => runScheduledDeadlineReminders(), 6 * 60 * 60 * 1000);
}

start().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
