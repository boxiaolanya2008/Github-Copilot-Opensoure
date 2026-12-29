import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { CommandRegistry } from '../registry';
import {
  WORKSPACE_COLLECTION,
  WORKSPACE_COMMANDS,
  WORKSPACE_EVENTS,
  type WorkspaceChangedFile,
  type WorkspaceChangesSnapshot,
  type WorkspaceDiskUsage,
  type WorkspaceFileEntry,
  type WorkspaceLifecycleStatus,
  type WorkspacePullRequestState,
  type WorkspaceSummary,
  type WorkspaceType,
} from '../../../shared/src/domain/workspaces';

interface StoredWorkspace extends WorkspaceSummary {
  changes?: WorkspaceChangesSnapshot;
  filePaths?: string[];
  directories?: string[];
  diskUsage?: WorkspaceDiskUsage;
}

function commandError(message: string, code: string): Error & { code: string } {
  const error = new Error(message) as Error & { code: string };
  error.code = code;
  return error;
}

function nowIso(): string {
  return new Date().toISOString();
}

function readAll(db: DatabaseSync): StoredWorkspace[] {
  const rows = db.prepare(`SELECT data FROM records WHERE collection = ?`).all(WORKSPACE_COLLECTION) as Array<{ data: string }>;
  return rows.map((row) => JSON.parse(row.data) as StoredWorkspace).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

function readOne(db: DatabaseSync, id: string): StoredWorkspace | null {
  const row = db
    .prepare(`SELECT data FROM records WHERE collection = ? AND id = ?`)
    .get(WORKSPACE_COLLECTION, id) as { data: string } | undefined;
  return row ? (JSON.parse(row.data) as StoredWorkspace) : null;
}

function writeOne(db: DatabaseSync, workspace: StoredWorkspace): void {
  db.prepare(
    `INSERT INTO records (collection, id, data, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
  ).run(WORKSPACE_COLLECTION, workspace.id, JSON.stringify(workspace), workspace.updatedAt);
}

function removeOne(db: DatabaseSync, id: string): void {
  db.prepare(`DELETE FROM records WHERE collection = ? AND id = ?`).run(WORKSPACE_COLLECTION, id);
}

function publicWorkspace(workspace: StoredWorkspace): WorkspaceSummary {
  const { changes: _changes, filePaths: _filePaths, directories: _directories, diskUsage: _diskUsage, ...summary } = workspace;
  return summary;
}

function requireId(params: Record<string, unknown>): string {
  const id = typeof params.workspace_id === 'string' ? params.workspace_id : typeof params.id === 'string' ? params.id : '';
  if (!id) throw commandError('Expected a workspace id.', 'invalid_params');
  return id;
}

function requireWorkspace(db: DatabaseSync, id: string): StoredWorkspace {
  const workspace = readOne(db, id);
  if (!workspace) throw commandError('This session is no longer available.', 'workspace_not_found');
  return workspace;
}

function isWorkspaceType(value: unknown): value is WorkspaceType {
  return value === 'worktree' || value === 'branch' || value === 'folder' || value === 'cloud';
}

function emptyChanges(workspaceId: string, branch: string, baseBranch: string): WorkspaceChangesSnapshot {
  return { workspaceId, branch, baseBranch, files: [], insertions: 0, deletions: 0, updatedAt: nowIso() };
}

function recomputeTotals(changes: WorkspaceChangesSnapshot): WorkspaceChangesSnapshot {
  let insertions = 0;
  let deletions = 0;
  for (const file of changes.files) {
    insertions += file.insertions;
    deletions += file.deletions;
  }
  return { ...changes, insertions, deletions };
}

function pullRequest(
  number: number,
  title: string,
  state: WorkspacePullRequestState,
  repositoryFullName: string,
  extra: Partial<WorkspaceSummary['pullRequest']> = {},
): NonNullable<WorkspaceSummary['pullRequest']> {
  return {
    number,
    title,
    url: `https://github.com/${repositoryFullName}/pull/${number}`,
    state,
    provider: 'github',
    repositoryFullName,
    ...extra,
  };
}

function seedWorkspaces(db: DatabaseSync): void {
  const existing = db.prepare(`SELECT COUNT(*) AS count FROM records WHERE collection = ?`).get(WORKSPACE_COLLECTION) as { count: number };
  if (existing.count > 0) return;

  const base = Date.now();
  const hour = 3600 * 1000;

  const overview: StoredWorkspace = {
    id: 'ws-1t-code-overview',
    name: '1t-code Project Overview',
    workspaceType: 'worktree',
    lifecycleStatus: 'ready',
    isInitialized: true,
    displayPath: 'C:\\Users\\you\\repos\\1t-code',
    repositoryId: '1Titan/1t-code',
    repositoryOwner: '1Titan',
    repositoryName: '1t-code',
    repositoryFullName: '1Titan/1t-code',
    baseBranch: 'main',
    branch: 'copilot/workspace-overview',
    sessionId: null,
    projectId: '1Titan/1t-code',
    hostId: 'local',
    executionLocation: 'local',
    createdAt: new Date(base - 48 * hour).toISOString(),
    updatedAt: new Date(base - 2 * hour).toISOString(),
    archivedAt: null,
    pinned: true,
    agentMergeEnabled: false,
    pullRequest: null,
    statusText: 'Ready',
    changes: recomputeTotals({
      workspaceId: 'ws-1t-code-overview',
      branch: 'copilot/workspace-overview',
      baseBranch: 'main',
      files: [
        { path: 'src/features/workspaces/WorkspaceView.tsx', status: 'added', insertions: 142, deletions: 0 },
        { path: 'src/stores/workspaceStore.ts', status: 'modified', insertions: 36, deletions: 8 },
      ],
      insertions: 0,
      deletions: 0,
      updatedAt: new Date(base - 2 * hour).toISOString(),
    }),
    filePaths: [
      'package.json',
      'README.md',
      'src/main.tsx',
      'src/features/workspaces/WorkspaceView.tsx',
      'src/stores/workspaceStore.ts',
    ],
    directories: ['src', 'src/features', 'src/features/workspaces', 'src/stores'],
    diskUsage: { workspaceId: 'ws-1t-code-overview', filesBytes: 148 * 1024, chatBytes: 32 * 1024, totalBytes: 180 * 1024 },
  };

  const tabsFix: StoredWorkspace = {
    id: 'ws-1t-code-tabs',
    name: 'Fix duplicate session tabs',
    workspaceType: 'worktree',
    lifecycleStatus: 'ready',
    isInitialized: true,
    displayPath: 'C:\\Users\\you\\repos\\1t-code-worktrees\\fix-session-tabs',
    repositoryId: '1Titan/1t-code',
    repositoryOwner: '1Titan',
    repositoryName: '1t-code',
    repositoryFullName: '1Titan/1t-code',
    baseBranch: 'main',
    branch: 'fix/session-tabs',
    sessionId: null,
    projectId: '1Titan/1t-code',
    hostId: 'local',
    executionLocation: 'local',
    createdAt: new Date(base - 26 * hour).toISOString(),
    updatedAt: new Date(base - 5 * hour).toISOString(),
    archivedAt: null,
    pinned: false,
    unread: true,
    agentMergeEnabled: true,
    pullRequest: pullRequest(42, 'Fix duplicate session tabs', 'open', '1Titan/1t-code', {
      checksStatus: 'success',
      insertions: 64,
      deletions: 12,
      filesChanged: 3,
    }),
    statusText: 'Ready',
    changes: recomputeTotals({
      workspaceId: 'ws-1t-code-tabs',
      branch: 'fix/session-tabs',
      baseBranch: 'main',
      files: [
        { path: 'src/shell/Sidebar.tsx', status: 'modified', insertions: 41, deletions: 12 },
        { path: 'src/features/workspaces/workspaceTabs.ts', status: 'modified', insertions: 23, deletions: 0 },
        { path: 'src/shell/__tests__/Sidebar.test.tsx', status: 'added', insertions: 18, deletions: 0 },
      ],
      insertions: 0,
      deletions: 0,
      updatedAt: new Date(base - 5 * hour).toISOString(),
    }),
    filePaths: [
      'package.json',
      'README.md',
      'src/shell/Sidebar.tsx',
      'src/features/workspaces/workspaceTabs.ts',
      'src/shell/__tests__/Sidebar.test.tsx',
    ],
    directories: ['src', 'src/shell', 'src/shell/__tests__', 'src/features', 'src/features/workspaces'],
    diskUsage: { workspaceId: 'ws-1t-code-tabs', filesBytes: 96 * 1024, chatBytes: 48 * 1024, totalBytes: 144 * 1024 },
  };

  const folder: StoredWorkspace = {
    id: 'ws-chinese-ghapp',
    name: 'chinese-ghapp',
    workspaceType: 'folder',
    lifecycleStatus: 'ready',
    isInitialized: true,
    displayPath: 'C:\\Users\\you\\projects\\chinese-ghapp',
    repositoryId: null,
    repositoryOwner: null,
    repositoryName: null,
    repositoryFullName: null,
    baseBranch: null,
    branch: null,
    sessionId: null,
    projectId: null,
    hostId: 'local',
    executionLocation: 'local',
    createdAt: new Date(base - 72 * hour).toISOString(),
    updatedAt: new Date(base - 24 * hour).toISOString(),
    archivedAt: null,
    pinned: false,
    agentMergeEnabled: false,
    pullRequest: null,
    statusText: 'Ready',
    changes: emptyChanges('ws-chinese-ghapp', '', ''),
    filePaths: ['package.json', 'README.md'],
    directories: [],
    diskUsage: { workspaceId: 'ws-chinese-ghapp', filesBytes: 24 * 1024, chatBytes: 8 * 1024, totalBytes: 32 * 1024 },
  };

  const archived: StoredWorkspace = {
    id: 'ws-update-dependencies',
    name: 'Update dependencies',
    workspaceType: 'branch',
    lifecycleStatus: 'archived',
    isInitialized: true,
    displayPath: 'C:\\Users\\you\\repos\\1t-code',
    repositoryId: '1Titan/1t-code',
    repositoryOwner: '1Titan',
    repositoryName: '1t-code',
    repositoryFullName: '1Titan/1t-code',
    baseBranch: 'main',
    branch: 'chore/update-dependencies',
    sessionId: null,
    projectId: '1Titan/1t-code',
    hostId: 'local',
    executionLocation: 'local',
    createdAt: new Date(base - 120 * hour).toISOString(),
    updatedAt: new Date(base - 96 * hour).toISOString(),
    archivedAt: new Date(base - 96 * hour).toISOString(),
    pinned: false,
    agentMergeEnabled: false,
    pullRequest: pullRequest(31, 'chore: update dependencies', 'merged', '1Titan/1t-code', {
      checksStatus: 'success',
      insertions: 420,
      deletions: 380,
      filesChanged: 2,
    }),
    statusText: 'Merged',
    changes: emptyChanges('ws-update-dependencies', 'chore/update-dependencies', 'main'),
    filePaths: ['package-lock.json', 'package.json'],
    directories: [],
    diskUsage: { workspaceId: 'ws-update-dependencies', filesBytes: 12 * 1024, chatBytes: 4 * 1024, totalBytes: 16 * 1024 },
  };

  for (const workspace of [overview, tabsFix, folder, archived]) writeOne(db, workspace);
}

function slugify(value: string): string {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug.length > 0 ? slug : 'session';
}

export function registerCommands(
  registry: CommandRegistry,
  deps: { db: DatabaseSync; broadcast: (payload: unknown) => void },
): void {
  const { db, broadcast } = deps;
  seedWorkspaces(db);

  const register = (type: string, handler: (params: Record<string, unknown>) => unknown): void => {
    if (!registry.has(type)) registry.register(type, handler);
  };

  register(WORKSPACE_COMMANDS.listWorkspaces, (params) => {
    const includeArchived = params.include_archived !== false;
    const workspaces = readAll(db)
      .filter((workspace) => includeArchived || workspace.lifecycleStatus !== 'archived')
      .map(publicWorkspace);
    return { workspaces };
  });

  register(WORKSPACE_COMMANDS.listWorkspacesAndChats, (params) => {
    const includeArchived = params.include_archived !== false;
    const workspaces = readAll(db)
      .filter((workspace) => includeArchived || workspace.lifecycleStatus !== 'archived')
      .map(publicWorkspace);
    return { workspaces, chats: [] };
  });

  register(WORKSPACE_COMMANDS.listManagedWorkspaces, () => ({ workspaces: readAll(db).map(publicWorkspace) }));

  register(WORKSPACE_COMMANDS.getWorkspace, (params) => {
    const workspace = requireWorkspace(db, requireId(params));
    return { workspace: publicWorkspace(workspace), session: null };
  });

  register(WORKSPACE_COMMANDS.createWorkspace, (params) => {
    const existingId = typeof params.existing_workspace_id === 'string' ? params.existing_workspace_id : '';
    if (existingId) {
      const existing = readOne(db, existingId);
      if (existing) return { workspace: publicWorkspace(existing) };
    }

    const requestedName = typeof params.name === 'string' ? params.name.trim() : '';
    const repositoryId = typeof params.repository_id === 'string' && params.repository_id.length > 0 ? params.repository_id : null;
    const [owner, repo] = repositoryId ? repositoryId.split('/') : [null, null];
    const workspaceType: WorkspaceType = isWorkspaceType(params.workspace_type) ? params.workspace_type : repositoryId ? 'worktree' : 'folder';
    const baseBranch = typeof params.base_branch === 'string' && params.base_branch.length > 0 ? params.base_branch : repositoryId ? 'main' : null;
    const id = `ws-${slugify(requestedName || repo || 'session')}-${randomUUID().slice(0, 8)}`;
    const name = requestedName || 'New session';
    const branch = workspaceType === 'worktree' || workspaceType === 'branch' ? `copilot/${slugify(name)}` : null;
    const timestamp = nowIso();

    const workspace: StoredWorkspace = {
      id,
      name,
      workspaceType,
      lifecycleStatus: 'ready',
      isInitialized: true,
      displayPath: repositoryId ? `C:\\Users\\you\\repos\\${repo}\\worktrees\\${slugify(name)}` : `C:\\Users\\you\\projects\\${slugify(name)}`,
      repositoryId,
      repositoryOwner: owner,
      repositoryName: repo,
      repositoryFullName: repositoryId,
      baseBranch,
      branch,
      parentWorkspaceId: typeof params.parent_workspace_id === 'string' ? params.parent_workspace_id : null,
      sessionId: null,
      projectId: repositoryId,
      hostId: 'local',
      executionLocation: 'local',
      createdAt: timestamp,
      updatedAt: timestamp,
      archivedAt: null,
      pinned: false,
      agentMergeEnabled: false,
      pullRequest: null,
      statusText: 'Ready',
      changes: emptyChanges(id, branch ?? '', baseBranch ?? ''),
      filePaths: [],
      directories: [],
      diskUsage: { workspaceId: id, filesBytes: 0, chatBytes: 0, totalBytes: 0 },
    };
    writeOne(db, workspace);
    const summary = publicWorkspace(workspace);
    broadcast({ type: WORKSPACE_EVENTS.created, workspace: summary });
    broadcast({ type: WORKSPACE_EVENTS.changed, workspace: summary });
    return { workspace: summary };
  });

  register(WORKSPACE_COMMANDS.deleteWorkspace, (params) => {
    const id = requireId(params);
    const workspace = requireWorkspace(db, id);
    removeOne(db, id);
    broadcast({ type: WORKSPACE_EVENTS.deleted, workspace_id: id });
    return { workspace_id: id, deleted: true, name: workspace.name };
  });

  register(WORKSPACE_COMMANDS.archiveWorkspace, (params) => {
    const id = requireId(params);
    const workspace = requireWorkspace(db, id);
    const timestamp = nowIso();
    const updated: StoredWorkspace = {
      ...workspace,
      lifecycleStatus: 'archived' as WorkspaceLifecycleStatus,
      archivedAt: timestamp,
      updatedAt: timestamp,
    };
    writeOne(db, updated);
    broadcast({ type: WORKSPACE_EVENTS.archived, workspace_id: id, delete_worktree: params.delete_worktree === true });
    broadcast({ type: WORKSPACE_EVENTS.changed, workspace: publicWorkspace(updated) });
    return { workspace_id: id, workspace: publicWorkspace(updated) };
  });

  register(WORKSPACE_COMMANDS.restoreWorkspace, (params) => {
    const id = requireId(params);
    const workspace = requireWorkspace(db, id);
    const updated: StoredWorkspace = {
      ...workspace,
      lifecycleStatus: 'ready',
      archivedAt: null,
      updatedAt: nowIso(),
    };
    writeOne(db, updated);
    broadcast({ type: WORKSPACE_EVENTS.changed, workspace: publicWorkspace(updated) });
    return { workspace_id: id, workspace: publicWorkspace(updated) };
  });

  register(WORKSPACE_COMMANDS.renameWorkspace, (params) => {
    const id = requireId(params);
    const workspace = requireWorkspace(db, id);
    const name = typeof params.name === 'string' ? params.name.trim() : '';
    if (!name) throw commandError('Choose a session name.', 'invalid_params');
    const updated: StoredWorkspace = { ...workspace, name, updatedAt: nowIso() };
    writeOne(db, updated);
    broadcast({ type: WORKSPACE_EVENTS.changed, workspace: publicWorkspace(updated) });
    return { workspace_id: id, workspace: publicWorkspace(updated) };
  });

  register(WORKSPACE_COMMANDS.renameWorkspaceBranch, (params) => {
    const id = requireId(params);
    const workspace = requireWorkspace(db, id);
    const name = typeof params.name === 'string' ? params.name.trim() : '';
    if (!name) throw commandError('Choose a branch name.', 'invalid_params');
    if (name.length > 40 || !/^[A-Za-z0-9._/-]+$/.test(name)) {
      throw commandError('Use a short name after the prefix (up to 40 letters, numbers, hyphens, or slashes).', 'invalid_params');
    }
    const updated: StoredWorkspace = {
      ...workspace,
      branch: name,
      updatedAt: nowIso(),
      ...(workspace.changes ? { changes: { ...workspace.changes, branch: name, updatedAt: nowIso() } } : {}),
    };
    writeOne(db, updated);
    broadcast({ type: WORKSPACE_EVENTS.changed, workspace: publicWorkspace(updated) });
    return { workspace_id: id, branch: name, workspace: publicWorkspace(updated) };
  });

  register(WORKSPACE_COMMANDS.setWorkspaceComparisonBase, (params) => {
    const id = requireId(params);
    const workspace = requireWorkspace(db, id);
    const baseBranch = typeof params.base_branch === 'string' ? params.base_branch.trim() : '';
    if (!baseBranch) throw commandError('Enter a branch name.', 'invalid_params');
    const updated: StoredWorkspace = {
      ...workspace,
      baseBranch,
      updatedAt: nowIso(),
      ...(workspace.changes ? { changes: { ...workspace.changes, baseBranch, updatedAt: nowIso() } } : {}),
    };
    writeOne(db, updated);
    broadcast({ type: WORKSPACE_EVENTS.changed, workspace: publicWorkspace(updated) });
    return { workspace_id: id, base_branch: baseBranch, workspace: publicWorkspace(updated) };
  });

  register(WORKSPACE_COMMANDS.setWorkspacePinned, (params) => {
    const id = requireId(params);
    const workspace = requireWorkspace(db, id);
    const updated: StoredWorkspace = { ...workspace, pinned: params.pinned === true, updatedAt: nowIso() };
    writeOne(db, updated);
    broadcast({ type: WORKSPACE_EVENTS.changed, workspace: publicWorkspace(updated) });
    return { workspace_id: id, pinned: updated.pinned === true };
  });

  register(WORKSPACE_COMMANDS.retryWorkspaceInit, (params) => {
    const id = requireId(params);
    const workspace = requireWorkspace(db, id);
    if (workspace.workspaceType === 'cloud' || workspace.hostId === 'remote') {
      throw commandError('Remote workspace recovery is managed by its host.', 'workspace_retry_unsupported');
    }
    if (workspace.lifecycleStatus === 'ready' && workspace.isInitialized) {
      throw commandError('Workspace initialization has not failed.', 'workspace_not_failed');
    }
    const updated: StoredWorkspace = { ...workspace, lifecycleStatus: 'ready', isInitialized: true, worktreeMissing: false, updatedAt: nowIso() };
    writeOne(db, updated);
    broadcast({ type: WORKSPACE_EVENTS.ready, workspace_id: id });
    broadcast({ type: WORKSPACE_EVENTS.changed, workspace: publicWorkspace(updated) });
    return { workspace_id: id, workspace: publicWorkspace(updated) };
  });

  register(WORKSPACE_COMMANDS.runWorkspaceSetup, (params) => {
    const id = requireId(params);
    const workspace = requireWorkspace(db, id);
    if (workspace.lifecycleStatus === 'archived') throw commandError('This session is archived. Restore it to continue working on it.', 'workspace_archived');
    return { workspace_id: id, output: '' };
  });

  register(WORKSPACE_COMMANDS.getWorkspaceChanges, (params) => {
    const id = requireId(params);
    const workspace = requireWorkspace(db, id);
    const changes =
      workspace.changes ?? emptyChanges(id, workspace.branch ?? '', workspace.baseBranch ?? '');
    return { changes: recomputeTotals(changes) };
  });

  register(WORKSPACE_COMMANDS.getWorkspaceDiskUsage, (params) => {
    const ids = Array.isArray(params.workspace_ids) ? params.workspace_ids.filter((id): id is string => typeof id === 'string') : [];
    const usage: WorkspaceDiskUsage[] = [];
    for (const id of ids) {
      const workspace = readOne(db, id);
      if (!workspace) continue;
      usage.push(workspace.diskUsage ?? { workspaceId: id, filesBytes: 0, chatBytes: 0, totalBytes: 0 });
    }
    return { usage };
  });

  register(WORKSPACE_COMMANDS.listWorkspaceFilePaths, (params) => {
    const id = requireId(params);
    const workspace = requireWorkspace(db, id);
    return { paths: workspace.filePaths ?? [], directories: workspace.directories ?? [] };
  });

  register(WORKSPACE_COMMANDS.listWorkspaceDirectory, (params) => {
    const id = requireId(params);
    const workspace = requireWorkspace(db, id);
    const directory = typeof params.path === 'string' ? params.path.replace(/^\/+|\/+$/g, '') : '';
    const prefix = directory ? `${directory}/` : '';
    const entries: WorkspaceFileEntry[] = [];
    for (const dir of workspace.directories ?? []) {
      if (!dir.startsWith(prefix)) continue;
      const rest = dir.slice(prefix.length);
      if (!rest || rest.includes('/')) continue;
      entries.push({ name: rest, path: dir, kind: 'directory' });
    }
    for (const file of workspace.filePaths ?? []) {
      if (!file.startsWith(prefix)) continue;
      const rest = file.slice(prefix.length);
      if (!rest || rest.includes('/')) continue;
      entries.push({ name: rest, path: file, kind: 'file' });
    }
    entries.sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'directory' ? -1 : 1));
    return { path: directory, entries };
  });

  register(WORKSPACE_COMMANDS.createWorkspaceFile, (params) => {
    const id = requireId(params);
    const workspace = requireWorkspace(db, id);
    const path = typeof params.path === 'string' ? params.path.replace(/^\/+/, '') : '';
    if (!path) throw commandError('Expected a file path.', 'invalid_params');
    const filePaths = new Set(workspace.filePaths ?? []);
    filePaths.add(path);
    const changes = workspace.changes ?? emptyChanges(id, workspace.branch ?? '', workspace.baseBranch ?? '');
    const files: WorkspaceChangedFile[] = changes.files.some((file) => file.path === path)
      ? changes.files
      : [...changes.files, { path, status: 'added', insertions: 0, deletions: 0 }];
    const updated: StoredWorkspace = {
      ...workspace,
      filePaths: [...filePaths].sort(),
      directories: addParentDirectories(workspace.directories ?? [], path),
      changes: recomputeTotals({ ...changes, files, updatedAt: nowIso() }),
      updatedAt: nowIso(),
    };
    writeOne(db, updated);
    broadcast({ type: WORKSPACE_EVENTS.changed, workspace: publicWorkspace(updated) });
    return { workspace_id: id, path };
  });

  register(WORKSPACE_COMMANDS.createWorkspaceDirectory, (params) => {
    const id = requireId(params);
    const workspace = requireWorkspace(db, id);
    const path = typeof params.path === 'string' ? params.path.replace(/^\/+|\/+$/g, '') : '';
    if (!path) throw commandError('Expected a file path.', 'invalid_params');
    const directories = new Set(workspace.directories ?? []);
    directories.add(path);
    const segments = path.split('/');
    for (let index = 1; index < segments.length; index += 1) directories.add(segments.slice(0, index).join('/'));
    const updated: StoredWorkspace = { ...workspace, directories: [...directories].sort(), updatedAt: nowIso() };
    writeOne(db, updated);
    broadcast({ type: WORKSPACE_EVENTS.changed, workspace: publicWorkspace(updated) });
    return { workspace_id: id, path };
  });

  register(WORKSPACE_COMMANDS.discardWorkspaceFileChanges, (params) => {
    const id = requireId(params);
    const workspace = requireWorkspace(db, id);
    const targets = Array.isArray(params.paths) ? params.paths.filter((path): path is string => typeof path === 'string') : null;
    const changes = workspace.changes ?? emptyChanges(id, workspace.branch ?? '', workspace.baseBranch ?? '');
    const files = targets ? changes.files.filter((file) => !targets.includes(file.path)) : [];
    const updated: StoredWorkspace = {
      ...workspace,
      changes: recomputeTotals({ ...changes, files, updatedAt: nowIso() }),
      updatedAt: nowIso(),
    };
    writeOne(db, updated);
    broadcast({ type: WORKSPACE_EVENTS.changed, workspace: publicWorkspace(updated) });
    return { workspace_id: id, discarded: targets ?? changes.files.map((file) => file.path) };
  });

  register(WORKSPACE_COMMANDS.subscribeWorkspaceChanges, (params) => {
    const id = requireId(params);
    requireWorkspace(db, id);
    return { workspace_id: id, subscribed: true };
  });

  register(WORKSPACE_COMMANDS.unsubscribeWorkspaceChanges, (params) => {
    const id = requireId(params);
    return { workspace_id: id, subscribed: false };
  });
}

function addParentDirectories(existing: string[], filePath: string): string[] {
  const directories = new Set(existing);
  const segments = filePath.split('/');
  for (let index = 1; index < segments.length; index += 1) directories.add(segments.slice(0, index).join('/'));
  return [...directories].sort();
}
