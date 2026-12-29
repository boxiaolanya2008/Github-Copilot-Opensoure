import { Link } from 'react-router-dom';
import { sessionDisplayTitle, type Session } from '@shared/domain/sessions';
import { timeAgo, truncate } from '@/lib/utils';
import { SessionStatusBadge } from './SessionStatusBadge';

export interface SessionGridProps {
  sessions: Session[];
  onRemove?: (session: Session) => void;
}

export function SessionGrid({ sessions, onRemove }: SessionGridProps) {
  return (
    <div className="chats-grid">
      {sessions.map((session) => (
        <article key={session.id} className="chats-grid-card">
          <header className="chats-grid-card-header">
            <Link to={`/chats/${session.id}`} className="chats-grid-card-title">
              {truncate(sessionDisplayTitle(session.title), 90)}
            </Link>
            <SessionStatusBadge status={session.status} />
          </header>
          <div className="chats-grid-card-meta">
            <span>{session.model}</span>
            <span>Updated {timeAgo(session.updatedAt)}</span>
            {typeof session.messageCount === 'number' ? (
              <span>
                {session.messageCount} {session.messageCount === 1 ? 'message' : 'messages'}
              </span>
            ) : null}
            {session.workspaceId ? <span>Workspace {session.workspaceId}</span> : null}
          </div>
          <footer className="chats-grid-card-footer">
            <Link to={`/chats/${session.id}`} className="chats-btn chats-btn--sm">
              Open
            </Link>
            {onRemove ? (
              <button
                type="button"
                className="chats-btn chats-btn--sm chats-btn--ghost"
                onClick={() => onRemove(session)}
                title="Hide this session from the grid"
              >
                Remove from grid
              </button>
            ) : null}
          </footer>
        </article>
      ))}
    </div>
  );
}
