import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  WORKSPACE_RESTORE_LABEL,
  WORKSPACE_SEARCH_SESSIONS_LABEL,
  WORKSPACE_SEARCH_SESSIONS_PLACEHOLDER,
  WORKSPACE_SESSION_ACTIONS_LABEL,
  WORKSPACE_SESSIONS_EMPTY_DESCRIPTION,
  WORKSPACE_SESSIONS_EMPTY_TITLE,
  WORKSPACE_SESSIONS_LOADING_TEXT,
  WORKSPACE_SESSIONS_NO_RESULTS_DESCRIPTION,
  WORKSPACE_SESSIONS_NO_RESULTS_TITLE,
  WORKSPACE_SESSIONS_SHOW_ALL_LABEL,
  isArchivedWorkspace,
  workspaceDisplayName,
  type WorkspaceSummary,
} from '@shared/domain/workspaces';
import {
  archiveWorkspace,
  deleteWorkspace,
  loadWorkspaces,
  restoreWorkspace,
  selectWorkspaceList,
  setLifecycleFilter,
  setWorkspacePinned,
  setWorkspaceSearchQuery,
  subscribeWorkspaceEvents,
  useWorkspaceStore,
} from '@/stores/workspaceStore';
import { WorkspaceIcon } from '@/features/workspaces/WorkspaceIcon';
import { OpenFolderDialog, OpenGithubRepoDialog } from '@/features/workspaces/WorkspaceOpenDialogs';

function statusText(workspace: WorkspaceSummary): string {
  if (workspace.worktreeMissing) return 'Folder missing';
  if (isArchivedWorkspace(workspace)) return 'Archived';
  if (workspace.lifecycleStatus === 'archived') return 'Archived';
  return 'Active';
}

function statusTextClass(workspace: WorkspaceSummary): string {
  if (workspace.worktreeMissing) return 'text-danger';
  if (isArchivedWorkspace(workspace)) return 'text-muted';
  return 'text-success';
}

function repositoryLabel(workspace: WorkspaceSummary): string {
  return workspace.repositoryFullName ?? '—';
}

