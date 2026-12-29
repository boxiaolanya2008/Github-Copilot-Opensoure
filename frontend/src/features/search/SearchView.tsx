import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  SEARCH_GROUP_LABELS,
  buildSearchGroups,
  countSearchResults,
  type RecentItemEntry,
  type SearchGroup,
  type SearchGroupId,
  type SearchableItem,
} from '@shared/domain/search';
import { SearchHighlight } from './SearchHighlight';
import { SearchResultsAnnouncer, countMessage } from './SearchResultsAnnouncer';
import { selectRecentEntries, useRecentItems } from './recentItemsStore';
import { EMPTY_SOURCES, fetchSearchSources, sourcesToSearchableItems, type SearchSources } from './searchData';
import { useDebouncedValue } from './useDebouncedValue';
import {
  ChatIcon,
  CircleIcon,
  CloseIcon,
  FolderIcon,
  PullRequestIcon,
  RepoIcon,
  SearchIcon,
} from '@/features/home/icons';

function groupIcon(group: SearchGroupId) {
  switch (group) {
    case 'sessions':
      return <ChatIcon size={16} className="text-muted" />;
    case 'repositories':
      return <RepoIcon size={16} className="text-muted" />;
    case 'pull-requests':
      return <PullRequestIcon size={16} className="text-muted" />;
    case 'issues':
      return <CircleIcon size={16} className="text-muted" />;
    default:
      return <FolderIcon size={16} className="text-muted" />;
  }
}

function resolveRecentEntry(entry: RecentItemEntry, sources: SearchSources, items: SearchableItem[]): SearchableItem {
  const match = items.find((item) => item.kind === entry.kind && item.id.endsWith(`:${entry.key}`));
  if (match) return match;
  if (entry.kind === 'workspace' || entry.kind === 'chat') {
    const session = sources.sessions.find((row) => row.id === entry.key);
    if (session) {
      return {
        id: `recent:${session.kind}:${session.id}`,
        kind: session.kind,
        group: 'sessions',
        title: session.name,
        subtitle: session.projectName || undefined,
        href: session.href,
        updatedAtMs: entry.openedAt,
        keywords: [],
      };
    }
    return {
      id: `recent:${entry.kind}:${entry.key}`,
      kind: entry.kind,
      group: 'sessions',
      title: entry.key,
      href: entry.kind === 'chat' ? `/chats/${entry.key}` : `/workspaces/${entry.key}`,
      updatedAtMs: entry.openedAt,
      keywords: [],
    };
  }
  if (entry.kind === 'repository') {
    const repository = sources.repositories.find((row) => row.id === entry.key);
    return {
      id: `recent:repository:${entry.key}`,
      kind: 'repository',
      group: 'repositories',
      title: repository ? (repository.owner ? `${repository.owner}/${repository.repo}` : repository.name) : entry.key,
      href: repository?.href ?? `/repositories/${entry.key}`,
      updatedAtMs: entry.openedAt,
      keywords: [],
    };
  }
  if (entry.kind === 'pull-request') {
    const pull = sources.pullRequests.find((row) => row.id === entry.key);
    return {
      id: `recent:pull-request:${entry.key}`,
      kind: 'pull-request',
      group: 'pull-requests',
      title: pull?.title ?? entry.key,
      subtitle: pull?.repositoryName || undefined,
      href: pull?.href ?? `/pulls/${entry.key}`,
      updatedAtMs: entry.openedAt,
      keywords: [],
    };
  }
  const issue = sources.issues.find((row) => row.id === entry.key);
  return {
    id: `recent:issue:${entry.key}`,
    kind: 'issue',
    group: 'issues',
    title: issue?.title ?? entry.key,
    subtitle: issue?.repositoryName || undefined,
    href: issue?.href ?? `/issues/${entry.key}`,
    updatedAtMs: entry.openedAt,
    keywords: [],
  };
}

function ResultRow({ item, query }: { item: SearchableItem; query: string }) {
  return (
    <Link
      to={item.href}
      className="flex min-h-8 items-center gap-3 px-3 py-1.5 text-body-ui text-default hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
    >
      <span className="flex size-4 shrink-0 items-center justify-center">{groupIcon(item.group)}</span>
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
      {item.description ? (
        <span className="shrink-0 text-body-small text-muted">
          <SearchHighlight text={item.description} query={query} />
        </span>
      ) : null}
    </Link>
  );
}

export function SearchView() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryParam = searchParams.get('q') ?? '';
  const [inputValue, setInputValue] = useState(queryParam);
  const debouncedQuery = useDebouncedValue(queryParam, 150);
  const [sources, setSources] = useState<SearchSources>(EMPTY_SOURCES);
  const [loading, setLoading] = useState(true);
  const recentEntries = useRecentItems(selectRecentEntries);

  useEffect(() => {
    setInputValue(queryParam);
  }, [queryParam]);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    fetchSearchSources(controller.signal)
      .then((result) => {
        if (!cancelled) setSources(result);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  const searchableItems = useMemo(() => sourcesToSearchableItems(sources), [sources]);

  const groups = useMemo<SearchGroup[]>(
    () => buildSearchGroups(debouncedQuery, searchableItems),
    [debouncedQuery, searchableItems],
  );

  const recentItems = useMemo<SearchableItem[]>(
    () => recentEntries.map((entry) => resolveRecentEntry(entry, sources, searchableItems)),
    [recentEntries, sources, searchableItems],
  );

  const totalResults = countSearchResults(groups);
  const hasQuery = debouncedQuery.trim().length > 0;
  const announcementMessage = hasQuery
    ? totalResults > 0
      ? `${totalResults} results found for "${debouncedQuery.trim()}"`
      : `No results found for "${debouncedQuery.trim()}"`
    : loading
      ? ''
      : countMessage(recentItems.length, 'recent item', 'recent items');

  const handleQueryChange = (value: string) => {
    setInputValue(value);
    const next = new URLSearchParams(searchParams);
    if (value) next.set('q', value);
    else next.delete('q');
    setSearchParams(next, { replace: true });
  };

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
        ready={!loading}
        testId="search-results-announcement"
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden px-1 py-2">
        {hasQuery ? (
          totalResults === 0 ? (
            <div className="px-4 py-15 text-center">
              <p className="text-body-ui font-semibold text-default">No results found</p>
              {loading ? <p className="mt-1 text-body-small text-muted">Loading sessions…</p> : null}
            </div>
          ) : (
            groups.map((group) => (
              <section key={group.id} aria-label={group.label} className="mb-2">
                <div className="px-3 py-1.5 text-body-ui text-muted">{group.label}</div>
                {group.items.map((item) => (
                  <ResultRow key={item.id} item={item} query={debouncedQuery} />
                ))}
              </section>
            ))
          )
        ) : (
          <section aria-label={SEARCH_GROUP_LABELS.recent}>
            <div className="px-3 py-1.5 text-body-ui text-muted">{SEARCH_GROUP_LABELS.recent}</div>
            {recentItems.length === 0 ? (
              <div className="px-4 py-15 text-center">
                <p className="text-body-ui text-muted">
                  {loading ? 'Loading sessions…' : 'No results loaded yet.'}
                </p>
              </div>
            ) : (
              recentItems.map((item) => <ResultRow key={item.id} item={item} query="" />)
            )}
          </section>
        )}
      </div>
    </div>
  );
}

export default SearchView;
