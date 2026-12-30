import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  MENTION_MAX_DEPTH,
  MENTION_MAX_ITEMS,
  collectWorkspaceMentionItems,
  type WorkspaceDirectoryListing,
  type WorkspaceDirectoryLoader,
} from '../frontend/src/features/composer/useMentionItems';
import { resolveMentionWorkspaceId, selectRecentWorkspaceId } from '../frontend/src/stores/workspaceStore';
import type { WorkspaceState } from '../frontend/src/stores/workspaceStore';
import { RECURSIVE_LIST_MAX_DEPTH, listDirectoryRecursive } from '../backend/src/commands/workspaces';
import type { WorkspaceSummary } from '../shared/src/domain/workspaces';

function workspaceSummary(id: string, overrides: Partial<WorkspaceSummary> = {}): WorkspaceSummary {
  return {
    id,
    name: id,
    workspaceType: 'folder',
    lifecycleStatus: 'ready',
    isInitialized: true,
    displayPath: id,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('R11-04 mention collection depth', () => {
  it('uses a deep limit so files below three levels are listed', () => {
    expect(MENTION_MAX_DEPTH).toBeGreaterThanOrEqual(20);
    expect(MENTION_MAX_ITEMS).toBeGreaterThanOrEqual(20000);
    expect(RECURSIVE_LIST_MAX_DEPTH).toBeGreaterThanOrEqual(20);
  });

  it('collects files from nested directories deeper than three levels with the default depth', async () => {
    const tree: Record<string, Array<{ name: string; path: string; kind: 'file' | 'directory' }>> = {
      '': [{ name: 'src', path: 'src', kind: 'directory' }],
      src: [{ name: 'a', path: 'src/a', kind: 'directory' }],
      'src/a': [
        { name: 'b', path: 'src/a/b', kind: 'directory' },
        { name: 'a.ts', path: 'src/a/a.ts', kind: 'file' },
      ],
      'src/a/b': [{ name: 'c', path: 'src/a/b/c', kind: 'directory' }],
      'src/a/b/c': [{ name: 'd', path: 'src/a/b/c/d', kind: 'directory' }],
      'src/a/b/c/d': [
        { name: 'deep.ts', path: 'src/a/b/c/d/deep.ts', kind: 'file' },
        { name: 'sibling', path: 'src/a/b/c/d/sibling', kind: 'directory' },
      ],
      'src/a/b/c/d/sibling': [{ name: 'leaf.ts', path: 'src/a/b/c/d/sibling/leaf.ts', kind: 'file' }],
    };
    const seenPaths: string[] = [];
    const loader: WorkspaceDirectoryLoader = async (_workspaceId, dirPath = '') => {
      seenPaths.push(dirPath);
      return { path: dirPath, entries: tree[dirPath] ?? [] };
    };

    const items = await collectWorkspaceMentionItems('ws-1', { loader });
    const paths = items.map((item) => item.path);
    expect(paths).toContain('src/a/b/c/d/deep.ts');
    expect(paths).toContain('src/a/b/c/d/sibling/leaf.ts');
    expect(paths).toContain('src/a/a.ts');
    expect(seenPaths).toContain('src/a/b/c/d/sibling');
    expect(items.find((item) => item.path === 'src/a/b/c/d/deep.ts')).toMatchObject({
      id: 'file:src/a/b/c/d/deep.ts',
      label: 'deep.ts',
      kind: 'file',
      parentPath: 'src/a/b/c/d',
    });
    expect(items.some((item) => item.id === 'folder:src/a/b/c/d/sibling' && item.kind === 'folder')).toBe(true);
  });

  it('accepts a single recursive listing without walking folders again', async () => {
    const calls: string[] = [];
    const entries = [
      { name: 'src', path: 'src', kind: 'directory' as const },
      { name: 'a', path: 'src/a', kind: 'directory' as const },
      { name: 'b', path: 'src/a/b', kind: 'directory' as const },
      { name: 'c', path: 'src/a/b/c', kind: 'directory' as const },
      { name: 'd.ts', path: 'src/a/b/c/d.ts', kind: 'file' as const },
      { name: 'other', path: 'packages/other', kind: 'directory' as const },
      { name: 'index.ts', path: 'packages/other/index.ts', kind: 'file' as const },
    ];
    const loader: WorkspaceDirectoryLoader = async (_workspaceId, dirPath = '') => {
      calls.push(dirPath);
      const listing: WorkspaceDirectoryListing = { path: '', entries, recursive: true, truncated: false };
      return listing;
    };

    const items = await collectWorkspaceMentionItems('ws-1', { loader });
    expect(calls).toEqual(['']);
    const byPath = new Map(items.map((item) => [item.path, item]));
    expect(byPath.get('src/a/b/c/d.ts')).toMatchObject({ id: 'file:src/a/b/c/d.ts', parentPath: 'src/a/b/c' });
    expect(byPath.get('packages/other')).toMatchObject({ kind: 'folder', parentPath: 'packages' });
    expect(byPath.get('packages/other/index.ts')).toMatchObject({ kind: 'file', parentPath: 'packages/other' });
  });

  it('caps very large workspaces without throwing and keeps the first entries', async () => {
    const entries = Array.from({ length: 50 }, (_, index) => ({
      name: `file-${index}.ts`,
      path: `src/file-${index}.ts`,
      kind: 'file' as const,
    }));
    const loader: WorkspaceDirectoryLoader = async () => ({ path: '', entries, recursive: true });
    const items = await collectWorkspaceMentionItems('ws-1', { loader, maxItems: 10 });
    expect(items).toHaveLength(10);
  });

  it('still rethrows when the root cannot be listed', async () => {
    const loader: WorkspaceDirectoryLoader = async () => {
      throw new Error('Workspace not found.');
    };
    await expect(collectWorkspaceMentionItems('ws-missing', { loader })).rejects.toThrow('Workspace not found.');
  });
});

describe('R11-04 current workspace resolution', () => {
  it('prefers explicit workspace then session, active and most recent workspace', () => {
    const base = {
      explicitWorkspaceId: 'ws-explicit',
      sessionWorkspaceId: 'ws-session',
      activeWorkspaceId: 'ws-active',
      recentWorkspaceId: 'ws-recent',
    };
    expect(resolveMentionWorkspaceId(base)).toBe('ws-explicit');
    expect(resolveMentionWorkspaceId({ ...base, explicitWorkspaceId: undefined })).toBe('ws-session');
    expect(resolveMentionWorkspaceId({ ...base, explicitWorkspaceId: null, sessionWorkspaceId: '  ' })).toBe('ws-active');
    expect(resolveMentionWorkspaceId({ ...base, explicitWorkspaceId: '', sessionWorkspaceId: null, activeWorkspaceId: null })).toBe(
      'ws-recent',
    );
    expect(resolveMentionWorkspaceId({})).toBeNull();
  });

  it('picks the most recently opened non-archived workspace', () => {
    const state = {
      workspaceOrder: ['ws-old', 'ws-archived', 'ws-new'],
      workspacesById: {
        'ws-old': workspaceSummary('ws-old', { lastOpenedAt: '2026-12-01T00:00:00.000Z' }),
        'ws-archived': workspaceSummary('ws-archived', {
          lastOpenedAt: '2026-12-30T00:00:00.000Z',
          lifecycleStatus: 'archived',
          archivedAt: '2026-12-30T00:00:00.000Z',
        }),
        'ws-new': workspaceSummary('ws-new', { lastOpenedAt: '2026-12-20T00:00:00.000Z' }),
      },
    } as Pick<WorkspaceState, 'workspaceOrder' | 'workspacesById'>;
    expect(selectRecentWorkspaceId(state)).toBe('ws-new');
    expect(selectRecentWorkspaceId({ workspaceOrder: ['missing'], workspacesById: {} })).toBeNull();
  });
});

describe('R11-04 backend recursive workspace listing', () => {
  it('lists deep files, keeps dist/build and skips .git/node_modules', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'r11-mentions-'));
    try {
      const write = (relPath: string) => {
        const abs = path.join(root, relPath);
        mkdirSync(path.dirname(abs), { recursive: true });
        writeFileSync(abs, 'x', 'utf8');
      };
      write('README.md');
      write('src/a/b/c/d/e/deep.ts');
      write('src/index.ts');
      write('dist/bundle.js');
      write('build/out.js');
      write('node_modules/pkg/index.js');
      write('.git/HEAD');

      const listing = listDirectoryRecursive(root);
      const files = listing.entries.filter((entry) => entry.kind === 'file').map((entry) => entry.path);
      expect(listing.path).toBe('');
      expect(listing.truncated).toBe(false);
      expect(files).toContain('src/a/b/c/d/e/deep.ts');
      expect(files).toContain('src/index.ts');
      expect(files).toContain('dist/bundle.js');
      expect(files).toContain('build/out.js');
      expect(files.some((file) => file.startsWith('node_modules/'))).toBe(false);
      expect(files.some((file) => file.startsWith('.git/'))).toBe(false);
      const directories = listing.entries.filter((entry) => entry.kind === 'directory').map((entry) => entry.path);
      expect(directories).toContain('src/a/b/c/d/e');
      expect(directories).not.toContain('node_modules');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('honours maxDepth and maxEntries caps', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'r11-mentions-caps-'));
    try {
      const deep = path.join(root, 'a', 'b', 'c', 'd', 'deep.ts');
      mkdirSync(path.dirname(deep), { recursive: true });
      writeFileSync(deep, 'x', 'utf8');
      for (let index = 0; index < 10; index += 1) {
        writeFileSync(path.join(root, `file-${index}.ts`), 'x', 'utf8');
      }

      const shallow = listDirectoryRecursive(root, '', { maxDepth: 2 });
      expect(shallow.entries.some((entry) => entry.path === 'a/b/c/d/deep.ts')).toBe(false);

      const limited = listDirectoryRecursive(root, '', { maxEntries: 5 });
      expect(limited.truncated).toBe(true);
      expect(limited.entries).toHaveLength(5);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
