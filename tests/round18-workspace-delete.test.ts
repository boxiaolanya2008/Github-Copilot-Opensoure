import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkspaceSummary } from '../shared/src/domain/workspaces';

const invokeMock = vi.fn();
const listeners = new Set<(event: Record<string, unknown>) => void>();

vi.mock('@/protocol/client', () => ({
  wsInvoke: (...args: unknown[]) => invokeMock(...args),
  onServerEvent: (handler: (event: Record<string, unknown>) => void) => {
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  },
}));

const {
  applyWorkspaceEvent,
  deleteWorkspace,
  workspaceStore,
} = await import('../frontend/src/stores/workspaceStore');
const {
  WORKSPACE_COMMANDS,
  WORKSPACE_DELETE_ACTION_LABEL,
  WORKSPACE_DELETE_NOTE,
  WORKSPACE_DELETE_TITLE,
  buildWorkspaceDeleteConfirmation,
  workspaceDeleteAffectsSessions,
  workspaceDeleteDetachedSessionCount,
} = await import('../shared/src/domain/workspaces');
const { registerCommands } = await import('../backend/src/commands/workspaces');
const { CommandRegistry } = await import('../backend/src/registry');

function createFakeDb() {
  interface Row {
    data: string;
  }
  const records = new Map<string, Row>();
  const kv = new Map<string, string>();
  const key = (collection: string, id: string) => `${collection}\u0000${id}`;
  const db = {
    prepare(sql: string) {
      if (sql.startsWith('SELECT data FROM records WHERE collection = ? AND id = ?')) {
        return {
          get: (collection: string, id: string) => {
            const row = records.get(key(collection, id));
            return row ? { data: row.data } : undefined;
          },
        };
      }
      if (sql.startsWith('SELECT data FROM records WHERE collection = ?')) {
        return {
          all: (collection: string) =>
            [...records.entries()]
              .filter(([entryKey]) => entryKey.startsWith(`${collection}\u0000`))
              .map(([, row]) => ({ data: row.data })),
        };
      }
      if (sql.startsWith('INSERT INTO records')) {
        return {
          run: (collection: string, id: string, data: string) => {
            records.set(key(collection, id), { data });
            return { changes: 1 };
          },
        };
      }
      if (sql.startsWith('DELETE FROM records')) {
        return {
          run: (collection: string, id: string) => ({ changes: records.delete(key(collection, id)) ? 1 : 0 }),
        };
      }
      if (sql.startsWith('SELECT value FROM kv WHERE key = ?')) {
        return {
          get: (kvKey: string) => {
            const value = kv.get(kvKey);
            return value === undefined ? undefined : { value };
          },
        };
      }
      if (sql.startsWith('INSERT INTO kv')) {
        return {
          run: (kvKey: string, value: string) => {
            kv.set(kvKey, value);
            return { changes: 1 };
          },
        };
      }
      throw new Error(`Unexpected SQL in fake db: ${sql}`);
    },
  };
  return { db: db as unknown as DatabaseSync, records, kv };
}

function backendWith(workspaces: Array<Record<string, unknown>>, sessions: Array<Record<string, unknown>> = []) {
  const fake = createFakeDb();
  for (const workspace of workspaces) {
    fake.records.set(`workspaces\u0000${String(workspace.id)}`, { data: JSON.stringify(workspace) });
  }
  for (const session of sessions) {
    fake.records.set(`sessions\u0000${String(session.id)}`, { data: JSON.stringify(session) });
  }
  const registry = new CommandRegistry();
  const broadcasts: Array<Record<string, unknown>> = [];
  registerCommands(registry, { db: fake.db, broadcast: (payload) => broadcasts.push(payload as Record<string, unknown>) });
  const ctx = { clientId: 'test', send: () => undefined, broadcast: () => undefined };
  return { ...fake, registry, broadcasts, invoke: (type: string, params: Record<string, unknown> = {}) => registry.dispatch(type, params, ctx) };
}

const WORKSPACE_ROW = {
  id: 'ws-1',
  name: 'demo',
  path: '/tmp/demo',
  isGit: true,
  branch: 'main',
  baseBranch: 'main',
  remoteUrl: null,
  repositoryFullName: 'octo/demo',
  lastOpenedAt: '2026-12-30T00:00:00.000Z',
  createdAt: '2026-12-30T00:00:00.000Z',
  updatedAt: '2026-12-30T00:00:00.000Z',
  archivedAt: null,
  pinned: false,
  layout: null,
};

