import type { PaletteGroup, PaletteItem } from './CommandPalette';
import { getNavigationCommand, PALETTE_NAVIGATION_COMMAND_IDS } from './commands';

export interface PaletteNavigationOptions {
  onSelectCommand?: (commandId: string) => void;
  onNewSession?: () => void;
  onAddRepository?: () => void;
  onNewChat?: () => void;
}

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

export function buildPaletteNavigationGroup(options: PaletteNavigationOptions = {}): PaletteGroup {
  const items = PALETTE_NAVIGATION_COMMAND_IDS.map((commandId) => buildCommandPaletteRow(commandId, options)).filter(
    (item): item is PaletteItem => item !== null,
  );
  return { id: 'navigation-commands', value: 'Navigation', items };
}

export function buildPaletteActionItems(
  actions: { onNewSession?: () => void; onAddRepository?: () => void; onNewChat?: () => void } = {},
): PaletteItem[] {
  return [
    {
      id: 'action-create-workspace',
      label: 'New session',
      value: 'new session start new work create worktree collection folder',
      onSelect: actions.onNewSession,
    },
    {
      id: 'action-create-project',
      label: 'Add repository',
      value: 'add project repository create-project add-repository add-project',
      onSelect: actions.onAddRepository,
    },
    {
      id: 'chat',
      label: 'Chat without a repository',
      value: 'chat without a repository general chat',
      onSelect: actions.onNewChat,
    },
  ];
}

export function buildPaletteActionGroup(
  actions: { onNewSession?: () => void; onAddRepository?: () => void; onNewChat?: () => void } = {},
): PaletteGroup {
  return { id: 'palette-actions', value: 'Actions', items: buildPaletteActionItems(actions) };
}

export function buildNavigationPaletteGroups(options: PaletteNavigationOptions = {}): PaletteGroup[] {
  return [buildPaletteActionGroup(options), buildPaletteNavigationGroup(options)];
}
