import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import { z } from 'zod';
import {
  aiPromptSchema,
  billSchema,
  reminderSchema,
  settingsSchema,
  shoppingItemSchema,
  taskSchema,
} from '../src/lib/validation.js';
import type { Bill, IntegrationHealth, Reminder, ShoppingItem, Task } from '../src/types/index.js';
import { dispatchReminderWebhook, processDueRemindersLocal } from './automation.js';
import { POST as analyzeFileHandler } from '../api/ai/analyze-file.js';
import { POST as reminderCreatedHandler } from '../api/automation/reminder-created.js';
import { POST as processDueHandler } from '../api/automation/process-due.js';
import { runGeminiAssistant } from './gemini.js';
import { readDemoStore, resetDemoStore, writeDemoStore } from './store.js';

dotenv.config({ path: '.env.local' });
dotenv.config();

const app = express();
const port = Number(process.env.PORT || 8787);
const allowedOrigin = process.env.ALLOWED_ORIGIN || 'http://localhost:5173';

app.use(
  cors({
    origin: [allowedOrigin, 'http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173'],
    credentials: true,
  }),
);
app.use(express.json({ limit: '1mb' }));

// Simple per-IP rate limiter for AI endpoint
const aiRateMap = new Map<string, { count: number; resetAt: number }>();
function allowAiRequest(key: string): boolean {
  const now = Date.now();
  const entry = aiRateMap.get(key);
  if (!entry || entry.resetAt < now) {
    aiRateMap.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 25) return false;
  entry.count += 1;
  return true;
}

let cachedGeminiHealth: {
  checkedAt: number;
  status: 'connected' | 'not_configured' | 'error';
  model: string;
  detail: string;
} | null = null;

async function checkGeminiHealth(force = false): Promise<{
  status: 'connected' | 'not_configured' | 'error';
  model: string;
  detail: string;
}> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const primaryModel = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash';
  if (!apiKey) {
    return { status: 'not_configured', model: primaryModel, detail: 'GEMINI_API_KEY missing from server environment.' };
  }
  if (!force && cachedGeminiHealth && Date.now() - cachedGeminiHealth.checkedAt < 120_000) {
    return {
      status: cachedGeminiHealth.status,
      model: cachedGeminiHealth.model,
      detail: cachedGeminiHealth.detail,
    };
  }

  const candidates = Array.from(new Set([primaryModel, 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest']));
  let lastStatus = 0;

  for (const candidate of candidates) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10_000);
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidate)}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: 'ping' }] }],
          }),
          signal: controller.signal,
        },
      );
      clearTimeout(timer);
      if (res.ok) {
        cachedGeminiHealth = {
          checkedAt: Date.now(),
          status: 'connected',
          model: candidate,
          detail: `Verified ${candidate} via server-side proxy`,
        };
        return {
          status: cachedGeminiHealth.status,
          model: cachedGeminiHealth.model,
          detail: cachedGeminiHealth.detail,
        };
      }
      lastStatus = res.status;
      if (res.status === 429 || res.status === 503 || res.status === 404) {
        continue;
      }
    } catch {
      // try next fallback model
    }
  }

  cachedGeminiHealth = {
    checkedAt: Date.now(),
    status: 'error',
    model: primaryModel,
    detail: lastStatus ? `Gemini API check returned HTTP ${lastStatus}` : 'Unable to reach Gemini API',
  };
  return {
    status: cachedGeminiHealth.status,
    model: cachedGeminiHealth.model,
    detail: cachedGeminiHealth.detail,
  };
}

app.get('/api/health', async (req, res) => {
  const supabaseUrl = process.env.VITE_SUPABASE_URL?.trim();
  const supabaseKey =
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || process.env.VITE_SUPABASE_ANON_KEY?.trim();
  const makeWebhook = process.env.MAKE_WEBHOOK_URL?.trim();

  const gemini = await checkGeminiHealth(req.query.refresh === '1');

  const health: IntegrationHealth = {
    supabase: supabaseUrl && supabaseKey && !supabaseKey.includes('your-supabase-')
      ? { status: 'connected', mode: 'full', detail: 'Supabase Cloud credentials configured' }
      : {
          status: 'not_configured',
          mode: 'demo',
          detail: 'Running in Demo Mode (local persistent JSON store; Supabase credentials not set)',
        },
    gemini: {
      status: gemini.status,
      model: gemini.model,
      detail: gemini.detail,
    },
    make: makeWebhook
      ? { status: 'connected', detail: 'Make.com webhook URL configured with HMAC-SHA256 signing' }
      : {
          status: 'not_configured',
          detail: 'Make.com webhook not configured; local in-app reminder scheduler active',
        },
  };

  res.json(health);
});

