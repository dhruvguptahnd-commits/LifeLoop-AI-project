// Supabase Edge Function: mark-reminder-sent (Deno)
// Protected by MAKE_SHARED_SECRET (`x-lifeloop-secret`).
// Atomically claims a reminder (`sent_at IS NULL`), logs notification_log,
// and schedules the next occurrence if recurrence != 'none'.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { z } from 'https://esm.sh/zod@3.24.2';

const bodySchema = z.object({
  reminder_id: z.string().uuid(),
  channel: z.enum(['make_webhook', 'email', 'in_app']).default('email'),
  status: z.enum(['sent', 'failed']).default('sent'),
  error: z.string().max(500).optional().nullable(),
});

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i += 1) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

function addRecurrence(iso: string, recurrence: string): string | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  if (recurrence === 'daily') d.setUTCDate(d.getUTCDate() + 1);
  else if (recurrence === 'weekly') d.setUTCDate(d.getUTCDate() + 7);
  else if (recurrence === 'monthly') d.setUTCMonth(d.getUTCMonth() + 1);
  else return null;
  return d.toISOString();
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const secret = Deno.env.get('MAKE_SHARED_SECRET')?.trim();
  const provided = req.headers.get('x-lifeloop-secret')?.trim() ?? '';
  if (!secret || !constantTimeEqual(provided, secret)) {
    return new Response(JSON.stringify({ error: 'Forbidden' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON payload' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const parsed = bodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return new Response(JSON.stringify({ error: 'Invalid payload' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { reminder_id, channel, status, error: deliveryError } = parsed.data;

  // Atomic UPDATE ... WHERE sent_at IS NULL RETURNING * via RPC
  const { data: claimedRows, error: claimError } = await admin.rpc('claim_reminder_sent', {
    p_reminder_id: reminder_id,
  });

  if (claimError) {
    return new Response(JSON.stringify({ error: claimError.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const claimed = Array.isArray(claimedRows) ? claimedRows[0] : claimedRows;
  if (!claimed) {
    return new Response(JSON.stringify({ duplicate: true, message: 'Reminder already processed.' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  await admin.from('notification_log').insert({
    user_id: claimed.user_id,
    reminder_id: claimed.id,
    channel,
    status,
    message: status === 'sent' ? `Delivered email reminder: ${claimed.title}` : `Failed email reminder: ${claimed.title}`,
    error: deliveryError ?? null,
  });

  if (status === 'sent' && claimed.recurrence !== 'none') {
    const nextIso = addRecurrence(claimed.remind_at, claimed.recurrence);
    if (nextIso) {
      await admin.from('reminders').insert({
        user_id: claimed.user_id,
        title: claimed.title,
        description: claimed.description,
        remind_at: nextIso,
        recurrence: claimed.recurrence,
        related_task_id: claimed.related_task_id,
        related_bill_id: claimed.related_bill_id,
        status: 'upcoming',
      });
    }
  }

  return new Response(JSON.stringify({ claimed: true, reminder: claimed }), {
    headers: { 'Content-Type': 'application/json' },
  });
});
