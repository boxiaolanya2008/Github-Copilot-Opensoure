import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import type { SessionRecord } from '@shared/domain/sessions';
import { cx } from '@/lib/utils';
import { sessionActions, useSessionStore, type SessionRecordState } from '@/stores/sessionStore';
import { SessionContextMenu } from './SessionContextMenu';
import { StatusMark } from './StatusMark';
import {
  formatSessionTitle,
  getSessionDisplayStatus,
  toSessionStatusSource,
} from './sessionPresentation';
import { resolveSessionStatusMark } from './sessionStatusModel';

export interface SessionRowSubagent {
  agentId?: string;
  name?: string;
  role?: string;
  status?: string;
}

export interface SessionRowProps {
  session: SessionRecord | SessionRecordState;
  isActive?: boolean;
  subagent?: SessionRowSubagent;
  depth?: number;
  hasChildren?: boolean;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  onSelect?: (sessionId: string) => void;
  onArchive?: (sessionId: string) => void;
  onDelete?: (sessionId: string) => void;
  onArchiveAllChats?: () => void;
  description?: string;
  showIdleStatusLabel?: boolean;
  treeLevel?: number;
  treePosInSet?: number;
  treeSetSize?: number;
  className?: string;
}

const ROW_CONTENT_CLASS =
  'relative grid min-w-0 flex-1 cursor-default rounded-medium px-2 py-1 text-left text-body-ui text-default outline-none select-none ' +
  'min-h-7 grid-cols-[1fr] has-data-leading-visual:grid-cols-[auto_1fr] has-data-trailing-visual:grid-cols-[1fr_auto] ' +
  'has-data-leading-visual:has-data-trailing-visual:grid-cols-[auto_1fr_auto] gap-1.5 items-center ' +
  'hover:bg-control-transparent-hover data-[selected=true]:bg-control-transparent-selected ' +
  'focus-visible:outline-focus-default focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:bg-control-transparent-hover focus:z-raised';

function SessionIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path
        d="M2.5 3.75A1.25 1.25 0 0 1 3.75 2.5h8.5a1.25 1.25 0 0 1 1.25 1.25v6.5a1.25 1.25 0 0 1-1.25 1.25H7.6L4.5 13.6v-2.1H3.75A1.25 1.25 0 0 1 2.5 10.25v-6.5Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
      <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const SUBAGENT_STATUS_DOT_CLASS: Record<string, string> = {
  running: 'bg-accent-emphasis',
  done: 'bg-success-emphasis',
  error: 'bg-danger-emphasis',
  aborted: 'bg-neutral-muted',
  idle: 'bg-neutral-muted',
};

function SubagentBadge({ subagent }: { subagent: SessionRowSubagent }) {
  const status = subagent.status?.trim() || 'idle';
  const role = subagent.role?.trim() || 'sub-agent';
  const dotClass = SUBAGENT_STATUS_DOT_CLASS[status] ?? 'bg-neutral-muted';
  const title = [subagent.name, role, status].filter(Boolean).join(' · ');
  return (
    <span
      data-testid="session-row-subagent-badge"
      data-subagent-agent-id={subagent.agentId ?? undefined}
      data-subagent-role={role}
      data-subagent-status={status}
      title={title}
      className="inline-flex max-w-[9rem] shrink-0 items-center gap-1 rounded-full border border-default px-1.5 text-caption leading-caption text-muted"
    >
      <span
        aria-hidden="true"
        data-testid="session-row-subagent-status-dot"
        className={cx('size-1.5 shrink-0 rounded-full', dotClass)}
      />
      <span className="min-w-0 truncate">{role}</span>
    </span>
  );
}

function OwnWindowIndicator() {
  return (
    <span
      aria-hidden="true"
      data-testid="sidebar-own-window-indicator"
      className="flex size-5 shrink-0 items-center justify-center text-muted"
    >
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
        <rect x="2" y="3" width="12" height="10" rx="1.25" fill="none" stroke="currentColor" strokeWidth="1.25" />
        <path d="M2 6h12" stroke="currentColor" strokeWidth="1.25" />
      </svg>
    </span>
  );
}

