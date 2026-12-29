import {
  WORKSPACE_ADD_TAB_OPTIONS,
  createWorkspaceTab,
  workspaceTabKindLabel,
  type WorkspaceTab,
  type WorkspaceTabKind,
} from '@shared/domain/workspaces';

export function createTabForKind(kind: WorkspaceTabKind, overrides: Partial<WorkspaceTab> = {}): WorkspaceTab {
  const option = WORKSPACE_ADD_TAB_OPTIONS.find((entry) => entry.kind === kind);
  return createWorkspaceTab(kind, {
    label: option?.label ?? workspaceTabKindLabel(kind),
    description: option?.description,
    ...overrides,
  });
}

export function replaceTab(tabs: WorkspaceTab[], nextTab: WorkspaceTab): WorkspaceTab[] {
  return tabs.map((tab) => (tab.id === nextTab.id ? nextTab : tab));
}

export function removeTab(tabs: WorkspaceTab[], tabId: string): WorkspaceTab[] {
  return tabs.filter((tab) => tab.id !== tabId);
}
