import { randomUUID } from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { CommandRegistry } from '../registry';
import {
  SESSION_COLLECTION,
  SESSION_EVENTS,
  SESSION_READ_STATES_KV_KEY,
  normalizeSessionRecord,
  sortSessionsByUpdatedAt,
  type SessionRecord,
} from '../../../shared/src/domain/sessions';
import {
  WORKSPACE_COLLECTION,
  WORKSPACE_COMMANDS,
  WORKSPACE_EVENTS,
  type WorkspaceChangedFileStatus,
  type WorkspaceChangesSnapshot,
  type WorkspaceDeleteResult,
  type WorkspaceDiskUsage,
  type WorkspaceFileEntry,
  type WorkspaceLayout,
  type WorkspaceSessionSummary,
  type WorkspaceSummary,
  type WorkspaceTab,
  type WorkspaceTabKind,
} from '../../../shared/src/domain/workspaces';
import {
  computeDirectoryBytes,
  deletePath,
  listDirectory,
  makeDirectory,
  pickDirectory,
  readTextFile,
  resolveInside,
  searchFiles,
  toRelativePosix,
  walkTree,
  writeTextFile,
} from '../workspace/fs';
import {
  checkoutBranch,
  cloneRepository,
  commitChanges,
  createBranch,
  detectBaseBranch,
  discardFile,
  getCurrentBranch,
  getFileDiff,
  getRemoteUrl,
  getStatus,
  isGitRepository,
  listBranches,
  parseRepoFullName,
  renameBranch,
  repoFullNameFromRemoteUrl,
  validateBranchName,
} from '../workspace/git';

interface WorkspaceRecord {
  id: string;
  name: string;
  path: string;
  isGit: boolean;
  branch: string | null;
  baseBranch: string | null;
  remoteUrl: string | null;
  repositoryFullName: string | null;
  lastOpenedAt: string;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
  pinned: boolean;
  layout: WorkspaceLayout | null;
}

function commandError(message: string, code: string): Error & { code: string } {
  const error = new Error(message) as Error & { code: string };
  error.code = code;
  return error;
}

function nowIso(): string {
  return new Date().toISOString();
}

function workspacesHome(): string {
  return process.env.COPILOT_WORKSPACES_DIR || join(homedir(), '.copilot-rebuild', 'workspaces');
}

function expandHome(input: string): string {
  const trimmed = input.trim();
  if (trimmed === '~') return homedir();
  if (trimmed.startsWith('~/') || trimmed.startsWith('~\\')) return join(homedir(), trimmed.slice(2));
  return trimmed;
}

