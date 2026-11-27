// Shared pure reporting, validation, and security utilities for LifeLoop AI
// Used by both Supabase Edge Functions (Deno) and Vitest unit tests (Node).

export type BuildStatus = 'passed' | 'failed' | 'not_run';
export type TestStatus = 'passed' | 'failed' | 'partial' | 'not_run';
export type UpdateEnvironment = 'development' | 'staging' | 'production';

export interface ProjectUpdateInput {
  project_key: string;
  title: string;
  summary: string;
  completed_items: string[];
  changed_files: string[];
  commit_refs: string[];
  build_status: BuildStatus;
  test_status: TestStatus;
  blockers: string[];
  next_steps: string[];
  environment: UpdateEnvironment;
}

export interface ProjectUpdateRow extends ProjectUpdateInput {
  id: string;
  created_at: string;
}

export interface WeeklyReportResponse {
  project_key: string;
  project_name: string;
  week_start: string;
  week_end: string;
  generated_at: string;
  file_name: string;
  report_markdown: string;
  update_count: number;
}

const VALID_BUILD_STATUSES: ReadonlySet<string> = new Set(['passed', 'failed', 'not_run']);
const VALID_TEST_STATUSES: ReadonlySet<string> = new Set(['passed', 'failed', 'partial', 'not_run']);
const VALID_ENVIRONMENTS: ReadonlySet<string> = new Set(['development', 'staging', 'production']);

const FORBIDDEN_KEYS: ReadonlySet<string> = new Set([
  'email',
  'user_email',
  'password',
  'access_token',
  'refresh_token',
  'service_role_key',
  'supabase_service_role_key',
  'tasks',
  'shopping_items',
  'bills',
  'reminders',
  'phone',
  'address',
  'users',
  'user_id',
]);

export function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const bytesA = enc.encode(a);
  const bytesB = enc.encode(b);
  const maxLen = Math.max(bytesA.length, bytesB.length);
  let mismatch = bytesA.length ^ bytesB.length;
  for (let i = 0; i < maxLen; i += 1) {
    const x = i < bytesA.length ? bytesA[i] : 0;
    const y = i < bytesB.length ? bytesB[i] : 0;
    mismatch |= x ^ y;
  }
  return mismatch === 0;
}

function findForbiddenKey(value: unknown, depth = 0): string | null {
  if (depth > 4 || value === null || typeof value !== 'object') return null;
  if (Array.isArray(value)) {
    for (const item of value) {
      const hit = findForbiddenKey(item, depth + 1);
      if (hit) return hit;
    }
    return null;
  }
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(k.toLowerCase())) {
      return k;
    }
    const nested = findForbiddenKey(v, depth + 1);
    if (nested) return nested;
  }
  return null;
}

export function containsPersonalDataOrSecret(rawPayload: unknown): string | null {
  const keyHit = findForbiddenKey(rawPayload);
  if (keyHit) {
    return `Forbidden personal or restricted field "${keyHit}" is not permitted in project updates.`;
  }

  const serialized = JSON.stringify(rawPayload ?? {});
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(serialized)) {
    return 'Private key material is not permitted in project updates.';
  }
  if (/\bsb_(?:secret|publishable)_[A-Za-z0-9_-]{8,}/.test(serialized)) {
    return 'API key tokens are not permitted in project updates.';
  }
  if (/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/.test(serialized)) {
    return 'JWT tokens are not permitted in project updates.';
  }
  if (/\bAQ\.[A-Za-z0-9_-]{20,}/.test(serialized)) {
    return 'API key tokens are not permitted in project updates.';
  }
  if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(serialized)) {
    return 'Email addresses (personal data) are not permitted in project updates.';
  }
  return null;
}

function normalizeStringArray(value: unknown, fieldName: string, maxItems: number, maxLen: number): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    throw new Error(`"${fieldName}" must be an array of strings.`);
  }
  if (value.length > maxItems) {
    throw new Error(`"${fieldName}" exceeds maximum length of ${maxItems} items.`);
  }
  const out: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string') {
      throw new Error(`Every entry in "${fieldName}" must be a string.`);
    }
    const clean = entry.trim();
    if (!clean) continue;
    if (clean.length > maxLen) {
      throw new Error(`Entry in "${fieldName}" exceeds ${maxLen} characters.`);
    }
    out.push(clean);
  }
  return out;
}

