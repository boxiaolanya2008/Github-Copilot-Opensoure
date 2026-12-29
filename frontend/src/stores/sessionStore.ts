import {
  SESSION_COMMANDS,
  SESSION_EVENTS,
  isRecord,
  normalizeSessionRecord,
  type AbortSessionResponse,
  type ArchiveSessionResponse,
  type CreateSessionParams,
  type CreateSessionResponse,
  type DeleteSessionResponse,
  type ForkSessionResponse,
  type RenameSessionResponse,
  type SessionReadState,
  type SessionReadStatesResponse,
  type SessionRecord,
  type SetSessionReadStateResponse,
} from '@shared/domain/sessions';
import { createStore, useStore } from '@/lib/store';
import { onServerEvent, onSocketStatus, wsInvoke } from '@/protocol/client';
import {
  SESSION_EMPTY_FILTERS,
  hasActiveSessionFilters,
  patchDetailField,
  patchFilterList,
  type SessionDetailField,
  type SessionEnvironmentFilter,
  type SessionFilterState,
  type SessionPullRequestFilter,
  type SessionSortMode,
  type SessionSourceFilter,
  type SessionStatusFilter,
  type SessionViewMode,
} from '@/features/chats/sessionPresentation';

export interface SessionRecordState extends SessionRecord {
  hasUnread: boolean;
  unread?: boolean;
  hasHistoryLoaded?: boolean;
}

export interface SessionStoreState {
  sessions: Map<string, SessionRecordState>;
  activeSessionId: string | null;
  loaded: boolean;
  loading: boolean;
  loadError: string | null;
  lastLoadedAt: number | null;
  readStates: Map<string, SessionReadState>;
  repositoryNames: Record<string, string>;
  viewMode: SessionViewMode;
  sortMode: SessionSortMode;
  statusFilters: SessionStatusFilter[];
  pullRequestFilters: SessionPullRequestFilter[];
  environmentFilters: SessionEnvironmentFilter[];
  sourceFilters: SessionSourceFilter[];
  detailFields: SessionDetailField[];
  hiddenSessionIds: string[];
  collapsedIds: Record<string, boolean>;
  collapsedSectionIds: string[];
  gridSelectedIds: string[];
  pendingNavigationPath: string | null;
  editingSessionId: string | null;
  renameBlurGuardId: string | null;
}

const SESSION_PREFS_STORAGE_KEY = 'github-sidebar-session-prefs';

interface PersistedSessionPrefs {
  viewMode: SessionViewMode;
  sortMode: SessionSortMode;
  statusFilters: SessionStatusFilter[];
  pullRequestFilters: SessionPullRequestFilter[];
  environmentFilters: SessionEnvironmentFilter[];
  sourceFilters: SessionSourceFilter[];
  detailFields: SessionDetailField[];
  collapsedIds: Record<string, boolean>;
  collapsedSectionIds: string[];
  hiddenSessionIds: string[];
}

const VIEW_MODES: readonly SessionViewMode[] = ['grouped', 'flat', 'state', 'environment'];
const SORT_MODES: readonly SessionSortMode[] = ['activity', 'creation', 'status', 'alphabetically-asc', 'alphabetically-desc'];
const STATUS_FILTERS: readonly SessionStatusFilter[] = ['needs-attention', 'unread', 'working', 'done'];
const PULL_REQUEST_FILTERS: readonly SessionPullRequestFilter[] = ['draft', 'open', 'merged', 'closed', 'none'];
const ENVIRONMENT_FILTERS: readonly SessionEnvironmentFilter[] = ['local', 'cloud'];
const SOURCE_FILTERS: readonly SessionSourceFilter[] = ['desktop', 'cli', 'automation'];
const DETAIL_FIELDS: readonly SessionDetailField[] = ['project', 'branch'];

