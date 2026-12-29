import { useLocation } from 'react-router-dom';
import { NAV_SECTIONS } from '../../router/nav';
import { cycleThemeMode, toggleRightPanel, useShellState } from '../../app/shellState';

const THEME_ICON: Record<string, string> = {
  light: '☀',
  dark: '☾',
  system: '◐',
};

const THEME_LABEL: Record<string, string> = {
  light: 'Light theme',
  dark: 'Dark theme',
  system: 'System theme',
};

function resolveRouteTitle(pathname: string): string {
  let bestMatch: { label: string; length: number } | null = null;
  for (const section of NAV_SECTIONS) {
    for (const item of section.items) {
      const matches = item.to === '/' ? pathname === '/' : pathname === item.to || pathname.startsWith(`${item.to}/`);
      if (matches && (!bestMatch || item.to.length > bestMatch.length)) {
        bestMatch = { label: item.label, length: item.to.length };
      }
    }
  }
  return bestMatch?.label ?? 'Copilot Desktop';
}

export function Topbar() {
  const location = useLocation();
  const themeMode = useShellState((state) => state.themeMode);
  const rightPanelOpen = useShellState((state) => state.rightPanelOpen);

  return (
    <header className="shell-topbar">
      <span className="shell-topbar-title">{resolveRouteTitle(location.pathname)}</span>
      <span className="shell-topbar-hint">Copilot Desktop</span>
      <div className="shell-topbar-spacer" />
      <button
        type="button"
        className="ui-icon-btn"
        onClick={cycleThemeMode}
        aria-label={`Theme: ${THEME_LABEL[themeMode]}. Switch theme`}
        title={`Theme: ${THEME_LABEL[themeMode]}`}
      >
        <span aria-hidden="true">{THEME_ICON[themeMode]}</span>
      </button>
      <button
        type="button"
        className={`ui-icon-btn${rightPanelOpen ? ' is-selected' : ''}`}
        onClick={toggleRightPanel}
        aria-label={rightPanelOpen ? 'Hide details panel' : 'Show details panel'}
        aria-pressed={rightPanelOpen}
        title={rightPanelOpen ? 'Hide details panel' : 'Show details panel'}
      >
        <span aria-hidden="true">◧</span>
      </button>
    </header>
  );
}
