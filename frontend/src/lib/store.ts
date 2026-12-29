import { useSyncExternalStore } from 'react';

export interface Store<T extends object> {
  getState: () => T;
  setState: (patch: Partial<T> | ((state: T) => Partial<T>)) => void;
  subscribe: (listener: (state: T, previous: T) => void) => () => void;
}

export function createStore<T extends object>(initial: T): Store<T> {
  let state = initial;
  const listeners = new Set<(state: T, previous: T) => void>();
  return {
    getState: () => state,
    setState(patch) {
      const previous = state;
      const next = typeof patch === 'function' ? (patch as (s: T) => Partial<T>)(state) : patch;
      state = { ...state, ...next };
      for (const listener of listeners) listener(state, previous);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export function useStore<T extends object, U>(store: Store<T>, selector: (state: T) => U): U {
  return useSyncExternalStore(
    (onChange) => store.subscribe(() => onChange()),
    () => selector(store.getState()),
    () => selector(store.getState()),
  );
}
