import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';

export function signAuthToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      email: user.email,
    },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

export function serializeUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    avatar: user.avatar || '',
    authProvider: user.authProvider,
    isVerified: user.isVerified,
    hasResume: Boolean(user.resumeText && user.resumeText.trim().length > 0),
    resumeFileName: user.resumeFileName || '',
    resumeUpdatedAt: user.resumeUpdatedAt || null,
    resumeTextPreview: user.resumeText ? user.resumeText.slice(0, 300) : '',
    activeResumeId: user.activeResumeId || null,
    resumes: (user.resumes || []).map((r) => ({
      id: r._id.toString(),
      label: r.label,
      fileName: r.fileName,
      wordCount: r.wordCount,
      fileUrl: r.fileUrl || '',
      createdAt: r.createdAt,
    })),
    savedJobIds: user.savedJobIds || [],
    followedCompanies: user.followedCompanies || [],
    weeklyGoal: user.weeklyGoal || 5,
    savedSearches: (user.savedSearches || []).map((s) => ({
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
  };
}

function extractToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.cookies?.jh_token) {
    return req.cookies.jh_token;
  }
  return null;
}

export async function requireAuth(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.sub);
    if (!user) {
      return res.status(401).json({ error: 'User account not found' });
    }
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired session token' });
  }
}

export async function optionalAuth(req, _res, next) {
  try {
    const token = extractToken(req);
    if (token) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.sub);
      if (user) req.user = user;
    }
  } catch {
    // Ignore invalid optional token
  }
  next();
}
