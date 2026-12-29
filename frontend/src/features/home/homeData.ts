import { useCallback, useEffect, useMemo, useState } from 'react';
import { isArchivedWorkspace, type WorkspaceSummary } from '@shared/domain/workspaces';
import type { RecentItemEntry, RecentItemKind } from '@shared/domain/search';
import { onSocketStatus } from '@/protocol/client';
import { accountStore, requestAccountsList, useAccountStore } from '@/stores/accountStore';
import { loadRepositories, useRepositoryStore } from '@/stores/repositoryStore';
import { sessionActions, useSessionStore, type SessionRecordState } from '@/stores/sessionStore';
import {
  loadWorkspaces,
  subscribeWorkspaceEvents,
  useWorkspaceStore,
} from '@/stores/workspaceStore';
import { recentItemsStore, selectRecentEntries, useRecentItems } from '@/features/search/recentItemsStore';

export interface HomeSessionItem {
  id: string;
  title: string;
  updatedAt: string;
  isPinned: boolean;
  hasUnread: boolean;
  workspaceId: string | null;
  messageCount: number | null;
}

export interface HomeWorkspaceItem {
  id: string;
  name: string;
  displayPath: string;
  branch: string | null;
  repositoryFullName: string | null;
  updatedAt: string;
}

export interface HomeRepositoryItem {
  id: string;
  fullName: string;
  owner: string;
  name: string;
  isPrivate: boolean;
  language: string | null;
  updatedAt: string;
}

export interface RecentItemView {
  id: string;
  kind: RecentItemKind;
  key: string;
  title: string;
  subtitle: string;
  href: string;
  openedAt: number;
}

export interface HomeData {
  sessions: HomeSessionItem[];
  sessionsTotal: number;
  sessionsLoading: boolean;
  sessionsLoaded: boolean;
  sessionsError: string | null;
  workspaces: HomeWorkspaceItem[];
  workspacesTotal: number;
  workspacesLoading: boolean;
  workspacesLoaded: boolean;
  workspacesError: string | null;
  repositories: HomeRepositoryItem[];
  repositoriesTotal: number;
  repositoriesLoading: boolean;
  repositoriesLoaded: boolean;
  repositoriesError: string | null;
  githubConnected: boolean;
  accountsLoaded: boolean;
  recentItems: RecentItemView[];
  recentTotal: number;
  openRecent(entry: RecentItemView): void;
}

const HOME_LIST_LIMIT = 5;

function toSessionItem(session: SessionRecordState): HomeSessionItem {
  return {
    id: session.id,
    title: session.title?.trim() || 'New session',
    updatedAt: session.updatedAt,
    isPinned: session.pinned === true,
    hasUnread: session.hasUnread,
    workspaceId: session.workspaceId ?? null,
    messageCount: typeof session.messageCount === 'number' ? session.messageCount : null,
  };
}

function toWorkspaceItem(workspace: WorkspaceSummary): HomeWorkspaceItem {
  return {
    id: workspace.id,
    name: workspace.name || 'Untitled workspace',
    displayPath: workspace.displayPath || workspace.path || '',
    branch: workspace.branch ?? null,
    repositoryFullName: workspace.repositoryFullName ?? null,
    updatedAt: workspace.updatedAt,
  };
}

export function buildRecentItemViews(
  entries: RecentItemEntry[],
  sessions: Map<string, SessionRecordState>,
  workspaces: Record<string, WorkspaceSummary>,
  repositories: HomeRepositoryItem[],
): RecentItemView[] {
  return entries.map((entry) => {
    const id = `${entry.kind}:${entry.key}`;
    if (entry.kind === 'chat') {
      const session = sessions.get(entry.key);
      return {
        id,
        kind: entry.kind,
        key: entry.key,
        title: session?.title?.trim() || 'Untitled chat',
        subtitle: 'Chat',
        href: `/chats/${entry.key}`,
        openedAt: entry.openedAt,
      };
    }
    if (entry.kind === 'workspace') {
      const workspace = workspaces[entry.key];
      return {
        id,
        kind: entry.kind,
        key: entry.key,
        title: workspace?.name || entry.key,
        subtitle: workspace?.repositoryFullName || workspace?.branch || 'Workspace',
        href: `/workspaces/${entry.key}`,
        openedAt: entry.openedAt,
      };
    }
    if (entry.kind === 'repository') {
      const repository = repositories.find((item) => item.id === entry.key || item.fullName === entry.key);
      return {
        id,
        kind: entry.kind,
        key: entry.key,
        title: repository?.fullName ?? entry.key,
        subtitle: 'Repository',
        href: repository ? `/${repository.owner}/${repository.name}` : `/repositories/${entry.key}`,
        openedAt: entry.openedAt,
      };
    }
    if (entry.kind === 'pull-request') {
      return {
        id,
        kind: entry.kind,
        key: entry.key,
        title: `Pull request ${entry.key}`,
        subtitle: 'Pull request',
        href: `/pulls/${entry.key}`,
        openedAt: entry.openedAt,
      };
    }
    return {
      id,
      kind: entry.kind,
      key: entry.key,
      title: `Issue ${entry.key}`,
      subtitle: 'Issue',
      href: `/issues/${entry.key}`,
      openedAt: entry.openedAt,
    };
  });
}

