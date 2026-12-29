import { createPersistedStore, useStore } from '@/lib/store';

export const RIGHT_PANEL_TABS = ['files', 'changes', 'terminal', 'context'] as const;

export type RightPanelTab = (typeof RIGHT_PANEL_TABS)[number];

export const RIGHT_PANEL_TAB_LABELS: Record<RightPanelTab, string> = {
  files: 'Files',
  changes: 'Changes',
  terminal: 'Terminal',
  context: 'Context',
};

export const RIGHT_PANEL_MIN_WIDTH = 280;
export const RIGHT_PANEL_MAX_WIDTH = 720;
export const RIGHT_PANEL_DEFAULT_WIDTH = 420;
export const RIGHT_PANEL_KEYBOARD_STEP = 16;
export const RIGHT_PANEL_NARROW_QUERY = '(max-width: 900px)';
export const RIGHT_PANEL_STORAGE_KEY = 'copilot:right-panel';

export interface RightPanelState {
  isOpen: boolean;
  activeTab: RightPanelTab;
  width: number;
}

export const RIGHT_PANEL_INITIAL_STATE: RightPanelState = {
  isOpen: false,
  activeTab: 'files',
  width: RIGHT_PANEL_DEFAULT_WIDTH,
};

export function isRightPanelTab(value: unknown): value is RightPanelTab {
  return typeof value === 'string' && (RIGHT_PANEL_TABS as readonly string[]).includes(value);
}

export function clampRightPanelWidth(width: number): number {
  if (!Number.isFinite(width)) return RIGHT_PANEL_DEFAULT_WIDTH;
  return Math.min(RIGHT_PANEL_MAX_WIDTH, Math.max(RIGHT_PANEL_MIN_WIDTH, Math.round(width)));
}

function sanitizePersistedState(raw: unknown): Partial<RightPanelState> {
  if (!raw || typeof raw !== 'object') return {};
  const record = raw as Record<string, unknown>;
  const next: Partial<RightPanelState> = {};
  if (typeof record.isOpen === 'boolean') next.isOpen = record.isOpen;
  if (isRightPanelTab(record.activeTab)) next.activeTab = record.activeTab;
  if (typeof record.width === 'number' && Number.isFinite(record.width)) next.width = clampRightPanelWidth(record.width);
  return next;
}

export const rightPanelStore = createPersistedStore<RightPanelState>(RIGHT_PANEL_INITIAL_STATE, {
  key: RIGHT_PANEL_STORAGE_KEY,
  version: 1,
  name: 'rightPanelStore',
  partialize: (state) => ({ isOpen: state.isOpen, activeTab: state.activeTab, width: state.width }),
  merge: (persisted, current) => ({ ...current, ...sanitizePersistedState(persisted) }),
});

export function openRightPanel(tab?: RightPanelTab): void {
  rightPanelStore.setState((state) => ({
    isOpen: true,
    activeTab: tab && isRightPanelTab(tab) ? tab : state.activeTab,
  }));
}

export function closeRightPanel(): void {
  rightPanelStore.setState({ isOpen: false });
}

export function toggleRightPanel(tab?: RightPanelTab): void {
  const state = rightPanelStore.getState();
  if (state.isOpen && !tab) {
    rightPanelStore.setState({ isOpen: false });
    return;
  }
  rightPanelStore.setState({
    isOpen: true,
    activeTab: tab && isRightPanelTab(tab) ? tab : state.activeTab,
  });
}

export function setRightPanelTab(tab: RightPanelTab): void {
  if (!isRightPanelTab(tab)) return;
  rightPanelStore.setState({ activeTab: tab, isOpen: true });
}

export function setRightPanelWidth(width: number): void {
  rightPanelStore.setState({ width: clampRightPanelWidth(width) });
}

export function resetRightPanelState(): void {
  rightPanelStore.setState({ ...RIGHT_PANEL_INITIAL_STATE });
}

export function useRightPanelStore<U>(selector: (state: RightPanelState) => U): U {
  return useStore(rightPanelStore, selector);
}
