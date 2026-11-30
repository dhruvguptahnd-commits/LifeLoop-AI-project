import { createId } from '@/lib/utils';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { getLocalTimezone } from '@/utils/dateUtils';
import {
  buildLocalHeuristicAnalysis,
  compressImageForAnalysis,
  extractTextFromFile,
  inferMimeType,
} from '@/utils/fileExtractor';
import type {
  AIProposedAction,
  AppMode,
  AttachmentMeta,
  Bill,
  ChatMessage,
  FileAnalysisResult,
  FileAttachmentRecord,
  IntegrationHealth,
  NotificationLog,
  Reminder,
  ReminderRecurrence,
  ShoppingItem,
  Task,
  TaskPriority,
  UserProfile,
  WorkspaceExport,
} from '@/types';

const LOCAL_STORAGE_KEY = 'lifeloop_demo_workspace_v1';
const CHAT_STORAGE_KEY = 'lifeloop_chat_history_v1';

export interface WorkspaceData {
  profile: UserProfile;
  tasks: Task[];
  reminders: Reminder[];
  shopping_items: ShoppingItem[];
  bills: Bill[];
  notification_log: NotificationLog[];
  file_attachments: FileAttachmentRecord[];
}

// --- Live Supabase Row Mappers (reconciles DB columns with UI types) ---
interface DbTaskRow extends AttachmentMeta {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  priority: TaskPriority;
  category?: string | null;
  due_at: string | null;
  status: 'pending' | 'completed';
  completed_at?: string | null;
  created_at: string;
  updated_at?: string;
}

interface DbShoppingRow {
  id: string;
  user_id: string;
  name: string;
  quantity: number;
  category?: string | null;
  is_purchased: boolean;
  purchased_at?: string | null;
  created_at: string;
  updated_at?: string;
}

interface DbBillRow extends AttachmentMeta {
  id: string;
  user_id: string;
  title: string;
  category: string;
  amount: number | string;
  bill_date?: string | null;
  due_date: string | null;
  is_paid: boolean;
  paid_at?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at?: string;
}

function toIsoDateOrTimestamp(val: string | null | undefined, fallback: string): string {
  if (!val) return fallback;
  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return `${val}T12:00:00.000Z`;
  return val;
}

function toPgDate(val: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  return d.toISOString().slice(0, 10);
}

function mapDbTask(row: DbTaskRow): Task {
  return {
    id: row.id,
    user_id: row.user_id,
    title: row.title,
    description: row.description ?? null,
    priority: row.priority,
    category: row.category || 'Personal',
    due_at: row.due_at ?? null,
    completed: row.status === 'completed',
    completed_at: row.completed_at ?? null,
    attachment_path: row.attachment_path ?? null,
    attachment_name: row.attachment_name ?? null,
    attachment_mime: row.attachment_mime ?? null,
    attachment_size: row.attachment_size ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at || row.created_at,
  };
}

function mapDbShopping(row: DbShoppingRow): ShoppingItem {
  return {
    id: row.id,
    user_id: row.user_id,
    name: row.name,
    quantity: Number(row.quantity) || 1,
    category: row.category || 'Groceries',
    purchased: Boolean(row.is_purchased),
    purchased_at: row.purchased_at ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at || row.created_at,
  };
}

function mapDbBill(row: DbBillRow): Bill {
  const dueIso = toIsoDateOrTimestamp(row.due_date, row.created_at);
  const billIso = toIsoDateOrTimestamp(row.bill_date, dueIso);
  return {
    id: row.id,
    user_id: row.user_id,
    title: row.title,
    category: row.category || 'Other',
    amount: Number(row.amount || 0),
    bill_date: billIso,
    due_date: dueIso,
    paid: Boolean(row.is_paid),
    paid_at: row.paid_at ?? null,
    notes: row.notes ?? null,
    attachment_path: row.attachment_path ?? null,
    attachment_name: row.attachment_name ?? null,
    attachment_mime: row.attachment_mime ?? null,
    attachment_size: row.attachment_size ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at || row.created_at,
  };
}

function getDefaultDemoWorkspace(): WorkspaceData {
  const now = Date.now();
  const hour = 3600 * 1000;
  const day = 24 * hour;
  const userId = 'demo-user-alex-chen';
  return {
    profile: {
      id: userId,
      email: 'alex.chen@lifeloop.demo',
      display_name: 'Alex Chen',
      timezone: getLocalTimezone(),
      currency: 'USD',
      theme: 'light',
      notification_prefs: { inApp: true, emailMake: false, dailyDigest: true },
      created_at: new Date(now - 14 * day).toISOString(),
    },
    tasks: [
      {
        id: 'task_demo_1',
        user_id: userId,
        title: '[Sample] Finalize LifeLoop AI exhibition slides',
        description: 'Review system architecture slide and test live Gemini function calling.',
        priority: 'high',
        category: 'Exhibition',
        due_at: new Date(now + 2 * hour).toISOString(),
        completed: false,
        completed_at: null,
        created_at: new Date(now - day).toISOString(),
        updated_at: new Date(now - hour).toISOString(),
      },
    ],
    reminders: [],
    shopping_items: [],
    bills: [],
    notification_log: [],
    file_attachments: [],
  };
}

