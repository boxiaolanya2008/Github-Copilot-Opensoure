export type FlagAudience = 'all_users' | 'staff' | 'github_staff' | 'microsoft_staff' | 'dev';

export type FlagPlatform = 'macos' | 'windows' | 'linux';

export const FLAG_AUDIENCES: FlagAudience[] = ['all_users', 'staff', 'github_staff', 'microsoft_staff', 'dev'];

export const FLAG_AUDIENCE_LABELS: Record<FlagAudience, string> = {
  all_users: 'Public',
  staff: 'GH+MSFT',
  github_staff: 'Staff (GH)',
  microsoft_staff: 'MSFT',
  dev: 'Dev',
};

export const FLAG_AUDIENCE_RANK: Record<FlagAudience, number> = {
  all_users: 0,
  staff: 1,
  github_staff: 1,
  microsoft_staff: 1,
  dev: 2,
};

export interface AudienceAccess {
  hasStaffAccess: boolean;
  hasDevAccess: boolean;
}

export const PUBLIC_ACCESS: AudienceAccess = { hasStaffAccess: false, hasDevAccess: false };

export function isStaffAudience(audience: FlagAudience): boolean {
  return audience === 'staff' || audience === 'github_staff' || audience === 'microsoft_staff';
}

export function resolveViewerAudience(access: AudienceAccess): FlagAudience {
  if (access.hasDevAccess) return 'dev';
  if (access.hasStaffAccess) return 'staff';
  return 'all_users';
}

export function audienceAllows(required: FlagAudience, viewer: FlagAudience): boolean {
  if (required === 'all_users' || viewer === 'dev') return true;
  if (viewer === 'staff') return required !== 'dev';
  if (viewer === 'github_staff') return required === 'staff' || required === 'github_staff';
  if (viewer === 'microsoft_staff') return required === 'staff' || required === 'microsoft_staff';
  return false;
}

export function audienceAllowsAccess(required: FlagAudience, access: AudienceAccess): boolean {
  return audienceAllows(required, resolveViewerAudience(access));
}

export function sortByAudienceRank<T>(items: T[], audienceOf: (item: T) => FlagAudience): T[] {
  return [...items].sort((left, right) => FLAG_AUDIENCE_RANK[audienceOf(left)] - FLAG_AUDIENCE_RANK[audienceOf(right)]);
}

export type FeatureFlagValue = boolean | string | number;

export type FeatureFlagGroup = 'chat' | 'canvas' | 'voice' | 'platform';

export const FEATURE_FLAG_GROUP_LABELS: Record<FeatureFlagGroup, string> = {
  chat: 'Chat',
  canvas: 'Canvas',
  voice: 'Voice',
  platform: 'Platform',
};

export interface FeatureFlagDefinition {
  key: string;
  name: string;
  description: string;
  group: FeatureFlagGroup;
  defaultValue: FeatureFlagValue;
  defaultRollout: number;
}

export interface FeatureFlagRecord {
  key: string;
  value: FeatureFlagValue;
  rollout: number;
}

export const DEFAULT_FEATURE_FLAGS: FeatureFlagDefinition[] = [
  {
    key: 'chat.streaming',
    name: 'Streaming chat responses',
    description: 'Stream assistant replies token by token as they are generated.',
    group: 'chat',
    defaultValue: true,
    defaultRollout: 100,
  },
  {
    key: 'canvas.extensions',
    name: 'Canvas extensions',
    description: 'Render extension-provided widgets inside spaces and canvases.',
    group: 'canvas',
    defaultValue: true,
    defaultRollout: 100,
  },
  {
    key: 'voice.mode',
    name: 'Voice mode',
    description: 'Dictate prompts and drive session commands with voice input.',
    group: 'voice',
    defaultValue: false,
    defaultRollout: 50,
  },
  {
    key: 'experiments.v2',
    name: 'Experiments v2',
    description: 'Resolve experiment assignments through the v2 snapshot pipeline.',
    group: 'platform',
    defaultValue: true,
    defaultRollout: 100,
  },
];

const FEATURE_FLAG_DEFINITIONS = new Map(DEFAULT_FEATURE_FLAGS.map((definition) => [definition.key, definition]));

export function findFeatureFlagDefinition(key: string): FeatureFlagDefinition | undefined {
  return FEATURE_FLAG_DEFINITIONS.get(key);
}

export function featureFlagDisplayName(key: string): string {
  return FEATURE_FLAG_DEFINITIONS.get(key)?.name ?? key;
}

export const FLAG_KEY_PATTERN = /^[a-z0-9][a-z0-9._-]*$/i;

