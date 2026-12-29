import { createStore } from '@/lib/store';
import { wsInvoke } from '@/protocol/client';
import {
  INBOX_COMMANDS,
  type InboxListResult,
  type InboxMarkAllReadResult,
  type InboxMarkReadResult,
  type InboxNotification,
  type InboxRespondInput,
  type InboxRespondResult,
} from '@shared/domain/inbox';

export type InboxLoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface InboxStoreState {
  status: InboxLoadStatus;
  signedIn: boolean;
  login: string | null;
  items: InboxNotification[];
  unread: number;
  total: number;
  all: boolean;
  message: string | null;
  error: string | null;
  loadedAt: number | null;
}

const INITIAL_STATE: InboxStoreState = {
  status: 'idle',
  signedIn: false,
  login: null,
  items: [],
  unread: 0,
  total: 0,
  all: false,
  message: null,
  error: null,
  loadedAt: null,
};

export const inboxStore = createStore<InboxStoreState>(INITIAL_STATE, 'inbox');

let inboxRequestSeq = 0;

function messageOf(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error) return error;
  return "Couldn't load items";
}

function applyItemRead(state: InboxStoreState, id: string): Partial<InboxStoreState> {
  if (state.status !== 'ready') return {};
  const items = state.items.map((item) => (item.id === id ? { ...item, unread: false } : item));
  return { items, unread: items.filter((item) => item.unread).length };
}

export async function loadInbox(options: { all?: boolean } = {}): Promise<void> {
  const current = inboxStore.getState();
  const all = options.all ?? current.all;
  const seq = ++inboxRequestSeq;
  const silent = current.status === 'ready' && current.all === all;
  inboxStore.setState({ all, status: silent ? 'ready' : 'loading', error: null });
  try {
    const result = await wsInvoke<InboxListResult>(INBOX_COMMANDS.inboxList, { all }, { timeoutMs: 15_000 });
    if (seq !== inboxRequestSeq) return;
    inboxStore.setState({
      status: 'ready',
      signedIn: result.signedIn,
      login: result.login,
      items: result.items,
      unread: result.unread,
      total: result.total,
      all: result.all,
      message: result.message,
      error: null,
      loadedAt: Date.now(),
    });
  } catch (error) {
    if (seq !== inboxRequestSeq) return;
    inboxStore.setState({ status: 'error', error: messageOf(error) });
  }
}

export async function markInboxRead(id: string): Promise<void> {
  await wsInvoke<InboxMarkReadResult>(INBOX_COMMANDS.inboxMarkRead, { id }, { timeoutMs: 15_000 });
  inboxStore.setState((state) => applyItemRead(state, id));
}

export async function markAllInboxRead(): Promise<void> {
  await wsInvoke<InboxMarkAllReadResult>(INBOX_COMMANDS.inboxMarkAllRead, {}, { timeoutMs: 15_000 });
  inboxStore.setState((state) => (state.status === 'ready' ? { unread: 0, items: state.items.map((item) => ({ ...item, unread: false })) } : {}));
  await loadInbox();
}

export async function respondToInbox(input: InboxRespondInput): Promise<InboxRespondResult> {
  const result = await wsInvoke<InboxRespondResult>(INBOX_COMMANDS.inboxRespond, { ...input }, { timeoutMs: 20_000 });
  const targetId = result.itemId ?? input.id ?? null;
  if (targetId) inboxStore.setState((state) => applyItemRead(state, targetId));
  return result;
}

export function resetInboxStore(): void {
  inboxRequestSeq += 1;
  inboxStore.setState(INITIAL_STATE);
}
