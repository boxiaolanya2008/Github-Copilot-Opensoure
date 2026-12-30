import { useEffect, useRef, useState } from 'react';
import { ChevronRightIcon, ErrorIcon, SuccessIcon } from './icons';
import { normalizeTodoStatus, TodoList, type PlanTodoItem } from './TodoList';
import type { ConversationMessage } from './types';

export interface ToolCardProps {
  message: ConversationMessage;
  className?: string;
}

const CHECKLIST_LINE = /^\s*[-*]\s+\[( |x|X)\]\s*(.*)$/;

const ITEM_FIELDS = ['todos', 'plan', 'steps', 'items', 'tasks', 'checklist'] as const;

function readItem(source: unknown): PlanTodoItem | null {
  if (typeof source === 'string') {
    const title = source.trim();
    return title.length > 0 ? { title, status: 'pending' } : null;
  }
  if (!source || typeof source !== 'object' || Array.isArray(source)) return null;
  const record = source as Record<string, unknown>;
  const title = [record.title, record.content, record.text, record.step, record.description].find(
    (value): value is string => typeof value === 'string' && value.trim().length > 0,
  );
  if (!title) return null;
  const id = typeof record.id === 'string' ? record.id : typeof record.todoId === 'string' ? record.todoId : undefined;
  if (typeof record.status === 'string' && record.status.trim().length > 0) {
    return { id, title: title.trim(), content: typeof record.content === 'string' ? record.content : undefined, status: normalizeTodoStatus(record.status) };
  }
  const completed = record.done === true || record.completed === true || record.checked === true;
  return { id, title: title.trim(), content: typeof record.content === 'string' ? record.content : undefined, status: completed ? 'completed' : 'pending' };
}

function parseChecklistText(text: string): PlanTodoItem[] {
  const items: PlanTodoItem[] = [];
  for (const line of text.split('\n')) {
    const match = line.match(CHECKLIST_LINE);
    if (!match) continue;
    const title = (match[2] ?? '').trim();
    if (!title) continue;
    items.push({ title, status: (match[1] ?? '').toLowerCase() === 'x' ? 'completed' : 'pending' });
  }
  return items;
}

function unwrapSource(source: unknown): unknown {
  if (typeof source === 'string') {
    const trimmed = source.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('{') || trimmed.startsWith('[') || trimmed.startsWith('"')) {
      try {
        return unwrapSource(JSON.parse(trimmed));
      } catch {
        return trimmed;
      }
    }
    return trimmed;
  }
  if (Array.isArray(source)) return source;
  if (source && typeof source === 'object') {
    const record = source as Record<string, unknown>;
    for (const field of ITEM_FIELDS) {
      if (record[field] !== undefined) {
        const inner = unwrapSource(record[field]);
        if (inner !== null && inner !== undefined) return inner;
      }
    }
    return null;
  }
  return null;
}

export function parsePlanItems(source: unknown): PlanTodoItem[] {
  const unwrapped = unwrapSource(source);
  if (typeof unwrapped === 'string') return parseChecklistText(unwrapped);
  if (!Array.isArray(unwrapped)) return [];
  const items: PlanTodoItem[] = [];
  for (const entry of unwrapped) {
    const item = readItem(entry);
    if (item) items.push(item);
  }
  return items;
}

/** Counts progress following the original `Gce()`: checklist text counts every matching line, arrays count valid items. */
export function countPlanProgress(source: unknown): { total: number; completed: number } {
  const unwrapped = unwrapSource(source);
  if (typeof unwrapped === 'string') {
    let total = 0;
    let completed = 0;
    for (const line of unwrapped.split('\n')) {
      const match = line.match(CHECKLIST_LINE);
      if (!match) continue;
      total += 1;
      if ((match[1] ?? '').toLowerCase() === 'x') completed += 1;
    }
    return { total, completed };
  }
  if (!Array.isArray(unwrapped)) return { total: 0, completed: 0 };
  let total = 0;
  let completed = 0;
  for (const entry of unwrapped) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const record = entry as Record<string, unknown>;
    if (
      typeof record.content !== 'string' &&
      typeof record.title !== 'string' &&
      typeof record.text !== 'string'
    ) {
      continue;
    }
    total += 1;
    const entryStatus = typeof record.status === 'string' ? record.status.toLowerCase() : '';
    if (
      entryStatus === 'completed' ||
      entryStatus === 'done' ||
      record.done === true ||
      record.completed === true ||
      record.checked === true
    ) {
      completed += 1;
    }
  }
  return { total, completed };
}

function extractError(result: unknown): string {
  if (result === null || result === undefined) return '';
  if (typeof result === 'string') return result.trim();
  if (typeof result === 'object' && !Array.isArray(result)) {
    const record = result as Record<string, unknown>;
    for (const key of ['error', 'message', 'detail']) {
      if (typeof record[key] === 'string' && (record[key] as string).trim().length > 0) {
        return (record[key] as string).trim();
      }
    }
  }
  return '';
}