function readLocalFallback(): WorkspaceData {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as WorkspaceData;
  } catch {
    // ignore storage errors
  }
  const initial = getDefaultDemoWorkspace();
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(initial));
  } catch {
    // ignore
  }
  return initial;
}

function writeLocalFallback(data: WorkspaceData): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

async function apiJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
  });
  const contentType = res.headers.get('content-type') ?? '';
  if (!res.ok) {
    const payload = contentType.includes('application/json') ? await res.json().catch(() => ({})) : {};
    throw new Error((payload as { error?: string }).error || `Request failed (${res.status})`);
  }
  if (!contentType.includes('application/json')) {
    throw new Error(`Unexpected response format (${res.status})`);
  }
  return (await res.json()) as T;
}

export function getAppMode(): AppMode {
  return isSupabaseConfigured ? 'full' : 'demo';
}

export async function fetchIntegrationHealth(): Promise<IntegrationHealth> {
  try {
    return await apiJson<IntegrationHealth>('/api/health');
  } catch {
    const isLocalHost =
      typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname);
    return {
      supabase: isSupabaseConfigured
        ? { status: 'connected', mode: 'full', detail: 'Supabase client configured' }
        : {
            status: 'not_configured',
            mode: 'demo',
            detail: isLocalHost
              ? 'Running in browser-persisted Demo Mode (local API proxy offline)'
              : 'Running in browser-persisted Demo Mode',
          },
      gemini: isSupabaseConfigured
        ? {
            status: 'not_configured',
            model: 'gemini-3.5-flash',
            detail: 'Uses Supabase Edge Function (set GEMINI_API_KEY in Vercel for fallback)',
          }
        : {
            status: 'error',
            model: 'gemini-3.5-flash',
            detail: isLocalHost
              ? 'Local AI proxy server unreachable on port 8787'
              : 'AI API endpoint unreachable',
          },
      make: {
        status: 'not_configured',
        detail: 'Make.com webhook not configured',
      },
    };
  }
}

export async function fetchWorkspace(userId?: string): Promise<WorkspaceData> {
  if (isSupabaseConfigured && supabase && userId) {
    const [profileRes, tasksRes, remRes, shopRes, billsRes, logsRes, filesRes, authRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
      supabase.from('tasks').select('*').order('created_at', { ascending: false }),
      supabase.from('reminders').select('*').order('remind_at', { ascending: true }),
      supabase.from('shopping_items').select('*').order('created_at', { ascending: false }),
      supabase.from('bills').select('*').order('due_date', { ascending: true }),
      supabase.from('notification_log').select('*').order('sent_at', { ascending: false }).limit(50),
      supabase
        .from('file_attachments')
        .select('id, user_id, entity_type, file_name, mime_type, file_size, created_at')
        .order('created_at', { ascending: false })
        .limit(100),
      supabase.auth.getUser(),
    ]);

    if (tasksRes.error) throw new Error(tasksRes.error.message);
    if (shopRes.error) throw new Error(shopRes.error.message);
    if (billsRes.error) throw new Error(billsRes.error.message);

    const authUser = authRes.data.user;
    const rawProfile = profileRes.data as Partial<UserProfile> | null;
    const profile: UserProfile = {
      id: userId,
      email: authUser?.email ?? '',
      display_name:
        rawProfile?.display_name ||
        (authUser?.user_metadata?.display_name as string | undefined) ||
        authUser?.email?.split('@')[0] ||
        'LifeLoop User',
      timezone: rawProfile?.timezone || getLocalTimezone(),
      currency: rawProfile?.currency || 'USD',
      theme: rawProfile?.theme === 'dark' ? 'dark' : 'light',
      notification_prefs: rawProfile?.notification_prefs ?? {
        inApp: true,
        emailMake: true,
        dailyDigest: false,
      },
      created_at: rawProfile?.created_at || new Date().toISOString(),
      updated_at: rawProfile?.updated_at,
    };

    return {
      profile,
      tasks: ((tasksRes.data ?? []) as DbTaskRow[]).map(mapDbTask),
      reminders: (remRes.data ?? []) as Reminder[],
      shopping_items: ((shopRes.data ?? []) as DbShoppingRow[]).map(mapDbShopping),
      bills: ((billsRes.data ?? []) as DbBillRow[]).map(mapDbBill),
      notification_log: (logsRes.data ?? []) as NotificationLog[],
      file_attachments: (filesRes.data ?? []) as FileAttachmentRecord[],
    };
  }

  try {
    const remote = await apiJson<WorkspaceData>('/api/demo/workspace');
    writeLocalFallback(remote);
    return remote;
  } catch {
    return readLocalFallback();
  }
}

