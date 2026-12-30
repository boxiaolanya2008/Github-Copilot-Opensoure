import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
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
      throw new Error('openDatabase is not used by the R18-05 tests');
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
      db.records.set(key(collection, id), { collection, id, data: JSON.stringify(data), updated_at: new Date().toISOString() });
    },
    deleteRecord: (db: FakeDb, collection: string, id: string) => db.records.delete(key(collection, id)),
    countRecords: (db: FakeDb, collection: string) => [...db.records.values()].filter((row) => row.collection === collection).length,
    listCollections: (db: FakeDb) => [...new Set([...db.records.values()].map((row) => row.collection))].sort(),
  };
});

const { CommandRegistry } = await import('../backend/src/registry');
const { registerCommands } = await import('../backend/src/commands/sessions');
const { upsertRecord } = await import('../backend/src/db');
import type { DatabaseSync } from 'node:sqlite';
import {
  REPOSITORY_COMMANDS,
  aggregateRepositoryTokenUsage,
  type RepositoryTokenUsage,
  type RepositorySummary,
} from '../shared/src/domain/repositories';
import { SESSION_COLLECTION } from '../shared/src/domain/sessions';
import { WORKSPACE_COLLECTION } from '../shared/src/domain/workspaces';
import {
  EMPTY_REPOSITORY_TOKEN_USAGE,
  getRepositoryTokenUsage,
  normalizeRepositoryTokenUsage,
  repositoryTokenStore,
} from '../frontend/src/features/repositories/store';
import { RepositoryHeader } from '../frontend/src/features/repositories/RepositoryHeader';

const HEADER_PATH = fileURLToPath(new URL('../frontend/src/features/repositories/RepositoryHeader.tsx', import.meta.url));
const STORE_PATH = fileURLToPath(new URL('../frontend/src/features/repositories/store.ts', import.meta.url));
const ICONS_PATH = fileURLToPath(new URL('../frontend/src/features/repositories/icons.tsx', import.meta.url));

