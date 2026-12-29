import { useCallback, useEffect } from 'react';
import { onServerEvent } from '@/protocol/client';
import { useStore } from '@/lib/store';
import { INBOX_EVENTS } from '@shared/domain/inbox';
import { loadMyWork, markMyWorkNotificationRead, myWorkStore } from './myWorkStore';

export function useMyWork() {
  const state = useStore(myWorkStore, (current) => current);

  useEffect(() => {
    if (myWorkStore.getState().status === 'idle') void loadMyWork();
  }, []);

  useEffect(() => {
    return onServerEvent((event) => {
      if (event.type === INBOX_EVENTS.updated) void loadMyWork();
    });
  }, []);

  const reload = useCallback(() => loadMyWork(), []);
  const markNotificationRead = useCallback((item: Parameters<typeof markMyWorkNotificationRead>[0]) => markMyWorkNotificationRead(item), []);

  return { ...state, reload, markNotificationRead };
}
