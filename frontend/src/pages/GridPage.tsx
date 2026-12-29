import { useEffect, useMemo } from 'react';
import { Navigate } from 'react-router-dom';
import { SessionGrid } from '@/features/chats/SessionGrid';
import { sessionActions, useSessionStore } from '@/stores/sessionStore';

export default function GridPage() {
  const sessions = useSessionStore((state) => state.sessions);
  const gridSelectedIds = useSessionStore((state) => state.gridSelectedIds);
  const pendingNavigationPath = useSessionStore((state) => state.pendingNavigationPath);
  const loaded = useSessionStore((state) => state.loaded);

  useEffect(() => {
    void sessionActions.loadSessions();
  }, []);

  const selectedSessions = useMemo(
    () => gridSelectedIds.map((id) => sessions.get(id)).filter((session): session is NonNullable<typeof session> => session != null),
    [gridSelectedIds, sessions],
  );

  useEffect(() => {
    if (!loaded) return;
    if (selectedSessions.length !== gridSelectedIds.length) {
      sessionActions.setGridSelection(selectedSessions.map((session) => session.id));
    }
  }, [loaded, selectedSessions, gridSelectedIds.length]);

  const handleCloseCell = (sessionId: string) => {
    const remaining = selectedSessions.filter((session) => session.id !== sessionId);
    if (remaining.length >= 2) {
      const index = selectedSessions.findIndex((session) => session.id === sessionId);
      const removeButton = document.getElementById(`session-grid-remove-${encodeURIComponent(sessionId)}`);
      const restoreFocus = removeButton !== null && document.activeElement === removeButton;
      const nextFocusId = restoreFocus
        ? (selectedSessions[index - 1]?.id ?? selectedSessions[index + 1]?.id ?? null)
        : null;
      sessionActions.removeGridSession(sessionId);
      if (nextFocusId) {
        window.setTimeout(() => {
          document.getElementById(`session-grid-remove-${encodeURIComponent(nextFocusId)}`)?.focus();
        }, 0);
      }
      return;
    }
    sessionActions.setGridSelection(remaining.map((session) => session.id));
  };

  if (!loaded) {
    return <div className="flex h-full min-h-0 flex-col overflow-hidden bg-default" data-testid="session-grid-loading" />;
  }

  if (selectedSessions.length < 2) {
    const target =
      pendingNavigationPath ??
      (selectedSessions.length === 1 ? `/chats/${encodeURIComponent(selectedSessions[0].id)}` : '/');
    return <Navigate to={target} replace />;
  }

  return <SessionGrid sessionIds={selectedSessions.map((session) => session.id)} onCloseCell={handleCloseCell} />;
}
