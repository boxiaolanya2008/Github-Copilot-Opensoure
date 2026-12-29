import { createStore, useStore } from '@/lib/store';

export const SIDEBAR_WIDTH_LIMITS = {
  minWidth: 220,
  maxWidth: 480,
  defaultWidth: 280,
  dragCollapseThreshold: 220 / 4,
} as const;

const WIDTH_STORAGE_KEY = 'sidebarWidth';

export interface SidebarState {
  collapsed: boolean;
  width: number;
  resizing: boolean;
  hoverRevealed: boolean;
  hiddenNavItems: string[];
  expandedGroups: Record<string, boolean>;
}

function readStoredWidth(): number {
  try {
    const stored = window.localStorage.getItem(WIDTH_STORAGE_KEY);
    const parsed = stored === null ? Number.NaN : Number(stored);
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.max(SIDEBAR_WIDTH_LIMITS.minWidth, Math.min(SIDEBAR_WIDTH_LIMITS.maxWidth, parsed));
    }
  } catch {
    // Storage is optional; fall back to the default width.
  }
  return SIDEBAR_WIDTH_LIMITS.defaultWidth;
}

function persistWidth(width: number): void {
  try {
    window.localStorage.setItem(WIDTH_STORAGE_KEY, String(Math.round(width)));
  } catch {
    // Persisting the width is best effort.
  }
}

export const sidebarStore = createStore<SidebarState>({
  collapsed: false,
  width: typeof window === 'undefined' ? SIDEBAR_WIDTH_LIMITS.defaultWidth : readStoredWidth(),
  resizing: false,
  hoverRevealed: false,
  hiddenNavItems: ['my-copilot', 'issues', 'security', 'spaces'],
  expandedGroups: {},
});

export const sidebarActions = {
  toggleCollapsed(): void {
    sidebarStore.setState((state) => ({ collapsed: !state.collapsed, hoverRevealed: false }));
  },
  setCollapsed(collapsed: boolean): void {
    sidebarStore.setState({ collapsed, hoverRevealed: false });
  },
  setWidth(width: number): void {
    const clamped = Math.max(SIDEBAR_WIDTH_LIMITS.minWidth, Math.min(SIDEBAR_WIDTH_LIMITS.maxWidth, width));
    sidebarStore.setState({ width: clamped });
  },
  commitWidth(): void {
    persistWidth(sidebarStore.getState().width);
  },
  setResizing(resizing: boolean): void {
    sidebarStore.setState({ resizing });
  },
  setHoverRevealed(hoverRevealed: boolean): void {
    if (sidebarStore.getState().hoverRevealed !== hoverRevealed) sidebarStore.setState({ hoverRevealed });
  },
  setNavItemVisible(id: string, visible: boolean): void {
    sidebarStore.setState((state) => {
      const hidden = state.hiddenNavItems.includes(id);
      if (visible && !hidden) return state;
      if (!visible && hidden) return state;
      return {
        hiddenNavItems: visible ? state.hiddenNavItems.filter((item) => item !== id) : [...state.hiddenNavItems, id],
      };
    });
  },
  setGroupExpanded(id: string, expanded: boolean): void {
    sidebarStore.setState((state) => {
      if (Boolean(state.expandedGroups[id]) === expanded) return state;
      return { expandedGroups: { ...state.expandedGroups, [id]: expanded } };
    });
  },
};

export function useSidebarStore<T>(selector: (state: SidebarState) => T): T {
  return useStore(sidebarStore, selector);
}
