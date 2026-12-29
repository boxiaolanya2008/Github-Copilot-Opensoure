import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  SEARCH_GROUP_LABELS,
  isGlobalSearchScope,
  type GlobalSearchResultItem,
  type GlobalSearchResultType,
  type GlobalSearchScope,
  type SearchAllResponse,
} from '@shared/domain/search';
import { SearchHighlight } from './SearchHighlight';
import { SearchResultsAnnouncer, countMessage } from './SearchResultsAnnouncer';
import { recentItemsStore, selectRecentEntries, useRecentItems } from './recentItemsStore';
import { emptySearchResponse, resolveRecentEntries, searchGlobal, type RecentSearchEntry } from './searchData';
import { useDebouncedValue } from './useDebouncedValue';
import {
  ChatIcon,
  CircleIcon,
  CloseIcon,
  FolderIcon,
  PullRequestIcon,
  RepoIcon,
  SearchIcon,
  TerminalIcon,
} from '@/features/home/icons';

const SEARCH_DEBOUNCE_MS = 200;

function resultIcon(type: GlobalSearchResultType) {
  switch (type) {
    case 'session':
      return <ChatIcon size={16} className="text-muted" />;
    case 'workspace':
      return <FolderIcon size={16} className="text-muted" />;
    case 'repository':
      return <RepoIcon size={16} className="text-muted" />;
    case 'pull-request':
      return <PullRequestIcon size={16} className="text-muted" />;
    case 'issue':
      return <CircleIcon size={16} className="text-muted" />;
    case 'code':
      return <TerminalIcon size={16} className="text-muted" />;
  }
}

