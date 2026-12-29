import {
  DEFAULT_ACCESS,
  DEFAULT_PRESENTATION,
  FLAG_COMMANDS,
  FLAG_SCOPES,
  SEED_EXPERIMENTS,
  evaluateExperiments,
  selectExperimentRows,
  type EvaluateFlagsResult,
  type ExpInspectorSnapshot,
  type ExperimentAccess,
  type ExperimentAudience,
  type ExperimentPlatform,
  type ExperimentPresentation,
  type ExperimentRowFilterOptions,
  type ExperimentSnapshot,
  type ExperimentSnapshotVersion,
  type ExperimentState,
  type FlagsSetResult,
} from '@shared/domain/flags';
import { createStore, useStore, type Store } from '@/lib/store';
import { wsInvoke } from '@/protocol/client';

const REPO_METADATA_FLAG_IDS: ReadonlySet<string> = new Set([
  'platform_store',
  'repo_metadata_cache_warm',
  'repo_metadata_cache_serve',
]);

export type PreviewRole = 'current' | 'dev' | 'staff_gh' | 'staff_msft' | 'all_users';
export type PreviewPlatform = 'current' | 'macos' | 'linux' | 'windows';

export interface PreviewTarget {
  role: PreviewRole;
  platform: PreviewPlatform;
}

function previewAccessLevel(role: PreviewRole): ExperimentAudience {
  if (role === 'staff_gh') return 'github_staff';
  if (role === 'staff_msft') return 'microsoft_staff';
  if (role === 'all_users') return 'all_users';
  return 'dev';
}

function previewPlatformValue(platform: PreviewPlatform): ExperimentPlatform | null {
  return platform === 'current' ? null : platform;
}

export interface FeatureFlagStoreState {
  experiments: Map<string, ExperimentState>;
  enabledExperimentIds: string[];
  flags: Record<string, boolean>;
  access: ExperimentAccess;
  presentation: ExperimentPresentation;
  snapshotReceived: boolean;
  awaitingBackendSnapshot: boolean;
  snapshotVersion: ExperimentSnapshotVersion | null;
  backendInstanceId: string | null;
  unconfirmedOverrides: Map<string, boolean | null>;
  experimentAccessVersion: number;
  repoMetadataServeGeneration: number;
  inspector: ExpInspectorSnapshot | null;
  loading: boolean;
  error: string | null;
  isEnabled: (id: string) => boolean;
  isOptedIn: (id: string) => boolean;
  enable: (id: string) => void;
  disable: (id: string) => void;
  toggle: (id: string) => void;
  toggleAndWait: (id: string) => Promise<void>;
  setOverrideAndWait: (id: string, value: boolean | null) => Promise<void>;
  applySnapshot: (snapshot: ExperimentSnapshot) => void;
  refresh: () => Promise<void>;
  loadInspector: () => Promise<void>;
  setTemporaryOverride: (id: string, value: boolean | null) => Promise<void>;
  clearTemporaryOverrides: () => Promise<void>;
  resetExperiments: () => Promise<number>;
}

const initialExperiments = new Map<string, ExperimentState>();

