import { useEffect } from 'react';
import { hasCommandHandler, runCommand } from './commandRegistry';
import { commandMatchesEvent, detectPlatform, isEditableShortcutTarget } from './keybindingsStore';
import { listShortcutCommands, type ShortcutCommand, type ShortcutContext } from './shortcutCommands';

export interface UseCommandShortcutsOptions {
  contexts?: ShortcutContext[];
  enabled?: boolean;
}

export function useCommandShortcuts(options: UseCommandShortcutsOptions = {}): void {
  const { contexts = ['global'], enabled = true } = options;
  const contextKey = contexts.join(',');

  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return;
    const activeContexts = contextKey.split(',') as ShortcutContext[];
    const platform = detectPlatform();
    const seen = new Set<string>();
    const commands: ShortcutCommand[] = [];
    for (const context of activeContexts) {
      for (const command of listShortcutCommands(context)) {
        if (seen.has(command.id)) continue;
        seen.add(command.id);
        commands.push(command);
      }
    }

    const handleKeydown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.isComposing) return;
      const editable = isEditableShortcutTarget(event.target);
      for (const command of commands) {
        if (!hasCommandHandler(command.id)) continue;
        if (editable && !command.inFormFields) continue;
        if (event.repeat && !command.repeats) continue;
        if (!commandMatchesEvent(command, event, platform)) continue;
        event.preventDefault();
        runCommand(command.id, { source: 'shortcut', event });
        return;
      }
    };

    const captureListener = (event: KeyboardEvent) => handleKeydown(event);
    const bubbleListener = (event: KeyboardEvent) => handleKeydown(event);
    document.addEventListener('keydown', captureListener, true);
    window.addEventListener('keydown', bubbleListener);
    return () => {
      document.removeEventListener('keydown', captureListener, true);
      window.removeEventListener('keydown', bubbleListener);
    };
  }, [contextKey, enabled]);
}
