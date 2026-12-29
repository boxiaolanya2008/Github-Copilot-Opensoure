import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { subscribe } from '@/lib/transport';
import { formatDateTime } from '@/lib/utils';
import {
  INBOX_KIND_LABELS,
  INBOX_KIND_ORDER,
  WORK_ITEM_EVENTS,
  type InboxItem,
  type InboxKind,
} from '@shared/domain/workItems';
import { ActivityTicker } from '../features/workItems/ActivityTicker';
import { timeAgo } from '../features/workItems/format';
import {
  loadInbox,
  markEverythingRead,
  setInboxItemRead,
  useInboxState,
} from '../features/workItems/inboxStore';
import '../features/workItems/workItems.css';

function InboxSkeleton() {
  return (
    <div className="inbox-skeleton" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((row) => (
        <div key={row} className="inbox-skeleton-row">
          <span className="ui-skeleton inbox-skeleton-dot" />
          <div className="inbox-skeleton-lines">
            <span className="ui-skeleton wi-skeleton-title" />
            <span className="ui-skeleton wi-skeleton-meta" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function InboxPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedId = searchParams.get('item');

  const items = useInboxState((state) => state.items);
  const unreadCount = useInboxState((state) => state.unreadCount);
  const loading = useInboxState((state) => state.loading);
  const error = useInboxState((state) => state.error);
  const loaded = useInboxState((state) => state.loaded);
  const mutating = useInboxState((state) => state.mutating);

  const [kind, setKind] = useState<InboxKind | 'all'>('all');
  const [source, setSource] = useState('');

  useEffect(() => {
    void loadInbox();
  }, []);

  useEffect(() => subscribe(WORK_ITEM_EVENTS.inboxChanged, () => void loadInbox()), []);

  const sources = useMemo(() => [...new Set(items.map((item) => item.source))].sort((a, b) => a.localeCompare(b)), [items]);

  const kindCounts = useMemo(() => {
    const counts: Record<InboxKind, number> = {
      mention: 0,
      review_request: 0,
      assignment: 0,
      comment: 0,
      ci_failure: 0,
      security_alert: 0,
    };
    for (const item of items) {
      if (!item.read) counts[item.kind] += 1;
    }
    return counts;
  }, [items]);

  const filtered = useMemo(
    () => items.filter((item) => (kind === 'all' || item.kind === kind) && (source === '' || item.source === source)),
    [items, kind, source],
  );

  const selected = selectedId ? items.find((item) => item.id === selectedId) ?? null : null;
  const hasActiveFilters = kind !== 'all' || source !== '';

  const selectItem = (item: InboxItem) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set('item', item.id);
      return next;
    });
  };

  const clearSelection = () => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.delete('item');
      return next;
    });
  };

  const resetFilters = () => {
    setKind('all');
    setSource('');
  };

  return (
    <div className="page inbox-page">
      <header className="page-header">
        <div>
          <h1>Inbox</h1>
          <p className="page-subtitle">
            {unreadCount > 0 ? `${unreadCount} unread ${unreadCount === 1 ? 'item' : 'items'}` : 'You are all caught up.'}
          </p>
        </div>
        <button
          type="button"
          className="ui-btn ui-btn--primary"
          onClick={() => void markEverythingRead()}
          disabled={mutating || unreadCount === 0 || loading}
        >
          {mutating ? 'Updating…' : 'Mark all as read'}
        </button>
      </header>

      {error && (
        <div className="ui-banner ui-banner--danger inbox-inline-error" role="alert">
          <span>Could not load your inbox. {error}</span>
          <button type="button" className="ui-btn ui-btn--sm" onClick={() => void loadInbox()}>
            Retry
          </button>
        </div>
      )}

      <div className="inbox-tabs-bar">
        <div className="inbox-tabs" role="tablist" aria-label="Inbox kinds">
          <button
            type="button"
            role="tab"
            aria-selected={kind === 'all'}
            className={`inbox-tab${kind === 'all' ? ' is-active' : ''}`}
            onClick={() => setKind('all')}
          >
            All
            {unreadCount > 0 && <span className="inbox-tab-count">{unreadCount}</span>}
          </button>
          {INBOX_KIND_ORDER.map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={kind === value}
              className={`inbox-tab${kind === value ? ' is-active' : ''}`}
              onClick={() => setKind(value)}
            >
              {INBOX_KIND_LABELS[value]}
              {kindCounts[value] > 0 && <span className="inbox-tab-count">{kindCounts[value]}</span>}
            </button>
          ))}
        </div>

        <label className="inbox-source-filter">
          <span className="inbox-source-label">Source</span>
          <select className="ui-select" value={source} onChange={(event) => setSource(event.target.value)} aria-label="Filter by source">
            <option value="">All sources</option>
            {sources.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="inbox-layout">
        <div className="inbox-main">
          {loading && !loaded && <InboxSkeleton />}

          {!loading && loaded && error && items.length === 0 && (
            <div className="ui-error">
              <strong>Inbox is unavailable</strong>
              <span>{error}</span>
              <button type="button" className="ui-btn" onClick={() => void loadInbox()}>
                Retry
              </button>
            </div>
          )}

          {loaded && items.length === 0 && !error && (
            <div className="ui-empty">
              <strong>Inbox zero</strong>
              <span>Mentions, review requests and failing checks will show up here.</span>
            </div>
          )}

          {items.length > 0 && filtered.length === 0 && (
            <div className="ui-empty">
              <strong>No items match these filters</strong>
              <span>Try another kind or source.</span>
              <button type="button" className="ui-btn" onClick={resetFilters}>
                Reset filters
              </button>
            </div>
          )}

          {filtered.length > 0 && (
            <ul className="inbox-list" aria-label="Inbox items">
              {filtered.map((item) => (
                <li key={item.id} className={`inbox-row${item.read ? ' is-read' : ''}${selected?.id === item.id ? ' is-selected' : ''}`}>
                  <button type="button" className="inbox-row-button" onClick={() => selectItem(item)}>
                    <span className={`inbox-unread-dot${item.read ? '' : ' is-unread'}`} aria-label={item.read ? 'Read' : 'Unread'} />
                    <span className="inbox-row-main">
                      <span className="inbox-row-title">{item.title}</span>
                      <span className="inbox-row-meta">
                        <span className={`inbox-kind inbox-kind--${item.kind}`}>{INBOX_KIND_LABELS[item.kind]}</span>
                        <span>{item.source}</span>
                        <span aria-hidden="true">·</span>
                        <span>{timeAgo(item.createdAt)}</span>
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="ui-btn ui-btn--ghost ui-btn--sm inbox-row-toggle"
                    disabled={mutating}
                    onClick={() => void setInboxItemRead(item.id, !item.read)}
                  >
                    {item.read ? 'Mark unread' : 'Mark read'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="inbox-side">
          {selected && (
            <section className="ui-card inbox-detail" role="region" aria-label="Inbox item details">
              <header className="inbox-detail-head">
                <span className={`inbox-kind inbox-kind--${selected.kind}`}>{INBOX_KIND_LABELS[selected.kind]}</span>
                <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={clearSelection}>
                  Close
                </button>
              </header>
              <h2 className="inbox-detail-title">{selected.title}</h2>
              <dl className="inbox-detail-facts">
                <div>
                  <dt className="subtle">Source</dt>
                  <dd>{selected.source}</dd>
                </div>
                <div>
                  <dt className="subtle">Received</dt>
                  <dd>{formatDateTime(selected.createdAt)}</dd>
                </div>
                <div>
                  <dt className="subtle">Status</dt>
                  <dd>{selected.read ? 'Read' : 'Unread'}</dd>
                </div>
              </dl>
              <button
                type="button"
                className="ui-btn ui-btn--primary"
                disabled={mutating}
                onClick={() => void setInboxItemRead(selected.id, !selected.read)}
              >
                {selected.read ? 'Mark as unread' : 'Mark as read'}
              </button>
            </section>
          )}

          <ActivityTicker items={items} selectedId={selected?.id ?? null} onSelect={selectItem} />
        </div>
      </div>
    </div>
  );
}