function normalizeForCompare(target: string): string {
  const resolved = resolve(target);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function isWorkspaceRecord(value: unknown): value is WorkspaceRecord {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return typeof record.id === 'string' && typeof record.path === 'string' && record.path.length > 0;
}

function readAllRecords(db: DatabaseSync): WorkspaceRecord[] {
  const rows = db.prepare(`SELECT data FROM records WHERE collection = ?`).all(WORKSPACE_COLLECTION) as Array<{ data: string }>;
  const records: WorkspaceRecord[] = [];
  for (const row of rows) {
    try {
      const parsed: unknown = JSON.parse(row.data);
      if (isWorkspaceRecord(parsed)) records.push(normalizeRecord(parsed));
    } catch {
      // Ignore rows that are not valid workspace JSON.
    }
  }
  records.sort((left, right) => {
    if (Boolean(left.pinned) !== Boolean(right.pinned)) return left.pinned ? -1 : 1;
    return left.lastOpenedAt < right.lastOpenedAt ? 1 : -1;
  });
  return records;
}

function normalizeRecord(raw: Partial<WorkspaceRecord> & { id: string; path: string }): WorkspaceRecord {
  return {
    id: raw.id,
    name: typeof raw.name === 'string' && raw.name.trim().length > 0 ? raw.name : basename(raw.path) || raw.path,
    path: raw.path,
    isGit: raw.isGit === true,
    branch: typeof raw.branch === 'string' && raw.branch.length > 0 ? raw.branch : null,
    baseBranch: typeof raw.baseBranch === 'string' && raw.baseBranch.length > 0 ? raw.baseBranch : null,
    remoteUrl: typeof raw.remoteUrl === 'string' && raw.remoteUrl.length > 0 ? raw.remoteUrl : null,
    repositoryFullName: typeof raw.repositoryFullName === 'string' && raw.repositoryFullName.length > 0 ? raw.repositoryFullName : null,
    lastOpenedAt: typeof raw.lastOpenedAt === 'string' ? raw.lastOpenedAt : typeof raw.updatedAt === 'string' ? raw.updatedAt : nowIso(),
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : nowIso(),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : nowIso(),
    archivedAt: typeof raw.archivedAt === 'string' ? raw.archivedAt : null,
    pinned: raw.pinned === true,
    layout: raw.layout && typeof raw.layout === 'object' ? raw.layout : null,
  };
}

function readOne(db: DatabaseSync, id: string): WorkspaceRecord | null {
  const row = db.prepare(`SELECT data FROM records WHERE collection = ? AND id = ?`).get(WORKSPACE_COLLECTION, id) as
    | { data: string }
    | undefined;
  if (!row) return null;
  try {
    const parsed: unknown = JSON.parse(row.data);
    return isWorkspaceRecord(parsed) ? normalizeRecord(parsed) : null;
  } catch {
    return null;
  }
}

function writeOne(db: DatabaseSync, record: WorkspaceRecord): void {
  db.prepare(
    `INSERT INTO records (collection, id, data, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
  ).run(WORKSPACE_COLLECTION, record.id, JSON.stringify(record), record.updatedAt);
}

function removeOne(db: DatabaseSync, id: string): void {
  db.prepare(`DELETE FROM records WHERE collection = ? AND id = ?`).run(WORKSPACE_COLLECTION, id);
}

function writeSessionRecord(db: DatabaseSync, session: SessionRecord): void {
  db.prepare(
    `INSERT INTO records (collection, id, data, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
  ).run(SESSION_COLLECTION, session.id, JSON.stringify(session), session.updatedAt);
}

function toSummary(record: WorkspaceRecord): WorkspaceSummary {
  const [owner, repo] = record.repositoryFullName ? record.repositoryFullName.split('/') : [null, null];
  return {
    id: record.id,
    name: record.name,
    path: record.path,
    isGit: record.isGit,
    remoteUrl: record.remoteUrl,
    lastOpenedAt: record.lastOpenedAt,
    workspaceType: record.isGit ? 'branch' : 'folder',
    lifecycleStatus: record.archivedAt ? 'archived' : 'ready',
    isInitialized: true,
    displayPath: record.path,
    repositoryId: record.repositoryFullName,
    repositoryOwner: owner ?? null,
    repositoryName: repo ?? null,
    repositoryFullName: record.repositoryFullName,
    baseBranch: record.baseBranch,
    branch: record.branch,
    parentWorkspaceId: null,
    sessionId: null,
    projectId: record.repositoryFullName,
    hostId: 'local',
    executionLocation: 'local',
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    archivedAt: record.archivedAt,
    pinned: record.pinned,
    unread: false,
    needsInput: false,
    worktreeMissing: !existsSync(record.path),
    agentMergeEnabled: false,
    pullRequest: null,
    statusText: record.archivedAt ? 'Archived' : record.isGit ? 'Ready' : 'Folder',
  };
}

function readWorkspaceSessions(db: DatabaseSync): SessionRecord[] {
  const rows = db.prepare(`SELECT data FROM records WHERE collection = ?`).all(SESSION_COLLECTION) as Array<{ data: string }>;
  const sessions: SessionRecord[] = [];
  for (const row of rows) {
    try {
      const normalized = normalizeSessionRecord(JSON.parse(row.data));
      if (normalized) sessions.push(normalized);
    } catch {
      // Ignore rows that are not valid session JSON.
    }
  }
  return sortSessionsByUpdatedAt(sessions);
}

function toSessionSummary(session: SessionRecord, workspace?: WorkspaceRecord | null): WorkspaceSessionSummary | null {
  const workspaceId = session.workspaceId ?? workspace?.id;
  if (!workspaceId) return null;
  return {
    id: session.id,
    ...(session.title !== undefined ? { title: session.title } : {}),
    workspaceId,
    ...(workspace ? { workspaceName: workspace.name, workspacePath: workspace.path } : {}),
    cwd: session.cwd,
    ...(session.status !== undefined ? { status: session.status } : {}),
    isRunning: session.isRunning === true,
    hasUnread: session.hasUnread === true,
    pinned: session.pinned === true,
    archivedAt: session.archivedAt ?? null,
    ...(session.model ?? session.modelId ? { model: session.model ?? session.modelId } : {}),
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
  };
}

function resolveGithubToken(db: DatabaseSync): string | null {
  const rows = db.prepare(`SELECT data FROM records WHERE collection = ?`).all('accounts') as Array<{ data: string }>;
  const accounts: Array<{ token?: unknown; isDefault?: unknown }> = [];
  for (const row of rows) {
    try {
      const parsed: unknown = JSON.parse(row.data);
      if (parsed && typeof parsed === 'object') accounts.push(parsed as { token?: unknown; isDefault?: unknown });
    } catch {
      // Tokens have been removed by the accounts command; ignore malformed rows.
    }
  }
  const withToken = accounts.filter((account) => typeof account.token === 'string' && account.token.length > 0);
  const preferred = withToken.find((account) => account.isDefault === true) ?? withToken[0];
  return typeof preferred?.token === 'string' ? preferred.token : null;
}

function requireId(params: Record<string, unknown>): string {
  const id =
    typeof params.workspace_id === 'string'
      ? params.workspace_id
      : typeof params.workspaceId === 'string'
        ? params.workspaceId
        : typeof params.id === 'string'
          ? params.id
          : '';
  if (!id) throw commandError('Expected a workspace id.', 'invalid_params');
  return id;
}

function requireRecord(db: DatabaseSync, id: string): WorkspaceRecord {
  const record = readOne(db, id);
  if (!record) throw commandError('Workspace not found.', 'workspace_not_found');
  return record;
}

export interface WorkspaceReferenceRecord {
  id: string;
  name: string;
  path: string;
  repositoryFullName?: string | null;
}

export function findWorkspaceByReference<T extends WorkspaceReferenceRecord>(
  records: readonly T[],
  reference: string,
): T | null {
  const trimmed = reference.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  const byId = records.find((record) => record.id === trimmed) ?? records.find((record) => record.id.toLowerCase() === lower);
  if (byId) return byId;
  const normalizedReference = normalizeForCompare(expandHome(trimmed));
  const byPath = records.find((record) => normalizeForCompare(expandHome(record.path)) === normalizedReference);
  if (byPath) return byPath;
  const byName = records.filter(
    (record) =>
      record.name.trim().toLowerCase() === lower ||
      (record.repositoryFullName ?? '').trim().toLowerCase() === lower ||
      basename(record.path).toLowerCase() === lower,
  );
  return byName.length === 1 ? byName[0] : null;
}

function requireFilesRecord(db: DatabaseSync, reference: string): WorkspaceRecord {
  const direct = readOne(db, reference);
  if (direct) return direct;
  const resolved = findWorkspaceByReference(readAllRecords(db), reference);
  if (!resolved) throw commandError('Workspace not found.', 'workspace_not_found');
  return resolved;
}

function requireDirectory(record: WorkspaceRecord): string {
  if (!existsSync(record.path) || !statSync(record.path).isDirectory()) {
    throw commandError(`The folder for this workspace no longer exists: ${record.path}`, 'workspace_path_missing');
  }
  return record.path;
}

function emptyChanges(workspaceId: string, branch: string, baseBranch: string): WorkspaceChangesSnapshot {
  return { workspaceId, branch, baseBranch, files: [], insertions: 0, deletions: 0, updatedAt: nowIso() };
}

function sanitizeLayout(input: unknown): WorkspaceLayout {
  if (typeof input !== 'object' || input === null) return {};
  const raw = input as Record<string, unknown>;
  const layout: WorkspaceLayout = {};
  if (Array.isArray(raw.tabs)) {
    layout.tabs = raw.tabs
      .filter((tab): tab is Record<string, unknown> => typeof tab === 'object' && tab !== null)
      .filter((tab) => typeof tab.id === 'string' && typeof tab.kind === 'string')
      .map((tab) => ({
        id: String(tab.id),
        kind: String(tab.kind) as WorkspaceTabKind,
        label: typeof tab.label === 'string' ? tab.label : String(tab.kind),
        closeable: tab.closeable === true,
        pinned: tab.pinned === true,
      })) satisfies WorkspaceTab[];
  }
  if (typeof raw.activeTabId === 'string') layout.activeTabId = raw.activeTabId;
  else if (raw.activeTabId === null) layout.activeTabId = null;
  if (typeof raw.splitRatio === 'number' && Number.isFinite(raw.splitRatio)) layout.splitRatio = raw.splitRatio;
  if (typeof raw.isRightPanelOpen === 'boolean') layout.isRightPanelOpen = raw.isRightPanelOpen;
  return layout;
}

async function refreshGitMeta(record: WorkspaceRecord): Promise<WorkspaceRecord> {
  if (!existsSync(record.path) || !statSync(record.path).isDirectory()) {
    return { ...record, isGit: false, branch: null, remoteUrl: null };
  }
  const git = await isGitRepository(record.path);
  if (!git) return { ...record, isGit: false, branch: null, remoteUrl: null };
  const branch = await getCurrentBranch(record.path);
  const remoteUrl = await getRemoteUrl(record.path);
  const remoteFullName = repoFullNameFromRemoteUrl(remoteUrl) ?? record.repositoryFullName;
  const baseBranch = record.baseBranch ?? (await detectBaseBranch(record.path, branch));
  return { ...record, isGit: true, branch, remoteUrl, repositoryFullName: remoteFullName, baseBranch };
}

async function openLocalDirectory(
  db: DatabaseSync,
  broadcast: (payload: unknown) => void,
  rawPath: string,
  options: { name?: string; repositoryFullName?: string | null } = {},
): Promise<WorkspaceRecord> {
  const input = expandHome(rawPath);
  if (!input) throw commandError('Enter a folder path.', 'invalid_params');
  const target = resolve(input);
  if (!existsSync(target)) throw commandError(`Directory does not exist: ${target}`, 'directory_not_found');
  if (!statSync(target).isDirectory()) throw commandError(`Not a directory: ${target}`, 'not_a_directory');

  const existing = readAllRecords(db).find((record) => normalizeForCompare(record.path) === normalizeForCompare(target));
  const timestamp = nowIso();
  const base: WorkspaceRecord = existing
    ? { ...existing, path: target, name: options.name?.trim() || existing.name, archivedAt: null, lastOpenedAt: timestamp, updatedAt: timestamp }
    : {
        id: `ws-${randomUUID().slice(0, 12)}`,
        name: options.name?.trim() || basename(target) || target,
        path: target,
        isGit: false,
        branch: null,
        baseBranch: null,
        remoteUrl: null,
        repositoryFullName: options.repositoryFullName ?? null,
        lastOpenedAt: timestamp,
        createdAt: timestamp,
        updatedAt: timestamp,
        archivedAt: null,
        pinned: false,
        layout: null,
      };
  const refreshed = await refreshGitMeta(base);
  if (options.repositoryFullName && !refreshed.repositoryFullName) {
    refreshed.repositoryFullName = options.repositoryFullName;
  }
  writeOne(db, refreshed);
  const summary = toSummary(refreshed);
  broadcast({ type: existing ? WORKSPACE_EVENTS.reused : WORKSPACE_EVENTS.created, workspace: summary });
  broadcast({ type: WORKSPACE_EVENTS.changed, workspace: summary });
  return refreshed;
}

async function openRepository(
  db: DatabaseSync,
  broadcast: (payload: unknown) => void,
  repoInput: string,
  branch?: string,
): Promise<WorkspaceRecord> {
  const parsed = parseRepoFullName(repoInput);
  if (!parsed) throw commandError('Enter a repository as owner/name (for example octocat/Hello-World).', 'invalid_params');
  const branchName = branch && branch.trim().length > 0 ? validateBranchName(branch) : undefined;
  const targetDir = join(workspacesHome(), `${parsed.owner}__${parsed.repo}`);
  const token = resolveGithubToken(db);
  await cloneRepository({ owner: parsed.owner, repo: parsed.repo, targetDir, branch: branchName, token });
  return openLocalDirectory(db, broadcast, targetDir, {
    name: `${parsed.owner}/${parsed.repo}`,
    repositoryFullName: `${parsed.owner}/${parsed.repo}`,
  });
}

export const RECURSIVE_LIST_MAX_DEPTH = 20;
export const RECURSIVE_LIST_MAX_ENTRIES = 20000;

export interface RecursiveDirectoryListing {
  path: string;
  entries: WorkspaceFileEntry[];
  truncated: boolean;
}

export function listDirectoryRecursive(
  root: string,
  relPath = '',
  options: { maxDepth?: number; maxEntries?: number } = {},
): RecursiveDirectoryListing {
  const maxDepth = Math.max(1, Math.trunc(options.maxDepth ?? RECURSIVE_LIST_MAX_DEPTH));
  const maxEntries = Math.max(1, Math.trunc(options.maxEntries ?? RECURSIVE_LIST_MAX_ENTRIES));
  const first = listDirectory(root, relPath);
  const entries: WorkspaceFileEntry[] = [];
  const queue: Array<{ path: string; depth: number }> = [];
  const visited = new Set<string>();
  let truncated = false;

  const collect = (listing: { entries: WorkspaceFileEntry[] }, depth: number): void => {
    for (const entry of listing.entries) {
      if (entries.length >= maxEntries) {
        truncated = true;
        return;
      }
      entries.push(entry);
      if (entry.kind === 'directory' && depth + 1 < maxDepth) {
        queue.push({ path: entry.path, depth: depth + 1 });
      }
    }
  };

  collect(first, 0);
  while (queue.length > 0 && !truncated) {
    const directory = queue.shift()!;
    if (visited.has(directory.path)) continue;
    visited.add(directory.path);
    let listing: { entries: WorkspaceFileEntry[] };
    try {
      listing = listDirectory(root, directory.path);
    } catch {
      continue;
    }
    collect(listing, directory.depth);
  }

  return { path: first.path, entries, truncated };
}

function filesPayload(record: WorkspaceRecord, relPath: unknown, options: { recursive?: boolean } = {}) {
  const root = requireDirectory(record);
  const path = typeof relPath === 'string' ? relPath : '';
  if (options.recursive === true) return listDirectoryRecursive(root, path);
  return listDirectory(root, path);
}

function readPayload(record: WorkspaceRecord, relPath: unknown) {
  const root = requireDirectory(record);
  if (typeof relPath !== 'string' || relPath.trim().length === 0) throw commandError('Expected a file path.', 'invalid_params');
  return readTextFile(root, relPath);
}

function writePayload(record: WorkspaceRecord, relPath: unknown, content: unknown) {
  const root = requireDirectory(record);
  if (typeof relPath !== 'string' || relPath.trim().length === 0) throw commandError('Expected a file path.', 'invalid_params');
  if (typeof content !== 'string') throw commandError('Expected file content.', 'invalid_params');
  return writeTextFile(root, relPath, content);
}

export function registerCommands(
  registry: CommandRegistry,
  deps: { db: DatabaseSync; broadcast: (payload: unknown) => void },
): void {
  const { db, broadcast } = deps;

  const register = (type: string, handler: (params: Record<string, unknown>) => unknown): void => {
    if (!registry.has(type)) registry.register(type, handler);
  };

  const listWorkspaces = (params: Record<string, unknown>) => {
    const includeArchived = params.include_archived !== false && params.includeArchived !== false;
    const records = readAllRecords(db).filter((record) => includeArchived || !record.archivedAt);
    const sessions = readWorkspaceSessions(db);
    const summaries: WorkspaceSessionSummary[] = [];
    const byWorkspace = new Map<string, WorkspaceSessionSummary[]>();
    for (const session of sessions) {
      if (!session.workspaceId) continue;
      const record = records.find((candidate) => candidate.id === session.workspaceId) ?? readOne(db, session.workspaceId);
      const summary = toSessionSummary(session, record);
      if (!summary) continue;
      summaries.push(summary);
      const list = byWorkspace.get(summary.workspaceId) ?? [];
      list.push(summary);
      byWorkspace.set(summary.workspaceId, list);
    }
    const workspaces = records.map((record) => {
      const workspaceSessions = byWorkspace.get(record.id) ?? [];
      return {
        ...toSummary(record),
        sessionIds: workspaceSessions.map((session) => session.id),
        sessionCount: workspaceSessions.length,
        latestSession: workspaceSessions[0] ?? null,
      };
    });
    return { workspaces, sessions: summaries };
  };

  const handleOpen = async (params: Record<string, unknown>) => {
    const repoInput =
      typeof params.repoFullName === 'string'
        ? params.repoFullName
        : typeof params.repo_full_name === 'string'
          ? params.repo_full_name
          : typeof params.repository_id === 'string'
            ? params.repository_id
            : '';
    const localPath = typeof params.path === 'string' ? params.path.trim() : '';
    const branch = typeof params.branch === 'string' ? params.branch : typeof params.base_branch === 'string' ? params.base_branch : undefined;
    if (localPath) {
      const record = await openLocalDirectory(db, broadcast, localPath, {
        name: typeof params.name === 'string' ? params.name : undefined,
        repositoryFullName: repoInput || null,
      });
      return { workspace: toSummary(record) };
    }
    if (repoInput) {
      const record = await openRepository(db, broadcast, repoInput, branch);
      return { workspace: toSummary(record) };
    }
    throw commandError('Provide a local folder path or a GitHub repository (owner/name).', 'invalid_params');
  };

  register(WORKSPACE_COMMANDS.open, handleOpen);
  register('open_workspace', handleOpen);

  register(WORKSPACE_COMMANDS.list, listWorkspaces);
  register(WORKSPACE_COMMANDS.listWorkspaces, listWorkspaces);
  register(WORKSPACE_COMMANDS.listWorkspacesAndChats, (params) => {
    const result = listWorkspaces(params);
    return { ...result, chats: result.sessions ?? [] };
  });
  register(WORKSPACE_COMMANDS.listManagedWorkspaces, (params) => listWorkspaces(params));
  register(WORKSPACE_COMMANDS.listManagedChatSessions, () => {
    const workspaces = readAllRecords(db);
    const chats = readWorkspaceSessions(db)
      .map((session) => toSessionSummary(session, workspaces.find((workspace) => workspace.id === session.workspaceId) ?? null))
      .filter((summary): summary is WorkspaceSessionSummary => summary !== null);
    return { chats };
  });

  const handleGet = (params: Record<string, unknown>) => {
    const record = requireRecord(db, requireId(params));
    const latest = readWorkspaceSessions(db).find((session) => session.workspaceId === record.id);
    return { workspace: toSummary(record), session: latest ? toSessionSummary(latest, record) : null };
  };
  register(WORKSPACE_COMMANDS.get, handleGet);
  register(WORKSPACE_COMMANDS.getWorkspace, handleGet);

  register(WORKSPACE_COMMANDS.createWorkspace, async (params) => {
    const existingId = typeof params.existing_workspace_id === 'string' ? params.existing_workspace_id : '';
    if (existingId) {
      const existing = readOne(db, existingId);
      if (existing) return { workspace: toSummary(existing) };
    }
    return handleOpen(params);
  });

  register(WORKSPACE_COMMANDS.close, (params) => {
    const id = requireId(params);
    const record = requireRecord(db, id);
    removeOne(db, id);
    broadcast({ type: WORKSPACE_EVENTS.deleted, workspace_id: id });
    return { workspace_id: id, closed: true, name: record.name };
  });

  /**
   * Deleting a workspace keeps its sessions and only clears their `workspaceId` link,
   * matching the original app where session history survives and the folder stays on disk.
   */
  const detachWorkspaceSessions = (workspaceId: string): SessionRecord[] => {
    const detached: SessionRecord[] = [];
    for (const session of readWorkspaceSessions(db)) {
      if (session.workspaceId !== workspaceId) continue;
      const updated: SessionRecord = { ...session, updatedAt: nowIso() };
      delete updated.workspaceId;
      delete updated.workspaceName;
      delete updated.workspacePath;
      writeSessionRecord(db, updated);
      detached.push(updated);
    }
    if (detached.length === 0) return detached;
    try {
      const rawStates = db.prepare(`SELECT value FROM kv WHERE key = ?`).get(SESSION_READ_STATES_KV_KEY) as { value: string } | undefined;
      if (!rawStates) return detached;
      const states: unknown = JSON.parse(rawStates.value);
      const record = states && typeof states === 'object' && !Array.isArray(states) ? (states as Record<string, unknown>) : null;
      if (!record || !detached.some((session) => Object.prototype.hasOwnProperty.call(record, session.id))) return detached;
      const next = { ...record };
      for (const session of detached) delete next[session.id];
      db.prepare(`INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(
        SESSION_READ_STATES_KV_KEY,
        JSON.stringify(next),
      );
    } catch {
      // Read-state storage is optional for detaching; a malformed value is left untouched.
    }
    return detached;
  };

  const handleDelete = (params: Record<string, unknown>) => {
    const id = requireId(params);
    const record = requireRecord(db, id);
    const detached = detachWorkspaceSessions(id);
    removeOne(db, id);
    const detachedSessionIds = detached.map((session) => session.id);
    broadcast({ type: WORKSPACE_EVENTS.deleted, workspace_id: id, detached_session_ids: detachedSessionIds });
    for (const session of detached) broadcast({ type: SESSION_EVENTS.updated, session_id: session.id, session });
    if (detached.length > 0) broadcast({ type: SESSION_EVENTS.changed });
    const result: WorkspaceDeleteResult = {
      workspace_id: id,
      workspaceId: id,
      name: record.name,
      deleted: true,
      detachedSessionIds,
      detachedSessionCount: detachedSessionIds.length,
      filesDeleted: false,
    };
    return result;
  };
  register(WORKSPACE_COMMANDS.remove, handleDelete);
  register(WORKSPACE_COMMANDS.deleteWorkspace, handleDelete);

  const setArchived = (params: Record<string, unknown>, archived: boolean) => {
    const id = requireId(params);
    const record = requireRecord(db, id);
    const timestamp = nowIso();
    const updated: WorkspaceRecord = { ...record, archivedAt: archived ? timestamp : null, updatedAt: timestamp };
    writeOne(db, updated);
    broadcast({ type: WORKSPACE_EVENTS.archived, workspace_id: id, delete_worktree: false });
    broadcast({ type: WORKSPACE_EVENTS.changed, workspace: toSummary(updated) });
    return { workspace_id: id, workspace: toSummary(updated) };
  };
  register(WORKSPACE_COMMANDS.archive, (params) => setArchived(params, params.archived !== false));
  register(WORKSPACE_COMMANDS.archiveWorkspace, (params) => setArchived(params, true));
  register(WORKSPACE_COMMANDS.restoreWorkspace, (params) => setArchived(params, false));

  register(WORKSPACE_COMMANDS.renameWorkspace, (params) => {
    const id = requireId(params);
    const record = requireRecord(db, id);
    const name = typeof params.name === 'string' ? params.name.trim() : '';
    if (!name) throw commandError('Choose a workspace name.', 'invalid_params');
    const updated: WorkspaceRecord = { ...record, name, updatedAt: nowIso() };
    writeOne(db, updated);
    broadcast({ type: WORKSPACE_EVENTS.changed, workspace: toSummary(updated) });
    return { workspace_id: id, workspace: toSummary(updated) };
  });

  register(WORKSPACE_COMMANDS.renameWorkspaceBranch, async (params) => {
    const id = requireId(params);
    const record = requireRecord(db, id);
    const name = typeof params.name === 'string' ? params.name.trim() : '';
    if (!name) throw commandError('Choose a branch name.', 'invalid_params');
    if (!record.isGit) throw commandError('This folder is not a Git repository.', 'not_a_git_repository');
    const root = requireDirectory(record);
    const branch = await renameBranch(root, name);
    const updated: WorkspaceRecord = { ...record, branch, updatedAt: nowIso() };
    writeOne(db, updated);
    broadcast({ type: WORKSPACE_EVENTS.changed, workspace: toSummary(updated) });
    return { workspace_id: id, branch, workspace: toSummary(updated) };
  });

  register(WORKSPACE_COMMANDS.setWorkspaceComparisonBase, (params) => {
    const id = requireId(params);
    const record = requireRecord(db, id);
    const baseBranch = typeof params.base_branch === 'string' ? params.base_branch.trim() : '';
    if (!baseBranch) throw commandError('Enter a branch name.', 'invalid_params');
    validateBranchName(baseBranch);
    const updated: WorkspaceRecord = { ...record, baseBranch, updatedAt: nowIso() };
    writeOne(db, updated);
    broadcast({ type: WORKSPACE_EVENTS.changed, workspace: toSummary(updated) });
    return { workspace_id: id, base_branch: baseBranch, workspace: toSummary(updated) };
  });

  register(WORKSPACE_COMMANDS.setWorkspacePinned, (params) => {
    const id = requireId(params);
    const record = requireRecord(db, id);
    const updated: WorkspaceRecord = { ...record, pinned: params.pinned === true, updatedAt: nowIso() };
    writeOne(db, updated);
    broadcast({ type: WORKSPACE_EVENTS.changed, workspace: toSummary(updated) });
    return { workspace_id: id, pinned: updated.pinned };
  });

  register(WORKSPACE_COMMANDS.retryWorkspaceInit, async (params) => {
    const id = requireId(params);
    const record = requireRecord(db, id);
    if (!existsSync(record.path) || !statSync(record.path).isDirectory()) {
      throw commandError(`The folder for this workspace no longer exists: ${record.path}`, 'workspace_path_missing');
    }
    const refreshed = await refreshGitMeta(record);
    const updated: WorkspaceRecord = { ...refreshed, updatedAt: nowIso(), lastOpenedAt: nowIso() };
    writeOne(db, updated);
    broadcast({ type: WORKSPACE_EVENTS.ready, workspace_id: id });
    broadcast({ type: WORKSPACE_EVENTS.changed, workspace: toSummary(updated) });
    return { workspace_id: id, workspace: toSummary(updated) };
  });

  register(WORKSPACE_COMMANDS.runWorkspaceSetup, (params) => {
    const id = requireId(params);
    const record = requireRecord(db, id);
    if (record.archivedAt) throw commandError('This workspace is archived. Restore it to continue working on it.', 'workspace_archived');
    return { workspace_id: id, output: '' };
  });

  const handlePickDirectory = (params: Record<string, unknown>) => {
    const requested = typeof params.path === 'string' ? params.path : typeof params.directory === 'string' ? params.directory : '';
    return pickDirectory(expandHome(requested));
  };
  register(WORKSPACE_COMMANDS.pickDirectory, handlePickDirectory);
  register('pick_workspace_directory', handlePickDirectory);

  const listFiles = (params: Record<string, unknown>) =>
    filesPayload(requireFilesRecord(db, requireId(params)), params.path, { recursive: params.recursive === true });
  register(WORKSPACE_COMMANDS.listFiles, listFiles);
  register(WORKSPACE_COMMANDS.listWorkspaceDirectory, listFiles);
  register('list_workspace_files', listFiles);

  const readFile = (params: Record<string, unknown>) => readPayload(requireRecord(db, requireId(params)), params.path);
  register(WORKSPACE_COMMANDS.readFile, readFile);
  register(WORKSPACE_COMMANDS.readWorkspaceTextFile, readFile);
  register(WORKSPACE_COMMANDS.readWorkspaceFileByPath, readFile);
  register('read_workspace_file', readFile);

  const writeFile = (params: Record<string, unknown>) => writePayload(requireRecord(db, requireId(params)), params.path, params.content);
  register(WORKSPACE_COMMANDS.writeFile, writeFile);
  register(WORKSPACE_COMMANDS.writeWorkspaceTextFile, writeFile);
  register('write_workspace_file', writeFile);

  const deleteFile = (params: Record<string, unknown>) => {
    const record = requireRecord(db, requireId(params));
    const root = requireDirectory(record);
    if (typeof params.path !== 'string' || params.path.trim().length === 0) throw commandError('Expected a file path.', 'invalid_params');
    const deleted = deletePath(root, params.path);
    return { ...deleted, deleted: true };
  };
  register(WORKSPACE_COMMANDS.deleteFile, deleteFile);
  register(WORKSPACE_COMMANDS.deleteWorkspaceFile, deleteFile);

  const mkdir = (params: Record<string, unknown>) => {
    const record = requireRecord(db, requireId(params));
    const root = requireDirectory(record);
    if (typeof params.path !== 'string' || params.path.trim().length === 0) throw commandError('Expected a folder path.', 'invalid_params');
    const created = makeDirectory(root, params.path);
    return { ...created, created: true };
  };
  register(WORKSPACE_COMMANDS.mkdir, mkdir);
  register(WORKSPACE_COMMANDS.createWorkspaceDirectory, mkdir);

  const search = (params: Record<string, unknown>) => {
    const record = requireRecord(db, requireId(params));
    const root = requireDirectory(record);
    const query = typeof params.query === 'string' ? params.query : '';
    const maxResults = typeof params.maxResults === 'number' ? params.maxResults : typeof params.max_results === 'number' ? params.max_results : undefined;
    return { query, matches: searchFiles(root, query, { maxResults, includeDirectories: true }) };
  };
  register(WORKSPACE_COMMANDS.searchFiles, search);
  register(WORKSPACE_COMMANDS.searchWorkspaceFiles, search);

  register(WORKSPACE_COMMANDS.listWorkspaceFilePaths, (params) => {
    const record = requireRecord(db, requireId(params));
    const root = requireDirectory(record);
    const tree = walkTree(root);
    return { paths: tree.files, directories: tree.directories, truncated: tree.truncated };
  });

  register(WORKSPACE_COMMANDS.createWorkspaceFile, (params) => {
    const record = requireRecord(db, requireId(params));
    return writePayload(record, params.path, typeof params.content === 'string' ? params.content : '');
  });

  const changesFor = async (record: WorkspaceRecord): Promise<{ changes: WorkspaceChangesSnapshot; isGit: boolean }> => {
    const root = record.path;
    if (!existsSync(root) || !statSync(root).isDirectory()) {
      return { changes: emptyChanges(record.id, record.branch ?? '', record.baseBranch ?? ''), isGit: false };
    }
    if (!record.isGit && !(await isGitRepository(root))) {
      return { changes: emptyChanges(record.id, '', record.baseBranch ?? ''), isGit: false };
    }
    const [branch, baseBranch] = await Promise.all([getCurrentBranch(root), record.baseBranch ?? detectBaseBranch(root, record.branch)]);
    const summary = await getStatus(root);
    const changes: WorkspaceChangesSnapshot = {
      workspaceId: record.id,
      branch: branch ?? record.branch ?? '',
      baseBranch: baseBranch ?? 'main',
      files: summary.files,
      insertions: summary.insertions,
      deletions: summary.deletions,
      updatedAt: nowIso(),
    };
    return { changes, isGit: true };
  };

  const handleGetChanges = async (params: Record<string, unknown>) => {
    const record = requireRecord(db, requireId(params));
    return changesFor(record);
  };
  register(WORKSPACE_COMMANDS.getChanges, handleGetChanges);
  register(WORKSPACE_COMMANDS.getWorkspaceChanges, handleGetChanges);

  register(WORKSPACE_COMMANDS.fileDiff, async (params) => {
    const record = requireRecord(db, requireId(params));
    const root = requireDirectory(record);
    const relPath = typeof params.path === 'string' ? params.path : '';
    if (!relPath) throw commandError('Expected a file path.', 'invalid_params');
    resolveInside(root, relPath);
    if (!(await isGitRepository(root))) throw commandError('This folder is not a Git repository.', 'not_a_git_repository');
    const status = typeof params.status === 'string' ? (params.status as WorkspaceChangedFileStatus) : undefined;
    const normalized = toRelativePosix(root, resolveInside(root, relPath));
    const diff = await getFileDiff(root, normalized, status);
    return { path: normalized, diff };
  });

  register(WORKSPACE_COMMANDS.listBranches, async (params) => {
    const record = requireRecord(db, requireId(params));
    const root = requireDirectory(record);
    if (!(await isGitRepository(root))) return { branches: [], current: null };
    return listBranches(root);
  });

  register(WORKSPACE_COMMANDS.checkoutBranch, async (params) => {
    const record = requireRecord(db, requireId(params));
    const root = requireDirectory(record);
    if (!record.isGit) throw commandError('This folder is not a Git repository.', 'not_a_git_repository');
    const branch = typeof params.branch === 'string' ? params.branch : '';
    if (!branch) throw commandError('Choose a branch.', 'invalid_params');
    const current = await checkoutBranch(root, branch);
    const updated: WorkspaceRecord = { ...record, branch: current, updatedAt: nowIso() };
    writeOne(db, updated);
    broadcast({ type: WORKSPACE_EVENTS.changed, workspace: toSummary(updated) });
    return { workspace: toSummary(updated), branch: current };
  });

  register(WORKSPACE_COMMANDS.createBranch, async (params) => {
    const record = requireRecord(db, requireId(params));
    const root = requireDirectory(record);
    if (!record.isGit) throw commandError('This folder is not a Git repository.', 'not_a_git_repository');
    const name = typeof params.name === 'string' ? params.name : typeof params.branch === 'string' ? params.branch : '';
    const branch = await createBranch(root, name);
    const updated: WorkspaceRecord = { ...record, branch, updatedAt: nowIso() };
    writeOne(db, updated);
    broadcast({ type: WORKSPACE_EVENTS.changed, workspace: toSummary(updated) });
    return { workspace: toSummary(updated), branch };
  });

  const handleCommit = async (params: Record<string, unknown>) => {
    const record = requireRecord(db, requireId(params));
    const root = requireDirectory(record);
    if (!record.isGit) throw commandError('This folder is not a Git repository.', 'not_a_git_repository');
    const message =
      typeof params.message === 'string'
        ? params.message
        : typeof params.commit_message === 'string'
          ? params.commit_message
          : typeof params.summary === 'string'
            ? params.summary
            : '';
    const rawPaths = Array.isArray(params.paths) ? params.paths.filter((entry): entry is string => typeof entry === 'string' && entry.length > 0) : [];
    const paths = rawPaths.map((entry) => toRelativePosix(root, resolveInside(root, entry)));
    const outcome = await commitChanges(root, message, paths.length > 0 ? paths : undefined);
    const updated: WorkspaceRecord = { ...record, updatedAt: nowIso(), lastOpenedAt: nowIso() };
    writeOne(db, updated);
    return outcome;
  };
  register(WORKSPACE_COMMANDS.commit, handleCommit);
  register(WORKSPACE_COMMANDS.commitWorkspaceFiles, handleCommit);

  register(WORKSPACE_COMMANDS.discardFile, async (params) => {
    const record = requireRecord(db, requireId(params));
    const root = requireDirectory(record);
    if (!record.isGit) throw commandError('This folder is not a Git repository.', 'not_a_git_repository');
    const relPath = typeof params.path === 'string' ? params.path : '';
    if (!relPath) throw commandError('Expected a file path.', 'invalid_params');
    const normalized = toRelativePosix(root, resolveInside(root, relPath));
    await discardFile(root, normalized);
    return { path: normalized, discarded: true };
  });

  register(WORKSPACE_COMMANDS.discardWorkspaceFileChanges, async (params) => {
    const record = requireRecord(db, requireId(params));
    const root = requireDirectory(record);
    if (!record.isGit) throw commandError('This folder is not a Git repository.', 'not_a_git_repository');
    const targets = Array.isArray(params.paths) ? params.paths.filter((entry): entry is string => typeof entry === 'string') : null;
    const paths = targets && targets.length > 0 ? targets : (await getStatus(root)).files.map((file) => file.path);
    const discarded: string[] = [];
    for (const entry of paths) {
      const normalized = toRelativePosix(root, resolveInside(root, entry));
      await discardFile(root, normalized);
      discarded.push(normalized);
    }
    return { workspace_id: record.id, discarded };
  });

  register(WORKSPACE_COMMANDS.getWorkspaceDiskUsage, (params) => {
    const ids = Array.isArray(params.workspace_ids) ? params.workspace_ids.filter((id): id is string => typeof id === 'string') : [];
    const usage: WorkspaceDiskUsage[] = [];
    for (const id of ids) {
      const record = readOne(db, id);
      if (!record) continue;
      let filesBytes = 0;
      try {
        filesBytes = computeDirectoryBytes(record.path);
      } catch {
        filesBytes = 0;
      }
      usage.push({ workspaceId: id, filesBytes, chatBytes: 0, totalBytes: filesBytes });
    }
    return { usage };
  });

  register(WORKSPACE_COMMANDS.saveLayout, (params) => {
    const id = requireId(params);
    const record = requireRecord(db, id);
    const layout = sanitizeLayout(params.layout);
    const updated: WorkspaceRecord = { ...record, layout, updatedAt: nowIso() };
    writeOne(db, updated);
    return { workspace_id: id, layout };
  });

  register(WORKSPACE_COMMANDS.getLayout, (params) => {
    const id = requireId(params);
    const record = requireRecord(db, id);
    return { workspace_id: id, layout: record.layout };
  });

  register(WORKSPACE_COMMANDS.repairWorkspaceDiff, async (params) => {
    const record = requireRecord(db, requireId(params));
    const updated: WorkspaceRecord = { ...record, updatedAt: nowIso() };
    writeOne(db, updated);
    const changes = await changesFor(updated);
    broadcast({ type: WORKSPACE_EVENTS.changed, workspace: toSummary(updated) });
    return { workspace_id: record.id, ...changes };
  });

  register(WORKSPACE_COMMANDS.downloadWorkspaceEntry, () => {
    throw commandError('Downloads are not available in this build.', 'not_supported');
  });

  register(WORKSPACE_COMMANDS.cancelWorkspaceDownload, () => ({ cancelled: false }));

  register(WORKSPACE_COMMANDS.subscribeWorkspaceChanges, (params) => {
    const id = requireId(params);
    requireRecord(db, id);
    return { workspace_id: id, subscribed: true };
  });

  register(WORKSPACE_COMMANDS.unsubscribeWorkspaceChanges, (params) => {
    const id = requireId(params);
    return { workspace_id: id, subscribed: false };
  });
}
