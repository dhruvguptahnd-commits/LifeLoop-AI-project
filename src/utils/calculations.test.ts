import { describe, expect, it } from 'vitest';
import {
  computeBillsByCategory,
  computeDashboardMetrics,
  computeMonthlyBills,
  roundCurrency,
} from './calculations';
import type { Bill, Reminder, ShoppingItem, Task } from '@/types';

const now = '2026-11-27T12:00:00.000Z';

describe('calculations', () => {
  it('computes dashboard metrics accurately from real records', () => {
    const tasks: Task[] = [
      {
        id: 't1',
        user_id: 'u1',
        title: 'Task 1',
        description: null,
        priority: 'high',
        category: 'Work',
        due_at: now,
        completed: true,
        completed_at: now,
        created_at: now,
        updated_at: now,
      },
      {
        id: 't2',
        user_id: 'u1',
        title: 'Task 2',
        description: null,
        priority: 'medium',
        category: 'Personal',
        due_at: now,
        completed: false,
        completed_at: null,
        created_at: now,
        updated_at: now,
      },
    ];

    const reminders: Reminder[] = [
      {
        id: 'r1',
        user_id: 'u1',
        title: 'R1',
        description: null,
        remind_at: '2026-11-28T09:00:00.000Z',
        recurrence: 'none',
        related_task_id: null,
        related_bill_id: null,
        status: 'upcoming',
        sent_at: null,
        created_at: now,
        updated_at: now,
      },
    ];

    const shopping: ShoppingItem[] = [
      {
        id: 's1',
        user_id: 'u1',
        name: 'Milk',
        quantity: 2,
        category: 'Groceries',
        purchased: false,
        purchased_at: null,
        created_at: now,
        updated_at: now,
      },
      {
        id: 's2',
        user_id: 'u1',
        name: 'Bread',
        quantity: 1,
        category: 'Groceries',
        purchased: true,
        purchased_at: now,
        created_at: now,
        updated_at: now,
      },
    ];

    const bills: Bill[] = [
      {
        id: 'b1',
        user_id: 'u1',
        title: 'Cloud',
        category: 'Cloud & Subscriptions',
        amount: 28.0,
        bill_date: '2026-11-01T00:00:00.000Z',
        due_date: '2026-11-30T00:00:00.000Z',
        paid: false,
        paid_at: null,
        notes: null,
        created_at: now,
        updated_at: now,
      },
      {
        id: 'b2',
        user_id: 'u1',
        title: 'Fiber',
        category: 'Utilities',
        amount: 60.55,
        bill_date: '2026-11-05T00:00:00.000Z',
        due_date: '2026-11-15T00:00:00.000Z',
        paid: true,
        paid_at: now,
        notes: null,
        created_at: now,
        updated_at: now,
      },
    ];

    const m = computeDashboardMetrics(tasks, reminders, shopping, bills);
    expect(m.totalTasks).toBe(2);
    expect(m.completedTasks).toBe(1);
    expect(m.pendingTasks).toBe(1);
    expect(m.completionRate).toBe(50);
    expect(m.upcomingRemindersCount).toBe(1);
    expect(m.shoppingRemainingCount).toBe(1);
    expect(m.shoppingPurchasedCount).toBe(1);
    expect(m.unpaidBillsCount).toBe(1);
    expect(m.unpaidBillsTotal).toBe(28);
    expect(m.paidBillsTotal).toBe(60.55);
    expect(m.totalBillsAmount).toBe(88.55);
  });

  it('aggregates category and monthly breakdowns safely', () => {
    const bills: Bill[] = [
      {
        id: '1',
        user_id: 'u',
        title: 'Rent',
        category: 'Housing',
        amount: 600,
        bill_date: '2026-10-01T12:00:00.000Z',
        due_date: '2026-10-05T12:00:00.000Z',
        paid: true,
        paid_at: now,
        notes: null,
        created_at: now,
        updated_at: now,
      },
      {
        id: '2',
        user_id: 'u',
        title: 'Power',
        category: 'Utilities',
        amount: 200,
        bill_date: '2026-11-01T12:00:00.000Z',
        due_date: '2026-11-10T12:00:00.000Z',
        paid: false,
        paid_at: null,
        notes: null,
        created_at: now,
        updated_at: now,
      },
    ];

    const cats = computeBillsByCategory(bills);
    expect(cats[0]).toEqual({ category: 'Housing', amount: 600, percentage: 75 });
    expect(cats[1]).toEqual({ category: 'Utilities', amount: 200, percentage: 25 });

    const months = computeMonthlyBills(bills);
    expect(months).toHaveLength(2);
    expect(months[0].paid).toBe(600);
    expect(months[1].unpaid).toBe(200);
    expect(roundCurrency(0.1 + 0.2)).toBe(0.3);
  });
});
