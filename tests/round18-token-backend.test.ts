import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../backend/src/db', () => {
  interface FakeDb {
    kv: Map<string, string>;
    records: Map<string, { collection: string; id: string; data: string; updated_at: string }>;
  }
  const key = (collection: string, id: string) => `${collection}\u0000${id}`;
  return {
    DEFAULT_DB_PATH: '',
    openDatabase: () => {
      throw new Error('openDatabase is not used by the token usage tests');
    },
    readKv: (db: FakeDb, kvKey: string, fallback: unknown) => {
      const value = db.kv.get(kvKey);
      if (value === undefined) return fallback;
      try {
        return JSON.parse(value) as unknown;
      } catch {
        return fallback;
      }
    },
    writeKv: (db: FakeDb, kvKey: string, value: unknown) => {
      db.kv.set(kvKey, JSON.stringify(value));
    },
    deleteKv: (db: FakeDb, kvKey: string) => db.kv.delete(kvKey),
    listRecords: (db: FakeDb, collection: string) =>
      [...db.records.values()]
        .filter((row) => row.collection === collection)
        .sort((a, b) => a.updated_at.localeCompare(b.updated_at) || a.id.localeCompare(b.id))
        .map((row) => JSON.parse(row.data) as unknown),
    getRecord: (db: FakeDb, collection: string, id: string) => {
      const row = db.records.get(key(collection, id));
      if (!row) return undefined;
      try {
        return JSON.parse(row.data) as unknown;
      } catch {
        return undefined;
      }
    },
    upsertRecord: (db: FakeDb, collection: string, id: string, data: unknown) => {
      db.records.set(key(collection, id), {
        collection,
        id,
        data: JSON.stringify(data),
        updated_at: '2026-12-30T00:00:00.000Z',
      });
    },
  };
});

const {
  REPOSITORY_COMMANDS,
  aggregateRepositoryTokenUsage,
  normalizeRepositoryFullName,
  readSessionTokenUsage,
} = await import('../shared/src/domain/repositories');
import type { RepositoryTokenUsageSession } from '../shared/src/domain/repositories';
const { CommandRegistry } = await import('../backend/src/registry');
const { registerCommands } = await import('../backend/src/commands/repositories');
import type { CommandContext } from '../backend/src/registry';

function sessionRow(id: string, overrides: Partial<RepositoryTokenUsageSession> = {}): RepositoryTokenUsageSession {
  return {
    workspaceId: 'ws-a',
    tokenUsage: {
      totalInputTokens: 100,
      totalOutputTokens: 50,
      totalCachedTokens: 20,
      totalReasoningTokens: 5,
    },
    ...overrides,
  };
}

function createFakeDb() {
  return {
    kv: new Map<string, string>(),
    records: new Map<string, { collection: string; id: string; data: string; updated_at: string }>(),
    prepare: () => ({ run: () => undefined }),
  };
}

type FakeDb = ReturnType<typeof createFakeDb>;

function putRecord(db: FakeDb, collection: string, id: string, data: unknown): void {
  db.records.set(`${collection}\u0000${id}`, {
    collection,
    id,
    data: JSON.stringify(data),
    updated_at: '2026-12-30T00:00:00.000Z',
  });
}

const ctx: CommandContext = { clientId: 'test', send: () => undefined, broadcast: () => undefined };

function createHarness() {
  const db = createFakeDb();
  const registry = new CommandRegistry();
  registerCommands(registry, { db: db as never, broadcast: () => undefined });
  return { db, registry, dispatch: (type: string, params: Record<string, unknown>) => registry.dispatch(type, params, ctx) };
}

const ROOT = path.resolve(__dirname, '..');

