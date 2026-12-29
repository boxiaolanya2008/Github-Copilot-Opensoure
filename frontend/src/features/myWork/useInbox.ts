import { useCallback, useEffect, useState } from 'react';
import { onServerEvent, wsInvoke } from '@/protocol/client';
import {
  WORK_ITEM_COMMANDS,
  type InboxItem,
  type InboxListResult,
  type InboxRespondInput,
  type InboxRespondResult,
} from '@shared/domain/workItems';

export type InboxStatus = 'loading' | 'ready' | 'error';

export interface InboxState {
  status: InboxStatus;
  items: InboxItem[];
  unread: number;
  total: number;
  error: string | null;
}

const INBOX_EVENTS = new Set(['inbox_item_resolved', 'inbox_updated']);

export function useInbox() {
  const [state, setState] = useState<InboxState>({ status: 'loading', items: [], unread: 0, total: 0, error: null });

  const load = useCallback(async () => {
    setState((current) => ({ ...current, status: current.items.length > 0 ? current.status : 'loading', error: null }));
    try {
      const result = await wsInvoke<InboxListResult>(WORK_ITEM_COMMANDS.inboxList, {}, { timeoutMs: 8000 });
      setState({ status: 'ready', items: result.items, unread: result.unread, total: result.total, error: null });
    } catch (error) {
      const message = error instanceof Error && error.message ? error.message : "Couldn't load items";
      setState((current) => ({ ...current, status: 'error', error: message }));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    return onServerEvent((event) => {
      if (INBOX_EVENTS.has(event.type)) void load();
    });
  }, [load]);

  const respond = useCallback(async (input: InboxRespondInput) => {
    const result = await wsInvoke<InboxRespondResult>(WORK_ITEM_COMMANDS.inboxRespond, { ...input }, { timeoutMs: 8000 });
    setState((current) => {
      const items = current.items.map((item) => (item.id === result.item.id ? result.item : item));
      return { ...current, items, unread: items.filter((item) => !item.read).length };
    });
  }, []);

  const markRead = useCallback(async (id?: string) => {
    const result = await wsInvoke<InboxListResult>(WORK_ITEM_COMMANDS.inboxMarkRead, id ? { id } : {}, { timeoutMs: 8000 });
    setState({ status: 'ready', items: result.items, unread: result.unread, total: result.total, error: null });
  }, []);

  return { ...state, reload: load, respond, markRead };
}
