import React, { useEffect, useRef, useState } from 'react';
import { useGoogleLogin } from '@react-oauth/google';
import {
  ArrowRight,
  Compass,
  FileSearch,
  KeyRound,
  Lock,
  LogIn,
  Mail,
  Radar,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { api, setStoredToken } from '../api';
import type { UserProfile } from '../types';

interface AuthPageProps {
  onAuthenticated: (user: UserProfile, message?: string) => void;
}

const GoogleIcon: React.FC = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
    />
  </svg>
);

export const AuthPage: React.FC<AuthPageProps> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<'signin' | 'signup' | 'otp' | 'forgot' | 'reset'>('signin');
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otp, setOtp] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const googleLogin = useGoogleLogin({
    onSuccess: async (tokenResponse) => {
      setLoading(true);
      setError('');
      setNotice('');
      try {
        const intent = modeRef.current === 'signup' ? 'signup' : 'signin';
        const res = await api.googleAuth({
          accessToken: tokenResponse.access_token,
          intent,
        });
        setStoredToken(res.token);
        onAuthenticated(res.user, res.message);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Google authentication failed.');
      } finally {
        setLoading(false);
      }
    },
    onError: () => {
      setError('Google Sign-In popup failed or was cancelled.');
    },
  });

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const res = await api.login({ email: email.trim(), password });
      setStoredToken(res.token);
      onAuthenticated(res.user, res.message);
    } catch (err: unknown) {
      const typed = err as Error & { data?: { requiresOtp?: boolean; email?: string } };
      if (typed.data?.requiresOtp) {
        setPendingEmail(typed.data.email || email.trim());
        setMode('otp');
        setResendCooldown(30);
        setNotice(typed.message);
      } else {
        setError(typed.message || 'Sign in failed.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const res = await api.register({
        name: name.trim(),
        email: email.trim(),
        password,
      });
      setPendingEmail(res.email);
      setOtp('');
      setMode('otp');
      setResendCooldown(30);
      setNotice(res.message);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Sign up failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await api.verifyOtp({ email: pendingEmail, otp: otp.trim() });
      setStoredToken(res.token);
      onAuthenticated(res.user, res.message);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.resendOtp(pendingEmail);
      setResendCooldown(30);
      setNotice(res.message);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not resend code.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const res = await api.forgotPassword(email.trim());
      setPendingEmail(res.email);
      setOtp('');
      setNewPassword('');
      setMode('reset');
      setResendCooldown(30);
      setNotice(res.message);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not send reset code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await api.resetPassword({
        email: pendingEmail,
        otp: otp.trim(),
        newPassword,
      });
      setStoredToken(res.token);
      onAuthenticated(res.user, res.message);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setLoading(false);
    }
  };

  const showTabs = mode === 'signin' || mode === 'signup';

  return (
    <main className="auth-exec-page">
      {/* Left Midnight Slate Editorial Panel */}
      <aside className="auth-exec-aside" aria-label="Job Hunter platform summary">
        <div className="auth-aside-top">
          <div className="auth-aside-brand">
            <span className="auth-aside-mark">
              <Compass size={18} />
            </span>
            <span>Job Hunter</span>
          </div>
          <span
            style={{
              fontSize: '0.72rem',
              fontFamily: 'var(--font-mono)',
              color: '#94a3b8',
              border: '1px solid rgba(148, 163, 184, 0.2)',
              padding: '0.2rem 0.55rem',
              borderRadius: '999px',
            }}
          >
            Career Intelligence
          </span>
        </div>

        <div className="auth-aside-body">
          <h1>Precision job search &amp; ATS intelligence.</h1>
          <p>
            Discover live engineering and product roles filtered by technical skill, compensation band,
            and application deadline—with instant resume keyword diagnostics.
          </p>

          <div className="auth-pillars">
            <div className="auth-pillar">
              <span className="auth-pillar-icon">
                <Radar size={15} />
              </span>
              <div>
                <div style={{ fontSize: '0.88rem', fontWeight: 600, color: '#f8fafc' }}>
                  Real-time openings, packages &amp; deadlines
                </div>
                <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
                  Aggregated live feeds alongside verified company openings.
                </div>
              </div>
            </div>

            <div className="auth-pillar">
              <span className="auth-pillar-icon">
                <FileSearch size={15} />
              </span>
              <div>
                <div style={{ fontSize: '0.88rem', fontWeight: 600, color: '#f8fafc' }}>
                  Role-specific ATS score &amp; missing keywords
                </div>
                <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
                  Upload PDF/DOCX resumes to simulate improvements and draft tailored bullets.
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="auth-aside-footer">
          <Lock size={13} />
          <span>Encrypted session · Gmail OTP &amp; Google OAuth verified</span>
        </div>
      </aside>

      {/* Right Clean White Authentication Workspace */}
      <section className="auth-exec-main" aria-labelledby="auth-page-heading">
        <div className="auth-form-container">
          <div>
            <h2 id="auth-page-heading" className="auth-heading">
              {mode === 'otp'
                ? 'Verify your email'
                : mode === 'forgot'
                  ? 'Reset password'
                  : mode === 'reset'
                    ? 'Set a new password'
                    : mode === 'signup'
                      ? 'Create your account'
                      : 'Sign in to Job Hunter'}
            </h2>
            <p className="auth-subtext">
              {mode === 'otp' || mode === 'reset'
                ? 'Enter the 6-digit verification code sent to your inbox.'
                : mode === 'signup'
                  ? 'Get started with Google or verify manually via email OTP.'
                  : 'Welcome back. Enter your credentials to continue.'}
            </p>
          </div>

          {showTabs && (
            <div className="auth-segmented" role="tablist" aria-label="Authentication mode">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                className={`auth-seg-btn ${mode === 'signin' ? 'active' : ''}`}
                onClick={() => {
                  setMode('signin');
                  setError('');
                  setNotice('');
                }}
              >
                <LogIn size={14} />
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                className={`auth-seg-btn ${mode === 'signup' ? 'active' : ''}`}
                onClick={() => {
                  setMode('signup');
                  setError('');
                  setNotice('');
                }}
              >
                <UserPlus size={14} />
                Sign Up
              </button>
            </div>
          )}

          <div aria-live="polite">
            {error && (
              <div className="alert-banner alert-error" role="alert">
                <span>{error}</span>
              </div>
            )}
            {notice && (
              <div className="alert-banner alert-success">
                <Mail size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{notice}</span>
              </div>
            )}
          </div>

          {mode === 'signin' && (
            <form onSubmit={handleSignIn} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <div className="field">
                <label htmlFor="page-signin-email">Email address</label>
                <input
                  id="page-signin-email"
                  name="email"
                  type="email"
                  className="input"
                  autoComplete="email"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                />
                <div className="error-msg">Enter a valid email address.</div>
              </div>

              <div className="field">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label htmlFor="page-signin-password">Password</label>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: '0.1rem 0.35rem', minHeight: '24px', fontSize: '0.78rem', color: 'var(--brand-accent)' }}
                    onClick={() => {
                      setMode('forgot');
                      setError('');
                      setNotice('');
                    }}
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="password-wrap">
                  <input
                    id="page-signin-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    className="input"
                    style={{ paddingRight: '3.5rem' }}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                  />
                  <button
                    type="button"
                    className="show-pw-text-btn"
                    aria-pressed={showPassword}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((s) => !s)}
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              <button type="submit" className="btn btn-primary" style={{ width: '100%', minHeight: '44px' }} disabled={loading}>
                {loading ? 'Signing in...' : 'Sign in'}
                <ArrowRight size={15} />
              </button>
            </form>
          )}

          {mode === 'signup' && (
            <form onSubmit={handleSignUp} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <div className="field">
                <label htmlFor="page-signup-name">Full name</label>
                <input
                  id="page-signup-name"
                  name="name"
                  type="text"
                  className="input"
                  autoComplete="name"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Bhavya Sharma"
                />
                <div className="error-msg">Please enter your full name (at least 2 characters).</div>
              </div>

              <div className="field">
                <label htmlFor="page-signup-email">Email address</label>
                <input
                  id="page-signup-email"
                  name="email"
                  type="email"
                  className="input"
                  autoComplete="email"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                />
                <div className="error-msg">Enter a valid email address.</div>
              </div>

              <div className="field">
                <label htmlFor="page-signup-password">Password</label>
                <div className="password-wrap">
                  <input
                    id="page-signup-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    className="input"
                    style={{ paddingRight: '3.5rem' }}
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                  />
                  <button
                    type="button"
                    className="show-pw-text-btn"
                    aria-pressed={showPassword}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((s) => !s)}
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
                <div className="error-msg">Password must be at least 8 characters long.</div>
              </div>

              <button type="submit" className="btn btn-primary" style={{ width: '100%', minHeight: '44px' }} disabled={loading}>
                {loading ? 'Sending OTP...' : 'Continue with Email OTP'}
                <ArrowRight size={15} />
              </button>
            </form>
          )}

          {showTabs && (
            <>
              <div className="divider">or</div>

              <button
                type="button"
                className="google-outline-btn"
                disabled={loading}
                onClick={() => googleLogin()}
              >
                <GoogleIcon />
                {mode === 'signup' ? 'Sign up with Google' : 'Continue with Google'}
              </button>
            </>
          )}

          {mode === 'otp' && (
            <form onSubmit={handleVerifyOtp} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="field">
                <label htmlFor="page-otp-code">6-Digit Verification Code</label>
                <span className="hint-text">Sent to <strong>{pendingEmail}</strong></span>
                <input
                  id="page-otp-code"
                  name="otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={6}
                  pattern="\d{6}"
                  required
                  autoFocus
                  className="input"
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '1.3rem',
                    letterSpacing: '0.35em',
                    textAlign: 'center',
                  }}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456"
                />
              </div>

              <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={loading || otp.length !== 6}>
                <ShieldCheck size={17} />
                {loading ? 'Verifying...' : 'Verify & Continue'}
              </button>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setMode('signup')}>
                  Change email
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={resendCooldown > 0 || loading}
                  onClick={handleResendOtp}
                >
                  {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
                </button>
              </div>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={handleForgotPassword} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="field">
                <label htmlFor="page-forgot-email">Account Email</label>
                <span className="hint-text">We will send a 6-digit password reset OTP.</span>
                <input
                  id="page-forgot-email"
                  type="email"
                  className="input"
                  autoComplete="email"
                  required
                  autoFocus
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                />
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={loading}>
                <KeyRound size={16} />
                {loading ? 'Sending OTP...' : 'Send Reset OTP'}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setMode('signin')}>
                Back to Sign In
              </button>
            </form>
          )}

          {mode === 'reset' && (
            <form onSubmit={handleResetPassword} style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
              <div className="field">
                <label htmlFor="page-reset-otp">6-Digit Reset OTP</label>
                <span className="hint-text">Sent to <strong>{pendingEmail}</strong></span>
                <input
                  id="page-reset-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  pattern="\d{6}"
                  required
                  autoFocus
                  className="input"
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '1.25rem',
                    letterSpacing: '0.3em',
                    textAlign: 'center',
                  }}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456"
                />
              </div>

              <div className="field">
                <label htmlFor="page-reset-new-password">New Password (min 8 chars)</label>
                <input
                  id="page-reset-new-password"
                  type={showPassword ? 'text' : 'password'}
                  className="input"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                />
              </div>

              <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={loading || otp.length !== 6}>
                <ShieldCheck size={17} />
                {loading ? 'Updating...' : 'Reset Password & Sign In'}
              </button>

              <button type="button" className="btn btn-ghost" onClick={() => setMode('signin')}>
                Back to Sign In
              </button>
            </form>
          )}
        </div>
      </section>
    </main>
  );
};
