import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, Lock, Mail, MailCheck, RefreshCw, Sparkles, User } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { registerSchema } from '@/lib/validation';
import { LogoMark } from '@/components/ui/LogoMark';

type RegisterValues = {
  display_name: string;
  email: string;
  password: string;
};

export function RegisterPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [confirmationState, setConfirmationState] = useState<{
    email: string;
    message: string;
    alreadyRegistered?: boolean;
  } | null>(null);
  const [resending, setResending] = useState(false);

  const { signUp, resendConfirmation } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { display_name: '', email: '', password: '' },
  });

  const onSubmit = async (values: RegisterValues) => {
    setServerError(null);
    setConfirmationState(null);
    try {
      const result = await signUp(values.display_name, values.email, values.password);
      if (result.needsEmailConfirmation) {
        const msg =
          result.message ||
          'Account created! Please check your email inbox to confirm your address before signing in.';
        setConfirmationState({
          email: values.email.trim(),
          message: msg,
          alreadyRegistered: result.alreadyRegistered,
        });
        pushToast({
          kind: 'info',
          title: result.alreadyRegistered ? 'Account already exists' : 'Confirm your email',
          description: msg,
        });
        return;
      }
      pushToast({ kind: 'success', title: 'Workspace ready!', description: `Welcome, ${values.display_name}` });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to register.');
    }
  };

  const handleResend = async () => {
    if (!confirmationState) return;
    setResending(true);
    setServerError(null);
    try {
      await resendConfirmation(confirmationState.email);
      pushToast({ kind: 'success', title: 'Confirmation email resent' });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Could not resend confirmation email.');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen bg-ll-bg flex items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      <div aria-hidden="true" className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute -top-24 -left-20 w-96 h-96 rounded-full bg-ll-primary/20 blur-3xl animate-aurora" />
        <div className="absolute -bottom-24 -right-16 w-96 h-96 rounded-full bg-ll-electric/25 blur-3xl animate-aurora" />
      </div>

      <main className="relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-ll-xl overflow-hidden ll-glass-card-strong border border-ll-electric/45">
        <section className="lg:col-span-5 bg-electric-gradient text-white p-7 sm:p-10 flex flex-col justify-between gap-8">
          <Link to="/" className="flex items-center gap-2.5">
            <LogoMark className="w-10 h-10 ring-2 ring-white/40 rounded-2xl" />
            <span className="font-display font-bold text-lg">LifeLoop AI</span>
          </Link>

          <div className="space-y-3">
            <h1 className="font-display font-extrabold text-3xl leading-tight">
              Start organizing your life in seconds.
            </h1>
            <p className="text-sm text-white/90 leading-relaxed">
              Create your personal workspace for tasks, reminders, groceries, monthly bills, and AI-assisted daily
              planning.
            </p>
          </div>

          <p className="text-xs text-white/80 pt-5 border-t border-white/25">
            Your preferences, timezone, and currency sync automatically across every module.
          </p>
        </section>

        <section className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-center gap-6">
          <div className="h-px w-full bg-electric-line opacity-60" />

          <div className="inline-grid grid-cols-2 p-1 rounded-xl bg-ll-bg-2 border border-ll-border w-full max-w-xs">
            <Link
              to="/login"
              className="py-2 text-center rounded-lg text-xs font-semibold text-ll-muted hover:text-ll-navy"
            >
              Sign In
            </Link>
            <span className="py-2 text-center rounded-lg ll-btn-primary text-xs font-semibold">Create Account</span>
          </div>

          <div>
            <h2 className="font-display font-bold text-2xl text-ll-navy">Create your account</h2>
            <p className="text-sm text-ll-muted mt-1">Set up your profile and launch your dashboard.</p>
          </div>

          {serverError && (
            <div role="alert" className="p-3.5 rounded-xl bg-[var(--ll-danger-bg)] border border-ll-danger/30 text-sm text-ll-danger">
              {serverError}
            </div>
          )}

          {confirmationState ? (
            <div className="p-5 rounded-2xl bg-ll-bg-2 border border-ll-electric/45 space-y-4">
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-xl bg-electric-gradient text-white flex items-center justify-center shrink-0">
                  <MailCheck className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="font-display font-bold text-base text-ll-navy">
                    {confirmationState.alreadyRegistered ? 'Email already registered' : 'Check your email inbox'}
                  </h3>
                  <p className="text-sm text-ll-muted mt-1">{confirmationState.message}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <Link
                  to="/login"
                  className="ll-btn-primary px-4 py-2 rounded-xl text-xs font-semibold"
                >
                  Go to Sign In
                </Link>
                {!confirmationState.alreadyRegistered && (
                  <button
                    type="button"
                    onClick={handleResend}
                    disabled={resending}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-ll-surface-elevated border border-ll-border text-xs font-semibold text-ll-navy hover:border-ll-electric"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
                    {resending ? 'Resending...' : 'Resend confirmation email'}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <div>
                <label htmlFor="reg-name" className="block text-xs font-semibold text-ll-navy mb-1.5">
                  Full name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-ll-muted absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    id="reg-name"
                    type="text"
                    placeholder="Alex Chen"
                    {...register('display_name')}
                    className="ll-input w-full pl-10 pr-3.5 py-2.5 text-sm"
                  />
                </div>
                {errors.display_name && <p className="text-xs text-ll-danger mt-1">{errors.display_name.message}</p>}
              </div>

              <div>
                <label htmlFor="reg-email" className="block text-xs font-semibold text-ll-navy mb-1.5">
                  Email address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-ll-muted absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    id="reg-email"
                    type="email"
                    placeholder="alex.chen@university.edu"
                    {...register('email')}
                    className="ll-input w-full pl-10 pr-3.5 py-2.5 text-sm"
                  />
                </div>
                {errors.email && <p className="text-xs text-ll-danger mt-1">{errors.email.message}</p>}
              </div>

              <div>
                <label htmlFor="reg-password" className="block text-xs font-semibold text-ll-navy mb-1.5">
                  Create password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-ll-muted absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Minimum 8 characters"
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
                <span>{isSubmitting ? 'Creating workspace...' : 'Create Workspace'}</span>
                <Sparkles className="w-4 h-4" />
              </button>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}
