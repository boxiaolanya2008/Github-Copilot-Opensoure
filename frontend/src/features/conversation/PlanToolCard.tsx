import { useEffect, useRef, useState } from 'react';
import { ChevronRightIcon } from './icons';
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
  const completed = !running && !failed;

  const [open, setOpen] = useState(items.length > 0);
  const userToggled = useRef(false);
  const hasItems = items.length > 0;
  useEffect(() => {
    if (hasItems && !userToggled.current) setOpen(true);
  }, [hasItems]);

  const total = items.length;
  const completedCount = items.filter((item) => normalizeTodoStatus(item.status) === 'completed').length;
  const title = running ? 'Updating todo list' : 'Updated todo list';
  const summary =
    total > 0 ? `${completedCount}/${total} done` : running ? 'Updating' : 'No checklist items';
  const trailing = failed ? null : summary;
  const errorText = failed ? extractError(message.result) || extractError(message.content) || 'No error details' : '';
  const emptyText = running ? 'Updating' : failed ? '' : 'No checklist items';

  const toggle = () => {
    userToggled.current = true;
    setOpen((value) => !value);
  };

  const statusIcon = failed ? (
    <svg width={12} height={12} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false" className="shrink-0 text-danger">
      <path d="M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM7.25 4.5h1.5v4.5h-1.5V4.5Zm0 5.75h1.5v1.5h-1.5v-1.5Z" />
    </svg>
  ) : completed ? (
    <svg width={12} height={12} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false" className="shrink-0 text-success">
      <path d="M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Zm3.1 4.3-4.2 4.4-2.05-2.05a.75.75 0 0 0-1.06 1.06l2.6 2.6a.75.75 0 0 0 1.07 0l4.7-4.95a.75.75 0 0 0-1.06-1.06Z" />
    </svg>
  ) : (
    <svg width={12} height={12} viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false" className="shrink-0 animate-spin text-muted">
      <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
      <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );

  return (
    <div
      className={`flex justify-start ${className ?? ''}`.trim()}
      data-testid="plan-tool-card"
      data-tool-name={message.toolName ?? ''}
      data-tool-status={running ? 'running' : failed ? 'failed' : status || 'complete'}
      data-plan-tool={isPlanTool(message.toolName) ? 'true' : undefined}
    >
      <div className="w-full min-w-0" style={{ marginBottom: 8 }} data-testid="tool-call-list-item" data-tool-call-list-item-key={message.toolCallId ?? message.id}>
        <button
          type="button"
          data-testid="plan-tool-card-toggle"
          data-disclosure-row-button=""
          aria-expanded={open}
          onClick={toggle}
          className="flex w-full cursor-pointer items-center gap-2 text-left text-body-ui leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
        >
          {statusIcon}
          <span className="min-w-0 truncate text-default">{title}</span>
          {running ? <span className="shrink-0 text-disabled">…</span> : null}
          <span className="ml-auto flex shrink-0 items-center gap-2">
            {trailing ? <span className="text-caption tabular-nums text-muted">{trailing}</span> : null}
            <ChevronRightIcon size={12} className={`shrink-0 transition-transform ${open ? 'rotate-90' : ''}`} />
          </span>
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
