import fs from 'node:fs';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import {
  MENTION_MAX_DEPTH,
  MENTION_WORKSPACE_NOT_FOUND,
  collectWorkspaceMentionItems,
  type WorkspaceDirectoryLoader,
} from '../frontend/src/features/composer/useMentionItems';
import {
  matchWorkspaceId,
  resolveMentionWorkspaceId,
  type MentionWorkspaceCollection,
} from '../frontend/src/stores/workspaceStore';
import { WORKSPACE_COMMANDS, type WorkspaceSummary } from '../shared/src/domain/workspaces';
import {
  findWorkspaceByReference,
  listDirectoryRecursive,
  registerCommands,
} from '../backend/src/commands/workspaces';
import { CommandRegistry } from '../backend/src/registry';

const ROOT = path.resolve(__dirname, '..');
const COMPOSER_DIR = path.join(ROOT, 'frontend/src/features/composer');

function readSource(...segments: string[]): string {
  return fs.readFileSync(path.join(ROOT, ...segments), 'utf8').replace(/\r\n/g, '\n');
}

function workspaceSummary(id: string, overrides: Partial<WorkspaceSummary> = {}): WorkspaceSummary {
  return {
    id,
    name: id,
    workspaceType: 'folder',
    lifecycleStatus: 'ready',
    isInitialized: true,
    displayPath: `/work/${id}`,
    path: `/work/${id}`,
    lastOpenedAt: '2026-01-01T00:00:00.000Z',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('R13-04 mention workspace resolution', () => {
  const workspaces: MentionWorkspaceCollection = [
    workspaceSummary('ws-active', { name: 'Active Repo', path: 'C:\\work\\active', displayPath: 'C:\\work\\active' }),
    workspaceSummary('ws-recent', {
      name: 'Recent Repo',
      path: '/home/dev/recent',
      displayPath: '/home/dev/recent',
      lastOpenedAt: '2026-12-30T00:00:00.000Z',
    }),
  ];

  it('keeps the legacy priority when no workspace list is known', () => {
    expect(
      resolveMentionWorkspaceId({
        explicitWorkspaceId: 'ws-explicit',
        sessionWorkspaceId: 'ws-session',
        activeWorkspaceId: 'ws-active',
        recentWorkspaceId: 'ws-recent',
      }),
    ).toBe('ws-explicit');
  });

  it('skips a stale session workspace id and falls back to a real workspace', () => {
    expect(
      resolveMentionWorkspaceId(
        {
          explicitWorkspaceId: 'ws-deleted',
          sessionWorkspaceId: 'ws-deleted',
          activeWorkspaceId: 'ws-active',
          recentWorkspaceId: 'ws-recent',
        },
        workspaces,
      ),
    ).toBe('ws-active');
    expect(
      resolveMentionWorkspaceId(
        {
          sessionWorkspaceId: 'ws-deleted',
          recentWorkspaceId: 'ws-recent',
        },
        workspaces,
      ),
    ).toBe('ws-recent');
  });

  it('maps workspace paths, display names and repository names to the canonical id', () => {
    expect(
      resolveMentionWorkspaceId({ explicitWorkspaceId: 'c:/work/active/' }, workspaces),
    ).toBe('ws-active');
    expect(
      resolveMentionWorkspaceId({ explicitWorkspaceId: '/home/dev/recent' }, workspaces),
    ).toBe('ws-recent');
    expect(resolveMentionWorkspaceId({ sessionWorkspacePath: 'C:\\work\\active' }, workspaces)).toBe('ws-active');
    expect(resolveMentionWorkspaceId({ sessionWorkspaceId: 'Recent Repo' }, workspaces)).toBe('ws-recent');
  });

  it('returns null when every candidate is stale and known workspaces exist', () => {
    expect(
      resolveMentionWorkspaceId(
        { explicitWorkspaceId: 'ws-gone', sessionWorkspaceId: 'ws-gone-2', activeWorkspaceId: null, recentWorkspaceId: null },
        workspaces,
      ),
    ).toBeNull();
  });

  it('matches ids, paths and unambiguous names without guessing duplicates', () => {
    expect(matchWorkspaceId('ws-recent', workspaces)).toBe('ws-recent');
    expect(matchWorkspaceId('WS-RECENT', workspaces)).toBe('ws-recent');
    expect(matchWorkspaceId('Active Repo', workspaces)).toBe('ws-active');
    const duplicates = [
      workspaceSummary('ws-1', { name: 'same' }),
      workspaceSummary('ws-2', { name: 'same' }),
    ];
    expect(matchWorkspaceId('same', duplicates)).toBeNull();
  });

  it('exposes a clear missing-workspace error constant for the Library state', () => {
    expect(MENTION_WORKSPACE_NOT_FOUND).toBe('Workspace not found.');
  });
});

describe('R13-04 Library file listing', () => {
  it('walks nested folders recursively by default and keeps files and folders', async () => {
    const tree: Record<string, Array<{ name: string; path: string; kind: 'file' | 'directory' }>> = {
      '': [
        { name: 'src', path: 'src', kind: 'directory' },
        { name: 'README.md', path: 'README.md', kind: 'file' },
      ],
      src: [{ name: 'nested', path: 'src/nested', kind: 'directory' }],
      'src/nested': [{ name: 'deep.ts', path: 'src/nested/deep.ts', kind: 'file' }],
    };
    const calls: string[] = [];
    const loader: WorkspaceDirectoryLoader = async (_workspaceId, dirPath = '') => {
      calls.push(dirPath);
      return { path: dirPath, entries: tree[dirPath] ?? [], recursive: false };
    };
    expect(MENTION_MAX_DEPTH).toBeGreaterThanOrEqual(20);
    const items = await collectWorkspaceMentionItems('ws-recent', { loader });
    expect(calls).toEqual(['', 'src', 'src/nested']);
    expect(items.map((item) => item.id)).toEqual([
      'folder:src/nested',
      'folder:src',
      'file:src/nested/deep.ts',
      'file:README.md',
    ]);
    expect(items.find((item) => item.path === 'src/nested/deep.ts')?.parentPath).toBe('src/nested');
  });

  it('accepts one recursive listing and surfaces root errors', async () => {
    const entries = [
      { name: 'src', path: 'src', kind: 'directory' as const },
      { name: 'index.ts', path: 'src/index.ts', kind: 'file' as const },
    ];
    const calls: string[] = [];
    const loader: WorkspaceDirectoryLoader = async (_workspaceId, dirPath = '') => {
      calls.push(dirPath);
      return { path: '', entries, recursive: true, truncated: false };
    };
    const items = await collectWorkspaceMentionItems('ws-recent', { loader });
    expect(calls).toEqual(['']);
    expect(items.map((item) => item.path)).toContain('src/index.ts');
    const failing: WorkspaceDirectoryLoader = async () => {
      throw new Error('Workspace not found.');
    };
    await expect(collectWorkspaceMentionItems('ws-missing', { loader: failing })).rejects.toThrow('Workspace not found.');
  });

  it('wires the composer hook to validate against known workspaces and retry cleanly', () => {
    const hook = readSource('frontend/src/features/composer/useMentionItems.ts');
    expect(hook).toContain('sessionWorkspacePath');
    expect(hook).toContain('hasKnownWorkspaces ? knownWorkspaces : null');
    expect(hook).toContain('void loadWorkspaces()');
    expect(hook).toContain('setReloadToken((token) => token + 1)');
    expect(hook).toContain('MENTION_WORKSPACE_NOT_FOUND');

    const composer = readSource('frontend/src/features/composer/MessageComposer.tsx');
    expect(composer).toMatch(/workspaceId:\s*activeWorkspaceId\s*\?\?\s*undefined/);
    expect(composer).toContain('error={libraryMentionState.error}');
    expect(composer).toContain('onReload={libraryMentionState.reload}');

    const menu = readSource('frontend/src/features/composer/LibraryMenu.tsx');
    expect(menu).toContain('role="alert"');
    expect(menu).toContain('data-library-retry=""');
    expect(menu).toContain('onClick={onReload}');
    expect(menu).toContain('LIBRARY_MENU_TEXT.retry');
    expect(menu).toContain('FileTypeIcon');
  });
});

function createWorkspaceDb(rows: Array<{ id: string; data: Record<string, unknown> }>): DatabaseSync {
  const payload = rows.map((row) => ({ id: row.id, data: JSON.stringify(row.data) }));
  return {
    prepare(sql: string) {
      return {
        all(collection: string) {
          if (!sql.includes('SELECT data FROM records WHERE collection = ?') || collection !== 'workspaces') return [];
          return payload.map((row) => ({ data: row.data }));
        },
        get(collection: string, id: string) {
          if (!sql.includes('SELECT data FROM records WHERE collection = ? AND id = ?') || collection !== 'workspaces') return undefined;
          const match = payload.find((row) => row.id === id);
          return match ? { data: match.data } : undefined;
        },
        run() {
          return { changes: 0 };
        },
      };
    },
  } as unknown as DatabaseSync;
}

describe('R13-04 backend list_files fallbacks', () => {
  it('resolves a workspace reference by id, path and unique name', () => {
    const records = [
      { id: 'ws-1', name: 'Alpha', path: '/work/alpha', repositoryFullName: 'octo/alpha' },
      { id: 'ws-2', name: 'Beta', path: '/work/beta', repositoryFullName: null },
    ];
    expect(findWorkspaceByReference(records, 'ws-2')?.id).toBe('ws-2');
    expect(findWorkspaceByReference(records, '/work/alpha')?.id).toBe('ws-1');
    expect(findWorkspaceByReference(records, 'Alpha')?.id).toBe('ws-1');
    expect(findWorkspaceByReference(records, 'octo/alpha')?.id).toBe('ws-1');
    expect(findWorkspaceByReference(records, 'beta')?.id).toBe('ws-2');
    expect(findWorkspaceByReference(records, 'ws-missing')).toBeNull();
  });

  it('lists nested files recursively through the list_files command and reports missing workspaces', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'r13-library-'));
    try {
      const deep = path.join(root, 'src', 'nested', 'deep.ts');
      mkdirSync(path.dirname(deep), { recursive: true });
      writeFileSync(deep, 'export const deep = 1;\n', 'utf8');
      writeFileSync(path.join(root, 'README.md'), '# demo\n', 'utf8');

      const direct = listDirectoryRecursive(root);
      expect(direct.entries.map((entry) => entry.path)).toEqual(
        expect.arrayContaining(['README.md', 'src', 'src/nested', 'src/nested/deep.ts']),
      );

      const registry = new CommandRegistry();
      const db = createWorkspaceDb([
        {
          id: 'ws-real',
          data: { id: 'ws-real', name: 'Demo Repo', path: root, repositoryFullName: 'octo/demo', lastOpenedAt: '2026-12-30T00:00:00.000Z' },
        },
      ]);
      registerCommands(registry, { db, broadcast: () => undefined });
      const ctx = { clientId: 'test', send: () => undefined, broadcast: () => undefined };

      const byId = (await registry.dispatch(WORKSPACE_COMMANDS.listFiles, { id: 'ws-real', recursive: true }, ctx)) as {
        entries: Array<{ path: string }>;
      };
      expect(byId.entries.map((entry) => entry.path)).toContain('src/nested/deep.ts');

      const byPath = (await registry.dispatch(
        WORKSPACE_COMMANDS.listFiles,
        { id: root, recursive: true },
        ctx,
      )) as { entries: Array<{ path: string }> };
      expect(byPath.entries.map((entry) => entry.path)).toContain('README.md');

      const byName = (await registry.dispatch(
        WORKSPACE_COMMANDS.listFiles,
        { id: 'Demo Repo', recursive: true },
        ctx,
      )) as { entries: Array<{ path: string }> };
      expect(byName.entries.map((entry) => entry.path)).toContain('src/nested/deep.ts');

      await expect(
        registry.dispatch(WORKSPACE_COMMANDS.listFiles, { id: 'ws-missing', recursive: true }, ctx),
      ).rejects.toMatchObject({ message: 'Workspace not found.', code: 'workspace_not_found' });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
