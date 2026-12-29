import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  filterAndRankSearchResults,
  formatResultCountBadge,
  formatSearchResultCount,
  groupSearchResults,
  recentItemId,
  recentItemRank,
  SEARCH_KIND_ORDER,
  sortRecentItemRecords,
  tokenizeSearchQuery,
  type SearchEntityKind,
  type SearchResult,
} from '@shared/domain/search';
import '@/features/search/search.css';
import { SearchResultRow } from '@/features/search/SearchResultRow';
import { SearchResultsAnnouncer } from '@/features/search/SearchResultsAnnouncer';
import { SourceNotice } from '@/features/search/SourceNotice';
import { openedAtLookup, recentItemsStore, useRecentItems } from '@/features/search/recentItemsStore';
import { buildSearchResults, emptySourceErrors } from '@/features/search/searchSources';
import { useSearchFeed } from '@/features/search/useSearchFeed';

type SearchTab = 'all' | SearchEntityKind;

const KIND_PLURALS: Record<SearchEntityKind, string> = {
  session: 'Sessions',
  workspace: 'Projects',
  repository: 'Repositories',
  'pull-request': 'Pull requests',
  issue: 'Issues',
};

const SEARCH_TABS: Array<{ id: SearchTab; label: string }> = [
  { id: 'all', label: 'All' },
  ...SEARCH_KIND_ORDER.map((kind) => ({ id: kind, label: KIND_PLURALS[kind] })),
];

const RECENT_RESULT_LIMIT = 18;

