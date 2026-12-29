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

export interface SidebarData {
  groups: SidebarRepositoryGroup[];
  projects: SidebarProjectRow[];
  user: SidebarUser;
  repositoryNames: Record<string, string>;
  workspaceTitles: Record<string, string>;
  loaded: boolean;
  refresh: () => void;
}

export function useSidebarData(): SidebarData {
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [user, setUser] = useState<SidebarUser>(EMPTY_USER);
  const [repositoryNames, setRepositoryNames] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef(true);

  const load = useCallback(async () => {
    const [workspaceResult, accountResult, repositoryResult] = await Promise.allSettled([
      wsInvoke<unknown>('list_workspaces', { include_archived: true }, { timeoutMs: 8000 }),
      wsInvoke<unknown>('list_accounts', {}, { timeoutMs: 8000 }),
      wsInvoke<unknown>('list_repositories', {}, { timeoutMs: 8000 }),
    ]);
    if (!alive.current) return;
    const nextWorkspaces = workspaceResult.status === 'fulfilled' ? pickWorkspaces(workspaceResult.value) : [];
    if (workspaceResult.status === 'fulfilled') setWorkspaces(nextWorkspaces);
    if (accountResult.status === 'fulfilled') setUser(pickUser(accountResult.value));
    if (repositoryResult.status === 'fulfilled' || workspaceResult.status === 'fulfilled') {
      setRepositoryNames(pickRepositoryNames(repositoryResult.status === 'fulfilled' ? repositoryResult.value : null, nextWorkspaces));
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

  return {
    groups: buildGroups(workspaces),
    projects: buildProjects(workspaces),
    user,
    repositoryNames,
    workspaceTitles: buildWorkspaceTitles(workspaces),
    loaded,
    refresh,
  };
}