function formatUpdatedAt(value: string | undefined): string {
  if (!value) return '';
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return '';
  const delta = Date.now() - timestamp;
  const minutes = Math.floor(delta / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString();
}

function recentTarget(item: GlobalSearchResultItem): { kind: 'workspace' | 'chat' | 'repository' | 'pull-request' | 'issue'; key: string } | null {
  const numberMatch = item.route?.match(/\/(\d+)(?:\?|$)/);
  if (item.type === 'session') return { kind: 'chat', key: item.id };
  if (item.type === 'workspace') return { kind: 'workspace', key: item.id };
  if (item.type === 'repository' && item.repo) return { kind: 'repository', key: item.repo };
  if (item.type === 'pull-request' && item.repo && numberMatch) {
    return { kind: 'pull-request', key: `${item.repo}#${numberMatch[1]}` };
  }
  if (item.type === 'issue' && item.repo && numberMatch) {
    return { kind: 'issue', key: `${item.repo}#${numberMatch[1]}` };
  }
  return null;
}

function recordSearchOpen(item: GlobalSearchResultItem): void {
  const target = recentTarget(item);
  if (target) recentItemsStore.getState().recordOpen(target.kind, target.key);
}

function ResultRow({ item, query }: { item: GlobalSearchResultItem; query: string }) {
  const updatedLabel = formatUpdatedAt(item.updatedAt);
  const content = (
    <>
      <span className="flex size-4 shrink-0 items-center justify-center">{resultIcon(item.type)}</span>
      <span className="min-w-0 flex-1 truncate">
        <span className="block truncate">
          <SearchHighlight text={item.title} query={query} />
        </span>
        {item.subtitle ? (
          <span className="block min-w-0 truncate text-caption text-muted">
            <SearchHighlight text={item.subtitle} query={query} />
          </span>
        ) : null}
      </span>
      {updatedLabel ? <span className="shrink-0 text-body-small text-muted">{updatedLabel}</span> : null}
    </>
  );
  const className =
    'flex min-h-8 w-full items-center gap-3 px-3 py-1.5 text-body-ui text-default hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default';
  if (item.route) {
    return (
      <Link to={item.route} onClick={() => recordSearchOpen(item)} className={className}>
        {content}
      </Link>
    );
  }
  if (item.url) {
    return (
      <a href={item.url} target="_blank" rel="noreferrer" onClick={() => recordSearchOpen(item)} className={className}>
        {content}
      </a>
    );
  }
  return <div className={className}>{content}</div>;
}

function RecentRow({ entry }: { entry: RecentSearchEntry }) {
  const kindIcon =
    entry.kind === 'chat' ? (
      <ChatIcon size={16} className="text-muted" />
    ) : entry.kind === 'workspace' ? (
      <FolderIcon size={16} className="text-muted" />
    ) : entry.kind === 'repository' ? (
      <RepoIcon size={16} className="text-muted" />
    ) : entry.kind === 'pull-request' ? (
      <PullRequestIcon size={16} className="text-muted" />
    ) : (
      <CircleIcon size={16} className="text-muted" />
    );
  const content = (
    <>
      <span className="flex size-4 shrink-0 items-center justify-center">{kindIcon}</span>
      <span className="min-w-0 flex-1 truncate">
        <span className="block truncate">{entry.title}</span>
        <span className="block truncate text-caption text-muted">{entry.subtitle}</span>
      </span>
      <span className="shrink-0 text-body-small text-muted">{formatUpdatedAt(new Date(entry.openedAt).toISOString())}</span>
    </>
  );
  const className =
    'flex min-h-8 w-full items-center gap-3 px-3 py-1.5 text-body-ui text-default hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default';
  if (entry.route) {
    return (
      <Link to={entry.route} className={className}>
        {content}
      </Link>
    );
  }
  return <div className={className}>{content}</div>;
}

export function SearchView() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryParam = searchParams.get('q') ?? '';
  const scopeParam = searchParams.get('scope');
  const scope: GlobalSearchScope = isGlobalSearchScope(scopeParam) ? scopeParam : 'all';
  const [inputValue, setInputValue] = useState(queryParam);
  const debouncedQuery = useDebouncedValue(queryParam.trim(), SEARCH_DEBOUNCE_MS);
  const [response, setResponse] = useState<SearchAllResponse>(() => emptySearchResponse(scope));
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const recentEntries = useRecentItems(selectRecentEntries);
  const [recentItems, setRecentItems] = useState<RecentSearchEntry[]>([]);
  const [recentLoading, setRecentLoading] = useState(true);

  useEffect(() => {
    setInputValue(queryParam);
  }, [queryParam]);

  useEffect(() => {
    if (!debouncedQuery) {
      setResponse(emptySearchResponse(scope));
      setSearchError(null);
      setSearching(false);
      return;
    }
    const controller = new AbortController();
    let cancelled = false;
    setSearching(true);
    setSearchError(null);
    searchGlobal(debouncedQuery, scope, controller.signal)
      .then((result) => {
        if (cancelled) return;
        setResponse(result);
      })
      .catch((error) => {
        if (cancelled) return;
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setSearchError(error instanceof Error ? error.message : String(error));
        setResponse(emptySearchResponse(scope));
      })
      .finally(() => {
        if (!cancelled) setSearching(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [debouncedQuery, scope]);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    if (recentEntries.length === 0) {
      setRecentItems([]);
      setRecentLoading(false);
      return;
    }
    setRecentLoading(true);
    resolveRecentEntries(recentEntries, controller.signal)
      .then((entries) => {
        if (!cancelled) setRecentItems(entries);
      })
      .catch(() => {
        if (!cancelled) setRecentItems([]);
      })
      .finally(() => {
        if (!cancelled) setRecentLoading(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [recentEntries]);

  const groups = response.groups;
  const totalResults = useMemo(
    () => groups.reduce((sum, group) => sum + group.results.length, 0),
    [groups],
  );
  const hasQuery = debouncedQuery.length > 0;
  const announcementMessage = hasQuery
    ? searching
      ? ''
      : totalResults > 0
        ? `${totalResults} results found for "${debouncedQuery}"`
        : `No results found for "${debouncedQuery}"`
    : countMessage(recentItems.length, 'recent item', 'recent items');

  const handleQueryChange = (value: string) => {
    setInputValue(value);
    const next = new URLSearchParams(searchParams);
    if (value) next.set('q', value);
    else next.delete('q');
    setSearchParams(next, { replace: true });
  };

  const showEmpty = hasQuery && !searching && !searchError && totalResults === 0;

  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      <div
        className="flex h-11 shrink-0 items-center gap-2 border-b border-muted pr-[var(--view-header-trailing-inset,12px)] pl-[var(--content-leading-inset)]"
        data-content-leading-inset=""
        data-tauri-drag-region="deep"
      >
        <h1 className="min-w-0 flex-1 truncate text-body-medium text-default">Search</h1>
        <div className="flex-1 h-full min-w-0" data-tauri-drag-region="true" />
      </div>
      <div className="px-3 pt-3 pb-1">
        <div className="relative flex h-9 items-center rounded-medium border border-default bg-default pl-3">
          <SearchIcon size={14} className="shrink-0 text-muted" />
          <input
            type="text"
            value={inputValue}
            onChange={(event) => handleQueryChange(event.target.value)}
            placeholder="Search or paste a URL…"
            aria-label="Search or paste a URL"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            className="h-full min-w-0 flex-1 bg-transparent px-2 text-body-ui text-default outline-none placeholder:text-control-placeholder"
          />
          {inputValue ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => handleQueryChange('')}
              className="mr-2 inline-flex size-6 shrink-0 items-center justify-center rounded-full text-muted hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
            >
              <CloseIcon size={14} />
            </button>
          ) : null}
        </div>
      </div>
      <SearchResultsAnnouncer
        active={hasQuery}
        interactionKey={debouncedQuery}
        message={announcementMessage}
        query={inputValue}
        ready={!searching && !recentLoading}
        testId="search-results-announcement"
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden px-1 py-2">
        {hasQuery ? (
          <>
            {searchError ? (
              <p className="mx-3 mb-2 rounded-medium border border-subtle px-3 py-2 text-body-small text-danger" role="alert">
                Search failed: {searchError}
              </p>
            ) : null}
            {response && !response.githubConnected && response.errors.length === 0 ? (
              <p className="mx-3 mb-2 rounded-medium border border-subtle px-3 py-2 text-body-small text-muted">
                Sign in to GitHub to search repositories, issues, pull requests, and code.{' '}
                <Link to="/settings" className="text-accent hover:underline">
                  Connect your GitHub account
                </Link>
              </p>
            ) : null}
            {response.errors.length > 0 ? (
              <div className="mx-3 mb-2 rounded-medium border border-subtle px-3 py-2 text-body-small text-danger">
                {response.errors.map((message) => (
                  <p key={message}>{message}</p>
                ))}
              </div>
            ) : null}
            {searching && totalResults === 0 ? (
              <div className="px-4 py-15 text-center">
                <p className="text-body-ui text-muted">Searching…</p>
              </div>
            ) : showEmpty ? (
              <div className="px-4 py-15 text-center">
                <p className="text-body-ui font-semibold text-default">No results found</p>
                <p className="mt-1 text-body-small text-muted">Try a different search term.</p>
              </div>
            ) : (
              groups.map((group) => (
                <section key={group.type} aria-label={group.label} className="mb-2">
                  <div className="px-3 py-1.5 text-body-ui text-muted">{group.label}</div>
                  {group.results.map((item) => (
                    <ResultRow key={item.id} item={item} query={debouncedQuery} />
                  ))}
                </section>
              ))
            )}
          </>
        ) : (
          <section aria-label={SEARCH_GROUP_LABELS.recent}>
            <div className="px-3 py-1.5 text-body-ui text-muted">{SEARCH_GROUP_LABELS.recent}</div>
            {recentItems.length === 0 ? (
              <div className="px-4 py-15 text-center">
                <p className="text-body-ui font-semibold text-default">
                  {recentLoading ? 'Loading recent items…' : 'No recent items yet'}
                </p>
                {!recentLoading ? (
                  <p className="mt-1 text-body-small text-muted">Items you open will appear here.</p>
                ) : null}
              </div>
            ) : (
              recentItems.map((entry) => <RecentRow key={entry.id} entry={entry} />)
            )}
          </section>
        )}
      </div>
    </div>
  );
}

export default SearchView;
