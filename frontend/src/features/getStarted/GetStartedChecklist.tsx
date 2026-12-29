import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { HOME_CHECKLIST_ITEMS, type HomeChecklistItemDefinition } from '@shared/domain/search';
import { useRepositoryStore } from '@/stores/repositoryStore';
import { useSessionStore } from '@/stores/sessionStore';
import { useWorkspaceStore } from '@/stores/workspaceStore';
import { CheckIcon, ChevronDownIcon, CircleIcon } from '@/features/home/icons';
import { GET_STARTED_ITEM_META } from './checklistConfig';

interface ChecklistItemProps {
  item: HomeChecklistItemDefinition;
  completed: boolean;
  recommended: boolean;
  onSelect: (item: HomeChecklistItemDefinition) => void;
}

function ChecklistItem({ item, completed, recommended, onSelect }: ChecklistItemProps) {
  const meta = GET_STARTED_ITEM_META[item.id];
  const statusClass = `mt-0.5 flex shrink-0 ${completed ? 'text-success' : 'text-muted'}`;
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(item)}
        aria-label={item.title}
        data-completed={completed || undefined}
        className="group/item flex w-full cursor-pointer items-start gap-3 rounded-medium bg-transparent p-2 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default aria-disabled:cursor-default aria-disabled:opacity-60"
      >
        <span aria-hidden="true" className={statusClass}>
          {completed ? <CheckIcon size={16} /> : <CircleIcon size={16} />}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className={`text-body-ui ${completed ? 'text-muted line-through' : 'text-default'}`}>{item.title}</span>
          <span className="flex flex-col">
            {recommended ? (
              <span className="text-body-small text-accent">
                Suggested next
                <span className="sr-only">. </span>
              </span>
            ) : null}
            <span className="text-body-small text-muted">
              <span className="sr-only">{completed ? 'Completed. ' : 'Not completed. '}</span>
              {item.description}
            </span>
          </span>
        </span>
        {meta ? (
          <span aria-hidden="true" className="mt-0.5 flex shrink-0 text-muted">
            {meta.icon}
          </span>
        ) : null}
      </button>
    </li>
  );
}

export function useGetStartedProgress() {
  const sessionCount = useSessionStore((state) => state.sessions.size);
  const workspaceCount = useWorkspaceStore((state) => state.workspaceOrder.length);
  const repositoryCount = useRepositoryStore((state) => state.repositories.length);
  return useMemo(() => {
    const ids = new Set<string>();
    if (sessionCount > 0) ids.add('start-session');
    if (workspaceCount > 0 || repositoryCount > 0) ids.add('add-project');
    const completed = HOME_CHECKLIST_ITEMS.filter((item) => ids.has(item.id));
    const remaining = HOME_CHECKLIST_ITEMS.filter((item) => !ids.has(item.id));
    return { completed, remaining, totalCount: HOME_CHECKLIST_ITEMS.length, completedCount: completed.length };
  }, [sessionCount, workspaceCount, repositoryCount]);
}

export function GetStartedChecklist() {
  const navigate = useNavigate();
  const [showCompleted, setShowCompleted] = useState(false);
  const { completed, remaining, totalCount, completedCount } = useGetStartedProgress();

  const handleSelect = (item: HomeChecklistItemDefinition) => {
    const target = GET_STARTED_ITEM_META[item.id]?.path;
    if (target) navigate(target);
  };

  return (
    <section
      aria-labelledby="get-started-checklist-title"
      className="rounded-large border border-default p-4"
      data-get-started-checklist=""
    >
      <div className="flex flex-col gap-2">
        <h2 id="get-started-checklist-title" className="text-title-small font-semibold text-default">
          Get started
        </h2>
        <div
          role="progressbar"
          aria-label="Getting started progress"
          aria-valuemin={0}
          aria-valuemax={totalCount}
          aria-valuenow={completedCount}
          aria-valuetext={`${completedCount} of ${totalCount} complete`}
          className="flex flex-col gap-1"
        >
          <div className="flex items-center gap-2">
            <span className="relative block h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-neutral-muted">
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 rounded-full bg-accent-emphasis"
                style={{ width: `${totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0}%` }}
              />
            </span>
          </div>
          <p className="text-body-small text-muted" aria-hidden="true">
            {completedCount} of {totalCount} complete
          </p>
        </div>
      </div>
      <ul className="mt-3 grid grid-cols-1 gap-1 @lg:grid-cols-2">
        {remaining.map((item, index) => (
          <ChecklistItem
            key={item.id}
            item={item}
            completed={false}
            recommended={index === 0}
            onSelect={handleSelect}
          />
        ))}
      </ul>
      {completed.length > 0 ? (
        <div className="mt-3 border-t border-default pt-2">
          <button
            type="button"
            data-completed-toggle=""
            onClick={() => setShowCompleted((value) => !value)}
            aria-expanded={showCompleted}
            className="inline-flex items-center gap-1 rounded-medium px-2 py-1 text-body-small text-muted hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
          >
            <ChevronDownIcon
              size={16}
              className={showCompleted ? 'transition-transform duration-100' : '-rotate-90 transition-transform duration-100'}
            />
            Completed · {completed.length}
          </button>
          {showCompleted ? (
            <ul className="mt-2 grid grid-cols-1 gap-1 @lg:grid-cols-2">
              {completed.map((item) => (
                <ChecklistItem key={item.id} item={item} completed recommended={false} onSelect={handleSelect} />
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
