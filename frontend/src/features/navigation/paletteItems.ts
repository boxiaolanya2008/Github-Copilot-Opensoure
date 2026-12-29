import type { PaletteGroup, PaletteItem } from './CommandPalette';
import {
  getNavigationCommand,
  PALETTE_ACTION_COMMAND_IDS,
  PALETTE_NAVIGATION_COMMAND_IDS,
  PALETTE_VIEW_COMMAND_IDS,
} from './commands';

export interface PaletteSessionEntry {
  id: string;
  title: string;
  subtitle?: string;
}

export interface PaletteRepositoryEntry {
  owner: string;
  name: string;
  fullName: string;
  description?: string | null;
}

export interface PaletteAccountEntry {
  id: string;
  login: string;
  host: string;
  isDefault: boolean;
}

export interface PaletteNavigationOptions {
  onSelectCommand?: (commandId: string) => void;
  onOpenSession?: (sessionId: string) => void;
  onOpenRepository?: (repository: PaletteRepositoryEntry) => void;
  onSignIn?: () => void;
  onSignOut?: () => void;
  onSwitchAccount?: (accountId: string) => void;
  onManageAccounts?: () => void;
  onNewSession?: () => void;
  onOpenFolder?: () => void;
  onOpenWorkspace?: () => void;
  onSearch?: () => void;
  sessions?: PaletteSessionEntry[];
  repositories?: PaletteRepositoryEntry[];
  accounts?: PaletteAccountEntry[];
  authenticated?: boolean;
}

const SESSION_ITEM_LIMIT = 8;
const REPOSITORY_ITEM_LIMIT = 8;

export function buildCommandPaletteRow(commandId: string, options: PaletteNavigationOptions = {}): PaletteItem | null {
  const command = getNavigationCommand(commandId);
  if (!command) return null;
  const value = [command.label, command.description, ...(command.keywords ?? [])].join(' ');
  return {
    id: `command-${command.id}`,
    label: command.label,
    description: command.description,
    value,
    commandId: command.id,
    onSelect: options.onSelectCommand ? () => options.onSelectCommand?.(command.id) : undefined,
  };
}

function applySelectOverride(item: PaletteItem | null, override?: () => void): PaletteItem | null {
  if (!item || !override) return item;
  return { ...item, onSelect: override };
}

export function buildPaletteNavigationGroup(options: PaletteNavigationOptions = {}): PaletteGroup {
  const items = PALETTE_NAVIGATION_COMMAND_IDS.map((commandId) => buildCommandPaletteRow(commandId, options)).filter(
    (item): item is PaletteItem => item !== null,
  );
  return { id: 'navigation-commands', value: 'Navigation', items };
}

export function buildPaletteActionItems(options: PaletteNavigationOptions = {}): PaletteItem[] {
  const overrides: Partial<Record<(typeof PALETTE_ACTION_COMMAND_IDS)[number], (() => void) | undefined>> = {
    'navigation.new-session': options.onNewSession,
    'app.workspace.open-folder': options.onOpenFolder,
    'navigation.workspaces': options.onOpenWorkspace,
    'navigation.search': options.onSearch,
  };
  const items: PaletteItem[] = [];
  for (const commandId of PALETTE_ACTION_COMMAND_IDS) {
    const row = applySelectOverride(buildCommandPaletteRow(commandId, options), overrides[commandId]);
    if (row) items.push(row);
  }
  for (const commandId of PALETTE_VIEW_COMMAND_IDS) {
    const row = buildCommandPaletteRow(commandId, options);
    if (row) items.push(row);
  }
  return items;
}

export function buildPaletteActionGroup(options: PaletteNavigationOptions = {}): PaletteGroup {
  return { id: 'palette-actions', value: 'Actions', items: buildPaletteActionItems(options) };
}

export function buildPaletteAccountGroup(options: PaletteNavigationOptions = {}): PaletteGroup | null {
  const items: PaletteItem[] = [];
  if (options.authenticated) {
    for (const account of options.accounts ?? []) {
      if (account.isDefault) continue;
      items.push({
        id: `account-switch-${account.id}`,
        label: `Switch to @${account.login}`,
        description: account.host,
        value: `switch account ${account.login} ${account.host}`,
        onSelect: options.onSwitchAccount ? () => options.onSwitchAccount?.(account.id) : undefined,
      });
    }
    if (options.onManageAccounts) {
      items.push({
        id: 'account-manage',
        label: 'Manage accounts…',
        description: 'Open account settings.',
        value: 'manage accounts switch account settings',
        onSelect: options.onManageAccounts,
      });
    }
    if (options.onSignOut) {
      items.push({
        id: 'account-sign-out',
        label: 'Sign out',
        description: 'Disconnect the signed-in GitHub account.',
        value: 'sign out logout disconnect',
        onSelect: options.onSignOut,
      });
    }
  } else if (options.onSignIn) {
    items.push({
      id: 'account-sign-in',
      label: 'Sign in to GitHub…',
      description: 'Connect a GitHub account with a personal access token.',
      value: 'sign in login connect github account',
      onSelect: options.onSignIn,
    });
  }
  if (items.length === 0) return null;
  return { id: 'palette-account', value: 'Account', items };
}

export function buildPaletteSessionsGroup(options: PaletteNavigationOptions = {}): PaletteGroup | null {
  const sessions = (options.sessions ?? []).slice(0, SESSION_ITEM_LIMIT);
  if (sessions.length === 0) return null;
  const items: PaletteItem[] = sessions.map((session) => ({
    id: `session-${session.id}`,
    label: session.title,
    description: session.subtitle,
    value: `session ${session.title} ${session.subtitle ?? ''}`,
    onSelect: options.onOpenSession ? () => options.onOpenSession?.(session.id) : undefined,
  }));
  return { id: 'palette-sessions', value: 'Sessions', items };
}

export function buildPaletteRepositoriesGroup(options: PaletteNavigationOptions = {}): PaletteGroup | null {
  const repositories = (options.repositories ?? []).slice(0, REPOSITORY_ITEM_LIMIT);
  if (repositories.length === 0) return null;
  const items: PaletteItem[] = repositories.map((repository) => ({
    id: `repository-${repository.fullName}`,
    label: repository.fullName,
    description: repository.description ?? undefined,
    value: `repository ${repository.fullName} ${repository.description ?? ''}`,
    onSelect: options.onOpenRepository ? () => options.onOpenRepository?.(repository) : undefined,
  }));
  return { id: 'palette-repositories', value: 'Repositories', items };
}

export function buildNavigationPaletteGroups(options: PaletteNavigationOptions = {}): PaletteGroup[] {
  const groups: PaletteGroup[] = [];
  const actions = buildPaletteActionGroup(options);
  if (actions.items.length > 0) groups.push(actions);
  const account = buildPaletteAccountGroup(options);
  if (account) groups.push(account);
  const sessions = buildPaletteSessionsGroup(options);
  if (sessions) groups.push(sessions);
  const repositories = buildPaletteRepositoriesGroup(options);
  if (repositories) groups.push(repositories);
  const navigation = buildPaletteNavigationGroup(options);
  if (navigation.items.length > 0) groups.push(navigation);
  return groups;
}