export async function updateUserProfile(
  userId: string,
  updates: Pick<UserProfile, 'display_name' | 'timezone' | 'currency' | 'theme' | 'notification_prefs'>,
): Promise<UserProfile> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('profiles')
      .upsert({ id: userId, ...updates }, { onConflict: 'id' })
      .select()
      .single();
    if (error) throw new Error(error.message);
    const { data: authData } = await supabase.auth.getUser();
    return {
      ...(data as UserProfile),
      email: authData.user?.email ?? '',
    };
  }

  try {
    return await apiJson<UserProfile>('/api/demo/profile', {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
  } catch {
    const local = readLocalFallback();
    local.profile = { ...local.profile, ...updates };
    writeLocalFallback(local);
    return local.profile;
  }
}

// --- Tasks ---
function pickAttachmentDbFields(meta?: AttachmentMeta) {
  return {
    attachment_path: meta?.attachment_path ?? null,
    attachment_name: meta?.attachment_name ?? null,
    attachment_mime: meta?.attachment_mime ?? null,
    attachment_size: meta?.attachment_size ?? null,
  };
}

export async function createTask(
  userId: string,
  input: {
    title: string;
    description?: string | null;
    priority: TaskPriority;
    category: string;
    due_at?: string | null;
  } & AttachmentMeta,
): Promise<Task> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('tasks')
      .insert({
        user_id: userId,
        title: input.title,
        description: input.description ?? null,
        priority: input.priority,
        category: input.category || 'Personal',
        due_at: input.due_at ?? null,
        status: 'pending',
        ...pickAttachmentDbFields(input),
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return mapDbTask(data as DbTaskRow);
  }

  try {
    return await apiJson<Task>('/api/demo/tasks', { method: 'POST', body: JSON.stringify(input) });
  } catch {
    const local = readLocalFallback();
    const nowIso = new Date().toISOString();
    const task: Task = {
      id: createId('task'),
      user_id: userId,
      title: input.title,
      description: input.description ?? null,
      priority: input.priority,
      category: input.category,
      due_at: input.due_at ?? null,
      completed: false,
      completed_at: null,
      ...pickAttachmentDbFields(input),
      attachment_url: input.attachment_url ?? null,
      created_at: nowIso,
      updated_at: nowIso,
    };
    local.tasks.unshift(task);
    writeLocalFallback(local);
    return task;
  }
}

export async function updateTask(
  taskId: string,
  patch: Partial<
    Pick<
      Task,
      | 'title'
      | 'description'
      | 'priority'
      | 'category'
      | 'due_at'
      | 'completed'
      | 'attachment_path'
      | 'attachment_name'
      | 'attachment_mime'
      | 'attachment_size'
      | 'attachment_url'
    >
  >,
): Promise<Task> {
  if (isSupabaseConfigured && supabase) {
    const payload: Record<string, unknown> = {};
    if (patch.title !== undefined) payload.title = patch.title;
    if (patch.description !== undefined) payload.description = patch.description;
    if (patch.priority !== undefined) payload.priority = patch.priority;
    if (patch.category !== undefined) payload.category = patch.category;
    if (patch.due_at !== undefined) payload.due_at = patch.due_at;
    if (patch.attachment_path !== undefined) payload.attachment_path = patch.attachment_path;
    if (patch.attachment_name !== undefined) payload.attachment_name = patch.attachment_name;
    if (patch.attachment_mime !== undefined) payload.attachment_mime = patch.attachment_mime;
    if (patch.attachment_size !== undefined) payload.attachment_size = patch.attachment_size;
    if (typeof patch.completed === 'boolean') {
      payload.status = patch.completed ? 'completed' : 'pending';
      payload.completed_at = patch.completed ? new Date().toISOString() : null;
    }

    const { data, error } = await supabase.from('tasks').update(payload).eq('id', taskId).select().single();
    if (error) throw new Error(error.message);
    return mapDbTask(data as DbTaskRow);
  }

  try {
    return await apiJson<Task>(`/api/demo/tasks/${encodeURIComponent(taskId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  } catch {
    const local = readLocalFallback();
    const idx = local.tasks.findIndex((t) => t.id === taskId);
    if (idx === -1) throw new Error('Task not found');
    const nowIso = new Date().toISOString();
    const nextCompleted = typeof patch.completed === 'boolean' ? patch.completed : local.tasks[idx].completed;
    local.tasks[idx] = {
      ...local.tasks[idx],
      ...patch,
      completed: nextCompleted,
      completed_at: nextCompleted ? local.tasks[idx].completed_at ?? nowIso : null,
      updated_at: nowIso,
    };
    writeLocalFallback(local);
    return local.tasks[idx];
  }
}

export async function deleteTask(taskId: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('tasks').delete().eq('id', taskId);
    if (error) throw new Error(error.message);
    return;
  }
  try {
    await apiJson(`/api/demo/tasks/${encodeURIComponent(taskId)}`, { method: 'DELETE' });
  } catch {
    const local = readLocalFallback();
    local.tasks = local.tasks.filter((t) => t.id !== taskId);
    writeLocalFallback(local);
  }
}

// --- Reminders ---
async function getSupabaseRequestContext(): Promise<{
  headers: Record<string, string>;
  hasSession: boolean;
  userEmail?: string;
  userName?: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return { headers: {}, hasSession: false };
  }
  const [{ data: sessionData }, { data: authData }] = await Promise.all([
    supabase.auth.getSession(),
    supabase.auth.getUser(),
  ]);
  const token = sessionData.session?.access_token;
  const authUser = authData.user;
  const meta = authUser?.user_metadata as
    | { display_name?: string; full_name?: string; name?: string }
    | undefined;
  const userName = meta?.display_name || meta?.full_name || meta?.name || undefined;
  return {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    hasSession: Boolean(token),
    userEmail: authUser?.email ?? undefined,
    userName,
  };
}

export async function createReminder(
  userId: string,
  input: {
    title: string;
    description?: string | null;
    remind_at: string;
    recurrence: ReminderRecurrence;
    related_task_id?: string | null;
    related_bill_id?: string | null;
  } & AttachmentMeta,
): Promise<{ reminder: Reminder; log?: NotificationLog }> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('reminders')
      .insert({
        user_id: userId,
        title: input.title,
        description: input.description ?? null,
        remind_at: input.remind_at,
        recurrence: input.recurrence,
        related_task_id: input.related_task_id ?? null,
        related_bill_id: input.related_bill_id ?? null,
        status: 'upcoming',
        ...pickAttachmentDbFields(input),
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    const reminder = data as Reminder;
    try {
      const ctx = await getSupabaseRequestContext();
      const { log } = await apiJson<{ log: NotificationLog }>('/api/automation/reminder-created', {
        method: 'POST',
        headers: ctx.headers,
        body: JSON.stringify({
          reminder,
          user_email: ctx.userEmail,
          user_name: ctx.userName,
          timezone: getLocalTimezone(),
        }),
      });
      return { reminder, log };
    } catch (webhookErr) {
      const detail = webhookErr instanceof Error ? webhookErr.message : 'Email automation request failed';
      return {
        reminder,
        log: {
          id: createId('log'),
          user_id: userId,
          reminder_id: reminder.id,
          channel: 'make_webhook',
          status: 'failed',
          message: `Reminder saved, but email automation request failed: ${detail}`,
          error: detail,
          sent_at: new Date().toISOString(),
        },
      };
    }
  }

  try {
    return await apiJson<{ reminder: Reminder; log?: NotificationLog }>('/api/demo/reminders', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  } catch {
    const local = readLocalFallback();
    const nowIso = new Date().toISOString();
    const reminder: Reminder = {
      id: createId('rem'),
      user_id: userId,
      title: input.title,
      description: input.description ?? null,
      remind_at: input.remind_at,
      recurrence: input.recurrence,
      related_task_id: input.related_task_id ?? null,
      related_bill_id: input.related_bill_id ?? null,
      status: 'upcoming',
      sent_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    };
    local.reminders.unshift(reminder);
    writeLocalFallback(local);
    return { reminder };
  }
}

export async function deleteReminder(reminderId: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('reminders').delete().eq('id', reminderId);
    if (error) throw new Error(error.message);
    return;
  }
  try {
    await apiJson(`/api/demo/reminders/${encodeURIComponent(reminderId)}`, { method: 'DELETE' });
  } catch {
    const local = readLocalFallback();
    local.reminders = local.reminders.filter((r) => r.id !== reminderId);
    writeLocalFallback(local);
  }
}

export async function processDueReminders(): Promise<{ processed: number; notifications: NotificationLog[] }> {
  if (isSupabaseConfigured && supabase) {
    const ctx = await getSupabaseRequestContext();
    if (ctx.hasSession) {
      try {
        return await apiJson<{ processed: number; notifications: NotificationLog[] }>('/api/automation/process-due', {
          method: 'POST',
          headers: ctx.headers,
          body: JSON.stringify({
            user_email: ctx.userEmail,
            user_name: ctx.userName,
            timezone: getLocalTimezone(),
          }),
        });
      } catch {
        // Fall back to DB RPC only if API automation route is unavailable
      }
    }
    const { data, error } = await supabase.rpc('process_due_reminders_in_app');
    if (error) return { processed: 0, notifications: [] };
    return { processed: Number(data ?? 0), notifications: [] };
  }
  try {
    return await apiJson<{ processed: number; notifications: NotificationLog[] }>('/api/automation/process-due', {
      method: 'POST',
    });
  } catch {
    return { processed: 0, notifications: [] };
  }
}

export async function sendReminderEmailNow(reminder: Reminder): Promise<{ dispatched: boolean; log: NotificationLog }> {
  const ctx = await getSupabaseRequestContext();
  const dueTime = new Date(reminder.remind_at).getTime();
  const event = !Number.isNaN(dueTime) && dueTime <= Date.now() ? 'reminder.due' : 'reminder.created';
  const result = await apiJson<{ dispatched?: boolean; log: NotificationLog }>('/api/automation/reminder-created', {
    method: 'POST',
    headers: ctx.headers,
    body: JSON.stringify({
      reminder,
      event,
      user_email: ctx.userEmail,
      user_name: ctx.userName,
      timezone: getLocalTimezone(),
    }),
  });
  return {
    dispatched: Boolean(result.dispatched ?? result.log?.status === 'sent'),
    log: result.log,
  };
}

export async function sendTestMakeEmail(params?: {
  userEmail?: string;
  userName?: string;
  timezone?: string;
  makeWebhookUrl?: string;
}): Promise<{ dispatched: boolean; log: NotificationLog }> {
  const ctx = await getSupabaseRequestContext();
  const userEmail = params?.userEmail || ctx.userEmail;
  const userName = params?.userName || ctx.userName;

  return await apiJson<{ dispatched: boolean; log: NotificationLog }>('/api/automation/reminder-created', {
    method: 'POST',
    headers: ctx.headers,
    body: JSON.stringify({
      test: true,
      user_email: userEmail,
      user_name: userName,
      timezone: params?.timezone || getLocalTimezone(),
      make_webhook_url: params?.makeWebhookUrl?.trim() || undefined,
    }),
  });
}

// --- Shopping List ---
export async function createShoppingItem(
  userId: string,
  input: { name: string; quantity: number; category: string },
): Promise<ShoppingItem> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('shopping_items')
      .insert({
        user_id: userId,
        name: input.name,
        quantity: input.quantity,
        category: input.category || 'Groceries',
        is_purchased: false,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return mapDbShopping(data as DbShoppingRow);
  }

  try {
    return await apiJson<ShoppingItem>('/api/demo/shopping', { method: 'POST', body: JSON.stringify(input) });
  } catch {
    const local = readLocalFallback();
    const nowIso = new Date().toISOString();
    const item: ShoppingItem = {
      id: createId('shop'),
      user_id: userId,
      name: input.name,
      quantity: input.quantity,
      category: input.category,
      purchased: false,
      purchased_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    };
    local.shopping_items.unshift(item);
    writeLocalFallback(local);
    return item;
  }
}

export async function updateShoppingItem(
  itemId: string,
  patch: Partial<Pick<ShoppingItem, 'name' | 'quantity' | 'category' | 'purchased'>>,
): Promise<ShoppingItem> {
  if (isSupabaseConfigured && supabase) {
    const payload: Record<string, unknown> = {};
    if (patch.name !== undefined) payload.name = patch.name;
    if (patch.quantity !== undefined) payload.quantity = patch.quantity;
    if (patch.category !== undefined) payload.category = patch.category;
    if (typeof patch.purchased === 'boolean') {
      payload.is_purchased = patch.purchased;
      payload.purchased_at = patch.purchased ? new Date().toISOString() : null;
    }

    const { data, error } = await supabase
      .from('shopping_items')
      .update(payload)
      .eq('id', itemId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return mapDbShopping(data as DbShoppingRow);
  }

  try {
    return await apiJson<ShoppingItem>(`/api/demo/shopping/${encodeURIComponent(itemId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  } catch {
    const local = readLocalFallback();
    const idx = local.shopping_items.findIndex((i) => i.id === itemId);
    if (idx === -1) throw new Error('Shopping item not found');
    const nowIso = new Date().toISOString();
    const nextPurchased =
      typeof patch.purchased === 'boolean' ? patch.purchased : local.shopping_items[idx].purchased;
    local.shopping_items[idx] = {
      ...local.shopping_items[idx],
      ...patch,
      purchased: nextPurchased,
      purchased_at: nextPurchased ? local.shopping_items[idx].purchased_at ?? nowIso : null,
      updated_at: nowIso,
    };
    writeLocalFallback(local);
    return local.shopping_items[idx];
  }
}

export async function deleteShoppingItem(itemId: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('shopping_items').delete().eq('id', itemId);
    if (error) throw new Error(error.message);
    return;
  }
  try {
    await apiJson(`/api/demo/shopping/${encodeURIComponent(itemId)}`, { method: 'DELETE' });
  } catch {
    const local = readLocalFallback();
    local.shopping_items = local.shopping_items.filter((i) => i.id !== itemId);
    writeLocalFallback(local);
  }
}

// --- Bills & Expenses ---
export async function createBill(
  userId: string,
  input: {
    title: string;
    category: string;
    amount: number;
    bill_date: string;
    due_date: string;
    paid: boolean;
    notes?: string | null;
  } & AttachmentMeta,
): Promise<Bill> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('bills')
      .insert({
        user_id: userId,
        title: input.title,
        category: input.category,
        amount: input.amount,
        bill_date: toPgDate(input.bill_date),
        due_date: toPgDate(input.due_date),
        is_paid: input.paid,
        paid_at: input.paid ? new Date().toISOString() : null,
        notes: input.notes ?? null,
        ...pickAttachmentDbFields(input),
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return mapDbBill(data as DbBillRow);
  }

  try {
    return await apiJson<Bill>('/api/demo/bills', { method: 'POST', body: JSON.stringify(input) });
  } catch {
    const local = readLocalFallback();
    const nowIso = new Date().toISOString();
    const bill: Bill = {
      id: createId('bill'),
      user_id: userId,
      title: input.title,
      category: input.category,
      amount: input.amount,
      bill_date: input.bill_date,
      due_date: input.due_date,
      paid: input.paid,
      paid_at: input.paid ? nowIso : null,
      notes: input.notes ?? null,
      ...pickAttachmentDbFields(input),
      attachment_url: input.attachment_url ?? null,
      created_at: nowIso,
      updated_at: nowIso,
    };
    local.bills.unshift(bill);
    writeLocalFallback(local);
    return bill;
  }
}

export async function updateBill(
  billId: string,
  patch: Partial<
    Pick<
      Bill,
      | 'title'
      | 'category'
      | 'amount'
      | 'bill_date'
      | 'due_date'
      | 'paid'
      | 'notes'
      | 'attachment_path'
      | 'attachment_name'
      | 'attachment_mime'
      | 'attachment_size'
      | 'attachment_url'
    >
  >,
): Promise<Bill> {
  if (isSupabaseConfigured && supabase) {
    const payload: Record<string, unknown> = {};
    if (patch.title !== undefined) payload.title = patch.title;
    if (patch.category !== undefined) payload.category = patch.category;
    if (patch.amount !== undefined) payload.amount = patch.amount;
    if (patch.bill_date !== undefined) payload.bill_date = toPgDate(patch.bill_date);
    if (patch.due_date !== undefined) payload.due_date = toPgDate(patch.due_date);
    if (patch.notes !== undefined) payload.notes = patch.notes;
    if (patch.attachment_path !== undefined) payload.attachment_path = patch.attachment_path;
    if (patch.attachment_name !== undefined) payload.attachment_name = patch.attachment_name;
    if (patch.attachment_mime !== undefined) payload.attachment_mime = patch.attachment_mime;
    if (patch.attachment_size !== undefined) payload.attachment_size = patch.attachment_size;
    if (typeof patch.paid === 'boolean') {
      payload.is_paid = patch.paid;
      payload.paid_at = patch.paid ? new Date().toISOString() : null;
    }

    const { data, error } = await supabase.from('bills').update(payload).eq('id', billId).select().single();
    if (error) throw new Error(error.message);
    return mapDbBill(data as DbBillRow);
  }

  try {
    return await apiJson<Bill>(`/api/demo/bills/${encodeURIComponent(billId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  } catch {
    const local = readLocalFallback();
    const idx = local.bills.findIndex((b) => b.id === billId);
    if (idx === -1) throw new Error('Bill not found');
    const nowIso = new Date().toISOString();
    const nextPaid = typeof patch.paid === 'boolean' ? patch.paid : local.bills[idx].paid;
    local.bills[idx] = {
      ...local.bills[idx],
      ...patch,
      paid: nextPaid,
      paid_at: nextPaid ? local.bills[idx].paid_at ?? nowIso : null,
      updated_at: nowIso,
    };
    writeLocalFallback(local);
    return local.bills[idx];
  }
}

export async function deleteBill(billId: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('bills').delete().eq('id', billId);
    if (error) throw new Error(error.message);
    return;
  }
  try {
    await apiJson(`/api/demo/bills/${encodeURIComponent(billId)}`, { method: 'DELETE' });
  } catch {
    const local = readLocalFallback();
    local.bills = local.bills.filter((b) => b.id !== billId);
    writeLocalFallback(local);
  }
}

// --- AI Assistant ---
export async function sendAssistantMessage(params: {
  message: string;
  timezone: string;
  mode?: 'fast' | 'deep';
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
}): Promise<{ reply: string; actions: AIProposedAction[]; latencyMs?: number; modelUsed?: string }> {
  if (isSupabaseConfigured && supabase) {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (token) {
      try {
        return await apiJson<{
          reply: string;
          actions: AIProposedAction[];
          latencyMs?: number;
          modelUsed?: string;
        }>('/api/ai/chat', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: JSON.stringify(params),
        });
      } catch (proxyError) {
        const { data, error } = await supabase.functions.invoke<{ reply: string; actions: AIProposedAction[] }>(
          'ai-assistant',
          { body: { message: params.message, history: params.history } },
        );
        if (!error && data) {
          return data;
        }
        const edgeMsg = error?.message;
        const proxyMsg = proxyError instanceof Error ? proxyError.message : '';
        throw new Error(
          edgeMsg && proxyMsg && edgeMsg !== proxyMsg
            ? `${proxyMsg} (Edge Function error: ${edgeMsg})`
            : proxyMsg || edgeMsg || 'AI Assistant unavailable.',
        );
      }
    }

    const { data, error } = await supabase.functions.invoke<{ reply: string; actions: AIProposedAction[] }>(
      'ai-assistant',
      { body: { message: params.message, history: params.history } },
    );
    if (!error && data) {
      return data;
    }

    throw new Error(error?.message || 'AI Assistant unavailable.');
  }

  return await apiJson<{
    reply: string;
    actions: AIProposedAction[];
    latencyMs?: number;
    modelUsed?: string;
  }>('/api/ai/chat', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function undoAssistantAction(action: AIProposedAction): Promise<void> {
  if (!action.createdIds?.length || !action.entityType) return;
  for (const id of action.createdIds) {
    if (action.entityType === 'task') await deleteTask(id);
    if (action.entityType === 'reminder') await deleteReminder(id);
    if (action.entityType === 'shopping') await deleteShoppingItem(id);
    if (action.entityType === 'bill') await deleteBill(id);
  }
}

export function loadChatHistory(): ChatMessage[] {
  try {
    const raw = localStorage.getItem(CHAT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ChatMessage[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return [
    {
      id: 'msg_welcome',
      role: 'assistant',
      content:
        "Hello! I'm your LifeLoop AI assistant. I can help organize your day, manage tasks, add shopping items and keep track of reminders. What would you like to do?",
      timestamp: new Date().toISOString(),
    },
  ];
}

export function saveChatHistory(messages: ChatMessage[]): void {
  try {
    localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-50)));
  } catch {
    // ignore
  }
}

// --- File Attachments (Bill Reports, Receipts, Task & Reminder Files) ---
const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB

function readFileAsBase64(file: File): Promise<{ base64: string; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const commaIdx = dataUrl.indexOf(',');
      const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      resolve({ base64, dataUrl });
    };
    reader.readAsDataURL(file);
  });
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'application/octet-stream' });
}

export async function uploadAttachment(
  userId: string,
  entityType: 'bill' | 'bill_report' | 'task' | 'reminder',
  file: File,
): Promise<AttachmentMeta & { record: FileAttachmentRecord }> {
  if (file.size <= 0) throw new Error('Selected file is empty.');
  if (file.size > MAX_ATTACHMENT_BYTES) {
    throw new Error('File must be 5 MB or smaller.');
  }

  const mime = file.type || 'application/octet-stream';
  const { base64, dataUrl } = await readFileAsBase64(file);

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('file_attachments')
      .insert({
        user_id: userId,
        entity_type: entityType,
        file_name: file.name,
        mime_type: mime,
        file_size: file.size,
        data_base64: base64,
      })
      .select('id, user_id, entity_type, file_name, mime_type, file_size, created_at')
      .single();

    if (error) throw new Error(error.message);
    const rec = data as FileAttachmentRecord;
    return {
      attachment_path: `db://${rec.id}`,
      attachment_name: rec.file_name,
      attachment_mime: rec.mime_type,
      attachment_size: rec.file_size,
      record: rec,
    };
  }

  const local = readLocalFallback();
  const id = createId('file');
  const rec: FileAttachmentRecord = {
    id,
    user_id: userId,
    entity_type: entityType,
    file_name: file.name,
    mime_type: mime,
    file_size: file.size,
    created_at: new Date().toISOString(),
    data_url: dataUrl,
  };
  local.file_attachments = [rec, ...(local.file_attachments ?? [])].slice(0, 50);
  writeLocalFallback(local);
  return {
    attachment_path: `demo://${id}`,
    attachment_name: rec.file_name,
    attachment_mime: rec.mime_type,
    attachment_size: rec.file_size,
    attachment_url: dataUrl,
    record: rec,
  };
}

async function fetchAttachmentBlob(meta: AttachmentMeta): Promise<{ blob: Blob; fileName: string; mimeType: string }> {
  const fileName = meta.attachment_name || 'attachment';
  const fallbackMime = inferMimeType(fileName, meta.attachment_mime);

  if (meta.attachment_url?.startsWith('data:')) {
    const [header, b64] = meta.attachment_url.split(',');
    const mime = inferMimeType(fileName, header?.match(/data:([^;]+)/)?.[1] || fallbackMime);
    return { blob: base64ToBlob(b64 ?? '', mime), fileName, mimeType: mime };
  }

  if (meta.attachment_path?.startsWith('demo://')) {
    const id = meta.attachment_path.slice('demo://'.length);
    const local = readLocalFallback();
    const found = (local.file_attachments ?? []).find((f) => f.id === id);
    if (!found?.data_url) throw new Error('File content is no longer in local browser storage.');
    const [header, b64] = found.data_url.split(',');
    const mime = inferMimeType(found.file_name, header?.match(/data:([^;]+)/)?.[1] || found.mime_type);
    return { blob: base64ToBlob(b64 ?? '', mime), fileName: found.file_name, mimeType: mime };
  }

  if (meta.attachment_path?.startsWith('db://') && isSupabaseConfigured && supabase) {
    const id = meta.attachment_path.slice('db://'.length);
    const { data, error } = await supabase
      .from('file_attachments')
      .select('file_name, mime_type, data_base64')
      .eq('id', id)
      .single();
    if (error || !data) throw new Error(error?.message || 'File not found.');
    const row = data as { file_name: string; mime_type: string; data_base64: string };
    const mime = inferMimeType(row.file_name, row.mime_type);
    return { blob: base64ToBlob(row.data_base64, mime), fileName: row.file_name, mimeType: mime };
  }

  throw new Error('No downloadable file attached.');
}

export async function resolveAttachmentPreview(meta: AttachmentMeta): Promise<{
  url: string;
  fileName: string;
  mimeType: string;
  textContent?: string;
}> {
  const { blob, fileName, mimeType } = await fetchAttachmentBlob(meta);
  const url = URL.createObjectURL(blob);
  let textContent: string | undefined;
  if (mimeType.startsWith('text/') || mimeType === 'application/json') {
    textContent = await blob.text().catch(() => undefined);
  }
  return { url, fileName, mimeType, textContent };
}

export async function openAttachment(meta: AttachmentMeta, forceDownload = false): Promise<void> {
  const { blob, fileName, mimeType } = await fetchAttachmentBlob(meta);
  const objectUrl = URL.createObjectURL(blob);
  const inlinePreview =
    !forceDownload && (mimeType.startsWith('image/') || mimeType === 'application/pdf' || mimeType.startsWith('text/'));
  if (inlinePreview) {
    const opened = window.open(objectUrl, '_blank', 'noopener,noreferrer');
    if (opened) {
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
      return;
    }
  }
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName || 'attachment';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
}

export async function deleteAttachmentRecord(attachmentPath?: string | null): Promise<void> {
  if (!attachmentPath) return;
  if (attachmentPath.startsWith('db://') && isSupabaseConfigured && supabase) {
    const id = attachmentPath.slice('db://'.length);
    const { error } = await supabase.from('file_attachments').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return;
  }
  if (attachmentPath.startsWith('demo://')) {
    const id = attachmentPath.slice('demo://'.length);
    const local = readLocalFallback();
    local.file_attachments = (local.file_attachments ?? []).filter((f) => f.id !== id);
    writeLocalFallback(local);
  }
}

async function runFileAnalysisRequest(
  fileName: string,
  mimeType: string,
  extractedText: string,
  imageBase64?: string,
): Promise<FileAnalysisResult> {
  try {
    const res = await fetch('/api/ai/analyze-file', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName,
        mimeType,
        extractedText,
        imageBase64,
      }),
    });
    if (res.ok) {
      const json = (await res.json()) as { ok?: boolean; analysis?: FileAnalysisResult };
      if (json.ok && json.analysis) {
        return json.analysis;
      }
    }
  } catch {
    // Fall back to deterministic local extraction analysis
  }
  return buildLocalHeuristicAnalysis(fileName, mimeType, extractedText);
}

