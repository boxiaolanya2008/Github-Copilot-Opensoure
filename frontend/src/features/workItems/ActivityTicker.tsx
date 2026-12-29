import type { InboxItem } from '@shared/domain/workItems';
import { INBOX_KIND_LABELS } from '@shared/domain/workItems';
import { timeAgo } from './format';

export interface ActivityTickerProps {
  items: InboxItem[];
  limit?: number;
  selectedId?: string | null;
  onSelect?: (item: InboxItem) => void;
}

export function ActivityTicker({ items, limit = 6, selectedId, onSelect }: ActivityTickerProps) {
  const recent = [...items]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, limit);

  return (
    <section className="wi-activity-ticker" aria-label="Activity ticker">
      <div className="wi-activity-ticker-head">
        <h3 className="wi-section-title">Recent activity</h3>
        <span className="subtle">{recent.length} latest</span>
      </div>
      {recent.length === 0 ? (
        <p className="muted wi-activity-empty">No recent activity.</p>
      ) : (
        <ul className="wi-activity-list">
          {recent.map((item) => {
            const interactive = Boolean(onSelect);
            const content = (
              <>
                <span className={`wi-activity-dot${item.read ? ' is-read' : ''}`} aria-hidden="true" />
                <span className="wi-activity-kind">{INBOX_KIND_LABELS[item.kind]}</span>
                <span className="wi-activity-title">{item.title}</span>
                <span className="wi-activity-time subtle">{timeAgo(item.createdAt)}</span>
              </>
            );
            return (
              <li key={item.id} className={item.id === selectedId ? 'is-selected' : undefined}>
                {interactive ? (
                  <button type="button" className="wi-activity-entry" onClick={() => onSelect?.(item)}>
                    {content}
                  </button>
                ) : (
                  <div className="wi-activity-entry">{content}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
