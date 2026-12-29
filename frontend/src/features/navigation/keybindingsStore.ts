import { createStore, useStore } from '@/lib/store';
import { NAVIGATION_COMMANDS, getNavigationCommand, type CommandKeyboardPolicy } from './commands';

export type KeybindingOverrides = Record<string, string[]>;

export interface ActiveKeybinding {
  commandId: string;
  keys: string;
  hintKeys: string[];
  useKeyCode?: boolean;
  inFormFields: boolean;
  repeats: boolean;
  phase: 'capture' | 'bubble';
  policy: CommandKeyboardPolicy;
}

const STORAGE_KEY = 'copilot-rebuild.keybindings';

function readStoredOverrides(): KeybindingOverrides {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: KeybindingOverrides = {};
    for (const [commandId, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (Array.isArray(value) && value.every((entry) => typeof entry === 'string')) {
        result[commandId] = value as string[];
      }
    }
    return result;
  } catch {
    return {};
  }
}

function writeStoredOverrides(overrides: KeybindingOverrides): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(overrides));
  } catch {
    return;
  }
}

interface KeybindingsState {
  overrides: KeybindingOverrides;
}

export const keybindingsStore = createStore<KeybindingsState>({ overrides: readStoredOverrides() });

function commitOverrides(next: KeybindingOverrides): void {
  keybindingsStore.setState({ overrides: next });
  writeStoredOverrides(next);
}

export function getKeybindingOverrides(): KeybindingOverrides {
  return keybindingsStore.getState().overrides;
}

export function getDefaultBindings(commandId: string): string[] {
  const command = getNavigationCommand(commandId);
  return command?.keyboard?.defaultBindings.map((binding) => binding.keys) ?? [];
}

export function getEffectiveBindings(commandId: string): string[] {
  const command = getNavigationCommand(commandId);
  if (!command?.keyboard) return [];
  if (command.keyboard.remappable === false) return getDefaultBindings(commandId);
  const override = getKeybindingOverrides()[commandId];
  return override ?? getDefaultBindings(commandId);
}

export function setKeybinding(commandId: string, keys: string[]): void {
  const command = getNavigationCommand(commandId);
  if (!command?.keyboard || command.keyboard.remappable === false) return;
  const defaults = getDefaultBindings(commandId);
  const isDefault =
    keys.length === defaults.length && keys.every((key, index) => key === defaults[index]);
  const next = { ...getKeybindingOverrides() };
  if (isDefault) delete next[commandId];
  else next[commandId] = keys;
  commitOverrides(next);
}

export function stealKeybinding(commandId: string, keys: string[]): void {
  const command = getNavigationCommand(commandId);
  if (!command?.keyboard || command.keyboard.remappable === false) return;
  const next = { ...getKeybindingOverrides() };
  for (const other of NAVIGATION_COMMANDS) {
    if (other.id === commandId || !other.keyboard || other.keyboard.remappable === false) continue;
    const current = next[other.id] ?? getDefaultBindings(other.id);
    const remaining = current.filter((binding) => !keys.includes(binding));
    if (remaining.length !== current.length) next[other.id] = remaining;
  }
  const defaults = getDefaultBindings(commandId);
  const isDefault = keys.length === defaults.length && keys.every((key, index) => key === defaults[index]);
  if (isDefault) delete next[commandId];
  else next[commandId] = keys;
  commitOverrides(next);
}

export function clearKeybinding(commandId: string): void {
  const command = getNavigationCommand(commandId);
  if (!command?.keyboard || command.keyboard.remappable === false) return;
  commitOverrides({ ...getKeybindingOverrides(), [commandId]: [] });
}

export function resetKeybinding(commandId: string): void {
  const next = { ...getKeybindingOverrides() };
  delete next[commandId];
  commitOverrides(next);
}

export function resetAllKeybindings(): void {
  commitOverrides({});
}

export function replaceAllKeybindings(overrides: KeybindingOverrides): void {
  commitOverrides({ ...overrides });
}

const MAC_PLATFORM =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