export async function analyzeUploadedFile(file: File): Promise<FileAnalysisResult> {
  const mimeType = inferMimeType(file.name, file.type);
  let extractedText = '';
  try {
    extractedText = await extractTextFromFile(file);
  } catch {
    extractedText = '';
  }

  let imageBase64: string | undefined;
  let effectiveMime = mimeType;
  if (mimeType.startsWith('image/')) {
    try {
      const compressed = await compressImageForAnalysis(file);
      imageBase64 = compressed.base64;
      effectiveMime = compressed.mimeType;
    } catch {
      if (file.size <= 3 * 1024 * 1024) {
        try {
          const { base64 } = await readFileAsBase64(file);
          imageBase64 = base64;
        } catch {
          imageBase64 = undefined;
        }
      }
    }
  }

  return runFileAnalysisRequest(file.name, effectiveMime, extractedText, imageBase64);
}

export async function analyzeExistingAttachment(meta: AttachmentMeta): Promise<FileAnalysisResult> {
  const fileName = meta.attachment_name || 'attachment';
  const mimeType = meta.attachment_mime || 'application/octet-stream';
  let blob: Blob | null = null;

  if (meta.attachment_url?.startsWith('data:')) {
    const [header, b64] = meta.attachment_url.split(',');
    const parsedMime = header?.match(/data:([^;]+)/)?.[1] || mimeType;
    blob = base64ToBlob(b64 ?? '', parsedMime);
  } else if (meta.attachment_path?.startsWith('demo://')) {
    const id = meta.attachment_path.slice('demo://'.length);
    const local = readLocalFallback();
    const found = (local.file_attachments ?? []).find((f) => f.id === id);
    if (!found?.data_url) throw new Error('File content is no longer in local browser storage.');
    const [header, b64] = found.data_url.split(',');
    const parsedMime = header?.match(/data:([^;]+)/)?.[1] || found.mime_type;
    blob = base64ToBlob(b64 ?? '', parsedMime);
  } else if (meta.attachment_path?.startsWith('db://') && isSupabaseConfigured && supabase) {
    const id = meta.attachment_path.slice('db://'.length);
    const { data, error } = await supabase
      .from('file_attachments')
      .select('file_name, mime_type, data_base64')
      .eq('id', id)
      .single();
    if (error || !data) throw new Error(error?.message || 'File not found.');
    const row = data as { file_name: string; mime_type: string; data_base64: string };
    blob = base64ToBlob(row.data_base64, row.mime_type);
  }

  if (!blob) {
    throw new Error('No file content available to analyze.');
  }

  const file = new File([blob], fileName, { type: mimeType });
  return analyzeUploadedFile(file);
}