// Demo workspace routes (persistent local backend store)
app.get('/api/demo/workspace', async (_req, res) => {
  const store = await readDemoStore();
  res.json(store);
});

app.post('/api/demo/reset', async (req, res) => {
  const seedSamples = req.body?.seedSamples !== false;
  const store = await resetDemoStore(seedSamples);
  res.json(store);
});

app.patch('/api/demo/profile', async (req, res) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid profile payload.' });
  }
  const store = await readDemoStore();
  store.profile = {
    ...store.profile,
    ...parsed.data,
    updated_at: new Date().toISOString(),
  };
  await writeDemoStore(store);
  res.json(store.profile);
});

// Tasks CRUD
app.post('/api/demo/tasks', async (req, res) => {
  const parsed = taskSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid task.' });
  }
  const store = await readDemoStore();
  const nowIso = new Date().toISOString();
  const task: Task = {
    id: `task_${crypto.randomUUID()}`,
    user_id: store.profile.id,
    title: parsed.data.title,
    description: parsed.data.description ?? null,
    priority: parsed.data.priority,
    category: parsed.data.category,
    due_at: parsed.data.due_at ? new Date(parsed.data.due_at).toISOString() : null,
    completed: false,
    completed_at: null,
    created_at: nowIso,
    updated_at: nowIso,
  };
  store.tasks.unshift(task);
  await writeDemoStore(store);
  res.status(201).json(task);
});

app.patch('/api/demo/tasks/:id', async (req, res) => {
  const store = await readDemoStore();
  const idx = store.tasks.findIndex((t) => t.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Task not found' });

  const nowIso = new Date().toISOString();
  const current = store.tasks[idx];
  const nextCompleted = typeof req.body.completed === 'boolean' ? req.body.completed : current.completed;
  store.tasks[idx] = {
    ...current,
    ...(typeof req.body.title === 'string' ? { title: req.body.title.trim() } : {}),
    ...(req.body.description !== undefined ? { description: req.body.description } : {}),
    ...(req.body.priority ? { priority: req.body.priority } : {}),
    ...(req.body.category ? { category: req.body.category } : {}),
    ...(req.body.due_at !== undefined ? { due_at: req.body.due_at } : {}),
    completed: nextCompleted,
    completed_at: nextCompleted ? current.completed_at ?? nowIso : null,
    updated_at: nowIso,
  };
  await writeDemoStore(store);
  res.json(store.tasks[idx]);
});

app.delete('/api/demo/tasks/:id', async (req, res) => {
  const store = await readDemoStore();
  store.tasks = store.tasks.filter((t) => t.id !== req.params.id);
  await writeDemoStore(store);
  res.json({ ok: true });
});

// Reminders CRUD
app.post('/api/demo/reminders', async (req, res) => {
  const parsed = reminderSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid reminder.' });
  }
  const store = await readDemoStore();
  const nowIso = new Date().toISOString();
  const reminder: Reminder = {
    id: `rem_${crypto.randomUUID()}`,
    user_id: store.profile.id,
    title: parsed.data.title,
    description: parsed.data.description ?? null,
    remind_at: new Date(parsed.data.remind_at).toISOString(),
    recurrence: parsed.data.recurrence,
    related_task_id: parsed.data.related_task_id ?? null,
    related_bill_id: parsed.data.related_bill_id ?? null,
    status: 'upcoming',
    sent_at: null,
    created_at: nowIso,
    updated_at: nowIso,
  };
  store.reminders.unshift(reminder);
  await writeDemoStore(store);
  const log = await dispatchReminderWebhook(reminder);
  res.status(201).json({ reminder, log });
});

