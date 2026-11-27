import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Eye, EyeOff, Lock, Mail, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { loginSchema } from '@/lib/validation';
import { LogoMark } from '@/components/ui/LogoMark';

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

  const { signIn, resendConfirmation, sendPasswordReset, enterDemoMode, mode, missingConfigReason } = useAuth();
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
      setServerError('Enter your email address above first, then click Forgot password.');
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
      <div aria-hidden="true" className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute -top-24 -left-20 w-96 h-96 rounded-full bg-ll-primary/20 blur-3xl animate-aurora" />
        <div className="absolute -bottom-24 -right-16 w-96 h-96 rounded-full bg-ll-electric/25 blur-3xl animate-aurora" />
      </div>

      <main className="relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-ll-xl overflow-hidden ll-glass-card-strong border border-ll-electric/45">
        {/* Left Brand Panel */}
        <section className="lg:col-span-5 bg-electric-gradient text-white p-7 sm:p-10 flex flex-col justify-between gap-8 relative overflow-hidden">
          <div className="flex items-center gap-2.5">
            <LogoMark className="w-10 h-10 ring-2 ring-white/40 rounded-2xl" />
            <span className="font-display font-bold text-lg">LifeLoop AI</span>
          </div>

          <div className="space-y-3">
            <h1 className="font-display font-extrabold text-3xl leading-tight">
              Your Everyday Life, Organized in One Place.
            </h1>
            <p className="text-sm text-white/90 leading-relaxed">
              Unify daily tasks, smart reminders, shopping lists, bills, and Gemini AI inside one calm, futuristic
              workspace.
            </p>
          </div>

          <div className="space-y-2.5 pt-5 border-t border-white/25 text-xs font-medium">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Row-Level Security &amp; server-side AI proxy</span>
            </div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>Natural-language action cards with Undo</span>
            </div>
          </div>
        </section>

        {/* Right Form Panel */}
        <section className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-center gap-6">
          <div className="h-px w-full bg-electric-line opacity-60" />

          <div className="inline-grid grid-cols-2 p-1 rounded-xl bg-ll-bg-2 border border-ll-border w-full max-w-xs">
            <span className="py-2 text-center rounded-lg ll-btn-primary text-xs font-semibold">Sign In</span>
            <Link
              to="/register"
              className="py-2 text-center rounded-lg text-xs font-semibold text-ll-muted hover:text-ll-navy"
            >
              Create Account
            </Link>
          </div>

          <div>
            <h2 className="font-display font-bold text-2xl text-ll-navy">Welcome back</h2>
            <p className="text-sm text-ll-muted mt-1">Sign in to continue to your LifeLoop workspace.</p>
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

            <button
              type="submit"
              disabled={isSubmitting}
              className="ll-btn-primary w-full py-3 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <span>{isSubmitting ? 'Signing in...' : 'Sign In to LifeLoop'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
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
      </main>
    </div>
  );
}