// --- Export & Danger Zone ---
export async function exportWorkspaceJson(userId?: string): Promise<WorkspaceExport> {
  const data = await fetchWorkspace(userId);
  return {
    exportedAt: new Date().toISOString(),
    mode: getAppMode(),
    ...data,
  };
}

export async function clearUserAccountData(userId: string, reseedSamples = false): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    await Promise.all([
      supabase.from('tasks').delete().eq('user_id', userId),
      supabase.from('reminders').delete().eq('user_id', userId),
      supabase.from('shopping_items').delete().eq('user_id', userId),
      supabase.from('bills').delete().eq('user_id', userId),
      supabase.from('notification_log').delete().eq('user_id', userId),
      supabase.from('file_attachments').delete().eq('user_id', userId),
    ]);
    return;
  }

  try {
    await apiJson('/api/demo/reset', {
      method: 'POST',
      body: JSON.stringify({ seedSamples: reseedSamples }),
    });
  } catch {
    const empty = getDefaultDemoWorkspace();
    if (!reseedSamples) {
      empty.tasks = [];
      empty.reminders = [];
      empty.shopping_items = [];
      empty.bills = [];
      empty.notification_log = [];
    }
    writeLocalFallback(empty);
  }
  localStorage.removeItem(CHAT_STORAGE_KEY);
}
