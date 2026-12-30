import { useCallback, useEffect, useRef, useState } from 'react';
import { onServerEvent, wsInvoke } from '@/protocol/client';
import type { Account } from '@shared/domain/accounts';
import type { WorkspaceSummary } from '@shared/domain/workspaces';

export interface SidebarWorkspaceRow {
  id: string;
  title: string;
  repositoryId: string;
  updatedAt: string;
  isRunning: boolean;
  unread: boolean;
}

export interface SidebarRepositoryGroup {
  id: string;
  name: string;
  workspaces: SidebarWorkspaceRow[];
}

export interface SidebarProjectRow {
  id: string;
  name: string;
  kind: 'workspace';
  path?: string;
  workspaceId: string;
}

export interface SidebarSessionRow {
  id: string;
  title: string;
  workspaceId: string;
  workspaceName: string;
  workspacePath: string | null;
  updatedAt: string;
  status: string;
  isRunning: boolean;
  unread: boolean;
}

export interface SidebarWorkspaceSessionGroup {
  workspaceId: string;
  workspaceName: string;
  workspacePath: string | null;
  sessions: SidebarSessionRow[];
}

export const NO_WORKSPACE_GROUP_ID = '__no_workspace__';

export interface SidebarUser {
  login: string;
  name: string;
  avatarUrl: string;
  signedIn: boolean;
}

const REFRESH_EVENTS = new Set([
  'workspace_list',
  'workspace_created',
  'workspace_changed',
  'workspace_deleted',
  'workspace_archived',
  'workspace_ready',
  'workspace_failed',
  'accounts_changed',
  'account_list',
  'accounts_list',
  'account_login_succeeded',
  'github_account_auth_refreshed',
  'github_logout_success',
  'account_profile_updated',
  'general_chat_sessions_list',
  'general_chat_sessions_changed',
  'session_created',
  'session_updated',
  'session_deleted',
  'session_renamed',
  'session_archived',
  'session_restored',
]);

const EMPTY_USER: SidebarUser = { login: '', name: '', avatarUrl: '', signedIn: false };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeAccount(raw: unknown): Account | null {
  if (!isRecord(raw)) return null;
  const login = typeof raw.login === 'string' ? raw.login : '';
  const name = typeof raw.name === 'string' ? raw.name : '';
  if (!login && !name) return null;
  return {
    id: typeof raw.id === 'string' ? raw.id : login,
    kind: 'github',
    login,
    name,
    host: typeof raw.host === 'string' ? raw.host : 'github.com',
    avatarUrl: typeof raw.avatarUrl === 'string' ? raw.avatarUrl : '',
    isDefault: raw.isDefault === true || raw.isActive === true || raw.is_default === true,
  };
}

function pickUser(payload: unknown): SidebarUser {
  const list = Array.isArray(payload)
    ? payload
    : isRecord(payload) && Array.isArray(payload.accounts)
      ? payload.accounts
      : [];
  const accounts = list.map(normalizeAccount).filter((item): item is Account => item !== null);
  const defaultId = isRecord(payload)
    ? typeof payload.defaultAccountId === 'string'
      ? payload.defaultAccountId
      : typeof payload.default_account_id === 'string'
        ? payload.default_account_id
        : null
    : null;
  const account = accounts.find((item) => item.id === defaultId) ?? accounts.find((item) => item.isDefault) ?? accounts[0];
  if (!account) return EMPTY_USER;
  const displayName = account.name || account.login;
  return { login: account.login, name: displayName, avatarUrl: account.avatarUrl, signedIn: true };
}

function pickWorkspaces(payload: unknown): WorkspaceSummary[] {
  const list = Array.isArray(payload) ? payload : isRecord(payload) && Array.isArray(payload.workspaces) ? payload.workspaces : [];
  return list.filter((item): item is WorkspaceSummary => isRecord(item) && typeof item.id === 'string');
}

function isArchived(workspace: WorkspaceSummary): boolean {
  return workspace.lifecycleStatus === 'archived' || Boolean(workspace.archivedAt);
}

