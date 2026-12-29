import {
  FEATURE_FLAG_EVENT,
  FEATURE_FLAG_RPC,
  PUBLIC_ACCESS,
  evaluateFlagRecord,
  resolveExperiments,
  type AudienceAccess,
  type ExperimentsChangedEvent,
  type ExperimentsListResult,
  type ExperimentsSetOverrideParams,
  type ExperimentsSetOverrideResult,
  type ExperimentView,
  type FeatureFlagRecord,
  type FeatureFlagValue,
  type FlagsChangedEvent,
  type FlagsEvaluateResult,
  type FlagsListResult,
  type FlagsSetParams,
  type FlagsSetResult,
} from '@shared/domain/flags';
import { createStore, useStore } from '../lib/store';
import { getTransportStatus, invoke, subscribe, subscribeTransportStatus } from '../lib/transport';

export interface FeatureFlagState {
  values: Record<string, FeatureFlagValue>;
  records: FeatureFlagRecord[];
  experiments: ExperimentView[];
  access: AudienceAccess;
  loading: boolean;
  loaded: boolean;
  error: string | null;
}

const initial: FeatureFlagState = {
  values: {},
  records: [],
  experiments: resolveExperiments({}, PUBLIC_ACCESS),
  access: PUBLIC_ACCESS,
  loading: false,
  loaded: false,
  error: null,
};

const baseStore = createStore<FeatureFlagState>(initial);

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function evaluateRecords(records: FeatureFlagRecord[]): Record<string, FeatureFlagValue> {
  const values: Record<string, FeatureFlagValue> = {};
  for (const record of records) values[record.key] = evaluateFlagRecord(record);
  return values;
}

function collectOverrides(experiments: ExperimentView[]): Record<string, boolean> {
  const overrides: Record<string, boolean> = {};
  for (const experiment of experiments) {
    if (experiment.override !== null) overrides[experiment.id] = experiment.override;
  }
  return overrides;
}

function applyFlagRecord(flag: FeatureFlagRecord): void {
  const state = baseStore.getState();
  const exists = state.records.some((record) => record.key === flag.key);
  const records = exists
    ? state.records.map((record) => (record.key === flag.key ? flag : record))
    : [...state.records, flag].sort((left, right) => left.key.localeCompare(right.key));
  baseStore.setState({ records, values: evaluateRecords(records) });
}

function applyExperimentOverride(id: string, value: boolean | null): void {
  const state = baseStore.getState();
  const overrides = collectOverrides(state.experiments);
  if (value === null) delete overrides[id];
  else overrides[id] = value;
  baseStore.setState({ experiments: resolveExperiments(overrides, state.access) });
}

export async function loadFeatureFlags(): Promise<void> {
  baseStore.setState({ loading: true, error: null });
  try {
    const [evaluated, listed] = await Promise.all([
      invoke<FlagsEvaluateResult>(FEATURE_FLAG_RPC.evaluate, {}),
      invoke<FlagsListResult>(FEATURE_FLAG_RPC.list),
    ]);
    baseStore.setState({ values: evaluated, records: listed.flags, loading: false, loaded: true, error: null });
  } catch (error) {
    baseStore.setState({ loading: false, error: errorMessage(error) });
  }
}

export async function loadExperiments(): Promise<void> {
  try {
    const result = await invoke<ExperimentsListResult>(FEATURE_FLAG_RPC.listExperiments);
    baseStore.setState({ experiments: result.experiments, error: null });
  } catch (error) {
    baseStore.setState({ error: errorMessage(error) });
  }
}

export async function refreshFeatureFlags(): Promise<void> {
  await Promise.all([loadFeatureFlags(), loadExperiments()]);
}

export function getFeatureValue(key: string): FeatureFlagValue | undefined {
  return baseStore.getState().values[key];
}

export function isEnabled(key: string): boolean {
  return baseStore.getState().values[key] === true;
}

export async function setFeatureFlag(key: string, value: FeatureFlagValue, rollout?: number): Promise<FeatureFlagRecord> {
  const params: FlagsSetParams = rollout === undefined ? { key, value } : { key, value, rollout };
  const result = await invoke<FlagsSetResult>(FEATURE_FLAG_RPC.set, params);
  applyFlagRecord(result.flag);
  return result.flag;
}

export async function setExperimentOverride(id: string, value: boolean | null): Promise<ExperimentView> {
  const params: ExperimentsSetOverrideParams = { id, value };
  const result = await invoke<ExperimentsSetOverrideResult>(FEATURE_FLAG_RPC.setExperimentOverride, params);
  applyExperimentOverride(result.experiment.id, value);
  return result.experiment;
}

export const featureFlagStore = Object.assign(baseStore, {
  isEnabled,
  getValue: getFeatureValue,
  load: refreshFeatureFlags,
  setFlag: setFeatureFlag,
  setExperimentOverride,
});

export function useFeatureFlagStore<U>(selector: (state: FeatureFlagState) => U): U {
  return useStore(baseStore, selector);
}

export function useFeatureFlag(key: string): boolean {
  return useStore(baseStore, (state) => state.values[key] === true);
}

subscribe(FEATURE_FLAG_EVENT.changed, (payload) => {
  const flag = (payload as Partial<FlagsChangedEvent> | null)?.flag;
  if (flag && typeof flag.key === 'string') applyFlagRecord(flag);
  else void loadFeatureFlags();
});

subscribe(FEATURE_FLAG_EVENT.experimentsChanged, (payload) => {
  const change = payload as Partial<ExperimentsChangedEvent> | null;
  if (change && typeof change.id === 'string') applyExperimentOverride(change.id, change.value ?? null);
  else void loadExperiments();
});

subscribeTransportStatus((status) => {
  if (status === 'online') void refreshFeatureFlags();
});

if (getTransportStatus() === 'online') void refreshFeatureFlags();
