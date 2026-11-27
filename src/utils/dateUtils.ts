import { addDays, addMonths, addWeeks, format, isAfter, isBefore, isSameDay, parseISO, startOfDay } from 'date-fns';
import { formatInTimeZone, toZonedTime } from 'date-fns-tz';
import type { ReminderRecurrence } from '@/types';

export function getLocalTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function formatDateTimeInTz(iso: string | null | undefined, timezone: string, pattern = 'MMM d, yyyy · h:mm a'): string {
  if (!iso) return 'No date';
  try {
    return formatInTimeZone(parseISO(iso), timezone || 'UTC', pattern);
  } catch {
    try {
      return format(parseISO(iso), pattern);
    } catch {
      return iso;
    }
  }
}

export function formatDateShort(iso: string | null | undefined, timezone = 'UTC'): string {
  if (!iso) return 'Unscheduled';
  return formatDateTimeInTz(iso, timezone, 'MMM d, yyyy');
}

export function isTodayInTz(iso: string | null | undefined, timezone: string): boolean {
  if (!iso) return false;
  try {
    const nowZoned = toZonedTime(new Date(), timezone || 'UTC');
    const targetZoned = toZonedTime(parseISO(iso), timezone || 'UTC');
    return isSameDay(nowZoned, targetZoned);
  } catch {
    return false;
  }
}

export function isUpcomingDate(iso: string | null | undefined, now = new Date()): boolean {
  if (!iso) return false;
  try {
    const date = parseISO(iso);
    return isAfter(date, startOfDay(now));
  } catch {
    return false;
  }
}

export function isOverdue(iso: string | null | undefined, completed: boolean, now = new Date()): boolean {
  if (!iso || completed) return false;
  try {
    return isBefore(parseISO(iso), now);
  } catch {
    return false;
  }
}

export function computeNextRecurrenceIso(currentIso: string, recurrence: ReminderRecurrence): string | null {
  if (recurrence === 'none') return null;
  const base = parseISO(currentIso);
  if (Number.isNaN(base.getTime())) return null;
  switch (recurrence) {
    case 'daily':
      return addDays(base, 1).toISOString();
    case 'weekly':
      return addWeeks(base, 1).toISOString();
    case 'monthly':
      return addMonths(base, 1).toISOString();
    default:
      return null;
  }
}

/**
 * Resolves natural relative date phrases (used by tests & local fallback)
 * while enforcing that the timestamp is in the future relative to `now`.
 */
export function resolveRelativeDateTime(
  phrase: string,
  timezone = 'UTC',
  now = new Date(),
): { iso: string; isFuture: boolean } {
  const lower = phrase.toLowerCase().trim();
  const zonedNow = toZonedTime(now, timezone || 'UTC');
  let target = new Date(zonedNow.getTime());

  if (lower.includes('tomorrow')) {
    target = addDays(target, 1);
  } else if (lower.includes('next week')) {
    target = addWeeks(target, 1);
  }

  const timeMatch = lower.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (timeMatch) {
    let hours = parseInt(timeMatch[1], 10);
    const minutes = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
    const meridiem = timeMatch[3]?.toLowerCase();
    if (meridiem === 'pm' && hours < 12) hours += 12;
    if (meridiem === 'am' && hours === 12) hours = 0;
    target.setHours(hours, minutes, 0, 0);
  } else {
    target.setHours(9, 0, 0, 0);
  }

  if (!isAfter(target, now)) {
    target = addDays(target, 1);
  }

  return {
    iso: target.toISOString(),
    isFuture: isAfter(target, now),
  };
}
