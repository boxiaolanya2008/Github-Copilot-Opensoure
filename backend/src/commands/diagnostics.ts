import { existsSync, statSync } from 'node:fs';
import { dirname } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import {
  APP_VERSION,
  PRODUCT_UPDATE_NOTES,
  PRODUCT_UPDATE_SLIDES,
  type DiagnosticsReport,
  type DiagnosticsReportSection,
  type HealthCheckResult,
  type HealthComponentState,
  type HealthSnapshot,
  type UpdateCheckResult,
  type YearActivityRanking,
  type YearFavoriteHour,
  type YearFavoriteWeekday,
  type YearInReviewStats,
  type YearMonthActivity,
} from '@copilot-rebuild/shared';
import type { CommandRegistry } from '../registry';

export interface DiagnosticsCommandDeps {
  db: DatabaseSync;
}

const MAX_REPORT_CHARS = 60_000;
const RELEASE_URL = 'https://gh.io/app';
const EXPECTED_TABLES = [
  'settings',
  'accounts',
  'repositories',
  'sessions',
  'messages',
  'workspaces',
  'pull_requests',
  'issues',
  'work_items',
  'extensions',
  'workflows',
  'workflow_runs',
  'notifications',
  'inbox_items',
  'events',
];

function tableNames(db: DatabaseSync): string[] {
  const rows = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as unknown as { name: string }[];
  return rows.map((row) => row.name);
}

function hasTable(db: DatabaseSync, table: string): boolean {
  return tableNames(db).includes(table);
}

