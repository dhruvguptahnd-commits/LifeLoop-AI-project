import crypto from 'node:crypto';
import { z } from 'zod';
import type { AIProposedAction, Reminder, ShoppingItem, Task } from '../src/types/index.js';
import { readDemoStore, writeDemoStore } from './store.js';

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
    description: 'Fetch pending tasks, upcoming reminders, shopping list items, and unpaid bills to summarize or help plan the day.',
    parameters: { type: 'OBJECT', properties: {} },
  },
];

export async function runGeminiAssistant(params: {
  message: string;
  timezone: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
}): Promise<{ reply: string; actions: AIProposedAction[] }> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const primaryModel = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash';
  const fallbackModels = Array.from(
    new Set([primaryModel, 'gemini-3.5-flash', 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest']),
  );

  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const store = await readDemoStore();
  const tz = params.timezone || store.profile.timezone || 'UTC';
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
    localNow = nowIso;
  }

  const systemPrompt = [
    `You are LifeLoop AI, an organized, concise personal life assistant for ${store.profile.display_name}.`,
    `Current UTC time: ${nowIso}. User timezone: ${tz}. User local time: ${localNow}.`,
    `Convert relative phrases like "tomorrow at 9 AM" into exact ISO-8601 UTC timestamps (ending in Z) using the user's local timezone (${tz}).`,
    `Every reminder remind_at MUST be strictly in the future relative to ${nowIso}.`,
    `If a reminder request is missing a specific date or time (for example "remind me to call mom" with no time) or is ambiguous, ask a brief clarifying question instead of calling create_reminder.`,
    `Never state an action was saved before the tool output returns ok: true.`,
  ].join('\n');

  const contents: Array<Record<string, unknown>> = (params.history ?? []).slice(-10).map((item) => ({
    role: item.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: item.content }],
  }));
  contents.push({ role: 'user', parts: [{ text: params.message }] });

  let activeModel = primaryModel;

  const callGeminiWithModel = async (targetModel: string, payloadContents: Array<Record<string, unknown>>) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9_000);
    const generationConfig: Record<string, unknown> = {
      temperature: 0.15,
      maxOutputTokens: 900,
    };
    if (targetModel.includes('3.5') || targetModel.includes('2.5')) {
      generationConfig.thinkingConfig = { thinkingBudget: 256 };
    }
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: payloadContents,
            tools: [{ functionDeclarations: toolDeclarations }],
            generationConfig,
          }),
          signal: controller.signal,
        },
      );

      if (!response.ok) {
        const errText = await response.text();
        let errMessage = `Gemini API returned status ${response.status}`;
        try {
          const parsedErr = JSON.parse(errText) as { error?: { message?: string } };
          if (parsedErr?.error?.message) errMessage = parsedErr.error.message;
        } catch {
          // keep generic message
        }
        const err = new Error(errMessage) as Error & { status?: number };
        err.status = response.status;
        throw err;
      }

      return (await response.json()) as {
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
    let lastError: unknown;
    for (const candidate of candidates) {
      try {
        const res = await callGeminiWithModel(candidate, payloadContents);
        activeModel = candidate;
        return res;
      } catch (err) {
        lastError = err;
        const status = (err as { status?: number }).status;
        const isAbort = err instanceof Error && (err.name === 'AbortError' || /abort/i.test(err.message));
        if (isAbort || status === 404 || status === 503 || status === 429) {
          continue;
        }
        throw err;
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Gemini API unavailable.');
  };

  const firstResp = await callGemini(contents);
  const firstParts = firstResp.candidates?.[0]?.content?.parts ?? [];
  const fnCall = firstParts.find((p) => p.functionCall)?.functionCall;
  const actions: AIProposedAction[] = [];

  if (fnCall) {
    const fnName = fnCall.name;
    const rawArgs = fnCall.args ?? {};
    let toolResult: Record<string, unknown> = { ok: false, error: 'Unsupported tool.' };

    if (fnName === 'create_task') {
      const valid = createTaskArgs.safeParse(rawArgs);
      if (!valid.success) {
        toolResult = { ok: false, error: 'Invalid task parameters.' };
      } else {
        const nowStamp = new Date().toISOString();
        const task: Task = {
          id: `task_${crypto.randomUUID()}`,
          user_id: store.profile.id,
          title: valid.data.title,
          description: valid.data.description ?? null,
          priority: valid.data.priority,
          category: valid.data.category,
          due_at: valid.data.due_at ? new Date(valid.data.due_at).toISOString() : null,
          completed: false,
          completed_at: null,
          created_at: nowStamp,
          updated_at: nowStamp,
        };
        store.tasks.unshift(task);
        await writeDemoStore(store);
        toolResult = { ok: true, task };
        actions.push({
          id: `act_${crypto.randomUUID()}`,
          tool: 'create_task',
          summary: `Created task "${task.title}"`,
          executed: true,
          entityType: 'task',
          createdIds: [task.id],
          details: task as unknown as Record<string, unknown>,
        });
      }
    } else if (fnName === 'create_reminder') {
      const valid = createReminderArgs.safeParse(rawArgs);
      if (!valid.success) {
        toolResult = { ok: false, error: 'Missing or invalid reminder date/time.' };
      } else {
        const remindDate = new Date(valid.data.remind_at);
        if (Number.isNaN(remindDate.getTime()) || remindDate.getTime() <= Date.now()) {
          toolResult = { ok: false, error: 'Reminder timestamp must be strictly in the future.' };
        } else {
          const nowStamp = new Date().toISOString();
          const reminder: Reminder = {
            id: `rem_${crypto.randomUUID()}`,
            user_id: store.profile.id,
            title: valid.data.title,
            description: valid.data.description ?? null,
            remind_at: remindDate.toISOString(),
            recurrence: valid.data.recurrence,
            related_task_id: null,
            related_bill_id: null,
            status: 'upcoming',
            sent_at: null,
            created_at: nowStamp,
            updated_at: nowStamp,
          };
          store.reminders.unshift(reminder);
          await writeDemoStore(store);
          toolResult = { ok: true, reminder };
          actions.push({
            id: `act_${crypto.randomUUID()}`,
            tool: 'create_reminder',
            summary: `Scheduled reminder "${reminder.title}"`,
            executed: true,
            entityType: 'reminder',
            createdIds: [reminder.id],
            details: reminder as unknown as Record<string, unknown>,
          });
        }
      }
    } else if (fnName === 'add_shopping_items') {
      const valid = addShoppingArgs.safeParse(rawArgs);
      if (!valid.success) {
        toolResult = { ok: false, error: 'Invalid shopping item payload.' };
      } else {
        const nowStamp = new Date().toISOString();
        const created: ShoppingItem[] = valid.data.items.map((item) => ({
          id: `shop_${crypto.randomUUID()}`,
          user_id: store.profile.id,
          name: item.name,
          quantity: item.quantity,
          category: item.category,
          purchased: false,
          purchased_at: null,
          created_at: nowStamp,
          updated_at: nowStamp,
        }));
        store.shopping_items.unshift(...created);
        await writeDemoStore(store);
        toolResult = { ok: true, items: created };
        actions.push({
          id: `act_${crypto.randomUUID()}`,
          tool: 'add_shopping_items',
          summary: `Added ${created.map((c) => `${c.name} (x${c.quantity})`).join(', ')}`,
          executed: true,
          entityType: 'shopping',
          createdIds: created.map((c) => c.id),
          details: { items: created },
        });
      }
    } else if (fnName === 'list_pending_tasks') {
      const pending = store.tasks.filter((t) => !t.completed);
      toolResult = { ok: true, tasks: pending };
      actions.push({
        id: `act_${crypto.randomUUID()}`,
        tool: 'list_pending_tasks',
        summary: `Retrieved ${pending.length} pending task(s)`,
        executed: true,
      });
    } else if (fnName === 'summarize_upcoming_activities') {
      toolResult = {
        ok: true,
        pendingTasks: store.tasks.filter((t) => !t.completed),
        upcomingReminders: store.reminders.filter((r) => r.status !== 'sent'),
        shoppingRemaining: store.shopping_items.filter((i) => !i.purchased),
        unpaidBills: store.bills.filter((b) => !b.paid),
      };
      actions.push({
        id: `act_${crypto.randomUUID()}`,
        tool: 'summarize_upcoming_activities',
        summary: 'Analyzed tasks, reminders, shopping list & bills',
        executed: true,
      });
    }

    const followUpContents = [
      ...contents,
      { role: 'model', parts: firstParts },
      {
        role: 'user',
        parts: [{ functionResponse: { name: fnName, response: toolResult } }],
      },
    ];

    const secondResp = await callGemini(followUpContents);
    const reply =
      secondResp.candidates?.[0]?.content?.parts?.find((p) => typeof p.text === 'string')?.text ??
      'Done!';

    return { reply, actions };
  }

  const reply =
    firstParts.find((p) => typeof p.text === 'string')?.text ??
    'Could you clarify what you would like me to organize?';

  return { reply, actions };
}
