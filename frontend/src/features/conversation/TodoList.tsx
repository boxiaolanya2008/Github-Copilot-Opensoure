import type { ReactNode } from 'react';

export type PlanTodoStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled' | 'blocked';

export interface PlanTodoItem {
  id?: string;
  title?: string;
  content?: string;
  status?: PlanTodoStatus | string;
  done?: boolean;
  checked?: boolean;
  completed?: boolean;
}

interface TodoListProps {
  items: PlanTodoItem[];
  className?: string;
}

type NormalizedStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled' | 'blocked';

const STATUS_LABELS: Record<NormalizedStatus, string> = {
  pending: 'pending',
  in_progress: 'in progress',
  completed: 'done',
  cancelled: 'cancelled',
  blocked: 'blocked',
};

const STATUS_ALIASES: Record<string, NormalizedStatus> = {
  pending: 'pending',
  todo: 'pending',
  queued: 'pending',
  not_started: 'pending',
  'not-started': 'pending',
  in_progress: 'in_progress',
  'in-progress': 'in_progress',
  inprogress: 'in_progress',
  active: 'in_progress',
  current: 'in_progress',
  running: 'in_progress',
  started: 'in_progress',
  completed: 'completed',
  complete: 'completed',
  done: 'completed',
  finished: 'completed',
  cancelled: 'cancelled',
  canceled: 'cancelled',
  blocked: 'blocked',
  waiting: 'blocked',
};

export function normalizeTodoStatus(status: string | undefined): NormalizedStatus {
  if (!status) return 'pending';
  const key = status.trim().toLowerCase();
  return STATUS_ALIASES[key] ?? 'pending';
}

export function todoTitleOf(item: PlanTodoItem): string {
  if (typeof item.title === 'string' && item.title.trim().length > 0) return item.title.trim();
  if (typeof item.content === 'string' && item.content.trim().length > 0) return item.content.trim();
  return '';
}

function effectiveStatus(item: PlanTodoItem): NormalizedStatus {
  if (item.status !== undefined && item.status !== null && String(item.status).trim().length > 0) {
    return normalizeTodoStatus(String(item.status));
  }
  if (item.done === true || item.checked === true || item.completed === true) return 'completed';
  return 'pending';
}

function SvgBase({ size = 16, className, children }: { size?: number; className?: string; children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {children}
    </svg>
  );
}

function CompletedIcon({ className }: { className?: string }) {
  return (
    <SvgBase className={className}>
      <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="m5.2 8.2 1.9 1.9 3.7-3.9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </SvgBase>
  );
}

function PendingIcon({ className }: { className?: string }) {
  return (
    <SvgBase className={className}>
      <circle cx="8" cy="8" r="3" stroke="currentColor" strokeWidth="1.5" />
    </SvgBase>
  );
}

function BlockedIcon({ className }: { className?: string }) {
  return (
    <SvgBase className={className}>
      <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M3.4 3.4 12.6 12.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </SvgBase>
  );
}

function CancelledIcon({ className }: { className?: string }) {
  return (
    <SvgBase className={className}>
      <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M5 8h6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </SvgBase>
  );
}

function InProgressIcon({ className }: { className?: string }) {
  return (
    <SvgBase className={className}>
      <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
      <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </SvgBase>
  );
}

function StatusIcon({ status }: { status: NormalizedStatus }) {
  if (status === 'completed') return <CompletedIcon className="size-4 text-success" />;
  if (status === 'in_progress') return <InProgressIcon className="size-4 animate-spin text-muted" />;
  if (status === 'blocked') return <BlockedIcon className="size-4 text-severe" />;
  if (status === 'cancelled') return <CancelledIcon className="size-4 text-muted" />;
  return <PendingIcon className="size-4 text-icon-muted" />;
}

export function TodoList({ items, className }: TodoListProps) {
  return (
    <ul className={`-mx-1 flex flex-col ${className ?? ''}`.trim()} data-testid="todo-list">
      {items.map((item, index) => {
        const status = effectiveStatus(item);
        const title = todoTitleOf(item);
        const active = status === 'in_progress';
        return (
          <li
            key={item.id ?? `${index}-${title}`}
            data-todo-status={status}
            data-todo-active={active ? '' : undefined}
            className={`flex items-start gap-2 rounded-small px-1 py-0.5 ${active ? 'bg-control-transparent-hover' : ''}`.trim()}
          >
            <span aria-hidden="true" className="flex size-5 shrink-0 items-center justify-center">
              <StatusIcon status={status} />
            </span>
            <span
              className={`min-w-0 break-words text-body-medium ${
                status === 'pending' ? 'text-muted' : status === 'cancelled' ? 'text-muted line-through' : 'text-default'
              }`.trim()}
            >
              <span data-todo-title="">{title}</span>
              <span className="sr-only">, {STATUS_LABELS[status]}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export default TodoList;
