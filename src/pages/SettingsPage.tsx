import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Moon,
  RefreshCw,
  ShieldAlert,
  Sun,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme, BACKDROP_THEMES } from '@/contexts/ThemeContext';
import { cn } from '@/lib/utils';
import { useToast } from '@/contexts/ToastContext';
import { useWorkspace } from '@/hooks/useWorkspace';
import {
  clearUserAccountData,
  exportWorkspaceJson,
  sendTestMakeEmail,
  updateUserProfile,
} from '@/services/dataService';
import { settingsSchema } from '@/lib/validation';
import { formatDateTimeInTz } from '@/utils/dateUtils';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Tilt3DCard } from '@/components/ui/Tilt3DCard';

const CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD', 'JPY'] as const;
const TIMEZONES = [
  'UTC',
  'Asia/Kolkata',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Tokyo',
  'Australia/Sydney',
];

function StatusPill({ status }: { status: 'connected' | 'not_configured' | 'error' }) {
  if (status === 'connected') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--ll-success-bg)] text-ll-success text-xs font-semibold">
        <CheckCircle2 className="w-3.5 h-3.5" />
        Connected
      </span>
    );
  }
  if (status === 'error') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--ll-danger-bg)] text-ll-danger text-xs font-semibold">
        <XCircle className="w-3.5 h-3.5" />
        Error
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--ll-warning-bg)] text-ll-warning text-xs font-semibold">
      Not configured
    </span>
  );
}

