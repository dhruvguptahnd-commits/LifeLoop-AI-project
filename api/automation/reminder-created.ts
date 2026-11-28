import crypto from 'node:crypto';
import { z } from 'zod';

const reminderSchema = z.object({
  reminder: z.object({
    id: z.string().min(1),
    user_id: z.string().min(1),
    title: z.string().min(1),
    description: z.string().nullable().optional(),
    remind_at: z.string().min(1),
    recurrence: z.string().default('none'),
  }),
});

export async function POST(request: Request): Promise<Response> {
  try {
    const raw = await request.json();
    const parsed = reminderSchema.safeParse(raw);
    if (!parsed.success) {
      return Response.json({ error: 'Invalid reminder payload' }, { status: 400 });
    }

    const { reminder } = parsed.data;
    const webhookUrl = process.env.MAKE_WEBHOOK_URL?.trim();
    const sharedSecret = process.env.MAKE_SHARED_SECRET?.trim() ?? '';
    const nowIso = new Date().toISOString();

    if (!webhookUrl) {
      return Response.json({
        dispatched: false,
        log: {
          id: crypto.randomUUID(),
          user_id: reminder.user_id,
          reminder_id: reminder.id,
          channel: 'webhook',
          status: 'skipped',
          detail: 'MAKE_WEBHOOK_URL is not configured on Vercel; reminder saved in database.',
          sent_at: nowIso,
        },
      });
    }

    const eventBody = JSON.stringify({
      event: 'reminder.created',
      timestamp: nowIso,
      reminder,
    });

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (sharedSecret) {
      const signature = crypto
        .createHmac('sha256', sharedSecret)
        .update(eventBody)
        .digest('hex');
      headers['X-LifeLoop-Signature'] = signature;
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

      return Response.json({
        dispatched: res.ok,
        log: {
          id: crypto.randomUUID(),
          user_id: reminder.user_id,
          reminder_id: reminder.id,
          channel: 'webhook',
          status: res.ok ? 'sent' : 'failed',
          detail: res.ok
            ? `Webhook dispatched to Make.com (${res.status})`
            : `Make.com returned HTTP ${res.status}`,
          sent_at: nowIso,
        },
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Webhook dispatch failed';
    return Response.json({ error: detail }, { status: 500 });
  }
}
