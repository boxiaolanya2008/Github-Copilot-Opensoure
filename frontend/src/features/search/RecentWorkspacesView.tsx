import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SearchHighlight } from './SearchHighlight';
import { EMPTY_SOURCES, fetchSearchSources, type SearchSources, type SessionRow } from './searchData';
import { countMessage } from './SearchResultsAnnouncer';
import { useDebouncedValue } from './useDebouncedValue';
import {
  ArchiveIcon,
  BranchIcon,
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  CloudIcon,
  ComputerIcon,
  DotsIcon,
  FilterIcon,
  FolderIcon,
  PullRequestIcon,
  SearchIcon,
} from '@/features/home/icons';

const PAGE_SIZE = 50;

type LifecycleOption = 'all' | 'active' | 'archived';
type TypeOption = 'all' | 'sessions' | 'chat';
type PrStateOption = 'all' | 'open' | 'draft' | 'merged' | 'closed' | 'none';
type EnvironmentOption = 'all' | 'cloud' | 'local' | 'worktree';
type PinnedOption = 'all' | 'pinned' | 'not-pinned';

function formatTimeAgo(timestamp: number, now: number): string {
  const delta = now - timestamp;
  const minutes = Math.floor(delta / 60000);
  const hours = Math.floor(delta / 3600000);
  const days = Math.floor(delta / 86400000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString();
}

interface FilterOption<T extends string> {
  value: T;
  label: string;
}

interface FilterPillProps<T extends string> {
  label: string;
  value: T;
  defaultValue: T;
  options: Array<FilterOption<T>>;
  onChange: (value: T) => void;
  resultAnnouncement?: string;
}

function FilterPill<T extends string>({ label, value, defaultValue, options, onChange, resultAnnouncement }: FilterPillProps<T>) {
  const [open, setOpen] = useState(false);
  const active = value !== defaultValue;
  return (
    <div className="relative">
      <div className="inline-flex min-w-0 max-w-full items-center whitespace-nowrap rounded-medium border border-default bg-default">
        <button
          type="button"
          aria-expanded={open}
          aria-label={label}
          aria-describedby={resultAnnouncement ? 'sessions-filter-announcement' : undefined}
          onClick={() => setOpen((current) => !current)}
          className={`flex h-full min-w-0 items-center gap-1 px-2 py-1 text-body-small hover:bg-control-transparent-hover focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default ${
            active ? 'text-default' : 'text-muted'
          }`}
        >
          <span className="truncate">{label}</span>
          <ChevronDownIcon size={12} className="shrink-0 text-muted" />
        </button>
      </div>
      {open ? (
        <div
          role="menu"
          className="absolute left-0 top-full z-30 mt-1 w-56 rounded-large border border-default bg-default p-1 shadow-floating-medium"
        >
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              role="menuitemradio"
              aria-checked={option.value === value}
              onClick={() => {
                onChange(option.value);
                setOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-small px-2 py-1 text-left text-body-ui text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
            >
              <span className="flex size-4 shrink-0 items-center justify-center">{option.value === value ? <CheckIcon size={12} /> : null}</span>
              <span className="min-w-0 flex-1 truncate">{option.label}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function SessionLeadingIcon({ session }: { session: SessionRow }) {
  if (session.isArchived) return <ArchiveIcon size={16} className="shrink-0 text-muted" data-archived-session-icon="" />;
  if (session.kind === 'chat') return <FolderIcon size={16} className="shrink-0 text-muted" />;
  if (session.workspaceType === 'cloud') return <CloudIcon size={16} className="shrink-0 text-muted" />;
  if (session.prNumber !== null) return <PullRequestIcon size={16} className="shrink-0 text-muted" />;
  if (session.workspaceType === 'worktree') return <BranchIcon size={16} className="shrink-0 text-muted" />;
  return <ComputerIcon size={16} className="shrink-0 text-muted" />;
}

function SessionStatusLabel({ session }: { session: SessionRow }) {
  const label = session.isArchived ? 'Archived' : 'Idle';
  return (
    <span id={`recent-session-status-${session.kind}-${session.id}`} className="sr-only">
      Status: {label}
      {session.isPinned ? ', Pinned' : ''}.
    </span>
  );
}

function statusGlyphClass(session: SessionRow): string {
  if (session.isArchived) return 'text-muted';
  if (session.hasUnread) return 'text-accent';
  return 'text-muted';
}

export function RecentWorkspacesView() {
  const navigate = useNavigate();
  const [sources, setSources] = useState<SearchSources>(EMPTY_SOURCES);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 150);
  const [lifecycle, setLifecycle] = useState<LifecycleOption>('all');
  const [type, setType] = useState<TypeOption>('all');
  const [prState, setPrState] = useState<PrStateOption>('all');
  const [environment, setEnvironment] = useState<EnvironmentOption>('all');
  const [pinned, setPinned] = useState<PinnedOption>('all');
  const [repository, setRepository] = useState<string>('all');
  const [showAll, setShowAll] = useState(false);
  const [actionAnnouncement, setActionAnnouncement] = useState('');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    setLoading(true);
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

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  const sortedSessions = useMemo(
    () => sources.sessions.slice().sort((a, b) => b.updatedAtMs - a.updatedAtMs),
    [sources.sessions],
  );

  const repositoryOptions = useMemo(() => {
    const names = new Set<string>();
    for (const session of sortedSessions) {
      if (session.projectName) names.add(session.projectName);
    }
    return [
      { value: 'all', label: 'All repositories' },
      ...Array.from(names)
        .sort((a, b) => a.localeCompare(b))
        .map((name) => ({ value: name, label: name })),
    ];
  }, [sortedSessions]);

  const filtersActive =
    lifecycle !== 'all' ||
    type !== 'all' ||
    prState !== 'all' ||
    environment !== 'all' ||
    pinned !== 'all' ||
    repository !== 'all';

  const filtered = useMemo(() => {
    const needle = debouncedQuery.trim().toLowerCase();
    return sortedSessions.filter((session) => {
      if (type === 'chat' && session.kind !== 'chat') return false;
      if (type === 'sessions' && session.kind !== 'workspace') return false;
      if (lifecycle === 'active' && session.isArchived) return false;
      if (lifecycle === 'archived' && !session.isArchived) return false;
      if (prState !== 'all') {
        const key = session.prNumber === null ? 'none' : (session.prState ?? 'open');
        if (key !== prState) return false;
      }
      if (environment !== 'all' && session.environmentLabel.toLowerCase() !== environment) return false;
      if (pinned === 'pinned' && !session.isPinned) return false;
      if (pinned === 'not-pinned' && session.isPinned) return false;
      if (repository !== 'all' && session.projectName !== repository) return false;
      if (!needle) return true;
      return (
        session.name.toLowerCase().includes(needle) ||
        session.projectName.toLowerCase().includes(needle) ||
        session.branch.toLowerCase().includes(needle) ||
        (session.prNumber !== null && `#${session.prNumber}`.includes(needle))
      );
    });
  }, [sortedSessions, debouncedQuery, type, lifecycle, prState, environment, pinned, repository]);

  const visible = showAll ? filtered : filtered.slice(0, PAGE_SIZE);
  const hasSessions = sortedSessions.length > 0;
  const hasFilteredOut = hasSessions && (filtered.length !== sortedSessions.length || query.trim().length > 0);
  const resultAnnouncement = loading ? '' : countMessage(visible.length, 'session', 'sessions');

  const clearFilters = () => {
    setLifecycle('all');
    setType('all');
    setPrState('all');
    setEnvironment('all');
    setPinned('all');
    setRepository('all');
    setQuery('');
  };

  const clearSearch = () => {
    setQuery('');
    clearFilters();
    setActionAnnouncement('Filters cleared.');
  };

  const activateSession = (session: SessionRow) => {
    navigate(session.href);
  };

  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      <div
        className="flex h-11 shrink-0 items-center gap-2 border-b border-muted pr-[var(--view-header-trailing-inset,12px)] pl-[var(--content-leading-inset)]"
        data-content-leading-inset=""
        data-tauri-drag-region="deep"
      >
        <h1 className="min-w-0 flex-1 truncate text-body-medium text-default">Sessions</h1>
        <div className="flex-1 h-full min-w-0" data-tauri-drag-region="true" />
        {hasSessions ? (
          <div className="flex items-center gap-2" data-tauri-drag-region="false">
            <button
              type="button"
              className="inline-flex items-center gap-1.5 rounded-medium border border-default bg-default px-2 py-1 text-body-small text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
            >
              <ArchiveIcon size={16} />
              Automatic cleanup
            </button>
            <button
              type="button"
              aria-label="Session actions"
              data-testid="recent-workspaces-actions-button"
              className="inline-flex size-6 items-center justify-center rounded-medium text-muted hover:bg-control-transparent-hover hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
            >
              <DotsIcon size={16} />
            </button>
          </div>
        ) : null}
      </div>
      <div
        id="sessions-search-announcement"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
        data-testid="sessions-search-results-announcement"
      >
        {actionAnnouncement || resultAnnouncement}
      </div>
      {hasSessions ? (
        <div
          id="manage-sessions-filter-panel"
          className="mx-3 mt-3 mb-1 rounded-medium border border-muted bg-muted px-2 py-2"
        >
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex h-7 w-40 shrink-0 items-center rounded-medium border border-default bg-default pl-2">
              <SearchIcon size={12} className="shrink-0 text-muted" />
              <input
                data-session-search-input=""
                type="search"
                value={query}
                onChange={(event) => {
                  setActionAnnouncement('');
                  setQuery(event.target.value);
                }}
                aria-label="Search sessions"
                placeholder="Search…"
                autoComplete="off"
                spellCheck={false}
                className="h-full min-w-0 flex-1 bg-transparent px-1.5 text-body-small text-default outline-none placeholder:text-control-placeholder"
              />
              {query ? (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setQuery('')}
                  className="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-muted hover:text-default"
                >
                  <CloseIcon size={12} />
                </button>
              ) : null}
            </div>
            <FilterPill
              label="Type"
              value={type}
              defaultValue="all"
              onChange={setType}
              resultAnnouncement={resultAnnouncement}
              options={[
                { value: 'all', label: 'All types' },
                { value: 'sessions', label: 'Repository session' },
                { value: 'chat', label: 'Chat' },
              ]}
            />
            <FilterPill
              label="Status"
              value={lifecycle}
              defaultValue="all"
              onChange={setLifecycle}
              resultAnnouncement={resultAnnouncement}
              options={[
                { value: 'all', label: 'All statuses' },
                { value: 'active', label: 'Active' },
                { value: 'archived', label: 'Archived' },
              ]}
            />
            <FilterPill
              label="State"
              value={prState}
              defaultValue="all"
              onChange={setPrState}
              resultAnnouncement={resultAnnouncement}
              options={[
                { value: 'all', label: 'All states' },
                { value: 'open', label: 'Open' },
                { value: 'draft', label: 'Draft' },
                { value: 'merged', label: 'Merged' },
                { value: 'closed', label: 'Closed' },
                { value: 'none', label: 'No pull request' },
              ]}
            />
            <FilterPill
              label="Repository"
              value={repository}
              defaultValue="all"
              onChange={setRepository}
              resultAnnouncement={resultAnnouncement}
              options={repositoryOptions}
            />
            <FilterPill
              label="Environment"
              value={environment}
              defaultValue="all"
              onChange={setEnvironment}
              resultAnnouncement={resultAnnouncement}
              options={[
                { value: 'all', label: 'All environments' },
                { value: 'cloud', label: 'Cloud' },
                { value: 'local', label: 'Local' },
                { value: 'worktree', label: 'Worktree' },
              ]}
            />
            <FilterPill
              label="Pinned"
              value={pinned}
              defaultValue="all"
              onChange={setPinned}
              resultAnnouncement={resultAnnouncement}
              options={[
                { value: 'all', label: 'All' },
                { value: 'pinned', label: 'Yes' },
                { value: 'not-pinned', label: 'No' },
              ]}
            />
            {filtersActive || query.trim().length > 0 ? (
              <button
                type="button"
                onClick={clearSearch}
                className="rounded-medium px-2 py-1 text-body-small text-muted hover:bg-control-transparent-hover hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
              >
                Clear
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      {sources.errors.length > 0 && sources.sessions.length === 0 && !loading ? (
        <p className="px-4 py-2 text-danger" data-selectable="true">
          Couldn&apos;t load sessions: {sources.errors[0]}
        </p>
      ) : null}
      <div className="relative min-h-0 flex-1">
        <section
          data-scroll-viewport=""
          aria-label="Sessions table"
          tabIndex={0}
          className="isolate h-full overflow-auto rounded-none border-t-2 border-t-transparent outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
        >
          <div className="h-full min-w-full">
            {loading && sortedSessions.length === 0 ? (
              <div className="flex h-full items-center justify-center py-12">
                <div className="text-body-ui text-muted">Loading sessions…</div>
              </div>
            ) : filtered.length === 0 ? (
              <div className="flex h-full items-center justify-center py-12">
                <div className="flex flex-col items-center gap-1 px-4 text-center">
                  <div className="flex size-8 items-center justify-center rounded-large bg-muted text-muted">
                    <FilterIcon size={16} />
                  </div>
                  <p className="text-body-ui font-semibold text-default">
                    {hasFilteredOut ? 'No sessions found' : 'No sessions yet'}
                  </p>
                  <p className="text-body-small text-muted">
                    {hasFilteredOut
                      ? 'Try a different search or adjust your filters.'
                      : 'Sessions you open will appear here.'}
                  </p>
                  {hasFilteredOut ? (
                    <button
                      type="button"
                      onClick={clearSearch}
                      className="mt-2 rounded-medium border border-default bg-default px-2 py-1 text-body-small text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                    >
                      Show all sessions
                    </button>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="px-3 pb-20">
                <div className="relative -mx-3 md:-mx-6">
                  <div className="overflow-x-auto overflow-y-visible! rounded-medium outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default">
                    <div className="px-3 pb-4 md:px-6">
                      <table className="w-full border-collapse" aria-label="Sessions table">
                        <thead className="sticky top-0 z-30 bg-default text-left text-body-small font-medium text-muted [&>tr:first-child]:border-b-transparent [&>tr:first-child>th]:shadow-[inset_0_-1px_0_var(--border-color-subtle)]">
                          <tr className="group/header border-b border-subtle">
                            <th className="h-[48px] w-8 px-4 align-middle" scope="col" />
                            <th className="h-[48px] px-4 align-middle" scope="col">
                              Name
                            </th>
                            <th className="h-[48px] px-4 align-middle" scope="col">
                              Disk usage
                            </th>
                            <th className="h-[48px] px-4 align-middle" scope="col">
                              Changes
                            </th>
                            <th className="h-[48px] px-4 align-middle" scope="col">
                              Approval
                            </th>
                            <th className="h-[48px] px-4 align-middle" scope="col">
                              Branch or PR
                            </th>
                            <th className="h-[48px] px-4 align-middle" scope="col">
                              Checks
                            </th>
                            <th className="h-[48px] px-4 align-middle" scope="col">
                              Updated
                            </th>
                            <th className="h-[48px] px-4 align-middle" scope="col">
                              Model
                            </th>
                            <th className="h-[48px] px-4 align-middle" scope="col">
                              Repository
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {visible.map((session) => (
                            <tr
                              key={session.selectionKey}
                              className="group h-[48px] cursor-pointer border-b border-subtle bg-default hover:bg-muted"
                              onClick={() => activateSession(session)}
                            >
                              <td className="px-4 align-middle text-body-ui text-default">
                                <input
                                  type="checkbox"
                                  aria-label={`Select ${session.name}`}
                                  onClick={(event) => event.stopPropagation()}
                                  className="size-4"
                                />
                              </td>
                              <td className="px-4 align-middle text-body-ui text-default">
                                <div data-session-name="" data-session-selection-key={session.selectionKey} className="flex min-w-0 items-center gap-3 font-normal">
                                  <span className={statusGlyphClass(session)}>
                                    <SessionLeadingIcon session={session} />
                                  </span>
                                  <SessionStatusLabel session={session} />
                                  {session.isPinned ? (
                                    <span className="inline-flex shrink-0 items-center text-muted" aria-hidden="true">
                                      <CheckIcon size={14} />
                                    </span>
                                  ) : null}
                                  {session.isArchived || session.kind !== 'workspace' ? (
                                    <button
                                      type="button"
                                      data-session-primary-action=""
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        activateSession(session);
                                      }}
                                      className="min-w-0 truncate text-left text-body-ui text-default rounded-small focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
                                    >
                                      <SearchHighlight text={session.name} query={debouncedQuery} />
                                    </button>
                                  ) : (
                                    <span className="min-w-0 truncate text-body-ui text-default">
                                      <SearchHighlight text={session.name} query={debouncedQuery} />
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-4 align-middle text-body-ui text-default">
                                <span className="text-muted whitespace-nowrap">—</span>
                              </td>
                              <td className="px-4 align-middle text-body-ui text-default">
                                <span className="text-control-placeholder">—</span>
                              </td>
                              <td className="px-4 align-middle text-body-ui text-default">
                                <span className="text-control-placeholder">—</span>
                              </td>
                              <td className="px-4 align-middle text-body-ui text-default">
                                {session.prNumber !== null || session.prState === 'unknown' ? (
                                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                                    <PullRequestIcon size={16} />
                                    <span>{session.prNumber === null ? 'PR' : `PR #${session.prNumber}`}</span>
                                  </span>
                                ) : session.branch ? (
                                  <span className="inline-flex min-w-0 items-center gap-1.5 text-muted">
                                    <BranchIcon size={16} className="shrink-0" />
                                    <span className="truncate">{session.branch}</span>
                                  </span>
                                ) : (
                                  <span className="text-control-placeholder">—</span>
                                )}
                              </td>
                              <td className="px-4 align-middle text-body-ui text-default">
                                <span className="text-control-placeholder">—</span>
                              </td>
                              <td className="px-4 align-middle text-body-ui text-default">
                                <span className="text-muted">{formatTimeAgo(session.updatedAtMs, now)}</span>
                              </td>
                              <td className="px-4 align-middle text-body-ui text-default">
                                <span className="text-control-placeholder">—</span>
                              </td>
                              <td className="px-4 align-middle text-body-ui text-default">
                                {session.projectName ? (
                                  <span className="block truncate">{session.projectName}</span>
                                ) : (
                                  <span className="text-control-placeholder">—</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
                {filtered.length > PAGE_SIZE && !showAll ? (
                  <div className="flex flex-wrap items-center justify-center gap-1 py-3 text-body-small text-muted">
                    <span>
                      Showing {PAGE_SIZE} of {filtered.length} ·
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAll(true);
                        setActionAnnouncement(`Showing all ${filtered.length} sessions.`);
                      }}
                      className="rounded-medium px-1.5 py-0.5 text-body-small text-muted hover:bg-control-transparent-hover hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                    >
                      Show all
                    </button>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

export default RecentWorkspacesView;
