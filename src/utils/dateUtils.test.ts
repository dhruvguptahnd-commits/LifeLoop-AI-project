import { describe, expect, it } from 'vitest';
import { computeNextRecurrenceIso, formatDateTimeInTz, resolveRelativeDateTime } from './dateUtils';

describe('dateUtils', () => {
  it('computes daily, weekly, and monthly recurrence timestamps', () => {
    const base = '2026-11-27T09:00:00.000Z';
    expect(computeNextRecurrenceIso(base, 'none')).toBeNull();
    expect(computeNextRecurrenceIso(base, 'daily')).toBe('2026-11-28T09:00:00.000Z');
    expect(computeNextRecurrenceIso(base, 'weekly')).toBe('2026-12-04T09:00:00.000Z');
    expect(computeNextRecurrenceIso(base, 'monthly')).toBe('2026-12-27T09:00:00.000Z');
  });

  it('resolves relative dates strictly in the future', () => {
    const now = new Date('2026-11-27T18:00:00.000Z');
    const res = resolveRelativeDateTime('tomorrow at 9 AM', 'UTC', now);
    expect(res.isFuture).toBe(true);
    expect(new Date(res.iso).getTime()).toBeGreaterThan(now.getTime());
  });

  it('formats ISO timestamps in the target timezone', () => {
    const formatted = formatDateTimeInTz('2026-11-27T03:30:00.000Z', 'Asia/Kolkata', 'yyyy-MM-dd HH:mm');
    expect(formatted).toBe('2026-11-27 09:00');
  });
});
