import type { DatabaseSync } from 'node:sqlite';
import { RpcError, type BootstrapData } from '@copilot-rebuild/shared';
import type { CommandRegistry } from '../registry';
import { getDatabaseInfo, parseJson } from '../db';

export interface AppCommandDeps {
  db: DatabaseSync;
}

export const APP_NAME = 'copilot-rebuild';
export const APP_VERSION = '0.1.0';

interface AccountRow {
  id: string;
  login: string;
  name: string | null;
  host: string | null;
  avatar_url: string | null;
  is_default: number;
  created_at: string;
}

interface RecentItem {
  id: string;
  kind: 'session' | 'workspace' | 'pull_request' | 'issue' | 'repository';
  title: string;
  subtitle: string;
  href: string;
  updatedAt: string;
}

const MAX_RECENT_ITEMS = 8;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readFeatureFlags(db: DatabaseSync): Record<string, boolean> {
  const rows = db.prepare('SELECT key, value, rollout FROM flags').all() as Array<{
    key: string;
    value: string | null;
    rollout: number | null;
  }>;
  const flags: Record<string, boolean> = {};
  for (const row of rows) {
    const parsed = parseJson<unknown>(row.value, true);
    const enabled = typeof parsed === 'boolean' ? parsed : Boolean(parsed);
    flags[row.key] = enabled && Number(row.rollout ?? 100) > 0;
  }
  return flags;
}

function readRecentItems(db: DatabaseSync): RecentItem[] {
  const sessions = db
    .prepare('SELECT id, title, workspace_id, updated_at FROM sessions ORDER BY updated_at DESC LIMIT ?')
    .all(MAX_RECENT_ITEMS) as Array<{ id: string; title: string | null; workspace_id: string | null; updated_at: string }>;
  const workspaces = db
    .prepare('SELECT id, name, branch, repo_id, created_at FROM workspaces ORDER BY created_at DESC LIMIT ?')
    .all(MAX_RECENT_ITEMS) as Array<{ id: string; name: string | null; branch: string | null; repo_id: string | null; created_at: string }>;
  const pulls = db
    .prepare('SELECT id, number, title, author, updated_at FROM pull_requests ORDER BY updated_at DESC LIMIT ?')
    .all(MAX_RECENT_ITEMS) as Array<{ id: string; number: number; title: string | null; author: string | null; updated_at: string }>;
  const issues = db
    .prepare('SELECT id, number, title, author, updated_at FROM issues ORDER BY updated_at DESC LIMIT ?')
    .all(MAX_RECENT_ITEMS) as Array<{ id: string; number: number; title: string | null; author: string | null; updated_at: string }>;
  const repositories = db
    .prepare('SELECT id, owner, name, default_branch, updated_at FROM repositories ORDER BY updated_at DESC LIMIT ?')
    .all(MAX_RECENT_ITEMS) as Array<{ id: string; owner: string; name: string; default_branch: string | null; updated_at: string }>;

  const items: RecentItem[] = [
    ...sessions.map((row) => ({
      id: row.id,
      kind: 'session' as const,
      title: row.title || 'Untitled session',
      subtitle: row.workspace_id ? `Session in ${row.workspace_id}` : 'Session',
      href: `/chats/${row.id}`,
      updatedAt: row.updated_at,
    })),
    ...workspaces.map((row) => ({
      id: row.id,
      kind: 'workspace' as const,
      title: row.name || 'Untitled workspace',
      subtitle: row.branch ? `${row.branch} · ${row.repo_id ?? 'no repository'}` : row.repo_id ?? 'Workspace',
      href: `/workspaces/${row.id}`,
      updatedAt: row.created_at,
    })),
    ...pulls.map((row) => ({
      id: row.id,
      kind: 'pull_request' as const,
      title: row.title || `Pull request #${row.number}`,
      subtitle: `#${row.number} by ${row.author ?? 'unknown'}`,
      href: `/pulls/${row.number}`,
      updatedAt: row.updated_at,
    })),
    ...issues.map((row) => ({
      id: row.id,
      kind: 'issue' as const,
      title: row.title || `Issue #${row.number}`,
      subtitle: `#${row.number} by ${row.author ?? 'unknown'}`,
      href: `/issues/${row.number}`,
      updatedAt: row.updated_at,
    })),
    ...repositories.map((row) => ({
      id: row.id,
      kind: 'repository' as const,
      title: `${row.owner}/${row.name}`,
      subtitle: `Repository · ${row.default_branch ?? 'main'}`,
      href: `/${row.owner}/${row.name}`,
      updatedAt: row.updated_at,
    })),
  ];
  return items
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    .slice(0, MAX_RECENT_ITEMS);
}

function readBootstrap(db: DatabaseSync): BootstrapData {
  const accounts = db
    .prepare('SELECT * FROM accounts ORDER BY is_default DESC, created_at ASC')
    .all() as unknown as AccountRow[];
  const account = accounts.find((row) => row.is_default === 1) ?? accounts[0] ?? null;

  const settingsRows = db.prepare('SELECT key, value FROM settings').all() as Array<{
    key: string;
    value: string | null;
  }>;
  const settings: Record<string, unknown> = {};
  for (const row of settingsRows) settings[row.key] = parseJson(row.value, null);

  return {
    account,
    accounts,
    settings,
    featureFlags: readFeatureFlags(db),
    recentItems: readRecentItems(db),
    onboarding: { completed: settings['onboarding.completed'] !== false },
  };
}

export function registerCommands(registry: CommandRegistry, deps: unknown): void {
  const { db } = deps as AppCommandDeps;
  const startedAt = Date.now();

  registry.register(
    'app.bootstrap',
    () => readBootstrap(db),
    {
      validate: (params) => {
        if (params === undefined || params === null) return {};
        if (!isPlainObject(params)) throw new RpcError('BAD_REQUEST', 'app.bootstrap expects an object parameter');
        return params;
      },
    },
  );

  registry.register('app.ping', () => ({ pong: true, timestamp: new Date().toISOString() }));

  registry.register('app.info', () => ({
    name: APP_NAME,
    version: APP_VERSION,
    environment: process.env.NODE_ENV ?? 'development',
    platform: process.platform,
    nodeVersion: process.version,
    uptimeSec: Math.round((Date.now() - startedAt) / 1000),
    database: getDatabaseInfo(db),
    rpcMethodCount: registry.list().length,
  }));

  registry.register('app.health', () => {
    const uptimeSec = Math.round((Date.now() - startedAt) / 1000);
    let databaseOk = true;
    let databaseError: string | null = null;
    try {
      db.prepare('SELECT 1 AS ok').get();
    } catch (error) {
      databaseOk = false;
      databaseError = error instanceof Error ? error.message : String(error);
    }
    const info = getDatabaseInfo(db);
    return {
      status: databaseOk ? 'ok' : 'degraded',
      version: APP_VERSION,
      uptimeSec,
      timestamp: new Date().toISOString(),
      components: [
        {
          id: 'database',
          name: 'SQLite storage',
          status: databaseOk ? 'ok' : 'error',
          detail: databaseOk ? `${info.engine} · schema v${info.schemaVersion}` : databaseError,
        },
        {
          id: 'rpc',
          name: 'RPC registry',
          status: 'ok',
          detail: `${registry.list().length} methods registered`,
        },
      ],
      database: { ok: databaseOk, engine: info.engine, schemaVersion: info.schemaVersion, tables: info.tables.length },
    };
  });
}
