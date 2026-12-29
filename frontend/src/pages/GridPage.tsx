import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { isSessionRunning, type Session } from '@shared/domain/sessions';
import { SessionGrid, SessionList } from '@/features/chats';
import { loadSessions, useSessionStore } from '@/stores/sessionStore';

const HIDDEN_GRID_STORAGE_KEY = 'copilot-rebuild.chats.gridHidden';

function readHiddenIds(): string[] {
  try {
    const raw = localStorage.getItem(HIDDEN_GRID_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function writeHiddenIds(ids: string[]): void {
  try {
    localStorage.setItem(HIDDEN_GRID_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Storage can be unavailable in private contexts; the grid still works for this mount.
  }
}

export default function GridPage() {
  const sessions = useSessionStore((state) => state.sessions);
  const loading = useSessionStore((state) => state.listLoading);
  const error = useSessionStore((state) => state.error);
  const [hiddenIds, setHiddenIds] = useState<string[]>(() => readHiddenIds());

  useEffect(() => {
    void loadSessions();
  }, []);

  const visibleSessions = useMemo(
    () => sessions.filter((session) => !hiddenIds.includes(session.id)),
    [sessions, hiddenIds],
  );

  const summary = useMemo(() => {
    let running = 0;
    let completed = 0;
    let failed = 0;
    for (const session of sessions) {
      if (isSessionRunning(session.status)) running += 1;
      if (session.status === 'completed') completed += 1;
      if (session.status === 'failed' || session.status === 'interrupted') failed += 1;
    }
    return { running, completed, failed };
  }, [sessions]);

  const removeFromGrid = (session: Session) => {
    setHiddenIds((current) => {
      if (current.includes(session.id)) return current;
      const next = [...current, session.id];
      writeHiddenIds(next);
      return next;
    });
  };

  const restoreHidden = () => {
    setHiddenIds([]);
    writeHiddenIds([]);
  };

  const hiddenCount = sessions.filter((session) => hiddenIds.includes(session.id)).length;

  return (
    <div className="chats-page">
      <header className="chats-page-header">
        <div>
          <h1>Session grid</h1>
          <p className="chats-page-subtitle">Monitor active and recent sessions side by side.</p>
        </div>
        <div className="chats-toolbar">
          {hiddenCount > 0 ? (
            <button type="button" className="chats-btn" onClick={restoreHidden}>
              Restore {hiddenCount} hidden
            </button>
          ) : null}
          <button type="button" className="chats-btn" onClick={() => void loadSessions()} disabled={loading}>
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
          <Link to="/new" className="chats-btn chats-btn--primary">
            ＋ New session
          </Link>
        </div>
      </header>

      <div className="chats-summary-row" aria-label="Session summary">
        <span className="chats-summary-pill">Total {sessions.length}</span>
        <span className="chats-summary-pill">Running {summary.running}</span>
        <span className="chats-summary-pill">Completed {summary.completed}</span>
        <span className="chats-summary-pill">Needs attention {summary.failed}</span>
      </div>

      {loading && sessions.length === 0 ? (
        <SessionList sessions={[]} loading error={null} />
      ) : error && sessions.length === 0 ? (
        <div className="chats-error" role="alert">
          <strong>Couldn't load sessions.</strong>
          <span>{error}</span>
          <button type="button" className="chats-btn" onClick={() => void loadSessions()}>
            Retry
          </button>
        </div>
      ) : visibleSessions.length === 0 ? (
        <div className="chats-empty">
          <span className="chats-empty-glyph" aria-hidden="true">
            ▦
          </span>
          <strong>{sessions.length === 0 ? 'No sessions yet' : 'All sessions are hidden from the grid'}</strong>
          <p>
            {sessions.length === 0
              ? 'Create a session to track it here alongside the rest of your work.'
              : 'Restore hidden sessions or create a new one to populate the grid.'}
          </p>
          <div className="chats-form-actions">
            {hiddenCount > 0 ? (
              <button type="button" className="chats-btn" onClick={restoreHidden}>
                Restore hidden sessions
              </button>
            ) : null}
            <Link to="/new" className="chats-btn chats-btn--primary">
              New session
            </Link>
          </div>
        </div>
      ) : (
        <SessionGrid sessions={visibleSessions} onRemove={removeFromGrid} />
      )}

      {hiddenCount > 0 && visibleSessions.length > 0 ? (
        <div className="chats-grid-hidden-note">
          <span>
            {hiddenCount} {hiddenCount === 1 ? 'session is' : 'sessions are'} hidden from the grid.
          </span>
          <button type="button" className="chats-btn chats-btn--sm chats-btn--ghost" onClick={restoreHidden}>
            Restore
          </button>
        </div>
      ) : null}

    </div>
  );
}