export function isValidFlagKey(key: unknown): key is string {
  return typeof key === 'string' && key.length > 0 && key.length <= 120 && FLAG_KEY_PATTERN.test(key);
}

export function isValidRollout(rollout: unknown): rollout is number {
  return typeof rollout === 'number' && Number.isFinite(rollout) && rollout >= 0 && rollout <= 100;
}

export function isFeatureFlagValue(value: unknown): value is FeatureFlagValue {
  if (typeof value === 'boolean' || typeof value === 'string') return true;
  return typeof value === 'number' && Number.isFinite(value);
}

export function parseFlagValue(raw: unknown, fallback: FeatureFlagValue = false): FeatureFlagValue {
  if (typeof raw !== 'string') return fallback;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isFeatureFlagValue(parsed) ? parsed : fallback;
  } catch {
    return raw;
  }
}

// FNV-1a keeps the bucket stable across processes so rollout decisions do not flap between restarts.
export function rolloutBucket(key: string, userId?: string): number {
  const seed = `${userId ?? 'anonymous'}:${key}`;
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 100;
}

export function evaluateFlagRecord(record: FeatureFlagRecord, userId?: string): FeatureFlagValue {
  if (typeof record.value !== 'boolean') return record.value;
  if (!record.value) return false;
  if (record.rollout >= 100) return true;
  if (record.rollout <= 0) return false;
  return rolloutBucket(record.key, userId) < record.rollout;
}

export type ExperimentAudience = FlagAudience;

export type ExperimentDefaultOn = 'none' | FlagAudience;

export type ExperimentGroup = 'appearance' | 'sessions' | 'canvas' | 'integrations' | 'developer';

export const EXPERIMENT_GROUP_LABELS: Record<ExperimentGroup, string> = {
  appearance: 'Appearance',
  sessions: 'Sessions',
  canvas: 'Canvas',
  integrations: 'Integrations',
  developer: 'Developer',
};

export const EXPERIMENT_GROUP_ORDER: ExperimentGroup[] = ['sessions', 'canvas', 'integrations', 'appearance', 'developer'];

export interface ExperimentDefinition {
  id: string;
  name: string;
  description: string;
  group: ExperimentGroup;
  audience: ExperimentAudience;
  defaultOn: ExperimentDefaultOn;
  userConfigurable: boolean;
  platforms?: FlagPlatform[];
  requiresRestart: boolean;
  privatePreview?: boolean;
  parentId?: string | null;
  displayed: boolean;
}

export interface ExperimentView {
  id: string;
  name: string;
  description: string;
  group: ExperimentGroup;
  audience: ExperimentAudience;
  defaultOn: ExperimentDefaultOn;
  defaultEnabled: boolean;
  override: boolean | null;
  enabled: boolean;
  userConfigurable: boolean;
  platforms: FlagPlatform[] | null;
  requiresRestart: boolean;
  privatePreview: boolean;
  parentId: string | null;
  displayed: boolean;
}