describe('R18-17 repository token usage aggregation (pure)', () => {
  it('sums token usage across sessions of a workspace', () => {
    const sessions = [
      sessionRow('s1'),
      sessionRow('s2', {
        tokenUsage: { totalInputTokens: 40, totalOutputTokens: 60, totalCachedTokens: 10, totalReasoningTokens: 7 },
      }),
    ];
    expect(aggregateRepositoryTokenUsage(sessions, { workspaceId: 'ws-a' })).toEqual({
      inputTokens: 140,
      outputTokens: 110,
      cachedTokens: 30,
      reasoningTokens: 12,
      sessionCount: 2,
    });
  });

  it('returns zeros for empty input and ignores sessions without usage', () => {
    expect(aggregateRepositoryTokenUsage([], { workspaceId: 'ws-a' })).toEqual({
      inputTokens: 0,
      outputTokens: 0,
      cachedTokens: 0,
      reasoningTokens: 0,
      sessionCount: 0,
    });
    const sessions = [
      sessionRow('s1', { tokenUsage: undefined }),
      sessionRow('s2', { tokenUsage: null }),
      sessionRow('s3', { tokenUsage: {} }),
    ];
    expect(aggregateRepositoryTokenUsage(sessions, { workspaceId: 'ws-a' }).sessionCount).toBe(0);
  });

  it('filters by workspace id', () => {
    const sessions = [
      sessionRow('s1'),
      sessionRow('s2', { workspaceId: 'ws-b', tokenUsage: { totalInputTokens: 999 } }),
    ];
    const result = aggregateRepositoryTokenUsage(sessions, { workspaceId: 'ws-a' });
    expect(result.inputTokens).toBe(100);
    expect(result.sessionCount).toBe(1);
  });

  it('matches sessions by owner/repo through repositoryId, repositoryFullName and workspace mapping', () => {
    const sessions = [
      sessionRow('s1', { repositoryId: 'octo/demo' }),
      sessionRow('s2', { workspaceId: 'ws-b' }),
      sessionRow('s3', { repositoryFullName: 'https://github.com/octo/demo.git' }),
      sessionRow('s4', { repositoryId: 'octo/other', workspaceId: 'ws-c' }),
    ];
    const result = aggregateRepositoryTokenUsage(sessions, {
      repositoryFullName: 'octo/demo',
      workspaceRepositories: { 'ws-a': 'octo/demo', 'ws-b': 'octo/demo', 'ws-c': 'octo/other' },
    });
    expect(result).toEqual({
      inputTokens: 300,
      outputTokens: 150,
      cachedTokens: 60,
      reasoningTokens: 15,
      sessionCount: 3,
    });
  });

  it('matches owner/repo case-insensitively and ignores unrelated sessions', () => {
    const sessions = [
      sessionRow('s1', { repositoryId: 'Octo/Demo' }),
      sessionRow('s2', { repositoryId: 'octo/elsewhere' }),
    ];
    expect(aggregateRepositoryTokenUsage(sessions, { repositoryFullName: 'octo/demo' })).toEqual({
      inputTokens: 100,
      outputTokens: 50,
      cachedTokens: 20,
      reasoningTokens: 5,
      sessionCount: 1,
    });
  });

  it('falls back to cache read/write totals when totalCachedTokens is absent', () => {
    expect(
      readSessionTokenUsage({ totalInputTokens: 10, totalCacheReadTokens: 4, totalCacheWriteTokens: 6 }),
    ).toEqual({ inputTokens: 10, outputTokens: 0, cachedTokens: 10, reasoningTokens: 0 });
    expect(readSessionTokenUsage('not-an-object')).toBeNull();
  });

  it('normalizes repository names from full names and remote URLs', () => {
    expect(normalizeRepositoryFullName('octo/demo')).toBe('octo/demo');
    expect(normalizeRepositoryFullName('https://github.com/octo/demo.git')).toBe('octo/demo');
    expect(normalizeRepositoryFullName('git@github.com:octo/demo.git')).toBe('octo/demo');
    expect(normalizeRepositoryFullName('not-a-repo')).toBeNull();
  });
});

describe('R18-17 repo_token_usage command', () => {
  it('registers repo_token_usage under REPOSITORY_COMMANDS.tokenUsage', () => {
    const { registry } = createHarness();
    expect(REPOSITORY_COMMANDS.tokenUsage).toBe('repo_token_usage');
    expect(registry.has('repo_token_usage')).toBe(true);
  });

  it('aggregates workspace sessions from the records store', async () => {
    const { db, dispatch } = createHarness();
    putRecord(db, 'sessions', 's1', sessionRow('s1'));
    putRecord(db, 'sessions', 's2', sessionRow('s2', { workspaceId: 'ws-b' }));
    await expect(dispatch('repo_token_usage', { workspace_id: 'ws-a' })).resolves.toEqual({
      inputTokens: 100,
      outputTokens: 50,
      cachedTokens: 20,
      reasoningTokens: 5,
      sessionCount: 1,
    });
  });

  it('aggregates across workspaces linked to the same repository via workspace records', async () => {
    const { db, dispatch } = createHarness();
    putRecord(db, 'workspaces', 'ws-a', { id: 'ws-a', repositoryFullName: 'octo/demo' });
    putRecord(db, 'workspaces', 'ws-b', { id: 'ws-b', repositoryFullName: 'octo/demo' });
    putRecord(db, 'sessions', 's1', sessionRow('s1'));
    putRecord(db, 'sessions', 's2', sessionRow('s2', { workspaceId: 'ws-b' }));
    await expect(dispatch('repo_token_usage', { owner: 'octo', repo: 'demo' })).resolves.toEqual({
      inputTokens: 200,
      outputTokens: 100,
      cachedTokens: 40,
      reasoningTokens: 10,
      sessionCount: 2,
    });
  });

  it('returns zero totals when no sessions match', async () => {
    const { db, dispatch } = createHarness();
    putRecord(db, 'sessions', 's1', sessionRow('s1', { workspaceId: 'ws-other' }));
    await expect(dispatch('repo_token_usage', { workspace_id: 'ws-a' })).resolves.toEqual({
      inputTokens: 0,
      outputTokens: 0,
      cachedTokens: 0,
      reasoningTokens: 0,
      sessionCount: 0,
    });
  });

  it('rejects a request without workspace_id or repository identity', async () => {
    const { dispatch } = createHarness();
    await expect(dispatch('repo_token_usage', {})).rejects.toThrow(/workspace_id or repository/);
    await expect(dispatch('repo_token_usage', { owner: 'octo' })).rejects.toThrow(/workspace_id or repository/);
  });
});

describe('R18-17 source contracts', () => {
  it('keeps the repository command wired and read-only', () => {
    const source = readFileSync(path.join(ROOT, 'backend/src/commands/repositories.ts'), 'utf8');
    expect(source).toContain('registerIfAbsent(REPOSITORY_COMMANDS.tokenUsage, tokenUsage)');
    expect(source).toContain('aggregateRepositoryTokenUsage(sessions,');
    expect(source).not.toMatch(/tokenUsage[\s\S]{0,120}upsertRecord/);
  });
});
