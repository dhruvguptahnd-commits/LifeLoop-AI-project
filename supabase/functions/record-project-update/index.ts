// Supabase Edge Function: record-project-update (Deno)
// Append-only ingestion endpoint for factual LifeLoop AI development updates.
// Validates PROJECT_UPDATE_INGEST_SECRET using constant-time comparison,
// rejects personal/user data or secrets, and writes via service_role only.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { constantTimeEqual, validateAndNormalizeProjectUpdate } from '../_shared/projectReport.ts';

const ALLOWED_ORIGIN = Deno.env.get('ALLOWED_ORIGIN')?.trim();
const MAX_BODY_BYTES = 64 * 1024;

function buildCorsHeaders(reqOrigin: string | null): Record<string, string> {
  if (!ALLOWED_ORIGIN || !reqOrigin || reqOrigin !== ALLOWED_ORIGIN) {
    return {};
  }
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
    'Access-Control-Allow-Headers': 'authorization, content-type, x-ingest-secret',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

function jsonResponse(body: unknown, status: number, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

function extractProvidedSecret(req: Request): string {
  const headerSecret = req.headers.get('x-ingest-secret')?.trim();
  if (headerSecret) return headerSecret;
  const authHeader = req.headers.get('authorization')?.trim() ?? '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  return '';
}

Deno.serve(async (req: Request) => {
  const cors = buildCorsHeaders(req.headers.get('origin'));

  if (req.method === 'OPTIONS') {
    if (!Object.keys(cors).length) {
      return new Response('Forbidden origin', { status: 403 });
    }
    return new Response('ok', { headers: cors });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed. Use POST.' }, 405, cors);
  }

  const expectedSecret = Deno.env.get('PROJECT_UPDATE_INGEST_SECRET')?.trim();
  if (!expectedSecret) {
    return jsonResponse({ error: 'Ingestion endpoint is not configured.' }, 500, cors);
  }

  const providedSecret = extractProvidedSecret(req);
  if (!providedSecret || !constantTimeEqual(providedSecret, expectedSecret)) {
    return jsonResponse({ error: 'Unauthorized.' }, 401, cors);
  }

  const contentType = req.headers.get('content-type')?.toLowerCase() ?? '';
  if (!contentType.includes('application/json')) {
    return jsonResponse({ error: 'Content-Type must be application/json.' }, 415, cors);
  }

  let rawText = '';
  try {
    rawText = await req.text();
  } catch {
    return jsonResponse({ error: 'Unable to read request body.' }, 400, cors);
  }

  if (new TextEncoder().encode(rawText).length > MAX_BODY_BYTES) {
    return jsonResponse({ error: 'Payload exceeds 64 KB limit.' }, 413, cors);
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawText);
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload.' }, 400, cors);
  }

  const validated = validateAndNormalizeProjectUpdate(parsedBody);
  if (!validated.ok) {
    return jsonResponse({ error: validated.error }, 400, cors);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim();
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim();
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Database service credentials are not configured.' }, 500, cors);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await admin
    .from('project_updates')
    .insert(validated.data)
    .select('id, project_key, title, build_status, test_status, environment, created_at')
    .single();

  if (error || !data) {
    return jsonResponse({ error: 'Failed to persist project update.' }, 500, cors);
  }

  return jsonResponse({ ok: true, update: data }, 201, cors);
});
