import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { subscribe } from '@/lib/transport';
import { WORK_ITEM_EVENTS, type Issue } from '@shared/domain/workItems';
import { CreateIssueDialog } from '../features/workItems/CreateIssueDialog';
import { IssueFilters } from '../features/workItems/IssueFilters';
import { IssueRow } from '../features/workItems/IssueRow';
import {
  loadIssues,
  refreshActiveIssues,
  resetIssueFilters,
  setIssueFilter,
  useIssueListState,
} from '../features/workItems/issueStore';
import '../features/workItems/workItems.css';

function IssueListSkeleton() {
  return (
    <div className="wi-skeleton-list" aria-hidden="true">
      {[0, 1, 2, 3].map((row) => (
        <div key={row} className="wi-skeleton-row">
          <span className="ui-skeleton wi-skeleton-badge" />
          <div className="wi-skeleton-lines">
            <span className="ui-skeleton wi-skeleton-title" />
            <span className="ui-skeleton wi-skeleton-meta" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function IssuesPage() {
  const navigate = useNavigate();
  const routeParams = useParams<{ owner?: string; repo?: string }>();
  const scopeRepo = routeParams.owner && routeParams.repo ? `${routeParams.owner}/${routeParams.repo}` : undefined;

  const filters = useIssueListState((state) => state.filters);
  const result = useIssueListState((state) => state.result);
  const loading = useIssueListState((state) => state.loading);
  const error = useIssueListState((state) => state.error);
  const [dialogOpen, setDialogOpen] = useState(false);

  useEffect(() => {
    void loadIssues(scopeRepo);
  }, [scopeRepo]);

  useEffect(() => subscribe(WORK_ITEM_EVENTS.issuesChanged, () => refreshActiveIssues()), []);

  const detailPath = (issue: Issue) =>
    scopeRepo ? `/${issue.repoId}/issues/${issue.number}` : `/issues/${issue.number}?repo=${encodeURIComponent(issue.repoId)}`;

  const repositories = scopeRepo
    ? [{ id: scopeRepo, openCount: result?.repositories.find((repo) => repo.id === scopeRepo)?.openCount ?? 0, totalCount: result?.repositories.find((repo) => repo.id === scopeRepo)?.totalCount ?? 0 }]
    : (result?.repositories ?? []);
  const labels = result?.labels ?? [];
  const items = result?.items ?? [];

  const handleCreated = (issue: Issue, options: { keepOpen: boolean }) => {
    refreshActiveIssues();
    if (!options.keepOpen) navigate(detailPath(issue));
  };

  const hasFilters =
    filters.state !== 'open' || filters.label !== '' || filters.search !== '' || (!scopeRepo && filters.repo !== '');

  return (
    <div className="page wi-page">
      <header className="page-header">
        <div>
          <h1>Issues</h1>
          <p className="page-subtitle">
            {scopeRepo ? `Issues in ${scopeRepo}` : 'Track bugs, enhancements and tasks across your repositories.'}
          </p>
        </div>
        <button type="button" className="ui-btn ui-btn--primary" onClick={() => setDialogOpen(true)}>
          New issue
        </button>
      </header>

      <IssueFilters
        filters={filters}
        repositories={repositories}
        labels={labels}
        scopeRepo={scopeRepo}
        onChange={(patch) => setIssueFilter(patch, scopeRepo)}
        onReset={() => resetIssueFilters(scopeRepo)}
      />

      {loading && result && (
        <div className="wi-refreshing" role="status">
          <span className="ui-spinner" aria-hidden="true" /> Refreshing issues…
        </div>
      )}

      {error && (
        <div className="ui-banner ui-banner--danger wi-inline-error" role="alert">
          <span>Could not load issues. {error}</span>
          <button type="button" className="ui-btn ui-btn--sm" onClick={() => refreshActiveIssues()}>
            Retry
          </button>
        </div>
      )}

      {loading && !result && <IssueListSkeleton />}

      {!loading && !result && error && (
        <div className="ui-error">
          <strong>Issues are unavailable</strong>
          <span>{error}</span>
          <button type="button" className="ui-btn" onClick={() => refreshActiveIssues()}>
            Retry
          </button>
        </div>
      )}

      {result && items.length === 0 && !loading && (
        <div className="ui-empty">
          <strong>{hasFilters ? 'No issues match these filters' : 'No issues yet'}</strong>
          <span>
            {hasFilters
              ? 'Try a different state, label or search term.'
              : scopeRepo
                ? 'Create the first issue in this repository.'
                : 'Create an issue to start tracking work.'}
          </span>
          <div className="row">
            {hasFilters && (
              <button type="button" className="ui-btn" onClick={() => resetIssueFilters(scopeRepo)}>
                Reset filters
              </button>
            )}
            <button type="button" className="ui-btn ui-btn--primary" onClick={() => setDialogOpen(true)}>
              New issue
            </button>
          </div>
        </div>
      )}

      {result && items.length > 0 && (
        <>
          <div className="wi-list-summary muted">
            {items.length} {items.length === 1 ? 'issue' : 'issues'} · {filters.state === 'all' ? 'all states' : filters.state}
          </div>
          <ul className="wi-list" aria-label="Issues">
            {items.map((issue) => (
              <IssueRow key={issue.id} issue={issue} detailPath={detailPath(issue)} />
            ))}
          </ul>
        </>
      )}

      <CreateIssueDialog
        open={dialogOpen}
        repositories={repositories}
        defaultRepo={scopeRepo}
        onClose={() => setDialogOpen(false)}
        onCreated={handleCreated}
      />
    </div>
  );
}
