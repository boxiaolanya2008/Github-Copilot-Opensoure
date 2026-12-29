import { wsInvoke } from '@/protocol/client';

export interface PanelWorkspace {
  id: string;
  name: string;
  path: string | null;
  displayPath: string | null;
  isGit: boolean;
  branch: string | null;
  baseBranch: string | null;
  remoteUrl: string | null;
  repositoryFullName: string | null;
  workspaceType: string | null;
  lifecycleStatus: string | null;
}

export interface PanelSession {
  id: string;
  title: string | null;
  model: string | null;
  status: string | null;
  workspaceId: string | null;
  cwd: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  messageCount: number | null;
  executionLocation: string | null;
}

export interface PanelAccount {
  id: string;
  login: string;
  name: string | null;
  avatarUrl: string | null;
  host: string;
  isDefault: boolean;
}

export interface PanelFileEntry {
  name: string;
  path: string;
  kind: 'file' | 'directory';
  size: number | null;
}

export interface PanelFileContent {
  path: string;
  content: string;
  size: number | null;
  binary: boolean;
  truncated: boolean;
  language: string | null;
}

export interface PanelChangedFile {
  path: string;
  oldPath: string | null;
  status: string;
  insertions: number;
  deletions: number;
}

export interface PanelChanges {
  files: PanelChangedFile[];
  insertions: number;
  deletions: number;
  branch: string;
  baseBranch: string;
  isGit: boolean;
  updatedAt: string | null;
}

export interface PanelModelOption {
  id: string;
  model: string;
  displayName: string;
  providerName: string | null;
}

export interface PanelModelSummary {
  activeId: string | null;
  auto: boolean;
  models: PanelModelOption[];
  error: string | null;
}