const GLYPH_REPLACEMENTS: Record<string, { mac: string; other: string }> = {
  mod: { mac: '⌘', other: 'Ctrl' },
  cmd: { mac: '⌘', other: 'Ctrl' },
  command: { mac: '⌘', other: 'Ctrl' },
  meta: { mac: '⌘', other: 'Win' },
  control: { mac: '⌃', other: 'Ctrl' },
  ctrl: { mac: '⌃', other: 'Ctrl' },
  shift: { mac: '⇧', other: 'Shift' },
  alt: { mac: '⌥', other: 'Alt' },
  option: { mac: '⌥', other: 'Option' },
  arrowup: { mac: '↑', other: '↑' },
  arrowdown: { mac: '↓', other: '↓' },
  arrowleft: { mac: '←', other: '←' },
  arrowright: { mac: '→', other: '→' },
  space: { mac: '␣', other: 'Space' },
  enter: { mac: '⏎', other: 'Enter' },
  escape: { mac: 'Esc', other: 'Esc' },
  backspace: { mac: '⌫', other: 'Backspace' },
  delete: { mac: 'Del', other: 'Del' },
  tab: { mac: '⇥', other: 'Tab' },
  function: { mac: 'Fn', other: 'Fn' },
  fn: { mac: 'Fn', other: 'Fn' },
  pageup: { mac: 'PgUp', other: 'PgUp' },
  pagedown: { mac: 'PgDn', other: 'PgDn' },
  plus: { mac: '+', other: '+' },
  '[': { mac: '[', other: '[' },
  ']': { mac: ']', other: ']' },
  ',': { mac: ',', other: ',' },
  '.': { mac: '.', other: '.' },
  ';': { mac: ';', other: ';' },
  "'": { mac: "'", other: "'" },
  '/': { mac: '/', other: '/' },
  '\\': { mac: '\\', other: '\\' },
  '-': { mac: '-', other: '-' },
  '=': { mac: '=', other: '=' },
  '`': { mac: '`', other: '`' },
  '?': { mac: '?', other: '?' },
};

const MODIFIER_ORDER: Record<string, number> = {
  control: 1,
  ctrl: 1,
  meta: 2,
  cmd: 2,
  command: 2,
  mod: 2,
  alt: 3,
  option: 4,
  shift: 5,
};

function glyphFor(token: string): string {
  const normalized = token.trim().toLowerCase();
  const entry = GLYPH_REPLACEMENTS[normalized];
  if (entry) return MAC_PLATFORM ? entry.mac : entry.other;
  if (/^[a-z]$/i.test(token.trim())) return token.trim().toUpperCase();
  return token.trim();
}

export function formatKeybindingGlyph(hintKeys: string[]): string {
  const sorted = hintKeys
    .map((key) => key.trim())
    .filter(Boolean)
    .sort((a, b) => (MODIFIER_ORDER[a.toLowerCase()] ?? 99) - (MODIFIER_ORDER[b.toLowerCase()] ?? 99));
  const glyphs = sorted.map(glyphFor);
  return MAC_PLATFORM ? glyphs.join('') : glyphs.join('+');
}

export function formatCommandKeybinding(commandId: string): string {
  const command = getNavigationCommand(commandId);
  if (!command?.keyboard) return '';
  const override = getKeybindingOverrides()[commandId];
  const bindingKeys = command.keyboard.remappable === false ? undefined : override;
  if (bindingKeys && bindingKeys.length > 0) {
    const firstVariant = bindingKeys[0].split(',')[0]?.trim() ?? '';
    return formatKeybindingGlyph(firstVariant.split('+'));
  }
  if (bindingKeys && bindingKeys.length === 0) return '';
  const first = command.keyboard.defaultBindings[0];
  return first ? formatKeybindingGlyph(first.hintKeys) : '';
}

export function getActiveKeybindings(contexts?: string[]): ActiveKeybinding[] {
  const overrides = getKeybindingOverrides();
  const active: ActiveKeybinding[] = [];
  for (const command of NAVIGATION_COMMANDS) {
    const policy = command.keyboard;
    if (!policy) continue;
    if (contexts && !policy.contexts.some((context) => contexts.includes(context))) continue;
    const override = policy.remappable === false ? undefined : overrides[command.id];
    const keysList = override ?? policy.defaultBindings.map((binding) => binding.keys);
    for (const keyEntry of keysList) {
      if (!keyEntry) continue;
      const defaultBinding = policy.defaultBindings.find((binding) => binding.keys === keyEntry);
      const variants =
        keyEntry.includes(',') && !keyEntry.endsWith(',')
          ? keyEntry.split(',').map((variant) => variant.trim()).filter(Boolean)
          : [keyEntry];
      for (const keys of variants) {
        active.push({
          commandId: command.id,
          keys,
          hintKeys: defaultBinding?.hintKeys ?? keys.split('+'),
          useKeyCode: defaultBinding?.useKeyCode,
          inFormFields: policy.inFormFields === true,
          repeats: policy.repeats === true,
          phase: policy.phase ?? 'bubble',
          policy,
        });
      }
    }
  }
  return active;
}

export function useKeybindingOverrides(): KeybindingOverrides {
  return useStore(keybindingsStore, (state) => state.overrides);
}

export function useCommandKeybindings(commandId: string): string[] {
  useKeybindingOverrides();
  return getEffectiveBindings(commandId);
}

export function useCommandKeybindingHint(commandId: string): string {
  useKeybindingOverrides();
  return formatCommandKeybinding(commandId);
}
