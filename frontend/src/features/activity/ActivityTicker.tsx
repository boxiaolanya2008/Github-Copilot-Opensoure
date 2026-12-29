import { useEffect, useState } from 'react';
import { cx, timeAgo } from '@/lib/utils';
import { ACTIVITY_KIND_META } from './types';
import { loadActivityFeed } from './activityData';
import type { ActivityEntry } from './types';

export interface ActivityTickerProps {
  entries?: ActivityEntry[];
  limit?: number;
  loading?: boolean;
  className?: string;
}

export function ActivityTicker({ entries, limit = 10, loading = false, className }: ActivityTickerProps) {
  const [fetched, setFetched] = useState<ActivityEntry[] | null>(entries ? null : []);
  const [fetching, setFetching] = useState(!entries);

  useEffect(() => {
    if (entries) return;
    let cancelled = false;
    setFetching(true);
    void loadActivityFeed().then((result) => {
      if (cancelled) return;
      setFetched(result.entries);
      setFetching(false);
    });
    return () => {
      cancelled = true;
    };
  }, [entries]);

  const items = (entries ?? fetched ?? []).slice(0, limit);
  const isLoading = loading || fetching;
  const trackItems = items.length > 0 ? [...items, ...items] : [];

  if (!isLoading && items.length === 0) return null;

  return (
    <section className={cx('activity-ticker', className)} aria-label="Recent activity">
      <span className="activity-ticker-label">Latest</span>
      <div className="activity-ticker-viewport">
        {isLoading ? (
          <div className="activity-ticker-track is-static" aria-hidden="true">
            {Array.from({ length: 5 }, (_, index) => (
              <span className="activity-ticker-skeleton" key={index} />
            ))}
          </div>
        ) : (
          <div className="activity-ticker-track">
            {trackItems.map((entry, index) => {
              const meta = ACTIVITY_KIND_META[entry.kind];
              return (
                <span
                  className="activity-ticker-item"
                  key={`${entry.id}-${index}`}
                  aria-hidden={index >= items.length ? true : undefined}
                >
                  <span className={`activity-ticker-glyph is-${entry.kind}`} aria-hidden="true">
                    {meta.glyph}
                  </span>
                  <span className="activity-ticker-actor">{entry.actor}</span>
                  <span className="activity-ticker-title">{entry.title}</span>
                  <span className="activity-ticker-time">{timeAgo(entry.timestamp)}</span>
                </span>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
