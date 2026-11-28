import crypto from 'node:crypto';
import { z } from 'zod';

const MAKE_WEBHOOK_REGEX =
  /^https:\/\/hook(?:\.[a-z0-9-]+)?\.(?:make|integromat)\.com\/[A-Za-z0-9_-]{8,}$/i;

const requestSchema = z.object({
  test: z.boolean().optional(),
  user_email: z.string().email().optional(),
  user_name: z.string().max(120).optional(),
  timezone: z.string().max(100).optional(),
  make_webhook_url: z.string().trim().optional(),
  reminder: z
    .object({
      id: z.string().min(1),
      user_id: z.string().min(1),
      title: z.string().min(1),
      description: z.string().nullable().optional(),
      remind_at: z.string().min(1),
      recurrence: z.string().default('none'),
    })
    .optional(),
});

interface SupabaseAuthCtx {
  url: string;
  apiKey: string;
  authHeader: string;
  userId: string;
  userEmail: string;
}

async function resolveSupabaseUser(request: Request): Promise<SupabaseAuthCtx | null> {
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

  const userJson = (await userRes.json()) as { id?: string; email?: string };
  if (!userJson.id) return null;

  return {
    url,
    apiKey,
    authHeader,
    userId: userJson.id,
    userEmail: userJson.email ?? '',
  };
}

async function persistLogIfSupabase(
  ctx: SupabaseAuthCtx | null,
  entry: {
    reminder_id: string | null;
    channel: 'in_app' | 'make_webhook' | 'email';
    status: 'sent' | 'failed' | 'skipped' | 'not_configured';
    message: string;
    error: string | null;
  },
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
    // Do not block webhook response if notification_log write fails
  });
}

export async function POST(request: Request): Promise<Response> {
  try {
    const raw = await request.json();
    const parsed = requestSchema.safeParse(raw);
    if (!parsed.success) {
      return Response.json({ error: 'Invalid reminder payload' }, { status: 400 });
    }

    const { test = false, user_email, user_name, timezone, make_webhook_url, reminder } = parsed.data;
    if (!test && !reminder) {
      return Response.json({ error: 'Reminder payload required unless test=true' }, { status: 400 });
    }

    const sbCtx = await resolveSupabaseUser(request);
    let profileName = user_name || 'LifeLoop Member';
    let profileTz = timezone || 'UTC';
    let emailMakeEnabled = true;
    let profileWebhookUrl = '';

    if (sbCtx) {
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
            notification_prefs?: { emailMake?: boolean; makeWebhookUrl?: string };
          }>;
          if (profiles[0]?.display_name) profileName = profiles[0].display_name;
          if (profiles[0]?.timezone) profileTz = profiles[0].timezone;
          if (profiles[0]?.notification_prefs?.emailMake === false) {
            emailMakeEnabled = false;
          }
          if (profiles[0]?.notification_prefs?.makeWebhookUrl) {
            profileWebhookUrl = profiles[0].notification_prefs.makeWebhookUrl;
          }
        }
      } catch {
        // Use defaults
      }
    }

    const nowIso = new Date().toISOString();
    const resolvedUserId = sbCtx?.userId || reminder?.user_id || 'demo_user';
    const resolvedEmail = sbCtx?.userEmail || user_email || '';
    const targetReminder = reminder ?? {
      id: `test_${crypto.randomUUID()}`,
      user_id: resolvedUserId,
      title: 'LifeLoop AI Test Email Reminder',
      description: 'Verification test triggered from Settings → Integrations.',
      remind_at: new Date(Date.now() + 5 * 60_000).toISOString(),
      recurrence: 'none',
    };

    const candidateUserWebhook =
      (make_webhook_url && MAKE_WEBHOOK_REGEX.test(make_webhook_url) ? make_webhook_url : '') ||
      (profileWebhookUrl && MAKE_WEBHOOK_REGEX.test(profileWebhookUrl) ? profileWebhookUrl : '');
    const webhookUrl = process.env.MAKE_WEBHOOK_URL?.trim() || candidateUserWebhook;
    const sharedSecret = process.env.MAKE_SHARED_SECRET?.trim() ?? '';

    if (!webhookUrl) {
      const log = {
        id: `log_${crypto.randomUUID()}`,
        user_id: resolvedUserId,
        reminder_id: test ? null : targetReminder.id,
        channel: 'make_webhook' as const,
        status: 'not_configured' as const,
        message: `Make.com webhook not configured for "${targetReminder.title}". Set MAKE_WEBHOOK_URL in Vercel.`,
        error: null,
        sent_at: nowIso,
      };
      await persistLogIfSupabase(sbCtx, log);
      return Response.json({ dispatched: false, log });
    }

    if (!test && !emailMakeEnabled) {
      const log = {
        id: `log_${crypto.randomUUID()}`,
        user_id: resolvedUserId,
        reminder_id: targetReminder.id,
        channel: 'make_webhook' as const,
        status: 'skipped' as const,
        message: `Make.com email disabled in profile preferences for "${targetReminder.title}".`,
        error: null,
        sent_at: nowIso,
      };
      await persistLogIfSupabase(sbCtx, log);
      return Response.json({ dispatched: false, log });
    }

    // Flat payload matching docs/make/instant-reminder-webhook.json ({{1.event}}, {{1.user_email}}, {{1.title}}, {{1.remind_at}})
    const eventBody = JSON.stringify({
      event: 'reminder.created',
      reminder_id: targetReminder.id,
      user_id: resolvedUserId,
      user_email: resolvedEmail,
      user_name: profileName,
      timezone: profileTz,
      title: targetReminder.title,
      description: targetReminder.description ?? '',
      remind_at: targetReminder.remind_at,
      recurrence: targetReminder.recurrence,
      is_test: test,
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

      const log = {
        id: `log_${crypto.randomUUID()}`,
        user_id: resolvedUserId,
        reminder_id: test ? null : targetReminder.id,
        channel: 'make_webhook' as const,
        status: res.ok ? ('sent' as const) : ('failed' as const),
        message: res.ok
          ? `Email automation triggered via Make.com for "${targetReminder.title}"`
          : `Make.com returned HTTP ${res.status} for "${targetReminder.title}"`,
        error: res.ok ? null : `HTTP ${res.status}`,
        sent_at: nowIso,
      };
      await persistLogIfSupabase(sbCtx, log);
      return Response.json({ dispatched: res.ok, log });
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Webhook dispatch failed';
    return Response.json({ error: detail }, { status: 500 });
  }
}
