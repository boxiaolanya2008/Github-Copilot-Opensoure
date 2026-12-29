import { useCallback, useRef, useSyncExternalStore } from 'react';

export const PERSIST_KEY_PREFIX = 'copilot-rebuild.';

export type EqualityFn<U> = (left: U, right: U) => boolean;

export type StoreListener<T> = (state: T, previous: T) => void;

export type StatePatch<T> = Partial<T> | ((state: T) => Partial<T> | T);

export interface Store<T extends object> {
  getState: () => T;
  getInitialState: () => T;
  setState: (patch: StatePatch<T>, replace?: boolean) => void;
  subscribe: (listener: StoreListener<T>) => () => void;
  reset: () => void;
}

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface PersistOptions<T extends object> {
  key: string;
  version?: number;
  storage?: StorageAdapter;
  partialize?: (state: T) => Partial<T>;
  merge?: (persisted: Partial<T>, current: T) => T;
  migrate?: (persisted: unknown, version: number) => Partial<T> | T;
  syncAcrossWindows?: boolean;
}

export interface StoreOptions<T extends object> {
  name?: string;
  persist?: boolean | PersistOptions<T>;
}

export type StoreInitializer<T extends object> = (set: Store<T>['setState'], get: () => T) => T;

interface PersistedEnvelope {
  state: unknown;
  version: number;
}

export function shallowEqual<A, B>(left: A, right: B): boolean {
  if (Object.is(left, right)) return true;
  if (typeof left !== 'object' || left === null || typeof right !== 'object' || right === null) return false;
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false;
    return left.every((entry, index) => Object.is(entry, right[index]));
  }
  const leftRecord = left as Record<string, unknown>;
  const rightRecord = right as Record<string, unknown>;
  const leftKeys = Object.keys(leftRecord);
  const rightKeys = Object.keys(rightRecord);
  if (leftKeys.length !== rightKeys.length) return false;
  return leftKeys.every((key) => Object.hasOwn(rightRecord, key) && Object.is(leftRecord[key], rightRecord[key]));
}

export function resolvePersistKey(key: string): string {
  return key.startsWith(PERSIST_KEY_PREFIX) ? key : `${PERSIST_KEY_PREFIX}${key}`;
}

export function browserStorage(): StorageAdapter | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function parseEnvelope<T extends object>(raw: string, options: PersistOptions<T>): Partial<T> | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) return null;

  const version = options.version ?? 0;
  let payload: unknown = parsed;
  let storedVersion = version;
  if ('state' in parsed && typeof (parsed as PersistedEnvelope).version === 'number') {
    payload = (parsed as PersistedEnvelope).state;
    storedVersion = (parsed as PersistedEnvelope).version;
  }
  if (storedVersion !== version) {
    if (!options.migrate) return null;
    payload = options.migrate(payload, storedVersion);
  }
  if (typeof payload !== 'object' || payload === null) return null;
  return payload as Partial<T>;
}

function readPersisted<T extends object>(storage: StorageAdapter | null, options: PersistOptions<T>): Partial<T> | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(resolvePersistKey(options.key));
    return raw === null ? null : parseEnvelope(raw, options);
  } catch {
    return null;
  }
}

function writePersisted<T extends object>(storage: StorageAdapter | null, options: PersistOptions<T>, state: T): void {
  if (!storage) return;
  const snapshot = options.partialize ? options.partialize(state) : state;
  try {
    storage.setItem(resolvePersistKey(options.key), JSON.stringify({ state: snapshot, version: options.version ?? 0 }));
  } catch {
    // Storage can be full or blocked (private mode); memory state stays authoritative.
  }
}

export function createStore<T extends object>(
  initialOrInitializer: T | StoreInitializer<T>,
  options: StoreOptions<T> = {},
): Store<T> {
  const persist = options.persist === true ? { key: options.name ?? 'store' } : options.persist;
  const storage = persist ? persist.storage ?? browserStorage() : null;
  const listeners = new Set<StoreListener<T>>();
  let state: T;
  let initialState: T;
  let applyingExternal = false;

  const notify = (previous: T): void => {
    for (const listener of listeners) listener(state, previous);
  };

  const setState: Store<T>['setState'] = (patch, replace = false) => {
    const previous = state;
    const nextPatch = typeof patch === 'function' ? (patch as (current: T) => Partial<T> | T)(state) : patch;
    if (replace) {
      state = { ...(nextPatch as T) } as T;
    } else if (nextPatch === previous) {
      return;
    } else {
      state = { ...state, ...(nextPatch as Partial<T>) };
    }
    if (state !== previous) {
      if (persist && !applyingExternal) writePersisted(storage, persist, state);
      notify(previous);
    }
  };

  state =
    typeof initialOrInitializer === 'function'
      ? (initialOrInitializer as StoreInitializer<T>)(setState, () => state)
      : initialOrInitializer;
  initialState = state;

  if (persist) {
    const hydrated = readPersisted(storage, persist);
    if (hydrated) {
      state = persist.merge ? persist.merge(hydrated, state) : { ...state, ...hydrated };
    }
    if (persist.syncAcrossWindows !== false && typeof window !== 'undefined') {
      window.addEventListener('storage', (event) => {
        if (event.key !== resolvePersistKey(persist.key) || event.newValue === null) return;
        const incoming = parseEnvelope(event.newValue, persist);
        if (!incoming) return;
        applyingExternal = true;
        try {
          setState(persist.merge ? persist.merge(incoming, state) : incoming);
        } finally {
          applyingExternal = false;
        }
      });
    }
  }

  return {
    getState: () => state,
    getInitialState: () => initialState,
    setState,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    reset() {
      setState(initialState, true);
    },
  };
}

export function useStore<T extends object, U>(
  store: Store<T>,
  selector: (state: T) => U,
  equalityFn: EqualityFn<U> = Object.is,
): U {
  const selectorRef = useRef(selector);
  const equalityRef = useRef(equalityFn);
  const cacheRef = useRef<{ state: T; value: U } | null>(null);
  selectorRef.current = selector;
  equalityRef.current = equalityFn;

  const getSnapshot = useCallback(() => {
    const current = store.getState();
    const cached = cacheRef.current;
    if (cached && Object.is(cached.state, current)) return cached.value;
    const nextValue = selectorRef.current(current);
    if (cached && equalityRef.current(cached.value, nextValue)) {
      cacheRef.current = { state: current, value: cached.value };
      return cached.value;
    }
    cacheRef.current = { state: current, value: nextValue };
    return nextValue;
  }, [store]);

  return useSyncExternalStore(store.subscribe, getSnapshot, getSnapshot);
}

export function createStoreHook<T extends object>(store: Store<T>) {
  return <U>(selector: (state: T) => U, equalityFn?: EqualityFn<U>): U => useStore(store, selector, equalityFn);
}

export type AsyncStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface AsyncSnapshot<T> {
  status: AsyncStatus;
  data: T | null;
  error: string | null;
  updatedAt: number | null;
}

export function idleAsyncSnapshot<T>(): AsyncSnapshot<T> {
  return { status: 'idle', data: null, error: null, updatedAt: null };
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

export interface AsyncTaskObservers<T> {
  onStart?: () => void;
  onSuccess?: (data: T) => void;
  onError?: (message: string, error: unknown) => void;
}

export async function runAsyncTask<T>(
  task: () => Promise<T>,
  observers: AsyncTaskObservers<T> = {},
): Promise<T | null> {
  observers.onStart?.();
  try {
    const data = await task();
    observers.onSuccess?.(data);
    return data;
  } catch (error) {
    observers.onError?.(errorMessage(error), error);
    return null;
  }
}
