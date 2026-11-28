// Supabase Edge Function: ai-assistant (Deno)
// Validates Supabase JWT, loads user's timezone, calls Gemini REST API with
// declared tools, validates tool inputs with Zod, derives user_id strictly from JWT,
// performs real DB writes/reads, and returns real action confirmation metadata.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { z } from 'https://esm.sh/zod@3.24.2';

const ALLOWED_ORIGIN = Deno.env.get('ALLOWED_ORIGIN') ?? '*';
const GEMINI_MODEL = Deno.env.get('GEMINI_MODEL')?.trim() || 'gemini-3.5-flash';

function buildCorsHeaders(req: Request): Record<string, string> {
  const reqOrigin = req.headers.get('origin') ?? '';
  const configured = ALLOWED_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean);
  const isAllowedDevOrVercel =
    reqOrigin.startsWith('http://localhost:') ||
    reqOrigin.startsWith('http://127.0.0.1:') ||
    /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(reqOrigin);

  let allowOrigin = '*';
  if (!configured.includes('*')) {
    if (reqOrigin && (configured.includes(reqOrigin) || isAllowedDevOrVercel)) {
      allowOrigin = reqOrigin;
    } else {
      allowOrigin = configured[0] ?? '*';
    }
  }

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

const requestSchema = z.object({
  message: z.string().trim().min(1).max(1000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(2000),
      }),
    )
    .max(12)
    .optional(),
});

const createTaskArgs = z.object({
  title: z.string().trim().min(1).max(240),
  description: z.string().trim().max(1000).optional(),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
  category: z.string().trim().max(60).default('Personal'),
  due_at: z.string().datetime({ offset: true }).optional(),
});

const createReminderArgs = z.object({
  title: z.string().trim().min(1).max(240),
  description: z.string().trim().max(1000).optional(),
  remind_at: z.string().datetime({ offset: true }),
  recurrence: z.enum(['none', 'daily', 'weekly', 'monthly']).default('none'),
});

const addShoppingArgs = z.object({
  items: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(180),
        quantity: z.number().int().min(1).max(99).default(1),
        category: z.string().trim().max(60).default('Groceries'),
      }),
    )
    .min(1)
    .max(20),
});

// Simple per-isolate rate limiter (20 requests / minute per user)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(userId: string): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(userId);
  if (!bucket || bucket.resetAt < now) {
    rateBuckets.set(userId, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (bucket.count >= 20) return false;
  bucket.count += 1;
  return true;
}

const toolDeclarations = [
  {
    name: 'create_task',
    description: 'Create a new task for the signed-in user.',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING', description: 'Short clear task title' },
        description: { type: 'STRING', description: 'Optional details' },
        priority: { type: 'STRING', enum: ['low', 'medium', 'high'] },
        category: { type: 'STRING', description: 'Task category like Work, Personal, Academics' },
        due_at: { type: 'STRING', description: 'Optional ISO-8601 UTC timestamp in the future' },
      },
      required: ['title'],
    },
  },
  {
    name: 'create_reminder',
    description: 'Create a scheduled reminder for the signed-in user. Ask a clarifying question if date or time is missing.',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING', description: 'Reminder title' },
        description: { type: 'STRING', description: 'Optional context' },
        remind_at: { type: 'STRING', description: 'ISO-8601 UTC timestamp strictly in the future' },
        recurrence: { type: 'STRING', enum: ['none', 'daily', 'weekly', 'monthly'] },
      },
      required: ['title', 'remind_at'],
    },
  },
  {
    name: 'add_shopping_items',
    description: 'Add one or more items to the user shopping list.',
    parameters: {
      type: 'OBJECT',
      properties: {
        items: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              name: { type: 'STRING' },
              quantity: { type: 'INTEGER' },
              category: { type: 'STRING' },
            },
            required: ['name'],
          },
        },
      },
      required: ['items'],
    },
  },
  {
    name: 'list_pending_tasks',
    description: 'Fetch the user pending tasks from the database.',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'summarize_upcoming_activities',
    description: 'Fetch pending tasks, upcoming reminders, shopping items, and unpaid bills to summarize or help plan the day.',
    parameters: { type: 'OBJECT', properties: {} },
  },
];