export function SessionRow({
  session,
  isActive = false,
  subagent,
  depth = 0,
  hasChildren = false,
  isCollapsed = false,
  onToggleCollapse,
  onSelect,
  onArchive,
  onDelete,
  onArchiveAllChats,
  description,
  showIdleStatusLabel = false,
  treeLevel,
  treePosInSet,
  treeSetSize,
  className,
}: SessionRowProps) {
  const rowId = `quick-chat-session-row-${session.id}`;
  const isEditing = useSessionStore((state) => state.editingSessionId === session.id);
  const [menuPosition, setMenuPosition] = useState<{ x: number; y: number } | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const label = formatSessionTitle(session.title);
  const status = getSessionDisplayStatus(session);
  const mark = resolveSessionStatusMark(toSessionStatusSource(session), 'sidebar-row');
  const hasUnread = session.hasUnread === true;
  const statusLabel = mark ? mark.replace('-', ' ') : null;
  const ariaLabel = [label, statusLabel, hasUnread && mark !== 'completed' ? 'Unread result' : null]
    .filter(Boolean)
    .join('. ');

  useEffect(() => {
    if (!isEditing) return;
    setDraftTitle(session.title ?? '');
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isEditing, session.title]);

  const finishEditing = (submit: boolean) => {
    if (submit) {
      const nextTitle = draftTitle.trim();
      if (nextTitle.length > 0 && nextTitle !== (session.title ?? '')) {
        void sessionActions.renameSession(session.id, nextTitle).catch(() => {});
      }
    }
    sessionActions.setEditingSession(null);
    sessionActions.setRenameBlurGuard(null);
  };

  const openMenuAt = (x: number, y: number) => {
    setMenuPosition({ x, y });
  };

  const handleContextMenu = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    openMenuAt(event.clientX, event.clientY);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (isEditing) return;
    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
      event.preventDefault();
      const rect = event.currentTarget.getBoundingClientRect();
      openMenuAt(rect.left + 24, rect.bottom);
      return;
    }
    if ((event.key === 'F2' || event.key === 'Enter') && event.currentTarget === event.target) {
      if (event.key === 'F2') {
        event.preventDefault();
        sessionActions.setEditingSession(session.id);
      } else {
        event.preventDefault();
        onSelect?.(session.id);
      }
      return;
    }
    if (event.key === 'Delete' && (event.metaKey || event.ctrlKey || event.shiftKey)) {
      event.preventDefault();
      if (onDelete) onDelete(session.id);
      else void sessionActions.deleteSession(session.id).catch(() => {});
      return;
    }
    if (event.key === 'ArrowRight' && hasChildren && isCollapsed) {
      event.preventDefault();
      onToggleCollapse?.();
    } else if (event.key === 'ArrowLeft' && hasChildren && !isCollapsed) {
      event.preventDefault();
      onToggleCollapse?.();
    }
  };

  const handleClick = () => {
    if (isEditing) return;
    onSelect?.(session.id);
  };

  const handleDoubleClick = () => {
    if (!isEditing) sessionActions.setEditingSession(session.id);
  };

  const nestedSubagentDepth = subagent ? Math.max(0, depth - 1) : 0;
  const paddingLeft = depth > 0 ? `${8 + (subagent ? 1 : depth) * 20}px` : undefined;
  const rowStyle = paddingLeft ? { paddingLeft } : undefined;
  const rowContainerStyle = nestedSubagentDepth > 0 ? { marginLeft: `${nestedSubagentDepth * 16}px` } : undefined;

  return (
    <li
      id={rowId}
      className={cx('group/ws flex min-w-0 items-center', menuPosition ? 'relative' : undefined, className)}
      style={rowContainerStyle}
      data-session-id={session.id}
      data-agent-depth={nestedSubagentDepth > 0 ? nestedSubagentDepth : undefined}
      data-subagent-nested={nestedSubagentDepth > 0 ? 'true' : undefined}
      data-bulk-selection-id={session.id}
      data-bulk-selection-kind="standalone"
      data-bulk-selection-name={label}
      data-testid="quick-chat-session-row"
      role="none"
    >
      <button
        type="button"
        data-sidebar-row=""
        data-session-drag-handle=""
        data-selected={isActive}
        data-roving-item=""
        data-agent-depth={nestedSubagentDepth > 0 ? nestedSubagentDepth : undefined}
        data-subagent-nested={nestedSubagentDepth > 0 ? 'true' : undefined}
        role={treeLevel !== undefined ? 'treeitem' : undefined}
        aria-level={treeLevel}
        aria-expanded={hasChildren ? !isCollapsed : undefined}
        aria-posinset={treePosInSet}
        aria-setsize={treeSetSize}
        aria-current={isActive ? 'page' : undefined}
        aria-label={ariaLabel}
        tabIndex={0}
        className={ROW_CONTENT_CLASS}
        style={rowStyle}
        onDoubleClick={handleDoubleClick}
        onClick={handleClick}
        onContextMenu={handleContextMenu}
        onKeyDown={handleKeyDown}
      >
        <span data-leading-visual="" className="relative flex size-5 shrink-0 items-center justify-center text-muted">
          {hasChildren ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 top-0 z-raised my-auto flex size-5 cursor-default items-center justify-center opacity-0 group-hover/ws:pointer-events-auto group-hover/ws:opacity-100 group-focus-visible/ws:pointer-events-auto group-focus-visible/ws:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100"
              onClick={(event) => {
                event.stopPropagation();
                onToggleCollapse?.();
              }}
            >
              <span className={cx('transition-[rotate] duration-100 ease-out', !isCollapsed && 'rotate-90')}>
                <ChevronIcon />
              </span>
            </span>
          ) : null}
          <span
            className={cx(
              'relative inline-flex size-4 shrink-0 items-center justify-center',
              hasChildren && 'group-hover/ws:invisible group-focus-visible/ws:invisible',
            )}
          >
            <SessionIcon />
            {hasUnread && mark !== 'completed' && mark !== 'agent-merge-updates' ? (
              <span
                aria-hidden="true"
                data-agent-unread-dot=""
                className="absolute -top-0.5 -left-0.5 size-2 rounded-full bg-accent-emphasis"
              />
            ) : null}
          </span>
        </span>

        {isEditing ? (
          <input
            ref={inputRef}
            type="text"
            aria-label="Session name"
            className="min-w-0 w-full appearance-none rounded-small ring-1 ring-[color:var(--border-color-accent-emphasis)] bg-default text-body-ui text-default outline-none"
            value={draftTitle}
            onChange={(event) => setDraftTitle(event.target.value)}
            onBlur={() => finishEditing(true)}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === 'Enter') {
                event.preventDefault();
                finishEditing(true);
              } else if (event.key === 'Escape') {
                event.preventDefault();
                finishEditing(false);
              }
            }}
          />
        ) : description ? (
          <span className="grid min-w-0">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="min-w-0 truncate">{label}</span>
              {subagent ? <SubagentBadge subagent={subagent} /> : null}
            </span>
            <span
              data-testid="session-detail-row"
              className="-mt-0.5 overflow-hidden whitespace-nowrap text-body-small text-muted"
            >
              {description}
            </span>
          </span>
        ) : (
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="min-w-0 truncate">{label}</span>
            {subagent ? <SubagentBadge subagent={subagent} /> : null}
          </span>
        )}

        <span
          data-trailing-visual=""
          className="flex shrink-0 items-center justify-center gap-1 text-muted"
        >
          {session.ownWindow === true ? <OwnWindowIndicator /> : null}
          <span data-session-trailing-status="" className="flex min-w-0 items-center gap-1">
            <span data-session-status-edge="status" className="flex shrink-0">
              <StatusMark status={status} unread={hasUnread} plain showIdleStatusLabel={showIdleStatusLabel} />
            </span>
          </span>
        </span>
      </button>

      {menuPosition ? (
        <SessionContextMenu
          session={session}
          position={menuPosition}
          onClose={() => setMenuPosition(null)}
          onSelect={onSelect}
          onArchive={onArchive}
          onDelete={onDelete}
          onArchiveAllChats={onArchiveAllChats}
        />
      ) : null}
    </li>
  );
}