function readSource(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

const headerSource = readSource(HEADER_PATH);
const storeSource = readSource(STORE_PATH);
const iconsSource = readSource(ICONS_PATH);

function repository(overrides: Partial<RepositorySummary> = {}): RepositorySummary {
  return {
    id: 'octo-demo',
    name: 'demo',
    owner: 'octo',
    fullName: 'octo/demo',
    description: null,
    defaultBranch: 'main',
    isPrivate: false,
    isArchived: false,
    archivedAt: null,
    htmlUrl: 'https://github.com/octo/demo',
    language: null,
    stars: 0,
    forks: 0,
    watching: 0,
    viewerHasStarred: false,
    viewerSubscription: 'unsubscribed',
    createdAt: '2026-12-30T00:00:00.000Z',
    updatedAt: '2026-12-30T00:00:00.000Z',
    ...overrides,
  };
}

describe('R18-05 repository token usage aggregation', () => {
  it('exposes the read-only repository token usage command', () => {
    expect(REPOSITORY_COMMANDS.tokenUsage).toBe('get_repository_token_usage');
  });

  it('sums uploaded and downloaded tokens for sessions matched by repositoryId or workspace', () => {
    const result = aggregateRepositoryTokenUsage(
      [
        { id: 's1', repositoryId: 'octo/demo', tokenUsage: { totalInputTokens: 1_200_000, totalOutputTokens: 300_000 } },
        { id: 's2', workspaceId: 'ws-demo', tokenUsage: { totalInputTokens: 50_000, totalOutputTokens: 25_000 } },
        { id: 's3', repositoryId: 'octo/other', tokenUsage: { totalInputTokens: 9_000_000, totalOutputTokens: 9_000_000 } },
        { id: 's4', workspaceId: 'ws-other', tokenUsage: { inputTokens: 100, outputTokens: 5 } },
        { id: 's5', repositoryId: 'OCTO/DEMO', tokenUsage: { total_input_tokens: '4000', total_output_tokens: 900 } },
        { id: 's6', repositoryId: 'octo/demo', tokenUsage: null },
      ],
      [
        { id: 'ws-demo', repositoryFullName: 'octo/demo' },
        { id: 'ws-other', repositoryFullName: 'octo/other' },
        { id: 'ws-broken' },
      ],
      'octo/demo',
    );
    expect(result).toEqual({
      repository: 'octo/demo',
      uploadedTokens: 1_254_000,
      downloadedTokens: 325_900,
      sessionCount: 4,
    });
  });

  it('returns zero totals for an empty repository name or sessions without usage', () => {
    expect(aggregateRepositoryTokenUsage([{ repositoryId: 'octo/demo', tokenUsage: { totalInputTokens: 10 } }], [], '')).toEqual({
      repository: '',
      uploadedTokens: 0,
      downloadedTokens: 0,
      sessionCount: 0,
    });
    expect(
      aggregateRepositoryTokenUsage(
        [{ repositoryId: 'octo/demo', tokenUsage: { totalInputTokens: -5, totalOutputTokens: 'NaN' } }],
        [],
        'octo/demo',
      ),
    ).toEqual({ repository: 'octo/demo', uploadedTokens: 0, downloadedTokens: 0, sessionCount: 1 });
  });
});

describe('R18-05 backend command registration', () => {
  it('registers get_repository_token_usage and returns aggregated session usage from the database', async () => {
    const db = {
      kv: new Map<string, string>(),
      records: new Map<string, { collection: string; id: string; data: string; updated_at: string }>(),
    } as unknown as DatabaseSync;
    upsertRecord(db, WORKSPACE_COLLECTION, 'ws-demo', {
      id: 'ws-demo',
      name: 'demo',
      path: '/work/demo',
      repositoryFullName: 'octo/demo',
    });
    upsertRecord(db, SESSION_COLLECTION, 's1', {
      id: 's1',
      cwd: '/work/demo',
      createdAt: '2026-12-30T00:00:00.000Z',
      updatedAt: '2026-12-30T00:00:00.000Z',
      sessionType: 'general_chat',
      workspaceId: 'ws-demo',
      tokenUsage: { totalInputTokens: 12_000, totalOutputTokens: 3_000 },
    });
    upsertRecord(db, SESSION_COLLECTION, 's2', {
      id: 's2',
      cwd: '/work/other',
      createdAt: '2026-12-30T00:00:00.000Z',
      updatedAt: '2026-12-30T00:00:00.000Z',
      sessionType: 'general_chat',
      repositoryId: 'octo/other',
      tokenUsage: { totalInputTokens: 999_999, totalOutputTokens: 999_999 },
    });

    const registry = new CommandRegistry();
    registerCommands(registry, { db, broadcast: () => undefined });
    expect(registry.has(REPOSITORY_COMMANDS.tokenUsage)).toBe(true);

    const ctx = { clientId: 'test', send: () => undefined, broadcast: () => undefined };
    const byOwnerRepo = (await registry.dispatch(
      REPOSITORY_COMMANDS.tokenUsage,
      { owner: 'octo', repo: 'demo' },
      ctx,
    )) as RepositoryTokenUsage;
    expect(byOwnerRepo).toEqual({
      repository: 'octo/demo',
      uploadedTokens: 12_000,
      downloadedTokens: 3_000,
      sessionCount: 1,
    });

    const byRepositoryId = (await registry.dispatch(
      REPOSITORY_COMMANDS.tokenUsage,
      { repository_id: 'octo/other' },
      ctx,
    )) as RepositoryTokenUsage;
    expect(byRepositoryId).toEqual({
      repository: 'octo/other',
      uploadedTokens: 999_999,
      downloadedTokens: 999_999,
      sessionCount: 1,
    });
  });
});

describe('R18-05 frontend token arrows contract', () => {
  it('normalizes token usage payloads and keeps zero defaults', () => {
    expect(normalizeRepositoryTokenUsage({ uploadedTokens: 1_500_000, downloadedTokens: '250000', sessionCount: 3 }, 'octo/demo')).toEqual({
      repository: 'octo/demo',
      uploadedTokens: 1_500_000,
      downloadedTokens: 250_000,
      sessionCount: 3,
    });
    expect(normalizeRepositoryTokenUsage(undefined, 'octo/demo')).toEqual({
      repository: 'octo/demo',
      uploadedTokens: 0,
      downloadedTokens: 0,
      sessionCount: 0,
    });
    expect(EMPTY_REPOSITORY_TOKEN_USAGE.uploadedTokens).toBe(0);
    expect(getRepositoryTokenUsage('octo/unknown')).toEqual(EMPTY_REPOSITORY_TOKEN_USAGE);
  });

  it('renders uploaded and downloaded arrow counts with full-number hover titles', () => {
    repositoryTokenStore.setState({
      usageByRepository: {
        'octo/demo': { repository: 'octo/demo', uploadedTokens: 1_230_000, downloadedTokens: 45_600, sessionCount: 2 },
      },
    });
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ['/octo/demo/pulse'] },
        createElement(RepositoryHeader, { repository: repository(), activeItem: 'pulse' }),
      ),
    );
    expect(html).toContain('data-testid="repo-token-usage"');
    expect(html).toContain('data-testid="repo-token-uploaded"');
    expect(html).toContain('data-testid="repo-token-downloaded"');
    expect(html).toContain('1.2M');
    expect(html).toContain('45.6K');
    expect(html).toContain('title="Uploaded tokens: 1,230,000 · Downloaded tokens: 45,600"');
    expect(html).toContain('aria-label="Uploaded tokens 1,230,000, downloaded tokens 45,600"');
    expect(html).toMatch(/TokenArrowUpIcon|M8\.53 1\.22/);
    expect(html).toMatch(/M8\.53 14\.78/);
    repositoryTokenStore.setState({ usageByRepository: {} });
  });

  it('renders zero arrows when the repository has no usage yet', () => {
    repositoryTokenStore.setState({ usageByRepository: {} });
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ['/octo/demo/pulse'] },
        createElement(RepositoryHeader, { repository: repository(), activeItem: 'pulse' }),
      ),
    );
    expect(html).toContain('data-testid="repo-token-usage"');
    expect(html).toContain('title="Uploaded tokens: 0 · Downloaded tokens: 0"');
    expect(html.match(/<span>0<\/span>/g)?.length).toBe(2);
  });

  it('keeps the usage chip after the Pulse tab and before the New button, styled tabular and muted', () => {
    const navSection = headerSource.slice(headerSource.indexOf('aria-label="Repository pages"'), headerSource.indexOf('data-testid="repository-header-action"'));
    const usageIndex = navSection.indexOf('data-testid="repo-token-usage"');
    expect(usageIndex).toBeGreaterThan(navSection.indexOf("key: 'pulse'") >= 0 ? 0 : navSection.indexOf('{navItems.map('));
    expect(navSection).not.toContain('PulseIcon');
    expect(headerSource.indexOf('data-testid="repo-token-usage"')).toBeLessThan(headerSource.indexOf('data-testid="repository-header-action"'));
    expect(navSection).toContain('tabular-nums');
    expect(navSection).toContain('text-muted');
    expect(navSection).toContain('TokenArrowUpIcon');
    expect(navSection).toContain('TokenArrowDownIcon');
    expect(headerSource).toContain('formatTokenCount(tokenUsage.uploadedTokens)');
    expect(headerSource).toContain('formatTokenCount(tokenUsage.downloadedTokens)');
    expect(headerSource).toContain('useEffect(() => watchRepositoryTokenUsage(repository.fullName), [repository.fullName]);');
  });

  it('defines dedicated arrow icons and a store that loads and refreshes usage', () => {
    expect(iconsSource).toContain("export const TokenArrowUpIcon = createIcon(");
    expect(iconsSource).toContain("export const TokenArrowDownIcon = createIcon(");
    expect(storeSource).toContain('REPOSITORY_COMMANDS.tokenUsage');
    expect(storeSource).toContain('export function watchRepositoryTokenUsage');
    expect(storeSource).toContain('SESSION_EVENTS.updated');
    expect(storeSource).toContain('SESSION_EVENTS.deleted');
    expect(storeSource).toContain('isUsageSessionEvent');
    expect(storeSource).toContain('export function useRepositoryTokenUsage');
  });
});
