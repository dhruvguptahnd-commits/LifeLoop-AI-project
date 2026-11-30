import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  computeNextRecurrenceIsoServer,
  dispatchMakeReminderWebhook,
  formatReminderLocalTime,
} from '../../api/automation/_shared';

describe('reminder automation shared helpers', () => {
  const originalFetch = globalThis.fetch;
  const originalHookEnv = process.env.MAKE_WEBHOOK_URL;
  const originalDueHookEnv = process.env.MAKE_DUE_WEBHOOK_URL;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    process.env.MAKE_WEBHOOK_URL = originalHookEnv;
    process.env.MAKE_DUE_WEBHOOK_URL = originalDueHookEnv;
    vi.restoreAllMocks();
  });

  it('computes recurrence timestamps cleanly for server due processing', () => {
    const base = '2026-11-30T14:30:00.000Z';
    expect(computeNextRecurrenceIsoServer(base, 'none')).toBeNull();
    expect(computeNextRecurrenceIsoServer(base, 'daily')).toBe('2026-12-01T14:30:00.000Z');
    expect(computeNextRecurrenceIsoServer(base, 'weekly')).toBe('2026-12-07T14:30:00.000Z');
    expect(computeNextRecurrenceIsoServer(base, 'monthly')).toBe('2026-12-30T14:30:00.000Z');
  });

  it('formats reminder timestamp in user timezone', () => {
    const formatted = formatReminderLocalTime('2026-11-30T14:30:00.000Z', 'Asia/Kolkata');
    expect(formatted).toContain('8:00');
  });

  it('fails cleanly when recipient email is missing without hitting Make webhook', async () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    process.env.MAKE_WEBHOOK_URL = 'https://hook.us2.make.com/abcdefghijklmnopqrstuvwxyz123456';

    const res = await dispatchMakeReminderWebhook({
      sbCtx: null,
      reminder: {
        id: 'rem_1',
        user_id: 'user_1',
        title: 'Take medicine',
        remind_at: '2026-11-30T15:00:00.000Z',
        recurrence: 'none',
      },
      resolvedUserId: 'user_1',
      resolvedEmail: '',
      profile: {
        displayName: 'Test User',
        timezone: 'Asia/Kolkata',
        emailMakeEnabled: true,
        inAppEnabled: true,
        profileWebhookUrl: '',
      },
      eventKind: 'reminder.due',
    });

    expect(res.dispatched).toBe(false);
    expect(res.log.status).toBe('failed');
    expect(res.log.error).toBe('Missing recipient email address');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('dispatches due-time reminders compatible with Make Scenario 1 filter', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('Accepted', { status: 200 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    process.env.MAKE_WEBHOOK_URL = 'https://hook.us2.make.com/abcdefghijklmnopqrstuvwxyz123456';
    delete process.env.MAKE_DUE_WEBHOOK_URL;

    const res = await dispatchMakeReminderWebhook({
      sbCtx: null,
      reminder: {
        id: 'rem_2',
        user_id: 'user_1',
        title: 'Dinner reservation',
        remind_at: '2026-11-30T14:30:00.000Z',
        recurrence: 'none',
      },
      resolvedUserId: 'user_1',
      resolvedEmail: 'user@example.com',
      profile: {
        displayName: 'Dhruv',
        timezone: 'Asia/Kolkata',
        emailMakeEnabled: true,
        inAppEnabled: true,
        profileWebhookUrl: '',
      },
      eventKind: 'reminder.due',
    });

    expect(res.dispatched).toBe(true);
    expect(res.log.status).toBe('sent');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const sentPayload = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(sentPayload.event).toBe('reminder.created');
    expect(sentPayload.trigger_type).toBe('reminder.due');
    expect(sentPayload.title).toBe('Reminder Due Now: Dinner reservation');
    expect(sentPayload.user_email).toBe('user@example.com');
  });
});
