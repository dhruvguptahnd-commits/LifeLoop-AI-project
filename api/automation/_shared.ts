import crypto from 'node:crypto';

export const MAKE_WEBHOOK_REGEX =
  /^https:\/\/hook(?:\.[a-z0-9-]+)?\.(?:make|integromat)\.com\/[A-Za-z0-9_-]{8,}$/i;

export interface SupabaseAuthCtx {
  url: string;
  apiKey: string;
  authHeader: string;
  userId: string;
  userEmail: string;
  userName: string;
}

export interface AutomationProfile {
  displayName: string;
  timezone: string;
  emailMakeEnabled: boolean;
  inAppEnabled: boolean;
  profileWebhookUrl: string;
}

export interface NotificationLogPayload {
  id: string;
  user_id: string;
  reminder_id: string | null;
  channel: 'in_app' | 'make_webhook' | 'email';
  status: 'sent' | 'failed' | 'skipped' | 'not_configured';
  message: string;
  error: string | null;
  sent_at: string;
}

export interface ReminderDispatchTarget {
  id: string;
  user_id: string;
  title: string;
  description?: string | null;
  remind_at: string;
  recurrence: string;
}

export async function resolveSupabaseUser(
  request: Request,
  fallbackEmail = '',
  fallbackName = '',
): Promise<SupabaseAuthCtx | null> {
  const url = process.env.VITE_SUPABASE_URL?.trim() || process.env.SUPABASE_URL?.trim();
  const apiKey =
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || process.env.VITE_SUPABASE_ANON_KEY?.trim();
  const authHeader = request.headers.get('Authorization')?.trim();

  if (!url || !apiKey || !authHeader?.startsWith('Bearer ')) {
    return null;
  }

  const userRes = await fetch(`${url}/auth/v1/user`, {
    headers: { apikey: apiKey, Authorization: authHeader },
  });
  if (!userRes.ok) return null;

  const userJson = (await userRes.json()) as {
    id?: string;
    email?: string;
    user_metadata?: { display_name?: string; full_name?: string; name?: string };
  };
  if (!userJson.id) return null;

  const metaName =
    userJson.user_metadata?.display_name ||
    userJson.user_metadata?.full_name ||
    userJson.user_metadata?.name ||
    fallbackName ||
    '';

  return {
    url,
    apiKey,
    authHeader,
    userId: userJson.id,
    userEmail: userJson.email || fallbackEmail || '',
    userName: metaName,
  };
}

export async function fetchUserAutomationProfile(
  sbCtx: SupabaseAuthCtx | null,
  fallbackName?: string,
  fallbackTz?: string,
): Promise<AutomationProfile> {
  let displayName = fallbackName || sbCtx?.userName || 'LifeLoop Member';
  let timezone = fallbackTz || 'UTC';
  let emailMakeEnabled = true;
  let inAppEnabled = true;
  let profileWebhookUrl = '';

  if (!sbCtx) {
    return { displayName, timezone, emailMakeEnabled, inAppEnabled, profileWebhookUrl };
  }

  try {
    const profRes = await fetch(
      `${sbCtx.url}/rest/v1/profiles?id=eq.${encodeURIComponent(sbCtx.userId)}&select=display_name,timezone,notification_prefs`,
      {
        headers: {
          apikey: sbCtx.apiKey,
          Authorization: sbCtx.authHeader,
        },
      },
    );
    if (profRes.ok) {
      const profiles = (await profRes.json()) as Array<{
        display_name?: string;
        timezone?: string;
        notification_prefs?: {
          emailMake?: boolean;
          inApp?: boolean;
          makeWebhookUrl?: string;
        };
      }>;
      if (profiles[0]?.display_name) displayName = profiles[0].display_name;
      if (profiles[0]?.timezone) timezone = profiles[0].timezone;
      if (profiles[0]?.notification_prefs?.emailMake === false) {
        emailMakeEnabled = false;
      }
      if (profiles[0]?.notification_prefs?.inApp === false) {
        inAppEnabled = false;
      }
      if (profiles[0]?.notification_prefs?.makeWebhookUrl) {
        profileWebhookUrl = profiles[0].notification_prefs.makeWebhookUrl;
      }
    }
  } catch {
    // Use caller-supplied fallbacks
  }

  return { displayName, timezone, emailMakeEnabled, inAppEnabled, profileWebhookUrl };
}