interface CommandAttempt {
  command: string;
  params: Record<string, unknown>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringValue(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function numberValue(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function panelErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) return error.message;
  if (typeof error === 'string' && error.trim().length > 0) return error;
  return 'Something went wrong. Try again.';
}

function isUnknownCommandError(error: unknown): boolean {
  if (!isRecord(error)) return false;
  if (error.code === 'unknown_command') return true;
  const message = error.message;
  return typeof message === 'string' && /unknown command/i.test(message);
}

async function invokeFirst<T>(attempts: CommandAttempt[]): Promise<T> {
  let lastError: unknown;
  for (const attempt of attempts) {
    try {
      return await wsInvoke<T>(attempt.command, attempt.params);
    } catch (error) {
      if (isUnknownCommandError(error)) {
        lastError = error;
        continue;
      }
      throw error;
    }
  }
  throw lastError ?? new Error('No workspace command is available.');
}

function unwrapResult(result: unknown): Record<string, unknown> | null {
  if (!isRecord(result)) return null;
  if (isRecord(result.data)) return result.data;
  if (isRecord(result.result) && isRecord(result.result.Ok)) return result.result.Ok;
  return result;
}

function workspaceIdParams(workspaceId: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { workspace_id: workspaceId, workspaceId, ...extra };
}

function normalizeWorkspace(raw: unknown): PanelWorkspace | null {
  if (!isRecord(raw)) return null;
  const id = stringValue(raw.id) ?? stringValue(raw.workspaceId) ?? stringValue(raw.workspace_id);
  if (!id) return null;
  const path = stringValue(raw.path) ?? stringValue(raw.workspacePath) ?? stringValue(raw.cwd);
  return {
    id,
    name: stringValue(raw.name) ?? stringValue(raw.title) ?? id,
    path,
    displayPath: stringValue(raw.displayPath) ?? path,
    isGit: raw.isGit === true,
    branch: stringValue(raw.branch),
    baseBranch: stringValue(raw.baseBranch) ?? stringValue(raw.base_branch),
    remoteUrl: stringValue(raw.remoteUrl) ?? stringValue(raw.remote_url),
    repositoryFullName: stringValue(raw.repositoryFullName) ?? stringValue(raw.repository_full_name) ?? stringValue(raw.repositoryId),
    workspaceType: stringValue(raw.workspaceType) ?? stringValue(raw.workspace_type),
    lifecycleStatus: stringValue(raw.lifecycleStatus) ?? stringValue(raw.lifecycle_status),
  };
}

export async function fetchWorkspaceList(): Promise<PanelWorkspace[]> {
  const result = await invokeFirst<unknown>([
    { command: 'workspaces.list', params: {} },
    { command: 'list_workspaces', params: {} },
  ]);
  const payload = unwrapResult(result);
  const rawList = Array.isArray(result)
    ? result
    : Array.isArray(payload?.workspaces)
      ? payload.workspaces
      : Array.isArray(payload?.data)
        ? payload.data
        : [];
  return rawList
    .map((item) => normalizeWorkspace(item))
    .filter((workspace): workspace is PanelWorkspace => workspace !== null);
}

export async function fetchWorkspace(workspaceId: string): Promise<PanelWorkspace | null> {
  let result: unknown;
  try {
    result = await invokeFirst<unknown>([
      { command: 'workspaces.get', params: workspaceIdParams(workspaceId, { id: workspaceId }) },
      { command: 'get_workspace', params: workspaceIdParams(workspaceId, { id: workspaceId }) },
    ]);
  } catch (error) {
    if (isRecord(error) && (error.code === 'workspace_not_found' || error.code === 'not_found')) return null;
    throw error;
  }
  const payload = unwrapResult(result);
  const raw = payload?.workspace ?? payload?.result ?? payload ?? result;
  const workspace = normalizeWorkspace(raw);
  if (workspace) return workspace;
  const list = await fetchWorkspaceList();
  return list.find((item) => item.id === workspaceId) ?? null;
}

function normalizeSession(raw: unknown, fallbackId: string): PanelSession {
  const record = isRecord(raw) ? raw : {};
  const id = stringValue(record.id) ?? stringValue(record.session_id) ?? stringValue(record.sessionId) ?? fallbackId;
  const model = stringValue(record.model) ?? stringValue(record.modelId) ?? stringValue(record.model_id);
  const status = stringValue(record.status) ?? (record.isRunning === true ? 'working' : null);
  return {
    id,
    title: stringValue(record.title) ?? stringValue(record.promptDerivedTitle),
    model,
    status,
    workspaceId: stringValue(record.workspaceId) ?? stringValue(record.workspace_id),
    cwd: stringValue(record.cwd),
    createdAt: stringValue(record.createdAt) ?? stringValue(record.created_at),
    updatedAt: stringValue(record.updatedAt) ?? stringValue(record.updated_at),
    messageCount: numberValue(record.messageCount) ?? numberValue(record.message_count),
    executionLocation: stringValue(record.executionLocation) ?? stringValue(record.execution_location),
  };
}

export async function fetchSession(sessionId: string): Promise<PanelSession | null> {
  const result = await invokeFirst<unknown>([
    { command: 'get_session', params: { session_id: sessionId, sessionId } },
    { command: 'sessions.get', params: { session_id: sessionId, sessionId } },
  ]);
  const record = isRecord(result) ? result : null;
  const data = unwrapResult(result);
  const raw = data?.session !== undefined ? data.session : record?.session;
  if (!isRecord(raw)) return null;
  return normalizeSession(raw, sessionId);
}

export async function fetchAccounts(): Promise<PanelAccount[]> {
  const result = await invokeFirst<unknown>([
    { command: 'list_accounts', params: {} },
    { command: 'accounts_list', params: {} },
  ]);
  const payload = unwrapResult(result);
  const rawList = Array.isArray(result)
    ? result
    : Array.isArray(payload?.accounts)
      ? payload.accounts
      : Array.isArray(payload?.data)
        ? payload.data
        : [];
  const accounts: PanelAccount[] = [];
  for (const item of rawList) {
    if (!isRecord(item)) continue;
    const login = stringValue(item.login);
    if (!login) continue;
    const kind = stringValue(item.kind);
    if (kind && kind !== 'github' && kind !== 'github_enterprise_server') continue;
    accounts.push({
      id: stringValue(item.id) ?? login,
      login,
      name: stringValue(item.name),
      avatarUrl: stringValue(item.avatarUrl) ?? stringValue(item.avatar_url),
      host: stringValue(item.host) ?? 'github.com',
      isDefault: item.isDefault === true || item.is_default === true,
    });
  }
  return accounts;
}

function normalizeEntryPath(parentPath: string, item: Record<string, unknown>, name: string): string {
  const rawPath = stringValue(item.path);
  if (rawPath) return rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
  return parentPath ? `${parentPath}/${name}` : name;
}

function normalizeEntryKind(item: Record<string, unknown>): 'file' | 'directory' {
  const kind = stringValue(item.kind) ?? stringValue(item.type);
  if (kind === 'directory' || kind === 'dir' || kind === 'folder') return 'directory';
  if (item.isDirectory === true) return 'directory';
  return 'file';
}

export async function fetchDirectory(workspaceId: string, path: string): Promise<PanelFileEntry[]> {
  const result = await invokeFirst<unknown>([
    { command: 'workspaces.list_files', params: workspaceIdParams(workspaceId, { path }) },
    { command: 'list_workspace_files', params: workspaceIdParams(workspaceId, { path }) },
    { command: 'list_dir', params: workspaceIdParams(workspaceId, { path }) },
  ]);
  const payload = unwrapResult(result);
  const rawList = Array.isArray(result)
    ? result
    : Array.isArray(payload?.entries)
      ? payload.entries
      : Array.isArray(payload?.files)
        ? payload.files
        : Array.isArray(payload?.children)
          ? payload.children
          : [];
  const parentPath = path.replace(/^\/+|\/+$/g, '');
  const entries: PanelFileEntry[] = [];
  for (const item of rawList) {
    if (typeof item === 'string') {
      const normalized = item.replace(/\\/g, '/').replace(/^\/+/, '');
      const name = normalized.slice(normalized.lastIndexOf('/') + 1);
      if (!name) continue;
      entries.push({ name, path: normalized, kind: normalized.endsWith('/') ? 'directory' : 'file', size: null });
      continue;
    }
    if (!isRecord(item)) continue;
    const kind = normalizeEntryKind(item);
    const name = stringValue(item.name) ?? null;
    const entryPath = normalizeEntryPath(parentPath, item, name ?? '');
    if (!name || !entryPath) continue;
    entries.push({
      name,
      path: entryPath,
      kind,
      size: numberValue(item.size),
    });
  }
  entries.sort((left, right) => {
    if (left.kind !== right.kind) return left.kind === 'directory' ? -1 : 1;
    return left.name.localeCompare(right.name, undefined, { sensitivity: 'base', numeric: true });
  });
  return entries;
}

function decodeBase64Utf8(value: string): string {
  if (typeof atob !== 'function') return value;
  try {
    const binary = atob(value);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return value;
  }
}

export async function fetchFileContent(workspaceId: string, path: string): Promise<PanelFileContent> {
  const result = await invokeFirst<unknown>([
    { command: 'workspaces.read_file', params: workspaceIdParams(workspaceId, { path }) },
    { command: 'read_workspace_file', params: workspaceIdParams(workspaceId, { path }) },
    { command: 'read_file', params: workspaceIdParams(workspaceId, { path }) },
  ]);
  const payload = unwrapResult(result);
  if (!payload) throw new Error('File not found.');
  const encoding = stringValue(payload.encoding);
  let content = typeof payload.content === 'string' ? payload.content : '';
  if (encoding === 'base64' && content) content = decodeBase64Utf8(content);
  const binary = payload.binary === true || payload.isBinary === true;
  return {
    path: stringValue(payload.path) ?? path,
    content: binary ? '' : content,
    size: numberValue(payload.size),
    binary,
    truncated: payload.truncated === true,
    language: stringValue(payload.language),
  };
}

const CHANGE_STATUS: Record<string, string> = {
  a: 'added',
  m: 'modified',
  d: 'deleted',
  r: 'renamed',
  c: 'copied',
  '?': 'untracked',
  u: 'modified',
  '!': 'modified',
  added: 'added',
  modified: 'modified',
  deleted: 'deleted',
  renamed: 'renamed',
  copied: 'copied',
  untracked: 'untracked',
  changed: 'modified',
  conflict: 'modified',
};

function normalizeChangeStatus(value: unknown): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw) return 'modified';
  const mapped = CHANGE_STATUS[raw] ?? CHANGE_STATUS[raw.toLowerCase()];
  if (mapped) return mapped;
  for (const char of raw) {
    const single = CHANGE_STATUS[char.toLowerCase()];
    if (single) return single;
  }
  return 'modified';
}

