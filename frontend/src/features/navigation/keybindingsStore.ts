import { createStore, useStore } from '@/lib/store';
import { getShortcutCommand, type ShortcutCommand } from './shortcutCommands';

export const KEYBINDINGS_STORAGE_KEY = 'copilot-rebuild.keybindings';

export type PlatformKind = 'mac' | 'other';

export interface ParsedChord {
  mod: boolean;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  meta: boolean;
  key: string;
}

export interface KeybindingsState {
  overrides: Record<string, string[]>;
}

const MODIFIER_ALIASES: Record<string, keyof Omit<ParsedChord, 'key'>> = {
  mod: 'mod',
  cmd: 'mod',
  command: 'mod',
  ctrl: 'ctrl',
  control: 'ctrl',
  alt: 'alt',
  option: 'alt',
  shift: 'shift',
  meta: 'meta',
  win: 'meta',
  super: 'meta',
};

const KEY_ALIASES: Record<string, string> = {
  esc: 'escape',
  escape: 'escape',
  return: 'enter',
  spacebar: 'space',
  ' ': 'space',
  del: 'delete',
  up: 'arrowup',
  down: 'arrowdown',
  left: 'arrowleft',
  right: 'arrowright',
};

const CODE_KEY_TOKENS: Record<string, string> = {
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Semicolon: ';',
  Quote: "'",
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  Space: 'space',
  Enter: 'enter',
  Escape: 'escape',
  Tab: 'tab',
  Backspace: 'backspace',
  Delete: 'delete',
  ArrowUp: 'arrowup',
  ArrowDown: 'arrowdown',
  ArrowLeft: 'arrowleft',
  ArrowRight: 'arrowright',
};

function normalizeKeyToken(token: string): string {
  const lower = token.toLowerCase();
  return KEY_ALIASES[lower] ?? lower;
}

function codeToKeyToken(code: string): string | null {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3).toLowerCase();
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^F([1-9]|1[0-2])$/.test(code)) return code.toLowerCase();
  return CODE_KEY_TOKENS[code] ?? null;
}

export function normalizeBinding(binding: string): string | null {
  const chord = parseChord(binding);
  if (!chord.key) return null;
  const parts: string[] = [];
  if (chord.mod) parts.push('mod');
  if (chord.ctrl) parts.push('ctrl');
  if (chord.alt) parts.push('alt');
  if (chord.shift) parts.push('shift');
  if (chord.meta) parts.push('meta');
  parts.push(chord.key);
  return parts.join('+');
}

export function parseChord(binding: string): ParsedChord {
  const chord: ParsedChord = { mod: false, ctrl: false, alt: false, shift: false, meta: false, key: '' };
  const tokens = binding
    .trim()
    .split('+')
    .map((token) => token.trim())
    .filter(Boolean);
  for (const token of tokens) {
    const modifier = MODIFIER_ALIASES[token.toLowerCase()];
    if (modifier && tokens.length > 1) chord[modifier] = true;
    else chord.key = normalizeKeyToken(token);
  }
  return chord;
}

function sanitizeBindings(bindings: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const binding of bindings) {
    const normalized = normalizeBinding(binding);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(normalized);
  }
  return result;
}

function readOverrides(): Record<string, string[]> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(KEYBINDINGS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: Record<string, string[]> = {};
    for (const [commandId, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!Array.isArray(value)) continue;
      const bindings = sanitizeBindings(value.filter((item): item is string => typeof item === 'string'));
      result[commandId] = bindings;
    }
    return result;
  } catch {
    return {};
  }
}

function persistOverrides(overrides: Record<string, string[]>): void {
  if (typeof localStorage === 'undefined') return;
  try {
    if (Object.keys(overrides).length === 0) localStorage.removeItem(KEYBINDINGS_STORAGE_KEY);
    else localStorage.setItem(KEYBINDINGS_STORAGE_KEY, JSON.stringify(overrides));
  } catch {
    return;
  }
}

const keybindingsStore = createStore<KeybindingsState>({ overrides: readOverrides() });

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === KEYBINDINGS_STORAGE_KEY) {
      keybindingsStore.setState({ overrides: readOverrides() });
    }
  });
}

function updateOverrides(next: Record<string, string[]>): void {
  persistOverrides(next);
  keybindingsStore.setState({ overrides: next });
}

export function getKeybindingOverrides(): Record<string, string[]> {
  return keybindingsStore.getState().overrides;
}

export function getCommandBindings(commandId: string): string[] {
  const override = keybindingsStore.getState().overrides[commandId];
  if (override) return override;
  return getShortcutCommand(commandId)?.defaultBindings ?? [];
}

export function setCommandBindings(commandId: string, bindings: string[]): void {
  const overrides = { ...getKeybindingOverrides(), [commandId]: sanitizeBindings(bindings) };
  updateOverrides(overrides);
}

