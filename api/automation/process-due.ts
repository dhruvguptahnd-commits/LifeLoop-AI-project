import crypto from 'node:crypto';
import { z } from 'zod';
import {
  computeNextRecurrenceIsoServer,
  dispatchMakeReminderWebhook,
  fetchUserAutomationProfile,
  persistLogIfSupabase,
  resolveSupabaseUser,
  type NotificationLogPayload,
} from './_shared.js';

const processDueSchema = z
  .object({
    user_email: z.string().trim().email().optional().or(z.literal('')),
    user_name: z.string().max(120).optional(),
    timezone: z.string().max(100).optional(),
    make_webhook_url: z.string().trim().optional(),
  })
  .optional();

interface DbReminderRow {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  remind_at: string;
  recurrence: string;
  related_task_id: string | null;
  related_bill_id: string | null;
  status: string;
  sent_at: string | null;
}

export async function POST(request: Request): Promise<Response> {
  try {
    const raw = await request.json().catch(() => ({}));
    const parsed = processDueSchema.safeParse(raw);
    const body = parsed.success ? parsed.data : undefined;

    const sbCtx = await resolveSupabaseUser(
      request,
      body?.user_email ?? '',
      body?.user_name ?? '',
    );
    if (!sbCtx) {
      return Response.json({ error: 'Authentication required' }, { status: 401 });
    }

    const profile = await fetchUserAutomationProfile(sbCtx, body?.user_name, body?.timezone);
    const nowIso = new Date().toISOString();

    const queryUrl =
      `${sbCtx.url}/rest/v1/reminders` +
      `?user_id=eq.${encodeURIComponent(sbCtx.userId)}` +
      `&status=in.(upcoming,due)` +
      `&sent_at=is.null` +
      `&remind_at=lte.${encodeURIComponent(nowIso)}` +
      `&order=remind_at.asc&select=*`;

    const dueRes = await fetch(queryUrl, {
      headers: {
        apikey: sbCtx.apiKey,
        Authorization: sbCtx.authHeader,
      },
    });
    if (!dueRes.ok) {
      const detail = await dueRes.text().catch(() => '');
      return Response.json(
        { error: detail || `Failed to query due reminders (${dueRes.status})` },
        { status: 502 },
      );
    }

    const candidates = (await dueRes.json()) as DbReminderRow[];
    const notifications: NotificationLogPayload[] = [];
    const emailLogs: NotificationLogPayload[] = [];
    let processed = 0;

    for (const rem of candidates) {
      const claimIso = new Date().toISOString();
      // Atomic claim: only one poller/tab may claim a reminder where sent_at IS NULL.
      const claimRes = await fetch(
        `${sbCtx.url}/rest/v1/reminders?id=eq.${encodeURIComponent(rem.id)}&user_id=eq.${encodeURIComponent(sbCtx.userId)}&sent_at=is.null`,
        {
          method: 'PATCH',
          headers: {
            apikey: sbCtx.apiKey,
            Authorization: sbCtx.authHeader,
            'Content-Type': 'application/json',
            Prefer: 'return=representation',
          },
          body: JSON.stringify({
            status: 'sent',
            sent_at: claimIso,
            updated_at: claimIso,
          }),
        },
      );

      if (!claimRes.ok) continue;
      const claimed = (await claimRes.json().catch(() => [])) as DbReminderRow[];
      if (claimed.length === 0) continue;

      processed += 1;

      if (profile.inAppEnabled) {
        const inAppLog: NotificationLogPayload = {
          id: `log_${crypto.randomUUID()}`,
          user_id: sbCtx.userId,
          reminder_id: rem.id,
          channel: 'in_app',
          status: 'sent',
          message: `Reminder due: ${rem.title}`,
          error: null,
          sent_at: claimIso,
        };
        await persistLogIfSupabase(sbCtx, inAppLog);
        notifications.push(inAppLog);
      }

      const nextRemindIso = computeNextRecurrenceIsoServer(rem.remind_at, rem.recurrence);
      if (nextRemindIso) {
        await fetch(`${sbCtx.url}/rest/v1/reminders`, {
          method: 'POST',
          headers: {
            apikey: sbCtx.apiKey,
            Authorization: sbCtx.authHeader,
            'Content-Type': 'application/json',
            Prefer: 'return=minimal',
          },
          body: JSON.stringify({
            user_id: sbCtx.userId,
            title: rem.title,
            description: rem.description,
            remind_at: nextRemindIso,
            recurrence: rem.recurrence,
            related_task_id: rem.related_task_id,
            related_bill_id: rem.related_bill_id,
            status: 'upcoming',
          }),
        }).catch(() => {
          // Do not abort email dispatch if recurrence creation fails
        });
      }

      const emailResult = await dispatchMakeReminderWebhook({
        sbCtx,
        reminder: rem,
        resolvedUserId: sbCtx.userId,
        resolvedEmail: sbCtx.userEmail,
        profile,
        eventKind: 'reminder.due',
        requestWebhookUrl: body?.make_webhook_url,
      });
      emailLogs.push(emailResult.log);
      if (emailResult.log.status === 'failed') {
        notifications.push(emailResult.log);
      }
    }

    return Response.json({
      processed,
      notifications,
      email_logs: emailLogs,
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Due reminder processing failed';
    return Response.json({ error: detail }, { status: 500 });
  }
}
