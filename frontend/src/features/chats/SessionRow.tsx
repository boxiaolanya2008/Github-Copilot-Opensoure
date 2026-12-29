import { Link } from 'react-router-dom';
import { isSessionRunning, sessionDisplayTitle, type Session } from '@shared/domain/sessions';
import { timeAgo } from '@/lib/utils';
import { SessionStatusBadge } from './SessionStatusBadge';

export interface SessionRowProps {
  session: Session;
  active?: boolean;
  compact?: boolean;
  deleting?: boolean;
  cancelling?: boolean;
  onDelete?: (session: Session) => void;
  onCancel?: (session: Session) => void;
}

export function SessionRow({ session, active, compact, deleting, cancelling, onDelete, onCancel }: SessionRowProps) {
  const title = sessionDisplayTitle(session.title);
  const running = isSessionRunning(session.status);
  return (
    <li className={`chats-session-row${active ? ' is-active' : ''}${compact ? ' is-compact' : ''}`}>
      <Link to={`/chats/${session.id}`} className="chats-session-link">
        <span className="chats-session-title">{title}</span>
        <span className="chats-session-meta">
          <SessionStatusBadge status={session.status} subtle />
          <span className="chats-session-model">{session.model}</span>
          <span className="chats-session-time">{timeAgo(session.updatedAt)}</span>
        </span>
        {!compact ? (
          <span className="chats-session-submeta">
            <span className="mono chats-session-id">{session.id}</span>
            {typeof session.messageCount === 'number' ? (
              <span>
                {session.messageCount} {session.messageCount === 1 ? 'message' : 'messages'}
              </span>
            ) : null}
            {session.workspaceId ? <span>Workspace {session.workspaceId}</span> : null}
          </span>
        ) : null}
      </Link>
      <div className="chats-session-actions">
        {running && onCancel ? (
          <button
            type="button"
            className="chats-btn chats-btn--sm"
            onClick={() => onCancel(session)}
            disabled={cancelling}
            title="Stop the running turn"
          >
            {cancelling ? 'Stopping…' : 'Stop'}
          </button>
        ) : null}
        {onDelete ? (
          <button
            type="button"
            className="chats-btn chats-btn--sm chats-btn--danger"
            onClick={() => onDelete(session)}
            disabled={deleting}
            title="Delete session"
          >
            {deleting ? '…' : 'Delete'}
          </button>
        ) : null}
      </div>
    </li>
  );
}
