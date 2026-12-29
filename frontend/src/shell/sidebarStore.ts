import { createStore, useStore } from '@/lib/store';

export const SIDEBAR_WIDTH_LIMITS = {
  minWidth: 220,
  maxWidth: 480,
  defaultWidth: 280,
  dragCollapseThreshold: 220 / 4,
} as const;

const WIDTH_STORAGE_KEY = 'sidebarWidth';
const COLLAPSED_STORAGE_KEY = 'sidebarCollapsed';
const HIDDEN_NAV_STORAGE_KEY = 'sidebarHiddenNavItems';
const EXPANDED_GROUPS_STORAGE_KEY = 'sidebarExpandedGroups';
const SECTION_EXPANDED_STORAGE_KEY = 'sidebarSectionExpanded';

const DEFAULT_HIDDEN_NAV_ITEMS = ['my-copilot', 'issues', 'security', 'spaces'];

export interface SidebarState {
  collapsed: boolean;
  width: number;
  resizing: boolean;
  hoverRevealed: boolean;
  hiddenNavItems: string[];
  expandedGroups: Record<string, boolean>;
  projectsExpanded: boolean;
  sessionsExpanded: boolean;
}

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage is optional; the UI keeps working with in-memory state.
  }
}

function readStoredWidth(): number {
  const stored = readStorage(WIDTH_STORAGE_KEY);
  const parsed = stored === null ? Number.NaN : Number(stored);
  if (Number.isFinite(parsed) && parsed > 0) {
    return Math.max(SIDEBAR_WIDTH_LIMITS.minWidth, Math.min(SIDEBAR_WIDTH_LIMITS.maxWidth, parsed));
  }
  return SIDEBAR_WIDTH_LIMITS.defaultWidth;
}

function readStoredCollapsed(): boolean {
  return readStorage(COLLAPSED_STORAGE_KEY) === 'true';
}

function readStoredHiddenNavItems(): string[] {
  const raw = readStorage(HIDDEN_NAV_STORAGE_KEY);
  if (raw === null) return [...DEFAULT_HIDDEN_NAV_ITEMS];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    // Ignore malformed values and fall back to defaults.
  }
  return [...DEFAULT_HIDDEN_NAV_ITEMS];
}

function readStoredExpandedGroups(): Record<string, boolean> {
  const raw = readStorage(EXPANDED_GROUPS_STORAGE_KEY);
  if (raw === null) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const groups: Record<string, boolean> = {};
      for (const [key, value] of Object.entries(parsed)) {
        if (typeof value === 'boolean') groups[key] = value;
      }
      return groups;
    }
  } catch {
    // Ignore malformed values and start with every group collapsed.
  }
  return {};
}

function readStoredSectionExpanded(): { projectsExpanded: boolean; sessionsExpanded: boolean } {
  const raw = readStorage(SECTION_EXPANDED_STORAGE_KEY);
  if (raw === null) return { projectsExpanded: true, sessionsExpanded: true };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const record = parsed as Record<string, unknown>;
      return {
        projectsExpanded: typeof record.projectsExpanded === 'boolean' ? record.projectsExpanded : true,
        sessionsExpanded: typeof record.sessionsExpanded === 'boolean' ? record.sessionsExpanded : true,
      };
    }
  } catch {
    // Ignore malformed values and keep sections expanded.
  }
  return { projectsExpanded: true, sessionsExpanded: true };
}

const isBrowser = typeof window !== 'undefined';
const storedSections = isBrowser ? readStoredSectionExpanded() : { projectsExpanded: true, sessionsExpanded: true };

export const sidebarStore = createStore<SidebarState>({
  collapsed: isBrowser ? readStoredCollapsed() : false,
  width: isBrowser ? readStoredWidth() : SIDEBAR_WIDTH_LIMITS.defaultWidth,
  resizing: false,
  hoverRevealed: false,
  hiddenNavItems: isBrowser ? readStoredHiddenNavItems() : [...DEFAULT_HIDDEN_NAV_ITEMS],
  expandedGroups: isBrowser ? readStoredExpandedGroups() : {},
  projectsExpanded: storedSections.projectsExpanded,
  sessionsExpanded: storedSections.sessionsExpanded,
});

export const sidebarActions = {
  toggleCollapsed(): void {
    const collapsed = !sidebarStore.getState().collapsed;
    writeStorage(COLLAPSED_STORAGE_KEY, String(collapsed));
    sidebarStore.setState({ collapsed, hoverRevealed: false });
  },
  setCollapsed(collapsed: boolean): void {
    writeStorage(COLLAPSED_STORAGE_KEY, String(collapsed));
    sidebarStore.setState({ collapsed, hoverRevealed: false });
  },
  setWidth(width: number): void {
    const clamped = Math.max(SIDEBAR_WIDTH_LIMITS.minWidth, Math.min(SIDEBAR_WIDTH_LIMITS.maxWidth, width));
    sidebarStore.setState({ width: clamped });
  },
  commitWidth(): void {
    writeStorage(WIDTH_STORAGE_KEY, String(Math.round(sidebarStore.getState().width)));
  },
  setResizing(resizing: boolean): void {
    sidebarStore.setState({ resizing });
  },
  setHoverRevealed(hoverRevealed: boolean): void {
    if (sidebarStore.getState().hoverRevealed !== hoverRevealed) sidebarStore.setState({ hoverRevealed });
  },
  setNavItemVisible(id: string, visible: boolean): void {
    const state = sidebarStore.getState();
    const hidden = state.hiddenNavItems.includes(id);
    if (visible === !hidden) return;
    const hiddenNavItems = visible
      ? state.hiddenNavItems.filter((item) => item !== id)
      : [...state.hiddenNavItems, id];
    writeStorage(HIDDEN_NAV_STORAGE_KEY, JSON.stringify(hiddenNavItems));
    sidebarStore.setState({ hiddenNavItems });
  },
  setGroupExpanded(id: string, expanded: boolean): void {
    const state = sidebarStore.getState();
    if (Boolean(state.expandedGroups[id]) === expanded) return;
    const expandedGroups = { ...state.expandedGroups, [id]: expanded };
    writeStorage(EXPANDED_GROUPS_STORAGE_KEY, JSON.stringify(expandedGroups));
    sidebarStore.setState({ expandedGroups });
  },
  setProjectsExpanded(projectsExpanded: boolean): void {
    const state = sidebarStore.getState();
    if (state.projectsExpanded === projectsExpanded) return;
    writeStorage(
      SECTION_EXPANDED_STORAGE_KEY,
      JSON.stringify({ projectsExpanded, sessionsExpanded: state.sessionsExpanded }),
    );
    sidebarStore.setState({ projectsExpanded });
  },
  setSessionsExpanded(sessionsExpanded: boolean): void {
    const state = sidebarStore.getState();
    if (state.sessionsExpanded === sessionsExpanded) return;
    writeStorage(
      SECTION_EXPANDED_STORAGE_KEY,
      JSON.stringify({ projectsExpanded: state.projectsExpanded, sessionsExpanded }),
    );
    sidebarStore.setState({ sessionsExpanded });
  },
};

export function useSidebarStore<T>(selector: (state: SidebarState) => T): T {
  return useStore(sidebarStore, selector);
}
