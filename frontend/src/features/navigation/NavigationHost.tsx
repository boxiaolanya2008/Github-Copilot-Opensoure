import { useCallback, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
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
import { buildNavigationPaletteGroups } from './paletteItems';
import { useCommandShortcuts, type CommandShortcutHandler } from './useCommandShortcuts';

export interface NavigationCommandContext {
  navigate: ReturnType<typeof useNavigate>;
  openPalette?: () => void;
  closePalette?: () => void;
}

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

  const paletteGroups = useMemo(
    () =>
      buildNavigationPaletteGroups({
        onSelectCommand: (commandId) => runCommand(commandId),
        onNewSession: () => navigate('/new'),
        onAddRepository: () => navigate('/new'),
        onNewChat: () => navigate('/new'),
      }),
    [navigate, runCommand],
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