export function SettingsPage() {
  const { user, mode } = useAuth();
  const { theme, setTheme, backdropTheme, setBackdropTheme } = useTheme();
  const { data: workspace, health, healthLoading, refetchHealth, invalidateWorkspace } = useWorkspace();
  const { pushToast } = useToast();

  const [displayName, setDisplayName] = useState('');
  const [timezone, setTimezone] = useState('UTC');
  const [currency, setCurrency] = useState<(typeof CURRENCIES)[number]>('USD');
  const [inApp, setInApp] = useState(true);
  const [emailMake, setEmailMake] = useState(true);
  const [dailyDigest, setDailyDigest] = useState(true);
  const [makeWebhookUrl, setMakeWebhookUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [testingEmail, setTestingEmail] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    if (!workspace?.profile) return;
    setDisplayName(workspace.profile.display_name);
    setTimezone(workspace.profile.timezone || 'UTC');
    setCurrency((workspace.profile.currency as (typeof CURRENCIES)[number]) || 'USD');
    setInApp(workspace.profile.notification_prefs?.inApp ?? true);
    setEmailMake(workspace.profile.notification_prefs?.emailMake ?? true);
    setDailyDigest(workspace.profile.notification_prefs?.dailyDigest ?? false);
    setMakeWebhookUrl(workspace.profile.notification_prefs?.makeWebhookUrl ?? '');
  }, [workspace?.profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const parsed = settingsSchema.safeParse({
      display_name: displayName,
      timezone,
      currency,
      theme,
      notification_prefs: {
        inApp,
        emailMake,
        dailyDigest,
        makeWebhookUrl: makeWebhookUrl.trim() || undefined,
      },
    });

    if (!parsed.success) {
      pushToast({ kind: 'error', title: parsed.error.issues[0]?.message || 'Invalid settings' });
      return;
    }

    setSaving(true);
    try {
      await updateUserProfile(user.id, parsed.data);
      await invalidateWorkspace();
      pushToast({ kind: 'success', title: 'Settings saved' });
    } catch (err) {
      pushToast({ kind: 'error', title: 'Could not save settings', description: (err as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const handleExport = async () => {
    try {
      const payload = await exportWorkspaceJson(user?.id);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lifeloop-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      pushToast({ kind: 'success', title: 'Exported workspace JSON' });
    } catch (err) {
      pushToast({ kind: 'error', title: 'Export failed', description: (err as Error).message });
    }
  };

  const handleClearAccountData = async () => {
    if (!user) return;
    setClearing(true);
    try {
      await clearUserAccountData(user.id, false);
      await invalidateWorkspace();
      pushToast({ kind: 'info', title: 'All workspace records cleared' });
    } catch (err) {
      pushToast({ kind: 'error', title: 'Could not clear data', description: (err as Error).message });
    } finally {
      setClearing(false);
      setConfirmClearOpen(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="font-display font-bold text-2xl sm:text-3xl text-ll-navy">Settings &amp; Integrations</h1>
        <p className="text-sm text-ll-muted mt-1">
          Configure your profile, theme, notification channels, and inspect live backend health.
        </p>
      </div>

      {/* Profile & Preferences */}
      <form onSubmit={handleSave} className="ll-glass-card p-6 space-y-5">
        <h2 className="font-display font-bold text-lg text-ll-navy">Profile &amp; Workspace Preferences</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="set-name" className="block text-xs font-semibold text-ll-navy mb-1">
              Display name
            </label>
            <input
              id="set-name"
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="ll-input w-full px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="set-tz" className="block text-xs font-semibold text-ll-navy mb-1">
              Timezone
            </label>
            <select
              id="set-tz"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="ll-input w-full px-3 py-2 text-sm"
            >
              {!TIMEZONES.includes(timezone) && <option value={timezone}>{timezone}</option>}
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="set-currency" className="block text-xs font-semibold text-ll-navy mb-1">
              Currency
            </label>
            <select
              id="set-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as (typeof CURRENCIES)[number])}
              className="ll-input w-full px-3 py-2 text-sm"
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="block text-xs font-semibold text-ll-navy mb-1">Appearance</span>
            <div className="inline-grid grid-cols-2 p-1 rounded-xl bg-ll-bg-2 border border-ll-border w-full">
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                  theme === 'light' ? 'll-btn-primary text-white' : 'text-ll-muted'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                Electric Sky
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                  theme === 'dark' ? 'll-btn-primary text-white' : 'text-ll-muted'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                Deep Navy
              </button>
            </div>
          </div>
        </div>

        <div className="pt-2 space-y-2">
          <span className="block text-xs font-semibold text-ll-navy">Wallpaper &amp; Ambient Background Theme</span>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {BACKDROP_THEMES.map((t) => (
              <Tilt3DCard key={t.id} maxTilt={8} className="rounded-2xl">
                <button
                  type="button"
                  onClick={() => setBackdropTheme(t.id)}
                  className={cn(
                    'w-full p-2 rounded-2xl border text-left transition-all',
                    backdropTheme === t.id
                      ? 'border-ll-electric ring-2 ring-ll-electric/35 bg-ll-bg-2'
                      : 'border-ll-border bg-ll-surface-elevated hover:border-ll-electric/60',
                  )}
                >
                  <div className={cn('h-12 w-full rounded-xl overflow-hidden bg-gradient-to-br mb-1.5', t.previewClass)}>
                    {t.image && <img src={t.image} alt={t.label} className="w-full h-full object-cover" />}
                  </div>
                  <p className="text-[11px] font-semibold text-ll-navy truncate">{t.label}</p>
                </button>
              </Tilt3DCard>
            ))}
          </div>
        </div>

        <div className="pt-4 border-t border-ll-border space-y-2.5">
          <p className="text-xs font-semibold text-ll-navy">Notification Preferences</p>
          <label className="flex items-center gap-2.5 text-sm text-ll-navy cursor-pointer">
            <input type="checkbox" checked={inApp} onChange={(e) => setInApp(e.target.checked)} className="rounded" />
            <span>In-app due reminder alerts (local scheduler fallback)</span>
          </label>
          <label className="flex items-center gap-2.5 text-sm text-ll-navy cursor-pointer">
            <input
              type="checkbox"
              checked={emailMake}
              onChange={(e) => setEmailMake(e.target.checked)}
              className="rounded"
            />
            <span>Make.com email webhook delivery</span>
          </label>
          <div className="pl-6 space-y-1">
            <label htmlFor="set-make-hook" className="block text-xs font-semibold text-ll-navy">
              Make.com Custom Webhook URL (optional if set in Vercel)
            </label>
            <input
              id="set-make-hook"
              type="url"
              value={makeWebhookUrl}
              onChange={(e) => setMakeWebhookUrl(e.target.value)}
              placeholder="https://hook.us1.make.com/xxxxxxxxxxxxxxxxxxxx"
              className="ll-input w-full px-3 py-2 text-xs font-mono"
            />
            <p className="text-[11px] text-ll-muted">
              Paste the webhook URL from Make.com Scenario 1 (<code className="font-mono">docs/make/instant-reminder-webhook.json</code>) and click Save Preferences.
            </p>
          </div>
          <label className="flex items-center gap-2.5 text-sm text-ll-navy cursor-pointer">
            <input
              type="checkbox"
              checked={dailyDigest}
              onChange={(e) => setDailyDigest(e.target.checked)}
              className="rounded"
            />
            <span>Daily schedule digest summary</span>
          </label>
        </div>

        <div className="flex justify-end pt-2">
          <button type="submit" disabled={saving} className="ll-btn-primary px-5 py-2.5 rounded-xl text-sm font-semibold">
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </form>

      {/* Integrations Health Panel */}
      <section className="ll-glass-card p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-lg text-ll-navy">Integrations &amp; Runtime Mode</h2>
            <p className="text-xs text-ll-muted">
              Current runtime: <strong className="text-ll-navy uppercase">{mode}</strong> · Live backend checks
            </p>
          </div>
          <button
            type="button"
            onClick={() => refetchHealth()}
            disabled={healthLoading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-ll-border text-xs font-semibold text-ll-navy hover:border-ll-electric"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${healthLoading ? 'animate-spin' : ''}`} />
            Re-check
          </button>
        </div>

        <div className="space-y-3">
          <div className="p-4 rounded-2xl bg-ll-bg-2/70 border border-ll-border flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="font-semibold text-sm text-ll-navy">Supabase Database &amp; Auth</p>
              <p className="text-xs text-ll-muted">{health?.supabase.detail ?? 'Checking...'}</p>
            </div>
            <StatusPill status={health?.supabase.status ?? 'not_configured'} />
          </div>

          <div className="p-4 rounded-2xl bg-ll-bg-2/70 border border-ll-border flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="font-semibold text-sm text-ll-navy">
                Gemini AI Assistant ({health?.gemini.model ?? 'gemini-2.5-flash'})
              </p>
              <p className="text-xs text-ll-muted">{health?.gemini.detail ?? 'Checking...'}</p>
            </div>
            <StatusPill status={health?.gemini.status ?? 'not_configured'} />
          </div>

          <div className="p-4 rounded-2xl bg-ll-bg-2/70 border border-ll-border space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-sm text-ll-navy">Make.com Email Automation</p>
                <p className="text-xs text-ll-muted">
                  {health?.make.status === 'connected'
                    ? health.make.detail
                    : makeWebhookUrl.trim()
                      ? 'Personal Make.com webhook URL configured — click Send Test Email to verify.'
                      : (health?.make.detail ?? 'Checking...')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={testingEmail}
                  onClick={async () => {
                    setTestingEmail(true);
                    try {
                      const res = await sendTestMakeEmail({
                        userEmail: workspace?.profile?.email || user?.email,
                        userName: workspace?.profile?.display_name || user?.displayName,
                        timezone,
                        makeWebhookUrl: makeWebhookUrl.trim() || undefined,
                      });
                      await invalidateWorkspace();
                      pushToast({
                        kind:
                          res.log.status === 'sent'
                            ? 'success'
                            : res.log.status === 'failed'
                              ? 'error'
                              : 'info',
                        title:
                          res.log.status === 'sent'
                            ? 'Test email triggered via Make.com'
                            : res.log.status === 'failed'
                              ? 'Test email failed'
                              : res.log.status === 'skipped'
                                ? 'Email alerts paused'
                                : 'Make.com webhook not configured',
                        description: res.log.error ? `${res.log.message} (${res.log.error})` : res.log.message,
                      });
                    } catch (err) {
                      pushToast({
                        kind: 'error',
                        title: 'Test email failed',
                        description: (err as Error).message,
                      });
                    } finally {
                      setTestingEmail(false);
                    }
                  }}
                  className="px-3 py-1.5 rounded-xl border border-ll-border text-xs font-semibold text-ll-navy hover:border-ll-electric disabled:opacity-50"
                >
                  {testingEmail ? 'Sending...' : 'Send Test Email'}
                </button>
                <StatusPill
                  status={
                    health?.make.status === 'connected' || makeWebhookUrl.trim()
                      ? 'connected'
                      : (health?.make.status ?? 'not_configured')
                  }
                />
              </div>
            </div>
            {health?.make.status !== 'connected' && !makeWebhookUrl.trim() && (
              <p className="text-[11px] text-ll-muted leading-relaxed">
                Import <code className="font-mono">docs/make/instant-reminder-webhook.json</code> in Make.com, paste its{' '}
                <code className="font-mono">https://hook.*.make.com/...</code> URL above and save — or set{' '}
                <code className="font-mono">MAKE_WEBHOOK_URL</code> in Vercel.
              </p>
            )}
          </div>
        </div>

        {/* Notification Delivery Log */}
        <div className="pt-3 border-t border-ll-border">
          <h3 className="text-xs font-semibold text-ll-navy mb-2">Recent Automation &amp; Notification Log</h3>
          {(workspace?.notification_log?.length ?? 0) === 0 ? (
            <p className="text-xs text-ll-muted">No delivery attempts recorded yet.</p>
          ) : (
            <div className="space-y-2 max-h-44 overflow-y-auto">
              {workspace!.notification_log.slice(0, 8).map((log) => (
                <div
                  key={log.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 p-2.5 rounded-xl bg-ll-surface-elevated border border-ll-border text-xs"
                >
                  <span className="text-ll-navy font-medium">{log.message}</span>
                  <span className="font-mono text-[11px] text-ll-muted shrink-0">
                    {log.channel} · {log.status} · {formatDateTimeInTz(log.sent_at, timezone, 'MMM d, h:mm a')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Danger Zone */}
      <section className="ll-glass-card p-6 border border-ll-danger/35 space-y-4">
        <div className="flex items-center gap-2 text-ll-danger">
          <ShieldAlert className="w-5 h-5" />
          <h2 className="font-display font-bold text-lg">Data Management &amp; Danger Zone</h2>
        </div>
        <p className="text-xs text-ll-muted">
          Download a full JSON backup of your tasks, reminders, shopping items, bills, and notification logs, or wipe
          your workspace records.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-ll-surface-elevated border border-ll-border text-xs font-semibold text-ll-navy hover:border-ll-electric"
          >
            <Download className="w-4 h-4 text-ll-primary-accessible" />
            Export Data as JSON
          </button>

          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--ll-danger-bg)] border border-ll-danger/35 text-xs font-semibold text-ll-danger hover:brightness-95"
          >
            <Trash2 className="w-4 h-4" />
            Delete All Account Data
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={confirmClearOpen}
        title="Delete all workspace data?"
        description="This permanently deletes all tasks, reminders, shopping items, bills, and logs in your workspace."
        confirmLabel="Yes, Delete All Data"
        destructive
        loading={clearing}
        onConfirm={handleClearAccountData}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
}
