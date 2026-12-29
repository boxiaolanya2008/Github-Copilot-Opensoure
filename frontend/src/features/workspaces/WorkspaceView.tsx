import { useEffect, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  WORKSPACE_ARCHIVED_NOTICE,
  WORKSPACE_INITIALIZATION_FAILED_TEXT,
  WORKSPACE_PREPARING_SESSION_TEXT,
  WORKSPACE_RESTORE_LABEL,
  WORKSPACE_SESSION_ACTIONS_LABEL,
  isArchivedWorkspace,
  type WorkspaceBranchInfo,
  type WorkspaceSummary,
  type WorkspaceTab,
} from '@shared/domain/workspaces';
import { TerminalPane } from '@/features/terminal';
import { RightPanel, RightPanelToggle } from '@/features/rightPanel';
import {
  archiveWorkspace,
  checkoutBranch,
  createWorkspaceBranch,
  deleteWorkspace,
  listBranches,
  loadWorkspaceChanges,
  openTab,
  openWorkspace,
  refreshWorkspace,
  renameWorkspace,
  restoreWorkspace,
  setActiveTab,
  setComparisonBase,
  useWorkspaceStore,
  workspaceErrorMessage,
  workspaceStore,
} from '@/stores/workspaceStore';
import { WorkspaceChangesPane } from './WorkspaceChangesPane';
import { WorkspaceFilesPane } from './WorkspaceFilesPane';
import { WorkspaceHeader } from './WorkspaceHeader';
import { WorkspaceIcon } from './WorkspaceIcon';
import { WorkspacePrOverviewContent } from './WorkspacePrOverviewContent';
import { WorkspaceRightDrawer } from './WorkspaceRightDrawer';

export interface WorkspaceViewProps {
  workspaceId: string;
  isActive?: boolean;
}

