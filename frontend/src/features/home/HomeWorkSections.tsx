import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { recentItemsStore } from '@/features/search/recentItemsStore';
import {
  ChatIcon,
  FolderIcon,
  PlusIcon,
  RepoIcon,
  SearchIcon,
} from './icons';
import { HomeSectionHeader } from './HomeSectionHeader';
import { useHomeData, type RecentItemView } from './homeData';

const SETTINGS_ACTIVE_TAB_KEY = 'copilot:settings:active-tab';

const QUICK_ACTION_CLASS =
  'inline-flex items-center gap-1.5 rounded-medium border border-default bg-default px-2 py-1 text-body-small text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';

const SECTION_ACTION_CLASS =
  'rounded-medium px-1.5 py-0.5 text-body-small text-muted hover:bg-control-transparent-hover hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';

const ROW_CLASS =
  'flex min-h-8 items-center gap-3 rounded-small px-2 py-1.5 text-body-ui text-default hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default';

const PRIMARY_BUTTON_CLASS =
  'inline-flex h-7 items-center rounded-medium bg-accent-emphasis px-2.5 text-body-ui font-medium text-on-emphasis';

function formatTimeAgo(timestampMs: number, now: number): string {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return '';
  const delta = Math.max(0, now - timestampMs);
  const minutes = Math.floor(delta / 60000);
  const hours = Math.floor(delta / 3600000);
  const days = Math.floor(delta / 86400000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return new Date(timestampMs).toLocaleDateString();
}

function parseTime(value: string): number {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded-medium border border-muted px-3 py-4 text-center">
      <p className="text-body-ui font-medium text-default">{title}</p>
      <p className="mt-0.5 text-body-small text-muted">{description}</p>
    </div>
  );
}

function ErrorState({ label, message }: { label: string; message: string }) {
  return (
    <div className="rounded-medium border border-muted px-3 py-4 text-center">
      <p className="text-body-ui font-medium text-default">Couldn&apos;t load {label}</p>
      <p className="mt-0.5 text-body-small text-muted">{message}</p>
    </div>
  );
}

function RowAction({ label }: { label: string }) {
  return <span className="shrink-0 text-body-small text-muted">{label}</span>;
}

function RecentRow({ entry, onOpen, now }: { entry: RecentItemView; onOpen: (entry: RecentItemView) => void; now: number }) {
  return (
    <li>
      <Link to={entry.href} onClick={() => onOpen(entry)} className={ROW_CLASS}>
        <span className="flex size-4 shrink-0 items-center justify-center text-muted">
          {entry.kind === 'repository' ? (
            <RepoIcon size={16} />
          ) : entry.kind === 'workspace' ? (
            <FolderIcon size={16} />
          ) : (
            <ChatIcon size={16} />
          )}
        </span>
        <span className="min-w-0 flex-1 truncate">{entry.title}</span>
        <RowAction label={entry.subtitle} />
        <RowAction label={formatTimeAgo(entry.openedAt, now)} />
      </Link>
    </li>
  );
}