function buildFeatureFlagStore(): Store<FeatureFlagStoreState> {
  let store: Store<FeatureFlagStoreState>;
  const initial: FeatureFlagStoreState = {
  experiments: initialExperiments,
  enabledExperimentIds: [],
  flags: {},
  access: { ...DEFAULT_ACCESS },
  presentation: { ...DEFAULT_PRESENTATION },
  snapshotReceived: false,
  awaitingBackendSnapshot: false,
  snapshotVersion: null,
  backendInstanceId: null,
  unconfirmedOverrides: new Map(),
  experimentAccessVersion: 0,
  repoMetadataServeGeneration: 0,
  inspector: null,
  loading: false,
  error: null,

  isEnabled(id): boolean {
    const state: FeatureFlagStoreState = store.getState();
    if (state.awaitingBackendSnapshot && REPO_METADATA_FLAG_IDS.has(id)) return false;
    const experiment: ExperimentState | undefined = state.experiments.get(id);
    if (experiment) return experiment.enabled;
    if (REPO_METADATA_FLAG_IDS.has(id) || id === 'official_office_plugins') return false;
    return state.flags[id] ?? false;
  },

  isOptedIn(id): boolean {
    const state: FeatureFlagStoreState = store.getState();
    const experiment: ExperimentState | undefined = state.experiments.get(id);
    if (!experiment) return state.isEnabled(id);
    if (experiment.setAtLaunch) return true;
    return experiment.optedIn;
  },

  enable(id) {
    void store.getState().setOverrideAndWait(id, true).catch(() => {});
  },

  disable(id) {
    void store.getState().setOverrideAndWait(id, false).catch(() => {});
  },

  toggle(id) {
    void store.getState().toggleAndWait(id).catch(() => {});
  },

  async toggleAndWait(id) {
    const state = store.getState();
    const next = !state.isOptedIn(id);
    await state.setOverrideAndWait(id, next);
  },

  async setOverrideAndWait(id, value) {
    const state = store.getState();
    const experiment = state.experiments.get(id);
    if (experiment?.forceDisabledRemotely) throw new Error(`${id} is forced off by remote configuration.`);
    if (experiment?.disabledByPolicy) throw new Error(`${id} is disabled by a Copilot policy.`);

    const previousSnapshot: ExperimentSnapshot = {
      experiments: [...state.experiments.values()],
      enabledExperimentIds: state.enabledExperimentIds,
      access: state.access,
      presentation: state.presentation,
      version: state.snapshotVersion ?? undefined,
    };
    const overrides = collectOverrides(state.experiments);
    if (value === null) delete overrides[id];
    else overrides[id] = value;
    const definitions = state.experiments.size > 0 ? [...state.experiments.values()] : SEED_EXPERIMENTS;
    const optimistic = evaluateExperiments(definitions, {
      accessLevel: resolveStoreAccessLevel(state.access),
      overrides,
      platform: null,
      backendInstanceId: state.backendInstanceId ?? undefined,
      revision: state.snapshotVersion?.revision,
      accountId: null,
    }).snapshot;
    const unconfirmed = new Map(state.unconfirmedOverrides);
    unconfirmed.set(id, value);
    store.setState({
      experiments: new Map(optimistic.experiments.map((item) => [item.id, item])),
      enabledExperimentIds: optimistic.enabledExperimentIds,
      unconfirmedOverrides: unconfirmed,
    });

    try {
      const result = await wsInvoke<FlagsSetResult>(FLAG_COMMANDS.set, {
        id,
        value,
        scope: FLAG_SCOPES.experiment,
        accessLevel: resolveStoreAccessLevel(state.access),
      });
      const confirmed = new Map(store.getState().unconfirmedOverrides);
      confirmed.delete(id);
      store.setState({ unconfirmedOverrides: confirmed });
      if (result?.inspector) store.setState({ inspector: result.inspector });
      if (result?.snapshot) store.getState().applySnapshot(result.snapshot);
    } catch (error) {
      const restored = new Map(store.getState().unconfirmedOverrides);
      restored.delete(id);
      store.setState({
        unconfirmedOverrides: restored,
        experiments: new Map(previousSnapshot.experiments.map((item) => [item.id, item])),
        enabledExperimentIds: previousSnapshot.enabledExperimentIds,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  },

  applySnapshot(snapshot) {
    const nextExperiments = new Map(snapshot.experiments.map((item) => [item.id, item]));
    store.setState({
      experiments: nextExperiments,
      enabledExperimentIds: [...snapshot.enabledExperimentIds],
      flags: collectOverrides(nextExperiments),
      access: snapshot.access,
      presentation: snapshot.presentation,
      snapshotReceived: true,
      awaitingBackendSnapshot: false,
      snapshotVersion: snapshot.version ?? null,
      backendInstanceId: snapshot.version?.backendInstanceId ?? store.getState().backendInstanceId,
      experimentAccessVersion: store.getState().experimentAccessVersion + 1,
      loading: false,
      error: null,
    });
  },

  async refresh() {
    store.setState({ loading: true, error: null });
    try {
      const accessLevel = resolveStoreAccessLevel(store.getState().access);
      const result = await wsInvoke<EvaluateFlagsResult>(FLAG_COMMANDS.evaluate, {
        accessLevel,
        platform: null,
        includeInspector: false,
      });
      if (result?.snapshot) store.getState().applySnapshot(result.snapshot);
    } catch (error) {
      store.setState({ loading: false, error: error instanceof Error ? error.message : String(error) });
    }
  },

  async loadInspector() {
    try {
      const accessLevel = resolveStoreAccessLevel(store.getState().access);
      const result = await wsInvoke<EvaluateFlagsResult>(
        FLAG_COMMANDS.evaluate,
        { accessLevel, platform: null, includeInspector: true },
        { queueIfDisconnected: false, timeoutMs: 10000 },
      );
      if (result?.snapshot) store.getState().applySnapshot(result.snapshot);
      store.setState({ inspector: result?.inspector ?? null });
    } catch (error) {
      store.setState({ inspector: null, error: error instanceof Error ? error.message : String(error) });
      throw error;
    }
  },

  async setTemporaryOverride(id, value) {
    const accessLevel = resolveStoreAccessLevel(store.getState().access);
    const result = await wsInvoke<FlagsSetResult>(
      FLAG_COMMANDS.set,
      { id, value, scope: FLAG_SCOPES.temporary, accessLevel },
      { queueIfDisconnected: false, timeoutMs: 10000 },
    );
    if (result?.inspector) store.setState({ inspector: result.inspector });
    if (result?.snapshot) store.getState().applySnapshot(result.snapshot);
  },

  async clearTemporaryOverrides() {
    const result = await wsInvoke<FlagsSetResult>(
      FLAG_COMMANDS.set,
      { clearTemporary: true, scope: FLAG_SCOPES.temporary, accessLevel: resolveStoreAccessLevel(store.getState().access) },
      { queueIfDisconnected: false, timeoutMs: 10000 },
    );
    if (result?.inspector) store.setState({ inspector: result.inspector });
    if (result?.snapshot) store.getState().applySnapshot(result.snapshot);
  },

  async resetExperiments() {
    const state = store.getState();
    const saved = [...state.experiments.values()].filter((item) => item.explicitOverride !== null);
    for (const experiment of saved) {
      await state.setOverrideAndWait(experiment.id, null);
    }
    return saved.length;
  },
};
  store = createStore<FeatureFlagStoreState>(initial);
  return store;
}

export const featureFlagStore = buildFeatureFlagStore();

function resolveStoreAccessLevel(access: ExperimentAccess): ExperimentAudience {
  if (access.hasDevAccess) return 'dev';
  if (access.hasStaffAccess) return 'staff';
  return 'all_users';
}

function collectOverrides(experiments: ReadonlyMap<string, ExperimentState>): Record<string, boolean> {
  const overrides: Record<string, boolean> = {};
  for (const [id, experiment] of experiments) {
    if (experiment.explicitOverride !== null) overrides[id] = experiment.explicitOverride;
  }
  return overrides;
}

export async function evaluateExperimentPreview(target: PreviewTarget): Promise<ExperimentSnapshot> {
  const result = await wsInvoke<EvaluateFlagsResult>(
    FLAG_COMMANDS.evaluate,
    {
      accessLevel: previewAccessLevel(target.role),
      platform: previewPlatformValue(target.platform),
      includeInspector: false,
    },
    { queueIfDisconnected: false, timeoutMs: 10000 },
  );
  if (!result?.snapshot) throw new Error('The backend did not provide an experiment snapshot');
  return result.snapshot;
}

export function selectVisibleExperiments(
  state: FeatureFlagStoreState,
  options: ExperimentRowFilterOptions = {},
): ExperimentState[] {
  const experiments = state.experiments.size > 0 ? [...state.experiments.values()] : [];
  return selectExperimentRows(experiments, options);
}

export function useFeatureFlagStore<U>(selector: (state: FeatureFlagStoreState) => U): U {
  return useStore(featureFlagStore, selector);
}

export function useIsFeatureEnabled(id: string): boolean {
  return useFeatureFlagStore((state) => state.isEnabled(id));
}

export function useIsExperimentOptedIn(id: string): boolean {
  return useFeatureFlagStore((state) => state.isOptedIn(id));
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
    experiments: new Map(),
    enabledExperimentIds: [],
    flags: {},
    access: { ...DEFAULT_ACCESS },
    presentation: { ...DEFAULT_PRESENTATION },
    snapshotReceived: false,
    awaitingBackendSnapshot: false,
    snapshotVersion: null,
    backendInstanceId: null,
    unconfirmedOverrides: new Map(),
    experimentAccessVersion: 0,
    repoMetadataServeGeneration: 0,
    inspector: null,
    loading: false,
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
  const describe = (id: string) => {
    const enabled = featureFlagStore.getState().isEnabled(id);
    console.log(`${enabled ? '✅' : '❌'} Feature "${id}" ${enabled ? 'enabled' : 'disabled'}`);
  };
  window.featureFlags = {
    enable(id) {
      featureFlagStore.getState().enable(id);
      describe(id);
    },
    disable(id) {
      featureFlagStore.getState().disable(id);
      describe(id);
    },
    toggle(id) {
      featureFlagStore.getState().toggle(id);
      describe(id);
    },
    list() {
      const flags = featureFlagStore.getState().flags;
      console.table(Object.keys(flags).length > 0 ? flags : { '(no flags set)': "Use enable('bundled_git') to enable a flag" });
    },
  };
}
