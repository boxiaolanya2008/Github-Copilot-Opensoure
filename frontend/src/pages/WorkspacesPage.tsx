import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { isWorkspaceClosed } from '@shared/domain/workspaces';
import { WorkspaceStatusBadge } from '@/features/workspaces/WorkspaceStatusBadge';
import { formatDate, timeAgo } from '@/lib/utils';
import { rpcErrorMessage } from '@/lib/transport';
import {
  closeWorkspace,
  loadWorkspaces,
  openWorkspace,
  updateWorkspace,
  useWorkspaceStore,
} from '@/stores/workspaceStore';
import '@/features/workspaces/workspaces.css';

type WorkspaceFilter = 'all' | 'active' | 'closed';

const FILTERS: Array<{ id: WorkspaceFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'closed', label: 'Closed' },
];

export default function WorkspacesPage() {
  const navigate = useNavigate();
  const workspaces = useWorkspaceStore((state) => state.workspaces);
  const listLoading = useWorkspaceStore((state) => state.listLoading);
  const listLoaded = useWorkspaceStore((state) => state.listLoaded);
  const listError = useWorkspaceStore((state) => state.listError);
  const mutating = useWorkspaceStore((state) => state.mutating);
  const actionError = useWorkspaceStore((state) => state.actionError);

  const [repoInput, setRepoInput] = useState('');
  const [branchInput, setBranchInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [filter, setFilter] = useState<WorkspaceFilter>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    void loadWorkspaces().catch(() => undefined);
  }, []);

  const activeCount = useMemo(() => workspaces.filter((ws) => !isWorkspaceClosed(ws)).length, [workspaces]);
  const closedCount = workspaces.length - activeCount;

  const visibleWorkspaces = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return workspaces.filter((ws) => {
      const closed = isWorkspaceClosed(ws);
      if (filter === 'active' && closed) return false;
      if (filter === 'closed' && !closed) return false;
      if (!needle) return true;
      return (
        ws.name.toLowerCase().includes(needle) ||
        ws.branch.toLowerCase().includes(needle) ||
        ws.repositoryId.toLowerCase().includes(needle)
      );
    });
  }, [workspaces, filter, query]);

  const handleOpen = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const repoId = repoInput.trim();
    if (!repoId) {
      setFormError('Enter a repository id or owner/name to open a workspace.');
      return;
    }
    setFormError(null);
    try {
      const workspace = await openWorkspace({ repoId, branch: branchInput.trim() || undefined });
      setRepoInput('');
      setBranchInput('');
      navigate(`/workspaces/${workspace.id}`);
    } catch (error) {
      setFormError(rpcErrorMessage(error));
    }
  };

  const handleClose = async (id: string) => {
    try {
      await closeWorkspace(id);
    } catch {
      // actionError in the store carries the failure message.
    }
  };

  const handleReopen = async (id: string) => {
    try {
      await updateWorkspace(id, { status: 'ready' });
    } catch {
      // actionError in the store carries the failure message.
    }
  };

  const filterCount = (id: WorkspaceFilter): number => {
    if (id === 'all') return workspaces.length;
    if (id === 'active') return activeCount;
    return closedCount;
  };

  const showInitialLoading = listLoading && !listLoaded;
  const showListError = !listLoading && listError !== null && workspaces.length === 0;

  return (
    <div className="page ws-page">
      <header className="ws-page-header">
        <div className="ws-page-heading">
          <h1>Workspaces</h1>
          <p className="ws-page-subtitle">
            Open workspaces across your repositories, branches, and worktrees. Each workspace keeps its own tabs,
            right panel, and pull request overview.
          </p>
        </div>
        <button
          type="button"
          className="ui-btn"
          disabled={listLoading}
          onClick={() => void loadWorkspaces({ force: true }).catch(() => undefined)}
        >
          {listLoading ? 'Refreshing…' : 'Refresh'}
        </button>
      </header>

      <form className="ui-card ws-open-form" onSubmit={handleOpen}>
        <div className="ws-open-form-head">
          <h2>Open workspace</h2>
          <p className="ws-muted">Pick a repository and branch to create or resume a workspace.</p>
        </div>
        <div className="ws-open-form-row">
          <label className="ui-field ws-open-field">
            <span className="ui-field-label">Repository</span>
            <input
              className="ui-input"
              value={repoInput}
              onChange={(event) => setRepoInput(event.target.value)}
              placeholder="repo-1 or octocat/hello-world"
              autoComplete="off"
            />
          </label>
          <label className="ui-field ws-open-field">
            <span className="ui-field-label">Branch</span>
            <input
              className="ui-input"
              value={branchInput}
              onChange={(event) => setBranchInput(event.target.value)}
              placeholder="Default branch"
              autoComplete="off"
            />
          </label>
          <button type="submit" className="ui-btn ui-btn--primary ws-open-submit" disabled={mutating}>
            {mutating ? 'Opening…' : 'Open workspace'}
          </button>
        </div>
        {formError ? (
          <p className="ws-inline-error" role="alert">
            {formError}
          </p>
        ) : null}
      </form>

      <div className="ws-list-toolbar">
        <div className="ws-segment-group" role="tablist" aria-label="Filter workspaces">
          {FILTERS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={filter === entry.id}
              className={`ws-segment${filter === entry.id ? ' is-active' : ''}`}
              onClick={() => setFilter(entry.id)}
            >
              {entry.label} ({filterCount(entry.id)})
            </button>
          ))}
        </div>
        <input
          className="ui-input ws-search-input"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Filter by name, branch, or repository"
          aria-label="Filter workspaces"
        />
      </div>

      {actionError ? (
        <p className="ws-inline-error" role="alert">
          {actionError}
        </p>
      ) : null}

      {showInitialLoading ? (
        <div className="ws-list" aria-busy="true" aria-label="Loading workspaces">
          {[0, 1, 2].map((index) => (
            <div key={index} className="ui-card ws-card ws-card-skeleton">
              <div className="ui-skeleton ws-skeleton-title" />
              <div className="ui-skeleton ws-skeleton-line" />
              <div className="ui-skeleton ws-skeleton-line ws-skeleton-short" />
            </div>
          ))}
        </div>
      ) : showListError ? (
        <div className="ui-error" role="alert">
          <strong>Couldn&apos;t load workspaces.</strong>
          <span>{listError}</span>
          <button
            type="button"
            className="ui-btn ui-btn--sm"
            onClick={() => void loadWorkspaces({ force: true }).catch(() => undefined)}
          >
            Retry
          </button>
        </div>
      ) : workspaces.length === 0 ? (
        <div className="ui-empty">
          <strong>No workspaces yet</strong>
          <span>Open a workspace above to start working on a repository branch.</span>
        </div>
      ) : visibleWorkspaces.length === 0 ? (
        <div className="ui-empty">
          <strong>No workspaces match these filters.</strong>
          <button
            type="button"
            className="ui-btn ui-btn--sm"
            onClick={() => {
              setFilter('all');
              setQuery('');
            }}
          >
            Clear filters
          </button>
        </div>
      ) : (
        <ul className="ws-list">
          {visibleWorkspaces.map((workspace) => {
            const closed = isWorkspaceClosed(workspace);
            return (
              <li key={workspace.id} className={`ui-card ws-card${closed ? ' is-closed' : ''}`}>
                <div className="ws-card-main">
                  <div className="ws-card-title-row">
                    <Link to={`/workspaces/${workspace.id}`} className="ws-card-name">
                      {workspace.name}
                    </Link>
                    <WorkspaceStatusBadge status={workspace.status} />
                  </div>
                  <div className="ws-card-meta">
                    <span className="ws-meta-chip">
                      <span aria-hidden="true">⎇</span>
                      {workspace.branch}
                    </span>
                    <span className="ws-meta-chip">{workspace.repositoryId}</span>
                    <span className="ws-meta-path" title={workspace.path}>
                      {workspace.path}
                    </span>
                  </div>
                  <div className="ws-card-sub ws-muted">
                    Opened {formatDate(workspace.createdAt)} · {timeAgo(workspace.createdAt)}
                  </div>
                </div>
                <div className="ws-card-actions">
                  <Link to={`/workspaces/${workspace.id}`} className="ui-btn ui-btn--sm ui-btn--primary">
                    Open
                  </Link>
                  {closed ? (
                    <button
                      type="button"
                      className="ui-btn ui-btn--sm"
                      disabled={mutating}
                      onClick={() => void handleReopen(workspace.id)}
                    >
                      Reopen
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="ui-btn ui-btn--sm ui-btn--danger"
                      disabled={mutating}
                      onClick={() => void handleClose(workspace.id)}
                    >
                      Close
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