const SESSION_ROW = {
  id: 'sess-1',
  title: 'Session one',
  cwd: '/tmp/demo',
  workspaceId: 'ws-1',
  workspaceName: 'demo',
  workspacePath: '/tmp/demo',
  createdAt: '2026-12-30T00:00:00.000Z',
  updatedAt: '2026-12-30T00:00:00.000Z',
};

function workspaceSummary(id: string, overrides: Partial<WorkspaceSummary> = {}): WorkspaceSummary {
  return {
    id,
    name: id,
    workspaceType: 'folder',
    lifecycleStatus: 'ready',
    isInitialized: true,
    displayPath: `/work/${id}`,
    path: `/work/${id}`,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('R18-20 workspace delete command', () => {
  it('registers delete_workspace under the deleteWorkspace constant', () => {
    expect(WORKSPACE_COMMANDS.deleteWorkspace).toBe('delete_workspace');
    const backend = backendWith([WORKSPACE_ROW]);
    expect(backend.registry.has('delete_workspace')).toBe(true);
    expect(backend.registry.has('workspaces.delete')).toBe(true);
  });

  it('removes the record, keeps the folder on disk and reports the result', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'r18-ws-delete-'));
    try {
      const backend = backendWith([{ ...WORKSPACE_ROW, path: root, name: 'keep-me' }]);
      const result = (await backend.invoke('delete_workspace', { workspace_id: 'ws-1' })) as Record<string, unknown>;
      expect(result.deleted).toBe(true);
      expect(result.workspace_id).toBe('ws-1');
      expect(result.name).toBe('keep-me');
      expect(result.filesDeleted).toBe(false);
      expect(backend.records.has('workspaces\u0000ws-1')).toBe(false);
      expect(existsSync(root)).toBe(true);
      expect(backend.broadcasts).toContainEqual(
        expect.objectContaining({ type: 'workspace_deleted', workspace_id: 'ws-1', detached_session_ids: [] }),
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('detaches associated sessions instead of deleting them and clears their read state', async () => {
    const backend = backendWith([WORKSPACE_ROW], [
      SESSION_ROW,
      { ...SESSION_ROW, id: 'sess-2', workspaceId: 'ws-other', title: 'Other' },
    ]);
    backend.kv.set('sessions:read-states', JSON.stringify({ 'sess-1': { session_id: 'sess-1', is_read: true }, 'sess-2': { session_id: 'sess-2', is_read: false } }));
    const result = (await backend.invoke('delete_workspace', { workspace_id: 'ws-1' })) as {
      detachedSessionIds: string[];
      detachedSessionCount: number;
    };
    expect(result.detachedSessionIds).toEqual(['sess-1']);
    expect(result.detachedSessionCount).toBe(1);

    const detached = JSON.parse(backend.records.get('sessions\u0000sess-1')!.data) as Record<string, unknown>;
    expect(detached.workspaceId).toBeUndefined();
    expect(detached.workspaceName).toBeUndefined();
    expect(detached.workspacePath).toBeUndefined();
    expect(detached.title).toBe('Session one');

    const other = JSON.parse(backend.records.get('sessions\u0000sess-2')!.data) as Record<string, unknown>;
    expect(other.workspaceId).toBe('ws-other');

    const states = JSON.parse(backend.kv.get('sessions:read-states')!) as Record<string, unknown>;
    expect(states['sess-1']).toBeUndefined();
    expect(states['sess-2']).toBeDefined();

    expect(backend.broadcasts).toContainEqual(
      expect.objectContaining({ type: 'session_updated', session_id: 'sess-1', session: expect.objectContaining({ id: 'sess-1' }) }),
    );
    expect(backend.broadcasts).toContainEqual(expect.objectContaining({ type: 'general_chat_sessions_changed' }));
  });

  it('accepts the id parameter alias and fails with workspace_not_found', async () => {
    const backend = backendWith([WORKSPACE_ROW]);
    await backend.invoke(WORKSPACE_COMMANDS.remove, { id: 'ws-1' });
    expect(backend.records.has('workspaces\u0000ws-1')).toBe(false);
    await expect(backend.invoke('delete_workspace', { workspace_id: 'ws-1' })).rejects.toMatchObject({ code: 'workspace_not_found' });
    await expect(backend.invoke('delete_workspace', {})).rejects.toMatchObject({ code: 'invalid_params' });
  });
});

describe('R18-20 workspace delete confirmation helpers', () => {
  it('counts affected sessions from sessionCount, sessionIds or sessionId', () => {
    expect(workspaceDeleteDetachedSessionCount(workspaceSummary('a'))).toBe(0);
    expect(workspaceDeleteDetachedSessionCount(workspaceSummary('a', { sessionCount: 3, sessionIds: ['x'] }))).toBe(3);
    expect(workspaceDeleteDetachedSessionCount(workspaceSummary('a', { sessionIds: ['x', 'y'] }))).toBe(2);
    expect(workspaceDeleteDetachedSessionCount(workspaceSummary('a', { sessionId: 's' }))).toBe(1);
    expect(workspaceDeleteDetachedSessionCount(null)).toBe(0);
    expect(workspaceDeleteAffectsSessions(workspaceSummary('a', { sessionCount: 1 }))).toBe(true);
    expect(workspaceDeleteAffectsSessions(workspaceSummary('a'))).toBe(false);
  });

  it('builds confirmation copy stating the folder is kept and sessions are detached', () => {
    const none = buildWorkspaceDeleteConfirmation(workspaceSummary('a', { name: 'Alpha', path: 'C:/work/alpha' }));
    expect(none.title).toBe(WORKSPACE_DELETE_TITLE);
    expect(none.actionLabel).toBe(WORKSPACE_DELETE_ACTION_LABEL);
    expect(none.danger).toBe(true);
    expect(none.body).toContain('C:/work/alpha');
    expect(none.body).toContain(WORKSPACE_DELETE_NOTE);
    expect(none.detachedSessionCount).toBe(0);
    expect(none.affectsSessions).toBe(false);
    expect(none.body).not.toContain('session is kept');

    const one = buildWorkspaceDeleteConfirmation(workspaceSummary('a', { name: 'Alpha', sessionCount: 1 }));
    expect(one.detachedSessionCount).toBe(1);
    expect(one.affectsSessions).toBe(true);
    expect(one.body).toContain('Its 1 session is kept');

    const many = buildWorkspaceDeleteConfirmation(workspaceSummary('a', { name: 'Alpha', sessionCount: 4 }));
    expect(many.body).toContain('Its 4 sessions are kept');
  });
});

describe('R18-20 workspaceStore.deleteWorkspace', () => {
  beforeEach(() => {
    invokeMock.mockReset();
    workspaceStore.setState({
      workspacesById: {},
      workspaceOrder: [],
      activeWorkspaceId: null,
      tabsByWorkspace: {},
      activeTabByWorkspace: {},
      changesByWorkspace: {},
      isGitByWorkspace: {},
      agentViewByWorkspace: {},
      sessionsByWorkspace: {},
      error: null,
    });
  });

  function seed() {
    const alpha = workspaceSummary('ws-alpha', { name: 'Alpha' });
    const beta = workspaceSummary('ws-beta', { name: 'Beta' });
    const gamma = workspaceSummary('ws-gamma', { name: 'Gamma' });
    workspaceStore.setState({
      workspacesById: { 'ws-alpha': alpha, 'ws-beta': beta, 'ws-gamma': gamma },
      workspaceOrder: ['ws-alpha', 'ws-beta', 'ws-gamma'],
      activeWorkspaceId: 'ws-beta',
      tabsByWorkspace: { 'ws-beta': [{ id: 'files', kind: 'files', label: 'Files', closeable: false }] },
      activeTabByWorkspace: { 'ws-beta': 'files' },
      changesByWorkspace: { 'ws-beta': { workspaceId: 'ws-beta', branch: 'main', baseBranch: 'main', files: [], insertions: 0, deletions: 0, updatedAt: '' } },
      isGitByWorkspace: { 'ws-beta': true },
      agentViewByWorkspace: { 'ws-beta': 'changes' },
      sessionsByWorkspace: { 'ws-beta': [{ id: 's1', workspaceId: 'ws-beta', createdAt: '', updatedAt: '' }] },
      error: null,
    });
  }

  it('removes the workspace optimistically before the backend responds', async () => {
    seed();
    let resolveInvoke: (value: unknown) => void = () => undefined;
    invokeMock.mockImplementationOnce(() => new Promise((resolve) => { resolveInvoke = resolve; }));

    const pending = deleteWorkspace('ws-beta');
    expect(invokeMock).toHaveBeenCalledWith('delete_workspace', { workspace_id: 'ws-beta' });
    const optimistic = workspaceStore.getState();
    expect(optimistic.workspacesById['ws-beta']).toBeUndefined();
    expect(optimistic.workspaceOrder).toEqual(['ws-alpha', 'ws-gamma']);
    expect(optimistic.activeWorkspaceId).toBeNull();
    expect(optimistic.tabsByWorkspace['ws-beta']).toBeUndefined();
    expect(optimistic.sessionsByWorkspace['ws-beta']).toBeUndefined();

    resolveInvoke({ workspace_id: 'ws-beta', deleted: true, detachedSessionIds: [], detachedSessionCount: 0, filesDeleted: false });
    await expect(pending).resolves.toBe(true);
    expect(workspaceStore.getState().error).toBeNull();
    expect(workspaceStore.getState().workspacesById['ws-beta']).toBeUndefined();
  });

  it('rolls back the workspace and its per-workspace state in place when the command fails', async () => {
    seed();
    invokeMock.mockRejectedValueOnce(new Error('Workspace not found.'));

    const ok = await deleteWorkspace('ws-beta');
    expect(ok).toBe(false);
    const state = workspaceStore.getState();
    expect(state.workspacesById['ws-beta']?.name).toBe('Beta');
    expect(state.workspaceOrder).toEqual(['ws-alpha', 'ws-beta', 'ws-gamma']);
    expect(state.activeWorkspaceId).toBe('ws-beta');
    expect(state.tabsByWorkspace['ws-beta']).toHaveLength(1);
    expect(state.activeTabByWorkspace['ws-beta']).toBe('files');
    expect(state.changesByWorkspace['ws-beta']?.branch).toBe('main');
    expect(state.isGitByWorkspace['ws-beta']).toBe(true);
    expect(state.agentViewByWorkspace['ws-beta']).toBe('changes');
    expect(state.sessionsByWorkspace['ws-beta']).toHaveLength(1);
    expect(state.error).toBe('Workspace not found.');
  });

  it('keeps another workspace active when deleting a non-active one', async () => {
    seed();
    invokeMock.mockResolvedValueOnce({ deleted: true });
    await expect(deleteWorkspace('ws-alpha')).resolves.toBe(true);
    const state = workspaceStore.getState();
    expect(state.workspaceOrder).toEqual(['ws-beta', 'ws-gamma']);
    expect(state.activeWorkspaceId).toBe('ws-beta');
  });

  it('works when deleting a workspace that is not in the store', async () => {
    invokeMock.mockRejectedValueOnce(new Error('Workspace not found.'));
    await expect(deleteWorkspace('ws-missing')).resolves.toBe(false);
    expect(workspaceStore.getState().workspaceOrder).toEqual([]);
    expect(workspaceStore.getState().error).toBe('Workspace not found.');
  });

  it('applies a workspace_deleted server event by removing the record and clearing activeWorkspaceId', () => {
    seed();
    applyWorkspaceEvent({ type: 'workspace_deleted', workspace_id: 'ws-beta' });
    const state = workspaceStore.getState();
    expect(state.workspacesById['ws-beta']).toBeUndefined();
    expect(state.workspaceOrder).toEqual(['ws-alpha', 'ws-gamma']);
    expect(state.activeWorkspaceId).toBeNull();
  });
});

describe('R18-20 source contracts', () => {
  it('registers delete_workspace in the backend and calls it from the store', () => {
    const backend = readFileSync(path.resolve(__dirname, '../backend/src/commands/workspaces.ts'), 'utf8');
    expect(backend).toContain('WORKSPACE_COMMANDS.deleteWorkspace');
    expect(backend).toContain('detachWorkspaceSessions');
    expect(backend).toContain('filesDeleted: false');
    const store = readFileSync(path.resolve(__dirname, '../frontend/src/stores/workspaceStore.ts'), 'utf8');
    expect(store).toContain('WORKSPACE_COMMANDS.deleteWorkspace');
    expect(store).toContain('restoreWorkspaceAfterFailedDelete');
  });
});