export function validateAndNormalizeProjectUpdate(
  raw: unknown,
): { ok: true; data: ProjectUpdateInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }

  const piiError = containsPersonalDataOrSecret(raw);
  if (piiError) {
    return { ok: false, error: piiError };
  }

  const obj = raw as Record<string, unknown>;
  const projectKey = typeof obj.project_key === 'string' && obj.project_key.trim()
    ? obj.project_key.trim().toLowerCase()
    : 'lifeloop-ai';

  if (!/^[a-z0-9-]{1,64}$/.test(projectKey)) {
    return { ok: false, error: '"project_key" must be 1-64 lowercase alphanumeric/hyphen characters.' };
  }

  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  if (!title || title.length > 200) {
    return { ok: false, error: '"title" is required and must be 1-200 characters.' };
  }

  const summary = typeof obj.summary === 'string' ? obj.summary.trim() : '';
  if (!summary || summary.length > 4000) {
    return { ok: false, error: '"summary" is required and must be 1-4000 characters.' };
  }

  const buildStatus = typeof obj.build_status === 'string' ? obj.build_status.trim() : 'not_run';
  if (!VALID_BUILD_STATUSES.has(buildStatus)) {
    return { ok: false, error: '"build_status" must be passed, failed, or not_run.' };
  }

  const testStatus = typeof obj.test_status === 'string' ? obj.test_status.trim() : 'not_run';
  if (!VALID_TEST_STATUSES.has(testStatus)) {
    return { ok: false, error: '"test_status" must be passed, failed, partial, or not_run.' };
  }

  const environment = typeof obj.environment === 'string' ? obj.environment.trim() : 'development';
  if (!VALID_ENVIRONMENTS.has(environment)) {
    return { ok: false, error: '"environment" must be development, staging, or production.' };
  }

  try {
    const completed_items = normalizeStringArray(obj.completed_items, 'completed_items', 40, 300);
    const changed_files = normalizeStringArray(obj.changed_files, 'changed_files', 100, 260);
    const commit_refs = normalizeStringArray(obj.commit_refs, 'commit_refs', 40, 64);
    const blockers = normalizeStringArray(obj.blockers, 'blockers', 30, 300);
    const next_steps = normalizeStringArray(obj.next_steps, 'next_steps', 30, 300);

    return {
      ok: true,
      data: {
        project_key: projectKey,
        title,
        summary,
        completed_items,
        changed_files,
        commit_refs,
        build_status: buildStatus as BuildStatus,
        test_status: testStatus as TestStatus,
        blockers,
        next_steps,
        environment: environment as UpdateEnvironment,
      },
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid array field.' };
  }
}

export function formatIstDateTime(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
    .format(date)
    .replace(',', '');
}

