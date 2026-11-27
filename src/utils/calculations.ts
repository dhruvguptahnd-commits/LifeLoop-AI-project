import type { Bill, Reminder, ShoppingItem, Task } from '@/types';
import { format, parseISO } from 'date-fns';

export interface DashboardMetrics {
  totalTasks: number;
  completedTasks: number;
  pendingTasks: number;
  completionRate: number;
  upcomingRemindersCount: number;
  dueRemindersCount: number;
  shoppingRemainingCount: number;
  shoppingPurchasedCount: number;
  unpaidBillsCount: number;
  unpaidBillsTotal: number;
  paidBillsTotal: number;
  totalBillsAmount: number;
}

export function computeDashboardMetrics(
  tasks: Task[],
  reminders: Reminder[],
  shoppingItems: ShoppingItem[],
  bills: Bill[],
): DashboardMetrics {
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.completed).length;
  const pendingTasks = totalTasks - completedTasks;
  const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const upcomingRemindersCount = reminders.filter((r) => r.status === 'upcoming').length;
  const dueRemindersCount = reminders.filter((r) => r.status === 'due').length;

  const shoppingRemainingCount = shoppingItems.filter((i) => !i.purchased).length;
  const shoppingPurchasedCount = shoppingItems.filter((i) => i.purchased).length;

  const unpaidBills = bills.filter((b) => !b.paid);
  const paidBills = bills.filter((b) => b.paid);

  const unpaidBillsTotal = roundCurrency(unpaidBills.reduce((acc, b) => acc + Number(b.amount || 0), 0));
  const paidBillsTotal = roundCurrency(paidBills.reduce((acc, b) => acc + Number(b.amount || 0), 0));
  const totalBillsAmount = roundCurrency(unpaidBillsTotal + paidBillsTotal);

  return {
    totalTasks,
    completedTasks,
    pendingTasks,
    completionRate,
    upcomingRemindersCount,
    dueRemindersCount,
    shoppingRemainingCount,
    shoppingPurchasedCount,
    unpaidBillsCount: unpaidBills.length,
    unpaidBillsTotal,
    paidBillsTotal,
    totalBillsAmount,
  };
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface CategoryBreakdownItem {
  category: string;
  amount: number;
  percentage: number;
}

export function computeBillsByCategory(bills: Bill[]): CategoryBreakdownItem[] {
  const totals = new Map<string, number>();
  let grandTotal = 0;

  for (const bill of bills) {
    const amount = Number(bill.amount || 0);
    if (amount <= 0) continue;
    grandTotal += amount;
    totals.set(bill.category, roundCurrency((totals.get(bill.category) ?? 0) + amount));
  }

  return Array.from(totals.entries())
    .map(([category, amount]) => ({
      category,
      amount,
      percentage: grandTotal > 0 ? Math.round((amount / grandTotal) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
}

export interface MonthlySpendItem {
  monthKey: string;
  label: string;
  paid: number;
  unpaid: number;
  total: number;
}

export function computeMonthlyBills(bills: Bill[]): MonthlySpendItem[] {
  const buckets = new Map<string, { label: string; paid: number; unpaid: number }>();

  for (const bill of bills) {
    const dateStr = bill.bill_date || bill.due_date;
    let monthKey = 'unknown';
    let label = 'Other';
    try {
      const parsed = parseISO(dateStr);
      monthKey = format(parsed, 'yyyy-MM');
      label = format(parsed, 'MMM yyyy');
    } catch {
      // keep fallback
    }
    const existing = buckets.get(monthKey) ?? { label, paid: 0, unpaid: 0 };
    const amt = Number(bill.amount || 0);
    if (bill.paid) {
      existing.paid = roundCurrency(existing.paid + amt);
    } else {
      existing.unpaid = roundCurrency(existing.unpaid + amt);
    }
    buckets.set(monthKey, existing);
  }

  return Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, val]) => ({
      monthKey,
      label: val.label,
      paid: val.paid,
      unpaid: val.unpaid,
      total: roundCurrency(val.paid + val.unpaid),
    }));
}
