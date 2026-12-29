import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { subscribe } from '@/lib/transport';
import {
  WORK_ITEM_EVENTS,
  type WorkItemKind,
  type WorkItemPatch,
  type WorkItemPriority,
} from '@shared/domain/workItems';
import { MyWorkToolbar } from '../features/myWork/MyWorkToolbar';
import { WorkItemBoard, type WorkItemGroupBy } from '../features/myWork/WorkItemBoard';
import { WorkItemDetailPane } from '../features/myWork/WorkItemDetailPane';
import { isOverdue } from '../features/myWork/format';
import { loadMyWork, patchWorkItem, useMyWorkState } from '../features/myWork/myWorkStore';
import '../features/workItems/workItems.css';
import '../features/myWork/myWork.css';

function BoardSkeleton() {
  return (
    <div className="mw-board mw-board--skeleton" aria-hidden="true">
      {[0, 1, 2, 3].map((column) => (
        <div key={column} className="mw-column">
          <span className="ui-skeleton mw-skeleton-head" />
          {[0, 1].map((card) => (
            <span key={card} className="ui-skeleton mw-skeleton-card" />
          ))}
        </div>
      ))}
    </div>
  );
}

export default function MyWorkPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedId = searchParams.get('item');

  const items = useMyWorkState((state) => state.items);
  const loading = useMyWorkState((state) => state.loading);
  const error = useMyWorkState((state) => state.error);
  const loaded = useMyWorkState((state) => state.loaded);

  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<WorkItemKind | 'all'>('all');
  const [priority, setPriority] = useState<WorkItemPriority | 'all'>('all');
  const [groupBy, setGroupBy] = useState<WorkItemGroupBy>('status');
  const [hideDone, setHideDone] = useState(false);

  useEffect(() => {
    void loadMyWork();
  }, []);

  useEffect(() => subscribe(WORK_ITEM_EVENTS.myWorkChanged, () => void loadMyWork()), []);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return items.filter((item) => {
      if (hideDone && item.status === 'done') return false;
      if (kind !== 'all' && item.kind !== kind) return false;
      if (priority !== 'all' && item.priority !== priority) return false;
      if (query) {
        const haystack = `${item.title}\n${item.subtitle}\n${item.repoId}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [items, hideDone, kind, priority, search]);

  const stats = useMemo(() => {
    const open = items.filter((item) => item.status !== 'done');
    return {
      total: items.length,
      active: open.length,
      inReview: items.filter((item) => item.status === 'in_review').length,
      overdue: open.filter((item) => isOverdue(item.dueAt)).length,
      done: items.filter((item) => item.status === 'done').length,
    };
  }, [items]);

  const selected = selectedId ? items.find((item) => item.id === selectedId) ?? null : null;
  const hasActiveFilters = search.trim() !== '' || kind !== 'all' || priority !== 'all' || hideDone;

  const selectItem = (id: string) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set('item', id);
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
    setSearch('');
    setKind('all');
    setPriority('all');
    setHideDone(false);
  };

  const handleSave = async (id: string, patch: WorkItemPatch) => patchWorkItem(id, patch);

  return (
    <div className="page mw-page">
      <header className="page-header">
        <div>
          <h1>My work</h1>
          <p className="page-subtitle">Issues, pull requests, reviews and security alerts assigned to you.</p>
        </div>
        <div className="mw-stats" aria-label="Work summary">
          <div className="mw-stat">
            <span className="mw-stat-value">{stats.active}</span>
            <span className="mw-stat-label">Active</span>
          </div>
          <div className="mw-stat">
            <span className="mw-stat-value">{stats.inReview}</span>
            <span className="mw-stat-label">In review</span>
          </div>
          <div className={`mw-stat${stats.overdue > 0 ? ' is-overdue' : ''}`}>
            <span className="mw-stat-value">{stats.overdue}</span>
            <span className="mw-stat-label">Overdue</span>
          </div>
          <div className="mw-stat">
            <span className="mw-stat-value">{stats.done}</span>
            <span className="mw-stat-label">Done</span>
          </div>
        </div>
      </header>

      <MyWorkToolbar
        search={search}
        kind={kind}
        priority={priority}
        groupBy={groupBy}
        hideDone={hideDone}
        hasActiveFilters={hasActiveFilters}
        onSearchChange={setSearch}
        onKindChange={setKind}
        onPriorityChange={setPriority}
        onGroupByChange={setGroupBy}
        onHideDoneChange={setHideDone}
        onReset={resetFilters}
      />

      {error && (
        <div className="ui-banner ui-banner--danger mw-inline-error" role="alert">
          <span>Could not load your work. {error}</span>
          <button type="button" className="ui-btn ui-btn--sm" onClick={() => void loadMyWork()}>
            Retry
          </button>
        </div>
      )}

      <div className="mw-layout">
        <div className="mw-main">
          {loading && !loaded && <BoardSkeleton />}

          {!loading && loaded && error && items.length === 0 && (
            <div className="ui-error">
              <strong>My work is unavailable</strong>
              <span>{error}</span>
              <button type="button" className="ui-btn" onClick={() => void loadMyWork()}>
                Retry
              </button>
            </div>
          )}

          {loaded && items.length === 0 && !error && (
            <div className="ui-empty">
              <strong>Nothing here</strong>
              <span>Work items assigned to you will appear on this board.</span>
            </div>
          )}

          {items.length > 0 && filtered.length === 0 && (
            <div className="ui-empty">
              <strong>No work items match these filters</strong>
              <span>Clear the search or filters to see the whole board.</span>
              <button type="button" className="ui-btn" onClick={resetFilters}>
                Reset filters
              </button>
            </div>
          )}

          {filtered.length > 0 && (
            <WorkItemBoard items={filtered} groupBy={groupBy} selectedId={selectedId} onSelect={selectItem} />
          )}
        </div>

        {selected && <WorkItemDetailPane item={selected} onClose={clearSelection} onSave={handleSave} />}
      </div>
    </div>
  );
}
