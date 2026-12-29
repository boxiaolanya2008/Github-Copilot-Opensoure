import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { matchesSearchQuery, recentItemRank, type SearchResult } from '@shared/domain/search';
import '@/features/search/search.css';
import { SearchResultRow } from '@/features/search/SearchResultRow';
import { SourceNotice, failedSourceLabels } from '@/features/search/SourceNotice';
import { openedAtLookup, recentItemsStore, useRecentItems } from '@/features/search/recentItemsStore';
import {
  emptySourceErrors,
  repositoriesToSearchResults,
  sessionsToSearchResults,
  workspacesToSearchResults,
} from '@/features/search/searchSources';
import { useRecentFeed } from '@/features/search/useRecentFeed';

type RecentFilter = 'all' | 'session' | 'workspace' | 'repository';

const RECENT_FILTERS: Array<{ id: RecentFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'session', label: 'Sessions' },
  { id: 'workspace', label: 'Projects' },
  { id: 'repository', label: 'Repositories' },
];

function RecentSkeleton() {
  return (
    <div className="search-skeleton" aria-busy="true" aria-label="Loading recent items">
      {Array.from({ length: 5 }).map((_, index) => (
        <div key={index} className="search-skeleton-row">
          <span className="search-skeleton-bar search-skeleton-bar--glyph" />
          <span className="search-skeleton-lines">
            <span className="search-skeleton-bar search-skeleton-bar--title" />
            <span className="search-skeleton-bar search-skeleton-bar--subtitle" />
          </span>
        </div>
      ))}
    </div>
  );
}

export default function RecentPage() {
  const { data, loading, reload } = useRecentFeed();
  const recentRecords = useRecentItems();
  const [activeFilter, setActiveFilter] = useState<RecentFilter>('all');
  const [query, setQuery] = useState('');

  const opened = useMemo(() => openedAtLookup(recentRecords), [recentRecords]);

  const entries = useMemo<SearchResult[]>(() => {
    if (!data) return [];
    return [
      ...sessionsToSearchResults(data.sessions),
      ...workspacesToSearchResults(data.workspaces),
      ...repositoriesToSearchResults(data.repositories),
    ].sort((a, b) => recentItemRank(b, opened.get(b.id)) - recentItemRank(a, opened.get(a.id)));
  }, [data, opened]);

  const queryFiltered = useMemo(
    () =>
      entries.filter((entry) =>
        matchesSearchQuery(query, [entry.title, entry.subtitle, entry.description, entry.status ?? '', ...entry.keywords]),
      ),
    [entries, query],
  );

  const counts = useMemo<Record<RecentFilter, number>>(() => {
    const next: Record<RecentFilter, number> = { all: queryFiltered.length, session: 0, workspace: 0, repository: 0 };
    for (const entry of queryFiltered) {
      if (entry.kind === 'session' || entry.kind === 'workspace' || entry.kind === 'repository') next[entry.kind] += 1;
    }
    return next;
  }, [queryFiltered]);

  const visibleEntries = activeFilter === 'all' ? queryFiltered : queryFiltered.filter((entry) => entry.kind === activeFilter);
  const errors = data?.errors ?? emptySourceErrors();
  const failedLabels = failedSourceLabels(errors);
  const allFailed =
    data !== null && data.errors.sessions !== null && data.errors.workspaces !== null && data.errors.repositories !== null;
  const failureDetails = Array.from(
    new Set([errors.sessions, errors.workspaces, errors.repositories].filter((value): value is string => Boolean(value))),
  );
  const initialLoading = loading && data === null;
  const hasActiveFilters = query.trim().length > 0 || activeFilter !== 'all';

  const clearFilters = () => {
    setQuery('');
    setActiveFilter('all');
  };

  const handleOpen = (result: SearchResult) => {
    recentItemsStore.recordOpen(result.kind, result.key);
  };

  return (
    <div className="recent-page">
      <header className="recent-header">
        <div className="recent-header-copy">
          <h1>Recent</h1>
          <p>Projects, sessions, and repositories you have been working in.</p>
        </div>
        <div className="recent-header-actions">
          <Link to="/search" className="search-button">
            Search all
          </Link>
          <button type="button" className="search-button" onClick={reload} disabled={loading}>
            Refresh
          </button>
        </div>
      </header>

      <div className="recent-toolbar">
        <div className="search-tabs" role="group" aria-label="Filter recent items by type">
          {RECENT_FILTERS.map((filter) => (
            <button
              key={filter.id}
              type="button"
              className="search-tab"
              aria-pressed={activeFilter === filter.id}
              onClick={() => setActiveFilter(filter.id)}
            >
              {filter.label}
              {data ? <span className="search-tab-count">{counts[filter.id]}</span> : null}
            </button>
          ))}
        </div>
        <input
          className="recent-filter-input"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Filter recent items…"
          aria-label="Filter recent items"
        />
      </div>

      {allFailed ? (
        <div className="search-error" role="alert">
          <span className="search-error-title">Could not load recent items</span>
          <span className="search-error-detail">{failureDetails.join(' · ')}</span>
          <button type="button" className="search-button" onClick={reload}>
            Try again
          </button>
        </div>
      ) : initialLoading ? (
        <RecentSkeleton />
      ) : (
        <>
          {data && failedLabels.length > 0 ? <SourceNotice errors={errors} onRetry={reload} /> : null}

          {entries.length === 0 ? (
            <div className="search-empty">
              <span className="search-empty-glyph" aria-hidden="true">
                ◷
              </span>
              <span className="search-empty-title">Nothing here yet</span>
              <span className="search-empty-description">
                Start a session or open a workspace, and the things you touch will show up here for quick access.
              </span>
              <div className="search-empty-actions">
                <Link to="/new" className="search-button search-button--primary">
                  Start a session
                </Link>
                <Link to="/workspaces" className="search-button">
                  Open workspaces
                </Link>
              </div>
            </div>
          ) : visibleEntries.length === 0 ? (
            <div className="search-empty">
              <span className="search-empty-glyph" aria-hidden="true">
                ⌕
              </span>
              <span className="search-empty-title">{hasActiveFilters ? 'No matching recent items' : 'Nothing in this category yet'}</span>
              <span className="search-empty-description">
                {query.trim()
                  ? `Nothing matches “${query.trim()}”. Try a different keyword or adjust the filter.`
                  : 'Try another category, or clear the filter to see everything.'}
              </span>
              <div className="search-empty-actions">
                <button type="button" className="search-button" onClick={clearFilters}>
                  Clear filters
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="recent-list-header">
                <span className="recent-list-title">
                  {queryFiltered.length} {queryFiltered.length === 1 ? 'item' : 'items'}
                </span>
                {recentRecords.length > 0 ? (
                  <button type="button" className="search-text-action" onClick={() => recentItemsStore.clear()}>
                    Clear history
                  </button>
                ) : null}
              </div>
              <ul className="search-results">
                {visibleEntries.map((entry) => (
                  <SearchResultRow key={entry.id} result={entry} query={query} onOpen={handleOpen} />
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </div>
  );
}
