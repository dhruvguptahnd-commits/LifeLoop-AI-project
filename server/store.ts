import fs from 'node:fs/promises';
import path from 'node:path';
import type { Bill, NotificationLog, Reminder, ShoppingItem, Task, UserProfile } from '../src/types/index.js';

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const STORE_PATH = path.join(DATA_DIR, 'demo-store.json');

export interface DemoStore {
  profile: UserProfile;
  tasks: Task[];
  reminders: Reminder[];
  shopping_items: ShoppingItem[];
  bills: Bill[];
  notification_log: NotificationLog[];
}

function createInitialSeed(timezone = 'Asia/Kolkata'): DemoStore {
  const now = Date.now();
  const hour = 3600 * 1000;
  const day = 24 * hour;
  const userId = 'demo-user-alex-chen';

  return {
    profile: {
      id: userId,
      email: 'alex.chen@lifeloop.demo',
      display_name: 'Alex Chen',
      timezone,
      currency: 'USD',
      theme: 'light',
      notification_prefs: {
        inApp: true,
        emailMake: false,
        dailyDigest: true,
      },
      created_at: new Date(now - 14 * day).toISOString(),
    },
    tasks: [
      {
        id: 'task_demo_1',
        user_id: userId,
        title: '[Sample] Finalize LifeLoop AI exhibition slides',
        description: 'Review system architecture slide and test live Gemini function calling on stage.',
        priority: 'high',
        category: 'Exhibition',
        due_at: new Date(now + 2 * hour).toISOString(),
        completed: false,
        completed_at: null,
        created_at: new Date(now - day).toISOString(),
        updated_at: new Date(now - hour).toISOString(),
      },
      {
        id: 'task_demo_2',
        user_id: userId,
        title: '[Sample] Submit cloud infrastructure lab report',
        description: 'Export latency benchmark PDF and upload to university portal.',
        priority: 'medium',
        category: 'Academics',
        due_at: new Date(now + 5 * hour).toISOString(),
        completed: false,
        completed_at: null,
        created_at: new Date(now - 2 * day).toISOString(),
        updated_at: new Date(now - 3 * hour).toISOString(),
      },
      {
        id: 'task_demo_3',
        user_id: userId,
        title: '[Sample] Rehearse 5-minute stage walkthrough',
        description: 'Time the demo script across Dashboard, Tasks, Bills, and AI Assistant.',
        priority: 'high',
        category: 'Exhibition',
        due_at: new Date(now + day).toISOString(),
        completed: false,
        completed_at: null,
        created_at: new Date(now - day).toISOString(),
        updated_at: new Date(now - 4 * hour).toISOString(),
      },
      {
        id: 'task_demo_4',
        user_id: userId,
        title: '[Sample] Sync team sprint checklist',
        description: 'Verified responsive breakpoints across desktop, tablet, and mobile.',
        priority: 'low',
        category: 'Product',
        due_at: new Date(now - 3 * hour).toISOString(),
        completed: true,
        completed_at: new Date(now - 2 * hour).toISOString(),
        created_at: new Date(now - 3 * day).toISOString(),
        updated_at: new Date(now - 2 * hour).toISOString(),
      },
      {
        id: 'task_demo_5',
        user_id: userId,
        title: '[Sample] Prepare backup offline demo bundle',
        description: 'Confirm production build passes cleanly with zero console errors.',
        priority: 'medium',
        category: 'DevOps',
        due_at: new Date(now - 5 * hour).toISOString(),
        completed: true,
        completed_at: new Date(now - 4 * hour).toISOString(),
        created_at: new Date(now - 4 * day).toISOString(),
        updated_at: new Date(now - 4 * hour).toISOString(),
      },
    ],
    reminders: [
      {
        id: 'rem_demo_1',
        user_id: userId,
        title: '[Sample] Exhibition Booth Dry Run',
        description: 'Test projector HDMI connection and Wi-Fi hotspot in Hall B.',
        remind_at: new Date(now + 3 * hour).toISOString(),
        recurrence: 'none',
        related_task_id: 'task_demo_1',
        related_bill_id: null,
        status: 'upcoming',
        sent_at: null,
        created_at: new Date(now - day).toISOString(),
        updated_at: new Date(now - day).toISOString(),
      },
      {
        id: 'rem_demo_2',
        user_id: userId,
        title: '[Sample] Evening Mobility & Stretch',
        description: 'Daily 20-minute recovery routine.',
        remind_at: new Date(now + 7 * hour).toISOString(),
        recurrence: 'daily',
        related_task_id: null,
        related_bill_id: null,
        status: 'upcoming',
        sent_at: null,
        created_at: new Date(now - 2 * day).toISOString(),
        updated_at: new Date(now - 2 * day).toISOString(),
      },
      {
        id: 'rem_demo_3',
        user_id: userId,
        title: '[Sample] Cloud Hosting Invoice Check',
        description: 'Verify invoice before auto-debit.',
        remind_at: new Date(now + day + 2 * hour).toISOString(),
        recurrence: 'monthly',
        related_task_id: null,
        related_bill_id: 'bill_demo_1',
        status: 'upcoming',
        sent_at: null,
        created_at: new Date(now - 3 * day).toISOString(),
        updated_at: new Date(now - 3 * day).toISOString(),
      },
    ],
    shopping_items: [
      {
        id: 'shop_demo_1',
        user_id: userId,
        name: 'Oat Milk Barista',
        quantity: 2,
        category: 'Groceries',
        purchased: false,
        purchased_at: null,
        created_at: new Date(now - day).toISOString(),
        updated_at: new Date(now - day).toISOString(),
      },
      {
        id: 'shop_demo_2',
        user_id: userId,
        name: 'USB-C Display Cable',
        quantity: 1,
        category: 'Tech & Lab',
        purchased: false,
        purchased_at: null,
        created_at: new Date(now - day).toISOString(),
        updated_at: new Date(now - day).toISOString(),
      },
      {
        id: 'shop_demo_3',
        user_id: userId,
        name: 'A4 Presentation Cards',
        quantity: 3,
        category: 'Exhibition',
        purchased: false,
        purchased_at: null,
        created_at: new Date(now - 2 * day).toISOString(),
        updated_at: new Date(now - 2 * day).toISOString(),
      },
      {
        id: 'shop_demo_4',
        user_id: userId,
        name: 'Matcha Powder',
        quantity: 1,
        category: 'Groceries',
        purchased: false,
        purchased_at: null,
        created_at: new Date(now - 2 * day).toISOString(),
        updated_at: new Date(now - 2 * day).toISOString(),
      },
      {
        id: 'shop_demo_5',
        user_id: userId,
        name: 'Cold Brew Concentrate',
        quantity: 1,
        category: 'Groceries',
        purchased: true,
        purchased_at: new Date(now - 5 * hour).toISOString(),
        created_at: new Date(now - 3 * day).toISOString(),
        updated_at: new Date(now - 5 * hour).toISOString(),
      },
      {
        id: 'shop_demo_6',
        user_id: userId,
        name: 'Whiteboard Markers',
        quantity: 2,
        category: 'Tech & Lab',
        purchased: true,
        purchased_at: new Date(now - 8 * hour).toISOString(),
        created_at: new Date(now - 3 * day).toISOString(),
        updated_at: new Date(now - 8 * hour).toISOString(),
      },
    ],
    bills: [
      {
        id: 'bill_demo_1',
        user_id: userId,
        title: 'Cloud Hosting',
        category: 'Cloud & Subscriptions',
        amount: 28.0,
        bill_date: new Date(now - 4 * day).toISOString(),
        due_date: new Date(now + 3 * day).toISOString(),
        paid: false,
        paid_at: null,
        notes: 'Supabase + Edge compute staging',
        created_at: new Date(now - 4 * day).toISOString(),
        updated_at: new Date(now - 4 * day).toISOString(),
      },
      {
        id: 'bill_demo_2',
        user_id: userId,
        title: 'Studio Utilities',
        category: 'Utilities',
        amount: 134.4,
        bill_date: new Date(now - 6 * day).toISOString(),
        due_date: new Date(now + 5 * day).toISOString(),
        paid: false,
        paid_at: null,
        notes: 'Electricity & water meter cycle',
        created_at: new Date(now - 6 * day).toISOString(),
        updated_at: new Date(now - 6 * day).toISOString(),
      },
      {
        id: 'bill_demo_3',
        user_id: userId,
        title: 'Apartment Rent',
        category: 'Housing',
        amount: 620.2,
        bill_date: new Date(now - 26 * day).toISOString(),
        due_date: new Date(now - 20 * day).toISOString(),
        paid: true,
        paid_at: new Date(now - 20 * day).toISOString(),
        notes: 'Receipt #LL-904',
        created_at: new Date(now - 26 * day).toISOString(),
        updated_at: new Date(now - 20 * day).toISOString(),
      },
      {
        id: 'bill_demo_4',
        user_id: userId,
        title: 'Fiber Internet',
        category: 'Internet & Phone',
        amount: 60.0,
        bill_date: new Date(now - 13 * day).toISOString(),
        due_date: new Date(now - 9 * day).toISOString(),
        paid: true,
        paid_at: new Date(now - 9 * day).toISOString(),
        notes: 'Gigabit symmetric plan',
        created_at: new Date(now - 13 * day).toISOString(),
        updated_at: new Date(now - 9 * day).toISOString(),
      },
      {
        id: 'bill_demo_5',
        user_id: userId,
        title: 'University Lab Print Credits',
        category: 'Education',
        amount: 42.0,
        bill_date: new Date(now - 42 * day).toISOString(),
        due_date: new Date(now - 35 * day).toISOString(),
        paid: true,
        paid_at: new Date(now - 35 * day).toISOString(),
        notes: 'Exhibition poster proof batch',
        created_at: new Date(now - 42 * day).toISOString(),
        updated_at: new Date(now - 35 * day).toISOString(),
      },
    ],
    notification_log: [
      {
        id: 'log_demo_1',
        user_id: userId,
        reminder_id: null,
        channel: 'in_app',
        status: 'sent',
        message: 'Sample Demo Mode initialized with preview workspace data.',
        error: null,
        sent_at: new Date(now - 15 * 60 * 1000).toISOString(),
      },
    ],
  };
}

let writeQueue: Promise<void> = Promise.resolve();

export async function readDemoStore(): Promise<DemoStore> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(STORE_PATH, 'utf8');
    return JSON.parse(raw) as DemoStore;
  } catch {
    const initial = createInitialSeed();
    await fs.writeFile(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
}

export async function writeDemoStore(store: DemoStore): Promise<void> {
  writeQueue = writeQueue.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
  });
  await writeQueue;
}

export async function resetDemoStore(seedWithSamples = true): Promise<DemoStore> {
  const base = createInitialSeed();
  if (!seedWithSamples) {
    base.tasks = [];
    base.reminders = [];
    base.shopping_items = [];
    base.bills = [];
    base.notification_log = [];
  }
  await writeDemoStore(base);
  return base;
}