export function resetCommandBindings(commandId: string): void {
  const overrides = { ...getKeybindingOverrides() };
  delete overrides[commandId];
  updateOverrides(overrides);
}

export function resetAllKeybindings(): void {
  updateOverrides({});
}

export function replaceAllKeybindings(overrides: Record<string, string[]>): void {
  const sanitized: Record<string, string[]> = {};
  for (const [commandId, bindings] of Object.entries(overrides)) {
    sanitized[commandId] = sanitizeBindings(bindings);
  }
  updateOverrides(sanitized);
}

const EMPTY_BINDINGS: string[] = [];

export function useKeybindingOverrides(): Record<string, string[]> {
  return useStore(keybindingsStore, (state) => state.overrides);
}

export function useCommandBindings(commandId: string): string[] {
  return useStore(keybindingsStore, (state) => state.overrides[commandId] ?? getShortcutCommand(commandId)?.defaultBindings ?? EMPTY_BINDINGS);
}

export function detectPlatform(): PlatformKind {
  if (typeof navigator === 'undefined') return 'other';
  const platform = navigator.platform ?? navigator.userAgent ?? '';
  return /Mac|iPhone|iPad|iPod/i.test(platform) ? 'mac' : 'other';
}

export function chordMatchesEvent(chord: ParsedChord, event: KeyboardEvent, platform: PlatformKind = detectPlatform()): boolean {
  const wantCtrl = chord.ctrl || (chord.mod && platform !== 'mac');
  const wantMeta = chord.meta || (chord.mod && platform === 'mac');
  if (event.ctrlKey !== wantCtrl) return false;
  if (event.metaKey !== wantMeta) return false;
  if (event.altKey !== chord.alt) return false;
  if (event.shiftKey !== chord.shift) return false;

  const eventKey = normalizeKeyToken(event.key);
  if (eventKey === chord.key) return true;
  const codeToken = codeToKeyToken(event.code);
  if (codeToken && codeToken === chord.key) return true;
  return false;
}

export function bindingMatchesEvent(binding: string, event: KeyboardEvent, platform: PlatformKind = detectPlatform()): boolean {
  return chordMatchesEvent(parseChord(binding), event, platform);
}

export function commandMatchesEvent(command: ShortcutCommand, event: KeyboardEvent, platform: PlatformKind = detectPlatform()): boolean {
  return getCommandBindings(command.id).some((binding) => bindingMatchesEvent(binding, event, platform));
}

const KEY_DISPLAY_LABELS: Record<string, string> = {
  arrowup: '↑',
  arrowdown: '↓',
  arrowleft: '←',
  arrowright: '→',
  escape: 'Esc',
  enter: 'Enter',
  tab: 'Tab',
  backspace: 'Backspace',
  delete: 'Del',
  space: 'Space',
  bracketleft: '[',
  bracketright: ']',
};

function displayKeyToken(token: string): string {
  const label = KEY_DISPLAY_LABELS[token];
  if (label) return label;
  if (token.length === 1) return token.toUpperCase();
  return token.charAt(0).toUpperCase() + token.slice(1);
}

export function formatChordGlyphs(binding: string, platform: PlatformKind = detectPlatform()): string[] {
  const chord = parseChord(binding);
  const glyphs: string[] = [];
  if (chord.mod) glyphs.push(platform === 'mac' ? '⌘' : 'Ctrl');
  if (chord.ctrl) glyphs.push(platform === 'mac' ? '⌃' : 'Ctrl');
  if (chord.alt) glyphs.push(platform === 'mac' ? '⌥' : 'Alt');
  if (chord.shift) glyphs.push(platform === 'mac' ? '⇧' : 'Shift');
  if (chord.meta) glyphs.push(platform === 'mac' ? '⌘' : 'Win');
  if (chord.key) glyphs.push(displayKeyToken(chord.key));
  return glyphs;
}

export function formatBindingDisplay(binding: string, platform: PlatformKind = detectPlatform()): string {
  const glyphs = formatChordGlyphs(binding, platform);
  return platform === 'mac' ? glyphs.join('') : glyphs.join('+');
}

export function formatCommandBindingDisplay(commandId: string, platform: PlatformKind = detectPlatform()): string {
  const primary = getCommandBindings(commandId)[0];
  return primary ? formatBindingDisplay(primary, platform) : '';
}

const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
const EDITABLE_ROLES = new Set([
  'searchbox',
  'slider',
  'spinbutton',
  'menuitem',
  'menuitemcheckbox',
  'menuitemradio',
  'option',
  'radio',
  'textbox',
  'combobox',
]);

export function isEditableShortcutTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (EDITABLE_TAGS.has(target.tagName)) return true;
  if (target.isContentEditable) return true;
  const role = target.getAttribute('role');
  return role !== null && EDITABLE_ROLES.has(role);
}
