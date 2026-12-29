import { useMemo } from 'react';
import { cx, formatDateTime, timeAgo } from '@/lib/utils';
import { ACTIVITY_KIND_META, ACTIVITY_KIND_ORDER, type ActivityDayGroup, type ActivityFilter } from './types';
import { groupActivityByDay } from './activityData';
import type { ActivityEntry } from './types';

export interface ActivityFilterTabsProps {
  value: ActivityFilter;
  onChange: (filter: ActivityFilter) => void;
  counts: Record<ActivityFilter, number>;
}

export function ActivityFilterTabs({ value, onChange, counts }: ActivityFilterTabsProps) {
  const options: Array<{ value: ActivityFilter; label: string }> = [
    { value: 'all', label: 'All' },
    ...ACTIVITY_KIND_ORDER.map((kind) => ({ value: kind as ActivityFilter, label: ACTIVITY_KIND_META[kind].pluralLabel })),
  ];
  return (
    <div className="activity-filter-tabs" role="tablist" aria-label="Filter activity by type">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={value === option.value}
          className={cx('activity-filter-tab', value === option.value && 'is-active')}
          onClick={() => onChange(option.value)}
        >
          <span>{option.label}</span>
          <span className="activity-filter-count">{counts[option.value] ?? 0}</span>
        </button>
      ))}
    </div>
  );
}

export interface ActivityTimelineProps {
  entries: ActivityEntry[];
  loading: boolean;
  filter: ActivityFilter;
}

export function ActivityTimeline({ entries, loading, filter }: ActivityTimelineProps) {
  const groups = useMemo<ActivityDayGroup[]>(() => groupActivityByDay(entries), [entries]);

  if (loading) {
    return (
      <div className="activity-timeline" aria-busy="true" aria-label="Loading activity">
        {Array.from({ length: 3 }, (_, groupIndex) => (
          <div className="activity-day" key={groupIndex}>
            <div className="activity-skeleton-heading" />
            <div className="activity-day-list">
              {Array.from({ length: groupIndex === 0 ? 3 : 2 }, (_, rowIndex) => (
                <div className="activity-row-inner activity-row-skeleton" key={rowIndex}>
                  <span className="activity-skeleton-icon" />
                  <span className="activity-skeleton-lines">
                    <span className="activity-skeleton-line is-wide" />
                    <span className="activity-skeleton-line" />
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (groups.length === 0) {
    return (
      <div className="activity-empty">
        <span className="activity-empty-glyph" aria-hidden="true">
          ∿
        </span>
        <h2>{filter === 'all' ? 'No recent activity' : 'Nothing matches this filter'}</h2>
        <p className="muted">
          {filter === 'all'
            ? 'Sessions, pull requests, issues, and commits will show up here as they happen.'
            : `There are no ${ACTIVITY_KIND_META[filter].pluralLabel.toLowerCase()} in this activity feed yet.`}
        </p>
      </div>
    );
  }

  return (
    <div className="activity-timeline">
      {groups.map((group) => (
        <section className="activity-day" key={group.key} aria-label={group.label}>
          <h2 className="activity-day-heading">{group.label}</h2>
          <ol className="activity-day-list">
            {group.entries.map((entry) => {
              const meta = ACTIVITY_KIND_META[entry.kind];
              return (
                <li className={`activity-row is-${entry.kind}`} key={entry.id}>
                  <span className={`activity-row-glyph is-${entry.kind}`} aria-hidden="true">
                    {meta.glyph}
                  </span>
                  <div className="activity-row-body">
                    <div className="activity-row-title-line">
                      <span className="activity-row-title">{entry.title}</span>
                      {entry.reference ? <span className="activity-row-reference mono">{entry.reference}</span> : null}
                    </div>
                    <div className="activity-row-meta">
                      <span className={`ui-badge activity-row-badge is-${entry.tone}`}>{meta.label}</span>
                      <span className="activity-row-detail">{entry.detail}</span>
                      {entry.repo ? <span className="activity-row-repo">{entry.repo}</span> : null}
                    </div>
                  </div>
                  <div className="activity-row-side">
                    <span className="activity-row-actor">{entry.actor}</span>
                    <time className="activity-row-time" dateTime={entry.timestamp} title={formatDateTime(entry.timestamp)}>
                      {timeAgo(entry.timestamp)}
                    </time>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
