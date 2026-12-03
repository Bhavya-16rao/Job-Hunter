import crypto from 'crypto';
import express from 'express';
import bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import { User } from '../models/User.js';
import { sendOtpEmail, sendPasswordResetOtpEmail } from '../services/emailService.js';
import { requireAuth, serializeUser, signAuthToken } from '../middleware/auth.js';

const router = express.Router();
const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

function hashOtp(otp) {
  return crypto
    .createHmac('sha256', process.env.JWT_SECRET || 'job-hunter-otp')
    .update(String(otp))
    .digest('hex');
}

function generateSixDigitOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

function setAuthCookie(res, token) {
  const isProd = process.env.NODE_ENV === 'production';
  res.cookie('jh_token', token, {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

// POST /api/auth/register — Manual sign-up with email OTP
router.post('/register', async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!name || name.length < 2) {
      return res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!password || password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    }

    let user = await User.findOne({ email });
    if (user && user.isVerified) {
      const msg =
        user.authProvider === 'google'
          ? 'An account with this email already exists (via Google). Please sign in with Google.'
          : 'An account with this email already exists. Please sign in instead.';
      return res.status(409).json({
        error: msg,
        code: 'ACCOUNT_EXISTS',
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const otp = generateSixDigitOtp();
    const otpHash = hashOtp(otp);
    const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);

    if (!user) {
      user = new User({
        name,
        email,
        passwordHash,
        authProvider: 'local',
        isVerified: false,
      });
    } else {
      user.name = name;
      user.passwordHash = passwordHash;
      if (user.authProvider === 'google') {
        user.authProvider = 'both';
      }
    }

    user.otpHash = otpHash;
    user.otpExpiresAt = otpExpiresAt;
    user.otpAttempts = 0;
    user.otpLastSentAt = new Date();
    await user.save();

    await sendOtpEmail({ to: email, name, otp });

    return res.status(200).json({
      message: `We sent a 6-digit verification code to ${email}.`,
      email,
      requiresOtp: true,
    });
  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).json({ error: err.message || 'Registration failed. Please try again.' });
  }
});

// POST /api/auth/verify-otp — Verify manual sign-up email OTP
router.post('/verify-otp', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const otp = String(req.body.otp || '').trim();

    if (!email || !/^\d{6}$/.test(otp)) {
      return res.status(400).json({ error: 'Please enter a valid email and 6-digit OTP code.' });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({ error: 'Account not found. Please sign up first.' });
    }
    if (user.isVerified) {
      const token = signAuthToken(user);
      setAuthCookie(res, token);
      return res.json({ token, user: serializeUser(user), message: 'Account already verified.' });
    }

    if (!user.otpHash || !user.otpExpiresAt) {
      return res.status(400).json({ error: 'No active OTP found. Please request a new code.' });
    }
    if (user.otpAttempts >= 5) {
      return res.status(429).json({ error: 'Too many incorrect attempts. Please request a new OTP.' });
    }
    if (user.otpExpiresAt.getTime() < Date.now()) {
      return res.status(400).json({ error: 'OTP has expired. Please request a new verification code.' });
    }

    const candidateHash = hashOtp(otp);
    if (candidateHash !== user.otpHash) {
      user.otpAttempts += 1;
      await user.save();
      const remaining = Math.max(0, 5 - user.otpAttempts);
      return res.status(400).json({
        error: `Invalid verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      });
    }

    user.isVerified = true;
    user.otpHash = null;
    user.otpExpiresAt = null;
    user.otpAttempts = 0;
    await user.save();

    const token = signAuthToken(user);
    setAuthCookie(res, token);

    return res.json({
      message: 'Email verified successfully! Welcome to Job Hunter.',
      token,
      user: serializeUser(user),
    });
  } catch (err) {
    console.error('Verify OTP error:', err);
    return res.status(500).json({ error: 'Failed to verify OTP.' });
  }
});

// POST /api/auth/resend-otp
router.post('/resend-otp', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!email) {
      return res.status(400).json({ error: 'Email address is required.' });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({ error: 'No pending registration found for this email.' });
    }
    if (user.isVerified) {
      return res.status(400).json({ error: 'Email is already verified. Please sign in.' });
    }

    if (user.otpLastSentAt && Date.now() - user.otpLastSentAt.getTime() < 30_000) {
      const waitSec = Math.ceil((30_000 - (Date.now() - user.otpLastSentAt.getTime())) / 1000);
      return res.status(429).json({ error: `Please wait ${waitSec}s before requesting another code.` });
    }

    const otp = generateSixDigitOtp();
    user.otpHash = hashOtp(otp);
    user.otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
    user.otpAttempts = 0;
    user.otpLastSentAt = new Date();
    await user.save();

    await sendOtpEmail({ to: email, name: user.name, otp });

    return res.json({ message: `A new verification code was sent to ${email}.` });
  } catch (err) {
    console.error('Resend OTP error:', err);
    return res.status(500).json({ error: err.message || 'Could not resend OTP.' });
  }
});

// POST /api/auth/login — Manual email + password sign-in
router.post('/login', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (!user.passwordHash) {
      return res.status(400).json({
        error: 'This account uses Google Sign-In. Please click "Continue with Google".',
      });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (!user.isVerified) {
      const otp = generateSixDigitOtp();
      user.otpHash = hashOtp(otp);
      user.otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
      user.otpAttempts = 0;
      user.otpLastSentAt = new Date();
      await user.save();
      await sendOtpEmail({ to: email, name: user.name, otp });

      return res.status(403).json({
        requiresOtp: true,
        email,
        error: 'Your email is not verified yet. We sent a fresh OTP to your email.',
      });
    }

    const token = signAuthToken(user);
    setAuthCookie(res, token);

    return res.json({
      token,
      user: serializeUser(user),
      message: 'Signed in successfully.',
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Sign in failed. Please try again.' });
  }
});

// POST /api/auth/google — Google Sign-In & Sign-Up (ID token or OAuth access token)
router.post('/google', async (req, res) => {
  try {
    const { credential, accessToken, intent = 'signin' } = req.body;
    let payload = null;

    if (credential) {
      const ticket = await googleClient.verifyIdToken({
        idToken: credential,
        audience: process.env.GOOGLE_CLIENT_ID,
      });
      payload = ticket.getPayload();
    } else if (accessToken) {
      const resp = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!resp.ok) {
        return res.status(401).json({ error: 'Invalid Google access token.' });
      }
      payload = await resp.json();
    } else {
      return res.status(400).json({ error: 'Google credential is required.' });
    }

    if (!payload?.email) {
      return res.status(400).json({ error: 'Unable to retrieve email from Google account.' });
    }

    const email = payload.email.toLowerCase();
    let user = await User.findOne({ email });

    if (intent === 'signin' && !user) {
      return res.status(404).json({
        error: `No Job Hunter account found for ${email}. Please sign up first.`,
        code: 'ACCOUNT_NOT_FOUND',
      });
    }

    if (intent === 'signup' && user && user.isVerified) {
      return res.status(409).json({
        error: `An account with ${email} already exists. Please sign in instead.`,
        code: 'ACCOUNT_EXISTS',
      });
    }

    if (!user) {
      user = await User.create({
        name: payload.name || email.split('@')[0],
        email,
        authProvider: 'google',
        googleId: payload.sub,
        avatar: payload.picture || '',
        isVerified: true,
      });
    } else {
      user.isVerified = true;
      user.googleId = user.googleId || payload.sub;
      user.avatar = payload.picture || user.avatar;
      if (user.authProvider === 'local') {
        user.authProvider = 'both';
      }
      await user.save();
    }

    const token = signAuthToken(user);
    setAuthCookie(res, token);

    return res.json({
      token,
      user: serializeUser(user),
      message: intent === 'signup' ? 'Account created with Google!' : 'Signed in with Google.',
    });
  } catch (err) {
    console.error('Google auth error:', err);
    return res.status(401).json({ error: 'Google authentication failed. Please try again.' });
  }
});

// POST /api/auth/forgot-password — Send 6-digit password reset OTP
router.post('/forgot-password', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({ error: 'No account found for this email address.' });
    }

    if (user.otpLastSentAt && Date.now() - user.otpLastSentAt.getTime() < 30_000) {
      const waitSec = Math.ceil((30_000 - (Date.now() - user.otpLastSentAt.getTime())) / 1000);
      return res.status(429).json({ error: `Please wait ${waitSec}s before requesting another code.` });
    }

    const otp = generateSixDigitOtp();
    user.otpHash = hashOtp(otp);
    user.otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
    user.otpAttempts = 0;
    user.otpLastSentAt = new Date();
    await user.save();

    await sendPasswordResetOtpEmail({ to: email, name: user.name, otp });

    return res.json({
      message: `Password reset OTP sent to ${email}.`,
      email,
    });
  } catch (err) {
    console.error('Forgot password error:', err);
    return res.status(500).json({ error: err.message || 'Could not send password reset OTP.' });
  }
});

// POST /api/auth/reset-password — Verify OTP and set a new password
router.post('/reset-password', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const otp = String(req.body.otp || '').trim();
    const newPassword = String(req.body.newPassword || '');

    if (!email || !/^\d{6}$/.test(otp)) {
      return res.status(400).json({ error: 'Valid email and 6-digit OTP are required.' });
    }
    if (!newPassword || newPassword.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({ error: 'Account not found.' });
    }
    if (!user.otpHash || !user.otpExpiresAt) {
      return res.status(400).json({ error: 'No active reset OTP found. Please request a new code.' });
    }
    if (user.otpAttempts >= 5) {
      return res.status(429).json({ error: 'Too many invalid attempts. Please request a new OTP.' });
    }
    if (user.otpExpiresAt.getTime() < Date.now()) {
      return res.status(400).json({ error: 'Reset OTP expired. Please request a new code.' });
    }

    if (hashOtp(otp) !== user.otpHash) {
      user.otpAttempts += 1;
      await user.save();
      const remaining = Math.max(0, 5 - user.otpAttempts);
      return res.status(400).json({
        error: `Invalid OTP code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      });
    }

    user.passwordHash = await bcrypt.hash(newPassword, 10);
    user.isVerified = true;
    if (user.authProvider === 'google') {
      user.authProvider = 'both';
    }
    user.otpHash = null;
    user.otpExpiresAt = null;
    user.otpAttempts = 0;
    await user.save();

    const token = signAuthToken(user);
    setAuthCookie(res, token);

    return res.json({
      token,
      user: serializeUser(user),
      message: 'Password updated! You are now signed in.',
    });
  } catch (err) {
    console.error('Reset password error:', err);
    return res.status(500).json({ error: 'Failed to reset password.' });
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, async (req, res) => {
  return res.json({ user: serializeUser(req.user) });
});

// POST /api/auth/logout
router.post('/logout', (_req, res) => {
  res.clearCookie('jh_token');
  return res.json({ message: 'Logged out successfully.' });
});

export default router;
