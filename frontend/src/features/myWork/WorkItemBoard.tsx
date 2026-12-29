import type { WorkItem, WorkItemPriority, WorkItemStatus } from '@shared/domain/workItems';
import {
  WORK_ITEM_PRIORITY_LABELS,
  WORK_ITEM_PRIORITY_ORDER,
  WORK_ITEM_STATUS_LABELS,
  WORK_ITEM_STATUS_ORDER,
} from '@shared/domain/workItems';
import { WorkItemCard } from './WorkItemCard';

export type WorkItemGroupBy = 'status' | 'priority';

export interface WorkItemBoardProps {
  items: WorkItem[];
  groupBy: WorkItemGroupBy;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

interface BoardColumn {
  id: string;
  label: string;
  items: WorkItem[];
}

export function buildBoardColumns(items: WorkItem[], groupBy: WorkItemGroupBy): BoardColumn[] {
  if (groupBy === 'priority') {
    return WORK_ITEM_PRIORITY_ORDER.map((priority: WorkItemPriority) => ({
      id: priority,
      label: WORK_ITEM_PRIORITY_LABELS[priority],
      items: items.filter((item) => item.priority === priority),
    }));
  }
  return WORK_ITEM_STATUS_ORDER.map((status: WorkItemStatus) => ({
    id: status,
    label: WORK_ITEM_STATUS_LABELS[status],
    items: items.filter((item) => item.status === status),
  }));
}

export function WorkItemBoard({ items, groupBy, selectedId, onSelect }: WorkItemBoardProps) {
  const columns = buildBoardColumns(items, groupBy);
  return (
    <div className="mw-board" role="region" aria-label="Work items board">
      {columns.map((column) => (
        <section key={column.id} className={`mw-column mw-column--${column.id}`} aria-label={`${column.label} column`}>
          <header className="mw-column-head">
            <span className="mw-column-title">{column.label}</span>
            <span className="mw-column-count">{column.items.length}</span>
          </header>
          {column.items.length === 0 ? (
            <p className="mw-column-empty muted">Nothing here</p>
          ) : (
            <ul className="mw-column-list">
              {column.items.map((item) => (
                <WorkItemCard key={item.id} item={item} selected={item.id === selectedId} onSelect={onSelect} />
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