function readPersistedPrefs(): Partial<PersistedSessionPrefs> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(SESSION_PREFS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return {};
    const prefs: Partial<PersistedSessionPrefs> = {};
    if (typeof parsed.viewMode === 'string' && (VIEW_MODES as readonly string[]).includes(parsed.viewMode)) {
      prefs.viewMode = parsed.viewMode as SessionViewMode;
    }
    if (typeof parsed.sortMode === 'string' && (SORT_MODES as readonly string[]).includes(parsed.sortMode)) {
      prefs.sortMode = parsed.sortMode as SessionSortMode;
    }
    prefs.statusFilters = filterValues(parsed.statusFilters, STATUS_FILTERS);
    prefs.pullRequestFilters = filterValues(parsed.pullRequestFilters, PULL_REQUEST_FILTERS);
    prefs.environmentFilters = filterValues(parsed.environmentFilters, ENVIRONMENT_FILTERS);
    prefs.sourceFilters = filterValues(parsed.sourceFilters, SOURCE_FILTERS);
    prefs.detailFields = filterValues(parsed.detailFields, DETAIL_FIELDS);
    if (isRecord(parsed.collapsedIds)) {
      const collapsed: Record<string, boolean> = {};
      for (const [key, value] of Object.entries(parsed.collapsedIds)) {
        if (value === true) collapsed[key] = true;
      }
      prefs.collapsedIds = collapsed;
    }
    prefs.collapsedSectionIds = filterValues(parsed.collapsedSectionIds, undefined);
    prefs.hiddenSessionIds = filterValues(parsed.hiddenSessionIds, undefined);
    return prefs;
  } catch {
    return {};
  }
}

function filterValues<T extends string>(value: unknown, allowed: readonly T[] | undefined): T[] {
  if (!Array.isArray(value)) return [];
  const strings = value.filter((entry): entry is string => typeof entry === 'string');
  if (!allowed) return strings as T[];
  return strings.filter((entry): entry is T => (allowed as readonly string[]).includes(entry));
}

