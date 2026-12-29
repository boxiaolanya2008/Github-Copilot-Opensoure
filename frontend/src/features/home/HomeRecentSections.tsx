import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { recentItemId, recentItemRank } from '@shared/domain/search';
import { openedAtLookup, recentItemsStore, useRecentItems } from '@/features/search/recentItemsStore';
import { humanizeStatus, relativeTimeText, statusTone } from '@/features/search/formatting';
import {
  repositoryHref,
  sessionHref,
  workspaceHref,
  type RepositorySummary,
  type SessionSummary,
  type SourceErrors,
  type WorkspaceSummary,
} from '@/features/search/searchSources';
import { HomeSectionHeader } from './HomeSectionHeader';

interface HomeRecentSectionsProps {
  sessions: SessionSummary[];
  workspaces: WorkspaceSummary[];
  repositories: RepositorySummary[];
  errors: SourceErrors;
  loading: boolean;
  onRetry: () => void;
}

function ListSkeleton({ rows }: { rows: number }) {
  return (
    <div className="home-skeleton-list" aria-hidden="true">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="home-skeleton-row">
          <span className="home-skeleton-bar home-skeleton-bar--glyph" />
          <span className="home-skeleton-lines">
            <span className="home-skeleton-bar home-skeleton-bar--title" />
            <span className="home-skeleton-bar home-skeleton-bar--meta" />
          </span>
        </div>
      ))}
    </div>
  );
}

function SectionError({ title, detail, onRetry }: { title: string; detail: string; onRetry: () => void }) {
  return (
    <div className="home-section-error" role="status">
      <div className="home-section-error-copy">
        <strong>{title}</strong>
        <span className="home-section-error-detail" title={detail}>
          {detail}
        </span>
      </div>
      <button type="button" className="home-button home-button--sm" onClick={onRetry}>
        Retry
      </button>
    </div>
  );
}

function SectionEmpty({
  glyph,
  title,
  description,
  action,
}: {
  glyph: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="home-section-empty">
      <span className="home-section-empty-glyph" aria-hidden="true">
        {glyph}
      </span>
      <div className="home-section-empty-copy">
        <strong>{title}</strong>
        <span>{description}</span>
      </div>
      {action ? <div className="home-section-empty-action">{action}</div> : null}
    </div>
  );
}

function joinMeta(parts: Array<string | null | undefined>): string {
  return parts.filter((part): part is string => typeof part === 'string' && part.length > 0).join(' · ');
}

