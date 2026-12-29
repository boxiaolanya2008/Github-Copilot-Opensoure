import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import type { PullRequestDetail, PullRequestStateFilter, PullRequestSummary } from '@shared/domain/pullRequests';
import { cx, timeAgo } from '@/lib/utils';
import {
  CreatePullRequestDialog,
} from '@/features/pullRequests/CreatePullRequestDialog';
import { PullRequestChecksPill, PullRequestDiffStat, PullRequestReviewBadge, PullRequestStateBadge } from '@/features/pullRequests/PullRequestStatus';
import { resolvePullRequestsBasePath } from '@/features/pullRequests/pullRequestsApi';
import { usePullRequestList } from '@/features/pullRequests/usePullRequests';
import type { PullRequestsListParams } from '@shared/domain/pullRequests';
import '@/features/pullRequests/pullRequests.css';

const STATE_TABS: Array<{ value: PullRequestStateFilter; label: string }> = [
  { value: 'open', label: 'Open' },
  { value: 'draft', label: 'Draft' },
  { value: 'closed', label: 'Closed' },
  { value: 'merged', label: 'Merged' },
  { value: 'all', label: 'All' },
];

const SKELETON_ROWS = [0, 1, 2];

function PullRequestListItem({
  pullRequest,
  basePath,
  showRepository,
}: {
  pullRequest: PullRequestSummary;
  basePath: string;
  showRepository: boolean;
}) {
  return (
    <article className="ui-card ui-card--interactive pr-list-item">
      <PullRequestStateBadge state={pullRequest.state} draft={pullRequest.draft} />
      <div className="pr-list-item__main">
        <Link className="pr-list-title" to={`${basePath}/${pullRequest.number}`}>
          {pullRequest.title}
        </Link>
        <div className="pr-list-meta">
          <span>#{pullRequest.number}</span>
          {showRepository && <span>{pullRequest.repository.fullName}</span>}
          <span>opened by {pullRequest.author}</span>
          <span className="pr-branch">
            {pullRequest.headRef} → {pullRequest.baseRef}
          </span>
          <span>updated {timeAgo(pullRequest.updatedAt)}</span>
        </div>
      </div>
      <div className="pr-list-item__side">
        <PullRequestChecksPill summary={pullRequest.checkSummary} />
        <PullRequestReviewBadge decision={pullRequest.reviewDecision} />
        <PullRequestDiffStat additions={pullRequest.additions} deletions={pullRequest.deletions} />
        <span className="pr-list-stat">
          {pullRequest.commentCount} {pullRequest.commentCount === 1 ? 'comment' : 'comments'}
        </span>
      </div>
    </article>
  );
}

export default function PullsPage() {
  const params = useParams<{ owner?: string; repo?: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const repoScope = params.owner && params.repo ? `${params.owner}/${params.repo}` : undefined;
  const basePath = resolvePullRequestsBasePath(location.pathname);

  const [stateFilter, setStateFilter] = useState<PullRequestStateFilter>('open');
  const [authorFilter, setAuthorFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);

  useEffect(() => {
    setStateFilter('open');
    setAuthorFilter('');
    setSearchInput('');
    setSearchQuery('');
  }, [repoScope]);

  useEffect(() => {
    const timer = setTimeout(() => setSearchQuery(searchInput), 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const filters = useMemo<PullRequestsListParams>(
    () => ({
      repo: repoScope,
      state: stateFilter,
      author: authorFilter || undefined,
      search: searchQuery.trim() || undefined,
    }),
    [repoScope, stateFilter, authorFilter, searchQuery],
  );

  const { loading, error, result, reload } = usePullRequestList(filters);

  const authorOptions = useMemo(() => {
    const list = result?.authors ?? [];
    if (authorFilter && !list.includes(authorFilter)) return [...list, authorFilter];
    return list;
  }, [result?.authors, authorFilter]);

  const hasActiveFilters = stateFilter !== 'open' || authorFilter !== '' || searchInput.trim() !== '';
  const items = result?.items ?? [];

  const clearFilters = () => {
    setStateFilter('open');
    setAuthorFilter('');
    setSearchInput('');
    setSearchQuery('');
  };

  const handleCreated = (created: PullRequestDetail) => {
    setDialogOpen(false);
    reload();
    const matchesScope =
      !repoScope ||
      created.repoId === repoScope ||
      created.repository.fullName.toLowerCase() === repoScope.toLowerCase();
    navigate(matchesScope ? `${basePath}/${created.number}` : `/pulls/${created.number}`);
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Pull requests</h1>
          <p className="page-subtitle">
            {repoScope ? `Pull requests in ${repoScope}` : 'Pull requests across all repositories'}
          </p>
        </div>
        <button type="button" className="ui-btn ui-btn--primary" onClick={() => setDialogOpen(true)}>
          New pull request
        </button>
      </div>

      <div className="pr-toolbar">
        <div className="ui-tabs pr-state-tabs" role="tablist" aria-label="Pull request state">
          {STATE_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={stateFilter === tab.value}
              className={cx('ui-tab', stateFilter === tab.value && 'is-active')}
              onClick={() => setStateFilter(tab.value)}
            >
              {tab.label}
              {result && <span className="pr-tab-count">{result.counts[tab.value]}</span>}
            </button>
          ))}
        </div>
        <div className="pr-toolbar-filters">
          <input
            className="ui-input pr-search-input"
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search pull requests…"
            aria-label="Search pull requests"
          />
          <select
            className="ui-select pr-author-select"
            value={authorFilter}
            onChange={(event) => setAuthorFilter(event.target.value)}
            aria-label="Filter by author"
          >
            <option value="">All authors</option>
            {authorOptions.map((author) => (
              <option key={author} value={author}>
                {author}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading && !result ? (
        <div className="pr-list" aria-busy="true" aria-label="Loading pull requests">
          {SKELETON_ROWS.map((row) => (
            <div className="ui-card pr-list-item" key={row}>
              <span className="ui-skeleton" style={{ width: 64, height: 20 }} />
              <div className="pr-list-item__main stack">
                <span className="ui-skeleton" style={{ width: '55%', height: 16 }} />
                <span className="ui-skeleton" style={{ width: '35%', height: 12 }} />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="ui-error" role="alert">
          <div>We couldn&apos;t load pull requests. {error}</div>
          <button type="button" className="ui-btn" onClick={reload}>
            Retry
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="ui-empty">
          <div>No matching pull requests.</div>
          <div className="subtle">
            {hasActiveFilters ? 'Try clearing the filters or creating a new pull request.' : 'Create a pull request to get started.'}
          </div>
          <div className="row">
            {hasActiveFilters && (
              <button type="button" className="ui-btn" onClick={clearFilters}>
                Clear filters
              </button>
            )}
            <button type="button" className="ui-btn ui-btn--primary" onClick={() => setDialogOpen(true)}>
              New pull request
            </button>
          </div>
        </div>
      ) : (
        <div className="pr-list" aria-busy={loading}>
          {items.map((pullRequest) => (
            <PullRequestListItem
              key={pullRequest.id}
              pullRequest={pullRequest}
              basePath={basePath}
              showRepository={!repoScope}
            />
          ))}
        </div>
      )}

      {dialogOpen && (
        <CreatePullRequestDialog
          repoScope={repoScope}
          defaultRepository="octocat/copilot-desktop"
          onClose={() => setDialogOpen(false)}
          onCreated={handleCreated}
        />
      )}
    </div>
  );
}
