import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { RepositoryActivityChart } from '@/features/activity/RepositoryActivityChart';
import { formatRelativeTime, formatTimestampTitle } from '@/features/activity/formatRelativeTime';
import { IssueIcon, PullRequestIcon } from '@/features/activity/ActivityKindIcon';
import type { ActivityChartPoint } from '@/features/activity/activityData';
import { GithubSignInPrompt, GITHUB_SIGN_IN_MESSAGE } from '@/features/activity/GithubSignInPrompt';
import type { PulseListItem } from './pulseData';

export interface PulseWidgetCardProps {
  widgetId: string;
  title: string;
  children: ReactNode;
  className?: string;
}

export function PulseWidgetCard({ widgetId, title, children, className }: PulseWidgetCardProps) {
  return (
    <section
      data-widget-card=""
      data-widget-id={widgetId}
      aria-label={title}
      className={`@container/widget group/widget relative isolate flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-large border border-muted bg-default ${className ?? ''}`}
    >
      <div className="flex min-h-9 min-w-0 shrink-0 touch-none items-center gap-x-2 px-3 py-1">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 text-body-ui font-semibold">
          <span data-widget-title="" data-widget-title-text="" className="min-w-0 truncate text-body-ui font-semibold text-default">
            {title}
          </span>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col pb-2">{children}</div>
    </section>
  );
}

function itemHref(kind: 'issues' | 'pull-requests', item: PulseListItem, owner?: string, repo?: string): string {
  const [itemOwner, itemRepo] = item.repoFullName.includes('/') ? item.repoFullName.split('/') : [owner, repo];
  if (!itemOwner || !itemRepo) return '#';
  const base = `/${encodeURIComponent(itemOwner)}/${encodeURIComponent(itemRepo)}`;
  return kind === 'issues' ? `${base}/issues/${item.number}` : `${base}/pulls/${item.number}`;
}

function stateLabel(kind: 'issues' | 'pull-requests', state: string): string {
  const lower = state.toLowerCase();
  if (kind === 'issues') return lower === 'closed' ? 'Closed' : 'Open';
  if (lower === 'merged') return 'Merged';
  if (lower === 'draft') return 'Draft';
  if (lower === 'closed') return 'Closed';
  if (lower === 'queued') return 'Queued';
  return 'Open';
}

export interface PulseListWidgetProps {
  widgetId: string;
  kind: 'issues' | 'pull-requests';
  items: PulseListItem[];
  owner?: string;
  repo?: string;
}

export function PulseListWidget({ widgetId, kind, items, owner, repo }: PulseListWidgetProps) {
  const title = kind === 'issues' ? 'Issues' : 'Pull requests';
  const emptyLabel = kind === 'issues' ? 'No issues in this period.' : 'No pull requests in this period.';
  return (
    <PulseWidgetCard widgetId={widgetId} title={title} className="min-h-60">
      {items.length === 0 ? (
        <p className="m-0 px-3 py-2 text-body-small text-muted">{emptyLabel}</p>
      ) : (
        <ul className="m-0 flex min-h-0 flex-1 list-none flex-col gap-0.5 overflow-y-auto p-0" aria-label={title}>
          {items.map((item) => {
            const label = stateLabel(kind, item.state);
            const closed = label === 'Closed' || label === 'Merged';
            return (
              <li key={item.id} className="mx-3">
                <Link
                  to={itemHref(kind, item, owner, repo)}
                  aria-label={`${title === 'Issues' ? 'Issue' : 'Pull request'} ${item.title}`}
                  className="group/item relative flex min-w-0 items-start gap-3 rounded-medium px-2 py-2 text-default no-underline hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
                >
                  <span className={`mt-0.5 flex size-4 shrink-0 items-center justify-center ${closed ? 'text-done' : 'text-muted'}`}>
                    {kind === 'issues' ? <IssueIcon size={16} /> : <PullRequestIcon size={16} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block min-w-0 truncate text-body-ui font-medium text-default">{item.title}</span>
                    <span className="mt-0.5 flex max-w-full flex-wrap items-center gap-1 text-body-small text-muted">
                      <span>#{item.number}</span>
                      {item.repoFullName ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{item.repoFullName}</span>
                        </>
                      ) : null}
                      {item.authorLogin ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{item.authorLogin}</span>
                        </>
                      ) : null}
                      <span aria-hidden="true">·</span>
                      <span>{label}</span>
                    </span>
                  </span>
                  {item.updatedAt ? (
                    <time className="shrink-0 text-caption text-muted" dateTime={item.updatedAt} title={formatTimestampTitle(item.updatedAt)}>
                      {formatRelativeTime(item.updatedAt)}
                    </time>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </PulseWidgetCard>
  );
}

export interface PulseActivityWidgetProps {
  widgetId: string;
  points: ActivityChartPoint[];
  total: number;
  loading?: boolean;
  error?: string;
  reason?: string;
  signedIn?: boolean;
}

export function PulseActivityWidget({ widgetId, points, total, loading = false, error, reason, signedIn = true }: PulseActivityWidgetProps) {
  return (
    <PulseWidgetCard widgetId={widgetId} title="Repository activity" className="min-h-[200px]">
      <div className="min-h-0 flex-1 px-3 pt-1">
        {loading ? (
          <div className="space-y-2" aria-busy="true">
            <div className="h-20 animate-pulse rounded-large bg-neutral-muted motion-reduce:animate-none" />
            <p className="m-0 text-body-small text-muted">Loading repository activity…</p>
          </div>
        ) : error ? (
          <p className="m-0 break-words text-muted" role="alert" data-selectable="true">
            {error}
          </p>
        ) : !signedIn ? (
          <GithubSignInPrompt compact message={reason ?? GITHUB_SIGN_IN_MESSAGE} />
        ) : total === 0 ? (
          <p className="m-0 break-words text-muted" role={reason ? 'alert' : undefined} data-selectable={reason ? 'true' : undefined}>
            {reason ?? 'No activity in the past 6 months.'}
          </p>
        ) : (
          <RepositoryActivityChart points={points} total={total} showTitle={false} />
        )}
      </div>
    </PulseWidgetCard>
  );
}
