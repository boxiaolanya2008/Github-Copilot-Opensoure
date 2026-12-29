import { useMemo, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import {
  THEMES,
  isDarkTheme,
  resolveTheme as findSyntaxTheme,
  type SyntaxTheme,
  type ThemeTone,
} from '@shared/syntax';
import {
  applyThemeToDocument,
  persistThemeMode,
  readStoredThemeMode,
  resolveTheme as resolveDocumentTheme,
  subscribeSystemTheme,
  type ResolvedTheme,
  type ThemeMode,
} from '@/app/theme';
import { CheckIcon, MonitorIcon, MoonIcon, PaletteIcon, SunIcon } from '@/assets/icons';
import './themes.css';

export const NAMED_THEME_STORAGE_KEY = 'copilot-rebuild.theme-name';

const DEFAULT_THEME_BY_TONE: Record<ResolvedTheme, string> = {
  light: 'github-light-default',
  dark: 'github-dark-default',
};

export interface ThemeState {
  mode: ThemeMode;
  resolved: ResolvedTheme;
  themeId: string;
  theme: SyntaxTheme;
}

export interface ThemeContextValue extends ThemeState {
  setMode: (mode: ThemeMode) => void;
  setThemeId: (themeId: string) => void;
}

function readStoredThemeId(): string | null {
  try {
    const value = localStorage.getItem(NAMED_THEME_STORAGE_KEY);
    return findSyntaxTheme(value)?.id ?? null;
  } catch {
    return null;
  }
}

function persistThemeId(themeId: string): void {
  try {
    localStorage.setItem(NAMED_THEME_STORAGE_KEY, themeId);
  } catch {
    // Storage can be blocked; the in-memory selection still applies for this session.
  }
}

function pickThemeForTone(themeId: string | null, tone: ResolvedTheme): SyntaxTheme {
  const candidate = findSyntaxTheme(themeId);
  if (candidate && (tone === 'dark') === isDarkTheme(candidate)) return candidate;
  return findSyntaxTheme(DEFAULT_THEME_BY_TONE[tone]) ?? THEMES[0];
}

function applyThemeNameToDocument(theme: SyntaxTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.themeName = theme.id;
  root.style.setProperty('--theme-editor-background', theme.background);
  root.style.setProperty('--theme-editor-foreground', theme.foreground);
}

const SERVER_STATE: ThemeState = {
  mode: 'system',
  resolved: 'light',
  themeId: DEFAULT_THEME_BY_TONE.light,
  theme: findSyntaxTheme(DEFAULT_THEME_BY_TONE.light) ?? THEMES[0],
};

let currentState: ThemeState | null = null;
const listeners = new Set<() => void>();
let stopSystemTheme: (() => void) | null = null;

function emitThemeChange(): void {
  for (const listener of listeners) listener();
}

function syncSystemThemeSubscription(mode: ThemeMode): void {
  if (typeof window === 'undefined') return;
  if (mode === 'system' && !stopSystemTheme) {
    stopSystemTheme = subscribeSystemTheme(() => {
      const state = currentState;
      if (!state || state.mode !== 'system') return;
      currentState = { ...state, resolved: applyThemeToDocument('system') };
      emitThemeChange();
    });
  } else if (mode !== 'system' && stopSystemTheme) {
    stopSystemTheme();
    stopSystemTheme = null;
  }
}

function ensureThemeState(): ThemeState {
  if (currentState) return currentState;
  if (typeof window === 'undefined') return SERVER_STATE;
  const mode = readStoredThemeMode();
  const resolved = applyThemeToDocument(mode);
  const theme = pickThemeForTone(readStoredThemeId(), resolved);
  applyThemeNameToDocument(theme);
  currentState = { mode, resolved, themeId: theme.id, theme };
  syncSystemThemeSubscription(mode);
  return currentState;
}

function getThemeSnapshot(): ThemeState {
  return ensureThemeState();
}

function getServerThemeSnapshot(): ThemeState {
  return SERVER_STATE;
}

function subscribeToTheme(listener: () => void): () => void {
  ensureThemeState();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setThemeMode(nextMode: ThemeMode): void {
  const previous = ensureThemeState();
  persistThemeMode(nextMode);
  const resolved = typeof window === 'undefined' ? resolveDocumentTheme(nextMode) : applyThemeToDocument(nextMode);
  const theme = pickThemeForTone(previous.themeId, resolved);
  if (theme.id !== previous.themeId) persistThemeId(theme.id);
  applyThemeNameToDocument(theme);
  currentState = { mode: nextMode, resolved, themeId: theme.id, theme };
  syncSystemThemeSubscription(nextMode);
  emitThemeChange();
}

export function setNamedTheme(themeId: string): void {
  const theme = findSyntaxTheme(themeId);
  if (!theme) return;
  const previous = ensureThemeState();
  persistThemeId(theme.id);
  applyThemeNameToDocument(theme);
  currentState = { ...previous, themeId: theme.id, theme };
  emitThemeChange();
}

const themeActions = { setMode: setThemeMode, setThemeId: setNamedTheme };

export function useThemeController(): ThemeContextValue {
  const state = useSyncExternalStore(subscribeToTheme, getThemeSnapshot, getServerThemeSnapshot);
  return useMemo(() => ({ ...state, ...themeActions }), [state]);
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  useThemeController();
  return <>{children}</>;
}

export function useTheme(): ThemeContextValue {
  return useThemeController();
}

const MODE_OPTIONS: readonly { mode: ThemeMode; label: string; icon: typeof SunIcon }[] = [
  { mode: 'light', label: 'Light', icon: SunIcon },
  { mode: 'dark', label: 'Dark', icon: MoonIcon },
  { mode: 'system', label: 'System', icon: MonitorIcon },
];

export interface ThemePickerProps {
  className?: string;
  showNamedThemes?: boolean;
  modes?: readonly ThemeMode[];
  onModeChange?: (mode: ThemeMode) => void;
}

export function ThemePicker({ className, showNamedThemes = false, modes, onModeChange }: ThemePickerProps) {
  const { mode, resolved, themeId, setMode, setThemeId } = useTheme();
  const visibleModes = modes ?? MODE_OPTIONS.map((option) => option.mode);
  const namedThemes = useMemo(() => {
    return [...THEMES]
      .filter((entry) => (resolved === 'dark' ? isDarkTheme(entry) : !isDarkTheme(entry)))
      .sort((left, right) => left.name.localeCompare(right.name));
  }, [resolved]);

  const handleMode = (nextMode: ThemeMode) => {
    setMode(nextMode);
    onModeChange?.(nextMode);
  };

  return (
    <div className={className ? `theme-picker ${className}` : 'theme-picker'}>
      <div className="theme-picker-options" role="radiogroup" aria-label="Appearance">
        {MODE_OPTIONS.filter((option) => visibleModes.includes(option.mode)).map((option) => {
          const ModeIcon = option.icon;
          const active = mode === option.mode;
          return (
            <button
              key={option.mode}
              type="button"
              role="radio"
              aria-checked={active}
              className={active ? 'theme-picker-option is-active' : 'theme-picker-option'}
              onClick={() => handleMode(option.mode)}
            >
              <ModeIcon size={14} />
              <span>{option.label}</span>
            </button>
          );
        })}
      </div>
      {showNamedThemes ? (
        <details className="theme-picker-named">
          <summary className="theme-picker-named-summary">
            <PaletteIcon size={14} />
            <span>Editor theme</span>
          </summary>
          <div className="theme-grid" role="listbox" aria-label="Editor theme">
            {namedThemes.map((entry) => (
              <ThemePreviewCard
                key={entry.id}
                theme={entry}
                selected={entry.id === themeId}
                onSelect={(id) => setThemeId(id)}
              />
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}

export interface ThemePreviewCardProps {
  theme: SyntaxTheme;
  selected?: boolean;
  onSelect?: (themeId: string) => void;
  className?: string;
}

export function ThemePreviewCard({ theme, selected = false, onSelect, className }: ThemePreviewCardProps) {
  const style = {
    '--swatch-background': theme.background,
    '--swatch-foreground': theme.foreground,
  } as CSSProperties;
  const classes = ['theme-card', selected ? 'is-selected' : '', className ?? ''].filter(Boolean).join(' ');
  const content = (
    <>
      <span className="theme-card-swatch" style={style} aria-hidden="true">
        <span className="theme-card-sample-line theme-card-sample-keyword" />
        <span className="theme-card-sample-line theme-card-sample-string" />
        <span className="theme-card-sample-line theme-card-sample-plain" />
      </span>
      <span className="theme-card-meta">
        <span className="theme-card-name">{theme.name}</span>
        <span className="theme-card-tone">
          {theme.type}
          {selected ? <CheckIcon size={12} title="Selected" /> : null}
        </span>
      </span>
    </>
  );

  if (onSelect) {
    return (
      <button
        type="button"
        role="option"
        aria-selected={selected}
        className={classes}
        onClick={() => onSelect(theme.id)}
      >
        {content}
      </button>
    );
  }

  return (
    <div className={classes} data-theme-type={theme.type}>
      {content}
    </div>
  );
}

export { THEMES };
export type { ResolvedTheme, SyntaxTheme, ThemeMode, ThemeTone };
