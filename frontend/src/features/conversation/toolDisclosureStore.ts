import { useCallback, useSyncExternalStore } from 'react';

export const TOOL_DISCLOSURE_STORAGE_KEY = 'tool-disclosure';
export const TOOL_DISCLOSURE_VERSION = 1;
export const GLOBAL_SESSION_KEY = '';

export interface ToolDisclosureState {
  sessions: Record<string, Record<string, boolean>>;
}

export type ToolDisclosureStorage = Pick<Storage, 'getItem' | 'setItem'>;

export interface ToolGroupDisclosureOptions {
  sessionId?: string | null;
  groupKey: string;
  running?: boolean;
  isLast?: boolean;
  forceOpen?: boolean;
  shouldOpen?: boolean;
}

export type ToolGroupExpandedSetter = (expanded: boolean) => void;
export type ToolGroupExpandedResult = [boolean, ToolGroupExpandedSetter];

export const DEFAULT_TOOL_DISCLOSURE: ToolDisclosureState = { sessions: {} };

const listeners = new Set<() => void>();
let revision = 0;

function resolveStorage(storage?: ToolDisclosureStorage | null): ToolDisclosureStorage | null {
  if (storage !== undefined) return storage;
  return typeof localStorage === 'undefined' ? null : localStorage;
}

function sessionKey(sessionId: string | null | undefined): string {
  return sessionId ? sessionId : GLOBAL_SESSION_KEY;
}

function notify(): void {
  revision += 1;
  for (const listener of Array.from(listeners)) listener();
}

export function normalizeToolDisclosure(value: unknown): ToolDisclosureState {
  const sessions: Record<string, Record<string, boolean>> = {};
  const raw = value && typeof value === 'object' ? (value as { sessions?: unknown }).sessions : null;
  if (!raw || typeof raw !== 'object') return { sessions };
  for (const [session, groups] of Object.entries(raw as Record<string, unknown>)) {
    if (!groups || typeof groups !== 'object') continue;
    const normalized: Record<string, boolean> = {};
    for (const [groupKey, expanded] of Object.entries(groups as Record<string, unknown>)) {
      if (typeof expanded === 'boolean') normalized[groupKey] = expanded;
    }
    if (Object.keys(normalized).length > 0) sessions[session] = normalized;
  }
  return { sessions };
}

export function readToolDisclosure(storage?: ToolDisclosureStorage | null): ToolDisclosureState {
  const target = resolveStorage(storage);
  if (!target) return { sessions: {} };
  try {
    const raw = target.getItem(TOOL_DISCLOSURE_STORAGE_KEY);
    if (!raw) return { sessions: {} };
    const parsed = JSON.parse(raw) as { state?: unknown } | null;
    return normalizeToolDisclosure(parsed?.state);
  } catch {
    return { sessions: {} };
  }
}

export function writeToolDisclosure(
  state: ToolDisclosureState,
  storage?: ToolDisclosureStorage | null,
): void {
  const target = resolveStorage(storage);
  if (!target) return;
  const normalized = normalizeToolDisclosure(state);
  try {
    target.setItem(
      TOOL_DISCLOSURE_STORAGE_KEY,
      JSON.stringify({ state: normalized, version: TOOL_DISCLOSURE_VERSION }),
    );
  } catch {
    return;
  }
}

export function getToolGroupExpanded(
  sessionId: string | null | undefined,
  groupKey: string,
  storage?: ToolDisclosureStorage | null,
): boolean | undefined {
  const state = readToolDisclosure(storage);
  return state.sessions[sessionKey(sessionId)]?.[groupKey];
}

export function resolveToolGroupExpanded(
  options: ToolGroupDisclosureOptions,
  storage?: ToolDisclosureStorage | null,
): boolean {
  const stored = getToolGroupExpanded(options.sessionId, options.groupKey, storage);
  if (typeof stored === 'boolean') return stored;
  if (options.forceOpen === true) return true;
  if (options.shouldOpen === true) return true;
  if (options.running === true) return true;
  if (options.isLast === true) return true;
  return false;
}

export function setToolGroupExpanded(
  sessionId: string | null | undefined,
  groupKey: string,
  expanded: boolean,
  storage?: ToolDisclosureStorage | null,
): boolean {
  const state = readToolDisclosure(storage);
  const session = sessionKey(sessionId);
  const groups = { ...(state.sessions[session] ?? {}) };
  if (groups[groupKey] === expanded) return expanded;
  groups[groupKey] = expanded;
  writeToolDisclosure({ sessions: { ...state.sessions, [session]: groups } }, storage);
  notify();
  return expanded;
}

export function clearToolGroupExpanded(
  sessionId: string | null | undefined,
  groupKey: string,
  storage?: ToolDisclosureStorage | null,
): void {
  const state = readToolDisclosure(storage);
  const session = sessionKey(sessionId);
  const groups = state.sessions[session];
  if (!groups || !(groupKey in groups)) return;
  const nextGroups = { ...groups };
  delete nextGroups[groupKey];
  const nextSessions = { ...state.sessions };
  if (Object.keys(nextGroups).length === 0) delete nextSessions[session];
  else nextSessions[session] = nextGroups;
  writeToolDisclosure({ sessions: nextSessions }, storage);
  notify();
}

export function toggleToolGroupExpanded(
  sessionId: string | null | undefined,
  groupKey: string,
  options: Omit<ToolGroupDisclosureOptions, 'sessionId' | 'groupKey'> = {},
  storage?: ToolDisclosureStorage | null,
): boolean {
  const current = resolveToolGroupExpanded({ ...options, sessionId, groupKey }, storage);
  return setToolGroupExpanded(sessionId, groupKey, !current, storage);
}

export function reset(sessionId?: string | null, storage?: ToolDisclosureStorage | null): void {
  if (sessionId === undefined) {
    writeToolDisclosure({ sessions: {} }, storage);
  } else {
    const state = readToolDisclosure(storage);
    const session = sessionKey(sessionId);
    if (state.sessions[session]) {
      const sessions = { ...state.sessions };
      delete sessions[session];
      writeToolDisclosure({ sessions }, storage);
    }
  }
  notify();
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getRevision(): number {
  return revision;
}

function normalizeArgs(
  first: ToolGroupDisclosureOptions | string | null | undefined,
  second?: string,
  third?: Omit<ToolGroupDisclosureOptions, 'sessionId' | 'groupKey'>,
): ToolGroupDisclosureOptions {
  if (first && typeof first === 'object') return first;
  return { ...third, sessionId: first ?? null, groupKey: second ?? '' };
}

export function useToolGroupExpanded(options: ToolGroupDisclosureOptions): ToolGroupExpandedResult;
export function useToolGroupExpanded(
  sessionId: string | null | undefined,
  groupKey: string,
  options?: Omit<ToolGroupDisclosureOptions, 'sessionId' | 'groupKey'>,
): ToolGroupExpandedResult;
export function useToolGroupExpanded(
  first: ToolGroupDisclosureOptions | string | null | undefined,
  second?: string,
  third?: Omit<ToolGroupDisclosureOptions, 'sessionId' | 'groupKey'>,
): ToolGroupExpandedResult {
  const options = normalizeArgs(first, second, third);
  useSyncExternalStore(subscribe, getRevision, getRevision);
  const expanded = resolveToolGroupExpanded(options);
  const { sessionId, groupKey } = options;
  const setExpanded = useCallback<ToolGroupExpandedSetter>(
    (next: boolean) => {
      setToolGroupExpanded(sessionId, groupKey, next);
    },
    [sessionId, groupKey],
  );
  return [expanded, setExpanded];
}