export function useHomeData(): HomeData {
  const sessionsMap = useSessionStore((state) => state.sessions);
  const sessionsLoaded = useSessionStore((state) => state.loaded);
  const sessionsLoading = useSessionStore((state) => state.loading);
  const sessionsError = useSessionStore((state) => state.loadError);

  const workspacesById = useWorkspaceStore((state) => state.workspacesById);
  const workspaceOrder = useWorkspaceStore((state) => state.workspaceOrder);
  const workspacesLoaded = useWorkspaceStore((state) => state.hasLoaded);
  const workspacesLoading = useWorkspaceStore((state) => state.isLoading);
  const workspacesError = useWorkspaceStore((state) => state.error);

  const repositories = useRepositoryStore((state) => state.repositories);
  const repositoriesLoaded = useRepositoryStore((state) => state.loaded);
  const repositoriesLoading = useRepositoryStore((state) => state.loading);
  const repositoriesError = useRepositoryStore((state) => state.error);

  const accounts = useAccountStore((state) => state.accounts);
  const accountsLoaded = useAccountStore((state) => state.accountsLoaded);
  const isAuthenticated = useAccountStore((state) => state.isAuthenticated);
  const [accountsChecked, setAccountsChecked] = useState(() => accountStore.getState().accountsLoaded);

  const recentEntries = useRecentItems(selectRecentEntries);

  useEffect(() => {
    void sessionActions.loadSessions();
    void loadWorkspaces();
    void loadRepositories(true);
    const unsubscribeWorkspaces = subscribeWorkspaceEvents();
    let active = true;
    let inFlight = false;

    const checkAccounts = () => {
      if (accountStore.getState().accountsLoaded) {
        if (active) setAccountsChecked(true);
        return;
      }
      if (inFlight) return;
      inFlight = true;
      requestAccountsList()
        .catch(() => {
          accountStore.getState().setAuthLoaded();
        })
        .finally(() => {
          inFlight = false;
          if (active) setAccountsChecked(true);
        });
    };

    checkAccounts();
    const unsubscribeSocket = onSocketStatus((status) => {
      if (status !== 'open') return;
      if (!accountStore.getState().accountsLoaded) checkAccounts();
      void loadWorkspaces();
      void loadRepositories(true);
    });
    return () => {
      active = false;
      unsubscribeWorkspaces();
      unsubscribeSocket();
    };
  }, []);

  const allSessions = useMemo(() => {
    const rows: SessionRecordState[] = [];
    for (const session of sessionsMap.values()) {
      if (session.archivedAt != null) continue;
      rows.push(session);
    }
    return rows.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  }, [sessionsMap]);

  const allWorkspaces = useMemo(() => {
    const rows: WorkspaceSummary[] = [];
    for (const id of workspaceOrder) {
      const workspace = workspacesById[id];
      if (!workspace || isArchivedWorkspace(workspace)) continue;
      rows.push(workspace);
    }
    return rows.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  }, [workspaceOrder, workspacesById]);

  const repositoryItems = useMemo<HomeRepositoryItem[]>(
    () =>
      repositories
        .filter((repository) => !repository.isArchived)
        .map((repository) => ({
          id: repository.id,
          fullName: repository.fullName,
          owner: repository.owner,
          name: repository.name,
          isPrivate: repository.isPrivate,
          language: repository.language,
          updatedAt: repository.updatedAt,
        })),
    [repositories],
  );

  const githubConnected =
    isAuthenticated || accounts.some((account) => account.kind === 'github') || repositories.length > 0;

  const recentItems = useMemo(
    () => buildRecentItemViews(recentEntries, sessionsMap, workspacesById, repositoryItems),
    [recentEntries, sessionsMap, workspacesById, repositoryItems],
  );

  const openRecent = useCallback((entry: RecentItemView) => {
    recentItemsStore.getState().recordOpen(entry.kind, entry.key);
  }, []);

  const sessions = useMemo(() => allSessions.slice(0, HOME_LIST_LIMIT).map(toSessionItem), [allSessions]);
  const workspaces = useMemo(() => allWorkspaces.slice(0, HOME_LIST_LIMIT).map(toWorkspaceItem), [allWorkspaces]);

  return {
    sessions,
    sessionsTotal: allSessions.length,
    sessionsLoading,
    sessionsLoaded,
    sessionsError,
    workspaces,
    workspacesTotal: allWorkspaces.length,
    workspacesLoading,
    workspacesLoaded,
    workspacesError,
    repositories: repositoryItems.slice(0, HOME_LIST_LIMIT),
    repositoriesTotal: repositoryItems.length,
    repositoriesLoading,
    repositoriesLoaded,
    repositoriesError,
    githubConnected,
    accountsLoaded: accountsLoaded || accountsChecked,
    recentItems: recentItems.slice(0, HOME_LIST_LIMIT),
    recentTotal: recentItems.length,
    openRecent,
  };
}
