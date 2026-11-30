export type AppMode = 'full' | 'local' | 'demo';

export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskFilter = 'all' | 'today' | 'upcoming' | 'pending' | 'completed';
export type TaskSort = 'due_asc' | 'priority_desc' | 'created_desc';

export type ReminderRecurrence = 'none' | 'daily' | 'weekly' | 'monthly';
export type ReminderStatus = 'upcoming' | 'due' | 'sent';

export type NotificationPrefs = {
  inApp: boolean;
  emailMake: boolean;
  dailyDigest: boolean;
  makeWebhookUrl?: string;
};

export interface AttachmentMeta {
  attachment_path?: string | null;
  attachment_name?: string | null;
  attachment_mime?: string | null;
  attachment_size?: number | null;
  attachment_url?: string | null;
}

export interface FileAttachmentRecord {
  id: string;
  user_id: string;
  entity_type: 'bill' | 'bill_report' | 'task' | 'reminder';
  file_name: string;
  mime_type: string;
  file_size: number;
  created_at: string;
  data_url?: string;
}

export interface UserProfile {
  id: string;
  email: string;
  display_name: string;
  timezone: string;
  currency: string;
  notification_prefs: NotificationPrefs;
  theme: 'light' | 'dark';
  created_at: string;
  updated_at?: string;
}

export interface Task extends AttachmentMeta {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  priority: TaskPriority;
  category: string;
  due_at: string | null;
  completed: boolean;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Reminder extends AttachmentMeta {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  remind_at: string;
  recurrence: ReminderRecurrence;
  related_task_id: string | null;
  related_bill_id: string | null;
  status: ReminderStatus;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ShoppingItem {
  id: string;
  user_id: string;
  name: string;
  quantity: number;
  category: string;
  purchased: boolean;
  purchased_at: string | null;
  created_at: string;
  updated_at: string;
}

export type BillCategory =
  | 'Housing'
  | 'Utilities'
  | 'Internet & Phone'
  | 'Cloud & Subscriptions'
  | 'Transport'
  | 'Education'
  | 'Other';

export interface Bill extends AttachmentMeta {
  id: string;
  user_id: string;
  title: string;
  category: BillCategory | string;
  amount: number;
  bill_date: string;
  due_date: string;
  paid: boolean;
  paid_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface NotificationLog {
  id: string;
  user_id: string;
  reminder_id: string | null;
  channel: 'in_app' | 'make_webhook' | 'email';
  status: 'sent' | 'failed' | 'skipped' | 'not_configured';
  message: string;
  error: string | null;
  sent_at: string;
}

export interface AIProposedAction {
  id: string;
  tool:
    | 'create_task'
    | 'complete_task'
    | 'create_reminder'
    | 'add_shopping_items'
    | 'mark_shopping_purchased'
    | 'create_bill'
    | 'mark_bill_paid'
    | 'list_pending_tasks'
    | 'list_unpaid_bills'
    | 'list_uploaded_files'
    | 'summarize_upcoming_activities';
  summary: string;
  executed: boolean;
  undone?: boolean;
  createdIds?: string[];
  entityType?: 'task' | 'reminder' | 'shopping' | 'bill';
  details?: Record<string, unknown>;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  actions?: AIProposedAction[];
  latencyMs?: number;
  modelUsed?: string;
  error?: boolean;
  retryPrompt?: string;
}

export interface IntegrationHealth {
  supabase: {
    status: 'connected' | 'not_configured' | 'error';
    mode: AppMode;
    detail: string;
  };
  gemini: {
    status: 'connected' | 'not_configured' | 'error';
    model: string;
    detail: string;
  };
  make: {
    status: 'connected' | 'not_configured' | 'error';
    detail: string;
  };
}

export interface WorkspaceExport {
  exportedAt: string;
  mode: AppMode;
  profile: UserProfile;
  tasks: Task[];
  reminders: Reminder[];
  shopping_items: ShoppingItem[];
  bills: Bill[];
  notification_log: NotificationLog[];
  file_attachments?: FileAttachmentRecord[];
}

export interface FileAnalysisResult {
  fileName: string;
  mimeType: string;
  extractedText: string;
  summary: string;
  documentType: 'bill' | 'receipt' | 'statement' | 'task' | 'note' | 'other';
  vendor?: string | null;
  currency?: string | null;
  paymentStatus?: 'paid' | 'unpaid' | 'unknown';
  referenceNumber?: string | null;
  suggestedTitle?: string | null;
  suggestedCategory?: string | null;
  suggestedAmount?: number | null;
  suggestedBillDate?: string | null;
  suggestedDueDate?: string | null;
  lineItems?: Array<{ label: string; amount?: number | null }>;
  actionItems?: Array<{
    title: string;
    kind: 'task' | 'reminder' | 'bill';
    dueDate?: string | null;
    priority?: 'low' | 'medium' | 'high';
  }>;
  keyPoints: string[];
  source: 'ai' | 'local';
}
