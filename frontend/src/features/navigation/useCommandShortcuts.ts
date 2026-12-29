import { useEffect, useRef } from 'react';
import { getActiveKeybindings, type ActiveKeybinding } from './keybindingsStore';

export type CommandShortcutHandler = (input: Record<string, unknown>, event: KeyboardEvent) => void;

export interface UseCommandShortcutsOptions {
  enabled?: boolean;
  contexts?: string[];
}

const NON_TEXT_INPUT_TYPES = new Set(['button', 'checkbox', 'color', 'file', 'hidden', 'image', 'radio', 'range', 'reset', 'submit']);
const FORM_FIELD_ROLES = new Set([
  'combobox',
  'listbox',
  'menuitem',
  'menuitemcheckbox',
  'menuitemradio',
  'option',
  'radio',
  'searchbox',
  'slider',
  'spinbutton',
  'textbox',
]);

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement) return true;
  if (target instanceof HTMLInputElement) return !NON_TEXT_INPUT_TYPES.has(target.type);
  if (target instanceof HTMLSelectElement) return true;
  const role = target.getAttribute('role');
  return role !== null && FORM_FIELD_ROLES.has(role);
}

const IS_MAC =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

function parseBinding(keys: string): { modifiers: Set<string>; primary: string } {
  const tokens = keys
    .split('+')
    .map((token) => token.trim())
    .filter(Boolean);
  const primary = tokens.pop() ?? '';
  const modifiers = new Set<string>();
  for (const token of tokens) {
    const normalized = token.toLowerCase();
    if (normalized === 'mod' || normalized === 'cmd' || normalized === 'command') {
      modifiers.add(IS_MAC ? 'meta' : 'ctrl');
    } else if (normalized === 'control' || normalized === 'ctrl') {
      modifiers.add('ctrl');
    } else if (normalized === 'meta' || normalized === 'win') {
      modifiers.add('meta');
    } else if (normalized === 'alt' || normalized === 'option') {
      modifiers.add('alt');
    } else if (normalized === 'shift') {
      modifiers.add('shift');
    }
  }
  return { modifiers, primary };
}

function eventHasModifiers(event: KeyboardEvent, modifiers: Set<string>): boolean {
  const wantsCtrl = modifiers.has('ctrl');
  const wantsMeta = modifiers.has('meta');
  const wantsAlt = modifiers.has('alt');
  const wantsShift = modifiers.has('shift');
  if (event.ctrlKey !== wantsCtrl) return false;
  if (event.metaKey !== wantsMeta) return false;
  if (event.altKey !== wantsAlt) return false;
  if (event.shiftKey !== wantsShift) return false;
  return true;
}

function primaryMatches(event: KeyboardEvent, primary: string, useKeyCode?: boolean): boolean {
  if (primary.length === 0) return false;
  const normalized = primary.toLowerCase();
  if (useKeyCode || (primary.length > 1 && !/^f\d+/i.test(primary))) {
    if (event.code && event.code.toLowerCase() === normalized) return true;
  }
  if (event.key.toLowerCase() === normalized) return true;
  if (normalized === 'space' && event.key === ' ') return true;
  if (normalized === 'esc' && event.key === 'Escape') return true;
  if (normalized === 'escape' && event.key === 'Escape') return true;
  if (normalized === 'enter' && event.key === 'Enter') return true;
  if (normalized === 'tab' && event.key === 'Tab') return true;
  if (normalized === 'backspace' && event.key === 'Backspace') return true;
  if (normalized === 'delete' && event.key === 'Delete') return true;
  if (normalized === 'arrowup' && event.key === 'ArrowUp') return true;
  if (normalized === 'arrowdown' && event.key === 'ArrowDown') return true;
  return false;
}

export function matchKeybinding(event: KeyboardEvent, binding: ActiveKeybinding): Record<string, unknown> | null {
  const { modifiers, primary } = parseBinding(binding.keys);
  if (!eventHasModifiers(event, modifiers)) return null;
  if (!primaryMatches(event, primary, binding.useKeyCode)) return null;
  const keyArg = binding.policy.keyArg;
  if (keyArg) return { [keyArg]: primary.toLowerCase() };
  return {};
}

export function formatKeyboardEventForBinding(event: KeyboardEvent): string {
  const tokens: string[] = [];
  const mod = IS_MAC ? event.metaKey : event.ctrlKey;
  if (mod) tokens.push('mod');
  if (event.shiftKey) tokens.push('shift');
  if (event.altKey) tokens.push('alt');
  const key = event.key === ' ' ? 'space' : event.key.length === 1 ? event.key.toLowerCase() : event.key;
  tokens.push(key);
  return tokens.join('+');
}

export function useCommandShortcuts(
  handlers: Record<string, CommandShortcutHandler | undefined>,
  options: UseCommandShortcutsOptions = {},
): void {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  const enabled = options.enabled !== false;
  const contextsKey = (options.contexts ?? ['global']).join(',');

  useEffect(() => {
    if (!enabled) return;
    const contexts = contextsKey.split(',');
    const lastCommandForRepeat = { current: null as ActiveKeybinding | null };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      const editable = isEditableTarget(event.target);
      for (const binding of getActiveKeybindings(contexts)) {
        const handler = handlersRef.current[binding.commandId];
        if (!handler) continue;
        const input = matchKeybinding(event, binding);
        if (input === null) continue;
        if (editable && !binding.inFormFields) continue;
        if (event.repeat && !binding.repeats) {
          if (lastCommandForRepeat.current?.commandId === binding.commandId) {
            event.preventDefault();
            event.stopPropagation();
          }
          continue;
        }
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) lastCommandForRepeat.current = binding;
        handler(input, event);
        return;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, contextsKey]);
}

export function useCommandShortcut(
  commandId: string,
  handler: CommandShortcutHandler,
  options?: UseCommandShortcutsOptions,
): void {
  const handlersRef = useRef<Record<string, CommandShortcutHandler>>({});
  handlersRef.current[commandId] = handler;
  useCommandShortcuts(handlersRef.current, options);
}
