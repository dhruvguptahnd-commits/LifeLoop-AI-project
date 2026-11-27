import { describe, expect, it } from 'vitest';
import {
  buildWeeklyReportPayload,
  computeTrailingSevenDayWindow,
  constantTimeEqual,
  filterUpdatesInWindow,
  validateAndNormalizeProjectUpdate,
  type ProjectUpdateRow,
} from '../../supabase/functions/_shared/projectReport';

describe('weekly project report core', () => {
  it('validates secrets with constant-time equality', () => {
    expect(constantTimeEqual('super-secret-value', 'super-secret-value')).toBe(true);
    expect(constantTimeEqual('super-secret-value', 'super-secret-valuE')).toBe(false);
    expect(constantTimeEqual('short', 'longer-secret')).toBe(false);
    expect(constantTimeEqual('', 'non-empty')).toBe(false);
  });

  it('validates clean project updates and rejects personal data or secrets', () => {
    const valid = validateAndNormalizeProjectUpdate({
      title: '  Supabase Auth & Schema Alignment  ',
      summary: '  Aligned frontend mappers and added non-destructive migration.  ',
      completed_items: ['Added reminders table', '  Verified RLS policies  '],
      changed_files: ['src/services/dataService.ts'],
      commit_refs: ['f1eb2f9'],
      build_status: 'passed',
      test_status: 'passed',
      blockers: [],
      next_steps: ['Run live email confirmation test'],
      environment: 'development',
    });

    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.data.project_key).toBe('lifeloop-ai');
      expect(valid.data.title).toBe('Supabase Auth & Schema Alignment');
      expect(valid.data.completed_items).toEqual(['Added reminders table', 'Verified RLS policies']);
    }

    const rejectedEmail = validateAndNormalizeProjectUpdate({
      title: 'Bad update',
      summary: 'Contact user@example.com for details',
    });
    expect(rejectedEmail.ok).toBe(false);

    const rejectedPersonalKey = validateAndNormalizeProjectUpdate({
      title: 'Bad update',
      summary: 'Includes user records',
      tasks: ['Buy milk'],
    });
    expect(rejectedPersonalKey.ok).toBe(false);

    const rejectedSecret = validateAndNormalizeProjectUpdate({
      title: 'Bad update',
      summary: 'Leaked sb_publishable_1234567890abcdef',
    });
    expect(rejectedSecret.ok).toBe(false);
  });

  it('filters trailing 7-day UTC window accurately', () => {
    const now = new Date('2026-11-30T03:30:00.000Z'); // Monday 09:00 IST
    const window = computeTrailingSevenDayWindow(now);
    expect(window.weekStartUtcDate).toBe('2026-11-23');
    expect(window.weekEndUtcDate).toBe('2026-11-30');

    const rows: ProjectUpdateRow[] = [
      {
        id: 'u-old',
        project_key: 'lifeloop-ai',
        title: 'Too old update',
        summary: 'Outside window',
        completed_items: [],
        changed_files: [],
        commit_refs: [],
        build_status: 'not_run',
        test_status: 'not_run',
        blockers: [],
        next_steps: [],
        environment: 'development',
        created_at: '2026-11-22T23:59:59.000Z',
      },
      {
        id: 'u-in',
        project_key: 'lifeloop-ai',
        title: 'In-window update',
        summary: 'Inside 7-day window',
        completed_items: ['Delivered Edge Functions'],
        changed_files: ['supabase/functions/weekly-project-report/index.ts'],
        commit_refs: ['abc1234'],
        build_status: 'passed',
        test_status: 'not_run',
        blockers: ['Make scenario pending authorization'],
        next_steps: ['Import Make blueprint'],
        environment: 'development',
        created_at: '2026-11-28T01:00:00.000Z',
      },
    ];

    const filtered = filterUpdatesInWindow(rows, window.windowStartIso, window.windowEndIso);
    expect(filtered).toHaveLength(1);
    expect(filtered[0].id).toBe('u-in');

    const report = buildWeeklyReportPayload({ updates: rows, now });
    expect(report.project_key).toBe('lifeloop-ai');
    expect(report.project_name).toBe('LifeLoop AI');
    expect(report.week_start).toBe('2026-11-23');
    expect(report.week_end).toBe('2026-11-30');
    expect(report.file_name).toBe('LifeLoop AI Weekly Project Report 2026-11-23 to 2026-11-30');
    expect(report.update_count).toBe(1);
    expect(report.report_markdown).toContain('In-window update');
    expect(report.report_markdown).toContain('tests = `not_run`');
    expect(report.report_markdown).not.toContain('Too old update');
  });

  it('produces a valid report and stable schema when reporting week is empty', () => {
    const now = new Date('2026-11-30T03:30:00.000Z');
    const report = buildWeeklyReportPayload({ updates: [], now });

    expect(Object.keys(report).sort()).toEqual([
      'file_name',
      'generated_at',
      'project_key',
      'project_name',
      'report_markdown',
      'update_count',
      'week_end',
      'week_start',
    ]);
    expect(report.update_count).toBe(0);
    expect(report.report_markdown).toContain('No project updates were recorded');
    expect(report.report_markdown).toContain('`not_run`');
  });
});
