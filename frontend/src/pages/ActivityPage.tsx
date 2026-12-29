import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ActivityKindIcon } from '@/features/activity/ActivityKindIcon';
import { ActivityTicker, ACTIVITY_READ_TRACKING_CLASSES } from '@/features/activity/ActivityTicker';
import {
  loadActivityFeed,
  loadRepositoryActivity,
  type ActivityFeedResult,
  type RecentActivityItem,
  type RepositoryActivityResult,
} from '@/features/activity/activityData';
import { RepositoryActivityChart } from '@/features/activity/RepositoryActivityChart';
import { formatRelativeTime, formatTimestampTitle } from '@/features/activity/formatRelativeTime';
import { GithubSignInPrompt, GITHUB_SIGN_IN_MESSAGE } from '@/features/activity/GithubSignInPrompt';
import { RepoTargetPicker, parseRepoInput, type RepoTarget } from '@/features/activity/RepoTargetPicker';

const ACTIVITY_PERIOD = '6m';
const FEED_LIMIT = 30;

function resolveQueryScope(searchParams: URLSearchParams): RepoTarget | null {
  const owner = searchParams.get('owner')?.trim() ?? '';
  const repoRaw = searchParams.get('repo')?.trim() ?? '';
  if (repoRaw.includes('/')) {
    const parsed = parseRepoInput(repoRaw);
    if (parsed) return parsed;
  }
  if (owner && repoRaw) return { owner, repo: repoRaw };
  return null;
}

function buildTickerText(scope: RepoTarget | null, chart: RepositoryActivityResult | null, loading: boolean): string {
  if (!scope) return 'Select a repository to view repository activity.';
  if (loading || chart === null) return 'Waiting for activity…';
  if (chart.error) return chart.error;
  if (!chart.signedIn) return chart.reason ?? GITHUB_SIGN_IN_MESSAGE;
  if (chart.total === 0) return chart.reason ?? 'No activity in the past 6 months.';
  return `${chart.total.toLocaleString()} ${chart.total === 1 ? 'commit' : 'commits'} in the last 6 months`;
}

function RecentActivityTitle({ item }: { item: RecentActivityItem }) {
  if (item.url && item.url.startsWith('/')) {
    return (
      <Link to={item.url} className="block truncate text-body-ui font-medium text-default no-underline hover:underline">
        {item.title}
      </Link>
    );
  }
  if (item.url && /^https?:\/\//i.test(item.url)) {
    return (
      <a
        href={item.url}
        target="_blank"
        rel="noreferrer"
        className="block truncate text-body-ui font-medium text-default no-underline hover:underline"
      >
        {item.title}
      </a>
    );
  }
  return <span className="block truncate text-body-ui font-medium text-default">{item.title}</span>;
}