function basename(value: string | undefined): string {
  if (!value) return '';
  const trimmed = value.replace(/[\\/]+$/, '');
  const segments = trimmed.split(/[\\/]/);
  return segments[segments.length - 1] ?? '';
}

function buildProjects(workspaces: WorkspaceSummary[]): SidebarProjectRow[] {
  const byProject = new Map<string, { row: SidebarProjectRow; updatedAt: string }>();
  for (const workspace of workspaces) {
    if (isArchived(workspace)) continue;
    const path = workspace.path || workspace.displayPath || undefined;
    const id = workspace.repositoryFullName || workspace.repositoryId || path || workspace.id;
    const name =
      workspace.repositoryName ||
      workspace.repositoryFullName ||
      basename(path) ||
      workspace.name ||
      'Untitled project';
    const updatedAt = workspace.updatedAt || workspace.lastOpenedAt || '';
    const existing = byProject.get(id);
    if (!existing || updatedAt > existing.updatedAt) {
      byProject.set(id, {
        updatedAt,
        row: { id, name, kind: 'workspace', path, workspaceId: workspace.id },
      });
    }
  }
  return Array.from(byProject.values())
    .map((entry) => entry.row)
    .sort((left, right) => left.name.localeCompare(right.name));
}

function callSession(workspace: WorkspaceSummary): boolean {
  return workspace.lifecycleStatus === 'creating' || workspace.lifecycleStatus === 'loading';
}

function buildGroups(workspaces: WorkspaceSummary[]): SidebarRepositoryGroup[] {
  const groups = new Map<string, SidebarRepositoryGroup>();
  for (const workspace of workspaces) {
    if (isArchived(workspace)) continue;
    const repositoryId = workspace.repositoryId || workspace.repositoryFullName || workspace.repositoryName || 'sessions';
    const name = workspace.repositoryName || workspace.repositoryFullName || workspace.repositoryId || 'Sessions';
    let group = groups.get(repositoryId);
    if (!group) {
      group = { id: repositoryId, name, workspaces: [] };
      groups.set(repositoryId, group);
    }
    group.workspaces.push({
      id: workspace.id,
      title: workspace.name || 'New session',
      repositoryId,
      updatedAt: workspace.updatedAt,
      isRunning: callSession(workspace),
      unread: workspace.unread === true,
    });
  }
  const result = Array.from(groups.values());
  for (const group of result) group.workspaces.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  result.sort((a, b) => a.name.localeCompare(b.name));
  return result;
}

function pickRepositoryNames(payload: unknown, workspaces: WorkspaceSummary[]): Record<string, string> {
  const list = Array.isArray(payload) ? payload : isRecord(payload) && Array.isArray(payload.repositories) ? payload.repositories : [];
  const names: Record<string, string> = {};
  for (const item of list) {
    if (!isRecord(item)) continue;
    const id = typeof item.id === 'string' ? item.id : typeof item.fullName === 'string' ? item.fullName : null;
    const name = typeof item.name === 'string' && item.name ? item.name : typeof item.fullName === 'string' ? item.fullName : null;
    if (id && name) names[id] = name;
    if (typeof item.fullName === 'string' && typeof item.name === 'string' && item.name) names[item.fullName] = item.name;
  }
  for (const workspace of workspaces) {
    const keys = [workspace.repositoryId, workspace.repositoryFullName].filter((key): key is string => Boolean(key));
    const label = workspace.repositoryName || workspace.repositoryFullName;
    if (!label) continue;
    for (const key of keys) {
      if (!names[key]) names[key] = label;
    }
  }
  return names;
}

function buildWorkspaceTitles(workspaces: WorkspaceSummary[]): Record<string, string> {
  const titles: Record<string, string> = {};
  for (const workspace of workspaces) titles[workspace.id] = workspace.name || 'New session';
  return titles;
}

function pickSessionList(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) return payload.filter(isRecord);
  if (!isRecord(payload)) return [];
  for (const key of ['sessions', 'chats'] as const) {
    const list = payload[key];
    if (Array.isArray(list)) return list.filter(isRecord);
  }
  return [];
}

