import crypto from 'node:crypto';
import { z } from 'zod';

const chatRequestSchema = z.object({
  message: z.string().trim().min(1).max(1200),
  timezone: z.string().trim().max(100).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(2500),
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

const toolDeclarations = [
  {
    name: 'create_task',
    description: 'Create a new task for the user.',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING', description: 'Short clear task title' },
        description: { type: 'STRING', description: 'Optional details' },
        priority: { type: 'STRING', enum: ['low', 'medium', 'high'] },
        category: { type: 'STRING', description: 'Category such as Personal, Work, Academics' },
        due_at: { type: 'STRING', description: 'Optional ISO-8601 timestamp with timezone or Z' },
      },
      required: ['title'],
    },
  },
  {
    name: 'create_reminder',
    description:
      'Create a scheduled reminder for the user. Only call this when BOTH a clear title AND a specific date/time can be resolved in the future; otherwise ask the user for clarification.',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING', description: 'Reminder title' },
        description: { type: 'STRING', description: 'Optional reminder notes' },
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
    description: 'List all currently pending (incomplete) tasks for the user.',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'summarize_upcoming_activities',
    description:
      'Fetch pending tasks, upcoming reminders, shopping list items, and unpaid bills to summarize or help plan the day.',
    parameters: { type: 'OBJECT', properties: {} },
  },
];

interface SupabaseUserContext {
  url: string;
  apiKey: string;
  authHeader: string;
  userId: string;
  userEmail: string;
}

async function resolveSupabaseContext(request: Request): Promise<SupabaseUserContext | null> {
  const url = process.env.VITE_SUPABASE_URL?.trim() || process.env.SUPABASE_URL?.trim();
  const apiKey =
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || process.env.VITE_SUPABASE_ANON_KEY?.trim();

  if (!url || !apiKey) {
    return null;
  }

  const authHeader = request.headers.get('Authorization')?.trim();
  if (!authHeader?.startsWith('Bearer ')) {
    throw Object.assign(new Error('Unauthorized: missing session token.'), { status: 401 });
  }

  const userRes = await fetch(`${url}/auth/v1/user`, {
    headers: {
      apikey: apiKey,
      Authorization: authHeader,
    },
  });
  if (!userRes.ok) {
    throw Object.assign(new Error('Unauthorized: invalid or expired session.'), { status: 401 });
  }
  const userJson = (await userRes.json()) as { id?: string; email?: string };
  if (!userJson.id) {
    throw Object.assign(new Error('Unauthorized: user identity unavailable.'), { status: 401 });
  }

  return {
    url,
    apiKey,
    authHeader,
    userId: userJson.id,
    userEmail: userJson.email ?? '',
  };
}