function isPlanTool(toolName: string | undefined): boolean {
  const key = (toolName ?? '').trim().toLowerCase();
  return (
    key === 'update_plan' ||
    key === 'update_todo' ||
    key === 'update_todos' ||
    key === 'todowrite' ||
    key === 'todo_write' ||
    key === 'plan' ||
    key === 'write_plan'
  );
}

export function PlanToolCard({ message, className }: ToolCardProps) {
  const rawArguments = message.arguments !== undefined && message.arguments !== null ? message.arguments : message.content;
  const argumentItems = parsePlanItems(rawArguments);
  const resultItems = parsePlanItems(message.result);
  const items = resultItems.length > 0 ? resultItems : argumentItems;

  const status = (message.status ?? '').trim().toLowerCase();
  const running = status === 'running' || status === 'streaming';
  const failed = status === 'failed' || status === 'error' || message.success === false;
  const completedStatus = status === 'completed';

  const [open, setOpen] = useState(items.length > 0);
  const userToggled = useRef(false);
  const hasItems = items.length > 0;
  useEffect(() => {
    if (hasItems && !userToggled.current) setOpen(true);
  }, [hasItems]);

  const total = items.length;
  const completedCount = items.filter((item) => normalizeTodoStatus(item.status) === 'completed').length;
  const progress = countPlanProgress(rawArguments);
  const title = running ? 'Updating todo list' : 'Updated todo list';
  const summary =
    progress.total > 0
      ? `${progress.completed}/${progress.total} done`
      : running
        ? 'Updating'
        : 'No checklist items';
  const trailing = failed ? null : summary;
  const errorText = failed ? extractError(message.result) || extractError(message.content) || 'No error details' : '';
  const emptyText = running ? 'Updating' : failed ? '' : 'No checklist items';

  const toggle = () => {
    userToggled.current = true;
    setOpen((value) => !value);
  };

  const statusIcon = failed ? (
    <ErrorIcon size={12} className="text-danger" />
  ) : completedStatus ? (
    <SuccessIcon size={12} className="text-success" />
  ) : null;

  return (
    <div
      className={`flex justify-start ${className ?? ''}`.trim()}
      data-testid="plan-tool-card"
      data-tool-name={message.toolName ?? ''}
      data-tool-status={running ? 'running' : failed ? 'failed' : status || 'complete'}
      data-plan-tool={isPlanTool(message.toolName) ? 'true' : undefined}
    >
      <div className="mb-2 w-full min-w-0" data-testid="tool-call-list-item" data-tool-call-list-item-key={message.toolCallId ?? message.id}>
        <button
          type="button"
          data-testid="plan-tool-card-toggle"
          data-disclosure-row-button=""
          aria-expanded={open}
          onClick={toggle}
          className="group flex w-full cursor-pointer items-center gap-2 rounded-small text-left text-body-ui leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
        >
          <span className="flex size-3.5 shrink-0 items-center justify-center" aria-hidden="true">
            {statusIcon}
          </span>
          <span className="flex min-w-0 flex-1 items-center gap-1">
            <span className="shrink-0" data-conversation-activity-slot="label">
              {title}
            </span>
            {trailing ? (
              <span className="shrink-0 text-body-ui text-disabled" data-coordinator-event-ancillary="">
                {trailing}
              </span>
            ) : null}
          </span>
          <ChevronRightIcon
            size={12}
            className={`shrink-0 text-muted transition-transform ${open ? 'rotate-90' : ''}`}
          />
        </button>
        {errorText && !open ? (
          <p className="mt-0.5 truncate pl-6 text-caption text-danger" data-testid="plan-tool-card-error-preview">
            {errorText}
          </p>
        ) : null}
        {open ? (
          <div
            className="mt-1 w-full overflow-hidden rounded-medium border border-muted bg-default px-3 py-2"
            data-testid="plan-tool-card-panel"
          >
            {errorText ? (
              <pre
                className="select-text whitespace-pre-wrap break-all font-mono text-code-block leading-code-block text-danger"
                data-testid="plan-tool-card-error"
                data-selectable="true"
              >
                {errorText}
              </pre>
            ) : null}
            {total > 0 ? (
              <>
                <div className="mb-1 flex items-center justify-between gap-2 text-body-ui text-muted">
                  <span className="font-medium">Tasks</span>
                  <span className="tabular-nums">
                    <span aria-hidden="true">
                      {completedCount}/{total}
                    </span>
                    <span className="sr-only">
                      {completedCount} of {total} done
                    </span>
                  </span>
                </div>
                <TodoList items={items} />
              </>
            ) : errorText ? null : (
              <p className="text-body-small text-muted" data-testid="plan-tool-card-empty">
                {emptyText}
              </p>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default PlanToolCard;
