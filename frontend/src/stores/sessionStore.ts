import { createStore, useStore } from '@/lib/store';
import { invoke, subscribe, subscribeTransportStatus } from '@/lib/transport';
import {
  SESSION_EVENT_NAMES,
  SESSION_MODEL_OPTIONS,
  SESSION_RPC,
  type Message,
  type Session,
  type SessionAttachment,
  type SessionFilter,
  type SessionModelOption,
  type SessionPatch,
  type SessionStatus,
  type SessionsCancelResult,
  type SessionsDeltaEvent,
  type SessionsCreateParams,
  type SessionsCreateResult,
  type SessionsDeleteResult,
  type SessionsGetResult,
  type SessionsListResult,
  type SessionsModelsResult,
  type SessionsMessageEvent,
  type SessionsSendMessageResult,
  type SessionsStatusEvent,
  type SessionsUpdatedEvent,
} from '@shared/domain/sessions';

export interface SessionFilterState {
  query: string;
  status: SessionStatus | 'all';
  workspaceId: string | null;
}

export interface SessionState {
  sessions: Session[];
  messagesBySession: Record<string, Message[]>;
  loadedSessionIds: Record<string, boolean>;
  activeSessionId: string | null;
  filter: SessionFilterState;
  models: SessionModelOption[];
  listLoading: boolean;
  detailLoading: boolean;
  sendingSessionIds: string[];
  streamingSessionIds: string[];
  cancellingSessionIds: string[];
  deletingSessionIds: string[];
  error: string | null;
  detailError: string | null;
  listRequested: boolean;
}

const initialFilter: SessionFilterState = {
  query: '',
  status: 'all',
  workspaceId: null,
};

const initialState: SessionState = {
  sessions: [],
  messagesBySession: {},
  loadedSessionIds: {},
  activeSessionId: null,
  filter: initialFilter,
  models: SESSION_MODEL_OPTIONS,
  listLoading: false,
  detailLoading: false,
  sendingSessionIds: [],
  streamingSessionIds: [],
  cancellingSessionIds: [],
  deletingSessionIds: [],
  error: null,
  detailError: null,
  listRequested: false,
};

const store = createStore<SessionState>(initialState);
export const sessionStore = store;

