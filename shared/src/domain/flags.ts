export type FeatureFlagGroup = 'app' | 'sessions' | 'workspace' | 'extensions' | 'appearance';

export const FEATURE_FLAG_GROUP_LABELS: Record<FeatureFlagGroup, string> = {
  app: 'App',
  sessions: 'Sessions',
  workspace: 'Workspace',
  extensions: 'Extensions',
  appearance: 'Appearance',
};

export const FEATURE_FLAG_GROUP_ORDER: readonly FeatureFlagGroup[] = [
  'app',
  'sessions',
  'workspace',
  'extensions',
  'appearance',
];

export interface FeatureFlagDefinition {
  id: string;
  name: string;
  description: string;
  group: FeatureFlagGroup;
  defaultValue: boolean;
  requiresRestart?: boolean;
}

export const FEATURE_FLAGS: readonly FeatureFlagDefinition[] = [
  {
    id: 'voice_control',
    name: 'Voice control',
    description: 'Enable voice dictation and voice commands.',
    group: 'app',
    defaultValue: true,
  },
  {
    id: 'year_in_review',
    name: 'Year in review',
    description: 'Show the Year in review highlight on Home.',
    group: 'app',
    defaultValue: true,
  },
  {
    id: 'bundled_git',
    name: 'Git integration',
    description: 'Show workspace changes, diffs, and commit actions backed by local Git.',
    group: 'workspace',
    defaultValue: true,
  },
  {
    id: 'visual_refresh',
    name: 'Visual refresh',
    description: 'Use the refreshed visual design across the app.',
    group: 'appearance',
    defaultValue: true,
  },
];

const FEATURE_FLAG_IDS: ReadonlySet<string> = new Set(FEATURE_FLAGS.map((flag) => flag.id));

export function isKnownFeatureFlag(id: string): boolean {
  return FEATURE_FLAG_IDS.has(id);
}

export function defaultFeatureFlagValue(id: string): boolean {
  return FEATURE_FLAGS.find((flag) => flag.id === id)?.defaultValue ?? false;
}

export interface FeatureFlagRecord {
  id: string;
  name: string;
  description: string;
  group: FeatureFlagGroup;
  value: boolean;
  defaultValue: boolean;
  requiresRestart: boolean;
  overridden: boolean;
  updatedAt?: string;
}

export interface FeatureFlagVersion {
  backendInstanceId: string;
  revision: number;
}

export interface FeatureFlagSnapshot {
  flags: FeatureFlagRecord[];
  version: FeatureFlagVersion;
}

export type FlagsListResult = FeatureFlagSnapshot;

export interface FlagsSetParams {
  id: string;
  value: boolean | null;
}

export interface FlagsSetResult {
  saved: boolean;
  id: string;
  value: boolean;
  snapshot: FeatureFlagSnapshot;
}

export interface FeatureFlagOverride {
  id: string;
  value: boolean;
  updatedAt?: string;
}

export function resolveFeatureFlags(
  overrides: ReadonlyMap<string, FeatureFlagOverride> | Readonly<Record<string, FeatureFlagOverride>>,
  version: FeatureFlagVersion,
): FeatureFlagRecord[] {
  const entries = overrides instanceof Map ? overrides : new Map(Object.entries(overrides));
  return FEATURE_FLAGS.map((definition) => {
    const override = entries.get(definition.id);
    return {
      id: definition.id,
      name: definition.name,
      description: definition.description,
      group: definition.group,
      value: override ? override.value : definition.defaultValue,
      defaultValue: definition.defaultValue,
      requiresRestart: definition.requiresRestart === true,
      overridden: override !== undefined,
      ...(override?.updatedAt ? { updatedAt: override.updatedAt } : {}),
    };
  });
}

export function createFeatureFlagSnapshot(
  overrides: ReadonlyMap<string, FeatureFlagOverride> | Readonly<Record<string, FeatureFlagOverride>>,
  version: FeatureFlagVersion,
): FeatureFlagSnapshot {
  return { flags: resolveFeatureFlags(overrides, version), version };
}

export const FLAG_COMMANDS = {
  evaluate: 'flags_evaluate',
  set: 'flags_set',
  list: 'flags_list',
} as const;

