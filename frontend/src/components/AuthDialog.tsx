import React, { useEffect, useRef, useState } from 'react';
import { GoogleLogin } from '@react-oauth/google';
import { Eye, EyeOff, KeyRound, Mail, ShieldCheck, X } from 'lucide-react';
import { api, setStoredToken } from '../api';
import type { UserProfile } from '../types';

interface AuthDialogProps {
  open: boolean;
  initialMode: 'signin' | 'signup';
  onClose: () => void;
  onAuthenticated: (user: UserProfile, message?: string) => void;
}

export const AuthDialog: React.FC<AuthDialogProps> = ({
  open,
  initialMode,
  onClose,
  onAuthenticated,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);
  const [mode, setMode] = useState<'signin' | 'signup' | 'otp' | 'forgot' | 'reset'>(initialMode);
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
    setMode(initialMode);
    setError('');
    setNotice('');
  }, [initialMode, open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const handleClose = () => {
    setError('');
    setNotice('');
    onClose();
  };

  const handleGoogleSuccess = async (credentialResponse: { credential?: string }) => {
    if (!credentialResponse.credential) {
      setError('Google did not return a credential token.');
      return;
    }
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const intent = modeRef.current === 'signup' ? 'signup' : 'signin';
      const res = await api.googleAuth({ credential: credentialResponse.credential, intent });
      setStoredToken(res.token);
      onAuthenticated(res.user, res.message);
      handleClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const res = await api.login({ email: email.trim(), password });
      setStoredToken(res.token);
      onAuthenticated(res.user, res.message);
      handleClose();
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
      handleClose();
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
      handleClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setLoading(false);
    }
  };

  const isOutside = (e: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    );
  };

  const showTabs = mode === 'signin' || mode === 'signup';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="auth-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        handleClose();
      }}
      onPointerDown={(e) => {
        pressedOutsideRef.current = isOutside(e);
      }}
      onPointerUp={(e) => {
        if (pressedOutsideRef.current && isOutside(e)) {
          handleClose();
        }
      }}
    >
      <div className="dialog-header">
        <div>
          <h1 id="auth-dialog-title" className="dialog-title">
            {mode === 'otp'
              ? 'Verify your email'
              : mode === 'forgot'
                ? 'Reset your password'
                : mode === 'reset'
                  ? 'Enter OTP & new password'
                  : mode === 'signup'
                    ? 'Create your Job Hunter account'
                    : 'Sign in to Job Hunter'}
          </h1>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            {mode === 'otp' || mode === 'reset'
              ? 'Check your inbox for the 6-digit verification code'
              : 'Save resumes, track applications, and run instant ATS checks'}
          </p>
        </div>
        <button type="button" className="icon-btn" aria-label="Close authentication modal" onClick={handleClose}>
          <X size={18} />
        </button>
      </div>

      <div className="auth-body">
        {showTabs && (
          <>
            <div className="tabs" role="tablist" aria-label="Authentication mode">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                className={`tab-btn ${mode === 'signin' ? 'active' : ''}`}
                onClick={() => {
                  setMode('signin');
                  setError('');
                  setNotice('');
                }}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                className={`tab-btn ${mode === 'signup' ? 'active' : ''}`}
                onClick={() => {
                  setMode('signup');
                  setError('');
                  setNotice('');
                }}
              >
                Sign Up
              </button>
            </div>

            <div className="google-btn-wrap">
              <GoogleLogin
                key={mode}
                onSuccess={handleGoogleSuccess}
                onError={() => setError('Google Sign-In popup failed or was cancelled.')}
                theme="filled_black"
                shape="pill"
                size="large"
                text={mode === 'signup' ? 'signup_with' : 'signin_with'}
                width="300"
              />
            </div>

            <div className="divider">or continue with email</div>
          </>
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
              <label htmlFor="signin-email">Email address</label>
              <input
                id="signin-email"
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
                placeholder="you@example.com"
                autoFocus
              />
              <div className="error-msg">Enter a valid email address (you@example.com).</div>
            </div>

            <div className="field">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label htmlFor="signin-password">Password</label>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ padding: '0.15rem 0.4rem', minHeight: '26px', fontSize: '0.78rem', color: '#34d399' }}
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
                  id="signin-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  className="input"
                  style={{ paddingRight: '2.75rem' }}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  className="password-toggle"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((s) => !s)}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        )}

        {mode === 'signup' && (
          <form onSubmit={handleSignUp} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            <div className="field">
              <label htmlFor="signup-name">Full name</label>
              <input
                id="signup-name"
                name="name"
                type="text"
                className="input"
                autoComplete="name"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Bhavya Sharma"
                autoFocus
              />
              <div className="error-msg">Please enter your full name (at least 2 characters).</div>
            </div>

            <div className="field">
              <label htmlFor="signup-email">Email address</label>
              <span className="hint-text">We will send a 6-digit verification OTP to this email.</span>
              <input
                id="signup-email"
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
                placeholder="you@example.com"
              />
              <div className="error-msg">Enter an email address in the format you@example.com.</div>
            </div>

            <div className="field">
              <label htmlFor="signup-password">Password</label>
              <span className="hint-text">Minimum 8 characters</span>
              <div className="password-wrap">
                <input
                  id="signup-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  className="input"
                  style={{ paddingRight: '2.75rem' }}
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create a strong password"
                />
                <button
                  type="button"
                  className="password-toggle"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((s) => !s)}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              <div className="error-msg">Password must be at least 8 characters long.</div>
            </div>

            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Sending OTP...' : 'Send Email OTP & Continue'}
            </button>
          </form>
        )}

        {mode === 'otp' && (
          <form onSubmit={handleVerifyOtp} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="field">
              <label htmlFor="otp-code">6-Digit Email Verification Code</label>
              <span className="hint-text">Sent to <strong>{pendingEmail}</strong></span>
              <input
                id="otp-code"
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
                  fontSize: '1.35rem',
                  letterSpacing: '0.35em',
                  textAlign: 'center',
                }}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
              />
              <div className="error-msg">Please enter the 6-digit numeric OTP from your email.</div>
            </div>

            <button type="submit" className="btn btn-primary" disabled={loading || otp.length !== 6}>
              <ShieldCheck size={18} />
              {loading ? 'Verifying...' : 'Verify OTP & Sign In'}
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
              <label htmlFor="forgot-email">Account Email Address</label>
              <span className="hint-text">We will send a 6-digit password reset OTP to this email.</span>
              <input
                id="forgot-email"
                type="email"
                className="input"
                autoComplete="email"
                required
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              <KeyRound size={17} />
              {loading ? 'Sending Reset OTP...' : 'Send Reset OTP'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setMode('signin')}>
              Back to Sign In
            </button>
          </form>
        )}

        {mode === 'reset' && (
          <form onSubmit={handleResetPassword} style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
            <div className="field">
              <label htmlFor="reset-otp">6-Digit Reset OTP</label>
              <span className="hint-text">Sent to <strong>{pendingEmail}</strong></span>
              <input
                id="reset-otp"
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
              <label htmlFor="reset-new-password">New Password (min 8 chars)</label>
              <input
                id="reset-new-password"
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

            <button type="submit" className="btn btn-primary" disabled={loading || otp.length !== 6}>
              <ShieldCheck size={17} />
              {loading ? 'Updating Password...' : 'Reset Password & Sign In'}
            </button>

            <button type="button" className="btn btn-ghost" onClick={() => setMode('signin')}>
              Back to Sign In
            </button>
          </form>
        )}
      </div>
    </dialog>
  );
};
