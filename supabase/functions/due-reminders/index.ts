// Supabase Edge Function: due-reminders (Deno)
// Protected by MAKE_SHARED_SECRET header (`x-lifeloop-secret`).
// Fetches due reminders where remind_at <= now() and sent_at IS NULL,
// enriched with user_email, user_name, and user_timezone for Make.com emails.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i += 1) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'GET' && req.method !== 'POST') {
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

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceKey) {
    return new Response(JSON.stringify({ error: 'Server credentials missing' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const nowIso = new Date().toISOString();
  const { data, error } = await admin
    .from('reminders')
    .select('id, user_id, title, description, remind_at, recurrence, status')
    .is('sent_at', null)
    .lte('remind_at', nowIso)
    .order('remind_at', { ascending: true })
    .limit(50);

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const reminders = data ?? [];
  const uniqueUserIds = Array.from(new Set(reminders.map((r) => r.user_id)));

  const profileMap = new Map<
    string,
    { display_name?: string; timezone?: string; notification_prefs?: { emailMake?: boolean } }
  >();
  if (uniqueUserIds.length > 0) {
    const { data: profiles } = await admin
      .from('profiles')
      .select('id, display_name, timezone, notification_prefs')
      .in('id', uniqueUserIds);
    for (const p of profiles ?? []) {
      profileMap.set(p.id, p);
    }
  }

  const emailMap = new Map<string, string>();
  await Promise.all(
    uniqueUserIds.map(async (uid) => {
      const { data: userRes } = await admin.auth.admin.getUserById(uid);
      if (userRes?.user?.email) {
        emailMap.set(uid, userRes.user.email);
      }
    }),
  );

  const includeAll = new URL(req.url).searchParams.get('include_all') === 'true';

  const enriched = reminders
    .filter((rem) => {
      if (includeAll) return true;
      const prefs = profileMap.get(rem.user_id)?.notification_prefs;
      return prefs?.emailMake !== false;
    })
    .map((rem) => {
      const profile = profileMap.get(rem.user_id);
      return {
        ...rem,
        user_email: emailMap.get(rem.user_id) ?? null,
        user_name: profile?.display_name ?? 'LifeLoop Member',
        user_timezone: profile?.timezone ?? 'UTC',
      };
    });

  return new Response(JSON.stringify({ due_reminders: enriched, checked_at: nowIso }), {
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
});
