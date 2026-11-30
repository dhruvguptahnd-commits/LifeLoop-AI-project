import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  BellRing,
  CheckCircle2,
  CreditCard,
  Plus,
  ShoppingBag,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useWorkspace } from '@/hooks/useWorkspace';
import { updateBill, updateTask } from '@/services/dataService';
import { computeDashboardMetrics } from '@/utils/calculations';
import { formatDateTimeInTz, isTodayInTz } from '@/utils/dateUtils';
import { cn, formatCurrency } from '@/lib/utils';
import { PriorityBadge } from '@/components/ui/PriorityBadge';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonCard } from '@/components/ui/SkeletonCard';
import { AnimatedCounter } from '@/components/ui/AnimatedCounter';
import { Tilt3DCard } from '@/components/ui/Tilt3DCard';
import { SpatialOrb3D } from '@/components/ui/SpatialOrb3D';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

/** Stagger variants for the bento grid sections */
const bentoContainer = {
  hidden: {},
  show: { transition: { staggerChildren: 0.07 } },
};
const bentoItem = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.3, ease: 'easeOut' as const } },
};

export function DashboardPage() {
  const { user } = useAuth();
  const { data: workspace, isLoading, invalidateWorkspace } = useWorkspace();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const timezone = workspace?.profile?.timezone || 'UTC';
  const currency = workspace?.profile?.currency || 'USD';
  const displayName = workspace?.profile?.display_name || user?.displayName || 'there';

  const metrics = useMemo(() => {
    if (!workspace) return computeDashboardMetrics([], [], [], []);
    return computeDashboardMetrics(
      workspace.tasks,
      workspace.reminders,
      workspace.shopping_items,
      workspace.bills,
    );
  }, [workspace]);

  const todaysTasks = useMemo(() => {
    if (!workspace) return [];
    const todayMatches = workspace.tasks.filter((t) => isTodayInTz(t.due_at, timezone));
    return (todayMatches.length > 0 ? todayMatches : workspace.tasks).slice(0, 5);
  }, [workspace, timezone]);

  const upcomingReminders = useMemo(() => {
    if (!workspace) return [];
    return [...workspace.reminders]
      .filter((r) => r.status !== 'sent')
      .sort((a, b) => new Date(a.remind_at).getTime() - new Date(b.remind_at).getTime())
      .slice(0, 4);
  }, [workspace]);

  const pendingShopping = useMemo(
    () => (workspace?.shopping_items ?? []).filter((i) => !i.purchased).slice(0, 4),
    [workspace],
  );

  const unpaidBills = useMemo(
    () =>
      (workspace?.bills ?? [])
        .filter((b) => !b.paid)
        .sort((a, b) => new Date(a.due_date).getTime() - new Date(b.due_date).getTime())
        .slice(0, 3),
    [workspace],
  );

  const overdueCount = useMemo(
    () => (workspace?.bills ?? []).filter((b) => !b.paid && new Date(b.due_date).getTime() < Date.now()).length,
    [workspace],
  );

  const topPriorityTask = useMemo(
    () =>
      (workspace?.tasks ?? []).find((t) => !t.completed && t.priority === 'high') ||
      (workspace?.tasks ?? []).find((t) => !t.completed),
    [workspace],
  );

  const handleToggleTask = async (taskId: string, currentCompleted: boolean) => {
    try {
      await updateTask(taskId, { completed: !currentCompleted });
      await invalidateWorkspace();
      pushToast({
        kind: 'success',
        title: !currentCompleted ? 'Task completed!' : 'Task reopened',
      });
    } catch (err) {
      pushToast({ kind: 'error', title: 'Could not update task', description: (err as Error).message });
    }
  };

  const handlePayBill = async (billId: string, title: string) => {
    try {
      await updateBill(billId, { paid: true });
      await invalidateWorkspace();
      pushToast({ kind: 'success', title: `Marked "${title}" as paid` });
    } catch (err) {
      pushToast({ kind: 'error', title: 'Could not update bill', description: (err as Error).message });
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <SkeletonCard className="h-36" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </div>
    );
  }

  const ringCircumference = 2 * Math.PI * 26;
  const ringOffset = ringCircumference * (1 - metrics.completionRate / 100);

  return (
    <div className="space-y-6">
      {/* Welcome Hero Banner */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="relative overflow-hidden ll-glass-card-strong p-6 lg:p-8 border border-ll-electric/40"
      >
        <div aria-hidden="true" className="absolute top-0 left-0 right-0 h-1 bg-electric-line" />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-ll-bg-2 border border-ll-electric/35">
              <Zap className="w-3.5 h-3.5 text-ll-primary-accessible" aria-hidden="true" />
              <span className="text-xs font-semibold text-ll-primary-accessible tabular-nums">
                Daily Momentum: {metrics.completionRate}% Complete
              </span>
            </div>
            <div className="flex items-center gap-3">
              <SpatialOrb3D size="sm" active />
              <h1 className="font-display font-bold text-2xl sm:text-3xl text-ll-navy">
                {getGreeting()}, {displayName}
              </h1>
            </div>
            <p className="text-sm text-ll-muted">
              You have{' '}
              <strong className="text-ll-navy font-semibold">{metrics.pendingTasks}</strong> pending tasks,{' '}
              <strong className="text-ll-navy font-semibold">{metrics.upcomingRemindersCount}</strong> upcoming reminders,{' '}
              <strong className="text-ll-navy font-semibold">{metrics.unpaidBillsCount}</strong> unpaid bills, and{' '}
              <strong className="text-ll-navy font-semibold">{metrics.shoppingRemainingCount}</strong> shopping items left.
            </p>
          </div>

          {/* Productivity Progress Ring */}
          <div className="flex items-center gap-4 p-4 rounded-2xl bg-ll-bg-2/80 border border-ll-border shrink-0">
            <div className="relative w-16 h-16 flex items-center justify-center">
              <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
                <circle
                  cx="32"
                  cy="32"
                  r="26"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="6"
                  className="text-ll-border"
                />
                <motion.circle
                  cx="32"
                  cy="32"
                  r="26"
                  fill="none"
                  stroke="url(#dashRingGrad)"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  initial={{ strokeDashoffset: ringCircumference }}
                  animate={{ strokeDashoffset: ringOffset }}
                  transition={{ duration: 0.8, ease: 'easeOut' }}
                />
                <defs>
                  <linearGradient id="dashRingGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#005CAD" />
                    <stop offset="100%" stopColor="#55C8FF" />
                  </linearGradient>
                </defs>
              </svg>
              <span className="absolute font-mono font-semibold text-xs text-ll-navy tabular-nums">
                <AnimatedCounter value={metrics.completionRate} formatter={(n) => `${Math.round(n)}%`} />
              </span>
            </div>
            <div>
              <p className="font-display font-semibold text-sm text-ll-navy">Daily Loop</p>
              <p className="text-xs text-ll-muted tabular-nums">
                {metrics.completedTasks} of {metrics.totalTasks} tasks done
              </p>
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="mt-6 pt-5 border-t border-ll-border flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-semibold text-ll-muted mr-1">Quick actions:</span>
          {[
            { label: 'Add task', to: '/tasks?new=task', icon: Plus },
            { label: 'Create reminder', to: '/tasks?new=reminder', icon: BellRing },
            { label: 'Add shopping item', to: '/shopping', icon: ShoppingBag },
            { label: 'Add bill', to: '/bills?new=bill', icon: CreditCard },
            { label: 'Ask AI', to: '/assistant', icon: Sparkles, primary: true },
          ].map((act) => {
            const Icon = act.icon;
            return (
              <Link
                key={act.label}
                to={act.to}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all',
                  act.primary
                    ? 'll-btn-primary text-white'
                    : 'bg-ll-surface-elevated border border-ll-border text-ll-navy hover:border-ll-electric',
                )}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{act.label}</span>
              </Link>
            );
          })}
        </div>
      </motion.section>

      {/* Summary Metric Cards */}
      <section aria-label="Overview metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          {
            label: 'Tasks Overview',
            value: `${metrics.pendingTasks} Pending`,
            sub: `${metrics.completedTasks} completed · ${metrics.totalTasks} total`,
            icon: CheckCircle2,
            to: '/tasks',
            tone: 'bg-ll-bg-2 text-ll-primary-accessible',
          },
          {
            label: 'Upcoming Reminders',
            value: `${metrics.upcomingRemindersCount} Scheduled`,
            sub: metrics.dueRemindersCount > 0 ? `${metrics.dueRemindersCount} due now` : 'On schedule',
            icon: BellRing,
            to: '/tasks',
            tone: 'bg-ll-bg-2 text-ll-primary-accessible',
          },
          {
            label: 'Shopping List',
            value: `${metrics.shoppingRemainingCount} Remaining`,
            sub: `${metrics.shoppingPurchasedCount} purchased`,
            icon: ShoppingBag,
            to: '/shopping',
            tone: 'bg-ll-bg-2 text-ll-primary-accessible',
          },
          {
            label: 'Unpaid Bills',
            value: formatCurrency(metrics.unpaidBillsTotal, currency),
            sub: `${metrics.unpaidBillsCount} unpaid · ${formatCurrency(metrics.paidBillsTotal, currency)} paid`,
            icon: CreditCard,
            to: '/bills',
            tone: 'bg-[var(--ll-warning-bg)] text-ll-warning',
          },
        ].map((card, i) => {
          const Icon = card.icon;
          return (
            <Tilt3DCard key={card.label} maxTilt={7} className="rounded-[22px]">
              <motion.button
                type="button"
                onClick={() => navigate(card.to)}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: i * 0.04 }}
                className="w-full h-full text-left ll-glass-card p-5 hover:border-ll-electric/70 transition-all"
              >
                <div className="flex items-center justify-between mb-3">
                  <span className={cn('w-10 h-10 rounded-xl flex items-center justify-center', card.tone)}>
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <ArrowRight className="w-4 h-4 text-ll-muted" aria-hidden="true" />
                </div>
                <p className="text-xs font-medium text-ll-muted">{card.label}</p>
                <p className="font-display font-bold text-2xl text-ll-navy tabular-nums mt-0.5">{card.value}</p>
                <p className="text-xs text-ll-muted mt-1 tabular-nums">{card.sub}</p>
              </motion.button>
            </Tilt3DCard>
          );
        })}
      </section>

      {/* AI Smart Briefing 3D Card */}
      <Tilt3DCard maxTilt={3} className="ll-glass-card p-4 sm:p-5 border border-ll-electric/45 rounded-[22px]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <SpatialOrb3D size="sm" active />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-ll-primary-accessible uppercase tracking-wider">
                Live AI Smart Briefing
              </p>
              <p className="text-sm font-medium text-ll-navy mt-0.5">
                {overdueCount > 0 ? (
                  <>
                    You have <strong className="text-ll-danger">{overdueCount} overdue bill(s)</strong>
                    {topPriorityTask ? ` and priority task "${topPriorityTask.title}" waiting.` : ' needing attention.'}
                  </>
                ) : topPriorityTask ? (
                  <>
                    Next top focus: <strong className="text-ll-navy">&ldquo;{topPriorityTask.title}&rdquo;</strong>
                    {metrics.upcomingRemindersCount > 0
                      ? ` · ${metrics.upcomingRemindersCount} reminder(s) queued.`
                      : ' — schedule looks clear!'}
                  </>
                ) : (
                  'All caught up! Use Voice Copilot to plan tomorrow or upload a bill to auto-extract.'
                )}
              </p>
            </div>
          </div>
          <Link
            to="/assistant"
            className="ll-btn-primary px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 self-start sm:self-auto"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Open Voice Copilot</span>
          </Link>
        </div>
      </Tilt3DCard>

      {/* Main Bento Grid */}
      <motion.div
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        variants={bentoContainer}
        initial="hidden"
        animate="show"
      >
        {/* Today's Tasks */}
        <motion.section variants={bentoItem} className="lg:col-span-7 ll-glass-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-lg text-ll-navy">Today&apos;s Tasks</h2>
              <p className="text-xs text-ll-muted">Click a checkbox to mark complete</p>
            </div>
            <Link
              to="/tasks"
              className="inline-flex items-center gap-1 text-xs font-semibold text-ll-primary-accessible hover:underline"
            >
              <span>View all</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {todaysTasks.length === 0 ? (
            <EmptyState
              variant="tasks"
              title="No tasks yet"
              description="Create your first task or ask the AI assistant to plan your day."
              action={
                <Link to="/tasks?new=task" className="ll-btn-primary px-4 py-2 rounded-xl text-xs font-semibold">
                  Create Task
                </Link>
              }
            />
          ) : (
            <div className="space-y-2.5">
              <AnimatePresence>
                {todaysTasks.map((task) => (
                  <motion.div
                    key={task.id}
                    layout
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 8 }}
                    transition={{ duration: 0.2 }}
                    className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-ll-bg-2/70 border border-ll-border hover:border-ll-electric/60 transition-colors"
                  >
                    <label className="flex items-center gap-3 min-w-0 cursor-pointer flex-1">
                      <input
                        type="checkbox"
                        checked={task.completed}
                        onChange={() => handleToggleTask(task.id, task.completed)}
                        className="w-5 h-5 rounded-md border-ll-border text-ll-primary focus:ring-ll-electric cursor-pointer shrink-0"
                      />
                      <div className="min-w-0">
                        <p
                          className={cn(
                            'font-medium text-sm truncate',
                            task.completed ? 'line-through text-ll-muted' : 'text-ll-navy',
                          )}
                        >
                          {task.title}
                        </p>
                        <p className="font-mono text-xs text-ll-muted tabular-nums">
                          {task.due_at ? formatDateTimeInTz(task.due_at, timezone, 'MMM d · h:mm a') : task.category}
                        </p>
                      </div>
                    </label>
                    <PriorityBadge priority={task.priority} />
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}
        </motion.section>

        {/* Upcoming Reminders */}
        <motion.section variants={bentoItem} className="lg:col-span-5 ll-glass-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-lg text-ll-navy">Upcoming Reminders</h2>
              <p className="text-xs text-ll-muted">Chronological alert queue</p>
            </div>
            <Link
              to="/tasks?new=reminder"
              className="inline-flex items-center gap-1 text-xs font-semibold text-ll-primary-accessible hover:underline"
            >
              <span>Schedule</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {upcomingReminders.length === 0 ? (
            <EmptyState
              variant="reminders"
              title="No upcoming reminders"
              description="Schedule a reminder or tell the AI assistant when to alert you."
            />
          ) : (
            <div className="space-y-2.5">
              {upcomingReminders.map((rem) => (
                <div
                  key={rem.id}
                  className="flex items-start gap-3 p-3.5 rounded-2xl bg-ll-bg-2/70 border border-ll-border"
                >
                  <span className="w-9 h-9 rounded-xl bg-electric-gradient text-white flex items-center justify-center shrink-0">
                    <BellRing className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-sm text-ll-navy truncate">{rem.title}</p>
                    <p className="font-mono text-xs text-ll-muted tabular-nums mt-0.5">
                      {formatDateTimeInTz(rem.remind_at, timezone, 'MMM d · h:mm a')}
                      {rem.recurrence !== 'none' && ` · ${rem.recurrence}`}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </motion.section>

        {/* Shopping Preview */}
        <motion.section variants={bentoItem} className="lg:col-span-6 ll-glass-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-lg text-ll-navy">Shopping Preview</h2>
              <p className="text-xs text-ll-muted tabular-nums">
                {metrics.shoppingRemainingCount} pending · {metrics.shoppingPurchasedCount} purchased
              </p>
            </div>
            <Link
              to="/shopping"
              className="inline-flex items-center gap-1 text-xs font-semibold text-ll-primary-accessible hover:underline"
            >
              <span>Open list</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {pendingShopping.length === 0 ? (
            <EmptyState
              variant="shopping"
              title="All items purchased"
              description="Your shopping cart is clear. Add groceries or supplies whenever needed."
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {pendingShopping.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 p-3 rounded-xl bg-ll-bg-2/70 border border-ll-border"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ll-navy truncate">{item.name}</p>
                    <p className="text-[11px] text-ll-muted">{item.category}</p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-ll-primary-accessible tabular-nums">
                    x{item.quantity}
                  </span>
                </div>
              ))}
            </div>
          )}
        </motion.section>

        {/* Expense Summary */}
        <motion.section variants={bentoItem} className="lg:col-span-6 ll-glass-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-lg text-ll-navy">Expense Summary</h2>
              <p className="text-xs text-ll-muted tabular-nums">
                Paid {formatCurrency(metrics.paidBillsTotal, currency)} of{' '}
                {formatCurrency(metrics.totalBillsAmount, currency)}
              </p>
            </div>
            <Link
              to="/bills"
              className="inline-flex items-center gap-1 text-xs font-semibold text-ll-primary-accessible hover:underline"
            >
              <span>Manage bills</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {metrics.totalBillsAmount > 0 && (
            <div className="space-y-1.5">
              <div className="w-full h-2.5 rounded-full bg-ll-bg-2 overflow-hidden border border-ll-border">
                <motion.div
                  className="h-full rounded-full bg-electric-gradient"
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.round((metrics.paidBillsTotal / metrics.totalBillsAmount) * 100)}%` }}
                  transition={{ duration: 0.7, ease: 'easeOut' }}
                />
              </div>
            </div>
          )}

          {unpaidBills.length === 0 ? (
            <EmptyState
              variant="bills"
              title="No unpaid bills"
              description="All tracked bills are settled."
            />
          ) : (
            <div className="space-y-2.5">
              {unpaidBills.map((bill) => {
                const isOverdue = new Date(bill.due_date).getTime() < Date.now();
                return (
                  <div
                    key={bill.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-ll-bg-2/70 border border-ll-border"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-sm text-ll-navy truncate">{bill.title}</p>
                        {isOverdue && (
                          <span className="px-1.5 py-0.5 rounded-full bg-[var(--ll-danger-bg)] text-ll-danger text-[10px] font-bold uppercase shrink-0">
                            Overdue
                          </span>
                        )}
                      </div>
                      <p className={cn('font-mono text-xs tabular-nums', isOverdue ? 'text-ll-danger' : 'text-ll-muted')}>
                        Due {formatDateTimeInTz(bill.due_date, timezone, 'MMM d, yyyy')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-mono font-semibold text-sm text-ll-navy tabular-nums">
                        {formatCurrency(bill.amount, currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handlePayBill(bill.id, bill.title)}
                        className="px-3 py-1.5 rounded-lg ll-btn-primary text-xs font-semibold"
                      >
                        Mark Paid
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </motion.section>
      </motion.div>
    </div>
  );
}
