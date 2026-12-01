import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, Network, ShieldCheck, Building2 } from 'lucide-react';
import { Brand } from '../components/Brand';
import { client, configured } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Alert, Button, Loading } from '../components/ui';
export function AuthPage({ callback = false }: { callback?: boolean }) {
  const { session, loading } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [useOtp, setUseOtp] = useState(false);
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);
  if (loading) return <Loading />;
  if (session && !callback) return <Navigate to="/" replace />;
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (callback) {
        if (!session) throw new Error('This link has expired. Request a new password setup link.');
        const { error } = await client().auth.updateUser({ password });
        if (error) throw error;
        nav('/', { replace: true });
      } else if (forgot) {
        const { error } = await client().functions.invoke('send-password-reset', {
          body: { email: email.trim().toLowerCase() },
        });
        if (error) {
          let msg = error.message;
          try {
            msg = ((await (error.context as Response)?.json()) as { error?: string })?.error || msg;
          } catch {}
          throw new Error(msg);
        }
        setMessage('If an account exists, a password reset link is on its way — from Health ID via Brevo.');
      } else {
        const { error } = await client().auth.signInWithPassword({ email, password });
        if (error) throw error;
        nav('/');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to sign in');
    } finally {
      setBusy(false);
    }
  }
  async function sendCode(e?: FormEvent) {
    if (e) e.preventDefault();
    if (!email.trim()) {
      setError('Enter your email address first');
      return;
    }
    if (cooldown > 0) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { error } = await client().functions.invoke('send-otp', {
        body: { email: email.trim().toLowerCase() },
      });
      if (error) {
        let msg = error.message;
        try {
          msg = ((await (error.context as Response)?.json()) as { error?: string })?.error || msg;
        } catch {}
        throw new Error(msg);
      }
      setOtpSent(true);
      setCooldown(60);
      setMessage('Code sent — check your email. It expires in 10 minutes.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send code');
    } finally {
      setBusy(false);
    }
  }
  async function verifyCode(e: FormEvent) {
    e.preventDefault();
    const code = otp.trim();
    if (!code) {
      setError('Enter the code from your email');
      return;
    }
    if (!email.trim()) {
      setError('Enter your email address');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { error } = await client().auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token: code,
        type: 'magiclink',
      });
      if (error) throw error;
      nav('/', { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Invalid or expired code');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-layout">
      <aside className="auth-brand">
        <div className="brand">
          <Brand />
        </div>
        <div>
          <span className="eyebrow">BETTER CARE. STRONGER CONNECTIONS.</span>
          <h1>
            A healthier network
            <br />
            starts with you.
          </h1>
          <p>
            Bring healthcare closer. Grow your team, connect facilities, and see the impact of every
            partnership.
          </p>
          <div className="auth-features">
            {[
              [Network, 'Your network, connected'],
              [Building2, 'Every onboarding, in view'],
              [ShieldCheck, 'Your earnings, clearly recorded'],
            ].map(([Icon, label]) => {
              const I = Icon as typeof Network;
              return (
                <div key={String(label)}>
                  <I size={20} />
                  {String(label)}
                </div>
              );
            })}
          </div>
        </div>
        <small>Health ID Partner Hub · Built for meaningful partnerships</small>
      </aside>
      <main className="auth-main">
        <div className="auth-form">
          <Brand compact />
          <p className="eyebrow">HEALTH ID PARTNER HUB</p>
          <h1>
            {callback ? 'Set your password' : forgot ? 'Reset your password' : useOtp ? 'Sign in with code' : 'Welcome back'}
          </h1>
          <p>
            {callback
              ? 'Choose a secure password to access your workspace.'
              : forgot
                ? 'Enter your account email to receive a reset link.'
                : useOtp
                  ? otpSent
                    ? 'Enter the code we sent to your email.'
                    : 'We’ll email you a one-time code. It works once and expires quickly.'
                  : 'Sign in to manage your network and track your progress.'}
          </p>
          {!configured && (
            <Alert>
              Backend connection required. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in
              .env.local, then restart the app. See README.md for setup.
            </Alert>
          )}
          {callback ? (
            <form onSubmit={submit}>
              <label className="field">
                Password
                <div className="password">
                  <input
                    type={show ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={12}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    aria-label={show ? 'Hide password' : 'Show password'}
                    onClick={() => setShow(!show)}
                  >
                    {show ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                <small>At least 12 characters.</small>
              </label>
              {error && <Alert>{error}</Alert>}
              {message && (
                <div className="notice" role="status">
                  {message}
                </div>
              )}
              <Button disabled={busy || !configured}>
                {busy ? 'Please wait…' : 'Save password'}
                <ArrowRight size={17} />
              </Button>
            </form>
          ) : useOtp ? (
            <form onSubmit={otpSent ? verifyCode : sendCode}>
              <label className="field">
                Email address
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@organization.com"
                />
              </label>
              {otpSent && (
                <label className="field">
                  Verification code
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    required
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\s/g, ''))}
                    placeholder="Enter 6–8 digit code"
                    maxLength={8}
                  />
                  <small>From Health ID via Brevo. Expires in 10 minutes.</small>
                </label>
              )}
              {error && <Alert>{error}</Alert>}
              {message && (
                <div className="notice" role="status">
                  {message}
                </div>
              )}
              <Button disabled={busy || !configured}>
                {busy ? 'Please wait…' : otpSent ? 'Verify code' : 'Send code'}
                <ArrowRight size={17} />
              </Button>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 4 }}>
                <button
                  className="text-button"
                  type="button"
                  onClick={() => {
                    setUseOtp(false);
                    setError('');
                    setMessage('');
                    setOtpSent(false);
                    setOtp('');
                  }}
                >
                  Use password instead
                </button>
                {otpSent && (
                  <button
                    className="text-button"
                    type="button"
                    disabled={busy || cooldown > 0}
                    onClick={sendCode}
                  >
                    {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
                  </button>
                )}
              </div>
            </form>
          ) : (
            <form onSubmit={submit}>
              <label className="field">
                Email address
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@organization.com"
                />
              </label>
              {!forgot && (
                <label className="field">
                  Password
                  <div className="password">
                    <input
                      type={show ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      aria-label={show ? 'Hide password' : 'Show password'}
                      onClick={() => setShow(!show)}
                    >
                      {show ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </label>
              )}
              {!forgot && (
                <button
                  className="text-button"
                  type="button"
                  onClick={() => {
                    setUseOtp(true);
                    setError('');
                    setMessage('');
                  }}
                >
                  Use verification code instead
                </button>
              )}
              <button
                className="text-button"
                type="button"
                onClick={() => {
                  setForgot(!forgot);
                  setError('');
                  setMessage('');
                }}
              >
                {forgot ? 'Back to sign in' : 'Forgot password?'}
              </button>
              {error && <Alert>{error}</Alert>}
              {message && (
                <div className="notice" role="status">
                  {message}
                </div>
              )}
              <Button disabled={busy || !configured}>
                {busy ? 'Please wait…' : forgot ? 'Send reset link' : 'Sign in'}
                <ArrowRight size={17} />
              </Button>
            </form>
          )}
          <div className="auth-note">
            <ShieldCheck size={17} />
            <span>Access is by invitation. Contact your Health ID administrator to join.</span>
          </div>
        </div>
        <small className="auth-copyright">
          © {new Date().getFullYear()} Health ID. All rights reserved.
        </small>
      </main>
    </div>
  );
}