export const FEATURE_FLAG_EVENT = 'flags_changed';

export const TELEMETRY_SETTING_KEY = 'telemetry.enabled';

export const TELEMETRY_COMMANDS = {
  track: 'telemetry_track',
  recent: 'telemetry_recent',
} as const;

export const TELEMETRY_EVENTS = {
  pageViewed: 'app.page_viewed',
  settingsChanged: 'settings.changed',
  preferredModelResolved: 'session.preferred_model_resolved',
} as const;

export interface TelemetryEvent {
  id: string;
  name: string;
  properties: Record<string, unknown>;
  timestamp: string;
}

export interface TelemetryEventInput {
  name: string;
  properties?: Record<string, unknown>;
}

export interface TelemetryTrackParams extends TelemetryEventInput {
  timestamp?: string;
}

export interface TelemetryTrackResult {
  accepted: boolean;
  id: string;
}

export interface TelemetryRecentParams {
  limit?: number;
  name?: string;
}

export interface TelemetryRecentResult {
  events: TelemetryEvent[];
}

export const PAGE_VIEW_TELEMETRY_HANDLE_KEY = 'pageViewTelemetry';
export const PAGE_VIEW_REPLACED_PATHNAME_KEY = 'pageViewReplacedPathname';

export interface PageViewTelemetryHandle {
  deferUntilReady: boolean;
  routePattern: string;
}

interface RouteLike {
  path?: string;
  index?: boolean;
  handle?: unknown;
  children?: RouteLike[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function joinRoutePattern(parentPath: string, childPath: string | undefined): string {
  if (!childPath) return parentPath;
  if (childPath.startsWith('/')) return childPath;
  return parentPath === '/' ? `/${childPath}` : `${parentPath}/${childPath}`;
}

export function decorateRoutesWithPageViewTelemetry<T extends RouteLike>(
  routes: readonly T[],
  parentPath = '/',
  defaultDeferUntilReady = false,
): T[] {
  return routes.map((route) => {
    const pattern = joinRoutePattern(parentPath, route.path);
    const handle = isRecord(route.handle) ? route.handle : {};
    const raw = handle[PAGE_VIEW_TELEMETRY_HANDLE_KEY];
    const rawMeta = isRecord(raw) ? raw : {};
    const deferUntilReady =
      typeof rawMeta.deferUntilReady === 'boolean' ? rawMeta.deferUntilReady : defaultDeferUntilReady;
    const telemetry = raw !== false ? { deferUntilReady, routePattern: pattern } : false;
    const nextHandle = { ...handle, [PAGE_VIEW_TELEMETRY_HANDLE_KEY]: telemetry };
    if (route.index) return { ...route, handle: nextHandle };
    return {
      ...route,
      handle: nextHandle,
      ...(route.children
        ? { children: decorateRoutesWithPageViewTelemetry(route.children, pattern, deferUntilReady) }
        : {}),
    } as T;
  });
}

export function readPageViewTelemetry(handle: unknown): PageViewTelemetryHandle | null {
  if (!isRecord(handle)) return null;
  const value = handle[PAGE_VIEW_TELEMETRY_HANDLE_KEY];
  if (value === false) return null;
  if (!isRecord(value)) return null;
  if (typeof value.routePattern !== 'string') return null;
  return { deferUntilReady: value.deferUntilReady === true, routePattern: value.routePattern };
}

export function createReplacedPathnameState(pathname: string): Record<string, string> {
  return { [PAGE_VIEW_REPLACED_PATHNAME_KEY]: pathname };
}

export function readReplacedPathname(state: unknown): string | null {
  if (!isRecord(state)) return null;
  const value = state[PAGE_VIEW_REPLACED_PATHNAME_KEY];
  return typeof value === 'string' ? value : null;
}

export function resolvePageViewTelemetry(
  matches: readonly { handle?: unknown }[],
): PageViewTelemetryHandle | null {
  for (let index = matches.length - 1; index >= 0; --index) {
    const handle = matches[index]?.handle;
    const entry = readPageViewTelemetry(handle);
    if (entry) return entry;
    if (isRecord(handle) && handle[PAGE_VIEW_TELEMETRY_HANDLE_KEY] === false) return null;
  }
  return null;
}