Deno.serve(async (req) => {
  const corsHeaders = buildCorsHeaders(req);
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    const geminiKey = Deno.env.get('GEMINI_API_KEY');
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseAnonKey =
      Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY');
    if (!geminiKey || !supabaseUrl || !supabaseAnonKey) {
      return new Response(JSON.stringify({ error: 'Server environment is not configured.' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Unauthorized: missing session token.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: authData, error: authErr } = await supabase.auth.getUser();
    if (authErr || !authData.user) {
      return new Response(JSON.stringify({ error: 'Unauthorized: invalid or expired session.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const userId = authData.user.id;
    if (!checkRateLimit(userId)) {
      return new Response(JSON.stringify({ error: 'Rate limit exceeded. Please wait a moment.' }), {
        status: 429,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const rawBody = await req.json();
    const parsed = requestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return new Response(JSON.stringify({ error: parsed.error.issues[0]?.message ?? 'Invalid input.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('display_name, timezone, currency, notification_prefs')
      .eq('id', userId)
      .maybeSingle();

    const userEmail = authData.user.email ?? '';
    const prefs = profile?.notification_prefs as { emailMake?: boolean; makeWebhookUrl?: string } | null;
    const emailMakeEnabled = prefs?.emailMake !== false;
    const profileMakeWebhook =
      prefs?.makeWebhookUrl &&
      /^https:\/\/hook(?:\.[a-z0-9-]+)?\.(?:make|integromat)\.com\/[A-Za-z0-9_-]{8,}$/i.test(
        prefs.makeWebhookUrl,
      )
        ? prefs.makeWebhookUrl
        : '';

    const timezone = profile?.timezone ?? 'UTC';
    const nowIso = new Date().toISOString();
    const localNow = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      dateStyle: 'full',
      timeStyle: 'long',
    }).format(new Date());

    const systemPrompt = [
      `You are LifeLoop AI, a helpful personal life assistant for ${profile?.display_name ?? 'the user'}.`,
      `Current UTC time: ${nowIso}. User timezone: ${timezone}. User local time: ${localNow}.`,
      `Always convert relative dates/times like "tomorrow at 9 AM" into exact ISO-8601 UTC timestamps based on the user's timezone (${timezone}).`,
      `Any reminder timestamp MUST be strictly in the future relative to ${nowIso}.`,
      `If a reminder request lacks a date or time, or is ambiguous, ask a concise clarifying question instead of guessing.`,
      `Never claim an action was saved unless the tool response confirms it succeeded.`,
    ].join('\n');

    const contents: Array<Record<string, unknown>> = (parsed.data.history ?? []).map((h) => ({
      role: h.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: h.content }],
    }));
    contents.push({ role: 'user', parts: [{ text: parsed.data.message }] });

    const fallbackModels = Array.from(
      new Set([GEMINI_MODEL, 'gemini-3.5-flash', 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest']),
    );
    let activeModel = GEMINI_MODEL;

    const callGeminiWithModel = async (
      targetModel: string,
      payloadContents: Array<Record<string, unknown>>,
    ) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 18_000);
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:generateContent`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': geminiKey,
            },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents: payloadContents,
              tools: [{ functionDeclarations: toolDeclarations }],
              generationConfig: { temperature: 0.3 },
            }),
            signal: controller.signal,
          },
        );
        if (!res.ok) {
          const err = new Error(`Gemini upstream error (${res.status})`) as Error & { status?: number };
          err.status = res.status;
          throw err;
        }
        return await res.json();
      } finally {
        clearTimeout(timeout);
      }
    };

    const callGemini = async (payloadContents: Array<Record<string, unknown>>) => {
      const candidates = [activeModel, ...fallbackModels.filter((m) => m !== activeModel)];
      let lastErr: unknown;
      for (const model of candidates) {
        try {
          const data = await callGeminiWithModel(model, payloadContents);
          activeModel = model;
          return data;
        } catch (err) {
          lastErr = err;
          const status = (err as { status?: number })?.status;
          if (status === 404 || status === 429 || status === 503) continue;
          throw err;
        }
      }
      throw lastErr instanceof Error ? lastErr : new Error('Gemini model unavailable.');
    };

    const firstResp = await callGemini(contents);
    const modelParts = firstResp?.candidates?.[0]?.content?.parts ?? [];
    const fnCallPart = modelParts.find((p: Record<string, unknown>) => p.functionCall);
    const actions: Array<Record<string, unknown>> = [];

    if (fnCallPart?.functionCall) {
      const fnName = String(fnCallPart.functionCall.name);
      const rawArgs = fnCallPart.functionCall.args ?? {};
      let toolResult: Record<string, unknown> = { ok: false, error: 'Unsupported tool.' };

      if (fnName === 'create_task') {
        const valid = createTaskArgs.safeParse(rawArgs);
        if (!valid.success) {
          toolResult = { ok: false, error: 'Invalid task parameters.' };
        } else {
          const { data, error } = await supabase
            .from('tasks')
            .insert({ ...valid.data, user_id: userId, status: 'pending' })
            .select()
            .single();
          if (error) {
            toolResult = { ok: false, error: error.message };
          } else {
            toolResult = { ok: true, task: data };
            actions.push({
              id: crypto.randomUUID(),
              tool: 'create_task',
              summary: `Created task "${data.title}"`,
              executed: true,
              entityType: 'task',
              createdIds: [data.id],
              details: data,
            });
          }
        }
      } else if (fnName === 'create_reminder') {
        const valid = createReminderArgs.safeParse(rawArgs);
        if (!valid.success) {
          toolResult = { ok: false, error: 'Missing or invalid reminder date/time.' };
        } else if (new Date(valid.data.remind_at).getTime() <= Date.now()) {
          toolResult = { ok: false, error: 'Reminder time must be in the future.' };
        } else {
          const { data, error } = await supabase
            .from('reminders')
            .insert({ ...valid.data, user_id: userId, status: 'upcoming' })
            .select()
            .single();
          if (error) {
            toolResult = { ok: false, error: error.message };
          } else {
            const makeWebhookUrl = Deno.env.get('MAKE_WEBHOOK_URL')?.trim() || profileMakeWebhook;
            if (makeWebhookUrl && emailMakeEnabled) {
              const eventBody = JSON.stringify({
                event: 'reminder.created',
                reminder_id: data.id,
                user_id: userId,
                user_email: userEmail,
                user_name: profile?.display_name ?? 'LifeLoop Member',
                timezone,
                title: data.title,
                description: data.description ?? '',
                remind_at: data.remind_at,
                recurrence: data.recurrence,
                is_test: false,
                sent_at: new Date().toISOString(),
              });
              const headers: Record<string, string> = { 'Content-Type': 'application/json' };
              const makeSecret = Deno.env.get('MAKE_SHARED_SECRET')?.trim();
              if (makeSecret) {
                const key = await crypto.subtle.importKey(
                  'raw',
                  new TextEncoder().encode(makeSecret),
                  { name: 'HMAC', hash: 'SHA-256' },
                  false,
                  ['sign'],
                );
                const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(eventBody));
                headers['X-LifeLoop-Signature'] = Array.from(new Uint8Array(sig))
                  .map((b) => b.toString(16).padStart(2, '0'))
                  .join('');
              }
              try {
                const hookRes = await fetch(makeWebhookUrl, { method: 'POST', headers, body: eventBody });
                await supabase.from('notification_log').insert({
                  user_id: userId,
                  reminder_id: data.id,
                  channel: 'make_webhook',
                  status: hookRes.ok ? 'sent' : 'failed',
                  message: hookRes.ok
                    ? `Email automation triggered via Make.com for "${data.title}"`
                    : `Make.com returned HTTP ${hookRes.status} for "${data.title}"`,
                  error: hookRes.ok ? null : `HTTP ${hookRes.status}`,
                });
              } catch {
                // Non-blocking webhook error
              }
            }

            toolResult = { ok: true, reminder: data };
            actions.push({
              id: crypto.randomUUID(),
              tool: 'create_reminder',
              summary: `Scheduled reminder "${data.title}"`,
              executed: true,
              entityType: 'reminder',
              createdIds: [data.id],
              details: data,
            });
          }
        }
      } else if (fnName === 'add_shopping_items') {
        const valid = addShoppingArgs.safeParse(rawArgs);
        if (!valid.success) {
          toolResult = { ok: false, error: 'Invalid shopping items payload.' };
        } else {
          const rows = valid.data.items.map((item) => ({
            user_id: userId,
            name: item.name,
            quantity: item.quantity,
            category: item.category,
            is_purchased: false,
          }));
          const { data, error } = await supabase.from('shopping_items').insert(rows).select();
          if (error) {
            toolResult = { ok: false, error: error.message };
          } else {
            toolResult = { ok: true, items: data };
            actions.push({
              id: crypto.randomUUID(),
              tool: 'add_shopping_items',
              summary: `Added ${data.length} shopping item(s)`,
              executed: true,
              entityType: 'shopping',
              createdIds: data.map((d: { id: string }) => d.id),
              details: { items: data },
            });
          }
        }
      } else if (fnName === 'list_pending_tasks') {
        const { data, error } = await supabase
          .from('tasks')
          .select('id, title, priority, due_at, category')
          .eq('user_id', userId)
          .eq('status', 'pending')
          .order('due_at', { ascending: true, nullsFirst: false })
          .limit(20);
        toolResult = error ? { ok: false, error: error.message } : { ok: true, tasks: data };
        actions.push({
          id: crypto.randomUUID(),
          tool: 'list_pending_tasks',
          summary: `Listed ${(data ?? []).length} pending task(s)`,
          executed: !error,
        });
      } else if (fnName === 'summarize_upcoming_activities') {
        const [tasksRes, remRes, shopRes, billsRes] = await Promise.all([
          supabase.from('tasks').select('title, priority, due_at').eq('user_id', userId).eq('status', 'pending').limit(15),
          supabase.from('reminders').select('title, remind_at, status').eq('user_id', userId).neq('status', 'sent').limit(15),
          supabase.from('shopping_items').select('name, quantity').eq('user_id', userId).eq('is_purchased', false).limit(15),
          supabase.from('bills').select('title, amount, due_date').eq('user_id', userId).eq('is_paid', false).limit(10),
        ]);
        toolResult = {
          ok: true,
          pendingTasks: tasksRes.data ?? [],
          upcomingReminders: remRes.data ?? [],
          shoppingRemaining: shopRes.data ?? [],
          unpaidBills: billsRes.data ?? [],
        };
        actions.push({
          id: crypto.randomUUID(),
          tool: 'summarize_upcoming_activities',
          summary: 'Summarized upcoming schedule & priorities',
          executed: true,
        });
      }

      const secondContents = [
        ...contents,
        { role: 'model', parts: modelParts },
        {
          role: 'user',
          parts: [{ functionResponse: { name: fnName, response: toolResult } }],
        },
      ];
      const secondResp = await callGemini(secondContents);
      const replyText =
        secondResp?.candidates?.[0]?.content?.parts?.find((p: Record<string, unknown>) => typeof p.text === 'string')
          ?.text ?? 'Done!';

      return new Response(JSON.stringify({ reply: replyText, actions }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const replyText =
      modelParts.find((p: Record<string, unknown>) => typeof p.text === 'string')?.text ??
      'Could you clarify what you would like me to schedule or organize?';

    return new Response(JSON.stringify({ reply: replyText, actions: [] }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
