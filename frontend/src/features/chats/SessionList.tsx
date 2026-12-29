import { Link } from 'react-router-dom';
import type { Session } from '@shared/domain/sessions';
import { SessionRow } from './SessionRow';

export interface SessionListProps {
  sessions: Session[];
  loading?: boolean;
  error?: string | null;
  activeSessionId?: string | null;
  deletingSessionIds?: string[];
  cancellingSessionIds?: string[];
  compact?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  onRetry?: () => void;
  onDelete?: (session: Session) => void;
  onCancel?: (session: Session) => void;
}

export function SessionList({
  sessions,
  loading,
  error,
  activeSessionId,
  deletingSessionIds = [],
  cancellingSessionIds = [],
  compact,
  emptyTitle = 'No sessions yet',
  emptyDescription = 'Start a new session to explore code, draft plans, or debug an issue.',
  onRetry,
  onDelete,
  onCancel,
}: SessionListProps) {
  if (loading && sessions.length === 0) {
    return (
      <div className={`chats-session-list${compact ? ' is-compact' : ''}`} aria-busy="true">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="chats-session-skeleton">
            <div className="chats-skeleton-line is-short" />
            <div className="chats-skeleton-line" />
          </div>
        ))}
      </div>
    );
  }

  if (error && sessions.length === 0) {
    return (
      <div className="chats-error" role="alert">
        <strong>Couldn't load sessions.</strong>
        <span>{error}</span>
        {onRetry ? (
          <button type="button" className="chats-btn" onClick={onRetry}>
            Retry
          </button>
        ) : null}
      </div>
    );
  }

  if (sessions.length === 0) {
    return (
      <div className="chats-empty">
        <span className="chats-empty-glyph" aria-hidden="true">
          ✦
        </span>
        <strong>{emptyTitle}</strong>
        <p>{emptyDescription}</p>
        {!compact ? (
          <Link to="/new" className="chats-btn chats-btn--primary">
            New session
          </Link>
        ) : null}
      </div>
    );
  }

  return (
    <ul className={`chats-session-list${compact ? ' is-compact' : ''}`}>
      {error ? (
        <li className="chats-inline-error" role="alert">
          {error}
        </li>
      ) : null}
      {sessions.map((session) => (
        <SessionRow
          key={session.id}
          session={session}
          active={session.id === activeSessionId}
          compact={compact}
          deleting={deletingSessionIds.includes(session.id)}
          cancelling={cancellingSessionIds.includes(session.id)}
          onDelete={onDelete}
          onCancel={onCancel}
        />
      ))}
    </ul>
  );
}