export async function persistLogIfSupabase(
  ctx: SupabaseAuthCtx | null,
  entry: Omit<NotificationLogPayload, 'id' | 'user_id' | 'sent_at'>,
): Promise<void> {
  if (!ctx) return;
  await fetch(`${ctx.url}/rest/v1/notification_log`, {
    method: 'POST',
    headers: {
      apikey: ctx.apiKey,
      Authorization: ctx.authHeader,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({
      user_id: ctx.userId,
      reminder_id: entry.reminder_id,
      channel: entry.channel,
      status: entry.status,
      message: entry.message,
      error: entry.error,
    }),
  }).catch(() => {
    // Never break automation response if log write fails
  });
}

export function formatReminderLocalTime(iso: string, timeZone: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: timeZone || 'UTC',
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

export function computeNextRecurrenceIsoServer(currentIso: string, recurrence: string): string | null {
  if (!recurrence || recurrence === 'none') return null;
  const base = new Date(currentIso);
  if (Number.isNaN(base.getTime())) return null;

  const next = new Date(base.getTime());
  if (recurrence === 'daily') {
    next.setUTCDate(next.getUTCDate() + 1);
    return next.toISOString();
  }
  if (recurrence === 'weekly') {
    next.setUTCDate(next.getUTCDate() + 7);
    return next.toISOString();
  }
  if (recurrence === 'monthly') {
    next.setUTCMonth(next.getUTCMonth() + 1);
    return next.toISOString();
  }
  return null;
}

export async function dispatchMakeReminderWebhook(params: {
  sbCtx: SupabaseAuthCtx | null;
  reminder: ReminderDispatchTarget;
  resolvedUserId: string;
  resolvedEmail: string;
  profile: AutomationProfile;
  eventKind: 'reminder.created' | 'reminder.due';
  isTest?: boolean;
  requestWebhookUrl?: string;
}): Promise<{ dispatched: boolean; log: NotificationLogPayload }> {
  const {
    sbCtx,
    reminder,
    resolvedUserId,
    resolvedEmail,
    profile,
    eventKind,
    isTest = false,
    requestWebhookUrl,
  } = params;
  const nowIso = new Date().toISOString();
  const logReminderId = isTest ? null : reminder.id;

  const candidateUserWebhook =
    (requestWebhookUrl && MAKE_WEBHOOK_REGEX.test(requestWebhookUrl) ? requestWebhookUrl : '') ||
    (profile.profileWebhookUrl && MAKE_WEBHOOK_REGEX.test(profile.profileWebhookUrl)
      ? profile.profileWebhookUrl
      : '');
  const primaryWebhook = process.env.MAKE_WEBHOOK_URL?.trim() || candidateUserWebhook;
  const dedicatedDueWebhook =
    eventKind === 'reminder.due' && process.env.MAKE_DUE_WEBHOOK_URL?.trim()
      ? process.env.MAKE_DUE_WEBHOOK_URL.trim()
      : '';
  const webhookUrl = dedicatedDueWebhook || primaryWebhook;
  const sharedSecret = process.env.MAKE_SHARED_SECRET?.trim() ?? '';

  if (!webhookUrl) {
    const log: NotificationLogPayload = {
      id: `log_${crypto.randomUUID()}`,
      user_id: resolvedUserId,
      reminder_id: logReminderId,
      channel: 'make_webhook',
      status: 'not_configured',
      message: `Make.com webhook not configured for "${reminder.title}". Set MAKE_WEBHOOK_URL in Vercel or Settings.`,
      error: null,
      sent_at: nowIso,
    };
    await persistLogIfSupabase(sbCtx, log);
    return { dispatched: false, log };
  }

  if (!isTest && !profile.emailMakeEnabled) {
    const log: NotificationLogPayload = {
      id: `log_${crypto.randomUUID()}`,
      user_id: resolvedUserId,
      reminder_id: logReminderId,
      channel: 'make_webhook',
      status: 'skipped',
      message: `Make.com email disabled in profile preferences for "${reminder.title}".`,
      error: null,
      sent_at: nowIso,
    };
    await persistLogIfSupabase(sbCtx, log);
    return { dispatched: false, log };
  }

  if (!resolvedEmail) {
    const log: NotificationLogPayload = {
      id: `log_${crypto.randomUUID()}`,
      user_id: resolvedUserId,
      reminder_id: logReminderId,
      channel: 'make_webhook',
      status: 'failed',
      message: `Cannot send Make.com email for "${reminder.title}": recipient email address is missing.`,
      error: 'Missing recipient email address',
      sent_at: nowIso,
    };
    await persistLogIfSupabase(sbCtx, log);
    return { dispatched: false, log };
  }

  const remindAtLocal = formatReminderLocalTime(reminder.remind_at, profile.timezone);
  // Workflow 1 blueprint filters {{1.event}} == "reminder.created", so keep that value when reusing MAKE_WEBHOOK_URL.
  const wireEvent =
    eventKind === 'reminder.due' && !dedicatedDueWebhook ? 'reminder.created' : eventKind;
  const wireTitle =
    eventKind === 'reminder.due' ? `Reminder Due Now: ${reminder.title}` : reminder.title;
  const wireRemindAt = `${remindAtLocal} (${profile.timezone || 'UTC'})`;

  const eventBody = JSON.stringify({
    event: wireEvent,
    trigger_type: eventKind,
    reminder_id: reminder.id,
    user_id: resolvedUserId,
    user_email: resolvedEmail,
    user_name: profile.displayName,
    timezone: profile.timezone,
    title: wireTitle,
    raw_title: reminder.title,
    description: reminder.description ?? '',
    remind_at: wireRemindAt,
    remind_at_iso: reminder.remind_at,
    remind_at_local: remindAtLocal,
    recurrence: reminder.recurrence,
    is_test: isTest,
    sent_at: nowIso,
  });

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (sharedSecret) {
    headers['X-LifeLoop-Signature'] = crypto
      .createHmac('sha256', sharedSecret)
      .update(eventBody)
      .digest('hex');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers,
      body: eventBody,
      signal: controller.signal,
    });

    const actionLabel = eventKind === 'reminder.due' ? 'Due reminder email' : 'Email automation';
    const log: NotificationLogPayload = {
      id: `log_${crypto.randomUUID()}`,
      user_id: resolvedUserId,
      reminder_id: logReminderId,
      channel: 'make_webhook',
      status: res.ok ? 'sent' : 'failed',
      message: res.ok
        ? `${actionLabel} triggered via Make.com for "${reminder.title}" (${resolvedEmail})`
        : `Make.com returned HTTP ${res.status} for "${reminder.title}"`,
      error: res.ok ? null : `HTTP ${res.status}`,
      sent_at: nowIso,
    };
    await persistLogIfSupabase(sbCtx, log);
    return { dispatched: res.ok, log };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Network error calling Make.com webhook';
    const log: NotificationLogPayload = {
      id: `log_${crypto.randomUUID()}`,
      user_id: resolvedUserId,
      reminder_id: logReminderId,
      channel: 'make_webhook',
      status: 'failed',
      message: `Make.com webhook delivery failed for "${reminder.title}"`,
      error: reason,
      sent_at: nowIso,
    };
    await persistLogIfSupabase(sbCtx, log);
    return { dispatched: false, log };
  } finally {
    clearTimeout(timer);
  }
}
