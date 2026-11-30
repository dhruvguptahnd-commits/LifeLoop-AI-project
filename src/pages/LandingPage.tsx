import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BellRing,
  CheckCircle2,
  CreditCard,
  Lock,
  ShoppingBag,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { AiOrbAvatar, LogoMark, LoopPatternBackdrop } from '@/components/ui/LogoMark';
import { Tilt3DCard } from '@/components/ui/Tilt3DCard';
import { SpatialOrb3D } from '@/components/ui/SpatialOrb3D';
import { Floating3DBackdrop } from '@/components/ui/Floating3DBackdrop';

const demoScript = [
  {
    prompt: 'Remind me to pay electricity tomorrow at 9 AM.',
    actionTitle: 'Reminder Scheduled',
    actionDetail: 'Pay electricity bill · Tomorrow 9:00 AM',
  },
  {
    prompt: 'Add oat milk and sourdough to my shopping list.',
    actionTitle: 'Shopping List Updated',
    actionDetail: 'Added Oat Milk (x1), Sourdough (x1)',
  },
  {
    prompt: 'Help me plan my day around high-priority deadlines.',
    actionTitle: 'Daily Plan Ready',
    actionDetail: 'Prioritized 3 tasks & 2 upcoming reminders',
  },
];

export function LandingPage() {
  const { user } = useAuth();
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setStepIdx((prev) => (prev + 1) % demoScript.length);
    }, 3600);
    return () => clearInterval(timer);
  }, []);

  const currentDemo = demoScript[stepIdx];

  return (
    <div className="min-h-screen bg-ll-bg text-ll-navy relative overflow-hidden">
      {/* Electric Sky Aurora Artwork & Blobs */}
      <div aria-hidden="true" className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <img
          src="/themes/electric-aurora.jpg"
          alt=""
          className="hidden dark:hidden sm:block absolute inset-0 w-full h-full object-cover opacity-45"
        />
        <img
          src="/themes/midnight-cosmos.jpg"
          alt=""
          className="hidden dark:block absolute inset-0 w-full h-full object-cover opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-ll-bg/55 via-ll-bg/40 to-ll-bg/85" />
        <Floating3DBackdrop />
        <div className="absolute -top-32 -left-24 w-[30rem] h-[30rem] rounded-full bg-ll-electric/25 blur-3xl animate-aurora" />
        <div className="absolute top-1/4 -right-24 w-[28rem] h-[28rem] rounded-full bg-ll-primary/20 blur-3xl animate-aurora" />
        <div className="absolute -bottom-32 left-1/3 w-[26rem] h-[26rem] rounded-full bg-ll-accent/25 blur-3xl animate-aurora" />
        <LoopPatternBackdrop className="absolute top-12 left-1/2 -translate-x-1/2 w-[920px] max-w-none" />
      </div>

      {/* Navbar */}
      <header className="sticky top-0 z-30 bg-ll-bg/80 backdrop-blur-xl border-b border-ll-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5">
            <LogoMark className="w-9 h-9" />
            <span className="font-display font-bold text-lg tracking-tight text-ll-navy">LifeLoop AI</span>
          </Link>

          <nav aria-label="Landing navigation" className="hidden md:flex items-center gap-7 text-sm font-medium text-ll-muted">
            <a href="#features" className="hover:text-ll-primary-accessible transition-colors">Features</a>
            <a href="#how-it-works" className="hover:text-ll-primary-accessible transition-colors">How It Works</a>
            <a href="#ai-showcase" className="hover:text-ll-primary-accessible transition-colors">AI Assistant</a>
          </nav>

          <div className="flex items-center gap-2.5">
            {user ? (
              <Link
                to="/dashboard"
                className="ll-btn-primary inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold"
              >
                Open Dashboard
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-4 py-2 rounded-xl border border-ll-border bg-ll-surface-elevated text-sm font-semibold text-ll-navy hover:border-ll-electric transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="ll-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold"
                >
                  Get Started
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10">
        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 lg:pt-20 lg:pb-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-6 space-y-6"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-ll-surface-elevated border border-ll-electric/45 shadow-ll-card">
              <Zap className="w-4 h-4 text-ll-primary-accessible" aria-hidden="true" />
              <span className="text-xs font-semibold text-ll-primary-accessible">
                Electric Sky Workspace · Powered by Gemini AI
              </span>
            </div>

            <h1 className="font-display font-extrabold text-4xl sm:text-5xl lg:text-[54px] leading-[1.08] tracking-tight text-ll-navy">
              Your Everyday Life,{' '}
              <span className="bg-electric-gradient bg-clip-text text-transparent">Organized in One Place.</span>
            </h1>

            <p className="text-base sm:text-lg text-ll-muted max-w-xl leading-relaxed">
              Manage your tasks, reminders, shopping lists and everyday expenses with one intelligent personal assistant.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Link
                to={user ? '/dashboard' : '/register'}
                className="ll-btn-primary inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl text-sm sm:text-base font-semibold"
              >
                <span>{user ? 'Go to Workspace' : 'Get Started'}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a
                href="#features"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-ll-surface-elevated border border-ll-border text-sm sm:text-base font-semibold text-ll-navy hover:border-ll-electric transition-colors"
              >
                Explore Features
              </a>
            </div>
          </motion.div>

          {/* Animated 3D Dashboard Mockup */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.1 }}
            className="lg:col-span-6 relative"
          >
            <Tilt3DCard maxTilt={6} className="ll-glass-card-strong p-5 sm:p-6 border border-ll-electric/45 relative">
              <div className="h-1 w-full bg-electric-line rounded-full mb-4" />
              <div className="flex items-center justify-between gap-4 mb-5">
                <div className="flex items-center gap-3">
                  <SpatialOrb3D size="sm" active />
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-ll-primary-accessible">
                      Today&apos;s 3D Loop
                    </p>
                    <h2 className="font-display font-bold text-xl text-ll-navy">Daily Overview</h2>
                  </div>
                </div>
                <div className="flex items-center gap-3 px-3.5 py-2 rounded-2xl bg-ll-bg-2 border border-ll-border">
                  <svg className="w-11 h-11 -rotate-90" viewBox="0 0 44 44" aria-hidden="true">
                    <circle cx="22" cy="22" r="17" fill="none" stroke="currentColor" strokeWidth="4.5" className="text-ll-border" />
                    <motion.circle
                      cx="22"
                      cy="22"
                      r="17"
                      fill="none"
                      stroke="#378BEE"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      strokeDasharray="106.8"
                      initial={{ strokeDashoffset: 106.8 }}
                      animate={{ strokeDashoffset: 28 }}
                      transition={{ duration: 1.1, ease: 'easeOut' }}
                    />
                  </svg>
                  <div>
                    <p className="font-mono font-semibold text-sm text-ll-navy tabular-nums">74%</p>
                    <p className="text-[11px] text-ll-muted">On track</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                <motion.div
                  whileHover={{ y: -2 }}
                  className="p-3.5 rounded-2xl bg-ll-bg-2/80 border border-ll-border flex items-center gap-3"
                >
                  <span className="w-9 h-9 rounded-xl bg-electric-gradient text-white flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs text-ll-muted">Priority Task</p>
                    <p className="font-semibold text-sm text-ll-navy truncate">Exhibition Deck Review</p>
                  </div>
                </motion.div>
                <motion.div
                  whileHover={{ y: -2 }}
                  className="p-3.5 rounded-2xl bg-ll-bg-2/80 border border-ll-border flex items-center gap-3"
                >
                  <span className="w-9 h-9 rounded-xl bg-ll-surface-elevated border border-ll-border text-ll-primary-accessible flex items-center justify-center shrink-0">
                    <CreditCard className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs text-ll-muted">Upcoming Bill</p>
                    <p className="font-mono font-semibold text-sm text-ll-navy tabular-nums">$28.00 · Cloud</p>
                  </div>
                </motion.div>
              </div>

              <div className="p-3.5 rounded-2xl bg-ll-surface-elevated border border-ll-electric/45 flex items-center gap-3">
                <AiOrbAvatar size="sm" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ll-primary-accessible">LifeLoop Copilot</p>
                  <p className="text-xs text-ll-navy truncate">
                    &ldquo;Added Oat Milk to shopping &amp; scheduled 9 AM electricity reminder.&rdquo;
                  </p>
                </div>
              </div>
            </Tilt3DCard>
          </motion.div>
        </section>

        {/* Features Bento Grid */}
        <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45 }}
            className="text-center max-w-2xl mx-auto mb-12 space-y-2"
          >
            <p className="text-xs font-semibold uppercase tracking-widest text-ll-primary-accessible">
              Everything Connected
            </p>
            <h2 className="font-display font-bold text-3xl sm:text-4xl text-ll-navy">
              Built for calm daily momentum
            </h2>
            <p className="text-sm sm:text-base text-ll-muted">
              Four focused productivity modules unified by Gemini tool calling and automated reminder delivery.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.4 }}
              whileHover={{ y: -4 }}
              className="md:col-span-7 ll-glass-card p-6 flex flex-col justify-between gap-4"
            >
              <div className="w-11 h-11 rounded-2xl bg-electric-gradient text-white flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-bold text-xl text-ll-navy">Tasks & Smart Reminders</h3>
                <p className="text-sm text-ll-muted mt-1.5">
                  Prioritize High/Medium/Low tasks, switch between card and compact views, schedule recurring alerts,
                  and prevent duplicate reminder dispatches atomically.
                </p>
              </div>
            </motion.div>

            <div className="md:col-span-5 ll-glass-card p-6 flex flex-col justify-between gap-4">
              <div className="w-11 h-11 rounded-2xl bg-ll-bg-2 text-ll-primary-accessible flex items-center justify-center border border-ll-border">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-bold text-xl text-ll-navy">Live Shopping List</h3>
                <p className="text-sm text-ll-muted mt-1.5">
                  Quick-add groceries or supplies, adjust quantities in one tap, or ask the AI assistant to add items
                  while you plan dinner.
                </p>
              </div>
            </div>

            <div className="md:col-span-5 ll-glass-card p-6 flex flex-col justify-between gap-4">
              <div className="w-11 h-11 rounded-2xl bg-ll-bg-2 text-ll-primary-accessible flex items-center justify-center border border-ll-border">
                <CreditCard className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-bold text-xl text-ll-navy">Bills & Spend Analytics</h3>
                <p className="text-sm text-ll-muted mt-1.5">
                  Track due dates, settle bills in one tap, format currency to your locale, and inspect monthly &amp;
                  category breakdowns with interactive charts.
                </p>
              </div>
            </div>

            <div className="md:col-span-7 ll-glass-card p-6 flex flex-col justify-between gap-4 border-ll-electric/45">
              <div className="flex items-center gap-3">
                <AiOrbAvatar size="md" />
                <span className="px-3 py-1 rounded-full bg-ll-bg-2 text-xs font-semibold text-ll-primary-accessible">
                  Server-Side Gemini Function Calling
                </span>
              </div>
              <div>
                <h3 className="font-display font-bold text-xl text-ll-navy">Action-First AI Assistant</h3>
                <p className="text-sm text-ll-muted mt-1.5">
                  Resolves natural relative dates in your timezone, validates parameters with Zod, writes real database
                  records, and gives you one-click Undo confirmation cards.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="ll-glass-card-strong p-8 lg:p-10">
            <div className="mb-8">
              <p className="text-xs font-semibold uppercase tracking-widest text-ll-primary-accessible">How It Works</p>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-ll-navy mt-1">
                From natural thought to organized loop in 3 steps
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  step: '01',
                  title: 'Capture Everything',
                  desc: 'Add tasks, groceries, bills, or speak naturally to your LifeLoop AI assistant.',
                  Icon: Sparkles,
                },
                {
                  step: '02',
                  title: 'Validate & Sync',
                  desc: 'Server-side Zod validation & Row-Level Security keep every record scoped cleanly to your account.',
                  Icon: Lock,
                },
                {
                  step: '03',
                  title: 'Stay Ahead Automatically',
                  desc: 'Scheduled reminders fire on time via Make.com webhooks or built-in in-app notifications.',
                  Icon: BellRing,
                },
              ].map(({ step, title, desc, Icon }) => (
                <div key={step} className="p-5 rounded-2xl bg-ll-bg-2/70 border border-ll-border space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-xs text-ll-primary-accessible">STEP {step}</span>
                    <Icon className="w-5 h-5 text-ll-primary-accessible" />
                  </div>
                  <h3 className="font-display font-bold text-lg text-ll-navy">{title}</h3>
                  <p className="text-sm text-ll-muted">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* AI Assistant Looping Demo Showcase */}
        <section id="ai-showcase" className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="ll-glass-card-strong p-6 sm:p-8 border border-ll-electric/45">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-ll-border">
              <div className="flex items-center gap-3">
                <AiOrbAvatar size="md" />
                <div>
                  <h2 className="font-display font-bold text-xl text-ll-navy">Live AI Action Loop</h2>
                  <p className="text-xs text-ll-muted">Real database actions, zero hallucinated confirmations</p>
                </div>
              </div>
              <div className="flex gap-1.5">
                {demoScript.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setStepIdx(idx)}
                    aria-label={`Preview AI demo step ${idx + 1}`}
                    className={`h-2 rounded-full transition-all ${
                      idx === stepIdx ? 'w-7 bg-ll-primary' : 'w-2 bg-ll-border'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="mt-6 space-y-4">
              <div className="flex justify-end">
                <motion.div
                  key={`p-${stepIdx}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="px-4 py-3 rounded-2xl rounded-br-sm ll-btn-primary text-sm max-w-md"
                >
                  {currentDemo.prompt}
                </motion.div>
              </div>
              <motion.div
                key={`a-${stepIdx}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 }}
                className="flex items-start gap-3"
              >
                <AiOrbAvatar size="sm" pulse={false} />
                <div className="p-4 rounded-2xl bg-ll-bg-2 border border-ll-electric/40 max-w-md space-y-1.5">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-ll-success" />
                    <span className="font-display font-semibold text-sm text-ll-navy">{currentDemo.actionTitle}</span>
                  </div>
                  <p className="font-mono text-xs text-ll-primary-accessible">{currentDemo.actionDetail}</p>
                </div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 text-center">
          <div className="ll-glass-card-strong p-8 sm:p-12 space-y-5 border border-ll-electric/45">
            <h2 className="font-display font-extrabold text-3xl sm:text-4xl text-ll-navy">
              Ready to close every open loop?
            </h2>
            <p className="text-sm sm:text-base text-ll-muted max-w-xl mx-auto">
              Launch your workspace in seconds and experience tasks, reminders, groceries, bills, and Gemini AI in one
              cohesive Electric Sky interface.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                to={user ? '/dashboard' : '/register'}
                className="ll-btn-primary inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl text-sm sm:text-base font-semibold"
              >
                {user ? 'Open Dashboard' : 'Get Started Free'}
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-ll-border bg-ll-bg/80 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-ll-muted">
          <div className="flex items-center gap-2">
            <LogoMark className="w-6 h-6" />
            <span className="font-display font-semibold text-ll-navy">LifeLoop AI</span>
            <span>· Your Everyday Life, Organized in One Place.</span>
          </div>
          <div className="flex items-center gap-5">
            <Link to="/login" className="hover:text-ll-primary-accessible">Sign In</Link>
            <Link to="/register" className="hover:text-ll-primary-accessible">Register</Link>
            <Link to="/dashboard" className="hover:text-ll-primary-accessible">Workspace</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
