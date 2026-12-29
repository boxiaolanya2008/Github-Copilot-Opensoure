import { useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  SESSION_STATUS_LABELS,
  SESSION_STATUS_ORDER,
  sessionDisplayTitle,
  type Session,
  type SessionStatus,
} from '@shared/domain/sessions';
import { SessionList } from '@/features/chats';
import {
  cancelSession,
  deleteSession,
  filterSessions,
  loadSessions,
  setFilter,
  useSessionStore,
} from '@/stores/sessionStore';

export default function ChatsPage() {
  const sessions = useSessionStore((state) => state.sessions);
  const filter = useSessionStore((state) => state.filter);
  const listLoading = useSessionStore((state) => state.listLoading);
  const error = useSessionStore((state) => state.error);
  const deletingSessionIds = useSessionStore((state) => state.deletingSessionIds);
  const cancellingSessionIds = useSessionStore((state) => state.cancellingSessionIds);

  const visibleSessions = useMemo(() => filterSessions(sessions, filter), [sessions, filter]);

  useEffect(() => {
    void loadSessions();
  }, []);

  const handleDelete = (session: Session) => {
    if (!window.confirm(`Delete "${sessionDisplayTitle(session.title)}"? This cannot be undone.`)) return;
    void deleteSession(session.id);
  };

  const handleCancel = (session: Session) => {
    void cancelSession(session.id);
  };

  return (
    <div className="chats-page">
      <header className="chats-page-header">
        <div>
          <div className="chats-page-title">
            <h1>Sessions</h1>
          </div>
          <p className="chats-page-subtitle">
            {sessions.length === 0
              ? 'Conversations with Copilot across your workspaces.'
              : `${visibleSessions.length} of ${sessions.length} ${sessions.length === 1 ? 'session' : 'sessions'}`}
          </p>
        </div>
        <div className="chats-toolbar">
          <Link to="/grid" className="chats-btn">
            Grid view
          </Link>
          <Link to="/new" className="chats-btn chats-btn--primary">
            ＋ New session
          </Link>
        </div>
      </header>

      <div className="chats-toolbar" role="search">
        <input
          className="chats-search"
          type="search"
          placeholder="Search by title, model, or id…"
          value={filter.query}
          onChange={(event) => setFilter({ query: event.target.value })}
          aria-label="Search sessions"
        />
        <select
          className="chats-filter-select"
          value={filter.status}
          onChange={(event) => setFilter({ status: event.target.value as SessionStatus | 'all' })}
          aria-label="Filter by status"
        >
          <option value="all">All statuses</option>
          {SESSION_STATUS_ORDER.map((status) => (
            <option key={status} value={status}>
              {SESSION_STATUS_LABELS[status]}
            </option>
          ))}
        </select>
        {filter.query || filter.status !== 'all' ? (
          <button type="button" className="chats-btn chats-btn--ghost" onClick={() => setFilter({ query: '', status: 'all' })}>
            Clear filters
          </button>
        ) : null}
        <button type="button" className="chats-btn" onClick={() => void loadSessions()} disabled={listLoading}>
          {listLoading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      <SessionList
        sessions={visibleSessions}
        loading={listLoading}
        error={error}
        deletingSessionIds={deletingSessionIds}
        cancellingSessionIds={cancellingSessionIds}
        emptyTitle={sessions.length === 0 ? 'No sessions yet' : 'No sessions match your filters'}
        emptyDescription={
          sessions.length === 0
            ? 'Start a new session to explore code, draft plans, or debug an issue.'
            : 'Try a different search term or status filter.'
        }
        onRetry={() => void loadSessions()}
        onDelete={handleDelete}
        onCancel={handleCancel}
      />
    </div>
  );
}
