import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import type { SessionStatus } from '@shared/domain/sessions';
import { cx } from '@/lib/utils';
import { getSession, sessionActions, useSessionStore, type SessionRecordState } from '@/stores/sessionStore';
import { StatusMark } from './StatusMark';
import {
  formatSessionTitle,
  getSessionDisplayStatus,
  toSessionStatusSource,
} from './sessionPresentation';
import { resolveSessionStatusMark } from './sessionStatusModel';

export const SESSION_GRID_COLUMN_MIN_WIDTH = 360;
export const SESSION_GRID_MAX_COLUMNS = 6;
export const SESSION_GRID_TOTAL_COLUMNS = 60;

export type SessionGridCellBodyRenderer = (session: SessionRecordState, context: { isFocused: boolean }) => ReactNode;

const cellBodyRenderers = new Set<SessionGridCellBodyRenderer>();

export function registerSessionGridCellBody(renderer: SessionGridCellBodyRenderer): () => void {
  cellBodyRenderers.add(renderer);
  return () => {
    cellBodyRenderers.delete(renderer);
  };
}

export function computeGridColumnCount(width: number, sessionCount: number): number {
  if (width <= 0 || sessionCount <= 0) return 1;
  return Math.min(SESSION_GRID_MAX_COLUMNS, sessionCount, Math.max(1, Math.floor(width / SESSION_GRID_COLUMN_MIN_WIDTH)));
}

export function computeGridColumnSpans(sessionCount: number, columns: number): number[] {
  if (sessionCount === 0) return [];
  const columnCount = Math.min(SESSION_GRID_MAX_COLUMNS, sessionCount, Math.max(1, columns));
  const baseSpan = SESSION_GRID_TOTAL_COLUMNS / columnCount;
  const spans = Array.from({ length: sessionCount }, () => baseSpan);
  const remainder = sessionCount % columnCount;
  if (remainder === 0) return spans;
  const remainderSpan = SESSION_GRID_TOTAL_COLUMNS / remainder;
  for (let index = sessionCount - remainder; index < sessionCount; index += 1) {
    spans[index] = remainderSpan;
  }
  return spans;
}

export function getGridRemoveButtonId(sessionId: string): string {
  return `session-grid-remove-${encodeURIComponent(sessionId)}`;
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

interface SessionGridCellTitlebarProps {
  name: string;
  position: number;
  reserveCaptionSpace: boolean;
  leading?: ReactNode;
  children?: ReactNode;
}

function SessionGridCellTitlebar({ name, position, reserveCaptionSpace, leading, children }: SessionGridCellTitlebarProps) {
  const isFirst = position === 1;
  return (
    <div
      className={cx(
        'flex h-11 shrink-0 items-center border-b border-muted pr-1.5',
        isFirst ? 'pl-[var(--content-leading-inset)]' : 'pl-3',
      )}
      data-content-leading-inset={isFirst ? '' : undefined}
      data-testid="session-grid-cell-titlebar"
      data-window-caption-padding={reserveCaptionSpace || undefined}
    >
      {leading}
      <h2
        className="min-w-0 flex-1 truncate pr-2 text-body-medium font-medium text-default"
        data-tauri-drag-region=""
      >
        {name}
      </h2>
      <div className="flex shrink-0 items-center">{children}</div>
    </div>
  );
}

function DefaultSessionGridCellBody({ session }: { session: SessionRecordState }) {
  const mark = resolveSessionStatusMark(toSessionStatusSource(session), 'grid');
  const status = getSessionDisplayStatus(session);
  const preview = session.lastMessagePreview?.trim();
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden p-3 text-body-ui text-default">
      <div className="flex items-center gap-2 text-body-small text-muted">
        <StatusMark status={status} unread={session.hasUnread} plain />
        <span className="truncate">{session.executionLocation === 'cloud' ? 'Cloud' : session.cwd || 'Local'}</span>
        {mark ? <span className="sr-only">{mark.replace('-', ' ')}</span> : null}
      </div>
      {preview ? (
        <p className="min-h-0 overflow-hidden text-body-ui text-default" data-selectable="true">
          {preview}
        </p>
      ) : null}
    </div>
  );
}