function SearchSkeleton() {
  return (
    <div className="search-skeleton" aria-busy="true" aria-label="Loading search index">
      {Array.from({ length: 6 }).map((_, index) => (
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

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryParam = searchParams.get('q') ?? '';
  const [inputValue, setInputValue] = useState(queryParam);
  const [activeTab, setActiveTab] = useState<SearchTab>('all');
  const inputRef = useRef<HTMLInputElement>(null);
  const recentRecords = useRecentItems();
  const { data, loading, reload } = useSearchFeed();

  useEffect(() => {
    setInputValue(queryParam);
  }, [queryParam]);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
        return;
      }
      event.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const updateQuery = (value: string) => {
    setInputValue(value);
    const next = new URLSearchParams(searchParams);
    if (value) next.set('q', value);
    else next.delete('q');
    setSearchParams(next, { replace: true });
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = queryParam.trim();
    if (trimmed) recentItemsStore.recordOpen('search', trimmed);
  };

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape' && inputValue) {
      event.preventDefault();
      updateQuery('');
    }
  };

  const handleOpenResult = (result: SearchResult) => {
    recentItemsStore.recordOpen(result.kind, result.key);
  };

  const allResults = useMemo(() => (data ? buildSearchResults(data) : []), [data]);
  const hasQuery = tokenizeSearchQuery(queryParam).length > 0;
  const opened = useMemo(() => openedAtLookup(recentRecords), [recentRecords]);

  const queryResults = useMemo(
    () => (hasQuery ? filterAndRankSearchResults(allResults, queryParam) : []),
    [allResults, hasQuery, queryParam],
  );

  const recentResults = useMemo<SearchResult[]>(() => {
    if (hasQuery || !data) return [];
    const resultById = new Map(allResults.map((result) => [result.id, result]));
    const ordered: SearchResult[] = [];
    const seen = new Set<string>();
    for (const record of recentRecords) {
      if (record.kind === 'search') continue;
      const id = recentItemId(record.kind, record.key);
      const result = resultById.get(id);
      if (result && !seen.has(id)) {
        seen.add(id);
        ordered.push(result);
      }
    }
    const remaining = allResults
      .filter((result) => !seen.has(result.id))
      .sort((a, b) => recentItemRank(b, opened.get(b.id)) - recentItemRank(a, opened.get(a.id)));
    return [...ordered, ...remaining].slice(0, RECENT_RESULT_LIMIT);
  }, [allResults, data, hasQuery, opened, recentRecords]);

  const baseResults = hasQuery ? queryResults : recentResults;

  const kindCounts = useMemo<Record<SearchTab, number>>(() => {
    const counts: Record<SearchTab, number> = {
      all: baseResults.length,
      session: 0,
      workspace: 0,
      repository: 0,
      'pull-request': 0,
      issue: 0,
    };
    for (const result of baseResults) counts[result.kind] += 1;
    return counts;
  }, [baseResults]);

  const visibleResults = useMemo(
    () => (activeTab === 'all' ? baseResults : baseResults.filter((result) => result.kind === activeTab)),
    [activeTab, baseResults],
  );

  const groupedResults = useMemo(() => groupSearchResults(visibleResults), [visibleResults]);

  const recentSearches = useMemo(
    () =>
      sortRecentItemRecords(
        recentRecords.filter((record) => record.kind === 'search'),
        6,
      ).map((record) => record.key),
    [recentRecords],
  );

  const errors = data?.errors ?? emptySourceErrors();
  const failedDetails = Array.from(
    new Set(
      [errors.sessions, errors.workspaces, errors.repositories, errors.pullRequests, errors.issues].filter(
        (value): value is string => Boolean(value),
      ),
    ),
  );
  const allFailed =
    data !== null &&
    data.errors.sessions !== null &&
    data.errors.workspaces !== null &&
    data.errors.repositories !== null &&
    data.errors.pullRequests !== null &&
    data.errors.issues !== null;
  const initialLoading = loading && data === null;

  const announcerMessage = loading
    ? ''
    : hasQuery
      ? formatSearchResultCount(queryResults.length, queryParam)
      : 'Showing recent items';

  const trimmedQuery = queryParam.trim();

  return (
    <div className="search-page">
      <header className="search-header">
        <div className="search-header-copy">
          <h1>Search</h1>
          <p>Find sessions, repositories, pull requests, issues, and projects in one place.</p>
        </div>
        <div className="search-header-actions">
          <Link to="/recent" className="search-button">
            Recent
          </Link>
        </div>
      </header>

      <form className="search-box" role="search" onSubmit={handleSubmit}>
        <span className="search-box-glyph" aria-hidden="true">
          ⌕
        </span>
        <input
          ref={inputRef}
          className="search-box-input"
          type="search"
          value={inputValue}
          onChange={(event) => updateQuery(event.target.value)}
          onKeyDown={handleInputKeyDown}
          placeholder="Search sessions, repositories, pull requests, issues…"
          aria-label="Search Copilot"
          autoComplete="off"
          spellCheck={false}
        />
        {inputValue ? (
          <button type="button" className="search-box-clear" onClick={() => updateQuery('')} aria-label="Clear search">
            ×
          </button>
        ) : null}
      </form>

      <SearchResultsAnnouncer message={announcerMessage} active={!loading && data !== null} />

      {!hasQuery && recentSearches.length > 0 ? (
        <section className="search-recent-searches" aria-label="Recent searches">
          <div className="search-recent-searches-header">
            <h2>Recent searches</h2>
            <button type="button" className="search-text-action" onClick={() => recentItemsStore.clear('search')}>
              Clear
            </button>
          </div>
          <div className="search-chip-row">
            {recentSearches.map((term) => (
              <button key={term} type="button" className="search-chip" onClick={() => updateQuery(term)}>
                {term}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {allFailed ? (
        <div className="search-error" role="alert">
          <span className="search-error-title">Could not load search sources</span>
          <span className="search-error-detail">{failedDetails.join(' · ')}</span>
          <button type="button" className="search-button" onClick={reload}>
            Try again
          </button>
        </div>
      ) : initialLoading ? (
        <SearchSkeleton />
      ) : (
        <>
          {data && failedDetails.length > 0 ? <SourceNotice errors={errors} onRetry={reload} /> : null}

          <div className="search-toolbar">
            <div className="search-tabs" role="group" aria-label="Filter results by type">
              {SEARCH_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className="search-tab"
                  aria-pressed={activeTab === tab.id}
                  onClick={() => setActiveTab(tab.id)}
                >
                  {tab.label}
                  {data ? <span className="search-tab-count">{formatResultCountBadge(kindCounts[tab.id])}</span> : null}
                </button>
              ))}
            </div>
            <span className="search-summary">
              {hasQuery
                ? formatSearchResultCount(queryResults.length, queryParam)
                : `Showing ${recentResults.length} recent ${recentResults.length === 1 ? 'item' : 'items'}`}
            </span>
          </div>

          {hasQuery ? (
            queryResults.length === 0 ? (
              <div className="search-empty">
                <span className="search-empty-glyph" aria-hidden="true">
                  ⌕
                </span>
                <span className="search-empty-title">No results for “{trimmedQuery}”</span>
                <span className="search-empty-description">
                  Search looks in titles, descriptions, branches, labels, and authors. Try a broader keyword or a different
                  spelling.
                </span>
                <div className="search-empty-actions">
                  <button type="button" className="search-button" onClick={() => updateQuery('')}>
                    Clear search
                  </button>
                  <Link to="/recent" className="search-button search-button--ghost">
                    Browse recent
                  </Link>
                </div>
              </div>
            ) : visibleResults.length === 0 ? (
              <div className="search-empty">
                <span className="search-empty-glyph" aria-hidden="true">
                  ⌕
                </span>
                <span className="search-empty-title">
                  No {activeTab === 'all' ? 'results' : KIND_PLURALS[activeTab].toLowerCase()} for “{trimmedQuery}”
                </span>
                <span className="search-empty-description">
                  {queryResults.length} {queryResults.length === 1 ? 'result' : 'results'} matched in other types.
                </span>
                <div className="search-empty-actions">
                  <button type="button" className="search-button search-button--primary" onClick={() => setActiveTab('all')}>
                    Show all results
                  </button>
                  <button type="button" className="search-button" onClick={() => updateQuery('')}>
                    Clear search
                  </button>
                </div>
              </div>
            ) : (
              groupedResults.map((group) => (
                <section key={group.kind} className="search-group" aria-labelledby={`search-group-${group.kind}`}>
                  <h2 id={`search-group-${group.kind}`} className="search-group-title">
                    <span className="search-group-glyph" aria-hidden="true">
                      {group.glyph}
                    </span>
                    {KIND_PLURALS[group.kind]}
                    <span className="search-group-count">{group.items.length}</span>
                  </h2>
                  <ul className="search-results">
                    {group.items.map((result) => (
                      <SearchResultRow key={result.id} result={result} query={queryParam} onOpen={handleOpenResult} />
                    ))}
                  </ul>
                </section>
              ))
            )
          ) : recentResults.length === 0 ? (
            <div className="search-empty">
              <span className="search-empty-glyph" aria-hidden="true">
                ✦
              </span>
              <span className="search-empty-title">Nothing to show yet</span>
              <span className="search-empty-description">
                Start a session, open a workspace, or connect a repository. Things you touch will appear here for quick
                access, and you can search across everything you have.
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
          ) : visibleResults.length === 0 ? (
            <div className="search-empty">
              <span className="search-empty-glyph" aria-hidden="true">
                ⌕
              </span>
              <span className="search-empty-title">
                No {activeTab === 'all' ? 'items' : KIND_PLURALS[activeTab].toLowerCase()} yet
              </span>
              <span className="search-empty-description">Nothing in this category right now.</span>
              <div className="search-empty-actions">
                <button type="button" className="search-button" onClick={() => setActiveTab('all')}>
                  Show all
                </button>
              </div>
            </div>
          ) : (
            <section className="search-group" aria-labelledby="search-recent-results-title">
              <h2 id="search-recent-results-title" className="search-group-title">
                <span className="search-group-glyph" aria-hidden="true">
                  ◷
                </span>
                {activeTab === 'all' ? 'Recent items' : KIND_PLURALS[activeTab]}
                <span className="search-group-count">{visibleResults.length}</span>
              </h2>
              <ul className="search-results">
                {visibleResults.map((result) => (
                  <SearchResultRow key={result.id} result={result} onOpen={handleOpenResult} />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
