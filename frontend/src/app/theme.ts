export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'copilot-rebuild.theme';
export const FIRST_PAINT_THEME_KEY = 'copilot.first-paint-theme.v2';

const THEME_BACKGROUNDS: Record<ResolvedTheme, string> = {
  light: '#ffffff',
  dark: '#0d1117',
};

export function readStoredThemeMode(): ThemeMode {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return value === 'light' || value === 'dark' || value === 'system' ? value : 'system';
  } catch {
    return 'system';
  }
}

export function resolveTheme(mode: ThemeMode): ResolvedTheme {
  if (mode !== 'system') return mode;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyThemeToDocument(mode: ThemeMode): ResolvedTheme {
  const resolved = resolveTheme(mode);
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.dataset.themeTone = resolved;
  root.style.colorScheme = resolved;
  root.style.setProperty('--first-paint-background', THEME_BACKGROUNDS[resolved]);
  return resolved;
}

function writeFirstPaintSnapshot(mode: ThemeMode): void {
  try {
    localStorage.setItem(
      FIRST_PAINT_THEME_KEY,
      JSON.stringify({
        themeName: 'Default',
        mode,
        appearance: { source: 'github' },
        backgrounds: THEME_BACKGROUNDS,
      }),
    );
  } catch {
    // Storage is an optional cache; blocked or corrupt storage falls back to the OS tone.
  }
}

export function persistThemeMode(mode: ThemeMode): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, mode);
    writeFirstPaintSnapshot(mode);
  } catch {
    // Storage may be unavailable; the applied DOM attributes still take effect for this session.
  }
}

export function subscribeSystemTheme(listener: (resolved: ResolvedTheme) => void): () => void {
  const query = window.matchMedia('(prefers-color-scheme: dark)');
  const handleChange = () => listener(query.matches ? 'dark' : 'light');
  query.addEventListener('change', handleChange);
  return () => query.removeEventListener('change', handleChange);
}
