import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Mail,
  Mic,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { loginSchema } from '@/lib/validation';
import { LogoMark } from '@/components/ui/LogoMark';
import { Tilt3DCard } from '@/components/ui/Tilt3DCard';
import { SpatialOrb3D } from '@/components/ui/SpatialOrb3D';
import { Floating3DBackdrop } from '@/components/ui/Floating3DBackdrop';
import { GoogleSignInButton } from '@/components/ui/GoogleSignInButton';

type LoginFormValues = {
  email: string;
  password: string;
};

export function LoginPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [resettingPw, setResettingPw] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [magicLoading, setMagicLoading] = useState(false);

  const {
    signIn,
    signInWithGoogle,
    signInWithMagicLink,
    resendConfirmation,
    sendPasswordReset,
    enterDemoMode,
    mode,
    missingConfigReason,
  } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = (location.state as { from?: string } | null)?.from || '/dashboard';

  // Surface any error returned by Supabase Auth redirect (e.g., expired confirmation link)
  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    const hashParams = new URLSearchParams(location.hash.replace(/^#/, ''));
    const errDesc = searchParams.get('error_description') || hashParams.get('error_description');
    if (errDesc) {
      setServerError(errDesc.replace(/\+/g, ' '));
    }
  }, [location.search, location.hash]);

  const {
    register,
    getValues,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    setInfoMessage(null);
    setUnconfirmedEmail(null);
    try {
      await signIn(values.email, values.password);
      pushToast({ kind: 'success', title: 'Welcome back to LifeLoop AI' });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in.';
      setServerError(msg);
      if (msg.toLowerCase().includes('not confirmed')) {
        setUnconfirmedEmail(values.email.trim());
      }
    }
  };

  const handleResend = async () => {
    const email = unconfirmedEmail || getValues('email').trim();
    if (!email) return;
    setResending(true);
    setServerError(null);
    try {
      await resendConfirmation(email);
      setInfoMessage(`Confirmation link resent to ${email}. Check your inbox and spam folder.`);
      pushToast({ kind: 'success', title: 'Confirmation email resent' });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Could not resend confirmation email.');
    } finally {
      setResending(false);
    }
  };

  const handleForgotPassword = async () => {
    const email = getValues('email').trim();
    if (!email || !email.includes('@')) {
      setServerError('Enter your email address below first, then click Forgot password.');
      return;
    }
    setResettingPw(true);
    setServerError(null);
    setInfoMessage(null);
    try {
      await sendPasswordReset(email);
      setInfoMessage(`Password reset email sent to ${email}.`);
      pushToast({ kind: 'success', title: 'Password reset link sent' });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Could not send reset email.');
    } finally {
      setResettingPw(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    setServerError(null);
    setInfoMessage(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not connect with Google.';
      setServerError(msg);
      pushToast({ kind: 'info', title: 'Google OAuth not enabled yet', description: msg });
      document.getElementById('login-email')?.focus();
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleMagicLink = async () => {
    const email = getValues('email').trim();
    if (!email || !email.includes('@')) {
      setServerError('Enter your Gmail / email address below first, then click Gmail Magic Link.');
      return;
    }
    setMagicLoading(true);
    setServerError(null);
    setInfoMessage(null);
    try {
      await signInWithMagicLink(email);
      setInfoMessage(`Instant sign-in link sent to ${email}. Open your Gmail inbox and click the link to log in!`);
      pushToast({ kind: 'success', title: 'Magic login link sent!' });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Could not send magic link.');
    } finally {
      setMagicLoading(false);
    }
  };

  const handleDemoEnter = async () => {
    setServerError(null);
    try {
      await enterDemoMode();
      pushToast({
        kind: 'info',
        title: 'Entered Demo Mode',
        description: 'Using local persistent storage; Supabase cloud credentials are not configured.',
      });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Could not enter Demo Mode.');
    }
  };

  return (
    <div className="min-h-screen bg-ll-bg flex items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      {/* Stitch-style Ambient Wallpaper & Floating Aurora */}
      <div aria-hidden="true" className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <img
          src="/themes/electric-aurora.jpg"
          alt=""
          className="block dark:hidden absolute inset-0 w-full h-full object-cover opacity-60"
        />
        <img
          src="/themes/midnight-cosmos.jpg"
          alt=""
          className="hidden dark:block absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-ll-bg/55 via-ll-bg/35 to-ll-bg-2/75" />
        <div className="absolute inset-0 ll-mesh-grid" />
        <Floating3DBackdrop />
        <div className="absolute -top-24 -left-20 w-96 h-96 rounded-full bg-ll-primary/25 blur-3xl animate-aurora" />
        <div className="absolute -bottom-24 -right-16 w-96 h-96 rounded-full bg-ll-electric/30 blur-3xl animate-aurora" />
      </div>

      <motion.main
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
        className="relative z-10 w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
      >
        {/* Left Stitch-Inspired 3D Bento Showcase (appears second on mobile so Sign In is above the fold) */}
        <Tilt3DCard
          wrapperClassName="order-2 lg:order-1 lg:col-span-6"
          maxTilt={4}
          className="ll-glass-card-strong p-7 sm:p-9 flex flex-col justify-between gap-7 border border-ll-electric/45 relative overflow-hidden"
        >
          <div aria-hidden="true" className="absolute top-0 left-0 right-0 h-1 bg-electric-gradient" />

          <div className="flex items-center justify-between gap-3">
            <Link to="/" className="flex items-center gap-2.5 shrink-0">
              <LogoMark className="w-10 h-10 ring-2 ring-ll-electric/35 rounded-2xl shrink-0" />
              <span className="font-display font-bold text-lg text-ll-navy whitespace-nowrap">LifeLoop AI</span>
            </Link>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-ll-bg-2 border border-ll-electric/40 text-[11px] font-semibold text-ll-primary-accessible whitespace-nowrap shrink-0">
              <Zap className="w-3 h-3 shrink-0" />
              <span>Gemini AI</span>
            </span>
          </div>

          <div className="space-y-3">
            <h1 className="font-display font-extrabold text-3xl sm:text-4xl leading-tight text-ll-navy">
              Your Everyday Life,{' '}
              <span className="bg-electric-gradient bg-clip-text text-transparent">
                Organized in One Place.
              </span>
            </h1>
            <p className="text-sm text-ll-muted leading-relaxed max-w-md">
              Voice-enabled Copilot, instant PDF/PNG bill extraction, smart reminders with Make.com email sync, and
              living bento dashboards.
            </p>
          </div>

          {/* Interactive Popular Bento Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <motion.div
              whileHover={{ y: -3 }}
              transition={{ type: 'spring', stiffness: 300, damping: 22 }}
              className="p-3.5 rounded-2xl bg-ll-bg-2/85 border border-ll-border flex items-center gap-3"
            >
              <SpatialOrb3D size="sm" active />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-ll-primary-accessible flex items-center gap-1">
                  <Mic className="w-3 h-3 shrink-0" /> Voice Copilot
                </p>
                <p className="text-xs font-semibold text-ll-navy truncate">&ldquo;Add bill &amp; remind 9 AM&rdquo;</p>
              </div>
            </motion.div>

            <motion.div
              whileHover={{ y: -3 }}
              transition={{ type: 'spring', stiffness: 300, damping: 22 }}
              className="p-3.5 rounded-2xl bg-ll-bg-2/85 border border-ll-border flex items-center gap-3"
            >
              <span className="w-9 h-9 rounded-xl bg-electric-gradient text-white flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-ll-muted">Smart OCR Extract</p>
                <p className="text-xs font-mono font-bold text-ll-navy truncate">PDF / PNG · $84.50</p>
              </div>
            </motion.div>

            <motion.div
              whileHover={{ y: -3 }}
              transition={{ type: 'spring', stiffness: 300, damping: 22 }}
              className="sm:col-span-2 p-3.5 rounded-2xl bg-ll-bg-2/85 border border-ll-electric/35 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-[var(--ll-success-bg)] text-ll-success flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ll-navy">Daily Loop Momentum</p>
                  <p className="text-[11px] text-ll-muted">Tasks, bills &amp; email automation synced</p>
                </div>
              </div>
              <span className="font-mono font-bold text-sm text-ll-primary-accessible shrink-0">94%</span>
            </motion.div>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-4 border-t border-ll-border text-xs font-medium text-ll-muted">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-ll-primary-accessible" />
              Row-Level Security
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-ll-primary-accessible" />
              Server-side Gemini Proxy
            </span>
          </div>
        </Tilt3DCard>

        {/* Right Crisp Glassmorphic Auth Card (no tilt on inputs so text & buttons stay razor sharp) */}
        <section className="order-1 lg:order-2 lg:col-span-6 ll-glass-card-strong ll-3d-bevel p-6 sm:p-10 flex flex-col justify-center gap-5 border border-ll-electric/45 relative overflow-hidden">
          <div aria-hidden="true" className="absolute top-0 left-0 right-0 h-1 bg-electric-line" />

          <div className="flex items-center justify-between gap-3">
            <div className="inline-grid grid-cols-2 p-1 rounded-xl bg-ll-bg-2 border border-ll-border w-full max-w-xs">
              <span className="py-2 text-center rounded-lg ll-btn-primary text-xs font-semibold">Sign In</span>
              <Link
                to="/register"
                className="py-2 text-center rounded-lg text-xs font-semibold text-ll-muted hover:text-ll-navy transition-colors"
              >
                Create Account
              </Link>
            </div>
            <Link to="/" className="lg:hidden flex items-center gap-1.5 shrink-0">
              <LogoMark className="w-8 h-8" />
            </Link>
          </div>

          <div>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-ll-navy">Welcome back</h2>
            <p className="text-sm text-ll-muted mt-1">Sign in directly with Gmail or your LifeLoop account.</p>
          </div>

          <div className="space-y-2.5">
            <GoogleSignInButton
              onClick={handleGoogleSignIn}
              disabled={googleLoading || isSubmitting}
              label={googleLoading ? 'Connecting to Google...' : 'Continue with Google (Gmail)'}
            />
            {mode === 'full' && (
              <button
                type="button"
                onClick={handleMagicLink}
                disabled={magicLoading}
                className="w-full py-2 px-3 rounded-xl bg-ll-bg-2/80 border border-ll-electric/35 text-xs font-semibold text-ll-primary-accessible hover:border-ll-electric transition-colors flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span className="whitespace-nowrap">
                  {magicLoading ? 'Sending Gmail link...' : '1-Click Gmail Magic Link'}
                </span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider font-semibold text-ll-muted">
            <span className="h-px flex-1 bg-ll-border" />
            <span>or sign in with email</span>
            <span className="h-px flex-1 bg-ll-border" />
          </div>

          {serverError && (
            <div role="alert" className="p-3.5 rounded-xl bg-[var(--ll-danger-bg)] border border-ll-danger/30 text-sm text-ll-danger space-y-2">
              <p>{serverError}</p>
              {unconfirmedEmail && (
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resending}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-ll-surface-elevated border border-ll-danger/30 text-xs font-semibold text-ll-navy hover:border-ll-electric"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
                  {resending ? 'Sending...' : 'Resend confirmation email'}
                </button>
              )}
            </div>
          )}

          {infoMessage && (
            <div role="status" className="p-3.5 rounded-xl bg-ll-bg-2 border border-ll-primary/35 text-sm text-ll-navy">
              {infoMessage}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <div>
              <label htmlFor="login-email" className="block text-xs font-semibold text-ll-navy mb-1.5">
                Email address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-ll-muted absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  {...register('email')}
                  className="ll-input w-full pl-10 pr-3.5 py-2.5 text-sm"
                />
              </div>
              {errors.email && <p className="text-xs text-ll-danger mt-1">{errors.email.message}</p>}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="login-password" className="block text-xs font-semibold text-ll-navy">
                  Password
                </label>
                {mode === 'full' && (
                  <button
                    type="button"
                    onClick={handleForgotPassword}
                    disabled={resettingPw}
                    className="text-xs font-semibold text-ll-primary-accessible hover:underline"
                  >
                    {resettingPw ? 'Sending reset...' : 'Forgot password?'}
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-ll-muted absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  {...register('password')}
                  className="ll-input w-full pl-10 pr-10 py-2.5 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-ll-muted hover:text-ll-navy"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {errors.password && <p className="text-xs text-ll-danger mt-1">{errors.password.message}</p>}
            </div>

            <motion.button
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.99 }}
              type="submit"
              disabled={isSubmitting}
              className="ll-btn-primary w-full py-3 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <span>{isSubmitting ? 'Signing in...' : 'Sign In to LifeLoop'}</span>
              <ArrowRight className="w-4 h-4" />
            </motion.button>
          </form>

          {mode === 'demo' && (
            <div className="pt-3 border-t border-ll-border space-y-2.5">
              <p className="text-xs text-ll-muted">
                {missingConfigReason || 'Supabase cloud credentials are not configured in this environment.'} Launch
                Demo Mode with local persistence and live Gemini AI:
              </p>
              <button
                type="button"
                onClick={handleDemoEnter}
                className="w-full py-2.5 rounded-xl border border-ll-electric/50 bg-ll-bg-2 text-sm font-semibold text-ll-primary-accessible hover:border-ll-primary transition-colors"
              >
                Continue as Alex Chen (Demo Mode)
              </button>
            </div>
          )}
        </section>
      </motion.main>
    </div>
  );
}