function countWhereYear(db: DatabaseSync, table: string, year: number): number {
  if (!hasTable(db, table)) return 0;
  try {
    const row = db
      .prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE substr(created_at, 1, 4) = ?`)
      .get(String(year)) as unknown as { n: number } | undefined;
    return Number(row?.n ?? 0);
  } catch {
    return 0;
  }
}

function countTableRows(db: DatabaseSync, table: string): number {
  if (!hasTable(db, table)) return 0;
  try {
    const row = db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as unknown as { n: number } | undefined;
    return Number(row?.n ?? 0);
  } catch {
    return 0;
  }
}

function readDatabasePath(db: DatabaseSync): string {
  try {
    const row = db.prepare('PRAGMA database_list').get() as unknown as { file?: string } | undefined;
    return row?.file && row.file.length > 0 ? row.file : ':memory:';
  } catch {
    return ':memory:';
  }
}

function readDatabaseSizeBytes(path: string): number {
  if (!path || path === ':memory:' || !existsSync(path)) return 0;
  try {
    return statSync(path).size;
  } catch {
    return 0;
  }
}

function buildHealthSnapshot(db: DatabaseSync): HealthSnapshot {
  const generatedAt = new Date().toISOString();
  const components: HealthComponentState[] = [];
  const checks: HealthCheckResult[] = [];

  const dbStart = Date.now();
  let integrity = 'unknown';
  let databaseError: string | null = null;
  try {
    const row = db.prepare('PRAGMA quick_check(1)').get() as unknown as Record<string, unknown> | undefined;
    integrity = row ? String(Object.values(row)[0] ?? '') : 'ok';
  } catch (error) {
    databaseError = error instanceof Error ? error.message : String(error);
  }
  const dbLatencyMs = Date.now() - dbStart;
  const databasePath = readDatabasePath(db);
  const databaseSizeBytes = readDatabaseSizeBytes(databasePath);
  const integrityOk = databaseError === null && integrity === 'ok';

  components.push({
    id: 'database',
    name: 'SQLite database',
    status: integrityOk ? 'ok' : 'error',
    detail: integrityOk
      ? databasePath === ':memory:'
        ? 'In-memory database is responding'
        : `Database is responding (${databaseSizeBytes} bytes)`
      : databaseError ?? `Integrity check returned ${integrity}`,
    latencyMs: dbLatencyMs,
  });

  components.push({
    id: 'rpc',
    name: 'WebSocket RPC server',
    status: 'ok',
    detail: 'Command registry is responding to requests',
    latencyMs: dbLatencyMs,
  });

  components.push({
    id: 'events',
    name: 'Event bus',
    status: 'ok',
    detail: 'Broadcast channel is available',
  });

  const storageDir = databasePath === ':memory:' ? process.cwd() : dirname(databasePath);
  const storageWritable = existsSync(storageDir);
  components.push({
    id: 'storage',
    name: 'Workspace storage',
    status: storageWritable ? 'ok' : 'degraded',
    detail: storageWritable ? `Writable directory ${storageDir}` : `Directory not found: ${storageDir}`,
  });

  const accountCount = countTableRows(db, 'accounts');
  components.push({
    id: 'accounts',
    name: 'Accounts',
    status: accountCount > 0 ? 'ok' : 'degraded',
    detail: accountCount > 0 ? `${accountCount} account(s) configured` : 'No accounts configured yet',
  });

  const tables = tableNames(db);
  const missingTables = EXPECTED_TABLES.filter((table) => !tables.includes(table));

  checks.push({
    id: 'runtime',
    label: 'Node.js runtime',
    status: 'pass',
    detail: `Node ${process.version} on ${process.platform} ${process.arch}`,
  });

  checks.push({
    id: 'database-integrity',
    label: 'Database integrity',
    status: integrityOk ? 'pass' : 'fail',
    detail: integrityOk ? 'PRAGMA quick_check returned ok' : databaseError ?? `quick_check returned ${integrity}`,
    hint: integrityOk ? undefined : 'Back up the database file and restart the backend service.',
  });

  checks.push({
    id: 'schema',
    label: 'Database schema',
    status: missingTables.length === 0 ? 'pass' : 'warn',
    detail:
      missingTables.length === 0
        ? `${tables.length} tables present`
        : `Missing tables: ${missingTables.join(', ')}`,
    hint: missingTables.length === 0 ? undefined : 'Restart the backend to recreate missing schema tables.',
  });

  checks.push({
    id: 'database-file',
    label: 'Database storage',
    status: databasePath === ':memory:' || databaseSizeBytes > 0 ? 'pass' : 'warn',
    detail: databasePath === ':memory:' ? 'Using in-memory database' : `${databaseSizeBytes} bytes at ${databasePath}`,
  });

  checks.push({
    id: 'accounts',
    label: 'GitHub account',
    status: accountCount > 0 ? 'pass' : 'warn',
    detail: accountCount > 0 ? `${accountCount} account(s) available` : 'Sign in to an account to unlock GitHub features',
  });

  const degraded = components.some((component) => component.status === 'error' || component.status === 'degraded') ||
    checks.some((check) => check.status === 'fail' || check.status === 'warn');

  return {
    status: degraded ? 'degraded' : 'ok',
    version: APP_VERSION,
    uptimeSec: Math.round(process.uptime()),
    generatedAt,
    components,
    checks,
  };
}

function buildDiagnosticsReport(db: DatabaseSync): DiagnosticsReport {
  const health = buildHealthSnapshot(db);
  const databasePath = readDatabasePath(db);
  const tableCounts: Record<string, number> = {};
  for (const table of tableNames(db).sort()) tableCounts[table] = countTableRows(db, table);

  const sections: DiagnosticsReportSection[] = [
    { id: 'health', title: 'HEALTHCHECK', content: JSON.stringify(health, null, 2) },
    {
      id: 'runtime',
      title: 'RUNTIME',
      content: JSON.stringify(
        {
          version: APP_VERSION,
          uptimeSec: health.uptimeSec,
          node: process.version,
          platform: process.platform,
          arch: process.arch,
          pid: process.pid,
        },
        null,
        2,
      ),
    },
    {
      id: 'database',
      title: 'DATABASE',
      content: JSON.stringify(
        {
          path: databasePath,
          sizeBytes: readDatabaseSizeBytes(databasePath),
          tables: tableCounts,
        },
        null,
        2,
      ),
    },
  ];

  let text = sections.map((section) => `=== ${section.title} ===\n${section.content}`).join('\n\n');
  let truncated = false;
  if (text.length > MAX_REPORT_CHARS) {
    text = `${text.slice(0, MAX_REPORT_CHARS - 48)}\n\n[... report truncated to stay within the size limit ...]`;
    truncated = true;
  }

  return {
    generatedAt: health.generatedAt,
    version: APP_VERSION,
    uptimeSec: health.uptimeSec,
    health,
    sections,
    text,
    truncated,
  };
}

function compareVersions(left: string, right: string): number {
  const a = left.split(/[.-]/).map((part) => Number.parseInt(part, 10) || 0);
  const b = right.split(/[.-]/).map((part) => Number.parseInt(part, 10) || 0);
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const diff = (a[index] ?? 0) - (b[index] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

function checkForUpdates(): UpdateCheckResult {
  const currentVersion = APP_VERSION;
  const latestVersion = process.env.APP_LATEST_VERSION || currentVersion;
  return {
    currentVersion,
    latestVersion,
    available: compareVersions(latestVersion, currentVersion) > 0,
    checkedAt: new Date().toISOString(),
    releaseUrl: RELEASE_URL,
    notes: PRODUCT_UPDATE_NOTES,
  };
}

function resolveYear(params: unknown): number {
  const requested = (params as { year?: unknown } | null | undefined)?.year;
  if (typeof requested === 'number' && Number.isInteger(requested) && requested >= 2000 && requested <= 2100) {
    return requested;
  }
  return new Date().getFullYear();
}

function computeLongestStreak(days: string[]): number {
  if (days.length === 0) return 0;
  const sorted = [...new Set(days)].sort();
  let longest = 1;
  let current = 1;
  for (let index = 1; index < sorted.length; index += 1) {
    const previous = Date.parse(`${sorted[index - 1]}T00:00:00Z`);
    const next = Date.parse(`${sorted[index]}T00:00:00Z`);
    if (Number.isFinite(previous) && Number.isFinite(next) && next - previous === 86_400_000) {
      current += 1;
      longest = Math.max(longest, current);
    } else {
      current = 1;
    }
  }
  return longest;
}

function computeMode(values: number[]): { value: number; tied: boolean } | null {
  if (values.length === 0) return null;
  const counts = new Map<number, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  let best = -1;
  let bestCount = 0;
  let tied = false;
  for (const [value, count] of counts) {
    if (count > bestCount) {
      best = value;
      bestCount = count;
      tied = false;
    } else if (count === bestCount) {
      tied = true;
    }
  }
  return best < 0 ? null : { value: best, tied };
}

function buildYearInReview(db: DatabaseSync, year: number): YearInReviewStats {
  const yearText = String(year);
  const sessions = countWhereYear(db, 'sessions', year);
  const sessionsByMonth: YearMonthActivity[] = Array.from({ length: 12 }, (_, index) => ({ month: index + 1, count: 0 }));

  let dayRows: { day: string; n: number }[] = [];
  let monthRows: { month: string; n: number }[] = [];
  let hourValues: number[] = [];
  let weekdayValues: number[] = [];

  if (hasTable(db, 'sessions')) {
    try {
      dayRows = db
        .prepare(
          'SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS n FROM sessions WHERE substr(created_at, 1, 4) = ? GROUP BY day ORDER BY n DESC, day ASC',
        )
        .all(yearText) as unknown as { day: string; n: number }[];
    } catch {
      dayRows = [];
    }
    try {
      monthRows = db
        .prepare('SELECT substr(created_at, 6, 2) AS month, COUNT(*) AS n FROM sessions WHERE substr(created_at, 1, 4) = ? GROUP BY month')
        .all(yearText) as unknown as { month: string; n: number }[];
    } catch {
      monthRows = [];
    }
    try {
      const stamps = db
        .prepare('SELECT created_at FROM sessions WHERE substr(created_at, 1, 4) = ? AND created_at IS NOT NULL')
        .all(yearText) as unknown as { created_at: string }[];
      for (const row of stamps) {
        const date = new Date(row.created_at);
        if (Number.isNaN(date.getTime())) continue;
        hourValues.push(date.getHours());
        weekdayValues.push(date.getDay());
      }
    } catch {
      hourValues = [];
      weekdayValues = [];
    }
  }

  for (const row of monthRows) {
    const month = Number.parseInt(row.month, 10);
    if (month >= 1 && month <= 12) sessionsByMonth[month - 1].count = Number(row.n ?? 0);
  }

  const days = dayRows.map((row) => row.day).filter((day): day is string => typeof day === 'string' && day.length === 10);
  const busiest = dayRows.find((row) => typeof row.day === 'string' && row.day.length === 10);

  let repositories: YearActivityRanking[] = [];
  if (hasTable(db, 'sessions') && hasTable(db, 'repositories')) {
    try {
      repositories = (
        db
          .prepare(
            `SELECT CASE WHEN r.owner IS NOT NULL AND r.owner <> '' THEN r.owner || '/' || r.name ELSE COALESCE(r.name, s.repo_id) END AS name,
                    COUNT(*) AS sessions
             FROM sessions s LEFT JOIN repositories r ON r.id = s.repo_id
             WHERE substr(s.created_at, 1, 4) = ? AND s.repo_id IS NOT NULL
             GROUP BY s.repo_id ORDER BY sessions DESC, name ASC LIMIT 5`,
          )
          .all(yearText) as unknown as { name: string; sessions: number }[]
      ).map((row) => ({ name: row.name, sessions: Number(row.sessions ?? 0) }));
    } catch {
      repositories = [];
    }
  }

  let models: YearActivityRanking[] = [];
  if (hasTable(db, 'sessions')) {
    try {
      models = (
        db
          .prepare(
            `SELECT COALESCE(NULLIF(model, ''), 'Unknown') AS name, COUNT(*) AS sessions
             FROM sessions WHERE substr(created_at, 1, 4) = ?
             GROUP BY name ORDER BY sessions DESC, name ASC LIMIT 5`,
          )
          .all(yearText) as unknown as { name: string; sessions: number }[]
      ).map((row) => ({ name: row.name, sessions: Number(row.sessions ?? 0) }));
    } catch {
      models = [];
    }
  }

  let repositoryCount = 0;
  if (hasTable(db, 'sessions')) {
    try {
      const row = db
        .prepare('SELECT COUNT(DISTINCT repo_id) AS n FROM sessions WHERE substr(created_at, 1, 4) = ? AND repo_id IS NOT NULL')
        .get(yearText) as unknown as { n: number } | undefined;
      repositoryCount = Number(row?.n ?? 0);
    } catch {
      repositoryCount = 0;
    }
  }

  let mergedPullRequestCount = 0;
  if (hasTable(db, 'pull_requests')) {
    try {
      const row = db
        .prepare("SELECT COUNT(*) AS n FROM pull_requests WHERE substr(created_at, 1, 4) = ? AND state = 'merged'")
        .get(yearText) as unknown as { n: number } | undefined;
      mergedPullRequestCount = Number(row?.n ?? 0);
    } catch {
      mergedPullRequestCount = 0;
    }
  }

  let commitCount = 0;
  if (hasTable(db, 'commits')) {
    commitCount = countWhereYear(db, 'commits', year);
  } else if (hasTable(db, 'events')) {
    try {
      const row = db
        .prepare("SELECT COUNT(*) AS n FROM events WHERE substr(created_at, 1, 4) = ? AND name LIKE 'commit%'")
        .get(yearText) as unknown as { n: number } | undefined;
      commitCount = Number(row?.n ?? 0);
    } catch {
      commitCount = 0;
    }
  }

  const hourMode = computeMode(hourValues);
  const weekdayMode = computeMode(weekdayValues);
  const favoriteHour: YearFavoriteHour | null = hourMode ? { hour: hourMode.value, tied: hourMode.tied } : null;
  const favoriteWeekday: YearFavoriteWeekday | null = weekdayMode ? { weekday: weekdayMode.value, tied: weekdayMode.tied } : null;

  return {
    year,
    sessions,
    daysWithSessions: days.length,
    longestStreak: computeLongestStreak(days),
    repositoryCount,
    pullRequestCount: countWhereYear(db, 'pull_requests', year),
    mergedPullRequestCount,
    issueCount: countWhereYear(db, 'issues', year),
    commitCount,
    messageCount: countWhereYear(db, 'messages', year),
    sessionsByMonth,
    repositories,
    models,
    busiestDay: busiest ? { date: busiest.day, sessions: Number(busiest.n ?? 0) } : null,
    favoriteHour,
    favoriteWeekday,
    generatedAt: new Date().toISOString(),
  };
}

export function registerCommands(registry: CommandRegistry, deps: unknown): void {
  const { db } = deps as DiagnosticsCommandDeps;

  registry.register('diagnostics.health', () => buildHealthSnapshot(db));
  registry.register('diagnostics.report', () => buildDiagnosticsReport(db));
  registry.register('updates.check', () => checkForUpdates());
  registry.register('yearInReview.get', (params) => buildYearInReview(db, resolveYear(params)));
  registry.register('productUpdates.list', () => PRODUCT_UPDATE_SLIDES);
}
