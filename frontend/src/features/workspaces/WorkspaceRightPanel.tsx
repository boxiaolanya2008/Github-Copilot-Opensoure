import type { Workspace, WorkspaceLayout, WorkspaceTabKind } from '@shared/domain/workspaces';
import { WorkspaceEmptyPane, WorkspaceTabContent } from './WorkspaceTabContent';
import { WorkspaceTabBar } from './WorkspaceTabBar';

export interface WorkspaceRightPanelProps {
  workspace: Workspace;
  layout: WorkspaceLayout;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onAddTab: (kind: WorkspaceTabKind) => void;
  onClosePanel: () => void;
}

export function WorkspaceRightPanel({
  workspace,
  layout,
  onSelectTab,
  onCloseTab,
  onAddTab,
  onClosePanel,
}: WorkspaceRightPanelProps) {
  const { tabs, activeTabId } = layout.rightPanel;
  const activeTab = tabs.find((tab) => tab.id === activeTabId) ?? null;

  return (
    <section className="ws-pane ws-right-pane" data-right-pane-shell aria-label="Right panel">
      <WorkspaceTabBar
        tabs={tabs}
        activeTabId={activeTabId}
        ariaLabel="Right panel tabs"
        addLabel="Add tab"
        onSelect={onSelectTab}
        onClose={onCloseTab}
        onAdd={onAddTab}
        trailing={
          <button type="button" className="ui-icon-btn" aria-label="Close right panel" onClick={onClosePanel}>
            ×
          </button>
        }
      />
      <div className="ws-pane-body">
        {activeTab ? (
          <WorkspaceTabContent workspace={workspace} tab={activeTab} compact />
        ) : (
          <WorkspaceEmptyPane
            title="No right panel tabs"
            detail="Use Add tab to open another view alongside the main workspace."
          />
        )}
      </div>
    </section>
  );
}