export function HomeWorkSections() {
  const navigate = useNavigate();
  const data = useHomeData();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  const openGitHubSettings = () => {
    try {
      window.localStorage.setItem(SETTINGS_ACTIVE_TAB_KEY, 'github');
    } catch {
      // Storage can be unavailable in restricted webviews; the settings modal still opens.
    }
    navigate('/settings');
  };

  const recordOpen = (kind: 'chat' | 'workspace' | 'repository', key: string) => {
    recentItemsStore.getState().recordOpen(kind, key);
  };

  const showReposConnect = !data.githubConnected && data.accountsLoaded;
  const accountsPending = !data.githubConnected && !data.accountsLoaded;

  return (
    <div className="flex flex-col gap-4" data-home-work-sections="">
      <nav aria-label="Quick actions" className="flex flex-wrap items-center gap-2">
        <Link to="/new" className={QUICK_ACTION_CLASS}>
          <PlusIcon size={14} />
          New session
        </Link>
        <Link to="/search" className={QUICK_ACTION_CLASS}>
          <SearchIcon size={14} />
          Search
        </Link>
        <Link to="/workspaces" className={QUICK_ACTION_CLASS}>
          <FolderIcon size={14} />
          Open workspace
        </Link>
        <Link to="/recent" className={QUICK_ACTION_CLASS}>
          <ChatIcon size={14} />
          Recent sessions
        </Link>
      </nav>

      <div className="@container">
        <div className="grid grid-cols-1 gap-4 @lg:grid-cols-2">
          <section aria-labelledby="home-recent-title" className="rounded-large border border-default p-4">
            <HomeSectionHeader
              headingId="home-recent-title"
              label="Recent"
              description="Sessions, workspaces, and repositories you opened."
              count={data.recentTotal}
              showZeroCount
            />
            {data.recentItems.length === 0 ? (
              <EmptyState
                title="No recent items yet"
                description="Sessions, workspaces, and repositories you open will appear here."
              />
            ) : (
              <ul className="flex flex-col">
                {data.recentItems.map((entry) => (
                  <RecentRow key={entry.id} entry={entry} onOpen={data.openRecent} now={now} />
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="home-sessions-title" className="rounded-large border border-default p-4">
            <HomeSectionHeader
              headingId="home-sessions-title"
              label="Sessions"
              description="Your most recently updated sessions."
              count={data.sessionsTotal}
              showZeroCount
              action={
                <Link to="/new" className={SECTION_ACTION_CLASS}>
                  New session
                </Link>
              }
            />
            {data.sessions.length === 0 ? (
              data.sessionsLoading && !data.sessionsLoaded ? (
                <EmptyState title="Loading sessions…" description="Reading your sessions from the local backend." />
              ) : data.sessionsError ? (
                <ErrorState label="sessions" message={data.sessionsError} />
              ) : (
                <EmptyState title="No sessions yet" description="Start a new session and it will show up here." />
              )
            ) : (
              <ul className="flex flex-col">
                {data.sessions.map((session) => (
                  <li key={session.id}>
                    <Link
                      to={`/chats/${session.id}`}
                      onClick={() => recordOpen('chat', session.id)}
                      className={ROW_CLASS}
                    >
                      <span className="flex size-4 shrink-0 items-center justify-center text-muted">
                        <ChatIcon size={16} />
                      </span>
                      <span className="min-w-0 flex-1 truncate">{session.title}</span>
                      <RowAction label={formatTimeAgo(parseTime(session.updatedAt), now)} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="home-workspaces-title" className="rounded-large border border-default p-4">
            <HomeSectionHeader
              headingId="home-workspaces-title"
              label="Workspaces"
              description="Folders and repositories open on this machine."
              count={data.workspacesTotal}
              showZeroCount
              action={
                <Link to="/workspaces" className={SECTION_ACTION_CLASS}>
                  Open workspace
                </Link>
              }
            />
            {data.workspaces.length === 0 ? (
              data.workspacesLoading && !data.workspacesLoaded ? (
                <EmptyState title="Loading workspaces…" description="Reading workspaces from the local backend." />
              ) : data.workspacesError ? (
                <ErrorState label="workspaces" message={data.workspacesError} />
              ) : (
                <EmptyState title="No workspaces yet" description="Open a folder or repository to create a workspace." />
              )
            ) : (
              <ul className="flex flex-col">
                {data.workspaces.map((workspace) => (
                  <li key={workspace.id}>
                    <Link
                      to={`/workspaces/${workspace.id}`}
                      onClick={() => recordOpen('workspace', workspace.id)}
                      className={ROW_CLASS}
                    >
                      <span className="flex size-4 shrink-0 items-center justify-center text-muted">
                        <FolderIcon size={16} />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate">{workspace.name}</span>
                        {workspace.branch || workspace.repositoryFullName || workspace.displayPath ? (
                          <span className="truncate text-body-small text-muted">
                            {workspace.branch || workspace.repositoryFullName || workspace.displayPath}
                          </span>
                        ) : null}
                      </span>
                      <RowAction label={formatTimeAgo(parseTime(workspace.updatedAt), now)} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="home-repositories-title" className="rounded-large border border-default p-4">
            <HomeSectionHeader
              headingId="home-repositories-title"
              label="Repositories"
              description="GitHub repositories you can access."
              count={data.githubConnected ? data.repositoriesTotal : null}
              showZeroCount={data.githubConnected}
            />
            {accountsPending ? (
              <EmptyState title="Checking GitHub connection…" description="Reading connected GitHub accounts." />
            ) : showReposConnect ? (
              <div className="rounded-medium border border-muted px-3 py-4 text-center">
                <p className="text-body-ui font-medium text-default">Connect GitHub</p>
                <p className="mt-0.5 text-body-small text-muted">
                  Connect your GitHub account to see your repositories.
                </p>
                <button type="button" className={`${PRIMARY_BUTTON_CLASS} mt-2`} onClick={openGitHubSettings}>
                  Connect your GitHub account
                </button>
              </div>
            ) : data.repositories.length === 0 ? (
              data.repositoriesLoading && !data.repositoriesLoaded ? (
                <EmptyState title="Loading repositories…" description="Fetching repositories from GitHub." />
              ) : data.repositoriesError ? (
                <ErrorState label="repositories" message={data.repositoriesError} />
              ) : (
                <EmptyState title="No repositories yet" description="Repositories you can access will appear here." />
              )
            ) : (
              <ul className="flex flex-col">
                {data.repositories.map((repository) => (
                  <li key={repository.id}>
                    <Link
                      to={`/${repository.owner}/${repository.name}`}
                      onClick={() => recordOpen('repository', repository.id)}
                      className={ROW_CLASS}
                    >
                      <span className="flex size-4 shrink-0 items-center justify-center text-muted">
                        <RepoIcon size={16} />
                      </span>
                      <span className="min-w-0 flex-1 truncate">{repository.fullName}</span>
                      <RowAction
                        label={`${repository.isPrivate ? 'Private' : 'Public'}${repository.language ? ` · ${repository.language}` : ''}`}
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

export default HomeWorkSections;
