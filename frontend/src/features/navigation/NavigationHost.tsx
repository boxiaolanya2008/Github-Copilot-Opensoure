import { useCallback, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ACCOUNT_COMMANDS, isGitHubAccount } from '@shared/domain/accounts';
import { wsInvoke } from '@/protocol/client';
import { PATHS } from '@/router/paths';
import {
  accountStore,
  bindAccountEvents,
  requestAccountsList,
  requestSetDefaultAccount,
  useAccountStore,
} from '@/stores/accountStore';
import { loadRepositories, repositoryStore, useRepositoryStore } from '@/stores/repositoryStore';
import { toggleRightPanel } from '@/stores/rightPanelStore';
import { sessionActions, useSessionStore } from '@/stores/sessionStore';
import { uiStore } from '@/stores/uiStore';
import { CommandPalette } from './CommandPalette';
import { getNavigationCommand } from './commands';
import { installF6NavKeyboardHandler } from './f6Nav';
import {
  closeCommandPalette,
  NAVIGATION_EVENTS,
  navigationUiStore,
  openCommandPalette,
  useCommandPaletteOpen,
} from './navigationStore';
import {
  buildNavigationPaletteGroups,
  type PaletteAccountEntry,
  type PaletteNavigationOptions,
  type PaletteRepositoryEntry,
  type PaletteSessionEntry,
} from './paletteItems';
import { useCommandShortcuts, type CommandShortcutHandler } from './useCommandShortcuts';

export interface NavigationCommandContext {
  navigate: ReturnType<typeof useNavigate>;
  openPalette?: () => void;
  closePalette?: () => void;
  toggleRightPanel?: () => void;
  openFolder?: () => void;
}

const SETTINGS_ACTIVE_TAB_STORAGE_KEY = 'copilot:settings:active-tab';
const SESSION_ITEM_LIMIT = 8;

