import crypto from 'node:crypto';
import type { NotificationLog, Reminder } from '../src/types/index.js';
import { computeNextRecurrenceIso } from '../src/utils/dateUtils.js';
import { readDemoStore, writeDemoStore } from './store.js';

export function signWebhookPayload(payload: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

const MAKE_WEBHOOK_REGEX =
  /^https:\/\/hook(?:\.[a-z0-9-]+)?\.(?:make|integromat)\.com\/[A-Za-z0-9_-]{8,}$/i;

export async function dispatchReminderWebhook(
  reminder: Reminder,
  options?: {
    userEmail?: string;
    userName?: string;
    timezone?: string;
    isTest?: boolean;
    makeWebhookUrl?: string;
    eventKind?: 'reminder.created' | 'reminder.due';
  },
): Promise<NotificationLog> {
  const store = await readDemoStore();
  const eventKind = options?.eventKind ?? 'reminder.created';
  const candidateHook =
    (options?.makeWebhookUrl && MAKE_WEBHOOK_REGEX.test(options.makeWebhookUrl) ? options.makeWebhookUrl : '') ||
    (store.profile.notification_prefs?.makeWebhookUrl &&
    MAKE_WEBHOOK_REGEX.test(store.profile.notification_prefs.makeWebhookUrl)
      ? store.profile.notification_prefs.makeWebhookUrl
      : '');
  const primaryHook = process.env.MAKE_WEBHOOK_URL?.trim() || candidateHook;
  const dedicatedDueHook =
    eventKind === 'reminder.due' && process.env.MAKE_DUE_WEBHOOK_URL?.trim()
      ? process.env.MAKE_DUE_WEBHOOK_URL.trim()
      : '';
  const webhookUrl = dedicatedDueHook || primaryHook;
  const secret = process.env.MAKE_SHARED_SECRET?.trim() ?? '';
  const nowIso = new Date().toISOString();
  const resolvedEmail = options?.userEmail || store.profile.email || '';
  const resolvedName = options?.userName || store.profile.display_name || 'LifeLoop Member';
  const resolvedTz = options?.timezone || store.profile.timezone || 'UTC';
  const logReminderId = options?.isTest ? null : reminder.id;

  if (!webhookUrl) {
    const logEntry: NotificationLog = {
      id: `log_${crypto.randomUUID()}`,
      user_id: reminder.user_id,
      reminder_id: logReminderId,
      channel: 'email',
      status: 'not_configured',
      message: `Make.com email automation not configured for "${reminder.title}". In-app reminder active.`,
      error: null,
      sent_at: nowIso,
    };
    store.notification_log.unshift(logEntry);
    await writeDemoStore(store);
    return logEntry;
  }

  if (!resolvedEmail) {
    const logEntry: NotificationLog = {
      id: `log_${crypto.randomUUID()}`,
      user_id: reminder.user_id,
      reminder_id: logReminderId,
      channel: 'make_webhook',
      status: 'failed',
      message: `Cannot send Make.com email for "${reminder.title}": recipient email address is missing.`,
      error: 'Missing recipient email address',
      sent_at: nowIso,
    };
    store.notification_log.unshift(logEntry);
    await writeDemoStore(store);
    return logEntry;
  }

  let formattedLocal = reminder.remind_at;
  try {
    formattedLocal = new Intl.DateTimeFormat('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: resolvedTz || 'UTC',
    }).format(new Date(reminder.remind_at));
  } catch {
    // Keep ISO fallback
  }

  const wireEvent = eventKind === 'reminder.due' && !dedicatedDueHook ? 'reminder.created' : eventKind;
  const wireTitle = eventKind === 'reminder.due' ? `Reminder Due Now: ${reminder.title}` : reminder.title;

  const body = JSON.stringify({
    event: wireEvent,
    trigger_type: eventKind,
    reminder_id: reminder.id,
    user_id: reminder.user_id,
    user_email: resolvedEmail,
    user_name: resolvedName,
    timezone: resolvedTz,
    title: wireTitle,
    raw_title: reminder.title,
    description: reminder.description ?? '',
    remind_at: `${formattedLocal} (${resolvedTz || 'UTC'})`,
    remind_at_iso: reminder.remind_at,
    remind_at_local: formattedLocal,
    recurrence: reminder.recurrence,
    is_test: Boolean(options?.isTest),
    sent_at: nowIso,
  });

  const signature = secret ? signWebhookPayload(body, secret) : '';

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(signature ? { 'X-LifeLoop-Signature': signature } : {}),
      },
      body,
      signal: controller.signal,
    });
    clearTimeout(timer);

    const logEntry: NotificationLog = {
      id: `log_${crypto.randomUUID()}`,
      user_id: reminder.user_id,
      reminder_id: logReminderId,
      channel: 'make_webhook',
      status: res.ok ? 'sent' : 'failed',
      message: res.ok
        ? `Webhook delivered to Make.com for "${reminder.title}"`
        : `Make.com returned HTTP ${res.status} for "${reminder.title}"`,
      error: res.ok ? null : `HTTP ${res.status}`,
      sent_at: nowIso,
    };
    store.notification_log.unshift(logEntry);
    await writeDemoStore(store);
    return logEntry;
  } catch (err) {
    const logEntry: NotificationLog = {
      id: `log_${crypto.randomUUID()}`,
      user_id: reminder.user_id,
      reminder_id: logReminderId,
      channel: 'make_webhook',
      status: 'failed',
      message: `Make.com delivery failed for "${reminder.title}"`,
      error: err instanceof Error ? err.message : 'Network error',
      sent_at: nowIso,
    };
    store.notification_log.unshift(logEntry);
    await writeDemoStore(store);
    return logEntry;
  }
}