export const EXPERIMENT_CATALOG: ExperimentDefinition[] = [
  {
    id: 'visual_refresh',
    name: 'Visual refresh',
    description: 'Updated surfaces, spacing, and iconography across the desktop shell.',
    group: 'appearance',
    audience: 'all_users',
    defaultOn: 'all_users',
    userConfigurable: true,
    requiresRestart: false,
    displayed: true,
  },
  {
    id: 'multi_window',
    name: 'Multiple windows',
    description: 'Open sessions and workspaces in separate app windows.',
    group: 'appearance',
    audience: 'all_users',
    defaultOn: 'all_users',
    userConfigurable: true,
    requiresRestart: true,
    displayed: true,
  },
  {
    id: 'session_memory',
    name: 'Session memory',
    description: 'Carry bounded conversation memory across turns in long sessions.',
    group: 'sessions',
    audience: 'all_users',
    defaultOn: 'all_users',
    userConfigurable: true,
    requiresRestart: false,
    displayed: true,
  },
  {
    id: 'fast_markdown_editor_load',
    name: 'Fast markdown editor',
    description: 'Load the markdown editor bundle ahead of first paint.',
    group: 'sessions',
    audience: 'all_users',
    defaultOn: 'none',
    userConfigurable: true,
    requiresRestart: false,
    displayed: true,
  },
  {
    id: 'canvas_extensions',
    name: 'Canvas extensions',
    description: 'Host extension widgets and plugin updates inside canvases.',
    group: 'canvas',
    audience: 'all_users',
    defaultOn: 'none',
    userConfigurable: true,
    requiresRestart: false,
    parentId: 'mcp_apps',
    displayed: true,
  },
  {
    id: 'mcp_apps',
    name: 'MCP apps',
    description: 'Run MCP app views and direct-launch surfaces from connected servers.',
    group: 'integrations',
    audience: 'staff',
    defaultOn: 'staff',
    userConfigurable: true,
    requiresRestart: false,
    displayed: true,
  },
  {
    id: 'office_canvas',
    name: 'Office canvas',
    description: 'Preview Microsoft 365 documents inside a canvas pane.',
    group: 'integrations',
    audience: 'staff',
    defaultOn: 'none',
    userConfigurable: true,
    requiresRestart: false,
    privatePreview: true,
    displayed: true,
  },
  {
    id: 'official_office_plugins',
    name: 'Official Office plugins',
    description: 'Load Microsoft-published Office connectors into sessions.',
    group: 'integrations',
    audience: 'staff',
    defaultOn: 'none',
    userConfigurable: true,
    requiresRestart: false,
    privatePreview: true,
    parentId: 'office_canvas',
    displayed: true,
  },
  {
    id: 'agent_merge_auto_approval',
    name: 'Agent merge auto-approval',
    description: 'Let agents approve clean, verified merges without a manual gate.',
    group: 'sessions',
    audience: 'staff',
    defaultOn: 'none',
    userConfigurable: true,
    requiresRestart: false,
    displayed: true,
  },
  {
    id: 'browser_use',
    name: 'Browser use',
    description: 'Enable the embedded browser automation tool for sessions.',
    group: 'developer',
    audience: 'dev',
    defaultOn: 'dev',
    userConfigurable: true,
    requiresRestart: false,
    displayed: true,
  },
  {
    id: 'diff_asset_size_stats',
    name: 'Diff asset size stats',
    description: 'Show binary asset size deltas in the diff viewer.',
    group: 'developer',
    audience: 'dev',
    defaultOn: 'none',
    userConfigurable: true,
    requiresRestart: false,
    displayed: true,
  },
];

const EXPERIMENT_DEFINITIONS = new Map(EXPERIMENT_CATALOG.map((definition) => [definition.id, definition]));

export function findExperimentDefinition(id: string): ExperimentDefinition | undefined {
  return EXPERIMENT_DEFINITIONS.get(id);
}

export function isExperimentDefaultEnabled(defaultOn: ExperimentDefaultOn, access: AudienceAccess): boolean {
  if (defaultOn === 'none') return false;
  return audienceAllowsAccess(defaultOn, access);
}

export function resolveExperimentEnabled(definition: ExperimentDefinition, override: boolean | null, access: AudienceAccess): boolean {
  if (override !== null) return override;
  return isExperimentDefaultEnabled(definition.defaultOn, access);
}

export function resolveExperiments(overrides: Record<string, boolean>, access: AudienceAccess): ExperimentView[] {
  const byId = new Map<string, ExperimentView>();
  const resolve = (definition: ExperimentDefinition, visiting: Set<string>): ExperimentView => {
    const cached = byId.get(definition.id);
    if (cached) return cached;
    const override = typeof overrides[definition.id] === 'boolean' ? overrides[definition.id] : null;
    const localEnabled = resolveExperimentEnabled(definition, override, access);
    const parentId = definition.parentId ?? null;
    let enabled = localEnabled;
    if (parentId && !visiting.has(parentId)) {
      const parent = EXPERIMENT_DEFINITIONS.get(parentId);
      if (parent) {
        const nextVisiting = new Set(visiting);
        nextVisiting.add(definition.id);
        if (!resolve(parent, nextVisiting).enabled) enabled = false;
      }
    }
    const view: ExperimentView = {
      id: definition.id,
      name: definition.name,
      description: definition.description,
      group: definition.group,
      audience: definition.audience,
      defaultOn: definition.defaultOn,
      defaultEnabled: isExperimentDefaultEnabled(definition.defaultOn, access),
      override,
      enabled,
      userConfigurable: definition.userConfigurable,
      platforms: definition.platforms ? [...definition.platforms] : null,
      requiresRestart: definition.requiresRestart,
      privatePreview: definition.privatePreview === true,
      parentId,
      displayed: definition.displayed,
    };
    byId.set(definition.id, view);
    return view;
  };
  return sortByAudienceRank(
    EXPERIMENT_CATALOG.map((definition) => resolve(definition, new Set())),
    (experiment) => experiment.audience,
  );
}

