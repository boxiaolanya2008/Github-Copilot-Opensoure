import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { SessionsSection } from '@/features/chats/SessionList';
import { sessionActions } from '@/stores/sessionStore';

export default function ChatsPage() {
  const navigate = useNavigate();

  useEffect(() => {
    void sessionActions.loadSessions();
  }, []);

  const handleSelectSession = (sessionId: string) => {
    sessionActions.openSession(sessionId);
    navigate(`/chats/${encodeURIComponent(sessionId)}`);
  };

  const handleNewSession = () => {
    navigate('/new');
  };

  const handleOpenInGrid = () => {
    navigate('/grid');
  };

  const handleArchiveSession = (sessionId: string) => {
    void sessionActions.archiveSession(sessionId).catch(() => {});
  };

  const handleDeleteSession = (sessionId: string) => {
    void sessionActions.deleteSession(sessionId).catch(() => {});
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-default" data-testid="chats-page">
      <div className="min-h-0 flex-1 overflow-y-auto py-2">
        <SessionsSection
          showHeader
          showNewSessionButton
          onSelectSession={handleSelectSession}
          onNewSession={handleNewSession}
          onOpenInGrid={handleOpenInGrid}
          onArchiveSession={handleArchiveSession}
          onDeleteSession={handleDeleteSession}
        />
      </div>
    </div>
  );
}
