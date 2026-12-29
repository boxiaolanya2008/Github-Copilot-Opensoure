import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ActivityKindIcon } from '@/features/activity/ActivityKindIcon';
import { ActivityTicker, ACTIVITY_READ_TRACKING_CLASSES } from '@/features/activity/ActivityTicker';
import {
  buildActivityChartPoints,
  demoActivityWeeks,
  loadRecentActivity,
  loadRepositoryActivity,
  type RecentActivityItem,
  type RepositoryActivityState,
} from '@/features/activity/activityData';
import { RepositoryActivityChart } from '@/features/activity/RepositoryActivityChart';
import { formatRelativeTime, formatTimestampTitle } from '@/features/activity/formatRelativeTime';

function trackTicker(activity: RepositoryActivityState | null, loading: boolean, total: number | null): string {
  if (loading || activity === null) return 'Waiting for activity…';
  if (activity.status === 'processing') return 'Commit activity is being calculated.';
  if (activity.status === 'error') return activity.error;
  if (total === 0) return 'No activity in the past 6 months.';
  const value = total ?? 0;
  return `${value.toLocaleString()} ${value === 1 ? 'commit' : 'commits'} in the last 6 months`;
}

export default function ActivityPage() {
  const { owner, repo } = useParams<{ owner?: string; repo?: string }>();
  const [activity, setActivity] = useState<RepositoryActivityState | null>(null);
  const [recentItems, setRecentItems] = useState<RecentActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [nowSeconds] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    void loadRepositoryActivity(owner, repo, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setActivity(result.activity);
      setLoading(false);
    });
    void loadRecentActivity(owner, repo, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setRecentItems(result.items);
    });
    return () => controller.abort();
  }, [owner, repo]);

  const points = useMemo(() => {
    const weeks = activity && activity.status === 'ready' ? activity.weeks : demoActivityWeeks();
    return buildActivityChartPoints(weeks, nowSeconds);
  }, [activity, nowSeconds]);

  const total = useMemo(() => points.reduce((sum, point) => sum + point.value, 0), [points]);
  const tickerText = trackTicker(activity, loading, activity && activity.status === 'ready' ? total : null);

  return (
    <div className="@container relative flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
      <header
        className="flex h-11 shrink-0 items-center gap-2 border-b border-transparent pr-[var(--view-header-trailing-inset,12px)] pl-[var(--content-leading-inset)]"
        data-content-leading-inset=""
        data-f6-nav=""
        aria-label={owner && repo ? `${owner}/${repo} activity` : 'Activity'}
      >
        <div className="flex min-w-0 items-baseline pl-[max(0px,calc(14px-var(--content-leading-inset)))] text-body-medium">
          <h1 className="text-body-medium font-medium">Activity</h1>
        </div>
        <div className="min-w-0 flex-1 text-right">
          <ActivityTicker text={tickerText} className="max-w-full text-body-small text-muted" minDisplayMs={600} />
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-6 px-4 py-4">
        <section className="space-y-1">
          <h2 className="text-body-medium font-semibold">Activity</h2>
          {activity?.status === 'processing' || loading ? (
            <div className="space-y-2" aria-busy="true">
              <div className="h-24 animate-pulse rounded-large bg-neutral-muted motion-reduce:animate-none" />
              <p className="m-0 text-body-small text-muted">Commit activity is being calculated.</p>
            </div>
          ) : activity?.status === 'error' ? (
            <p className="break-words text-muted" role="alert" data-selectable="true">
              {activity.error}
            </p>
          ) : total === 0 ? (
            <p className="text-muted">No activity in the past 6 months.</p>
          ) : (
            <div className="rounded-large border border-default bg-default p-3">
              <RepositoryActivityChart points={points} total={total} />
            </div>
          )}
        </section>

        <section className="space-y-2">
          <h2 className="text-body-medium font-semibold">Recent activity</h2>
          <ul className="m-0 flex list-none flex-col gap-1 p-0" aria-label="Recent activity">
            {recentItems.map((item) => (
              <li
                key={item.id}
                className={`${ACTIVITY_READ_TRACKING_CLASSES.listRow} flex min-w-0 items-start gap-3 rounded-medium px-3 py-2 hover:bg-muted`}
              >
                <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center text-muted">
                  <ActivityKindIcon kind={item.kind} size={16} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body-ui font-medium text-default">{item.title}</span>
                  <span className="mt-0.5 block truncate text-body-small text-muted">{item.detail}</span>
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
        </section>
      </div>
    </div>
  );
}
