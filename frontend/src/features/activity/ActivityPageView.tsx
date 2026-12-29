import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ACTIVITY_KIND_META, ACTIVITY_KIND_ORDER, type ActivityEntry, type ActivityFeedResult, type ActivityFilter } from './types';
import { loadActivityFeed } from './activityData';
import { ActivityFilterTabs, ActivityTimeline } from './ActivityTimeline';
import { ActivityTicker } from './ActivityTicker';
import './activity.css';

type ActivityRouteParams = {
  owner?: string;
  repo?: string;
};

function filterCounts(entries: ActivityEntry[]): Record<ActivityFilter, number> {
  const counts: Record<ActivityFilter, number> = {
    all: entries.length,
    session: 0,
    pull_request: 0,
    issue: 0,
    commit: 0,
  };
  for (const entry of entries) counts[entry.kind] += 1;
  return counts;
}

export function ActivityPageView() {
  const params = useParams<ActivityRouteParams>();
  const owner = params.owner ?? undefined;
  const repo = params.repo ?? undefined;
  const repoSlug = owner && repo ? `${owner}/${repo}` : null;

  const [feed, setFeed] = useState<ActivityFeedResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<ActivityFilter>('all');
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setFeed(null);
    loadActivityFeed({ owner, repo })
      .then((result) => {
        if (cancelled) return;
        setFeed(result);
      })
      .catch((reason: unknown) => {
        if (cancelled) return;
        setError(reason instanceof Error ? reason.message : 'Unable to load activity');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [owner, repo, reloadToken]);

  const refresh = useCallback(() => setReloadToken((token) => token + 1), []);

  const allEntries = feed?.entries ?? [];
  const counts = useMemo(() => filterCounts(allEntries), [allEntries]);
  const visibleEntries = useMemo(
    () => (filter === 'all' ? allEntries : allEntries.filter((entry) => entry.kind === filter)),
    [allEntries, filter],
  );

  const failedLabels = (feed?.failedSources ?? []).map((kind) => ACTIVITY_KIND_META[kind].pluralLabel).join(', ');

  return (
    <div className="page activity-page">
      <header className="page-header">
        <div>
          <h1>Activity</h1>
          <p className="page-subtitle">
            {repoSlug
              ? `Recent sessions, pull requests, issues, and commits for ${repoSlug}.`
              : 'Recent sessions, pull requests, issues, and commits across your workspace.'}
          </p>
        </div>
        <div className="row">
          {repoSlug ? <span className="ui-badge">{repoSlug}</span> : null}
          {feed?.source === 'demo' ? <span className="ui-badge ui-badge--warning">Sample data</span> : null}
          <button type="button" className="ui-btn" onClick={refresh} disabled={loading}>
            Refresh
          </button>
        </div>
      </header>

      {!loading && !error ? (
        <ActivityTicker entries={allEntries} loading={loading} limit={8} className="activity-page-ticker" />
      ) : null}

      {feed?.source === 'demo' && !loading ? (
        <div className="activity-notice" role="status">
          Workspace activity is unavailable{failedLabels ? ` (${failedLabels})` : ''}. Showing sample activity so the timeline stays
          usable.
        </div>
      ) : null}

      {error ? (
        <div className="activity-error" role="alert">
          <div>
            <strong>Couldn&apos;t load activity</strong>
            <p className="muted">{error}</p>
          </div>
          <button type="button" className="ui-btn" onClick={refresh}>
            Try again
          </button>
        </div>
      ) : (
        <>
          <ActivityFilterTabs value={filter} onChange={setFilter} counts={counts} />
          <ActivityTimeline entries={visibleEntries} loading={loading} filter={filter} />
        </>
      )}
    </div>
  );
}

export default ActivityPageView;