function toSidebarSessionRow(
  raw: Record<string, unknown>,
  workspacesById: Map<string, WorkspaceSummary>,
): SidebarSessionRow | null {
  const id = typeof raw.id === 'string' ? raw.id : typeof raw.session_id === 'string' ? raw.session_id : '';
  if (!id) return null;
  const workspaceId =
    typeof raw.workspaceId === 'string' ? raw.workspaceId : typeof raw.workspace_id === 'string' ? raw.workspace_id : '';
  const workspace = workspaceId ? workspacesById.get(workspaceId) : undefined;
  const workspacePath =
    typeof raw.workspacePath === 'string'
      ? raw.workspacePath
      : typeof raw.workspace_path === 'string'
        ? raw.workspace_path
        : workspace?.path ?? workspace?.displayPath ?? null;
  const workspaceName =
    typeof raw.workspaceName === 'string' && raw.workspaceName.length > 0
      ? raw.workspaceName
      : typeof raw.workspace_name === 'string' && raw.workspace_name.length > 0
        ? raw.workspace_name
        : workspace?.name ?? workspaceId;
  const title =
    typeof raw.title === 'string' && raw.title.trim().length > 0
      ? raw.title.trim()
      : typeof raw.lastMessagePreview === 'string' && raw.lastMessagePreview.trim().length > 0
        ? raw.lastMessagePreview.trim()
        : 'New session';
  const status = typeof raw.status === 'string' && raw.status.length > 0 ? raw.status : raw.isRunning === true ? 'working' : 'idle';
  return {
    id,
    title,
    workspaceId,
    workspaceName: workspaceName || 'No workspace',
    workspacePath: workspacePath ?? null,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : typeof raw.createdAt === 'string' ? raw.createdAt : '',
    status,
    isRunning: raw.isRunning === true || status === 'working' || status === 'loading',
    unread: raw.hasUnread === true || raw.unread === true,
  };
}

function buildWorkspaceSessionGroups(
  workspaces: WorkspaceSummary[],
  sessions: Record<string, unknown>[],
): SidebarWorkspaceSessionGroup[] {
  const workspacesById = new Map<string, WorkspaceSummary>();
  const groups = new Map<string, SidebarWorkspaceSessionGroup>();
  for (const workspace of workspaces) {
    workspacesById.set(workspace.id, workspace);
    if (isArchived(workspace)) continue;
    groups.set(workspace.id, {
      workspaceId: workspace.id,
      workspaceName: workspace.name || basename(workspace.path || workspace.displayPath) || 'Untitled workspace',
      workspacePath: workspace.path || workspace.displayPath || null,
      sessions: [],
    });
  }
  for (const raw of sessions) {
    const row = toSidebarSessionRow(raw, workspacesById);
    if (!row) continue;
    const key = row.workspaceId || NO_WORKSPACE_GROUP_ID;
    let group = groups.get(key);
    if (!group) {
      group = {
        workspaceId: key,
        workspaceName: row.workspaceId ? row.workspaceName : 'No workspace',
        workspacePath: row.workspaceId ? row.workspacePath : null,
        sessions: [],
      };
      groups.set(key, group);
    }
    group.sessions.push(row);
  }
  const result = Array.from(groups.values());
  for (const group of result) {
    group.sessions.sort((left, right) => {
      if (left.unread !== right.unread) return left.unread ? -1 : 1;
      return right.updatedAt.localeCompare(left.updatedAt);
    });
  }
  return result.sort((left, right) => {
    const leftLatest = left.sessions[0]?.updatedAt ?? '';
    const rightLatest = right.sessions[0]?.updatedAt ?? '';
    if (leftLatest !== rightLatest) return rightLatest.localeCompare(leftLatest);
    return left.workspaceName.localeCompare(right.workspaceName);
  });
}