export default function ActivityPage() {
  const { owner: routeOwner, repo: routeRepo } = useParams<{ owner?: string; repo?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const scopeLocked = Boolean(routeOwner && routeRepo);
  const scope: RepoTarget | null = scopeLocked
    ? { owner: routeOwner as string, repo: routeRepo as string }
    : resolveQueryScope(searchParams);
  const scopeOwner = scope?.owner;
  const scopeRepo = scope?.repo;
  const fullName = scopeOwner && scopeRepo ? `${scopeOwner}/${scopeRepo}` : undefined;

  const [chart, setChart] = useState<RepositoryActivityResult | null>(null);
  const [chartLoading, setChartLoading] = useState(false);
  const [chartReload, setChartReload] = useState(0);
  const [feed, setFeed] = useState<ActivityFeedResult | null>(null);
  const [feedLoading, setFeedLoading] = useState(true);
  const [feedReload, setFeedReload] = useState(0);

  const handleScopeChange = (target: RepoTarget | null) => {
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (target) {
          next.set('owner', target.owner);
          next.set('repo', target.repo);
        } else {
          next.delete('owner');
          next.delete('repo');
        }
        return next;
      },
      { replace: true },
    );
  };

  useEffect(() => {
    if (!scopeOwner || !scopeRepo) {
      setChart(null);
      setChartLoading(false);
      return;
    }
    const controller = new AbortController();
    setChartLoading(true);
    void loadRepositoryActivity(scopeOwner, scopeRepo, controller.signal, ACTIVITY_PERIOD).then((result) => {
      if (controller.signal.aborted) return;
      setChart(result);
      setChartLoading(false);
    });
    return () => controller.abort();
  }, [scopeOwner, scopeRepo, chartReload]);

  useEffect(() => {
    const controller = new AbortController();
    setFeedLoading(true);
    void loadActivityFeed(fullName, FEED_LIMIT, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setFeed(result);
      setFeedLoading(false);
    });
    return () => controller.abort();
  }, [fullName, feedReload]);

  const tickerText = buildTickerText(scope, chart, chartLoading);
  const chartPoints = chart?.points ?? [];
  const chartTotal = chart?.total ?? 0;

  return (
    <div className="@container relative flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
      <header
        className="flex h-11 shrink-0 items-center gap-2 border-b border-transparent pr-[var(--view-header-trailing-inset,12px)] pl-[var(--content-leading-inset)]"
        data-content-leading-inset=""
        data-f6-nav=""
        aria-label={fullName ? `${fullName} activity` : 'Activity'}
      >
        <div className="flex min-w-0 items-baseline pl-[max(0px,calc(14px-var(--content-leading-inset)))] text-body-medium">
          <h1 className="text-body-medium font-medium">Activity</h1>
        </div>
        <div className="min-w-0 flex-1 text-right">
          <ActivityTicker text={tickerText} className="max-w-full text-body-small text-muted" minDisplayMs={600} />
        </div>
      </header>

      {!scopeLocked ? (
        <div className="flex shrink-0 items-center gap-2 border-b border-muted px-4 py-2">
          <RepoTargetPicker owner={scopeOwner} repo={scopeRepo} onChange={handleScopeChange} allowAll allLabel="All repositories" />
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1 flex-col gap-6 px-4 py-4">
        <section className="space-y-1">
          <h2 className="text-body-medium font-semibold">Activity</h2>
          {!scope ? (
            <p className="text-muted">Select a repository to view repository activity.</p>
          ) : chartLoading || chart === null ? (
            <div className="space-y-2" aria-busy="true">
              <div className="h-24 animate-pulse rounded-large bg-neutral-muted motion-reduce:animate-none" />
              <p className="m-0 text-body-small text-muted">Commit activity is being calculated.</p>
            </div>
          ) : chart.error ? (
            <div role="alert" className="flex items-start gap-3 rounded-medium border border-danger-muted bg-danger-muted px-3 py-2 text-body-ui text-default">
              <p className="m-0 min-w-0 flex-1 break-words">{chart.error}</p>
              <button
                type="button"
                onClick={() => setChartReload((value) => value + 1)}
                className="shrink-0 rounded-small px-2 py-0.5 text-body-small font-medium text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
              >
                Retry
              </button>
            </div>
          ) : !chart.signedIn ? (
            <GithubSignInPrompt message={chart.reason ?? GITHUB_SIGN_IN_MESSAGE} />
          ) : chartTotal === 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <p className={chart.reason ? 'm-0 break-words text-muted' : 'm-0 text-muted'} role={chart.reason ? 'alert' : undefined}>
                {chart.reason ?? 'No activity in the past 6 months.'}
              </p>
              {chart.reason ? (
                <button
                  type="button"
                  onClick={() => setChartReload((value) => value + 1)}
                  className="rounded-small px-2 py-0.5 text-body-small font-medium text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
                >
                  Retry
                </button>
              ) : null}
            </div>
          ) : (
            <div className="rounded-large border border-default bg-default p-3">
              <RepositoryActivityChart points={chartPoints} total={chartTotal} />
              {chart.partial && chart.reason ? <p className="mt-2 mb-0 text-caption text-muted">{chart.reason}</p> : null}
            </div>
          )}
        </section>

        <section className="space-y-2">
          <h2 className="text-body-medium font-semibold">Recent activity</h2>
          {feedLoading || feed === null ? (
            <div className="space-y-2" aria-busy="true">
              <div className="h-6 w-2/3 animate-pulse rounded-medium bg-neutral-muted motion-reduce:animate-none" />
              <div className="h-6 w-1/2 animate-pulse rounded-medium bg-neutral-muted motion-reduce:animate-none" />
            </div>
          ) : feed.error ? (
            <div role="alert" className="flex items-start gap-3 rounded-medium border border-danger-muted bg-danger-muted px-3 py-2 text-body-ui text-default">
              <p className="m-0 min-w-0 flex-1 break-words">{feed.error}</p>
              <button
                type="button"
                onClick={() => setFeedReload((value) => value + 1)}
                className="shrink-0 rounded-small px-2 py-0.5 text-body-small font-medium text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
              >
                Retry
              </button>
            </div>
          ) : feed.items.length > 0 ? (
            <>
              {!feed.signedIn ? (
                <GithubSignInPrompt
                  compact
                  message={feed.reason ?? GITHUB_SIGN_IN_MESSAGE}
                  description="Local workspace and session activity is shown below."
                />
              ) : null}
              <ul className="m-0 flex list-none flex-col gap-1 p-0" aria-label="Recent activity">
                {feed.items.map((item) => (
                  <li
                    key={item.id}
                    className={`${ACTIVITY_READ_TRACKING_CLASSES.listRow} flex min-w-0 items-start gap-3 rounded-medium px-3 py-2 hover:bg-muted`}
                  >
                    <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center text-muted">
                      <ActivityKindIcon kind={item.kind} size={16} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <RecentActivityTitle item={item} />
                      <span className="mt-0.5 block truncate text-body-small text-muted">
                        {[item.actor, item.detail].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <time
                      className="shrink-0 text-caption text-muted"
                      dateTime={new Date(item.timestamp).toISOString()}
                      title={formatTimestampTitle(item.timestamp)}
                    >
                      {formatRelativeTime(item.timestamp)}
                    </time>
                  </li>
                ))}
              </ul>
            </>
          ) : !feed.signedIn ? (
            <GithubSignInPrompt compact message={feed.reason ?? GITHUB_SIGN_IN_MESSAGE} />
          ) : feed.reason ? (
            <p className="m-0 break-words text-muted" role="alert">
              {feed.reason}
            </p>
          ) : (
            <p className="text-muted">No recent activity.</p>
          )}
        </section>
      </div>
    </div>
  );
}
