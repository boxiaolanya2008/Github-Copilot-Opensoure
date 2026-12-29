import { useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  WORKSPACE_SESSIONS_EMPTY_DESCRIPTION,
  WORKSPACE_SESSIONS_EMPTY_TITLE,
  WORKSPACE_TYPE_LABELS,
  formatWorkspaceBytes,
  isArchivedWorkspace,
  workspaceDisplayName,
  workspacePrBadgeLabel,
  type WorkspaceSummary,
} from '@shared/domain/workspaces';
import {
  archiveWorkspace,
  deleteWorkspace,
  loadDiskUsage,
  loadWorkspaces,
  restoreWorkspace,
  setLifecycleFilter,
  setWorkspacePinned,
  setWorkspaceSearchQuery,
  subscribeWorkspaceEvents,
  useWorkspaceStore,
  selectWorkspaceList,
} from '@/stores/workspaceStore';
import { WorkspaceIcon } from '@/features/workspaces/WorkspaceIcon';

function statusText(workspace: WorkspaceSummary): string {
  switch (workspace.lifecycleStatus) {
    case 'archived':
      return 'Archived';
    case 'failed':
      return 'Error';
    case 'loading':
      return 'Loading';
    case 'creating':
      return 'Creating';
    default:
      return workspace.needsInput ? 'Needs input' : workspace.unread ? 'Unread result' : 'Active';
  }
}

function statusTextClass(workspace: WorkspaceSummary): string {
  if (workspace.lifecycleStatus === 'archived') return 'text-muted';
  if (workspace.lifecycleStatus === 'failed') return 'text-danger';
  if (workspace.needsInput) return 'text-attention';
  if (workspace.unread) return 'text-accent';
  return 'text-success';
}