export interface SidebarData {
  groups: SidebarRepositoryGroup[];
  projects: SidebarProjectRow[];
  user: SidebarUser;
  repositoryNames: Record<string, string>;
  workspaceTitles: Record<string, string>;
  workspaceGroups: SidebarWorkspaceSessionGroup[];
  sessionsByWorkspace: Record<string, SidebarSessionRow[]>;
  loaded: boolean;
  refresh: () => void;
}

export function useSidebarData(): SidebarData {
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [sessions, setSessions] = useState<Record<string, unknown>[]>([]);
  const [user, setUser] = useState<SidebarUser>(EMPTY_USER);
  const [repositoryNames, setRepositoryNames] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef(true);

  const load = useCallback(async () => {
    const [workspaceResult, accountResult, repositoryResult, sessionResult] = await Promise.allSettled([
      wsInvoke<unknown>('list_workspaces', { include_archived: true }, { timeoutMs: 8000 }),
      wsInvoke<unknown>('list_accounts', {}, { timeoutMs: 8000 }),
      wsInvoke<unknown>('list_repositories', {}, { timeoutMs: 8000 }),
      wsInvoke<unknown>('list_general_chat_sessions', {}, { timeoutMs: 8000 }),
    ]);
    if (!alive.current) return;
    const nextWorkspaces = workspaceResult.status === 'fulfilled' ? pickWorkspaces(workspaceResult.value) : [];
    if (workspaceResult.status === 'fulfilled') setWorkspaces(nextWorkspaces);
    if (accountResult.status === 'fulfilled') setUser(pickUser(accountResult.value));
    if (repositoryResult.status === 'fulfilled' || workspaceResult.status === 'fulfilled') {
      setRepositoryNames(pickRepositoryNames(repositoryResult.status === 'fulfilled' ? repositoryResult.value : null, nextWorkspaces));
    }
    const workspaceSessions = workspaceResult.status === 'fulfilled' ? pickSessionList(workspaceResult.value) : [];
    const listedSessions = sessionResult.status === 'fulfilled' ? pickSessionList(sessionResult.value) : [];
    if (listedSessions.length > 0) {
      const workspaceById = new Map(workspaceSessions.map((session) => [String(session.id ?? ''), session]));
      setSessions(
        listedSessions.map((session) => {
          const relation = workspaceById.get(String(session.id ?? ''));
          if (!relation) return session;
          return {
            ...session,
            workspaceId: session.workspaceId ?? session.workspace_id ?? relation.workspaceId ?? relation.workspace_id,
            workspaceName: session.workspaceName ?? session.workspace_name ?? relation.workspaceName ?? relation.workspace_name,
            workspacePath: session.workspacePath ?? session.workspace_path ?? relation.workspacePath ?? relation.workspace_path,
          };
        }),
      );
    } else if (listedSessions.length === 0 && sessionResult.status !== 'fulfilled') {
      setSessions(workspaceSessions);
    }
    setLoaded(true);
  }, []);

  const refresh = useCallback(() => {
    if (refreshTimer.current) return;
    refreshTimer.current = setTimeout(() => {
      refreshTimer.current = null;
      void load();
    }, 120);
  }, [load]);

  useEffect(() => {
    alive.current = true;
    void load();
    const unsubscribe = onServerEvent((event) => {
      if (REFRESH_EVENTS.has(event.type)) refresh();
    });
    return () => {
      alive.current = false;
      unsubscribe();
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
    };
  }, [load, refresh]);

  const workspaceGroups = buildWorkspaceSessionGroups(workspaces, sessions);
  const sessionsByWorkspace: Record<string, SidebarSessionRow[]> = {};
  for (const group of workspaceGroups) {
    if (group.sessions.length > 0) sessionsByWorkspace[group.workspaceId] = group.sessions;
  }

  return {
    groups: buildGroups(workspaces),
    projects: buildProjects(workspaces),
    user,
    repositoryNames,
    workspaceTitles: buildWorkspaceTitles(workspaces),
    workspaceGroups,
    sessionsByWorkspace,
    loaded,
    refresh,
  };
}
