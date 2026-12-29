import type { WorkItem } from '@shared/domain/workItems';
import { WORK_ITEM_KIND_LABELS, WORK_ITEM_PRIORITY_LABELS } from '@shared/domain/workItems';
import { formatDueDate, isOverdue, timeAgo } from './format';
import { initials } from '../workItems/format';

export interface WorkItemCardProps {
  item: WorkItem;
  selected: boolean;
  onSelect: (id: string) => void;
}

export function WorkItemCard({ item, selected, onSelect }: WorkItemCardProps) {
  const overdue = item.status !== 'done' && isOverdue(item.dueAt);
  return (
    <li className={`mw-card${selected ? ' is-selected' : ''}`}>
      <button type="button" className="mw-card-button" onClick={() => onSelect(item.id)} aria-pressed={selected}>
        <div className="mw-card-top">
          <span className={`mw-kind mw-kind--${item.kind}`}>{WORK_ITEM_KIND_LABELS[item.kind]}</span>
          <span className={`mw-priority mw-priority--${item.priority}`}>{WORK_ITEM_PRIORITY_LABELS[item.priority]}</span>
        </div>
        <div className="mw-card-title">{item.title}</div>
        {item.subtitle && <div className="mw-card-subtitle">{item.subtitle}</div>}
        <div className="mw-card-footer">
          <span className="mw-card-repo">
            <span className="ui-avatar mw-repo-avatar" aria-hidden="true">
              {initials(item.repoId.split('/')[0] ?? item.repoId)}
            </span>
            {item.repoId}
          </span>
          <span className={`mw-card-due${overdue ? ' is-overdue' : ''}`}>
            {overdue ? 'Overdue · ' : ''}
            {formatDueDate(item.dueAt)}
          </span>
        </div>
        <div className="mw-card-updated subtle">Updated {timeAgo(item.updatedAt)}</div>
      </button>
    </li>
  );
}