function writePersistedPrefs(state: SessionStoreState): void {
  if (typeof localStorage === 'undefined') return;
  const prefs: PersistedSessionPrefs = {
    viewMode: state.viewMode,
    sortMode: state.sortMode,
    statusFilters: state.statusFilters,
    pullRequestFilters: state.pullRequestFilters,
    environmentFilters: state.environmentFilters,
    sourceFilters: state.sourceFilters,
    detailFields: state.detailFields,
    collapsedIds: state.collapsedIds,
    collapsedSectionIds: state.collapsedSectionIds,
    hiddenSessionIds: state.hiddenSessionIds,
  };
  try {
    localStorage.setItem(SESSION_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Storage can be unavailable in private or sandboxed browsing contexts.
  }
}

const persistedPrefs = readPersistedPrefs();

const initialState: SessionStoreState = {
  sessions: new Map(),
  activeSessionId: null,
  loaded: false,
  loading: false,
  loadError: null,
  lastLoadedAt: null,
  readStates: new Map(),
  repositoryNames: {},
  viewMode: persistedPrefs.viewMode ?? 'grouped',
  sortMode: persistedPrefs.sortMode ?? 'activity',
  statusFilters: persistedPrefs.statusFilters ?? [...SESSION_EMPTY_FILTERS.statusFilters],
  pullRequestFilters: persistedPrefs.pullRequestFilters ?? [...SESSION_EMPTY_FILTERS.pullRequestFilters],
  environmentFilters: persistedPrefs.environmentFilters ?? [...SESSION_EMPTY_FILTERS.environmentFilters],
  sourceFilters: persistedPrefs.sourceFilters ?? [...SESSION_EMPTY_FILTERS.sourceFilters],
  detailFields: persistedPrefs.detailFields ?? [],
  hiddenSessionIds: persistedPrefs.hiddenSessionIds ?? [],
  collapsedIds: persistedPrefs.collapsedIds ?? {},
  collapsedSectionIds: persistedPrefs.collapsedSectionIds ?? [],
  gridSelectedIds: [],
  pendingNavigationPath: null,
  editingSessionId: null,
  renameBlurGuardId: null,
};

export const sessionStore = createStore<SessionStoreState>(initialState, 'SessionStore');

function toSessionRecordState(raw: unknown, existing?: SessionRecordState): SessionRecordState | null {
  const normalized = normalizeSessionRecord(raw);
  if (!normalized) return null;
  const base = existing ?? undefined;
  const merged: SessionRecordState = {
    ...(base ?? {}),
    ...normalized,
    hasUnread: normalized.hasUnread === true,
    unread: normalized.hasUnread === true,
  };
  return merged;
}

function applyReadStateToSession(session: SessionRecordState, state: SessionReadState | undefined): SessionRecordState {
  if (!state) return session;
  const hasUnread = !state.is_read;
  const next: SessionRecordState = { ...session, hasUnread, unread: hasUnread };
  if (state.is_read) {
    delete next.unreadSource;
    delete next.agentMergeUnreadIsBackground;
    delete next.agentMergeUnreadIsCoordination;
    if (next.status === 'completed' || next.status === 'agent-merge-updates') next.status = 'idle';
  }
  return next;
}

function applySessionList(list: unknown, states?: unknown): void {
  const entries = Array.isArray(list) ? list : [];
  const current = sessionStore.getState();
  const nextSessions = new Map<string, SessionRecordState>();
  for (const entry of entries) {
    const raw = entry as Record<string, unknown>;
    const id = typeof raw?.id === 'string' ? raw.id : typeof raw?.session_id === 'string' ? raw.session_id : '';
    if (!id) continue;
    const existing = current.sessions.get(id);
    const normalized = toSessionRecordState(entry, existing);
    if (!normalized) continue;
    const readState = current.readStates.get(id);
    nextSessions.set(id, applyReadStateToSession(normalized, readState));
  }
  for (const [id, existing] of current.sessions) {
    if (!nextSessions.has(id) && existing.archivedAt != null) nextSessions.set(id, existing);
  }
  sessionStore.setState({
    sessions: nextSessions,
    loaded: true,
    loading: false,
    loadError: null,
    lastLoadedAt: Date.now(),
  });
  if (Array.isArray(states)) applyReadStates(states);
}

function applyReadStates(rawStates: unknown): void {
  if (!Array.isArray(rawStates)) return;
  const readStates = new Map(sessionStore.getState().readStates);
  const sessions = new Map(sessionStore.getState().sessions);
  for (const entry of rawStates) {
    if (!isRecord(entry)) continue;
    const sessionId = typeof entry.session_id === 'string' ? entry.session_id : typeof entry.sessionId === 'string' ? entry.sessionId : '';
    if (!sessionId) continue;
    const isRead = entry.is_read === true || entry.isRead === true;
    const state: SessionReadState = {
      session_id: sessionId,
      is_read: isRead,
      ...(typeof entry.host_id === 'string' ? { host_id: entry.host_id } : {}),
      ...(typeof entry.updated_at === 'string' ? { updated_at: entry.updated_at } : {}),
    };
    readStates.set(sessionId, state);
    const session = sessions.get(sessionId);
    if (session) sessions.set(sessionId, applyReadStateToSession(session, state));
  }
  sessionStore.setState({ readStates, sessions });
}

function applyReadState(sessionId: string, isRead: boolean): void {
  const state = sessionStore.getState();
  const readStates = new Map(state.readStates);
  readStates.set(sessionId, {
    session_id: sessionId,
    is_read: isRead,
    host_id: 'local',
    updated_at: new Date().toISOString(),
  });
  const sessions = new Map(state.sessions);
  const session = sessions.get(sessionId);
  let changedSession = false;
  if (session) {
    sessions.set(sessionId, applyReadStateToSession(session, readStates.get(sessionId)));
    changedSession = true;
  }
  sessionStore.setState({ readStates, ...(changedSession ? { sessions } : {}) });
}

function upsertSession(raw: unknown): SessionRecordState | null {
  const state = sessionStore.getState();
  const rawRecord = isRecord(raw) ? raw : null;
  const id = rawRecord && typeof rawRecord.id === 'string' ? rawRecord.id : '';
  if (!id) return null;
  const existing = state.sessions.get(id);
  const next = toSessionRecordState(raw, existing);
  if (!next) return null;
  const withRead = applyReadStateToSession(next, state.readStates.get(id));
  const sessions = new Map(state.sessions);
  sessions.set(id, withRead);
  sessionStore.setState({ sessions });
  return withRead;
}

function removeSessionLocal(sessionId: string): void {
  const state = sessionStore.getState();
  const sessions = new Map(state.sessions);
  sessions.delete(sessionId);
  const readStates = new Map(state.readStates);
  readStates.delete(sessionId);
  sessionStore.setState({
    sessions,
    readStates,
    activeSessionId: state.activeSessionId === sessionId ? null : state.activeSessionId,
    gridSelectedIds: state.gridSelectedIds.filter((id) => id !== sessionId),
    editingSessionId: state.editingSessionId === sessionId ? null : state.editingSessionId,
  });
}

function updateSessionLocal(sessionId: string, patch: Partial<SessionRecordState>): void {
  const state = sessionStore.getState();
  const existing = state.sessions.get(sessionId);
  if (!existing) return;
  const sessions = new Map(state.sessions);
  sessions.set(sessionId, { ...existing, ...patch });
  sessionStore.setState({ sessions });
}

function applyRepositoryNames(value: unknown): void {
  const list = Array.isArray(value)
    ? value
    : isRecord(value) && Array.isArray(value.repositories)
      ? value.repositories
      : [];
  const names: Record<string, string> = {};
  for (const entry of list) {
    if (!isRecord(entry) || typeof entry.id !== 'string' || entry.id.length === 0) continue;
    const label =
      typeof entry.name === 'string' && entry.name.trim().length > 0
        ? entry.name.trim()
        : typeof entry.fullName === 'string' && entry.fullName.trim().length > 0
          ? entry.fullName.trim()
          : entry.id;
    names[entry.id] = label;
  }
  if (Object.keys(names).length > 0) sessionStore.setState({ repositoryNames: names });
}

let loadPromise: Promise<void> | null = null;
let lastLoadAt = 0;

async function loadSessions(force = false): Promise<void> {
  const state = sessionStore.getState();
  if (loadPromise && !force) return loadPromise;
  if (!force && state.loading) return;
  if (!force && state.loaded && Date.now() - lastLoadAt < 1000) return;
  lastLoadAt = Date.now();
  sessionStore.setState({ loading: true });
  const run = (async () => {
    try {
      const [sessionResult, repositoryResult] = await Promise.allSettled([
        wsInvoke<SessionReadStatesResponse & { sessions?: unknown }>(
          SESSION_COMMANDS.listGeneralChatSessions,
          {},
          { timeoutMs: 8000 },
        ),
        wsInvoke<unknown>('list_repositories', {}, { timeoutMs: 8000 }),
      ]);
      if (repositoryResult.status === 'fulfilled') applyRepositoryNames(repositoryResult.value);
      if (sessionResult.status !== 'fulfilled') throw sessionResult.reason;
      const response = sessionResult.value;
      const list = Array.isArray(response?.sessions)
        ? response.sessions
        : Array.isArray(response as unknown)
          ? (response as unknown)
          : [];
      applySessionList(list, response?.states);
    } catch (error) {
      sessionStore.setState({
        loading: false,
        loaded: true,
        loadError: error instanceof Error ? error.message : String(error),
      });
    } finally {
      loadPromise = null;
    }
  })();
  loadPromise = run;
  return run;
}

async function createSession(params: CreateSessionParams = {}): Promise<CreateSessionResponse> {
  const response = await wsInvoke<CreateSessionResponse>(SESSION_COMMANDS.createSession, params);
  if (response?.session) upsertSession(response.session);
  return response;
}

async function renameSession(sessionId: string, title: string): Promise<void> {
  const trimmed = title.trim();
  if (trimmed.length === 0) throw new Error('Rename needs a name');
  const previous = sessionStore.getState().sessions.get(sessionId)?.title;
  updateSessionLocal(sessionId, { title: trimmed });
  try {
    const response = await wsInvoke<RenameSessionResponse>(SESSION_COMMANDS.renameSession, {
      session_id: sessionId,
      title: trimmed,
    });
    if (response?.session) upsertSession(response.session);
  } catch (error) {
    updateSessionLocal(sessionId, { title: previous });
    throw error;
  }
}

async function deleteSession(sessionId: string): Promise<void> {
  const previous = sessionStore.getState().sessions.get(sessionId);
  removeSessionLocal(sessionId);
  try {
    await wsInvoke<DeleteSessionResponse>(SESSION_COMMANDS.deleteSession, { session_id: sessionId });
  } catch (error) {
    if (previous) {
      const sessions = new Map(sessionStore.getState().sessions);
      sessions.set(sessionId, previous);
      sessionStore.setState({ sessions });
    }
    throw error;
  }
}

async function archiveSession(sessionId: string, archived = true): Promise<void> {
  const previous = sessionStore.getState().sessions.get(sessionId);
  const now = new Date().toISOString();
  updateSessionLocal(sessionId, {
    archivedAt: archived ? now : null,
    ...(archived ? { pinned: false, hasUnread: false, unread: false } : {}),
  });
  try {
    const command = archived ? SESSION_COMMANDS.archiveSession : SESSION_COMMANDS.restoreSession;
    const response = await wsInvoke<ArchiveSessionResponse>(command, { session_id: sessionId });
    if (response?.session) upsertSession(response.session);
  } catch (error) {
    if (previous) updateSessionLocal(sessionId, previous);
    throw error;
  }
}

async function forkSession(sessionId: string, extras: Record<string, unknown> = {}): Promise<ForkSessionResponse> {
  const response = await wsInvoke<ForkSessionResponse>(SESSION_COMMANDS.forkSession, {
    session_id: sessionId,
    ...extras,
  });
  if (response?.session) upsertSession(response.session);
  return response;
}

async function abortSession(sessionId: string): Promise<void> {
  const previous = sessionStore.getState().sessions.get(sessionId);
  updateSessionLocal(sessionId, { isRunning: false, isLoading: false, status: 'interrupted', wasInterrupted: true, interruptionReason: 'Aborted' });
  try {
    await wsInvoke<AbortSessionResponse>(SESSION_COMMANDS.abortSession, { session_id: sessionId });
  } catch (error) {
    if (previous) updateSessionLocal(sessionId, previous);
    throw error;
  }
}

async function setSessionPinned(sessionId: string, pinned: boolean): Promise<void> {
  const previous = sessionStore.getState().sessions.get(sessionId)?.pinned;
  updateSessionLocal(sessionId, { pinned });
  try {
    await wsInvoke(SESSION_COMMANDS.setSessionPinned, { session_id: sessionId, pinned });
  } catch (error) {
    updateSessionLocal(sessionId, { pinned: previous });
    throw error;
  }
}

function setSessionReadStateLocal(sessionId: string, isRead: boolean): void {
  applyReadState(sessionId, isRead);
}

async function setSessionReadState(sessionId: string, isRead: boolean): Promise<void> {
  applyReadState(sessionId, isRead);
  try {
    await wsInvoke<SetSessionReadStateResponse>(
      SESSION_COMMANDS.setSessionReadState,
      { session_id: sessionId, is_read: isRead },
      { queueIfDisconnected: false, timeoutMs: 5000 },
    );
  } catch {
    // Read-state sync is best effort; the next session_read_states sync reconciles it.
  }
}

function setActiveSession(sessionId: string | null): void {
  sessionStore.setState({ activeSessionId: sessionId });
}

function openSession(sessionId: string): void {
  sessionStore.setState({ activeSessionId: sessionId });
  const session = sessionStore.getState().sessions.get(sessionId);
  if (session?.hasUnread) void setSessionReadState(sessionId, true);
}

async function markAllSessionsRead(): Promise<void> {
  const state = sessionStore.getState();
  const sessions = new Map(state.sessions);
  const readStates = new Map(state.readStates);
  const now = new Date().toISOString();
  for (const [id, session] of sessions) {
    readStates.set(id, { session_id: id, is_read: true, host_id: 'local', updated_at: now });
    sessions.set(id, applyReadStateToSession(session, readStates.get(id)));
  }
  sessionStore.setState({ sessions, readStates });
  try {
    await wsInvoke(SESSION_COMMANDS.markAllSessionsRead, {}, { queueIfDisconnected: false, timeoutMs: 5000 });
  } catch {
    // Reconciled on the next session_read_states sync.
  }
}

function setViewMode(viewMode: SessionViewMode): void {
  sessionStore.setState({ viewMode });
}

function setSortMode(sortMode: SessionSortMode): void {
  sessionStore.setState({ sortMode });
}

function toggleStatusFilter(value: SessionStatusFilter): void {
  const state = sessionStore.getState();
  sessionStore.setState({ statusFilters: patchFilterList(state.statusFilters, value, !state.statusFilters.includes(value)) });
}

function togglePullRequestFilter(value: SessionPullRequestFilter): void {
  const state = sessionStore.getState();
  sessionStore.setState({
    pullRequestFilters: patchFilterList(state.pullRequestFilters, value, !state.pullRequestFilters.includes(value)),
  });
}

function toggleEnvironmentFilter(value: SessionEnvironmentFilter): void {
  const state = sessionStore.getState();
  sessionStore.setState({
    environmentFilters: patchFilterList(state.environmentFilters, value, !state.environmentFilters.includes(value)),
  });
}

function toggleSourceFilter(value: SessionSourceFilter): void {
  const state = sessionStore.getState();
  sessionStore.setState({ sourceFilters: patchFilterList(state.sourceFilters, value, !state.sourceFilters.includes(value)) });
}

function toggleDetailField(field: SessionDetailField): void {
  const state = sessionStore.getState();
  sessionStore.setState({ detailFields: patchDetailField(state.detailFields, field, !state.detailFields.includes(field)) });
}

function resetFilters(): void {
  sessionStore.setState({
    statusFilters: [],
    pullRequestFilters: [],
    environmentFilters: [],
    sourceFilters: [],
  });
}

function toggleSessionCollapsed(sessionId: string): void {
  const state = sessionStore.getState();
  const collapsedIds = { ...state.collapsedIds };
  if (collapsedIds[sessionId]) delete collapsedIds[sessionId];
  else collapsedIds[sessionId] = true;
  sessionStore.setState({ collapsedIds });
}

function setSessionsCollapsed(sessionIds: string[], collapsed: boolean): void {
  const state = sessionStore.getState();
  const collapsedIds = { ...state.collapsedIds };
  for (const id of sessionIds) {
    if (collapsed) collapsedIds[id] = true;
    else delete collapsedIds[id];
  }
  sessionStore.setState({ collapsedIds });
}

function toggleSectionCollapsed(sectionId: string): void {
  const state = sessionStore.getState();
  const collapsed = state.collapsedSectionIds.includes(sectionId);
  sessionStore.setState({
    collapsedSectionIds: collapsed
      ? state.collapsedSectionIds.filter((id) => id !== sectionId)
      : [...state.collapsedSectionIds, sectionId],
  });
}

function setSectionsCollapsed(sectionIds: string[], collapsed: boolean): void {
  const state = sessionStore.getState();
  if (collapsed) {
    sessionStore.setState({ collapsedSectionIds: [...new Set([...state.collapsedSectionIds, ...sectionIds])] });
  } else {
    const remove = new Set(sectionIds);
    sessionStore.setState({ collapsedSectionIds: state.collapsedSectionIds.filter((id) => !remove.has(id)) });
  }
}

function hideSession(sessionId: string): void {
  const state = sessionStore.getState();
  if (state.hiddenSessionIds.includes(sessionId)) return;
  sessionStore.setState({ hiddenSessionIds: [...state.hiddenSessionIds, sessionId] });
}

function unhideSession(sessionId: string): void {
  sessionStore.setState({ hiddenSessionIds: sessionStore.getState().hiddenSessionIds.filter((id) => id !== sessionId) });
}

function setEditingSession(sessionId: string | null): void {
  sessionStore.setState({ editingSessionId: sessionId });
}

function setRenameBlurGuard(sessionId: string | null): void {
  sessionStore.setState({ renameBlurGuardId: sessionId });
}

function addGridSession(sessionId: string): void {
  const state = sessionStore.getState();
  if (state.gridSelectedIds.includes(sessionId)) return;
  sessionStore.setState({
    gridSelectedIds: [...state.gridSelectedIds.slice(-5), sessionId],
    pendingNavigationPath: null,
  });
}

function removeGridSession(sessionId: string): void {
  const state = sessionStore.getState();
  if (!state.gridSelectedIds.includes(sessionId)) return;
  sessionStore.setState({
    gridSelectedIds: state.gridSelectedIds.filter((id) => id !== sessionId),
    pendingNavigationPath: null,
  });
}

function replaceGridSession(previousId: string, nextId: string): void {
  const state = sessionStore.getState();
  const index = state.gridSelectedIds.indexOf(previousId);
  if (index === -1 || previousId === nextId) return;
  const next = [...state.gridSelectedIds];
  next[index] = nextId;
  sessionStore.setState({
    gridSelectedIds: [...new Set(next)],
    pendingNavigationPath: null,
  });
}

function setGridSelection(sessionIds: string[]): void {
  sessionStore.setState({ gridSelectedIds: [...new Set(sessionIds)].slice(0, 6), pendingNavigationPath: null });
}

function openSessionsInGrid(sessionIds: string[]): void {
  const valid = sessionIds.filter((id) => sessionStore.getState().sessions.has(id));
  sessionStore.setState({ gridSelectedIds: valid.slice(0, 6), pendingNavigationPath: null });
}

function clearGridForNavigation(path: string): void {
  const state = sessionStore.getState();
  sessionStore.setState({
    gridSelectedIds: [],
    pendingNavigationPath: state.gridSelectedIds.length >= 2 ? path : null,
  });
}

function clearGridSelection(): void {
  const state = sessionStore.getState();
  sessionStore.setState({ gridSelectedIds: [], pendingNavigationPath: null, activeSessionId: state.activeSessionId });
}

export const sessionActions = {
  loadSessions,
  refreshSessions: () => loadSessions(true),
  createSession,
  renameSession,
  deleteSession,
  archiveSession,
  restoreSession: (sessionId: string) => archiveSession(sessionId, false),
  forkSession,
  abortSession,
  setSessionPinned,
  setSessionReadState,
  setSessionReadStateLocal,
  markSessionAsRead: (sessionId: string) => setSessionReadState(sessionId, true),
  markSessionAsUnread: (sessionId: string) => setSessionReadState(sessionId, false),
  markAllSessionsRead,
  setActiveSession,
  openSession,
  upsertSession,
  updateSessionLocal,
  removeSessionLocal,
  setViewMode,
  setSortMode,
  toggleStatusFilter,
  togglePullRequestFilter,
  toggleEnvironmentFilter,
  toggleSourceFilter,
  toggleDetailField,
  resetFilters,
  toggleSessionCollapsed,
  setSessionsCollapsed,
  toggleSectionCollapsed,
  setSectionsCollapsed,
  hideSession,
  unhideSession,
  setEditingSession,
  setRenameBlurGuard,
  addGridSession,
  removeGridSession,
  replaceGridSession,
  setGridSelection,
  openSessionsInGrid,
  clearGridForNavigation,
  clearGridSelection,
  applyReadStates,
};

export type SessionActions = typeof sessionActions;

sessionStore.subscribe((state, previous) => {
  if (
    state.viewMode !== previous.viewMode ||
    state.sortMode !== previous.sortMode ||
    state.statusFilters !== previous.statusFilters ||
    state.pullRequestFilters !== previous.pullRequestFilters ||
    state.environmentFilters !== previous.environmentFilters ||
    state.sourceFilters !== previous.sourceFilters ||
    state.detailFields !== previous.detailFields ||
    state.collapsedIds !== previous.collapsedIds ||
    state.collapsedSectionIds !== previous.collapsedSectionIds ||
    state.hiddenSessionIds !== previous.hiddenSessionIds
  ) {
    writePersistedPrefs(state);
  }
});

let listenerAttached = false;

export function initSessionStore(): void {
  if (listenerAttached) return;
  listenerAttached = true;

  onServerEvent((event) => {
    switch (event.type) {
      case SESSION_EVENTS.list:
        applySessionList(event.sessions, event.states);
        break;
      case SESSION_EVENTS.changed:
        void loadSessions(true);
        break;
      case SESSION_EVENTS.created:
      case SESSION_EVENTS.updated:
      case SESSION_EVENTS.renamed:
      case SESSION_EVENTS.archived:
      case SESSION_EVENTS.restored: {
        if (isRecord(event.session)) {
          upsertSession(event.session);
        } else if (typeof event.session_id === 'string') {
          const patch: Partial<SessionRecordState> = {};
          if (typeof event.title === 'string') patch.title = event.title;
          if (event.type === SESSION_EVENTS.archived) patch.archivedAt = new Date().toISOString();
          if (event.type === SESSION_EVENTS.restored) patch.archivedAt = null;
          if (Object.keys(patch).length > 0) updateSessionLocal(event.session_id, patch);
        }
        break;
      }
      case SESSION_EVENTS.deleted:
      case SESSION_EVENTS.deletionSucceeded:
        if (typeof event.session_id === 'string') removeSessionLocal(event.session_id);
        break;
      case SESSION_EVENTS.readStates:
        applyReadStates(event.states);
        break;
      case SESSION_EVENTS.readStateSet:
        if (typeof event.session_id === 'string' && typeof event.error !== 'string') {
          applyReadState(event.session_id, event.is_read === true);
        }
        break;
      case SESSION_EVENTS.event:
        handleSessionEventFrame(event);
        break;
      default:
        break;
    }
  });

  onSocketStatus((status) => {
    if (status === 'open') void loadSessions(true);
  });
}

function handleSessionEventFrame(event: Record<string, unknown>): void {
  const sessionId = typeof event.session_id === 'string' ? event.session_id : '';
  if (!sessionId) return;
  const inner = isRecord(event.event) ? event.event : null;
  if (!inner || typeof inner.type !== 'string') return;
  const data = isRecord(inner.data) ? inner.data : {};
  switch (inner.type) {
    case 'session.title_changed': {
      if (typeof data.title === 'string') updateSessionLocal(sessionId, { title: data.title });
      break;
    }
    case 'session.archived':
      updateSessionLocal(sessionId, { archivedAt: new Date().toISOString(), pinned: false, hasUnread: false, unread: false });
      break;
    case 'session.restored':
      updateSessionLocal(sessionId, { archivedAt: null });
      break;
    case 'session.aborted':
      updateSessionLocal(sessionId, {
        isRunning: false,
        isLoading: false,
        status: 'interrupted',
        wasInterrupted: true,
        interruptionReason: 'Aborted',
      });
      break;
    default:
      break;
  }
}

initSessionStore();

export function useSessionStore<U>(selector: (state: SessionStoreState) => U, isEqual: (left: U, right: U) => boolean = Object.is): U {
  return useStore(sessionStore, selector, isEqual);
}

export function selectVisibleSessions(state: SessionStoreState): SessionRecordState[] {
  const hidden = new Set(state.hiddenSessionIds);
  const rows: SessionRecordState[] = [];
  for (const session of state.sessions.values()) {
    if (hidden.has(session.id)) continue;
    rows.push(session);
  }
  return rows.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}

export function getSession(sessionId: string): SessionRecordState | undefined {
  return sessionStore.getState().sessions.get(sessionId);
}

export function getActiveSession(): SessionRecordState | undefined {
  const state = sessionStore.getState();
  return state.activeSessionId ? state.sessions.get(state.activeSessionId) : undefined;
}

export function getFilterState(state: SessionStoreState): SessionFilterState {
  return {
    statusFilters: state.statusFilters,
    pullRequestFilters: state.pullRequestFilters,
    environmentFilters: state.environmentFilters,
    sourceFilters: state.sourceFilters,
  };
}

export { hasActiveSessionFilters };