async function supabaseRest<T>(
  ctx: SupabaseUserContext,
  path: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(`${ctx.url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: ctx.apiKey,
      Authorization: ctx.authHeader,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(errText || `Supabase REST failed (${res.status})`);
  }
  return (await res.json()) as T;
}

export async function POST(request: Request): Promise<Response> {
  try {
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (!geminiKey) {
      return Response.json(
        { error: 'GEMINI_API_KEY is not configured in Vercel environment variables.' },
        { status: 500 },
      );
    }

    const rawBody = await request.json();
    const parsed = chatRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid chat payload.' },
        { status: 400 },
      );
    }

    const sbCtx = await resolveSupabaseContext(request);

    let profileName = 'there';
    let tz = parsed.data.timezone || 'UTC';
    let emailMakeEnabled = true;
    let profileMakeUrl = '';

    // Fetch profile in parallel so it does not block the Gemini request when timezone is already provided
    const profilePromise = sbCtx
      ? supabaseRest<
          Array<{
            display_name?: string;
            timezone?: string;
            notification_prefs?: { emailMake?: boolean; makeWebhookUrl?: string };
          }>
        >(
          sbCtx,
          `profiles?id=eq.${encodeURIComponent(sbCtx.userId)}&select=display_name,timezone,notification_prefs`,
        ).catch(() => [])
      : Promise.resolve([]);

    if (!parsed.data.timezone) {
      const profiles = await profilePromise;
      if (profiles[0]?.display_name) profileName = profiles[0].display_name;
      if (profiles[0]?.timezone) tz = profiles[0].timezone;
      if (profiles[0]?.notification_prefs?.emailMake === false) emailMakeEnabled = false;
      if (profiles[0]?.notification_prefs?.makeWebhookUrl) {
        profileMakeUrl = profiles[0].notification_prefs.makeWebhookUrl;
      }
    }

    const now = new Date();
    const nowIso = now.toISOString();
    let localNow = nowIso;
    try {
      localNow = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        dateStyle: 'full',
        timeStyle: 'long',
      }).format(now);
    } catch {
      tz = 'UTC';
    }

    const systemPrompt = [
      `You are LifeLoop AI, an organized, concise personal life assistant for ${profileName}.`,
      `Current UTC time: ${nowIso}. User timezone: ${tz}. User local time: ${localNow}.`,
      `Convert relative phrases like "tomorrow at 9 AM" into exact ISO-8601 UTC timestamps (ending in Z) using the user's local timezone (${tz}).`,
      `Every reminder remind_at MUST be strictly in the future relative to ${nowIso}.`,
      `If a reminder request is missing a specific date or time or is ambiguous, ask a brief clarifying question instead of calling create_reminder.`,
      `Never state an action was saved before the tool output returns ok: true.`,
    ].join('\n');

    const contents: Array<Record<string, unknown>> = (parsed.data.history ?? []).slice(-10).map((item) => ({
      role: item.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: item.content }],
    }));
    contents.push({ role: 'user', parts: [{ text: parsed.data.message }] });

    const primaryModel = process.env.GEMINI_FAST_MODEL?.trim() || process.env.GEMINI_MODEL?.trim() || 'gemini-3.1-flash-lite';
    const fallbackModels = Array.from(
      new Set([primaryModel, 'gemini-flash-lite-latest', 'gemini-3.5-flash']),
    );
    let activeModel = primaryModel;

    const callGeminiWithModel = async (
      targetModel: string,
      payloadContents: Array<Record<string, unknown>>,
    ) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12_000);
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
              generationConfig: { temperature: 0.2, maxOutputTokens: 650 },
            }),
            signal: controller.signal,
          },
        );
        if (!res.ok) {
          const text = await res.text().catch(() => '');
          let msg = `Gemini API returned status ${res.status}`;
          try {
            const j = JSON.parse(text) as { error?: { message?: string } };
            if (j?.error?.message) msg = j.error.message;
          } catch {
            // keep status msg
          }
          const err = new Error(msg) as Error & { status?: number };
          err.status = res.status;
          throw err;
        }
        return (await res.json()) as {
          candidates?: Array<{
            content?: {
              parts?: Array<{
                text?: string;
                functionCall?: { name: string; args?: Record<string, unknown> };
              }>;
            };
          }>;
        };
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
          if (status === 404 || status === 429 || status === 503) {
            continue;
          }
          throw err;
        }
      }
      throw lastErr instanceof Error ? lastErr : new Error('Gemini model unavailable.');
    };

    const firstResp = await callGemini(contents);
    const modelParts = firstResp.candidates?.[0]?.content?.parts ?? [];
    const fnCallPart = modelParts.find((part) => part.functionCall);
    const actions: Array<Record<string, unknown>> = [];

    if (fnCallPart?.functionCall) {
      const fnName = fnCallPart.functionCall.name;
      const rawArgs = fnCallPart.functionCall.args ?? {};
      let toolResult: Record<string, unknown> = { ok: false, error: 'Unsupported tool.' };

      if (!sbCtx) {
        toolResult = {
          ok: false,
          error: 'Supabase is not connected on this deployment; switch to signed-in mode to persist database changes.',
        };
      } else if (fnName === 'create_task') {
        const valid = createTaskArgs.safeParse(rawArgs);
        if (!valid.success) {
          toolResult = { ok: false, error: 'Invalid task parameters.' };
        } else {
          const created = await supabaseRest<Array<{ id: string; title: string }>>(sbCtx, 'tasks', {
            method: 'POST',
            headers: { Prefer: 'return=representation' },
            body: JSON.stringify({ ...valid.data, user_id: sbCtx.userId, status: 'pending' }),
          });
          const row = created[0];
          if (row) {
            toolResult = { ok: true, task: row };
            actions.push({
              id: crypto.randomUUID(),
              tool: 'create_task',
              summary: `Created task "${row.title}"`,
              executed: true,
              entityType: 'task',
              createdIds: [row.id],
              details: row,
            });
          }
        }
      } else if (fnName === 'create_reminder') {
        const valid = createReminderArgs.safeParse(rawArgs);
        if (!valid.success) {
          toolResult = { ok: false, error: 'Missing or invalid reminder date/time.' };
        } else if (new Date(valid.data.remind_at).getTime() <= Date.now()) {
          toolResult = { ok: false, error: 'Reminder time must be strictly in the future.' };
        } else {
          const created = await supabaseRest<
            Array<{
              id: string;
              title: string;
              description?: string | null;
              remind_at: string;
              recurrence: string;
            }>
          >(sbCtx, 'reminders', {
            method: 'POST',
            headers: { Prefer: 'return=representation' },
            body: JSON.stringify({ ...valid.data, user_id: sbCtx.userId, status: 'upcoming' }),
          });
          const row = created[0];
          if (row) {
            const profiles = await profilePromise;
            if (profiles[0]?.display_name) profileName = profiles[0].display_name;
            if (profiles[0]?.notification_prefs?.emailMake === false) emailMakeEnabled = false;
            if (profiles[0]?.notification_prefs?.makeWebhookUrl) {
              profileMakeUrl = profiles[0].notification_prefs.makeWebhookUrl;
            }
            const safeProfileHook =
              /^https:\/\/hook(?:\.[a-z0-9-]+)?\.(?:make|integromat)\.com\/[A-Za-z0-9_-]{8,}$/i.test(
                profileMakeUrl,
              )
                ? profileMakeUrl
                : '';
            const makeUrl = process.env.MAKE_WEBHOOK_URL?.trim() || safeProfileHook;
            if (makeUrl && emailMakeEnabled) {
              const eventBody = JSON.stringify({
                event: 'reminder.created',
                reminder_id: row.id,
                user_id: sbCtx.userId,
                user_email: sbCtx.userEmail,
                user_name: profileName,
                timezone: tz,
                title: row.title,
                description: row.description ?? '',
                remind_at: row.remind_at,
                recurrence: row.recurrence,
                is_test: false,
                sent_at: new Date().toISOString(),
              });
              const secret = process.env.MAKE_SHARED_SECRET?.trim() ?? '';
              const hookHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
              if (secret) {
                hookHeaders['X-LifeLoop-Signature'] = crypto
                  .createHmac('sha256', secret)
                  .update(eventBody)
                  .digest('hex');
              }
              try {
                const hookRes = await fetch(makeUrl, { method: 'POST', headers: hookHeaders, body: eventBody });
                await supabaseRest(sbCtx, 'notification_log', {
                  method: 'POST',
                  headers: { Prefer: 'return=minimal' },
                  body: JSON.stringify({
                    user_id: sbCtx.userId,
                    reminder_id: row.id,
                    channel: 'make_webhook',
                    status: hookRes.ok ? 'sent' : 'failed',
                    message: hookRes.ok
                      ? `Email automation triggered via Make.com for "${row.title}"`
                      : `Make.com returned HTTP ${hookRes.status} for "${row.title}"`,
                    error: hookRes.ok ? null : `HTTP ${hookRes.status}`,
                  }),
                }).catch(() => {});
              } catch {
                // Non-blocking webhook error
              }
            }

            toolResult = { ok: true, reminder: row };
            actions.push({
              id: crypto.randomUUID(),
              tool: 'create_reminder',
              summary: `Scheduled reminder "${row.title}"`,
              executed: true,
              entityType: 'reminder',
              createdIds: [row.id],
              details: row,
            });
          }
        }
      } else if (fnName === 'add_shopping_items') {
        const valid = addShoppingArgs.safeParse(rawArgs);
        if (!valid.success) {
          toolResult = { ok: false, error: 'Invalid shopping items payload.' };
        } else {
          const rows = valid.data.items.map((item) => ({
            user_id: sbCtx.userId,
            name: item.name,
            quantity: item.quantity,
            category: item.category,
            is_purchased: false,
          }));
          const created = await supabaseRest<Array<{ id: string }>>(sbCtx, 'shopping_items', {
            method: 'POST',
            headers: { Prefer: 'return=representation' },
            body: JSON.stringify(rows),
          });
          toolResult = { ok: true, items: created };
          actions.push({
            id: crypto.randomUUID(),
            tool: 'add_shopping_items',
            summary: `Added ${created.length} shopping item(s)`,
            executed: true,
            entityType: 'shopping',
            createdIds: created.map((d) => d.id),
            details: { items: created },
          });
        }
      } else if (fnName === 'list_pending_tasks') {
        const tasks = await supabaseRest<Array<Record<string, unknown>>>(
          sbCtx,
          `tasks?user_id=eq.${encodeURIComponent(sbCtx.userId)}&status=eq.pending&select=id,title,priority,due_at,category&order=due_at.asc.nullslast&limit=20`,
        );
        toolResult = { ok: true, tasks };
        actions.push({
          id: crypto.randomUUID(),
          tool: 'list_pending_tasks',
          summary: `Listed ${tasks.length} pending task(s)`,
          executed: true,
        });
      } else if (fnName === 'summarize_upcoming_activities') {
        const uid = encodeURIComponent(sbCtx.userId);
        const [pendingTasks, upcomingReminders, shoppingRemaining, unpaidBills] = await Promise.all([
          supabaseRest<Array<Record<string, unknown>>>(
            sbCtx,
            `tasks?user_id=eq.${uid}&status=eq.pending&select=title,priority,due_at&limit=15`,
          ),
          supabaseRest<Array<Record<string, unknown>>>(
            sbCtx,
            `reminders?user_id=eq.${uid}&status=neq.sent&select=title,remind_at,status&limit=15`,
          ),
          supabaseRest<Array<Record<string, unknown>>>(
            sbCtx,
            `shopping_items?user_id=eq.${uid}&is_purchased=eq.false&select=name,quantity&limit=15`,
          ),
          supabaseRest<Array<Record<string, unknown>>>(
            sbCtx,
            `bills?user_id=eq.${uid}&is_paid=eq.false&select=title,amount,due_date&limit=10`,
          ),
        ]);
        toolResult = {
          ok: true,
          pendingTasks,
          upcomingReminders,
          shoppingRemaining,
          unpaidBills,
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
        { role: 'user', parts: [{ functionResponse: { name: fnName, response: toolResult } }] },
      ];
      const secondResp = await callGemini(secondContents);
      const replyText =
        secondResp.candidates?.[0]?.content?.parts?.find((part) => typeof part.text === 'string')?.text ??
        'Done!';

      return Response.json({ reply: replyText, actions });
    }

    const replyText =
      modelParts.find((part) => typeof part.text === 'string')?.text ??
      'Could you clarify what you would like me to schedule or organize?';

    return Response.json({ reply: replyText, actions: [] });
  } catch (err) {
    const status = (err as { status?: number })?.status ?? 500;
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return Response.json({ error: message }, { status });
  }
}
