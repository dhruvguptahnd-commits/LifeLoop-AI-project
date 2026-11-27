// Supabase Edge Function: due-reminders (Deno)
// Protected by MAKE_SHARED_SECRET header (`x-lifeloop-secret`).
// Fetches reminders where remind_at <= now() and sent_at IS NULL.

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

  const secret = Deno.env.get('MAKE_SHARED_SECRET');
  const provided = req.headers.get('x-lifeloop-secret') ?? '';
  if (!secret || !constantTimeEqual(provided, secret)) {
    return new Response(JSON.stringify({ error: 'Forbidden' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const admin = createClient(supabaseUrl, serviceKey);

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

  return new Response(JSON.stringify({ due_reminders: data ?? [], checked_at: nowIso }), {
    headers: { 'Content-Type': 'application/json' },
  });
});