export function formatIstDate(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function computeTrailingSevenDayWindow(now = new Date()): {
  windowStartIso: string;
  windowEndIso: string;
  weekStartUtcDate: string;
  weekEndUtcDate: string;
  weekStartIstDate: string;
  weekEndIstDate: string;
} {
  const end = new Date(now.getTime());
  const start = new Date(end.getTime() - 7 * 24 * 60 * 60 * 1000);
  return {
    windowStartIso: start.toISOString(),
    windowEndIso: end.toISOString(),
    weekStartUtcDate: start.toISOString().slice(0, 10),
    weekEndUtcDate: end.toISOString().slice(0, 10),
    weekStartIstDate: formatIstDate(start),
    weekEndIstDate: formatIstDate(end),
  };
}

export function filterUpdatesInWindow(
  updates: ProjectUpdateRow[],
  windowStartIso: string,
  windowEndIso: string,
): ProjectUpdateRow[] {
  const startMs = new Date(windowStartIso).getTime();
  const endMs = new Date(windowEndIso).getTime();
  return updates
    .filter((u) => {
      const ts = new Date(u.created_at).getTime();
      return !Number.isNaN(ts) && ts >= startMs && ts <= endMs;
    })
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

function uniqueOrdered(list: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    if (!seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

export function buildWeeklyReportPayload(params: {
  updates: ProjectUpdateRow[];
  now?: Date;
  projectKey?: string;
}): WeeklyReportResponse {
  const now = params.now ?? new Date();
  const projectKey = params.projectKey ?? 'lifeloop-ai';
  const window = computeTrailingSevenDayWindow(now);
  const scopedUpdates = filterUpdatesInWindow(
    params.updates.filter((u) => u.project_key === projectKey),
    window.windowStartIso,
    window.windowEndIso,
  );

  const generatedAt = now.toISOString();
  const generatedIst = formatIstDateTime(now);
  const fileName = `LifeLoop AI Weekly Project Report ${window.weekStartUtcDate} to ${window.weekEndUtcDate}`;

  const completedAll = uniqueOrdered(scopedUpdates.flatMap((u) => u.completed_items ?? []));
  const changedFilesAll = uniqueOrdered(scopedUpdates.flatMap((u) => u.changed_files ?? []));
  const commitsAll = uniqueOrdered(scopedUpdates.flatMap((u) => u.commit_refs ?? []));
  const blockersAll = uniqueOrdered(scopedUpdates.flatMap((u) => u.blockers ?? []));
  const nextStepsAll = uniqueOrdered(scopedUpdates.flatMap((u) => u.next_steps ?? []));

  const lines: string[] = [
    '# LifeLoop AI — Weekly Project Report',
    '',
    '## 1. Reporting Period & Generation Timestamp',
    `- **Project:** LifeLoop AI (\`${projectKey}\`)`,
    `- **Reporting Window (UTC):** \`${window.weekStartUtcDate}\` to \`${window.weekEndUtcDate}\` (\`${window.windowStartIso}\` → \`${window.windowEndIso}\`)`,
    `- **Reporting Window (Asia/Kolkata):** \`${window.weekStartIstDate}\` to \`${window.weekEndIstDate}\``,
    `- **Generated At (UTC):** \`${generatedAt}\``,
    `- **Generated At (Asia/Kolkata):** \`${generatedIst} IST\``,
    '',
    '## 2. Executive Summary',
  ];

  if (scopedUpdates.length === 0) {
    lines.push(
      'No project updates were recorded for `lifeloop-ai` during this trailing 7-day reporting window.',
    );
  } else {
    lines.push(
      `Recorded **${scopedUpdates.length}** factual development update(s) during the reporting window:`,
    );
    for (const u of scopedUpdates) {
      lines.push(`- **${u.title}** (\`${u.environment}\`, ${u.created_at.slice(0, 10)}): ${u.summary}`);
    }
  }

  lines.push('', '## 3. Completed Work & Milestones');
  if (completedAll.length === 0) {
    lines.push('- No completed milestones recorded in this window.');
  } else {
    for (const item of completedAll) {
      lines.push(`- ${item}`);
    }
  }

  lines.push('', '## 4. Code Changes & Commit References');
  lines.push('### Changed Files');
  if (changedFilesAll.length === 0) {
    lines.push('- None recorded.');
  } else {
    for (const f of changedFilesAll) {
      lines.push(`- \`${f}\``);
    }
  }
  lines.push('', '### Commit References');
  if (commitsAll.length === 0) {
    lines.push('- None recorded.');
  } else {
    for (const c of commitsAll) {
      lines.push(`- \`${c}\``);
    }
  }

  lines.push('', '## 5. Build & Test Status');
  if (scopedUpdates.length === 0) {
    lines.push('- **Build Status:** `not_run` (no updates submitted)');
    lines.push('- **Test Status:** `not_run` (no updates submitted)');
  } else {
    for (const u of scopedUpdates) {
      lines.push(
        `- **${u.title}** (${u.created_at.slice(0, 10)}): build = \`${u.build_status}\`, tests = \`${u.test_status}\``,
      );
    }
  }

  lines.push('', '## 6. Blockers & Risks');
  if (blockersAll.length === 0) {
    lines.push('- No blockers recorded in this window.');
  } else {
    for (const b of blockersAll) {
      lines.push(`- ${b}`);
    }
  }

  lines.push('', '## 7. Recommended Next Steps');
  if (nextStepsAll.length === 0) {
    lines.push('- No follow-up steps recorded.');
  } else {
    for (const s of nextStepsAll) {
      lines.push(`- ${s}`);
    }
  }

  lines.push(
    '',
    '## 8. Update Count & Data Scope',
    `- **Update Count:** ${scopedUpdates.length}`,
    scopedUpdates.length === 0
      ? '- **Status Note:** No project updates were submitted during this period.'
      : '- **Status Note:** Report compiled exclusively from append-only `public.project_updates` records; zero end-user personal data included.',
  );

  return {
    project_key: projectKey,
    project_name: 'LifeLoop AI',
    week_start: window.weekStartUtcDate,
    week_end: window.weekEndUtcDate,
    generated_at: generatedAt,
    file_name: fileName,
    report_markdown: lines.join('\n'),
    update_count: scopedUpdates.length,
  };
}