app.patch('/api/demo/reminders/:id', async (req, res) => {
  const store = await readDemoStore();
  const idx = store.reminders.findIndex((r) => r.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Reminder not found' });
  const nowIso = new Date().toISOString();
  store.reminders[idx] = {
    ...store.reminders[idx],
    ...req.body,
    updated_at: nowIso,
  };
  await writeDemoStore(store);
  res.json(store.reminders[idx]);
});

app.delete('/api/demo/reminders/:id', async (req, res) => {
  const store = await readDemoStore();
  store.reminders = store.reminders.filter((r) => r.id !== req.params.id);
  await writeDemoStore(store);
  res.json({ ok: true });
});

// Shopping Items CRUD
app.post('/api/demo/shopping', async (req, res) => {
  const parsed = shoppingItemSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid shopping item.' });
  }
  const store = await readDemoStore();
  const nowIso = new Date().toISOString();
  const item: ShoppingItem = {
    id: `shop_${crypto.randomUUID()}`,
    user_id: store.profile.id,
    name: parsed.data.name,
    quantity: parsed.data.quantity,
    category: parsed.data.category,
    purchased: false,
    purchased_at: null,
    created_at: nowIso,
    updated_at: nowIso,
  };
  store.shopping_items.unshift(item);
  await writeDemoStore(store);
  res.status(201).json(item);
});

app.patch('/api/demo/shopping/:id', async (req, res) => {
  const store = await readDemoStore();
  const idx = store.shopping_items.findIndex((i) => i.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Item not found' });
  const nowIso = new Date().toISOString();
  const current = store.shopping_items[idx];
  const nextPurchased = typeof req.body.purchased === 'boolean' ? req.body.purchased : current.purchased;
  store.shopping_items[idx] = {
    ...current,
    ...(typeof req.body.name === 'string' ? { name: req.body.name.trim() } : {}),
    ...(typeof req.body.quantity === 'number' ? { quantity: Math.max(1, Math.min(999, req.body.quantity)) } : {}),
    ...(typeof req.body.category === 'string' ? { category: req.body.category } : {}),
    purchased: nextPurchased,
    purchased_at: nextPurchased ? current.purchased_at ?? nowIso : null,
    updated_at: nowIso,
  };
  await writeDemoStore(store);
  res.json(store.shopping_items[idx]);
});

app.delete('/api/demo/shopping/:id', async (req, res) => {
  const store = await readDemoStore();
  store.shopping_items = store.shopping_items.filter((i) => i.id !== req.params.id);
  await writeDemoStore(store);
  res.json({ ok: true });
});

// Bills CRUD
app.post('/api/demo/bills', async (req, res) => {
  const parsed = billSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid bill.' });
  }
  const store = await readDemoStore();
  const nowIso = new Date().toISOString();
  const bill: Bill = {
    id: `bill_${crypto.randomUUID()}`,
    user_id: store.profile.id,
    title: parsed.data.title,
    category: parsed.data.category,
    amount: parsed.data.amount,
    bill_date: new Date(parsed.data.bill_date).toISOString(),
    due_date: new Date(parsed.data.due_date).toISOString(),
    paid: parsed.data.paid,
    paid_at: parsed.data.paid ? nowIso : null,
    notes: parsed.data.notes ?? null,
    created_at: nowIso,
    updated_at: nowIso,
  };
  store.bills.unshift(bill);
  await writeDemoStore(store);
  res.status(201).json(bill);
});