export const FEATURE_FLAG_RPC = {
  list: 'flags.list',
  evaluate: 'flags.evaluate',
  set: 'flags.set',
  listExperiments: 'experiments.list',
  setExperimentOverride: 'experiments.setOverride',
  trackTelemetry: 'telemetry.track',
  recentTelemetry: 'telemetry.recent',
} as const;

export const FEATURE_FLAG_EVENT = {
  changed: 'flags.changed',
  experimentsChanged: 'experiments.changed',
  telemetryRecorded: 'telemetry.event',
} as const;

export const EXPERIMENT_OVERRIDES_SETTING_KEY = 'experiments.deviceOverrides';

export interface FlagsListResult {
  flags: FeatureFlagRecord[];
}

export interface FlagsEvaluateParams {
  userId?: string;
  keys?: string[];
}

export type FlagsEvaluateResult = Record<string, FeatureFlagValue>;

export interface FlagsSetParams {
  key: string;
  value: FeatureFlagValue;
  rollout?: number;
}

export interface FlagsSetResult {
  flag: FeatureFlagRecord;
}

export interface FlagsChangedEvent {
  flag: FeatureFlagRecord;
}

export interface ExperimentsListResult {
  experiments: ExperimentView[];
}

export interface ExperimentsSetOverrideParams {
  id: string;
  value: boolean | null;
}

export interface ExperimentsSetOverrideResult {
  experiment: ExperimentView;
}

export interface ExperimentsChangedEvent {
  id: string;
  value: boolean | null;
}

export type TelemetryProps = Record<string, unknown>;

export interface TelemetryEventRecord {
  id: number;
  name: string;
  props: TelemetryProps;
  createdAt: string;
}

export interface TelemetryTrackParams {
  event: string;
  props?: TelemetryProps;
}

export interface TelemetryTrackResult {
  event: TelemetryEventRecord;
}

export interface TelemetryRecentParams {
  limit?: number;
}

export interface TelemetryRecentResult {
  events: TelemetryEventRecord[];
}

export interface TelemetryRecordedEvent {
  event: TelemetryEventRecord;
}

export const PAGE_VIEW_TELEMETRY_EVENT = 'page.viewed';
export const TELEMETRY_EVENT_MAX_LENGTH = 120;
export const TELEMETRY_DEFAULT_RECENT_LIMIT = 50;
export const TELEMETRY_MAX_RECENT_LIMIT = 200;
export const TELEMETRY_VALUE_MAX_LENGTH = 512;
export const TELEMETRY_MAX_DEPTH = 4;
export const TELEMETRY_REDACTED_PLACEHOLDER = '[redacted]';

export const TELEMETRY_REDACTED_KEYS: ReadonlySet<string> = new Set([
  'authorization',
  'token',
  'cookie',
  'headers',
  'env',
  'password',
  'passphrase',
  'secret',
  'credentials',
  'credential',
  'api_key',
  'apiKey',
  'mcp_servers',
  'system_prompt',
  'system_message',
  'page_token',
  'pageToken',
  'next_page_token',
  'nextPageToken',
  'image_answers',
]);

function sanitizeTelemetryValue(value: unknown, depth: number): unknown {
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') {
    return value.length > TELEMETRY_VALUE_MAX_LENGTH ? `${value.slice(0, TELEMETRY_VALUE_MAX_LENGTH)}…` : value;
  }
  if (depth >= TELEMETRY_MAX_DEPTH) return '[truncated]';
  if (Array.isArray(value)) {
    return value.filter((entry) => entry !== undefined).map((entry) => sanitizeTelemetryValue(entry, depth + 1));
  }
  if (typeof value === 'object') {
    const source = value as Record<string, unknown>;
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(source)) {
      if (entry === undefined) continue;
      if (TELEMETRY_REDACTED_KEYS.has(key)) {
        result[key] = TELEMETRY_REDACTED_PLACEHOLDER;
        continue;
      }
      result[key] = sanitizeTelemetryValue(entry, depth + 1);
    }
    return result;
  }
  return String(value);
}

export function sanitizeTelemetryProps(props: unknown): TelemetryProps {
  if (props === null || typeof props !== 'object' || Array.isArray(props)) return {};
  return sanitizeTelemetryValue(props, 0) as TelemetryProps;
}

export function normalizeTelemetryLimit(limit: unknown): number {
  if (typeof limit !== 'number' || !Number.isFinite(limit)) return TELEMETRY_DEFAULT_RECENT_LIMIT;
  return Math.min(TELEMETRY_MAX_RECENT_LIMIT, Math.max(1, Math.trunc(limit)));
}