export default function WorkspacesPage() {
  const navigate = useNavigate();
  const workspaces = useWorkspaceStore(selectWorkspaceList);
  const hasLoaded = useWorkspaceStore((state) => state.hasLoaded);
  const isLoading = useWorkspaceStore((state) => state.isLoading);
  const error = useWorkspaceStore((state) => state.error);
  const searchQuery = useWorkspaceStore((state) => state.searchQuery);
  const lifecycleFilter = useWorkspaceStore((state) => state.lifecycleFilter);
  const totalCount = useWorkspaceStore((state) => state.workspaceOrder.length);
  const [isFolderDialogOpen, setIsFolderDialogOpen] = useState(false);
  const [isRepoDialogOpen, setIsRepoDialogOpen] = useState(false);

  useEffect(() => {
    void loadWorkspaces();
    const unsubscribe = subscribeWorkspaceEvents();
    return unsubscribe;
  }, []);

  const isFiltered = searchQuery.trim().length > 0 || lifecycleFilter !== 'all';

  const clearFilters = () => {
    setWorkspaceSearchQuery('');
    setLifecycleFilter('all');
  };

  const openWorkspaceRow = (workspace: WorkspaceSummary) => {
    navigate(`/workspaces/${encodeURIComponent(workspace.id)}`);
  };

  const handleOpened = (workspace: WorkspaceSummary) => {
    setIsFolderDialogOpen(false);
    setIsRepoDialogOpen(false);
    navigate(`/workspaces/${encodeURIComponent(workspace.id)}`);
  };

  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-muted px-4">
        <h1 className="m-0 text-body-medium font-medium text-default">Workspaces</h1>
        <div className="min-w-0 flex-1" />
        <button
          type="button"
          onClick={() => setIsFolderDialogOpen(true)}
          className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-small border border-muted px-2.5 text-body-ui text-default hover:bg-control-transparent-hover"
        >
          <WorkspaceIcon name="workspace" size={14} />
          Open folder
        </button>
        <button
          type="button"
          onClick={() => setIsRepoDialogOpen(true)}
          className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-small border border-muted px-2.5 text-body-ui text-default hover:bg-control-transparent-hover"
        >
          <WorkspaceIcon name="repo" size={14} />
          Open GitHub repository
        </button>
        <Link
          to="/new"
          className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-small border border-muted px-2.5 text-body-ui text-default hover:bg-control-transparent-hover"
        >
          <WorkspaceIcon name="add" size={14} />
          New
        </Link>
      </div>

      <div className="mx-3 mt-3 mb-1 rounded-medium border border-muted bg-muted px-2 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-52">
            <WorkspaceIcon name="search" size={12} className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setWorkspaceSearchQuery(event.target.value)}
              aria-label={WORKSPACE_SEARCH_SESSIONS_LABEL}
              placeholder={WORKSPACE_SEARCH_SESSIONS_PLACEHOLDER}
              autoComplete="off"
              spellCheck={false}
              className="h-7 w-full rounded-small border border-muted bg-control-transparent-rest pr-2 pl-6 text-body-ui text-default outline-none placeholder:text-control-placeholder"
            />
          </div>
          <label className="inline-flex items-center gap-1.5 text-body-small text-muted">
            Status
            <select
              value={lifecycleFilter}
              onChange={(event) => setLifecycleFilter(event.target.value as 'all' | 'active' | 'archived')}
              className="h-7 rounded-small border border-muted bg-control-transparent-rest px-1.5 text-body-ui text-default outline-none"
            >
              <option value="all">All</option>
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </select>
          </label>
          {isFiltered ? (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex h-7 items-center rounded-small px-2 text-body-small text-muted hover:bg-control-transparent-hover hover:text-default"
            >
              Clear
            </button>
          ) : null}
        </div>
      </div>

      {error ? (
        <p className="px-4 py-2 text-body-small text-danger" role="alert">
          {error}
        </p>
      ) : null}

      <div className="relative min-h-0 flex-1">
        <section aria-label="Sessions table" tabIndex={0} className="h-full overflow-auto outline-none">
          {!hasLoaded && isLoading ? (
            <div className="flex h-full items-center justify-center py-12 text-body-ui text-muted">{WORKSPACE_SESSIONS_LOADING_TEXT}</div>
          ) : workspaces.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 py-12 text-center">
              <WorkspaceIcon name="workspace" size={24} className="text-muted" />
              {totalCount === 0 && !isFiltered ? (
                <>
                  <div className="text-body-medium font-medium text-default">{WORKSPACE_SESSIONS_EMPTY_TITLE}</div>
                  <div className="max-w-sm text-body-small text-muted">{WORKSPACE_SESSIONS_EMPTY_DESCRIPTION}</div>
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsFolderDialogOpen(true)}
                      className="inline-flex h-7 items-center gap-1.5 rounded-small border border-muted px-2.5 text-body-ui text-default hover:bg-control-transparent-hover"
                    >
                      <WorkspaceIcon name="workspace" size={14} />
                      Open folder
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsRepoDialogOpen(true)}
                      className="inline-flex h-7 items-center gap-1.5 rounded-small border border-muted px-2.5 text-body-ui text-default hover:bg-control-transparent-hover"
                    >
                      <WorkspaceIcon name="repo" size={14} />
                      Open GitHub repository
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="text-body-medium font-medium text-default">{WORKSPACE_SESSIONS_NO_RESULTS_TITLE}</div>
                  <div className="text-body-small text-muted">{WORKSPACE_SESSIONS_NO_RESULTS_DESCRIPTION}</div>
                  {isFiltered ? (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="mt-2 inline-flex h-7 items-center rounded-small border border-muted px-2.5 text-body-ui text-default hover:bg-control-transparent-hover"
                    >
                      {WORKSPACE_SESSIONS_SHOW_ALL_LABEL}
                    </button>
                  ) : null}
                </>
              )}
            </div>
          ) : (
            <div className="px-3 pb-20">
              <table className="w-full min-w-full border-collapse text-body-ui text-default">
                <thead>
                  <tr className="border-b border-muted text-left text-caption text-muted">
                    <th className="px-2 py-2 font-medium">Name</th>
                    <th className="px-2 py-2 font-medium">Repository</th>
                    <th className="px-2 py-2 font-medium">Branch</th>
                    <th className="px-2 py-2 font-medium">Status</th>
                    <th className="px-2 py-2 font-medium">Path</th>
                    <th className="px-2 py-2 font-medium">
                      <span className="sr-only">{WORKSPACE_SESSION_ACTIONS_LABEL}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {workspaces.map((workspace) => {
                    const archived = isArchivedWorkspace(workspace);
                    return (
                      <tr
                        key={workspace.id}
                        className="group border-b border-muted last:border-b-0 hover:bg-control-transparent-hover"
                        onDoubleClick={() => openWorkspaceRow(workspace)}
                      >
                        <td className="max-w-[280px] px-2 py-2">
                          <Link
                            to={`/workspaces/${encodeURIComponent(workspace.id)}`}
                            className="flex min-w-0 items-center gap-2 text-left text-body-ui text-default hover:underline"
                          >
                            <WorkspaceIcon name={workspace.isGit ? 'repo' : 'workspace'} size={14} className="shrink-0 text-muted" />
                            <span className="min-w-0 truncate">{workspaceDisplayName(workspace)}</span>
                            {workspace.pinned ? <span className="shrink-0 text-caption text-muted">Pinned</span> : null}
                          </Link>
                        </td>
                        <td className="max-w-[220px] px-2 py-2">
                          <span className="block truncate text-body-small text-muted">{repositoryLabel(workspace)}</span>
                        </td>
                        <td className="max-w-[180px] px-2 py-2">
                          <span className="block truncate font-mono text-body-small text-muted">{workspace.branch ?? '—'}</span>
                        </td>
                        <td className={`whitespace-nowrap px-2 py-2 ${statusTextClass(workspace)}`}>{statusText(workspace)}</td>
                        <td className="max-w-[320px] px-2 py-2">
                          <span className="block truncate font-mono text-body-small text-muted" title={workspace.path ?? workspace.displayPath}>
                            {workspace.path ?? workspace.displayPath}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-2 py-2 text-right">
                          <div className="inline-flex items-center gap-0.5">
                            <button
                              type="button"
                              aria-label="Open"
                              title="Open"
                              onClick={() => openWorkspaceRow(workspace)}
                              className="inline-flex size-6 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default"
                            >
                              <WorkspaceIcon name="chevron-right" size={14} />
                            </button>
                            <button
                              type="button"
                              aria-label={workspace.pinned ? 'Unpin' : 'Pin'}
                              title={workspace.pinned ? 'Unpin' : 'Pin'}
                              onClick={() => void setWorkspacePinned(workspace.id, !workspace.pinned)}
                              className="inline-flex h-6 items-center justify-center rounded-small px-1.5 text-caption text-muted hover:bg-control-transparent-hover hover:text-default"
                            >
                              {workspace.pinned ? 'Unpin' : 'Pin'}
                            </button>
                            {archived ? (
                              <button
                                type="button"
                                aria-label={WORKSPACE_RESTORE_LABEL}
                                title={WORKSPACE_RESTORE_LABEL}
                                onClick={() => void restoreWorkspace(workspace.id)}
                                className="inline-flex size-6 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default"
                              >
                                <WorkspaceIcon name="restore" size={14} />
                              </button>
                            ) : (
                              <button
                                type="button"
                                aria-label="Archive"
                                title="Archive"
                                onClick={() => void archiveWorkspace(workspace.id)}
                                className="inline-flex size-6 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default"
                              >
                                <WorkspaceIcon name="archive" size={14} />
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label="Delete"
                              title="Delete (files on disk are not deleted)"
                              onClick={() => void deleteWorkspace(workspace.id)}
                              className="inline-flex size-6 items-center justify-center rounded-small text-muted hover:bg-danger-muted hover:text-danger"
                            >
                              <WorkspaceIcon name="trash" size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <OpenFolderDialog open={isFolderDialogOpen} onClose={() => setIsFolderDialogOpen(false)} onOpened={handleOpened} />
      <OpenGithubRepoDialog open={isRepoDialogOpen} onClose={() => setIsRepoDialogOpen(false)} onOpened={handleOpened} />
    </div>
  );
}
