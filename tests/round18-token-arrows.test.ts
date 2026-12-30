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
  };
});

const {
  REPOSITORY_COMMANDS,
  aggregateRepositoryTokenUsage,
  normalizeRepositoryFullName,
  readSessionTokenUsage,
} = await import('../shared/src/domain/repositories');
const { CommandRegistry } = await import('../backend/src/registry');
const { registerCommands } = await import('../backend/src/commands/repositories');
import type { RepositoryTokenUsageResponse, RepositorySummary } from '../shared/src/domain/repositories';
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

function renderHeader(): string {
  return renderToStaticMarkup(
    createElement(
      MemoryRouter,
      { initialEntries: ['/octo/demo/pulse'] },
      createElement(RepositoryHeader, { repository: repository(), activeItem: 'pulse' }),
    ),
  );
}

describe('R18-05 token aggregation (shared with R18-17)', () => {
  it('exposes the read-only repo_token_usage command', () => {
    expect(REPOSITORY_COMMANDS.tokenUsage).toBe('repo_token_usage');
  });

  it('aggregates uploaded/downloaded tokens by repository and workspace', () => {
    const result = aggregateRepositoryTokenUsage(
      [
        { repositoryId: 'octo/demo', tokenUsage: { totalInputTokens: 1_200_000, totalOutputTokens: 300_000 } },
        { workspaceId: 'ws-demo', tokenUsage: { totalInputTokens: 50_000, totalOutputTokens: 25_000 } },
        { repositoryId: 'octo/other', tokenUsage: { totalInputTokens: 9_000_000, totalOutputTokens: 9_000_000 } },
        { workspaceId: 'ws-other', tokenUsage: { totalInputTokens: 100, totalOutputTokens: 5 } },
        { repositoryId: 'OCTO/DEMO', tokenUsage: { totalInputTokens: 4_000, totalOutputTokens: 900 } },
      ],
      {
        repositoryFullName: 'octo/demo',
        workspaceRepositories: { 'ws-demo': 'octo/demo', 'ws-other': 'octo/other' },
      },
    );
    expect(result).toEqual({ inputTokens: 1_254_000, outputTokens: 325_900, cachedTokens: 0, reasoningTokens: 0, sessionCount: 3 });
  });

  it('normalizes repository names and ignores sessions without token usage', () => {
    expect(normalizeRepositoryFullName('https://github.com/Octo/Demo.git')).toBe('Octo/Demo');
    expect(normalizeRepositoryFullName('git@github.com:Octo/Demo.git')).toBe('Octo/Demo');
    expect(readSessionTokenUsage(null)).toBeNull();
    expect(
      aggregateRepositoryTokenUsage([{ repositoryId: 'octo/demo', tokenUsage: null }], { repositoryFullName: 'octo/demo' }),
    ).toEqual(EMPTY_REPOSITORY_TOKEN_USAGE);
  });
});

describe('R18-05 backend command registration (repo_token_usage)', () => {
  it('registers repo_token_usage via repositories commands and dispatches aggregated totals', async () => {
    const db = {
      kv: new Map<string, string>(),
      records: new Map<string, { collection: string; id: string; data: string; updated_at: string }>(),
      prepare: () => ({ run: () => undefined }),
    };
    const put = (collection: string, id: string, data: unknown) => {
      db.records.set(`${collection}\u0000${id}`, { collection, id, data: JSON.stringify(data), updated_at: '2026-12-30T00:00:00.000Z' });
    };
    put('workspaces', 'ws-demo', { id: 'ws-demo', name: 'demo', path: '/work/demo', repositoryFullName: 'octo/demo' });
    put('sessions', 's1', { id: 's1', workspaceId: 'ws-demo', tokenUsage: { totalInputTokens: 12_000, totalOutputTokens: 3_000 } });
    put('sessions', 's2', { id: 's2', repositoryId: 'octo/other', tokenUsage: { totalInputTokens: 999_999, totalOutputTokens: 999_999 } });

    const registry = new CommandRegistry();
    registerCommands(registry, { db: db as never, broadcast: () => undefined });
    expect(registry.has(REPOSITORY_COMMANDS.tokenUsage)).toBe(true);

    const ctx = { clientId: 'test', send: () => undefined, broadcast: () => undefined };
    const byOwnerRepo = (await registry.dispatch(REPOSITORY_COMMANDS.tokenUsage, { owner: 'octo', repo: 'demo' }, ctx)) as RepositoryTokenUsageResponse;
    expect(byOwnerRepo).toEqual({ inputTokens: 12_000, outputTokens: 3_000, cachedTokens: 0, reasoningTokens: 0, sessionCount: 1 });

    const byWorkspace = (await registry.dispatch(REPOSITORY_COMMANDS.tokenUsage, { workspace_id: 'ws-demo' }, ctx)) as RepositoryTokenUsageResponse;
    expect(byWorkspace.inputTokens).toBe(12_000);
  });
});

