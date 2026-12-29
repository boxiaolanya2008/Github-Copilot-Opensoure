import type { WorkItemKind, WorkItemPriority } from '@shared/domain/workItems';
import {
  WORK_ITEM_KINDS,
  WORK_ITEM_KIND_LABELS,
  WORK_ITEM_PRIORITY_LABELS,
  WORK_ITEM_PRIORITY_ORDER,
} from '@shared/domain/workItems';
import type { WorkItemGroupBy } from './WorkItemBoard';

export interface MyWorkToolbarProps {
  search: string;
  kind: WorkItemKind | 'all';
  priority: WorkItemPriority | 'all';
  groupBy: WorkItemGroupBy;
  hideDone: boolean;
  hasActiveFilters: boolean;
  onSearchChange: (value: string) => void;
  onKindChange: (value: WorkItemKind | 'all') => void;
  onPriorityChange: (value: WorkItemPriority | 'all') => void;
  onGroupByChange: (value: WorkItemGroupBy) => void;
  onHideDoneChange: (value: boolean) => void;
  onReset: () => void;
}

export function MyWorkToolbar({
  search,
  kind,
  priority,
  groupBy,
  hideDone,
  hasActiveFilters,
  onSearchChange,
  onKindChange,
  onPriorityChange,
  onGroupByChange,
  onHideDoneChange,
  onReset,
}: MyWorkToolbarProps) {
  return (
    <div className="mw-toolbar" role="search" aria-label="My work filters">
      <input
        className="ui-input mw-search"
        type="search"
        placeholder="Search work items…"
        value={search}
        onChange={(event) => onSearchChange(event.target.value)}
        aria-label="Search work items"
      />

      <label className="mw-filter-field">
        <span className="mw-filter-label">Type</span>
        <select className="ui-select" value={kind} onChange={(event) => onKindChange(event.target.value as WorkItemKind | 'all')} aria-label="Filter by type">
          <option value="all">All types</option>
          {WORK_ITEM_KINDS.map((value) => (
            <option key={value} value={value}>
              {WORK_ITEM_KIND_LABELS[value]}
            </option>
          ))}
        </select>
      </label>

      <label className="mw-filter-field">
        <span className="mw-filter-label">Priority</span>
        <select
          className="ui-select"
          value={priority}
          onChange={(event) => onPriorityChange(event.target.value as WorkItemPriority | 'all')}
          aria-label="Filter by priority"
        >
          <option value="all">All priorities</option>
          {WORK_ITEM_PRIORITY_ORDER.map((value) => (
            <option key={value} value={value}>
              {WORK_ITEM_PRIORITY_LABELS[value]}
            </option>
          ))}
        </select>
      </label>

      <div className="mw-group-toggle" role="group" aria-label="Group board by">
        <span className="mw-filter-label">Group by</span>
        <div className="wi-segmented">
          {(['status', 'priority'] as WorkItemGroupBy[]).map((value) => (
            <button
              key={value}
              type="button"
              className={`wi-segmented-btn${groupBy === value ? ' is-active' : ''}`}
              aria-pressed={groupBy === value}
              onClick={() => onGroupByChange(value)}
            >
              {value === 'status' ? 'Status' : 'Priority'}
            </button>
          ))}
        </div>
      </div>

      <label className="mw-checkbox">
        <input type="checkbox" checked={hideDone} onChange={(event) => onHideDoneChange(event.target.checked)} />
        <span>Hide done</span>
      </label>

      {hasActiveFilters && (
        <button type="button" className="ui-btn ui-btn--ghost mw-reset" onClick={onReset}>
          Reset
        </button>
      )}
    </div>
  );
}
