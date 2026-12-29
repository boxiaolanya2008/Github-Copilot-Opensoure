import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  WORKSPACE_ARCHIVED_NOTICE,
  isArchivedWorkspace,
  type WorkspaceTabKind,
} from '@shared/domain/workspaces';
import {
  archiveWorkspace,
  closeTab,
  deleteWorkspace,
  loadWorkspaceChanges,
  openTab,
  openWorkspace,
  refreshWorkspace,
  renameWorkspace,
  restoreWorkspace,
  setActiveTab,
  setComparisonBase,
  toggleRightPanel,
  useWorkspaceStore,
  workspaceStore,
} from '@/stores/workspaceStore';
import { WorkspaceHeader } from './WorkspaceHeader';
import { WorkspaceIcon } from './WorkspaceIcon';
import { WorkspacePrOverviewContent } from './WorkspacePrOverviewContent';
import { WorkspaceRightDrawer } from './WorkspaceRightDrawer';
import { WorkspaceRightPanel } from './WorkspaceRightPanel';

export interface WorkspaceViewProps {
  workspaceId: string;
  isActive?: boolean;
}

export function WorkspaceView({ workspaceId, isActive = true }: WorkspaceViewProps) {
  const workspace = useWorkspaceStore((state) => state.workspacesById[workspaceId] ?? null);
  const tabs = useWorkspaceStore((state) => state.tabsByWorkspace[workspaceId] ?? []);
  const activeTabId = useWorkspaceStore((state) => state.activeTabByWorkspace[workspaceId] ?? '');
  const isRightPanelOpen = useWorkspaceStore((state) => state.isRightPanelOpen);
  const splitRatio = useWorkspaceStore((state) => state.splitRatio);
  const changes = useWorkspaceStore((state) => state.changesByWorkspace[workspaceId]);
  const filePaths = useWorkspaceStore((state) => state.filePathsByWorkspace[workspaceId] ?? []);
  const diskUsage = useWorkspaceStore((state) => state.diskUsageByWorkspace[workspaceId]);

  const navigate = useNavigate();
  const gridRef = useRef<HTMLDivElement>(null);
  const [isEditingName, setIsEditingName] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isPrDrawerOpen, setIsPrDrawerOpen] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await openWorkspace(workspaceId);
      if (!cancelled) setLoadFailed(!workspaceStore.getState().workspacesById[workspaceId]);
    })();
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  useEffect(() => {
    if (!isMenuOpen) return;
    const onPointerDown = () => setIsMenuOpen(false);
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [isMenuOpen]);

  if (!workspace) {
    if (!loadFailed) {
      return (
        <div className="flex h-full min-h-0 items-center justify-center px-4 text-body-ui text-muted">Preparing session…</div>
      );
    }
    return (
      <div className="flex h-full min-h-0 flex-col items-center justify-center gap-2 px-4 text-center">
        <div className="text-body-medium font-medium text-default">Session unavailable</div>
        <div className="max-w-sm text-body-small text-muted">
          The session may still be opening or may have been removed. Try again shortly.
        </div>
        <button
          type="button"
          onClick={() => {
            setLoadFailed(false);
            void refreshWorkspace(workspaceId).then(() => setLoadFailed(!workspaceStore.getState().workspacesById[workspaceId]));
          }}
          className="inline-flex h-7 items-center rounded-small border border-muted px-2.5 text-body-ui text-default hover:bg-control-transparent-hover"
        >
          Retry
        </button>
      </div>
    );
  }

  const archived = isArchivedWorkspace(workspace);
  const activeTab = tabs.find((tab) => tab.id === activeTabId) ?? tabs[0] ?? null;
  const isProvisioning = workspace.lifecycleStatus === 'loading' || workspace.lifecycleStatus === 'creating';
  const isFailed = workspace.lifecycleStatus === 'failed';
  const splitLeft = isRightPanelOpen ? (1 - splitRatio) * 100 : 100;
  const gridStyle = {
    '--workspace-split-left': `${splitLeft}%`,
    '--split-open-right': String(splitRatio * 100),
    '--split-left-target': String(splitLeft),
  } as CSSProperties;

  const handleAddTab = (kind: WorkspaceTabKind) => openTab(workspaceId, kind);
  const handleOpenChanges = () => openTab(workspaceId, 'changes');
  const handleOpenTerminal = () => openTab(workspaceId, 'terminal');
  const handleRefreshChanges = () => void loadWorkspaceChanges(workspaceId);
  const handleChangeBase = (baseBranch: string) => void setComparisonBase(workspaceId, baseBranch);

  const handleDelete = async () => {
    setIsMenuOpen(false);
    const ok = await deleteWorkspace(workspaceId);
    if (ok) navigate('/workspaces');
  };

  const handleRestore = async () => {
    setIsMenuOpen(false);
    await restoreWorkspace(workspaceId);
  };

  const handleArchive = async () => {
    setIsMenuOpen(false);
    await archiveWorkspace(workspaceId);
  };

  const renderConversationPane = () => (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <div
        data-testid="conversation-timeline-column"
        role="region"
        aria-label="Conversation transcript"
        className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 py-4"
      >
        {archived ? (
          <div className="flex h-full items-center justify-center text-body-ui text-muted">Restore the session to view this conversation.</div>
        ) : isProvisioning ? (
          <div className="flex h-full items-center justify-center text-body-ui text-muted">Preparing session…</div>
        ) : isFailed ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
            <div className="text-body-medium font-medium text-default">Initialization failed</div>
            <button
              type="button"
              onClick={() => void refreshWorkspace(workspaceId)}
              className="inline-flex h-7 items-center rounded-small border border-muted px-2.5 text-body-ui text-default hover:bg-control-transparent-hover"
            >
              Retry
            </button>
          </div>
        ) : null}
      </div>
      {!archived && !isProvisioning && !isFailed ? (
        <div className="shrink-0 px-4 pb-3">
          <div className="mx-auto flex min-h-11 w-full max-w-3xl items-center rounded-large border border-muted bg-control-transparent-rest px-3 text-body-ui text-control-placeholder">
            Delegate a task...
          </div>
        </div>
      ) : null}
    </div>
  );

  return (
    <div data-window-header="split" className="relative flex h-full min-h-0 flex-col">
      {archived ? (
        <div
          role="status"
          className="flex shrink-0 items-center gap-2 border-b border-muted bg-muted px-4 py-2 text-body-ui text-default"
        >
          <span className="min-w-0 flex-1 truncate">{WORKSPACE_ARCHIVED_NOTICE}</span>
          <button
            type="button"
            onClick={() => void handleRestore()}
            className="inline-flex h-6 shrink-0 items-center rounded-small border border-muted px-2 text-body-small text-default hover:bg-control-transparent-hover"
          >
            Restore
          </button>
        </div>
      ) : null}

      <div
        ref={gridRef}
        className="workspace-split-grid relative grid min-h-0 flex-1 overflow-hidden"
        data-split-open={isRightPanelOpen}
        style={gridStyle}
      >
        <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden" data-find-scope-source="session">
          <WorkspaceHeader
            workspace={workspace}
            isEditingName={isEditingName}
            onBeginEditName={() => setIsEditingName(true)}
            onCancelEditName={() => setIsEditingName(false)}
            onSubmitName={(name) => {
              setIsEditingName(false);
              void renameWorkspace(workspaceId, name);
            }}
            onOpenChanges={handleOpenChanges}
            onOpenTerminal={handleOpenTerminal}
            onOpenPullRequest={() => setIsPrDrawerOpen(true)}
            onTogglePanel={toggleRightPanel}
            isRightPanelOpen={isRightPanelOpen}
            isArchived={archived}
          />

          <div
            className="flex h-11 shrink-0 items-center gap-3 border-b border-muted px-3"
            data-testid="workspace-agent-tab-toolbar"
          >
            {workspace.workspaceType !== 'folder' && workspace.branch ? (
              <div className="min-w-0 flex-1">
                <span
                  data-testid="workspace-agent-tab-branch"
                  title="show branch"
                  className="min-w-0 max-w-full truncate font-mono text-body-small text-muted"
                >
                  {workspace.branch}
                </span>
              </div>
            ) : (
              <div className="min-w-0 flex-1" />
            )}
            <div className="relative shrink-0">
              <button
                type="button"
                aria-label="Session actions"
                aria-haspopup="menu"
                aria-expanded={isMenuOpen}
                title="Session actions"
                onClick={() => setIsMenuOpen((value) => !value)}
                className="inline-flex size-7 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default"
              >
                <WorkspaceIcon name="kebab" size={16} />
              </button>
              {isMenuOpen ? (
                <div
                  role="menu"
                  aria-label="Session actions"
                  className="absolute top-full right-0 z-50 mt-1 min-w-44 rounded-large surface-overlay p-1 text-default shadow-[var(--shadow-floating-border-medium)]"
                  onPointerDown={(event) => event.stopPropagation()}
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsMenuOpen(false);
                      setIsEditingName(true);
                    }}
                    className="flex w-full items-center gap-2 rounded-small px-2 py-1.5 text-left text-body-ui text-default hover:bg-control-transparent-hover"
                  >
                    Rename
                  </button>
                  {archived ? (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void handleRestore()}
                        className="flex w-full items-center gap-2 rounded-small px-2 py-1.5 text-left text-body-ui text-default hover:bg-control-transparent-hover"
                      >
                        <WorkspaceIcon name="restore" size={14} className="text-muted" />
                        Restore
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void handleDelete()}
                        className="flex w-full items-center gap-2 rounded-small px-2 py-1.5 text-left text-body-ui text-danger hover:bg-control-transparent-hover"
                      >
                        <WorkspaceIcon name="trash" size={14} />
                        Delete
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void handleArchive()}
                      className="flex w-full items-center gap-2 rounded-small px-2 py-1.5 text-left text-body-ui text-default hover:bg-control-transparent-hover"
                    >
                      <WorkspaceIcon name="archive" size={14} className="text-muted" />
                      Archive
                    </button>
                  )}
                </div>
              ) : null}
            </div>
          </div>

          <div data-left-pane-content="true" className="relative flex min-h-0 flex-1 overflow-hidden">
            <div className="min-w-0 flex-1 overflow-hidden">{renderConversationPane()}</div>
          </div>
        </div>

        <WorkspaceRightPanel
          workspace={workspace}
          tabs={tabs}
          activeTab={activeTab}
          isOpen={isRightPanelOpen}
          isActive={isActive}
          splitRatio={splitRatio}
          changes={changes}
          filePaths={filePaths}
          diskUsage={diskUsage}
          onSetActiveTab={(tabId) => setActiveTab(workspaceId, tabId)}
          onCloseTab={(tabId) => closeTab(workspaceId, tabId)}
          onAddTab={handleAddTab}
          onChangeBase={handleChangeBase}
          onRefreshChanges={handleRefreshChanges}
        />
      </div>

      <div
        data-testid="workspace-header-actions-anchor"
        data-window-caption-anchor
        className="absolute top-0 right-0 z-40 flex h-11 items-center gap-1 pr-2"
      >
        <button
          type="button"
          aria-label="Toggle panel"
          title="Toggle panel"
          onClick={toggleRightPanel}
          className="inline-flex size-7 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default"
        >
          <WorkspaceIcon name="panel" size={16} />
        </button>
      </div>

      <WorkspaceRightDrawer open={isPrDrawerOpen} onOpenChange={setIsPrDrawerOpen} title="Pull request">
        <WorkspacePrOverviewContent workspace={workspace} />
      </WorkspaceRightDrawer>
    </div>
  );
}

export default WorkspaceView;