export async function fetchWorkspaceChanges(workspaceId: string): Promise<PanelChanges> {
  const result = await invokeFirst<unknown>([
    { command: 'workspaces.get_changes', params: workspaceIdParams(workspaceId) },
    { command: 'get_workspace_changes', params: workspaceIdParams(workspaceId) },
  ]);
  const payload = unwrapResult(result) ?? {};
  const rawChanges = payload.changes;
  const snapshot = isRecord(rawChanges) ? rawChanges : payload;
  const rawFiles: unknown[] = Array.isArray(rawChanges)
    ? rawChanges
    : Array.isArray(snapshot.files)
      ? snapshot.files
      : Array.isArray(payload.files)
        ? payload.files
        : [];
  const files: PanelChangedFile[] = [];
  for (const item of rawFiles) {
    if (!isRecord(item)) continue;
    const path = stringValue(item.path);
    if (!path) continue;
    files.push({
      path,
      oldPath: stringValue(item.oldPath) ?? stringValue(item.old_path),
      status: normalizeChangeStatus(item.status),
      insertions: numberValue(item.insertions) ?? numberValue(item.additions) ?? 0,
      deletions: numberValue(item.deletions) ?? 0,
    });
  }
  const stats = isRecord(payload.stats) ? payload.stats : {};
  const insertions =
    numberValue(snapshot.insertions) ??
    numberValue(snapshot.additions) ??
    numberValue(stats.insertions) ??
    files.reduce((total, file) => total + file.insertions, 0);
  const deletions =
    numberValue(snapshot.deletions) ?? numberValue(stats.deletions) ?? files.reduce((total, file) => total + file.deletions, 0);
  return {
    files,
    insertions,
    deletions,
    branch: stringValue(snapshot.branch) ?? stringValue(payload.branch) ?? '',
    baseBranch: stringValue(snapshot.baseBranch) ?? stringValue(snapshot.base_branch) ?? stringValue(payload.baseBranch) ?? '',
    isGit: payload.isGit !== false,
    updatedAt: stringValue(snapshot.updatedAt) ?? stringValue(snapshot.updated_at),
  };
}