export async function processDueRemindersLocal(): Promise<{
  processed: number;
  notifications: NotificationLog[];
  reminders: Reminder[];
}> {
  const store = await readDemoStore();
  const now = Date.now();
  const notifications: NotificationLog[] = [];
  let processed = 0;

  const newRecurringReminders: Reminder[] = [];
  const dueRemindersForWebhook: Reminder[] = [];

  for (const rem of store.reminders) {
    if (rem.sent_at !== null) continue;
    const dueTime = new Date(rem.remind_at).getTime();
    if (Number.isNaN(dueTime) || dueTime > now) continue;

    // Atomic duplicate-send guard in local store
    const nowIso = new Date().toISOString();
    rem.sent_at = nowIso;
    rem.status = 'sent';
    rem.updated_at = nowIso;
    processed += 1;
    dueRemindersForWebhook.push({ ...rem });

    const logEntry: NotificationLog = {
      id: `log_${crypto.randomUUID()}`,
      user_id: rem.user_id,
      reminder_id: rem.id,
      channel: 'in_app',
      status: 'sent',
      message: `Reminder due: ${rem.title}`,
      error: null,
      sent_at: nowIso,
    };
    notifications.push(logEntry);
    store.notification_log.unshift(logEntry);

    if (rem.recurrence !== 'none') {
      const nextIso = computeNextRecurrenceIso(rem.remind_at, rem.recurrence);
      if (nextIso) {
        newRecurringReminders.push({
          ...rem,
          id: `rem_${crypto.randomUUID()}`,
          remind_at: nextIso,
          status: 'upcoming',
          sent_at: null,
          created_at: nowIso,
          updated_at: nowIso,
        });
      }
    }
  }

  if (newRecurringReminders.length > 0) {
    store.reminders.push(...newRecurringReminders);
  }

  if (processed > 0) {
    await writeDemoStore(store);
    if (store.profile.notification_prefs?.emailMake !== false) {
      for (const rem of dueRemindersForWebhook) {
        const emailLog = await dispatchReminderWebhook(rem, {
          eventKind: 'reminder.due',
        });
        if (emailLog.status === 'failed') {
          notifications.push(emailLog);
        }
      }
    }
  }

  return {
    processed,
    notifications,
    reminders: store.reminders,
  };
}
