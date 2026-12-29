import { useCallback, useRef, useSyncExternalStore } from 'react';

export interface Store<T extends object> {
  readonly name?: string;
  getState: () => T;
  setState: (patch: Partial<T> | ((state: T) => Partial<T>)) => void;
  subscribe: (listener: (state: T, previous: T) => void) => () => void;
}

export type EqualityFn<T> = (a: T, b: T) => boolean;

export function shallowEqual<T>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((item, index) => Object.is(item, b[index]));
  }
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  if (leftKeys.length !== rightKeys.length) return false;
  return leftKeys.every((key) => Object.prototype.hasOwnProperty.call(right, key) && Object.is(left[key], right[key]));
}

let anonymousStoreCount = 0;

export function createStore<T extends object>(initial: T, name?: string): Store<T> {
  let state = initial;
  const listeners = new Set<(state: T, previous: T) => void>();

  return {
    name: name ?? `AnonymousStore${(anonymousStoreCount += 1)}`,
    getState: () => state,
    setState(patch) {
      const previous = state;
      const next = typeof patch === 'function' ? (patch as (state: T) => Partial<T>)(previous) : patch;
      if (!next) return;
      const keys = Object.keys(next) as Array<keyof T>;
      let changed = false;
      for (const key of keys) {
        if (!Object.is(previous[key], next[key])) {
          changed = true;
          break;
        }
      }
      if (!changed) return;
      state = { ...previous, ...next };
      for (const listener of Array.from(listeners)) listener(state, previous);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export function useStore<T extends object, U>(
  store: Store<T>,
  selector: (state: T) => U,
  isEqual: EqualityFn<U> = shallowEqual,
): U {
  const cacheRef = useRef<{ state: T; selector: (state: T) => U; value: U } | null>(null);
  const selectorRef = useRef(selector);
  selectorRef.current = selector;
  const isEqualRef = useRef(isEqual);
  isEqualRef.current = isEqual;

  const getSnapshot = useCallback(() => {
    const state = store.getState();
    const cached = cacheRef.current;
    const activeSelector = selectorRef.current;
    if (cached && cached.state === state && cached.selector === activeSelector) return cached.value;
    const next = activeSelector(state);
    if (cached && isEqualRef.current(cached.value, next)) {
      cacheRef.current = { state, selector: activeSelector, value: cached.value };
      return cached.value;
    }
    cacheRef.current = { state, selector: activeSelector, value: next };
    return next;
  }, [store]);

  const subscribe = useCallback((onStoreChange: () => void) => store.subscribe(() => onStoreChange()), [store]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface PersistOptions<T extends object> {
  key: string;
  version?: number;
  name?: string;
  storage?: StorageLike;
  partialize?: (state: T) => Partial<T>;
  migrate?: (persistedState: unknown, persistedVersion: number) => Partial<T> | T;
  merge?: (persistedState: Partial<T>, currentState: T) => T;
}

export interface PersistedStore<T extends object> extends Store<T> {
  readonly key: string;
  getInitialState: () => T;
  rehydrate: () => void;
  clearStorage: () => void;
  hasHydrated: () => boolean;
  onHydrate: (listener: () => void) => () => void;
  onFinishHydration: (listener: (state: T) => void) => () => void;
  destroy: () => void;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function resolveStorage(storage?: StorageLike): StorageLike | null {
  if (storage) return storage;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function createPersistedStore<T extends object>(initial: T, options: PersistOptions<T>): PersistedStore<T> {
  const version = options.version ?? 1;
  const storage = resolveStorage(options.storage);

  const readPersisted = (raw: string | null): Partial<T> | null => {
    if (!raw) return null;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }
    if (!isPlainRecord(parsed) || !('state' in parsed)) return null;
    const storedVersion = typeof parsed.version === 'number' ? parsed.version : 0;
    let state: unknown = parsed.state;
    if (storedVersion !== version) {
      if (!options.migrate) return null;
      try {
        state = options.migrate(state, storedVersion);
      } catch {
        return null;
      }
    }
    return isPlainRecord(state) ? (state as Partial<T>) : null;
  };

  const mergePersisted = (base: T, persisted: Partial<T> | null): T => {
    if (!persisted) return base;
    return options.merge ? options.merge(persisted, base) : { ...base, ...persisted };
  };

  const loadFromStorage = (): Partial<T> | null => {
    if (!storage) return null;
    try {
      return readPersisted(storage.getItem(options.key));
    } catch {
      return null;
    }
  };

  const store = createStore(mergePersisted(initial, loadFromStorage()), options.name) as PersistedStore<T>;
  const baseSetState = store.setState;

  const writePersisted = (): void => {
    if (!storage) return;
    try {
      const current = store.getState();
      const partial = options.partialize ? options.partialize(current) : current;
      storage.setItem(options.key, JSON.stringify({ state: partial, version }));
    } catch {
      return;
    }
  };

  let hydrated = false;
  const hydrateListeners = new Set<() => void>();
  const finishHydrationListeners = new Set<(state: T) => void>();
  const initialState = mergePersisted(initial, loadFromStorage());

  const persistedStore: PersistedStore<T> = Object.assign(store, {
    key: options.key,
    getInitialState: () => initialState,
    rehydrate() {
      baseSetState(mergePersisted(initial, loadFromStorage()));
      hydrated = true;
      for (const listener of Array.from(hydrateListeners)) listener();
      for (const listener of Array.from(finishHydrationListeners)) listener(store.getState());
      writePersisted();
    },
    clearStorage() {
      if (!storage) return;
      try {
        storage.removeItem(options.key);
      } catch {
        return;
      }
    },
    hasHydrated: () => hydrated,
    onHydrate(listener: () => void) {
      hydrateListeners.add(listener);
      return () => { hydrateListeners.delete(listener); };
    },
    onFinishHydration(listener: (state: T) => void) {
      finishHydrationListeners.add(listener);
      return () => { finishHydrationListeners.delete(listener); };
    },
    destroy() {
      if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage);
    },
  });
  hydrated = true;

  Object.defineProperty(persistedStore, 'setState', {
    configurable: true,
    enumerable: true,
    writable: true,
    value: (patch: Partial<T> | ((state: T) => Partial<T>)) => {
      baseSetState(patch);
      writePersisted();
    },
  });

  function onStorage(event: StorageEvent): void {
    if (event.key !== options.key || !storage) return;
    const persisted = readPersisted(event.newValue);
    baseSetState(mergePersisted(initial, persisted));
  }

  if (typeof window !== 'undefined') window.addEventListener('storage', onStorage);

  return persistedStore;
}
