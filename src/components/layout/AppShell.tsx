import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  Calendar,
  CheckSquare,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Search,
  Settings,
  ShoppingBag,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { BACKDROP_THEMES, useTheme } from '@/contexts/ThemeContext';
import { useWorkspace } from '@/hooks/useWorkspace';
import { computeDashboardMetrics } from '@/utils/calculations';
import { formatDateTimeInTz } from '@/utils/dateUtils';
import { cn } from '@/lib/utils';
import { LogoMark } from '@/components/ui/LogoMark';
import { CommandPalette } from '@/components/layout/CommandPalette';
import { Floating3DBackdrop } from '@/components/ui/Floating3DBackdrop';

export function AppShell() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const { user, mode, signOut } = useAuth();
  const { theme, toggleTheme, backdropTheme, setBackdropTheme } = useTheme();
  const activeBackdrop = BACKDROP_THEMES.find((t) => t.id === backdropTheme);
  const { data: workspace } = useWorkspace();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setMobileDrawerOpen(false);
    setNotifOpen(false);
    setThemeMenuOpen(false);
    setProfileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const metrics = useMemo(() => {
    if (!workspace) {
      return computeDashboardMetrics([], [], [], []);
    }
    return computeDashboardMetrics(
      workspace.tasks,
      workspace.reminders,
      workspace.shopping_items,
      workspace.bills,
    );
  }, [workspace]);

  const timezone = workspace?.profile?.timezone || 'UTC';
  const displayName = workspace?.profile?.display_name || user?.displayName || 'LifeLoop Member';
  const initials = displayName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/tasks', label: 'Tasks & Reminders', icon: CheckSquare, badge: metrics.pendingTasks, badgeTone: 'primary' as const },
    { to: '/shopping', label: 'Shopping List', icon: ShoppingBag, badge: metrics.shoppingRemainingCount, badgeTone: 'neutral' as const },
    { to: '/bills', label: 'Bills & Expenses', icon: Receipt, badge: metrics.unpaidBillsCount, badgeTone: 'warning' as const },
    { to: '/assistant', label: 'AI Assistant', icon: Sparkles, dot: true },
    { to: '/settings', label: 'Settings', icon: Settings },
  ];

  const todayFormatted = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());

  const recentNotifications = workspace?.notification_log?.slice(0, 5) ?? [];

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-ll-bg text-ll-navy relative flex">
      {/* Custom Background Theme Artwork + Subtle Ambient Electric Glows */}
      <div aria-hidden="true" className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        {activeBackdrop?.image && (
          <img
            src={activeBackdrop.image}
            alt=""
            className="absolute inset-0 w-full h-full object-cover opacity-45 dark:opacity-35 transition-opacity duration-500"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-br from-ll-bg/65 via-ll-bg/45 to-ll-bg-2/70" />
        <div className="absolute inset-0 ll-mesh-grid" />
        <Floating3DBackdrop />
        <div className="absolute -top-28 -right-16 w-96 h-96 rounded-full bg-ll-electric/15 blur-3xl animate-aurora" />
        <div className="absolute bottom-0 left-1/4 w-80 h-80 rounded-full bg-ll-primary/10 blur-3xl animate-aurora" />
      </div>

      {/* Desktop Collapsible Sidebar */}
      <aside
        className={cn(
          'hidden lg:flex flex-col justify-between sticky top-0 h-screen shrink-0 z-20 border-r border-ll-border bg-ll-surface backdrop-blur-xl p-4 transition-[width] duration-200',
          collapsed ? 'w-20' : 'w-64',
        )}
      >
        <div className="flex flex-col gap-5">
          <div className="flex items-center justify-between gap-2 px-1">
            <Link to="/dashboard" className="flex items-center gap-2.5 min-w-0">
              <LogoMark className="w-9 h-9" />
              {!collapsed && (
                <span className="font-display font-bold text-lg tracking-tight text-ll-navy truncate">
                  LifeLoop AI
                </span>
              )}
            </Link>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-ll-muted hover:text-ll-primary-accessible hover:bg-ll-bg-2 transition-colors"
            >
              {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
          </div>

          <div className="h-px w-full bg-electric-line opacity-60" />

          <nav aria-label="Main navigation" className="flex flex-col gap-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  title={collapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    cn(
                      'relative flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors',
                      isActive ? 'text-white' : 'text-ll-muted hover:text-ll-navy hover:bg-ll-bg-2/80',
                      collapsed && 'justify-center px-2',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <motion.span
                          layoutId="sidebar-active-pill"
                          transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                          className="absolute inset-0 rounded-xl ll-btn-primary shadow-ll-glow -z-0"
                        />
                      )}
                      <span className="relative z-10 flex items-center gap-3 min-w-0">
                        <Icon
                          className={cn(
                            'w-5 h-5 shrink-0',
                            !isActive && item.to === '/assistant' && 'text-ll-primary-accessible',
                          )}
                          aria-hidden="true"
                        />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </span>
                      {!collapsed && typeof item.badge === 'number' && item.badge > 0 && (
                        <span
                          className={cn(
                            'relative z-10 min-w-5 h-5 px-1.5 rounded-full text-[11px] font-bold flex items-center justify-center tabular-nums',
                            isActive
                              ? 'bg-white/25 text-white'
                              : item.badgeTone === 'warning'
                                ? 'bg-[var(--ll-warning-bg)] text-ll-warning'
                                : 'bg-ll-bg-2 text-ll-primary-accessible',
                          )}
                        >
                          {item.badge}
                        </span>
                      )}
                      {!collapsed && item.dot && (
                        <span
                          className={cn(
                            'relative z-10 w-2 h-2 rounded-full shrink-0',
                            isActive ? 'bg-white' : 'bg-ll-electric ring-4 ring-ll-electric/25',
                          )}
                        />
                      )}
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col gap-3 pt-4 border-t border-ll-border">
          {mode === 'demo' && !collapsed && (
            <div className="px-3 py-2 rounded-xl bg-ll-bg-2 border border-ll-electric/30 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ll-primary-accessible">Demo Mode</span>
              <span className="text-[11px] text-ll-muted">Local store</span>
            </div>
          )}

          <Link
            to="/settings"
            className={cn(
              'flex items-center gap-3 p-2 rounded-xl hover:bg-ll-bg-2 transition-colors',
              collapsed && 'justify-center',
            )}
          >
            <div className="w-9 h-9 rounded-full bg-electric-gradient text-white font-display font-bold text-xs flex items-center justify-center shrink-0 ring-2 ring-ll-accent/50">
              {initials}
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="font-display font-semibold text-sm text-ll-navy truncate">{displayName}</p>
                <p className="text-xs text-ll-muted truncate">{user?.email}</p>
              </div>
            )}
          </Link>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 relative z-10 pb-24 lg:pb-6">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 py-3.5 bg-ll-bg/85 backdrop-blur-xl border-b border-ll-border">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden w-10 h-10 rounded-xl bg-ll-surface-elevated border border-ll-border flex items-center justify-center text-ll-navy"
            >
              <Menu className="w-5 h-5" />
            </button>
            <Link to="/dashboard" className="flex items-center gap-2 lg:hidden shrink-0">
              <LogoMark className="w-8 h-8" />
              <span className="font-display font-bold text-base text-ll-navy whitespace-nowrap">LifeLoop AI</span>
            </Link>

            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-ll-surface-elevated border border-ll-border text-xs text-ll-muted font-mono tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-ll-primary-accessible" aria-hidden="true" />
              <span>{todayFormatted}</span>
            </div>

            {mode === 'demo' && (
              <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-ll-bg-2 border border-ll-electric/35 text-[11px] font-semibold text-ll-primary-accessible">
                <span className="w-1.5 h-1.5 rounded-full bg-ll-electric" />
                Demo Mode (Local Persistence)
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Search / Command Palette */}
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="inline-flex items-center gap-2 px-2.5 sm:px-3 py-2 rounded-xl bg-ll-surface-elevated border border-ll-border text-xs sm:text-sm text-ll-muted hover:text-ll-navy hover:border-ll-electric transition-colors"
              aria-label="Search or run command (Ctrl+K)"
            >
              <Search className="w-4 h-4 text-ll-primary-accessible" />
              <span className="hidden md:inline">Search workspace...</span>
              <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-ll-bg-2 text-[10px] font-mono text-ll-muted">
                Ctrl K
              </kbd>
            </button>

            {/* Background Theme Picker */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setThemeMenuOpen((o) => !o)}
                aria-label="Choose background theme"
                title="Background theme"
                className="flex w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-ll-surface-elevated border border-ll-border items-center justify-center text-ll-muted hover:text-ll-primary-accessible transition-colors"
              >
                <Palette className="w-4 h-4" />
              </button>
              <AnimatePresence>
                {themeMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97 }}
                    className="absolute right-0 mt-2 w-60 ll-glass-card-strong p-3 z-40 space-y-2"
                  >
                    <p className="font-display font-semibold text-xs text-ll-navy px-1">Background Theme</p>
                    <div className="grid grid-cols-2 gap-2">
                      {BACKDROP_THEMES.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setBackdropTheme(t.id);
                            setThemeMenuOpen(false);
                          }}
                          className={cn(
                            'p-1.5 rounded-xl border text-left transition-all',
                            backdropTheme === t.id
                              ? 'border-ll-electric ring-2 ring-ll-electric/30 bg-ll-bg-2'
                              : 'border-ll-border hover:border-ll-electric/60',
                          )}
                        >
                          <div className={cn('h-10 w-full rounded-lg overflow-hidden bg-gradient-to-br mb-1', t.previewClass)}>
                            {t.image && <img src={t.image} alt={t.label} className="w-full h-full object-cover" />}
                          </div>
                          <p className="text-[11px] font-semibold text-ll-navy truncate">{t.label}</p>
                        </button>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Theme toggle (hidden on very small mobile; available in drawer & Settings) */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
              className="hidden sm:flex w-10 h-10 rounded-xl bg-ll-surface-elevated border border-ll-border items-center justify-center text-ll-muted hover:text-ll-primary-accessible transition-colors"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-ll-surface-elevated border border-ll-border flex items-center justify-center text-ll-muted hover:text-ll-primary-accessible transition-colors"
              >
                <Bell className="w-4 h-4" />
                {recentNotifications.length > 0 && (
                  <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-ll-electric ring-2 ring-ll-surface-elevated" />
                )}
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97 }}
                    className="absolute right-0 mt-2 w-80 ll-glass-card-strong p-4 z-40"
                  >
                    <div className="flex items-center justify-between mb-3">
                      <p className="font-display font-semibold text-sm text-ll-navy">Activity & Notifications</p>
                      <Link
                        to="/settings"
                        className="text-xs font-semibold text-ll-primary-accessible hover:underline"
                      >
                        Preferences
                      </Link>
                    </div>
                    {recentNotifications.length === 0 ? (
                      <p className="text-xs text-ll-muted py-4 text-center">No notifications logged yet.</p>
                    ) : (
                      <div className="space-y-2 max-h-64 overflow-y-auto">
                        {recentNotifications.map((log) => (
                          <div key={log.id} className="p-2.5 rounded-xl bg-ll-bg-2/70 border border-ll-border text-xs">
                            <p className="font-medium text-ll-navy">{log.message}</p>
                            <p className="text-ll-muted mt-0.5 font-mono text-[11px]">
                              {log.channel} · {log.status} · {formatDateTimeInTz(log.sent_at, timezone, 'MMM d, h:mm a')}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Ask AI CTA */}
            <Link
              to="/assistant"
              className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 rounded-xl ll-btn-primary text-sm font-semibold"
            >
              <Sparkles className="w-4 h-4" />
              <span>Ask AI</span>
            </Link>

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((o) => !o)}
                aria-label="Profile menu"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-electric-gradient text-white font-display font-bold text-xs flex items-center justify-center ring-2 ring-ll-accent/50"
              >
                {initials}
              </button>
              <AnimatePresence>
                {profileMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97 }}
                    className="absolute right-0 mt-2 w-56 ll-glass-card-strong p-2 z-40"
                  >
                    <div className="px-3 py-2 border-b border-ll-border mb-1">
                      <p className="font-display font-semibold text-sm text-ll-navy truncate">{displayName}</p>
                      <p className="text-xs text-ll-muted truncate">{user?.email}</p>
                    </div>
                    <Link
                      to="/settings"
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-ll-navy hover:bg-ll-bg-2"
                    >
                      <Settings className="w-4 h-4 text-ll-muted" />
                      Settings
                    </Link>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-ll-danger hover:bg-[var(--ll-danger-bg)] text-left"
                    >
                      <LogOut className="w-4 h-4" />
                      Sign Out
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around px-2 py-2 bg-ll-surface-elevated/95 backdrop-blur-xl border-t border-ll-border"
      >
        {[
          { to: '/dashboard', label: 'Home', icon: LayoutDashboard },
          { to: '/tasks', label: 'Tasks', icon: CheckSquare },
          { to: '/shopping', label: 'Shop', icon: ShoppingBag },
          { to: '/bills', label: 'Bills', icon: Receipt },
          { to: '/assistant', label: 'AI', icon: Sparkles },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[11px] font-semibold transition-colors',
                  isActive ? 'text-ll-primary-accessible' : 'text-ll-muted',
                )
              }
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Mobile Slide-Over Drawer */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileDrawerOpen(false)}
              className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm"
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 320, damping: 32 }}
              className="relative z-10 w-72 max-w-[85vw] bg-ll-surface-elevated border-r border-ll-border p-5 flex flex-col justify-between min-h-screen"
            >
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <Link to="/dashboard" className="flex items-center gap-2.5">
                    <LogoMark className="w-9 h-9" />
                    <span className="font-display font-bold text-lg text-ll-navy">LifeLoop AI</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setMobileDrawerOpen(false)}
                    aria-label="Close navigation menu"
                    className="p-1.5 rounded-lg text-ll-muted hover:text-ll-navy"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {mode === 'demo' && (
                  <div className="px-3 py-2 rounded-xl bg-ll-bg-2 border border-ll-electric/30 text-xs font-semibold text-ll-primary-accessible">
                    Demo Mode · Local Persistence
                  </div>
                )}

                <nav className="flex flex-col gap-1.5">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        className={({ isActive }) =>
                          cn(
                            'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold',
                            isActive ? 'll-btn-primary text-white' : 'text-ll-muted hover:bg-ll-bg-2 hover:text-ll-navy',
                          )
                        }
                      >
                        <Icon className="w-5 h-5" />
                        <span>{item.label}</span>
                      </NavLink>
                    );
                  })}
                </nav>
              </div>

              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-ll-navy hover:bg-ll-bg-2"
                >
                  {theme === 'light' ? <Moon className="w-4 h-4 text-ll-muted" /> : <Sun className="w-4 h-4 text-ll-muted" />}
                  <span>{theme === 'light' ? 'Dark Mode' : 'Light Mode'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-ll-danger hover:bg-[var(--ll-danger-bg)]"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        tasks={workspace?.tasks ?? []}
        shoppingItems={workspace?.shopping_items ?? []}
        bills={workspace?.bills ?? []}
      />
    </div>
  );
}