interface SessionGridCellProps {
  sessionId: string;
  columnSpan: number;
  position: number;
  sessionCount: number;
  reserveCaptionSpace: boolean;
  isFocused: boolean;
  onClose: (sessionId: string) => void;
}

function SessionGridCell({
  sessionId,
  columnSpan,
  position,
  sessionCount,
  reserveCaptionSpace,
  isFocused,
  onClose,
}: SessionGridCellProps) {
  const session = useSessionStore((state) => state.sessions.get(sessionId));
  const renderer = useMemo(() => Array.from(cellBodyRenderers)[0], []);
  const [wasFocusedOnMount] = useState(isFocused);

  useLayoutEffect(() => {
    if (!isFocused) return;
    sessionActions.markSessionAsRead(sessionId);
  }, [isFocused, sessionId]);

  if (!session) return null;
  const name = formatSessionTitle(session.title);
  const removeLabel = `Remove ${name} from grid. Session ${position} of ${sessionCount}.`;
  const removeButtonId = getGridRemoveButtonId(sessionId);

  return (
    <div
      className="flex min-h-0 min-w-0 flex-col overflow-hidden border-l border-t border-muted bg-default"
      data-testid="session-grid-cell"
      data-workspace-id={sessionId}
      data-session-id={sessionId}
      data-session-grid-id={sessionId}
      style={{ gridColumn: `span ${columnSpan}` }}
    >
      <SessionGridCellTitlebar
        name={name}
        position={position}
        reserveCaptionSpace={reserveCaptionSpace}
      >
        <button
          type="button"
          id={removeButtonId}
          aria-label={removeLabel}
          title="Remove from grid"
          className="flex size-7 shrink-0 items-center justify-center rounded-medium text-muted hover:bg-button-invisible-hover hover:text-default focus-visible:outline-focus-default focus-visible:outline-2 focus-visible:outline-offset-1"
          onClick={() => onClose(sessionId)}
          onKeyDown={(event: KeyboardEvent<HTMLButtonElement>) => {
            if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
          }}
        >
          <CloseIcon />
        </button>
      </SessionGridCellTitlebar>
      <div className="flex min-h-0 flex-1 flex-col">
        {renderer ? renderer(session, { isFocused: wasFocusedOnMount }) : <DefaultSessionGridCellBody session={session} />}
      </div>
    </div>
  );
}

export interface SessionGridProps {
  sessionIds: string[];
  onCloseCell: (sessionId: string) => void;
  className?: string;
}

export function SessionGrid({ sessionIds, onCloseCell, className }: SessionGridProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState(1);

  useLayoutEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const update = (width: number) => {
      if (width <= 0) return;
      const next = computeGridColumnCount(width, sessionIds.length);
      setColumns((previous) => (previous === next ? previous : next));
    };
    update(node.clientWidth);
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) update(entry.contentRect.width);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [sessionIds.length]);

  const spans = useMemo(() => computeGridColumnSpans(sessionIds.length, columns), [sessionIds.length, columns]);

  return (
    <div className={cx('flex h-full min-h-0 flex-col overflow-hidden bg-default', className)} data-testid="session-grid">
      <h1 className="sr-only">{sessionIds.length} sessions</h1>
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        <div
          ref={containerRef}
          className="-ml-px -mt-px grid h-full"
          data-testid="session-grid-cells"
          style={{ gridTemplateColumns: `repeat(${SESSION_GRID_TOTAL_COLUMNS}, minmax(0, 1fr))`, gridAutoRows: 'minmax(320px, 1fr)' }}
        >
          {sessionIds.map((sessionId, index) => (
            <SessionGridCell
              key={sessionId}
              sessionId={sessionId}
              columnSpan={spans[index] ?? 1}
              position={index + 1}
              sessionCount={sessionIds.length}
              reserveCaptionSpace={index === columns - 1}
              isFocused={index === 0}
              onClose={onCloseCell}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export function getSessionGridSession(sessionId: string): SessionRecordState | undefined {
  return getSession(sessionId);
}

export type { SessionStatus };
