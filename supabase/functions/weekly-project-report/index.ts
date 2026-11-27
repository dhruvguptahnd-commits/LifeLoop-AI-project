// Supabase Edge Function: weekly-project-report (Deno)
// Generates a factual 7-day Markdown weekly project report for Make.com -> Google Docs.
// Protected by REPORT_AUTOMATION_SECRET via `x-report-secret` header.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import {
  buildWeeklyReportPayload,
  computeTrailingSevenDayWindow,
  constantTimeEqual,
  type ProjectUpdateRow,
} from '../_shared/projectReport.ts';

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'GET') {
    return jsonResponse({ error: 'Method not allowed. Use GET.' }, 405);
  }

  const expectedSecret = Deno.env.get('REPORT_AUTOMATION_SECRET')?.trim();
  if (!expectedSecret) {
    return jsonResponse({ error: 'Report automation endpoint is not configured.' }, 500);
  }

  const ingestSecret = Deno.env.get('PROJECT_UPDATE_INGEST_SECRET')?.trim();
  if (ingestSecret && constantTimeEqual(expectedSecret, ingestSecret)) {
    return jsonResponse({ error: 'Report secret must be distinct from ingestion secret.' }, 500);
  }

  const providedSecret = req.headers.get('x-report-secret')?.trim() ?? '';
  if (!providedSecret || !constantTimeEqual(providedSecret, expectedSecret)) {
    return jsonResponse({ error: 'Unauthorized.' }, 401);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim();
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim();
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Database service credentials are not configured.' }, 500);
  }

  const now = new Date();
  const window = computeTrailingSevenDayWindow(now);

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await admin
    .from('project_updates')
    .select(
      'id, project_key, title, summary, completed_items, changed_files, commit_refs, build_status, test_status, blockers, next_steps, environment, created_at',
    )
    .eq('project_key', 'lifeloop-ai')
    .gte('created_at', window.windowStartIso)
    .lte('created_at', window.windowEndIso)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    return jsonResponse({ error: 'Failed to retrieve project updates.' }, 500);
  }

  const payload = buildWeeklyReportPayload({
    updates: (data ?? []) as ProjectUpdateRow[],
    now,
    projectKey: 'lifeloop-ai',
  });

  return jsonResponse(payload, 200);
});
