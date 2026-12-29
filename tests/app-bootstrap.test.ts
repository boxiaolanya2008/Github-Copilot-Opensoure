import { describe, expect, it } from 'vitest';
import {
  PERSIST_KEY_PREFIX,
  createStore,
  resolvePersistKey,
  shallowEqual,
  type StorageAdapter,
} from '../frontend/src/lib/store';
import {
  DEFAULT_SESSION_MODEL,
  NEW_SESSION_TITLE,
  combineSessionStatuses,
  deriveSessionTitle,
  isKnownSessionStatus,
  normalizeSessionTitle,
  sessionDisplayTitle,
} from '../shared/src/domain/sessions';

function createMemoryStorage(): StorageAdapter & { snapshot: () => Record<string, string> } {
  const entries = new Map<string, string>();
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => {
      entries.set(key, value);
    },
    removeItem: (key) => {
      entries.delete(key);
    },
    snapshot: () => Object.fromEntries(entries),
  };
}

interface CounterState {
  count: number;
  label: string;
}

describe('createStore', () => {
  it('merges partial patches, notifies subscribers and resets to the initial state', () => {
    const store = createStore<CounterState>({ count: 0, label: 'idle' });
    const observed: Array<CounterState | null> = [];
    const unsubscribe = store.subscribe((state, previous) => observed.push(previous));

    store.setState({ count: 1 });
    store.setState((current) => ({ count: current.count + 2 }));
    expect(store.getState()).toEqual({ count: 3, label: 'idle' });
    expect(observed).toEqual([
      { count: 0, label: 'idle' },
      { count: 1, label: 'idle' },
    ]);

    unsubscribe();
    store.setState({ count: 9 });
    expect(observed).toHaveLength(2);

    store.reset();
    expect(store.getState()).toEqual({ count: 0, label: 'idle' });
    expect(store.getInitialState()).toEqual({ count: 0, label: 'idle' });
  });

  it('supports replacing the whole state', () => {
    const store = createStore<CounterState>({ count: 0, label: 'idle' });
    store.setState({ count: 7, label: 'ready' }, true);
    expect(store.getState()).toEqual({ count: 7, label: 'ready' });
  });

  it('persists under the prefixed key and hydrates a new store', () => {
    const storage = createMemoryStorage();
    const options = { name: 'counter', persist: { key: 'counter', version: 1, storage } };
    const first = createStore<CounterState>({ count: 0, label: 'idle' }, options);
    first.setState({ count: 5 });

    expect(resolvePersistKey('counter')).toBe(`${PERSIST_KEY_PREFIX}counter`);
    expect(Object.keys(storage.snapshot())).toEqual([`${PERSIST_KEY_PREFIX}counter`]);
    expect(JSON.parse(storage.snapshot()[`${PERSIST_KEY_PREFIX}counter`])).toEqual({
      state: { count: 5, label: 'idle' },
      version: 1,
    });

    const rehydrated = createStore<CounterState>({ count: 0, label: 'idle' }, options);
    expect(rehydrated.getState()).toEqual({ count: 5, label: 'idle' });
  });

  it('drops persisted state on version mismatch unless a migration is provided', () => {
    const storage = createMemoryStorage();
    storage.setItem(`${PERSIST_KEY_PREFIX}counter`, JSON.stringify({ state: { count: 12 }, version: 1 }));

    const withoutMigration = createStore<CounterState>(
      { count: 0, label: 'idle' },
      { persist: { key: 'counter', version: 2, storage } },
    );
    expect(withoutMigration.getState()).toEqual({ count: 0, label: 'idle' });

    const migrated = createStore<CounterState>(
      { count: 0, label: 'idle' },
      {
        persist: {
          key: 'counter',
          version: 2,
          storage,
          migrate: (persisted) => ({ count: Number((persisted as { count?: number }).count ?? 0) * 10 }),
        },
      },
    );
    expect(migrated.getState()).toEqual({ count: 120, label: 'idle' });
  });

  it('compares one level deep with shallowEqual', () => {
    expect(shallowEqual({ a: 1, b: 'x' }, { a: 1, b: 'x' })).toBe(true);
    expect(shallowEqual({ a: 1 }, { a: 2 })).toBe(false);
    expect(shallowEqual([1, 2], [1, 2])).toBe(true);
    expect(shallowEqual({ a: [1, 2] }, { a: [1, 2] })).toBe(false);
    expect(shallowEqual(null, {})).toBe(false);
  });
});

describe('session domain helpers', () => {
  it('normalizes blank and legacy titles to the default title', () => {
    expect(normalizeSessionTitle('   ')).toBe(NEW_SESSION_TITLE);
    expect(sessionDisplayTitle('New chat')).toBe(NEW_SESSION_TITLE);
    expect(sessionDisplayTitle('  Fix the build  ')).toBe('Fix the build');
    expect(normalizeSessionTitle('x'.repeat(250))).toHaveLength(200);
  });

  it('derives a short title from the first sentence of a prompt', () => {
    expect(deriveSessionTitle('Refactor the transport layer. Then add tests.')).toBe('Refactor the transport layer');
    expect(deriveSessionTitle('   ')).toBe(NEW_SESSION_TITLE);
    expect(deriveSessionTitle('a'.repeat(80), 20)).toBe(`${'a'.repeat(19)}…`);
  });

  it('picks the highest-priority status and validates known statuses', () => {
    expect(combineSessionStatuses(['idle', 'working', 'completed'])).toBe('working');
    expect(combineSessionStatuses(['failed', 'answer-required'])).toBe('answer-required');
    expect(combineSessionStatuses([])).toBeNull();
    expect(isKnownSessionStatus('working')).toBe(true);
    expect(isKnownSessionStatus('exploded')).toBe(false);
    expect(DEFAULT_SESSION_MODEL).toBe('gpt-5.6-sol');
  });
});