describe('R18-05 frontend token arrows contract', () => {
  it('normalizes token usage payloads and keeps zero defaults', () => {
    expect(normalizeRepositoryTokenUsage({ inputTokens: 1_500_000, outputTokens: '250000', cachedTokens: 5, reasoningTokens: 6, sessionCount: 3 })).toEqual({
      inputTokens: 1_500_000,
      outputTokens: 250_000,
      cachedTokens: 5,
      reasoningTokens: 6,
      sessionCount: 3,
    });
    expect(normalizeRepositoryTokenUsage(undefined)).toEqual(EMPTY_REPOSITORY_TOKEN_USAGE);
    expect(getRepositoryTokenUsage('octo/unknown')).toEqual(EMPTY_REPOSITORY_TOKEN_USAGE);
  });

  it('renders uploaded and downloaded arrow counts with full-number hover titles', () => {
    repositoryTokenStore.setState({
      usageByRepository: {
        'octo/demo': { inputTokens: 1_230_000, outputTokens: 45_600, cachedTokens: 0, reasoningTokens: 0, sessionCount: 2 },
      },
    });
    const html = renderHeader();
    expect(html).toContain('data-testid="repo-token-usage"');
    expect(html).toContain('data-testid="repo-token-uploaded"');
    expect(html).toContain('data-testid="repo-token-downloaded"');
    expect(html).toContain('1.2M');
    expect(html).toContain('45.6K');
    expect(html).toContain('title="Uploaded tokens: 1,230,000 · Downloaded tokens: 45,600"');
    expect(html).toContain('aria-label="Uploaded tokens 1,230,000, downloaded tokens 45,600"');
    expect(html).toMatch(/M8\.53 1\.22/);
    expect(html).toMatch(/M8\.53 14\.78/);
    repositoryTokenStore.setState({ usageByRepository: {} });
  });

  it('renders zero arrows when the repository has no usage yet', () => {
    repositoryTokenStore.setState({ usageByRepository: {} });
    const html = renderHeader();
    expect(html).toContain('data-testid="repo-token-usage"');
    expect(html).toContain('title="Uploaded tokens: 0 · Downloaded tokens: 0"');
    expect(html.match(/<span>0<\/span>/g)?.length).toBe(2);
  });

  it('keeps the usage chip after the Pulse tab and before the New button, styled tabular and muted', () => {
    const navSection = headerSource.slice(headerSource.indexOf('aria-label="Repository pages"'), headerSource.indexOf('data-testid="repository-header-action"'));
    const usageIndex = navSection.indexOf('data-testid="repo-token-usage"');
    expect(usageIndex).toBeGreaterThan(0);
    expect(navSection).not.toContain('PulseIcon');
    expect(headerSource.indexOf('data-testid="repo-token-usage"')).toBeLessThan(headerSource.indexOf('data-testid="repository-header-action"'));
    expect(navSection).toContain('tabular-nums');
    expect(navSection).toContain('text-muted');
    expect(navSection).toContain('TokenArrowUpIcon');
    expect(navSection).toContain('TokenArrowDownIcon');
    expect(headerSource).toContain('formatTokenCount(tokenUsage.inputTokens)');
    expect(headerSource).toContain('formatTokenCount(tokenUsage.outputTokens)');
    expect(headerSource).toContain('useEffect(() => watchRepositoryTokenUsage(repository.fullName), [repository.fullName]);');
  });

  it('defines dedicated arrow icons and a store that loads and refreshes usage', () => {
    expect(iconsSource).toContain('export const TokenArrowUpIcon = createIcon(');
    expect(iconsSource).toContain('export const TokenArrowDownIcon = createIcon(');
    expect(storeSource).toContain('REPOSITORY_COMMANDS.tokenUsage');
    expect(storeSource).toContain('export function watchRepositoryTokenUsage');
    expect(storeSource).toContain('SESSION_EVENTS.updated');
    expect(storeSource).toContain('SESSION_EVENTS.deleted');
    expect(storeSource).toContain('isUsageSessionEvent');
    expect(storeSource).toContain('export function useRepositoryTokenUsage');
  });
});