app.patch('/api/demo/bills/:id', async (req, res) => {
  const store = await readDemoStore();
  const idx = store.bills.findIndex((b) => b.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Bill not found' });
  const nowIso = new Date().toISOString();
  const current = store.bills[idx];
  const nextPaid = typeof req.body.paid === 'boolean' ? req.body.paid : current.paid;
  store.bills[idx] = {
    ...current,
    ...(typeof req.body.title === 'string' ? { title: req.body.title.trim() } : {}),
    ...(typeof req.body.category === 'string' ? { category: req.body.category } : {}),
    ...(typeof req.body.amount === 'number' ? { amount: req.body.amount } : {}),
    ...(typeof req.body.bill_date === 'string' ? { bill_date: new Date(req.body.bill_date).toISOString() } : {}),
    ...(typeof req.body.due_date === 'string' ? { due_date: new Date(req.body.due_date).toISOString() } : {}),
    ...(req.body.notes !== undefined ? { notes: req.body.notes } : {}),
    paid: nextPaid,
    paid_at: nextPaid ? current.paid_at ?? nowIso : null,
    updated_at: nowIso,
  };
  await writeDemoStore(store);
  res.json(store.bills[idx]);
});

app.delete('/api/demo/bills/:id', async (req, res) => {
  const store = await readDemoStore();
  store.bills = store.bills.filter((b) => b.id !== req.params.id);
  await writeDemoStore(store);
  res.json({ ok: true });
});

// AI Assistant endpoint (server-side Gemini proxy)
const aiRequestBody = aiPromptSchema.extend({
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

app.post('/api/ai/chat', async (req, res) => {
  const ip = req.ip || 'local';
  if (!allowAiRequest(ip)) {
    return res.status(429).json({ error: 'Rate limit exceeded. Please wait a moment and try again.' });
  }

  const parsed = aiRequestBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid message.' });
  }

  try {
    const result = await runGeminiAssistant(parsed.data);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'AI assistant error.';
    res.status(502).json({ error: message });
  }
});

async function delegateWebHandler(
  req: express.Request,
  res: express.Response,
  pathName: string,
  handler: (request: Request) => Promise<Response>,
  fallbackError: string,
): Promise<void> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (typeof req.headers.authorization === 'string') {
      headers.Authorization = req.headers.authorization;
    }
    const webReq = new Request(`http://localhost:${port}${pathName}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(req.body ?? {}),
    });
    const webRes = await handler(webReq);
    const data = await webRes.json();
    res.status(webRes.status).json(data);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : fallbackError });
  }
}

app.post('/api/ai/analyze-file', (req, res) =>
  delegateWebHandler(req, res, '/api/ai/analyze-file', analyzeFileHandler, 'File analysis error.'),
);

// Automation endpoints
app.post('/api/automation/reminder-created', async (req, res) => {
  if (typeof req.headers.authorization === 'string' && req.headers.authorization.startsWith('Bearer ')) {
    return delegateWebHandler(
      req,
      res,
      '/api/automation/reminder-created',
      reminderCreatedHandler,
      'Webhook dispatch failed.',
    );
  }

  const isTest = req.body?.test === true;
  const userEmail = typeof req.body?.user_email === 'string' ? req.body.user_email : undefined;
  const userName = typeof req.body?.user_name === 'string' ? req.body.user_name : undefined;
  const timezone = typeof req.body?.timezone === 'string' ? req.body.timezone : undefined;
  const makeWebhookUrl = typeof req.body?.make_webhook_url === 'string' ? req.body.make_webhook_url : undefined;
  const reminder =
    (req.body?.reminder as Reminder | undefined) ??
    (isTest
      ? {
          id: `test_${crypto.randomUUID()}`,
          user_id: 'demo_user',
          title: 'LifeLoop AI Test Email Reminder',
          description: 'Verification test triggered from Settings → Integrations.',
          remind_at: new Date(Date.now() + 5 * 60_000).toISOString(),
          recurrence: 'none',
          related_task_id: null,
          related_bill_id: null,
          status: 'upcoming',
          sent_at: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }
      : undefined);

  if (!reminder?.id || !reminder?.title) {
    return res.status(400).json({ error: 'Reminder payload required.' });
  }
  const log = await dispatchReminderWebhook(reminder, {
    userEmail,
    userName,
    timezone,
    isTest,
    makeWebhookUrl,
  });
  res.json({ dispatched: log.status === 'sent', log });
});

app.post('/api/automation/process-due', async (req, res) => {
  if (typeof req.headers.authorization === 'string' && req.headers.authorization.startsWith('Bearer ')) {
    return delegateWebHandler(
      req,
      res,
      '/api/automation/process-due',
      processDueHandler,
      'Due reminder processing failed.',
    );
  }
  const result = await processDueRemindersLocal();
  res.json(result);
});

app.listen(port, () => {
  console.log(`[LifeLoop API] Server listening on http://localhost:${port}`);
});
