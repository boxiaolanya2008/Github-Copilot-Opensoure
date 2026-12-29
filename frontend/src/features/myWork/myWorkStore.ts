import { createStore } from '@/lib/store';
import { wsInvoke } from '@/protocol/client';
import {
  INBOX_COMMANDS,
  emptyMyWorkCounts,
  emptyMyWorkGroups,
  type MyWorkCounts,
  type MyWorkGroup,
  type MyWorkGroupSummary,
  type MyWorkItem,
  type MyWorkListResult,
} from '@shared/domain/inbox';

export type MyWorkLoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface MyWorkStoreState {
  status: MyWorkLoadStatus;
  signedIn: boolean;
  login: string | null;
  avatarUrl: string | null;
  items: MyWorkItem[];
  counts: MyWorkCounts;
  groups: MyWorkGroupSummary[];
  errors: Partial<Record<MyWorkGroup, string>>;
  message: string | null;
  error: string | null;
  loadedAt: number | null;
}

const INITIAL_STATE: MyWorkStoreState = {
  status: 'idle',
  signedIn: false,
  login: null,
  avatarUrl: null,
  items: [],
  counts: emptyMyWorkCounts(),
  groups: emptyMyWorkGroups(),
  errors: {},
  message: null,
  error: null,
  loadedAt: null,
};

export const myWorkStore = createStore<MyWorkStoreState>(INITIAL_STATE, 'myWork');

let myWorkRequestSeq = 0;

function messageOf(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error) return error;
  return "Couldn't load items";
}

export async function loadMyWork(): Promise<void> {
  const seq = ++myWorkRequestSeq;
  const current = myWorkStore.getState();
  const silent = current.status === 'ready';
  myWorkStore.setState({ status: silent ? 'ready' : 'loading', error: null });
  try {
    const result = await wsInvoke<MyWorkListResult>(INBOX_COMMANDS.myWorkList, {}, { timeoutMs: 25_000 });
    if (seq !== myWorkRequestSeq) return;
    myWorkStore.setState({
      status: 'ready',
      signedIn: result.signedIn,
      login: result.login,
      avatarUrl: result.avatarUrl,
      items: result.items,
      counts: result.counts,
      groups: result.groups,
      errors: result.errors,
      message: result.message,
      error: null,
      loadedAt: Date.now(),
    });
  } catch (error) {
    if (seq !== myWorkRequestSeq) return;
    myWorkStore.setState({ status: 'error', error: messageOf(error) });
  }
}

export async function markMyWorkNotificationRead(item: MyWorkItem): Promise<void> {
  if (!item.notificationId) return;
  await wsInvoke(INBOX_COMMANDS.inboxMarkRead, { id: item.notificationId }, { timeoutMs: 15_000 });
  await loadMyWork();
}

export function resetMyWorkStore(): void {
  myWorkRequestSeq += 1;
  myWorkStore.setState(INITIAL_STATE);
}