export function useSessionStore<U>(selector: (state: SessionState) => U): U {
  return useStore(store, selector);
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

function toggled(ids: string[], id: string, active: boolean): string[] {
  if (active) return ids.includes(id) ? ids : [...ids, id];
  return ids.includes(id) ? ids.filter((item) => item !== id) : ids;
}

function sortSessions(sessions: Session[]): Session[] {
  return [...sessions].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function upsertSessionInState(state: SessionState, session: Session): SessionState {
  const exists = state.sessions.some((item) => item.id === session.id);
  const current = state.sessions.find((item) => item.id === session.id);
  const merged: Session = {
    ...current,
    ...session,
    messageCount: session.messageCount ?? current?.messageCount,
  };
  const sessions = exists
    ? state.sessions.map((item) => (item.id === session.id ? merged : item))
    : [merged, ...state.sessions];
  return { ...state, sessions: sortSessions(sessions) };
}

function mergeMessage(messages: Message[], message: Message): Message[] {
  const index = messages.findIndex((item) => item.id === message.id);
  if (index >= 0) {
    const next = [...messages];
    next[index] = { ...messages[index], ...message };
    return next;
  }
  return [...messages, message].sort(
    (a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
  );
}

function appendMessageToState(state: SessionState, sessionId: string, message: Message): SessionState {
  const existing = state.messagesBySession[sessionId] ?? [];
  const messages = mergeMessage(existing, message);
  const sessions = state.sessions.map((item) =>
    item.id === sessionId ? { ...item, messageCount: messages.length } : item,
  );
  return {
    ...state,
    sessions,
    messagesBySession: { ...state.messagesBySession, [sessionId]: messages },
  };
}

function upsertSession(session: Session): void {
  store.setState((state) => upsertSessionInState(state, session));
}

function appendMessage(sessionId: string, message: Message): void {
  store.setState((state) => appendMessageToState(state, sessionId, message));
}

function removeSessionFromState(state: SessionState, id: string): SessionState {
  const { [id]: _removedMessages, ...messagesBySession } = state.messagesBySession;
  const { [id]: _removedLoaded, ...loadedSessionIds } = state.loadedSessionIds;
  return {
    ...state,
    sessions: state.sessions.filter((item) => item.id !== id),
    messagesBySession,
    loadedSessionIds,
    activeSessionId: state.activeSessionId === id ? null : state.activeSessionId,
    streamingSessionIds: state.streamingSessionIds.filter((item) => item !== id),
  };
}

export function buildSessionFilter(filter: SessionFilterState): SessionFilter {
  const result: SessionFilter = {};
  const query = filter.query.trim();
  if (query) result.query = query;
  if (filter.status !== 'all') result.status = filter.status;
  if (filter.workspaceId) result.workspaceId = filter.workspaceId;
  return result;
}

export function filterSessions(sessions: Session[], filter: SessionFilterState): Session[] {
  const query = filter.query.trim().toLowerCase();
  return sessions.filter((session) => {
    if (filter.status !== 'all' && session.status !== filter.status) return false;
    if (filter.workspaceId && session.workspaceId !== filter.workspaceId) return false;
    if (!query) return true;
    return (
      session.title.toLowerCase().includes(query) ||
      session.model.toLowerCase().includes(query) ||
      session.id.toLowerCase().includes(query)
    );
  });
}

export function selectVisibleSessions(state: SessionState): Session[] {
  return filterSessions(state.sessions, state.filter);
}

export async function loadModels(): Promise<void> {
  try {
    const result = await invoke<SessionsModelsResult>(SESSION_RPC.models, {});
    if (result?.models?.length) store.setState({ models: result.models });
  } catch {
    // Keep the built-in fallback list when the engine model catalog cannot be reached.
  }
}

let listRequestSeq = 0;
const detailRequestSeq = new Map<string, number>();

export async function loadSessions(): Promise<void> {
  const seq = ++listRequestSeq;
  store.setState({ listLoading: true, error: null, listRequested: true });
  try {
    const result = await invoke<SessionsListResult>(SESSION_RPC.list, { filter: {} });
    if (seq !== listRequestSeq) return;
    store.setState({ sessions: sortSessions(result.sessions), listLoading: false });
  } catch (error) {
    if (seq !== listRequestSeq) return;
    store.setState({ listLoading: false, error: errorMessage(error) });
  }
}

export async function loadSession(id: string): Promise<void> {
  const seq = (detailRequestSeq.get(id) ?? 0) + 1;
  detailRequestSeq.set(id, seq);
  store.setState({ activeSessionId: id, detailLoading: true, detailError: null });
  try {
    const result = await invoke<SessionsGetResult>(SESSION_RPC.get, { id });
    if (detailRequestSeq.get(id) !== seq) return;
    store.setState((state) => {
      const withSession = upsertSessionInState(state, result.session);
      return {
        ...withSession,
        messagesBySession: { ...withSession.messagesBySession, [id]: result.messages },
        loadedSessionIds: { ...withSession.loadedSessionIds, [id]: true },
        detailLoading: false,
      };
    });
  } catch (error) {
    if (detailRequestSeq.get(id) !== seq) return;
    store.setState({ detailLoading: false, detailError: errorMessage(error) });
  }
}

export async function createSession(params: SessionsCreateParams = {}): Promise<Session> {
  store.setState({ error: null });
  try {
    const result = await invoke<SessionsCreateResult>(SESSION_RPC.create, params);
    store.setState((state) => ({
      ...upsertSessionInState(state, result.session),
      messagesBySession: { ...state.messagesBySession, [result.session.id]: [] },
      loadedSessionIds: { ...state.loadedSessionIds, [result.session.id]: true },
    }));
    return result.session;
  } catch (error) {
    store.setState({ error: errorMessage(error) });
    throw error;
  }
}

export async function updateSession(id: string, patch: SessionPatch): Promise<Session | null> {
  try {
    const result = await invoke<{ session: Session }>(SESSION_RPC.update, { id, patch });
    upsertSession(result.session);
    return result.session;
  } catch (error) {
    store.setState({ error: errorMessage(error) });
    return null;
  }
}

export async function deleteSession(id: string): Promise<boolean> {
  store.setState((state) => ({ deletingSessionIds: toggled(state.deletingSessionIds, id, true), error: null }));
  try {
    await invoke<SessionsDeleteResult>(SESSION_RPC.delete, { id });
    store.setState((state) => removeSessionFromState(state, id));
    return true;
  } catch (error) {
    store.setState({ error: errorMessage(error) });
    return false;
  } finally {
    store.setState((state) => ({ deletingSessionIds: toggled(state.deletingSessionIds, id, false) }));
  }
}

export async function sendMessage(
  sessionId: string,
  text: string,
  attachments?: SessionAttachment[],
): Promise<SessionsSendMessageResult | null> {
  store.setState((state) => ({
    sendingSessionIds: toggled(state.sendingSessionIds, sessionId, true),
    detailError: null,
  }));
  try {
    const params = attachments && attachments.length > 0 ? { sessionId, text, attachments } : { sessionId, text };
    const result = await invoke<SessionsSendMessageResult>(SESSION_RPC.sendMessage, params);
    store.setState((state) => {
      let next = upsertSessionInState(state, result.session);
      if (result.userMessage) next = appendMessageToState(next, sessionId, result.userMessage);
      if (result.assistantMessage) next = appendMessageToState(next, sessionId, result.assistantMessage);
      return {
        ...next,
        loadedSessionIds: { ...next.loadedSessionIds, [sessionId]: true },
        activeSessionId: sessionId,
      };
    });
    return result;
  } catch (error) {
    store.setState({ detailError: errorMessage(error) });
    return null;
  } finally {
    store.setState((state) => ({ sendingSessionIds: toggled(state.sendingSessionIds, sessionId, false) }));
  }
}

export async function cancelSession(sessionId: string): Promise<Session | null> {
  store.setState((state) => ({ cancellingSessionIds: toggled(state.cancellingSessionIds, sessionId, true) }));
  try {
    const result = await invoke<SessionsCancelResult>(SESSION_RPC.cancel, { sessionId });
    upsertSession(result.session);
    return result.session;
  } catch (error) {
    store.setState({ detailError: errorMessage(error) });
    return null;
  } finally {
    store.setState((state) => ({ cancellingSessionIds: toggled(state.cancellingSessionIds, sessionId, false) }));
  }
}

export function setFilter(patch: Partial<SessionFilterState>): void {
  store.setState((state) => ({ filter: { ...state.filter, ...patch } }));
}

export function resetFilter(): void {
  store.setState({ filter: initialFilter });
}

export function clearSessionError(scope: 'list' | 'detail' = 'list'): void {
  store.setState(scope === 'list' ? { error: null } : { detailError: null });
}

subscribe(SESSION_EVENT_NAMES.message, (payload) => {
  const event = payload as SessionsMessageEvent;
  if (!event?.sessionId || !event.message) return;
  appendMessage(event.sessionId, event.message);
});

subscribe(SESSION_EVENT_NAMES.updated, (payload) => {
  const event = payload as SessionsUpdatedEvent;
  if (!event?.session) return;
  upsertSession(event.session);
});

subscribe(SESSION_EVENT_NAMES.deleted, (payload) => {
  const event = payload as { id?: string };
  const id = event?.id;
  if (!id) return;
  store.setState((state) => removeSessionFromState(state, id));
});

subscribe(SESSION_EVENT_NAMES.status, (payload) => {
  const event = payload as SessionsStatusEvent;
  if (!event?.sessionId) return;
  const active = event.status === 'running';
  store.setState((state) => {
    const streamingSessionIds = toggled(state.streamingSessionIds, event.sessionId, active);
    return { ...state, streamingSessionIds };
  });
});

subscribe(SESSION_EVENT_NAMES.delta, (payload) => {
  const event = payload as SessionsDeltaEvent;
  if (!event?.sessionId || !event.messageId || typeof event.delta !== 'string') return;
  store.setState((state) => {
    const messages = state.messagesBySession[event.sessionId];
    if (!messages) return state;
    const index = messages.findIndex((item) => item.id === event.messageId);
    if (index < 0) return state;
    const nextMessages = [...messages];
    nextMessages[index] = { ...messages[index], content: messages[index].content + event.delta };
    return {
      ...state,
      messagesBySession: { ...state.messagesBySession, [event.sessionId]: nextMessages },
    };
  });
});

subscribeTransportStatus((status) => {
  if (status !== 'online') return;
  const state = store.getState();
  if (state.listRequested) {
    void loadSessions();
    void loadModels();
  }
  const activeId = state.activeSessionId;
  if (activeId && state.loadedSessionIds[activeId]) {
    void loadSession(activeId);
  }
});

Object.assign(store, {
  loadSessions,
  loadModels,
  loadSession,
  createSession,
  updateSession,
  deleteSession,
  sendMessage,
  cancelSession,
  setFilter,
  resetFilter,
  clearSessionError,
});
