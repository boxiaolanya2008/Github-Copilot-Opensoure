import { useCallback, useEffect } from 'react';
import { onServerEvent } from '@/protocol/client';
import { useStore } from '@/lib/store';
import { INBOX_EVENTS } from '@shared/domain/inbox';
import { inboxStore, loadInbox, markAllInboxRead, markInboxRead, respondToInbox } from '@/stores/inboxStore';

export function useInbox() {
  const state = useStore(inboxStore, (current) => current);

  useEffect(() => {
    if (inboxStore.getState().status === 'idle') void loadInbox();
  }, []);

  useEffect(() => {
    return onServerEvent((event) => {
      if (event.type === INBOX_EVENTS.updated) void loadInbox();
    });
  }, []);

  const reload = useCallback(() => loadInbox(), []);
  const setFilter = useCallback((all: boolean) => loadInbox({ all }), []);
  const markRead = useCallback((id: string) => markInboxRead(id), []);
  const markAllRead = useCallback(() => markAllInboxRead(), []);
  const respond = useCallback((input: Parameters<typeof respondToInbox>[0]) => respondToInbox(input), []);

  return { ...state, reload, setFilter, markRead, markAllRead, respond };
}