function formatTimestamp(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

function BranchMenu({
  workspace,
  onClose,
  onChanged,
}: {
  workspace: WorkspaceSummary;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [branches, setBranches] = useState<WorkspaceBranchInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newBranch, setNewBranch] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    listBranches(workspace.id)
      .then((list) => {
        if (cancelled) return;
        setBranches(list);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(workspaceErrorMessage(err));
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [workspace.id]);

  const checkout = async (branch: string) => {
    setBusy(true);
    setError(null);
    const ok = await checkoutBranch(workspace.id, branch);
    setBusy(false);
    if (!ok) {
      setError(workspaceStore.getState().error ?? 'Checkout failed.');
      return;
    }
    onChanged();
    onClose();
  };

  const create = async () => {
    const name = newBranch.trim();
    if (!name) {
      setError('Enter a branch name.');
      return;
    }
    setBusy(true);
    setError(null);
    const ok = await createWorkspaceBranch(workspace.id, name);
    setBusy(false);
    if (!ok) {
      setError(workspaceStore.getState().error ?? 'Could not create the branch.');
      return;
    }
    setNewBranch('');
    onChanged();
    onClose();
  };

  return (
    <div
      role="menu"
      aria-label="Branches"
      data-testid="workspace-branch-menu"
      className="absolute top-full left-0 z-50 mt-1 w-72 rounded-large surface-overlay p-2 text-default shadow-[var(--shadow-floating-border-medium)]"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="px-1 pb-1 text-caption text-muted">Switch branch</div>
      <div className="max-h-56 overflow-y-auto">
        {loading ? (
          <div className="px-2 py-2 text-body-small text-muted">Loading branches…</div>
        ) : branches.length === 0 ? (
          <div className="px-2 py-2 text-body-small text-muted">No branches found.</div>
        ) : (
          branches.map((branch) => (
            <button
              key={branch.name}
              type="button"
              role="menuitem"
              disabled={busy || branch.current}
              onClick={() => void checkout(branch.name)}
              className={`flex w-full min-w-0 items-center gap-2 rounded-small px-2 py-1.5 text-left font-mono text-body-small hover:bg-control-transparent-hover disabled:opacity-100 ${
                branch.current ? 'text-default' : 'text-muted hover:text-default'
              }`}
            >
              <span className="w-3 shrink-0 text-success">{branch.current ? '✓' : ''}</span>
              <span className="min-w-0 flex-1 truncate">{branch.name}</span>
            </button>
          ))
        )}
      </div>
      <form
        className="mt-2 flex items-center gap-1 border-t border-muted pt-2"
        onSubmit={(event) => {
          event.preventDefault();
          void create();
        }}
      >
        <input
          type="text"
          aria-label="New branch name"
          placeholder="New branch name"
          value={newBranch}
          spellCheck={false}
          disabled={busy}
          onChange={(event) => setNewBranch(event.target.value)}
          className="h-7 min-w-0 flex-1 rounded-small border border-muted bg-control-transparent-rest px-2 font-mono text-body-small text-default outline-none placeholder:text-control-placeholder"
        />
        <button
          type="submit"
          disabled={busy}
          className="inline-flex h-7 shrink-0 items-center rounded-small border border-muted px-2 text-body-small text-default hover:bg-control-transparent-hover disabled:opacity-60"
        >
          Create
        </button>
      </form>
      {error ? <div className="mt-1.5 px-1 text-body-small text-danger" role="alert">{error}</div> : null}
    </div>
  );
}

function WorkspaceDetailsContent({ workspace }: { workspace: WorkspaceSummary }) {
  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto p-4">
      <dl className="m-0 grid grid-cols-[120px_minmax(0,1fr)] gap-x-3 gap-y-2 text-body-small">
        <dt className="text-muted">Name</dt>
        <dd className="m-0 min-w-0 break-words text-default">{workspace.name}</dd>
        <dt className="text-muted">Folder</dt>
        <dd className="m-0 min-w-0 font-mono break-all text-default">{workspace.path ?? workspace.displayPath}</dd>
        <dt className="text-muted">Git repository</dt>
        <dd className="m-0 text-default">{workspace.isGit ? 'Yes' : 'No'}</dd>
        <dt className="text-muted">Branch</dt>
        <dd className="m-0 min-w-0 font-mono break-all text-default">{workspace.branch ?? '—'}</dd>
        <dt className="text-muted">Base branch</dt>
        <dd className="m-0 min-w-0 font-mono break-all text-default">{workspace.baseBranch ?? '—'}</dd>
        <dt className="text-muted">Remote</dt>
        <dd className="m-0 min-w-0 font-mono break-all text-default">{workspace.remoteUrl ?? '—'}</dd>
        <dt className="text-muted">Opened</dt>
        <dd className="m-0 text-default">{formatTimestamp(workspace.lastOpenedAt ?? workspace.createdAt)}</dd>
        <dt className="text-muted">Last updated</dt>
        <dd className="m-0 text-default">{formatTimestamp(workspace.updatedAt)}</dd>
      </dl>
      {workspace.worktreeMissing ? (
        <div className="mt-3 rounded-medium border border-muted px-3 py-2 text-body-small text-danger" role="alert">
          The folder for this workspace no longer exists on disk.
        </div>
      ) : null}
    </div>
  );
}

export function WorkspaceView({ workspaceId, isActive = true }: WorkspaceViewProps) {
  const workspace = useWorkspaceStore((state) => state.workspacesById[workspaceId] ?? null);
  const tabs = useWorkspaceStore((state) => state.tabsByWorkspace[workspaceId] ?? []);
  const activeTabId = useWorkspaceStore((state) => state.activeTabByWorkspace[workspaceId] ?? '');
  const changes = useWorkspaceStore((state) => state.changesByWorkspace[workspaceId]);
  const isGit = useWorkspaceStore((state) => state.isGitByWorkspace[workspaceId] ?? state.workspacesById[workspaceId]?.isGit ?? false);
  const storeError = useWorkspaceStore((state) => state.error);

  const navigate = useNavigate();
  const [isEditingName, setIsEditingName] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isBranchMenuOpen, setIsBranchMenuOpen] = useState(false);
  const [isPrDrawerOpen, setIsPrDrawerOpen] = useState(false);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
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
    if (!isMenuOpen && !isBranchMenuOpen) return;
    const onPointerDown = () => {
      setIsMenuOpen(false);
      setIsBranchMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [isMenuOpen, isBranchMenuOpen]);

  if (!workspace) {
    if (!loadFailed) {
      return (
        <div className="flex h-full min-h-0 items-center justify-center px-4 text-body-ui text-muted">{WORKSPACE_PREPARING_SESSION_TEXT}</div>
      );
    }
    return (
      <div className="flex h-full min-h-0 flex-col items-center justify-center gap-2 px-4 text-center">
        <div className="text-body-medium font-medium text-default">{WORKSPACE_INITIALIZATION_FAILED_TEXT}</div>
        <div className="max-w-sm text-body-small text-muted">The workspace record could not be loaded. It may have been removed.</div>
        <div className="flex items-center gap-2">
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
          <button
            type="button"
            onClick={() => navigate('/workspaces')}
            className="inline-flex h-7 items-center rounded-small border border-muted px-2.5 text-body-ui text-default hover:bg-control-transparent-hover"
          >
            Back to workspaces
          </button>
        </div>
      </div>
    );
  }

  const archived = isArchivedWorkspace(workspace);
  const activeTab = tabs.find((tab) => tab.id === activeTabId) ?? tabs[0] ?? null;

  const handleOpenChanges = () => openTab(workspaceId, 'changes');
  const handleOpenTerminal = () => openTab(workspaceId, 'terminal');
  const handleOpenFiles = () => openTab(workspaceId, 'files');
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

  const handleRefreshAll = () => {
    setIsMenuOpen(false);
    void refreshWorkspace(workspaceId);
    if (workspace.isGit) void loadWorkspaceChanges(workspaceId);
  };

  const renderTabContent = (tab: WorkspaceTab | null) => {
    if (!tab) {
      return (
        <div className="flex h-full items-center justify-center text-body-ui text-muted">No tab selected</div>
      );
    }
    switch (tab.kind) {
      case 'files':
        return <WorkspaceFilesPane workspace={workspace} isActive={isActive} />;
      case 'changes':
        return (
          <WorkspaceChangesPane
            workspace={workspace}
            changes={changes}
            isGit={isGit}
            onChangeBase={handleChangeBase}
            onRefresh={handleRefreshChanges}
          />
        );
      case 'terminal':
        return (
          <div className="h-full min-h-0">
            <TerminalPane workspaceId={workspace.id} cwd={workspace.path ?? workspace.displayPath} isActive={isActive} />
          </div>
        );
      case 'pr':
        return <WorkspacePrOverviewContent workspace={workspace} />;
      default:
        return (
          <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center">
            <WorkspaceIcon name="overview" size={24} className="text-muted" />
            <div className="text-body-ui text-default">{tab.label}</div>
            <div className="text-body-small text-muted">This panel is not available for local workspaces.</div>
          </div>
        );
    }
  };

  const gridStyle = { '--workspace-split-left': '100%' } as CSSProperties;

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
        onTogglePanel={() => setIsDetailsOpen((value) => !value)}
        isRightPanelOpen={isDetailsOpen}
        isArchived={archived}
      />

      <div
        data-testid="workspace-agent-tab-toolbar"
        className="flex h-11 shrink-0 items-center gap-3 border-b border-muted px-3"
      >
        <div className="flex shrink-0 items-center gap-0.5 rounded-medium bg-neutral-muted p-0.5" role="tablist" aria-label="Workspace sections">
          {tabs.map((tab) => {
            const selected = tab.id === activeTab?.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(workspaceId, tab.id)}
                className={`inline-flex h-6 items-center gap-1.5 rounded-small px-2 text-body-small ${
                  selected ? 'bg-control-transparent-rest text-default shadow-sm' : 'text-muted hover:text-default'
                }`}
              >
                <WorkspaceIcon
                  name={tab.kind === 'changes' ? 'changes' : tab.kind === 'terminal' ? 'terminal' : tab.kind === 'pr' ? 'pr' : 'files'}
                  size={12}
                />
                {tab.label}
              </button>
            );
          })}
        </div>

        {isGit && workspace.branch ? (
          <div className="relative min-w-0">
            <button
              type="button"
              title="show branch"
              aria-haspopup="menu"
              aria-expanded={isBranchMenuOpen}
              onClick={() => setIsBranchMenuOpen((value) => !value)}
              className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-small px-1 font-mono text-body-small text-muted hover:bg-control-transparent-hover hover:text-default"
            >
              <WorkspaceIcon name="repo" size={12} className="shrink-0" />
              <span data-testid="workspace-agent-tab-branch" className="min-w-0 truncate">
                {workspace.branch}
              </span>
              <WorkspaceIcon name="chevron-down" size={10} className="shrink-0" />
            </button>
            {isBranchMenuOpen ? (
              <BranchMenu
                workspace={workspace}
                onClose={() => setIsBranchMenuOpen(false)}
                onChanged={() => void loadWorkspaceChanges(workspaceId)}
              />
            ) : null}
          </div>
        ) : (
          <span className="min-w-0 truncate text-body-small text-muted">Not a Git repository</span>
        )}

        <div className="min-w-0 flex-1" />

        <button
          type="button"
          onClick={() => void refreshWorkspace(workspaceId)}
          title={workspace.path ?? workspace.displayPath}
          className="hidden min-w-0 max-w-[360px] truncate rounded-small px-1.5 font-mono text-caption text-muted hover:bg-control-transparent-hover sm:inline-flex sm:h-6 sm:items-center"
        >
          {workspace.path ?? workspace.displayPath}
        </button>

        {!tabs.some((tab) => tab.kind === 'files') ? (
          <button
            type="button"
            onClick={handleOpenFiles}
            className="inline-flex h-6 shrink-0 items-center rounded-small px-1.5 text-body-small text-muted hover:bg-control-transparent-hover hover:text-default"
          >
            Files
          </button>
        ) : null}

        <div className="relative shrink-0">
          <button
            type="button"
            aria-label={WORKSPACE_SESSION_ACTIONS_LABEL}
            aria-haspopup="menu"
            aria-expanded={isMenuOpen}
            title={WORKSPACE_SESSION_ACTIONS_LABEL}
            onClick={() => setIsMenuOpen((value) => !value)}
            className="inline-flex size-7 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default"
          >
            <WorkspaceIcon name="kebab" size={16} />
          </button>
          {isMenuOpen ? (
            <div
              role="menu"
              aria-label={WORKSPACE_SESSION_ACTIONS_LABEL}
              className="absolute top-full right-0 z-50 mt-1 min-w-48 rounded-large surface-overlay p-1 text-default shadow-[var(--shadow-floating-border-medium)]"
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
              <button
                type="button"
                role="menuitem"
                onClick={handleRefreshAll}
                className="flex w-full items-center gap-2 rounded-small px-2 py-1.5 text-left text-body-ui text-default hover:bg-control-transparent-hover"
              >
                <WorkspaceIcon name="restore" size={14} className="text-muted" />
                Refresh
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
                    {WORKSPACE_RESTORE_LABEL}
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

      {storeError ? (
        <div className="shrink-0 border-b border-muted px-3 py-1.5 text-body-small text-danger" role="alert">
          {storeError}
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div
          className="workspace-split-grid relative grid min-h-0 min-w-0 max-w-full flex-1 grid-rows-[minmax(0,1fr)] overflow-hidden"
          data-split-open="false"
          data-testid="workspace-split-grid"
          style={gridStyle}
        >
          <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
            <div data-left-pane-content="true" className="relative flex min-h-0 flex-1 overflow-hidden">
              <div className="min-w-0 flex-1 overflow-hidden">{renderTabContent(activeTab)}</div>
            </div>
          </div>
        </div>
        <RightPanel workspaceId={workspaceId} />
      </div>

      <div
        data-testid="workspace-header-actions-anchor"
        data-window-caption-anchor
        className="absolute top-0 right-0 z-40 flex h-11 items-center gap-1 pr-2"
      >
        <button
          type="button"
          aria-label="Workspace details"
          title="Workspace details"
          onClick={() => setIsDetailsOpen(true)}
          className="inline-flex size-7 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default"
        >
          <WorkspaceIcon name="panel" size={16} />
        </button>
        <RightPanelToggle tab="changes" testId="workspace-right-panel-toggle" />
      </div>

      <WorkspaceRightDrawer open={isDetailsOpen} onOpenChange={setIsDetailsOpen} title="Workspace">
        <WorkspaceDetailsContent workspace={workspace} />
      </WorkspaceRightDrawer>

      <WorkspaceRightDrawer open={isPrDrawerOpen} onOpenChange={setIsPrDrawerOpen} title="Pull request">
        <WorkspacePrOverviewContent workspace={workspace} />
      </WorkspaceRightDrawer>
    </div>
  );
}

export default WorkspaceView;