export function HomeRecentSections({
  sessions,
  workspaces,
  repositories,
  errors,
  loading,
  onRetry,
}: HomeRecentSectionsProps) {
  const recentRecords = useRecentItems();
  const opened = useMemo(() => openedAtLookup(recentRecords), [recentRecords]);

  const sortedSessions = useMemo(
    () =>
      [...sessions]
        .sort(
          (a, b) =>
            recentItemRank({ updatedAt: b.updatedAt }, opened.get(recentItemId('session', b.id))) -
            recentItemRank({ updatedAt: a.updatedAt }, opened.get(recentItemId('session', a.id))),
        )
        .slice(0, 5),
    [sessions, opened],
  );

  const sortedWorkspaces = useMemo(
    () =>
      [...workspaces]
        .sort(
          (a, b) =>
            recentItemRank({ updatedAt: b.updatedAt }, opened.get(recentItemId('workspace', b.id))) -
            recentItemRank({ updatedAt: a.updatedAt }, opened.get(recentItemId('workspace', a.id))),
        )
        .slice(0, 5),
    [workspaces, opened],
  );

  const sortedRepositories = useMemo(
    () =>
      [...repositories]
        .sort(
          (a, b) =>
            recentItemRank({ updatedAt: b.updatedAt }, opened.get(recentItemId('repository', b.id))) -
            recentItemRank({ updatedAt: a.updatedAt }, opened.get(recentItemId('repository', a.id))),
        )
        .slice(0, 5),
    [repositories, opened],
  );

  return (
    <div className="home-recent">
      <section className="home-section" aria-labelledby="home-recent-sessions-title">
        <HomeSectionHeader
          headingId="home-recent-sessions-title"
          label="Recent sessions"
          description="Pick up where you left off."
          count={sessions.length}
          action={
            <Link to="/chats" className="home-section-link">
              View all
            </Link>
          }
        />
        {errors.sessions ? (
          <SectionError title="Could not load sessions" detail={errors.sessions} onRetry={onRetry} />
        ) : loading ? (
          <ListSkeleton rows={3} />
        ) : sortedSessions.length === 0 ? (
          <SectionEmpty
            glyph="✦"
            title="No sessions yet"
            description="Start a new session and it will show up here."
            action={
              <Link to="/new" className="home-inline-link">
                Start a session
              </Link>
            }
          />
        ) : (
          <ul className="home-list">
            {sortedSessions.map((session) => {
              const time = relativeTimeText(session.updatedAt);
              const meta = joinMeta([
                session.model,
                session.messageCount > 0 ? `${session.messageCount} ${session.messageCount === 1 ? 'message' : 'messages'}` : null,
              ]);
              return (
                <li key={session.id}>
                  <Link
                    to={sessionHref(session)}
                    className="home-list-item"
                    onClick={() => recentItemsStore.recordOpen('session', session.id)}
                  >
                    <span className="home-list-glyph" aria-hidden="true">
                      ✦
                    </span>
                    <span className="home-list-body">
                      <span className="home-list-title-row">
                        <span className="home-list-title">{session.title}</span>
                        <span className={`home-badge home-badge--${statusTone(session.status)}`}>
                          {humanizeStatus(session.status)}
                        </span>
                      </span>
                      {meta ? <span className="home-list-meta">{meta}</span> : null}
                    </span>
                    {time ? <span className="home-list-time">{time}</span> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="home-recent-columns">
        <section className="home-section" aria-labelledby="home-recent-workspaces-title">
          <HomeSectionHeader
            headingId="home-recent-workspaces-title"
            label="Recent workspaces"
            description="Active branches and checkouts."
            count={workspaces.length}
            action={
              <Link to="/workspaces" className="home-section-link">
                View all
              </Link>
            }
          />
          {errors.workspaces ? (
            <SectionError title="Could not load workspaces" detail={errors.workspaces} onRetry={onRetry} />
          ) : loading ? (
            <ListSkeleton rows={2} />
          ) : sortedWorkspaces.length === 0 ? (
            <SectionEmpty
              glyph="▤"
              title="No workspaces yet"
              description="Open a repository to create your first workspace."
              action={
                <Link to="/workspaces" className="home-inline-link">
                  Open a workspace
                </Link>
              }
            />
          ) : (
            <ul className="home-list">
              {sortedWorkspaces.map((workspace) => {
                const time = relativeTimeText(workspace.updatedAt);
                const meta = joinMeta([workspace.branch, workspace.path]);
                return (
                  <li key={workspace.id}>
                    <Link
                      to={workspaceHref(workspace)}
                      className="home-list-item"
                      onClick={() => recentItemsStore.recordOpen('workspace', workspace.id)}
                    >
                      <span className="home-list-glyph" aria-hidden="true">
                        ▤
                      </span>
                      <span className="home-list-body">
                        <span className="home-list-title-row">
                          <span className="home-list-title">{workspace.name}</span>
                          <span className={`home-badge home-badge--${statusTone(workspace.status)}`}>
                            {humanizeStatus(workspace.status)}
                          </span>
                        </span>
                        {meta ? <span className="home-list-meta">{meta}</span> : null}
                      </span>
                      {time ? <span className="home-list-time">{time}</span> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="home-section" aria-labelledby="home-recent-repositories-title">
          <HomeSectionHeader
            headingId="home-recent-repositories-title"
            label="Recent repositories"
            description="Repositories connected to Copilot."
            count={repositories.length}
            action={
              <Link to="/recent" className="home-section-link">
                View all
              </Link>
            }
          />
          {errors.repositories ? (
            <SectionError title="Could not load repositories" detail={errors.repositories} onRetry={onRetry} />
          ) : loading ? (
            <ListSkeleton rows={2} />
          ) : sortedRepositories.length === 0 ? (
            <SectionEmpty
              glyph="◈"
              title="No repositories yet"
              description="Connect a GitHub repository or folder to see it here."
              action={
                <Link to="/workspaces" className="home-inline-link">
                  Open workspaces
                </Link>
              }
            />
          ) : (
            <ul className="home-list">
              {sortedRepositories.map((repository) => {
                const time = relativeTimeText(repository.updatedAt);
                const meta = joinMeta([
                  repository.language,
                  repository.stars > 0 ? `★ ${repository.stars}` : null,
                  repository.defaultBranch ? `default: ${repository.defaultBranch}` : null,
                ]);
                return (
                  <li key={repository.id}>
                    <Link
                      to={repositoryHref(repository)}
                      className="home-list-item"
                      onClick={() => recentItemsStore.recordOpen('repository', repository.id)}
                    >
                      <span className="home-list-glyph" aria-hidden="true">
                        ◈
                      </span>
                      <span className="home-list-body">
                        <span className="home-list-title-row">
                          <span className="home-list-title">{repository.fullName}</span>
                          {repository.isPrivate ? <span className="home-badge home-badge--neutral">Private</span> : null}
                        </span>
                        {repository.description ? <span className="home-list-meta">{repository.description}</span> : null}
                        {meta ? <span className="home-list-meta home-list-meta--subtle">{meta}</span> : null}
                      </span>
                      {time ? <span className="home-list-time">{time}</span> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
