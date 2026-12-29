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
  kind: 'agent' | 'cloud-project';
}

export interface SidebarUser {
  name: string;
  avatarUrl: string;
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
]);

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
    isDefault: raw.isDefault === true || raw.isActive === true,
  };
}

function pickUser(payload: unknown): SidebarUser {
  const list = Array.isArray(payload)
    ? payload
    : isRecord(payload) && Array.isArray(payload.accounts)
      ? payload.accounts
      : [];
  const accounts = list.map(normalizeAccount).filter((item): item is Account => item !== null);
  const defaultId = isRecord(payload) && typeof payload.defaultAccountId === 'string' ? payload.defaultAccountId : null;
  const account = accounts.find((item) => item.id === defaultId) ?? accounts.find((item) => item.isDefault) ?? accounts[0];
  if (!account) return { name: '', avatarUrl: '' };
  return { name: account.name || account.login, avatarUrl: account.avatarUrl };
}

function pickWorkspaces(payload: unknown): WorkspaceSummary[] {
  if (!isRecord(payload) || !Array.isArray(payload.workspaces)) return [];
  return payload.workspaces.filter((item): item is WorkspaceSummary => isRecord(item) && typeof item.id === 'string');
}

function pickProjects(payload: unknown): SidebarProjectRow[] {
  const list = Array.isArray(payload) ? payload : isRecord(payload) && Array.isArray(payload.projects) ? payload.projects : [];
  return list.flatMap((item) => {
    if (!isRecord(item) || typeof item.id !== 'string') return [];
    const name = typeof item.name === 'string' ? item.name : typeof item.title === 'string' ? item.title : 'Untitled';
    const kind: SidebarProjectRow['kind'] = item.kind === 'cloud-project' ? 'cloud-project' : 'agent';
    return [{ id: item.id, name, kind }];
  });
}

function buildGroups(workspaces: WorkspaceSummary[]): SidebarRepositoryGroup[] {
  const groups = new Map<string, SidebarRepositoryGroup>();
  for (const workspace of workspaces) {
    if (workspace.lifecycleStatus === 'archived' || workspace.archivedAt) continue;
    const repositoryId = workspace.repositoryId || workspace.repositoryName || 'sessions';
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
      isRunning: workspace.lifecycleStatus === 'creating',
      unread: workspace.unread === true,
    });
  }
  const result = Array.from(groups.values());
  for (const group of result) group.workspaces.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  result.sort((a, b) => a.name.localeCompare(b.name));
  return result;
}

function pickRepositoryNames(payload: unknown): Record<string, string> {
  const list = Array.isArray(payload) ? payload : isRecord(payload) && Array.isArray(payload.repositories) ? payload.repositories : [];
  const names: Record<string, string> = {};
  for (const item of list) {
    if (!isRecord(item)) continue;
    const id = typeof item.id === 'string' ? item.id : typeof item.fullName === 'string' ? item.fullName : null;
    const name = typeof item.name === 'string' && item.name ? item.name : typeof item.fullName === 'string' ? item.fullName : null;
    if (id && name) names[id] = name;
  }
  return names;
}

export interface SidebarData {
  groups: SidebarRepositoryGroup[];
  projects: SidebarProjectRow[];
  user: SidebarUser;
  repositoryNames: Record<string, string>;
  loaded: boolean;
  refresh: () => void;
}

export function useSidebarData(): SidebarData {
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [projects, setProjects] = useState<SidebarProjectRow[]>([]);
  const [user, setUser] = useState<SidebarUser>({ name: '', avatarUrl: '' });
  const [repositoryNames, setRepositoryNames] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef(true);

  const load = useCallback(async () => {
    const [workspaceResult, projectResult, accountResult, repositoryResult] = await Promise.allSettled([
      wsInvoke<unknown>('list_workspaces', { include_archived: false }, { timeoutMs: 8000 }),
      wsInvoke<unknown>('list_projects', {}, { timeoutMs: 8000 }),
      wsInvoke<unknown>('list_accounts', {}, { timeoutMs: 8000 }),
      wsInvoke<unknown>('list_repositories', {}, { timeoutMs: 8000 }),
    ]);
    if (!alive.current) return;
    if (workspaceResult.status === 'fulfilled') setWorkspaces(pickWorkspaces(workspaceResult.value));
    if (projectResult.status === 'fulfilled') setProjects(pickProjects(projectResult.value));
    if (accountResult.status === 'fulfilled') setUser(pickUser(accountResult.value));
    if (repositoryResult.status === 'fulfilled') setRepositoryNames(pickRepositoryNames(repositoryResult.value));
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

  return { groups: buildGroups(workspaces), projects, user, repositoryNames, loaded, refresh };
}
