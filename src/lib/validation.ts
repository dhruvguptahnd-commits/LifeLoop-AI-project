import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
});

export const registerSchema = z.object({
  display_name: z.string().trim().min(2, 'Display name must be at least 2 characters.').max(80),
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(128, 'Password is too long.'),
});

export const taskSchema = z.object({
  title: z.string().trim().min(1, 'Task title is required.').max(240, 'Max 240 characters.'),
  description: z.string().trim().max(1000).optional().nullable(),
  priority: z.enum(['low', 'medium', 'high']),
  category: z.string().trim().min(1).max(60).default('Personal'),
  due_at: z.string().optional().nullable(),
});

export const reminderSchema = z.object({
  title: z.string().trim().min(1, 'Reminder title is required.').max(240),
  description: z.string().trim().max(1000).optional().nullable(),
  remind_at: z.string().min(1, 'Reminder date and time are required.'),
  recurrence: z.enum(['none', 'daily', 'weekly', 'monthly']).default('none'),
  related_task_id: z.string().optional().nullable(),
  related_bill_id: z.string().optional().nullable(),
});

export const shoppingItemSchema = z.object({
  name: z.string().trim().min(1, 'Item name is required.').max(180),
  quantity: z.coerce.number().int().min(1, 'Min quantity is 1').max(999, 'Max quantity is 999'),
  category: z.string().trim().min(1).max(60).default('Groceries'),
});

export const billSchema = z.object({
  title: z.string().trim().min(1, 'Bill title is required.').max(200),
  category: z.string().trim().min(1, 'Category is required.').max(80),
  amount: z.coerce.number().min(0.01, 'Amount must be greater than 0.').max(1000000, 'Amount too large.'),
  bill_date: z.string().min(1, 'Bill date is required.'),
  due_date: z.string().min(1, 'Due date is required.'),
  paid: z.boolean().default(false),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const aiPromptSchema = z.object({
  message: z.string().trim().min(1, 'Message cannot be empty.').max(1000, 'Keep messages under 1000 characters.'),
  timezone: z.string().trim().min(1).max(80).default('UTC'),
});

export const settingsSchema = z.object({
  display_name: z.string().trim().min(2, 'Display name must be at least 2 characters.').max(80),
  timezone: z.string().trim().min(1),
  currency: z.enum(['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD', 'JPY']),
  theme: z.enum(['light', 'dark']),
  notification_prefs: z.object({
    inApp: z.boolean(),
    emailMake: z.boolean(),
    dailyDigest: z.boolean(),
  }),
});
