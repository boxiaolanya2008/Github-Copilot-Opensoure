import {
  FEATURE_FLAGS,
  FLAG_COMMANDS,
  type FeatureFlagRecord,
  type FeatureFlagSnapshot,
  type FeatureFlagVersion,
  type FlagsListResult,
  type FlagsSetResult,
} from '@shared/domain/flags';
import { createStore, useStore, type Store } from '@/lib/store';
import { wsInvoke } from '@/protocol/client';

export interface FeatureFlagStoreState {
  flags: FeatureFlagRecord[];
  version: FeatureFlagVersion | null;
  loaded: boolean;
  loading: boolean;
  pending: Record<string, boolean>;
  error: string | null;
  isEnabled: (id: string) => boolean;
  refresh: () => Promise<void>;
  setFlag: (id: string, value: boolean | null) => Promise<void>;
  toggle: (id: string) => Promise<void>;
  resetAll: () => Promise<number>;
  applySnapshot: (snapshot: FeatureFlagSnapshot) => void;
}

function defaultFlagValue(id: string): boolean {
  return FEATURE_FLAGS.find((flag) => flag.id === id)?.defaultValue ?? false;
}

function buildFeatureFlagStore(): Store<FeatureFlagStoreState> {
  let store: Store<FeatureFlagStoreState>;
  const initial: FeatureFlagStoreState = {
    flags: [],
    version: null,
    loaded: false,
    loading: false,
    pending: {},
    error: null,

    isEnabled(id): boolean {
      const flag = store.getState().flags.find((item) => item.id === id);
      if (flag) return flag.value;
      return defaultFlagValue(id);
    },

    async refresh() {
      store.setState({ loading: true, error: null });
      try {
        const result = await wsInvoke<FlagsListResult>(FLAG_COMMANDS.evaluate, {}, { timeoutMs: 10000 });
        store.getState().applySnapshot(result);
      } catch (error) {
        store.setState({ loading: false, error: error instanceof Error ? error.message : String(error) });
      }
    },

    async setFlag(id, value) {
      const state = store.getState();
      const previousFlags = state.flags;
      if (state.flags.length === 0) {
        try {
          const listed = await wsInvoke<FlagsListResult>(FLAG_COMMANDS.evaluate, {}, { timeoutMs: 10000 });
          state.applySnapshot(listed);
        } catch (error) {
          store.setState({ error: error instanceof Error ? error.message : String(error) });
          throw error;
        }
      }

      const currentFlags = store.getState().flags;
      const optimistic = currentFlags.map((flag) =>
        flag.id === id
          ? { ...flag, value: value === null ? flag.defaultValue : value, overridden: value !== null }
          : flag,
      );
      store.setState({
        flags: optimistic,
        pending: { ...store.getState().pending, [id]: true },
        error: null,
      });

      try {
        const result = await wsInvoke<FlagsSetResult>(
          FLAG_COMMANDS.set,
          { id, value },
          { queueIfDisconnected: false, timeoutMs: 10000 },
        );
        const pending = { ...store.getState().pending };
        delete pending[id];
        store.setState({ pending });
        if (result?.snapshot) store.getState().applySnapshot(result.snapshot);
      } catch (error) {
        const pending = { ...store.getState().pending };
        delete pending[id];
        store.setState({
          pending,
          flags: previousFlags.length > 0 ? previousFlags : currentFlags,
          error: error instanceof Error ? error.message : String(error),
        });
        throw error;
      }
    },

    async toggle(id) {
      const state = store.getState();
      await state.setFlag(id, !state.isEnabled(id));
    },

    async resetAll() {
      const state = store.getState();
      const overridden = state.flags.filter((flag) => flag.overridden);
      let reset = 0;
      for (const flag of overridden) {
        await state.setFlag(flag.id, null);
        reset += 1;
      }
      return reset;
    },

    applySnapshot(snapshot) {
      store.setState({
        flags: snapshot.flags,
        version: snapshot.version,
        loaded: true,
        loading: false,
        error: null,
      });
    },
  };
  store = createStore<FeatureFlagStoreState>(initial);
  return store;
}

export const featureFlagStore = buildFeatureFlagStore();

export function useFeatureFlagStore<U>(selector: (state: FeatureFlagStoreState) => U): U {
  return useStore(featureFlagStore, selector);
}

export function useIsFeatureEnabled(id: string): boolean {
  return useFeatureFlagStore((state) => state.isEnabled(id));
}

let initPromise: Promise<void> | null = null;

export function initFeatureFlagStore(): Promise<void> {
  if (!initPromise) {
    const pending = featureFlagStore
      .getState()
      .refresh()
      .then(() => installFeatureFlagDebugApi());
    initPromise = pending;
    return pending;
  }
  return initPromise;
}

export function resetFeatureFlagStoreForTests(): void {
  initPromise = null;
  featureFlagStore.setState({
    flags: [],
    version: null,
    loaded: false,
    loading: false,
    pending: {},
    error: null,
  });
}

interface FeatureFlagsDebugApi {
  enable: (id: string) => void;
  disable: (id: string) => void;
  toggle: (id: string) => void;
  list: () => void;
}

declare global {
  interface Window {
    featureFlags?: FeatureFlagsDebugApi;
  }
}

function installFeatureFlagDebugApi(): void {
  if (typeof window === 'undefined') return;
  const logState = (id: string) => {
    const enabled = featureFlagStore.getState().isEnabled(id);
    console.log(`${enabled ? '✅' : '❌'} Feature "${id}" ${enabled ? 'enabled' : 'disabled'}`);
  };
  window.featureFlags = {
    enable(id) {
      void featureFlagStore.getState().setFlag(id, true).catch(() => {}).finally(() => logState(id));
    },
    disable(id) {
      void featureFlagStore.getState().setFlag(id, false).catch(() => {}).finally(() => logState(id));
    },
    toggle(id) {
      void featureFlagStore.getState().toggle(id).catch(() => {}).finally(() => logState(id));
    },
    list() {
      const rows: Record<string, boolean> = {};
      for (const flag of featureFlagStore.getState().flags) rows[flag.id] = flag.value;
      console.table(Object.keys(rows).length > 0 ? rows : { '(no flags set)': "Use enable('bundled_git') to enable a flag" });
    },
  };
}