function dispatchNavigationEvent(name: string, detail?: Record<string, unknown>): void {
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

export function executeNavigationCommand(commandId: string, context: NavigationCommandContext): boolean {
  const command = getNavigationCommand(commandId);
  if (!command) return false;
  switch (commandId) {
    case 'app.quick-open':
      if (context.openPalette) context.openPalette();
      else openCommandPalette();
      return true;
    case 'navigation.history.back':
      context.navigate(-1);
      return true;
    case 'navigation.history.forward':
      context.navigate(1);
      return true;
    case 'navigation.sidebar.toggle':
      dispatchNavigationEvent(NAVIGATION_EVENTS.toggleSidebar);
      return true;
    case 'navigation.right-panel.toggle':
      if (context.toggleRightPanel) context.toggleRightPanel();
      else toggleRightPanel();
      return true;
    case 'app.workspace.open-folder':
      if (context.openFolder) context.openFolder();
      else context.navigate('/new');
      return true;
    case 'navigation.session.previous':
      dispatchNavigationEvent(NAVIGATION_EVENTS.navigateSession, { direction: 'previous' });
      return true;
    case 'navigation.session.next':
      dispatchNavigationEvent(NAVIGATION_EVENTS.navigateSession, { direction: 'next' });
      return true;
    case 'app.workspace.next-unread':
      dispatchNavigationEvent(NAVIGATION_EVENTS.jumpUnreadSession);
      return true;
    default:
      break;
  }
  if (command.route) {
    context.navigate(command.route);
    return true;
  }
  return false;
}

export function NavigationHost() {
  const navigate = useNavigate();
  const paletteOpen = useCommandPaletteOpen();
  const accounts = useAccountStore((state) => state.accounts);
  const defaultAccountId = useAccountStore((state) => state.defaultAccountId);
  const isAuthenticated = useAccountStore((state) => state.isAuthenticated);
  const sessions = useSessionStore((state) => state.sessions);
  const repositoryNames = useSessionStore((state) => state.repositoryNames);
  const repositories = useRepositoryStore((state) => state.repositories);

  useEffect(() => {
    const unbind = bindAccountEvents();
    void requestAccountsList().catch(() => {});
    return unbind;
  }, []);

  useEffect(() => {
    if (isAuthenticated) void loadRepositories(true);
  }, [isAuthenticated]);

  useEffect(() => {
    if (!paletteOpen) return;
    void sessionActions.loadSessions();
    if (isAuthenticated && !repositoryStore.getState().loaded) void loadRepositories();
  }, [paletteOpen, isAuthenticated]);

  useEffect(() => {
    const unsubscribe = navigationUiStore.subscribe((state, previous) => {
      if (!state.commandPaletteOpen && previous.commandPaletteOpen) {
        const active = document.activeElement;
        if (active instanceof HTMLElement && active.closest('[data-dialog-surface]')) active.blur();
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => installF6NavKeyboardHandler(), []);

  useEffect(() => {
    const onOpenShortcuts = () => uiStore.getState().setShowKeyboardShortcuts(true);
    window.addEventListener(NAVIGATION_EVENTS.openKeyboardShortcuts, onOpenShortcuts);
    return () => window.removeEventListener(NAVIGATION_EVENTS.openKeyboardShortcuts, onOpenShortcuts);
  }, []);

  const openSettingsTab = useCallback(
    (tab: string) => {
      try {
        window.localStorage.setItem(SETTINGS_ACTIVE_TAB_STORAGE_KEY, tab);
      } catch {
        // Storage can be unavailable; the tab event below still selects the tab.
      }
      navigate('/settings');
      window.setTimeout(() => {
        window.dispatchEvent(new CustomEvent('copilot:open-settings-tab', { detail: tab }));
      }, 0);
    },
    [navigate],
  );

  const handleSignOut = useCallback(() => {
    void wsInvoke(ACCOUNT_COMMANDS.logoutGithub, {}, { queueIfDisconnected: false })
      .then(() => {
        accountStore.getState().reset();
        sessionActions.refreshSessions();
        void loadRepositories(true);
      })
      .catch(() => {});
  }, []);

  const handleSwitchAccount = useCallback((accountId: string) => {
    void requestSetDefaultAccount(accountId)
      .then((payload) => {
        accountStore
          .getState()
          .applyAccountsPayload(payload.accounts ?? [], payload.gist_sharing_unavailable_reason ?? null);
        sessionActions.refreshSessions();
        void loadRepositories(true);
      })
      .catch(() => {});
  }, []);

  const runCommand = useCallback(
    (commandId: string, input: Record<string, unknown> = {}) => {
      if (commandId === 'app.workspace.jump') {
        const position = typeof input.position === 'string' ? input.position : input.position != null ? String(input.position) : '';
        if (position) dispatchNavigationEvent(NAVIGATION_EVENTS.jumpSession, { position });
        return;
      }
      executeNavigationCommand(commandId, {
        navigate,
        openPalette: openCommandPalette,
        closePalette: closeCommandPalette,
        toggleRightPanel,
        openFolder: () => navigate('/new'),
      });
    },
    [navigate],
  );

  const shortcutHandlers = useMemo<Record<string, CommandShortcutHandler>>(
    () => ({
      'app.quick-open': (_input, event) => {
        event.preventDefault();
        openCommandPalette();
      },
      'app.settings.open': () => runCommand('app.settings.open'),
      'navigation.history.back': () => runCommand('navigation.history.back'),
      'navigation.history.forward': () => runCommand('navigation.history.forward'),
      'navigation.sidebar.toggle': () => runCommand('navigation.sidebar.toggle'),
      'navigation.session.previous': () => runCommand('navigation.session.previous'),
      'navigation.session.next': () => runCommand('navigation.session.next'),
      'app.workspace.next-unread': () => runCommand('app.workspace.next-unread'),
      'app.workspace.jump': (input) => runCommand('app.workspace.jump', input),
      'app.shortcuts.help': () => {
        dispatchNavigationEvent(NAVIGATION_EVENTS.openKeyboardShortcuts);
      },
    }),
    [runCommand],
  );

  useCommandShortcuts(shortcutHandlers);

  const paletteAccounts = useMemo<PaletteAccountEntry[]>(
    () =>
      accounts.filter((account) => isGitHubAccount(account)).map((account) => ({
        id: account.id,
        login: account.login,
        host: account.host,
        isDefault: account.isDefault === true || account.id === defaultAccountId,
      })),
    [accounts, defaultAccountId],
  );

  const paletteSessions = useMemo<PaletteSessionEntry[]>(() => {
    const rows: PaletteSessionEntry[] = [];
    for (const session of sessions.values()) {
      if (session.archivedAt) continue;
      const title = session.title || session.promptDerivedTitle || 'New session';
      const repositoryName = session.repositoryId ? repositoryNames[session.repositoryId] : undefined;
      rows.push({ id: session.id, title, subtitle: repositoryName ?? session.location ?? undefined });
    }
    rows.sort((left, right) => {
      const leftTime = sessions.get(left.id)?.updatedAt ?? '';
      const rightTime = sessions.get(right.id)?.updatedAt ?? '';
      return rightTime.localeCompare(leftTime);
    });
    return rows.slice(0, SESSION_ITEM_LIMIT);
  }, [sessions, repositoryNames]);

  const paletteRepositories = useMemo<PaletteRepositoryEntry[]>(
    () =>
      isAuthenticated
        ? repositories.map((repository) => ({
            owner: repository.owner,
            name: repository.name,
            fullName: repository.fullName,
            description: repository.description,
          }))
        : [],
    [isAuthenticated, repositories],
  );

  const paletteGroups = useMemo(
    () =>
      buildNavigationPaletteGroups({
        onSelectCommand: (commandId) => runCommand(commandId),
        onOpenSession: (sessionId) => navigate(`/chats/${sessionId}`),
        onOpenRepository: (repository) =>
          navigate(`/${encodeURIComponent(repository.owner)}/${encodeURIComponent(repository.name)}`),
        onSignIn: () => navigate(PATHS.signIn),
        onSignOut: handleSignOut,
        onSwitchAccount: handleSwitchAccount,
        onManageAccounts: () => openSettingsTab('account'),
        sessions: paletteSessions,
        repositories: paletteRepositories,
        accounts: paletteAccounts,
        authenticated: isAuthenticated,
      } satisfies PaletteNavigationOptions),
    [
      runCommand,
      navigate,
      openSettingsTab,
      handleSignOut,
      handleSwitchAccount,
      paletteSessions,
      paletteRepositories,
      paletteAccounts,
      isAuthenticated,
    ],
  );

  const onOpenChange = useCallback((open: boolean) => {
    navigationUiStore.setState({ commandPaletteOpen: open });
  }, []);

  return (
    <CommandPalette
      open={paletteOpen}
      onOpenChange={onOpenChange}
      groups={paletteGroups}
      onCommand={(commandId) => runCommand(commandId)}
    />
  );
}

export default NavigationHost;