export default function WorkspacesPage() {
  const navigate = useNavigate();
  const workspaces = useWorkspaceStore(selectWorkspaceList);
  const hasLoaded = useWorkspaceStore((state) => state.hasLoaded);
  const isLoading = useWorkspaceStore((state) => state.isLoading);
  const error = useWorkspaceStore((state) => state.error);
  const searchQuery = useWorkspaceStore((state) => state.searchQuery);
  const lifecycleFilter = useWorkspaceStore((state) => state.lifecycleFilter);
  const diskUsage = useWorkspaceStore((state) => state.diskUsageByWorkspace);

  useEffect(() => {
    void loadWorkspaces();
    const unsubscribe = subscribeWorkspaceEvents();
    return unsubscribe;
  }, []);

  const ids = useMemo(() => workspaces.map((workspace) => workspace.id), [workspaces]);
  useEffect(() => {
    const missing = ids.filter((id) => !diskUsage[id]);
    if (missing.length > 0) void loadDiskUsage(missing);
  }, [ids, diskUsage]);

  const isFiltered = searchQuery.trim().length > 0 || lifecycleFilter !== 'all';

  const clearFilters = () => {
    setWorkspaceSearchQuery('');
    setLifecycleFilter('all');
  };

  const openWorkspaceRow = (workspace: WorkspaceSummary) => {
    navigate(`/workspaces/${encodeURIComponent(workspace.id)}`);
  };

  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-muted px-4">
        <h1 className="m-0 text-body-medium font-medium text-default">Sessions</h1>
        <div className="min-w-0 flex-1" />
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
          <div className="relative w-40">
            <WorkspaceIcon name="search" size={12} className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setWorkspaceSearchQuery(event.target.value)}
              aria-label="Search sessions"
              placeholder="Search…"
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

      {error ? <p className="px-4 py-2 text-danger">{error}</p> : null}

      <div className="relative min-h-0 flex-1">
        <section
          aria-label="Sessions table"
          tabIndex={0}
          className="h-full overflow-auto outline-none"
        >
          {!hasLoaded && isLoading ? (
            <div className="flex h-full items-center justify-center py-12 text-body-ui text-muted">Loading sessions…</div>
          ) : workspaces.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-1.5 py-12 text-center">
              <WorkspaceIcon name="workspace" size={24} className="text-muted" />
              <div className="text-body-medium font-medium text-default">
                {isFiltered ? 'No sessions found' : WORKSPACE_SESSIONS_EMPTY_TITLE}
              </div>
              <div className="text-body-small text-muted">
                {isFiltered ? 'Try a different search or adjust your filters.' : WORKSPACE_SESSIONS_EMPTY_DESCRIPTION}
              </div>
              {isFiltered ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-2 inline-flex h-7 items-center rounded-small border border-muted px-2.5 text-body-ui text-default hover:bg-control-transparent-hover"
                >
                  Show all sessions
                </button>
              ) : null}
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
                    <th className="px-2 py-2 font-medium">Pinned</th>
                    <th className="px-2 py-2 font-medium">Environment</th>
                    <th className="px-2 py-2 font-medium">Path</th>
                    <th className="px-2 py-2 text-right font-medium">Files (Disk)</th>
                    <th className="px-2 py-2 text-right font-medium">Chat (Disk)</th>
                    <th className="px-2 py-2 font-medium">
                      <span className="sr-only">Session actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {workspaces.map((workspace) => {
                    const archived = isArchivedWorkspace(workspace);
                    const usage = diskUsage[workspace.id];
                    const prBadge = workspacePrBadgeLabel(workspace);
                    return (
                      <tr
                        key={workspace.id}
                        className="group border-b border-muted last:border-b-0 hover:bg-control-transparent-hover"
                        onDoubleClick={() => openWorkspaceRow(workspace)}
                      >
                        <td className="max-w-[260px] px-2 py-2">
                          <Link
                            to={`/workspaces/${encodeURIComponent(workspace.id)}`}
                            className="flex min-w-0 items-center gap-2 text-left text-body-ui text-default hover:underline"
                          >
                            <WorkspaceIcon name="workspace" size={14} className="shrink-0 text-muted" />
                            <span className="min-w-0 truncate">{workspaceDisplayName(workspace)}</span>
                            {prBadge ? <span className="shrink-0 text-body-small text-muted">{prBadge}</span> : null}
                          </Link>
                        </td>
                        <td className="max-w-[200px] px-2 py-2">
                          <span className="block truncate text-muted">{workspace.repositoryFullName ?? '—'}</span>
                        </td>
                        <td className="max-w-[180px] px-2 py-2">
                          <span className="block truncate font-mono text-body-small text-muted">{workspace.branch ?? '—'}</span>
                        </td>
                        <td className={`whitespace-nowrap px-2 py-2 ${statusTextClass(workspace)}`}>{statusText(workspace)}</td>
                        <td className="px-2 py-2 text-muted">{workspace.pinned ? 'Yes' : 'No'}</td>
                        <td className="px-2 py-2 text-muted">{WORKSPACE_TYPE_LABELS[workspace.workspaceType]}</td>
                        <td className="max-w-[240px] px-2 py-2">
                          <span className="block truncate text-body-small text-muted">{workspace.displayPath}</span>
                        </td>
                        <td className="whitespace-nowrap px-2 py-2 text-right text-caption tabular-nums text-muted">
                          {usage ? formatWorkspaceBytes(usage.filesBytes) : workspace.worktreeMissing ? '—' : 'Calculating...'}
                        </td>
                        <td className="whitespace-nowrap px-2 py-2 text-right text-caption tabular-nums text-muted">
                          {usage ? formatWorkspaceBytes(usage.chatBytes) : 'Calculating...'}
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
                              className="inline-flex size-6 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default"
                            >
                              <WorkspaceIcon name="archive" size={14} />
                            </button>
                            {archived ? (
                              <>
                                <button
                                  type="button"
                                  aria-label="Restore"
                                  title="Restore"
                                  onClick={() => void restoreWorkspace(workspace.id)}
                                  className="inline-flex size-6 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default"
                                >
                                  <WorkspaceIcon name="restore" size={14} />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Delete"
                                  title="Delete"
                                  onClick={() => void deleteWorkspace(workspace.id)}
                                  className="inline-flex size-6 items-center justify-center rounded-small text-muted hover:bg-danger-muted hover:text-danger"
                                >
                                  <WorkspaceIcon name="trash" size={14} />
                                </button>
                              </>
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
    </div>
  );
}
