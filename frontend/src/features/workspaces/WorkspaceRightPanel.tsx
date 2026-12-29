import type { CSSProperties } from 'react';
import {
  WORKSPACE_TYPE_LABELS,
  type WorkspaceSummary,
  type WorkspaceTab,
  type WorkspaceTabKind,
} from '@shared/domain/workspaces';
import { TerminalPane } from '@/features/terminal';
import { WorkspaceChangesPane } from './WorkspaceChangesPane';
import { WorkspaceFilesPane } from './WorkspaceFilesPane';
import { WorkspaceIcon, type WorkspaceIconName } from './WorkspaceIcon';
import { WorkspacePanelAddMenu } from './WorkspacePanelAddMenu';
import { WorkspacePrOverviewContent } from './WorkspacePrOverviewContent';
import type { WorkspaceChangesSnapshot, WorkspaceDiskUsage } from '@shared/domain/workspaces';

const TAB_ICON: Record<WorkspaceTabKind, WorkspaceIconName> = {
  chat: 'chat',
  changes: 'changes',
  pr: 'pr',
  overview: 'overview',
  library: 'library',
  automations: 'automations',
  terminal: 'terminal',
  browser: 'browser',
  'cloud-computer': 'computer',
  files: 'files',
  'side-chat': 'side-chat',
  gists: 'gists',
  plan: 'plan',
  'my-work': 'my-work',
  insights: 'insights',
  artifacts: 'files',
  canvas: 'library',
};

export interface WorkspaceRightPanelProps {
  workspace: WorkspaceSummary;
  tabs: WorkspaceTab[];
  activeTab: WorkspaceTab | null;
  isOpen: boolean;
  isActive?: boolean;
  splitRatio: number;
  changes: WorkspaceChangesSnapshot | undefined;
  filePaths: string[];
  diskUsage?: WorkspaceDiskUsage;
  onSetActiveTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onAddTab: (kind: WorkspaceTabKind) => void;
  onChangeBase: (baseBranch: string) => void;
  onRefreshChanges: () => void;
}

export function WorkspaceRightPanel({
  workspace,
  tabs,
  activeTab,
  isOpen,
  isActive,
  splitRatio,
  changes,
  filePaths,
  diskUsage,
  onSetActiveTab,
  onCloseTab,
  onAddTab,
  onChangeBase,
  onRefreshChanges,
}: WorkspaceRightPanelProps) {
  const panelStyle = {
    '--split-open-right': String(splitRatio * 100),
  } as CSSProperties;

  const renderContent = () => {
    if (!activeTab) {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center">
          <div className="text-body-ui text-default">No tabs match</div>
          <div className="text-body-small text-muted">Add to panel…</div>
        </div>
      );
    }
    switch (activeTab.kind) {
      case 'changes':
        return (
          <WorkspaceChangesPane
            workspace={workspace}
            changes={changes}
            onChangeBase={onChangeBase}
            onRefresh={onRefreshChanges}
          />
        );
      case 'terminal':
        return (
          <div className="h-full min-h-0">
            <TerminalPane workspaceId={workspace.id} cwd={workspace.displayPath} isActive={isActive && isOpen} />
          </div>
        );
      case 'files':
        return <WorkspaceFilesPane workspace={workspace} filePaths={filePaths} isActive={isActive && isOpen} />;
      case 'pr':
        return <WorkspacePrOverviewContent workspace={workspace} />;
      case 'browser':
        return (
          <div className="flex h-full flex-col items-center justify-center gap-1 px-4 text-center">
            <WorkspaceIcon name="browser" size={24} className="text-muted" />
            <div className="text-body-ui text-default">Browser</div>
          </div>
        );
      case 'plan':
        return (
          <div className="flex h-full flex-col items-center justify-center gap-1 px-4 text-center">
            <WorkspaceIcon name="plan" size={24} className="text-muted" />
            <div className="text-body-ui text-default">Plan</div>
          </div>
        );
      default:
        return (
          <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center">
            <WorkspaceIcon name={TAB_ICON[activeTab.kind]} size={24} className="text-muted" />
            <div className="text-body-ui text-default">{activeTab.label}</div>
            <div className="text-body-small text-muted">{WORKSPACE_TYPE_LABELS[workspace.workspaceType]}</div>
          </div>
        );
    }
  };

  return (
    <div
      className={`relative isolate h-full min-h-0 min-w-0 overflow-hidden ${
        isOpen ? 'border-l border-muted' : 'border-l border-transparent'
      }`}
      aria-hidden={!isOpen}
      data-testid="workspace-right-panel"
      style={panelStyle}
    >
      <div data-right-pane-shell="true" className={`relative flex h-full flex-col @container ${isOpen ? '' : 'pointer-events-none'}`}>
        <div className="h-full min-h-0" data-testid="workspace-right-panel-content">
          <div className="flex h-full min-h-0 flex-col">
            <div
              data-testid="tab-shell-tab-bar"
              data-tab-shell-header="true"
              className="flex h-10 shrink-0 items-center gap-1 border-b border-muted pr-1"
            >
              <div
                data-testid="tab-shell-tab-strip-scroll"
                className="relative flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto pl-1"
              >
                <div className="flex items-center gap-0.5" role="tablist" aria-label="Workspace tabs">
                  {tabs.map((tab) => {
                    const selected = tab.id === activeTab?.id;
                    return (
                      <div
                        key={tab.id}
                        className={`group inline-flex h-8 shrink-0 items-center gap-1.5 rounded-small px-2 text-body-ui ${
                          selected ? 'bg-control-transparent-selected text-default' : 'text-muted hover:bg-control-transparent-hover hover:text-default'
                        }`}
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={selected}
                          onClick={() => onSetActiveTab(tab.id)}
                          className="inline-flex min-w-0 items-center gap-1.5 text-left"
                        >
                          <WorkspaceIcon name={TAB_ICON[tab.kind]} size={14} className="shrink-0" />
                          <span className="min-w-0 truncate">{tab.label}</span>
                        </button>
                        {tab.closeable ? (
                          <button
                            type="button"
                            aria-label={`Close ${tab.label}`}
                            title={`Close ${tab.label}`}
                            onClick={() => onCloseTab(tab.id)}
                            className="inline-flex size-4 shrink-0 items-center justify-center rounded-small opacity-0 hover:bg-control-transparent-hover group-hover:opacity-100 group-focus-within:opacity-100"
                          >
                            <WorkspaceIcon name="close" size={12} />
                          </button>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
              <WorkspacePanelAddMenu onAddTab={onAddTab} />
            </div>
            <div className="min-h-0 flex-1 overflow-hidden" role="tabpanel" aria-label={activeTab?.label ?? 'Workspace tabs'}>
              {renderContent()}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default WorkspaceRightPanel;
