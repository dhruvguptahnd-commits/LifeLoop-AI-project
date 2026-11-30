import crypto from 'node:crypto';
import { z } from 'zod';
import {
  dispatchMakeReminderWebhook,
  fetchUserAutomationProfile,
  resolveSupabaseUser,
} from './_shared.js';

const requestSchema = z.object({
  test: z.boolean().optional(),
  event: z.enum(['reminder.created', 'reminder.due']).optional(),
  user_email: z.string().trim().email().optional().or(z.literal('')),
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

export async function POST(request: Request): Promise<Response> {
  try {
    const raw = await request.json();
    const parsed = requestSchema.safeParse(raw);
    if (!parsed.success) {
      return Response.json({ error: 'Invalid reminder payload' }, { status: 400 });
    }

    const {
      test = false,
      event = 'reminder.created',
      user_email,
      user_name,
      timezone,
      make_webhook_url,
      reminder,
    } = parsed.data;
    if (!test && !reminder) {
      return Response.json({ error: 'Reminder payload required unless test=true' }, { status: 400 });
    }

    const sbCtx = await resolveSupabaseUser(request, user_email ?? '', user_name ?? '');
    const profile = await fetchUserAutomationProfile(sbCtx, user_name, timezone);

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

    const result = await dispatchMakeReminderWebhook({
      sbCtx,
      reminder: targetReminder,
      resolvedUserId,
      resolvedEmail,
      profile,
      eventKind: event,
      isTest: test,
      requestWebhookUrl: make_webhook_url,
    });

    return Response.json(result);
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Webhook dispatch failed';
    return Response.json({ error: detail }, { status: 500 });
  }
}