export async function fetchWorkspaceFileDiff(workspaceId: string, path: string): Promise<string> {
  const result = await invokeFirst<unknown>([
    { command: 'workspaces.file_diff', params: workspaceIdParams(workspaceId, { path }) },
  ]);
  const payload = unwrapResult(result);
  const diff = payload?.diff ?? payload?.patch;
  if (typeof diff !== 'string') throw new Error('No diff is available for this file.');
  return diff;
}

function normalizeModelOption(raw: unknown): PanelModelOption | null {
  if (typeof raw === 'string' && raw.length > 0) return { id: raw, model: raw, displayName: raw, providerName: null };
  if (!isRecord(raw)) return null;
  const id = stringValue(raw.id) ?? stringValue(raw.modelId) ?? stringValue(raw.model);
  if (!id) return null;
  const model = stringValue(raw.model) ?? id;
  return {
    id,
    model,
    displayName: stringValue(raw.displayName) ?? model,
    providerName: stringValue(raw.providerName),
  };
}

export async function fetchModelSummary(sessionId?: string): Promise<PanelModelSummary> {
  let activeId: string | null = null;
  let auto = false;
  let activeError: string | null = null;
  try {
    const result = await invokeFirst<unknown>([
      { command: 'get_active_model', params: sessionId ? { session_id: sessionId } : {} },
    ]);
    const payload = unwrapResult(result);
    if (typeof result === 'string') activeId = stringValue(result);
    else if (payload) {
      activeId =
        stringValue(payload.modelId) ??
        stringValue(payload.model_id) ??
        stringValue(payload.activeModel) ??
        stringValue(payload.value);
      auto = payload.auto === true || activeId === 'auto';
    }
  } catch (error) {
    activeError = panelErrorMessage(error);
  }

  let models: PanelModelOption[] = [];
  let modelsError: string | null = null;
  try {
    const result = await invokeFirst<unknown>([
      {
        command: 'list_session_models',
        params: { session_id: sessionId ?? null, sessionId: sessionId ?? null },
      },
      { command: 'list_models', params: {} },
    ]);
    const payload = unwrapResult(result);
    const rawModels = Array.isArray(result)
      ? result
      : Array.isArray(payload?.models)
        ? payload.models
        : [];
    models = rawModels
      .map((item) => normalizeModelOption(item))
      .filter((item): item is PanelModelOption => item !== null);
  } catch (error) {
    modelsError = panelErrorMessage(error);
  }

  return {
    activeId,
    auto,
    models,
    error: modelsError ?? activeError,
  };
}
