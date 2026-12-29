import { MY_WORK_GROUPS, type MyWorkItem } from '@shared/domain/inbox';
import { MyWorkItemRow } from './MyWorkItemRow';

export interface MyWorkListProps {
  items: MyWorkItem[];
  grouped: boolean;
  onMarkRead?: (item: MyWorkItem) => void;
  markingItemId?: string | null;
}

export function MyWorkList({ items, grouped, onMarkRead, markingItemId }: MyWorkListProps) {
  if (!grouped) {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto" role="region" aria-label="My work items">
        <div className="flex flex-col">
          {items.map((item) => (
            <MyWorkItemRow key={item.id} item={item} onMarkRead={onMarkRead} markingRead={markingItemId === item.id} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto" role="region" aria-label="My work items">
      <div className="flex flex-col pb-4">
        {MY_WORK_GROUPS.map((group) => {
          const groupItems = items.filter((item) => item.group === group.id);
          if (groupItems.length === 0) return null;
          return (
            <section key={group.id} aria-label={group.label} className="flex flex-col">
              <div className="flex items-center gap-2 px-3 pt-3 pb-1">
                <h2 className="text-caption font-medium text-muted">{group.label}</h2>
                <span className="text-caption text-muted">{groupItems.length}</span>
              </div>
              {groupItems.map((item) => (
                <MyWorkItemRow key={item.id} item={item} onMarkRead={onMarkRead} markingRead={markingItemId === item.id} />
              ))}
            </section>
          );
        })}
      </div>
    </div>
  );
}
