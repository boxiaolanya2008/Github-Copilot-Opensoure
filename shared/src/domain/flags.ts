export type ExperimentAudience = 'all_users' | 'staff' | 'github_staff' | 'microsoft_staff' | 'dev';
export type ExperimentDefaultOn = ExperimentAudience | 'none';
export type ExperimentUserConfigurable = 'Override' | 'EnableOnly' | 'DisableOnly' | 'none';
export type ExperimentPlatform = 'macos' | 'windows' | 'linux';
export type ExperimentGroupId = 'canvas' | 'inbox' | 'sessions' | 'remote' | 'models' | 'agents' | 'diffs' | 'system' | 'issues' | 'other';
export type ExperimentResolutionSource = 'response' | 'environment' | 'unresolved_safety' | 'expired_safety';
export type ExperimentInputBehavior = 'Override' | 'EnableOnly' | 'DisableOnly';

export const AUDIENCE_LABELS: Record<ExperimentAudience, string> = {
  dev: 'Dev',
  github_staff: 'Staff (GH)',
  microsoft_staff: 'MSFT',
  staff: 'GH+MSFT',
  all_users: 'Public',
};

export const AUDIENCE_ORDER: Record<ExperimentAudience, number> = {
  all_users: 0,
  staff: 1,
  github_staff: 1,
  microsoft_staff: 1,
  dev: 2,
};

export const EXPERIMENT_GROUP_LABELS: Record<ExperimentGroupId, string> = {
  canvas: 'Canvas',
  inbox: 'Inbox',
  sessions: 'Sessions',
  remote: 'Environments',
  models: 'Models',
  agents: 'Orchestration',
  diffs: 'Diffs',
  system: 'System',
  issues: 'Issues and pull requests',
  other: 'Other',
};

export const EXPERIMENT_GROUP_ORDER: readonly ExperimentGroupId[] = [
  'canvas',
  'inbox',
  'sessions',
  'remote',
  'models',
  'agents',
  'diffs',
  'system',
  'issues',
  'other',
];

export const EXPERIMENT_PLATFORM_LABELS: Record<ExperimentPlatform, string> = {
  macos: 'macOS',
  windows: 'Windows',
  linux: 'Linux',
};

export function isStaffAudience(audience: ExperimentAudience | undefined): boolean {
  return audience === 'staff' || audience === 'github_staff' || audience === 'microsoft_staff';
}

export interface StaffAccessFlags {
  hasStaffAccess: boolean;
  hasDevAccess: boolean;
}

export function resolveAccessLevel(access: StaffAccessFlags): ExperimentAudience {
  if (access.hasDevAccess) return 'dev';
  if (access.hasStaffAccess) return 'staff';
  return 'all_users';
}

export function accessFlagsForLevel(level: ExperimentAudience): { hasStaffAccess: boolean; hasDevAccess: boolean } {
  return {
    hasStaffAccess: level === 'staff' || level === 'github_staff' || level === 'microsoft_staff' || level === 'dev',
    hasDevAccess: level === 'dev',
  };
}

export function canAudienceAccess(visibility: ExperimentAudience, level: ExperimentAudience): boolean {
  if (visibility === 'all_users' || level === 'dev') return true;
  if (level === 'staff') return visibility !== 'dev';
  if (level === 'github_staff') return visibility === 'staff' || visibility === 'github_staff';
  if (level === 'microsoft_staff') return visibility === 'staff' || visibility === 'microsoft_staff';
  return false;
}

export function defaultOptedIn(defaultOn: ExperimentDefaultOn, level: ExperimentAudience): boolean {
  if (defaultOn === 'none') return false;
  return canAudienceAccess(defaultOn, level);
}

export function isPlatformSupported(platforms: readonly ExperimentPlatform[] | undefined, platform: ExperimentPlatform | null): boolean {
  if (!platforms || platform === null) return true;
  return platforms.includes(platform);
}

export interface ExperimentDefinition {
  id: string;
  name: string;
  description: string;
  group: ExperimentGroupId;
  visibility?: ExperimentAudience;
  defaultOn?: ExperimentDefaultOn;
  userConfigurable?: ExperimentUserConfigurable;
  displayed?: boolean;
  platforms?: ExperimentPlatform[];
  requiresRestart?: boolean;
  privatePreview?: boolean;
  parentId?: string | null;
  introducedOn?: string;
  introducedBy?: string;
  reviewAfter?: string;
  setAtLaunch?: boolean;
  forceDisabledRemotely?: boolean;
  disabledByPolicy?: boolean;
}

export interface ExperimentResolutionMetadata {
  exp: {
    key: string;
    behavior: ExperimentInputBehavior;
    source: ExperimentResolutionSource | null;
    value: boolean | null;
  } | null;
}

export interface ExperimentState {
  id: string;
  name: string;
  description: string;
  group: ExperimentGroupId;
  parentId: string | null;
  visibility: ExperimentAudience;
  defaultOn: ExperimentDefaultOn;
  userConfigurable: ExperimentUserConfigurable;
  platforms?: ExperimentPlatform[];
  requiresRestart: boolean;
  privatePreview: boolean;
  displayed: boolean;
  canAccess: boolean;
  canConfigure: boolean;
  enabled: boolean;
  optedIn: boolean;
  explicitOverride: boolean | null;
  localDefaultOn: boolean;
  introducedOn?: string;
  introducedBy?: string;
  reviewAfter?: string;
  forceDisabledRemotely: boolean;
  disabledByPolicy: boolean;
  setAtLaunch: boolean;
  supportedOnCurrentPlatform?: boolean;
  resolutionMetadata?: ExperimentResolutionMetadata | null;
}

export interface ExperimentAccess {
  hasStaffAccess: boolean;
  hasDevAccess: boolean;
  streaming?: boolean;
  resolutionPending?: boolean;
  hasPrereleaseUpdateAccess?: boolean | null;
  canInspectExpFlags?: boolean;
}

export interface ExperimentPresentation {
  sensitiveDetailsVisible: boolean;
  developerToolsAllowed: boolean;
  sideQuestionsAllowed: boolean;
}

export interface ExperimentSnapshotVersion {
  backendInstanceId: string;
  revision: number;
}

export interface ExperimentSnapshot {
  version?: ExperimentSnapshotVersion;
  experiments: ExperimentState[];
  enabledExperimentIds: string[];
  access: ExperimentAccess;
  presentation: ExperimentPresentation;
  expResolution?: unknown | null;
}

export interface ExpInspectorBaseline {
  key: string;
  value: boolean | null;
  source: ExperimentResolutionSource | null;
  behavior: ExperimentInputBehavior;
}

export interface ExpInspectorRow {
  experiment: ExperimentState;
  baseline: ExpInspectorBaseline;
  temporaryOverride: boolean | null;
  explanation: string;
  applicability: string;
  savedChoiceWins: boolean;
}

export interface ExpInspectorSnapshot {
  version: ExperimentSnapshotVersion;
  accountId: string | null;
  resolved: boolean;
  rows: ExpInspectorRow[];
}

export interface EvaluateFlagsParams {
  accessLevel?: ExperimentAudience;
  platform?: ExperimentPlatform | null;
  overrides?: Record<string, boolean | null>;
  temporaryOverrides?: Record<string, boolean | null>;
  includeInspector?: boolean;
  backendInstanceId?: string;
  revision?: number;
  accountId?: string | null;
}

export interface EvaluateFlagsResult {
  snapshot: ExperimentSnapshot;
  inspector?: ExpInspectorSnapshot;
}

export const FLAG_COMMANDS = {
  evaluate: 'flags_evaluate',
  set: 'flags_set',
  list: 'flags_list',
} as const;

export const FLAG_SCOPES = {
  experiment: 'experiment',
  feature: 'feature',
  temporary: 'temporary',
} as const;

export type FlagOverrideScope = (typeof FLAG_SCOPES)[keyof typeof FLAG_SCOPES];

export interface FeatureFlagRecord {
  id: string;
  value: boolean;
  updatedAt?: string;
}

export interface FlagsListResult {
  accessLevel: ExperimentAudience;
  platform: ExperimentPlatform | null;
  experiments: ExperimentState[];
  enabledExperimentIds: string[];
  flags: FeatureFlagRecord[];
  version: ExperimentSnapshotVersion;
}

export interface FlagsSetParams {
  id?: string;
  value?: boolean | null;
  scope?: FlagOverrideScope;
  clearTemporary?: boolean;
  accessLevel?: ExperimentAudience;
  platform?: ExperimentPlatform | null;
}

export interface FlagsSetResult {
  saved: boolean;
  id: string;
  value: boolean | null;
  snapshot: ExperimentSnapshot;
  inspector?: ExpInspectorSnapshot;
}

export const DEFAULT_ACCESS: ExperimentAccess = {
  hasStaffAccess: false,
  hasDevAccess: false,
  streaming: false,
  resolutionPending: false,
  hasPrereleaseUpdateAccess: null,
  canInspectExpFlags: false,
};

export const DEFAULT_PRESENTATION: ExperimentPresentation = {
  sensitiveDetailsVisible: false,
  developerToolsAllowed: false,
  sideQuestionsAllowed: false,
};

const EXPERIMENT_IMPLICIT_FLAG_IDS: ReadonlySet<string> = new Set([
  'official_office_plugins',
  'custom_mcp_connectors',
  'agent_merge_auto_approval',
  'platform_store',
  'repo_metadata_cache_warm',
  'repo_metadata_cache_serve',
]);

export function isBundledFlagEnabled(
  experimentId: string,
  experiments: ReadonlyMap<string, ExperimentState> | readonly ExperimentState[],
  localFlags: Record<string, boolean>,
): boolean {
  const list = Array.isArray(experiments) ? experiments : [...(experiments as ReadonlyMap<string, ExperimentState>).values()];
  const state = list.find((item) => item.id === experimentId);
  if (state) return state.enabled;
  if (EXPERIMENT_IMPLICIT_FLAG_IDS.has(experimentId)) return false;
  return localFlags[experimentId] ?? false;
}

export interface SeedExperiment extends ExperimentDefinition {
  name: string;
  description: string;
  group: ExperimentGroupId;
}

export const SEED_EXPERIMENTS: readonly SeedExperiment[] = [
  {
    id: 'session_groups',
    name: 'Custom sidebar sections',
    description:
      'Move sessions into a named custom section from their context menu, drag other sessions into it, and collapse or expand the section to keep your sidebar organized.',
    group: 'sessions',
    visibility: 'staff',
    defaultOn: 'staff',
    userConfigurable: 'Override',
    introducedOn: '2026-09-08',
    introducedBy: '@copilot-team',
    reviewAfter: '2027-03-08',
  },
  {
    id: 'session_memory',
    name: 'Session memory',
    description: 'Remember project context across sessions so follow-up tasks need less repetition.',
    group: 'sessions',
    visibility: 'all_users',
    defaultOn: 'none',
    userConfigurable: 'Override',
    introducedOn: '2026-10-01',
    introducedBy: '@copilot-team',
    reviewAfter: '2027-04-01',
  },
  {
    id: 'session_memory_user_prompt',
    name: 'Session memory prompt',
    description: 'Let sessions save memories from a user prompt.',
    group: 'sessions',
    visibility: 'all_users',
    defaultOn: 'none',
    userConfigurable: 'EnableOnly',
    parentId: 'session_memory',
    introducedOn: '2026-10-01',
    introducedBy: '@copilot-team',
    reviewAfter: '2027-04-01',
  },
  {
    id: 'primary_project_nav',
    name: 'Primary project navigation',
    description: 'Show projects directly in the primary navigation.',
    group: 'sessions',
    visibility: 'staff',
    defaultOn: 'none',
    userConfigurable: 'Override',
    introducedOn: '2026-11-12',
    reviewAfter: '2027-05-12',
  },
  {
    id: 'visual_refresh',
    name: 'Visual refresh',
    description: 'Use the refreshed visual design across the app.',
    group: 'system',
    visibility: 'staff',
    defaultOn: 'staff',
    userConfigurable: 'Override',
    introducedOn: '2026-08-20',
    reviewAfter: '2027-02-20',
  },
  {
    id: 'minimal_composer',
    name: 'Minimal composer',
    description: 'Show a simpler composer with fewer controls until you need them.',
    group: 'sessions',
    visibility: 'staff',
    defaultOn: 'none',
    userConfigurable: 'Override',
    introducedOn: '2026-09-15',
    reviewAfter: '2027-03-15',
  },
  {
    id: 'agent_loop_rail',
    name: 'Agent loop rail',
    description: 'Show the agent loop progress rail above the conversation.',
    group: 'agents',
    visibility: 'staff',
    defaultOn: 'staff',
    userConfigurable: 'Override',
    introducedOn: '2026-09-22',
    reviewAfter: '2027-03-22',
  },
  {
    id: 'mcp_apps',
    name: 'MCP Apps',
    description: 'Render interactive MCP Apps inside the app.',
    group: 'system',
    visibility: 'staff',
    defaultOn: 'staff',
    userConfigurable: 'Override',
    introducedOn: '2026-08-05',
    reviewAfter: '2027-02-05',
  },
  {
    id: 'custom_mcp_connectors',
    name: 'Custom MCP connectors',
    description: 'Add your own MCP connectors in Settings > Connectors.',
    group: 'system',
    visibility: 'staff',
    defaultOn: 'none',
    userConfigurable: 'Override',
    introducedOn: '2026-09-02',
    reviewAfter: '2027-03-02',
  },
  {
    id: 'managed_settings_ui',
    name: 'Enterprise managed settings',
    description: 'Inspect enterprise managed settings applied to your account.',
    group: 'system',
    visibility: 'staff',
    defaultOn: 'staff',
    userConfigurable: 'Override',
    introducedOn: '2026-09-29',
    reviewAfter: '2027-03-29',
  },
  {
    id: 'voice_control',
    name: 'Voice control',
    description: 'Control buttons and commands with your voice.',
    group: 'system',
    visibility: 'dev',
    defaultOn: 'dev',
    userConfigurable: 'Override',
    requiresRestart: true,
    introducedOn: '2026-11-01',
    introducedBy: '@voice-team',
    reviewAfter: '2027-05-01',
  },
  {
    id: 'year_in_review',
    name: 'Year in review',
    description: 'Look back on your year with Copilot.',
    group: 'other',
    visibility: 'staff',
    defaultOn: 'staff',
    userConfigurable: 'Override',
    introducedOn: '2026-12-01',
    reviewAfter: '2027-06-01',
  },
  {
    id: 'dashboards',
    name: 'Dashboards',
    description: 'Track your work in dashboards.',
    group: 'inbox',
    visibility: 'all_users',
    defaultOn: 'none',
    userConfigurable: 'Override',
    introducedOn: '2026-10-14',
    reviewAfter: '2027-04-14',
  },
  {
    id: 'dashboard_custom_widgets',
    name: 'Dashboard custom widgets',
    description: 'Add and arrange custom widgets on dashboards.',
    group: 'inbox',
    visibility: 'staff',
    defaultOn: 'none',
    userConfigurable: 'EnableOnly',
    parentId: 'dashboards',
    introducedOn: '2026-11-03',
    reviewAfter: '2027-05-03',
  },
  {
    id: 'my_copilot_home',
    name: 'My Copilot home',
    description: 'Open a personal My Copilot workspace from the sidebar.',
    group: 'sessions',
    visibility: 'staff',
    defaultOn: 'none',
    userConfigurable: 'Override',
    introducedOn: '2026-09-18',
    reviewAfter: '2027-03-18',
  },
  {
    id: 'home_onboarding_checklist',
    name: 'Home onboarding checklist',
    description: 'Show a getting-started checklist on the home view.',
    group: 'sessions',
    visibility: 'all_users',
    defaultOn: 'all_users',
    userConfigurable: 'Override',
    introducedOn: '2026-08-28',
    reviewAfter: '2027-02-28',
  },
  {
    id: 'spaces',
    name: 'Spaces',
    description: 'Organize canvases and widgets in shared spaces.',
    group: 'canvas',
    visibility: 'staff',
    defaultOn: 'none',
    userConfigurable: 'Override',
    introducedOn: '2026-09-10',
    reviewAfter: '2027-03-10',
  },
  {
    id: 'office_canvas',
    name: 'Office canvases',
    description: 'Open Microsoft Office documents in a canvas.',
    group: 'canvas',
    visibility: 'staff',
    defaultOn: 'staff',
    userConfigurable: 'Override',
    introducedOn: '2026-10-20',
    reviewAfter: '2027-04-20',
  },
  {
    id: 'pele_diagrams',
    name: 'Diagrams',
    description: 'Render diagrams in markdown blocks.',
    group: 'canvas',
    visibility: 'all_users',
    defaultOn: 'all_users',
    userConfigurable: 'DisableOnly',
    introducedOn: '2026-07-15',
    reviewAfter: '2027-01-15',
  },
  {
    id: 'cloud_projects',
    name: 'Cloud projects',
    description: 'Run long-running projects in the cloud.',
    group: 'remote',
    visibility: 'staff',
    defaultOn: 'none',
    userConfigurable: 'Override',
    introducedOn: '2026-10-06',
    reviewAfter: '2027-04-06',
  },
  {
    id: 'remote_control',
    name: 'Remote control',
    description: 'Control this app from another device.',
    group: 'remote',
    visibility: 'staff',
    defaultOn: 'none',
    userConfigurable: 'Override',
    introducedOn: '2026-11-08',
    reviewAfter: '2027-05-08',
  },
  {
    id: 'remote_host_codespaces',
    name: 'Codespaces',
    description: 'Launch sessions on GitHub Codespaces.',
    group: 'remote',
    visibility: 'staff',
    defaultOn: 'none',
    userConfigurable: 'Override',
    introducedOn: '2026-11-10',
    reviewAfter: '2027-05-10',
  },
  {
    id: 'managed_model_options',
    name: 'Managed model options',
    description: 'Show managed model options for organization accounts.',
    group: 'models',
    visibility: 'staff',
    defaultOn: 'none',
    userConfigurable: 'Override',
    introducedOn: '2026-10-22',
    reviewAfter: '2027-04-22',
  },
  {
    id: 'auto_local_routing',
    name: 'Auto local routing',
    description: 'Route requests to local models when they are available.',
    group: 'models',
    visibility: 'staff',
    defaultOn: 'none',
    userConfigurable: 'Override',
    platforms: ['macos', 'windows'],
    introducedOn: '2026-11-18',
    reviewAfter: '2027-05-18',
  },
  {
    id: 'dispatch',
    name: 'Dispatch',
    description: 'Send tasks to sessions running in the background.',
    group: 'agents',
    visibility: 'staff',
    defaultOn: 'staff',
    userConfigurable: 'Override',
    introducedOn: '2026-09-25',
    reviewAfter: '2027-03-25',
  },
  {
    id: 'project_overview_activity_chart',
    name: 'Project overview activity chart',
    description: 'Show an activity chart on the project overview.',
    group: 'diffs',
    visibility: 'all_users',
    defaultOn: 'none',
    userConfigurable: 'Override',
    introducedOn: '2026-12-04',
    reviewAfter: '2027-06-04',
  },
] as SeedExperiment[];

export const LOCAL_FEATURE_FLAGS: readonly string[] = [
  'bundled_git',
  'managed_settings_ui',
  'mcp_app_consent',
  'visual_refresh',
  'remote_host',
  'platform_store',
];

function isConfigurable(def: ExperimentDefinition): boolean {
  return (def.userConfigurable ?? 'Override') !== 'none';
}

function applyInput(
  def: ExperimentDefinition,
  base: boolean,
  input: boolean | null,
  canAccess: boolean,
): boolean {
  const behavior: ExperimentUserConfigurable = def.userConfigurable ?? 'Override';
  if (behavior === 'none' || input === null || !canAccess) return base;
  if (behavior === 'Override') return input;
  if (behavior === 'EnableOnly') return input ? true : base;
  return input ? base : false;
}

function isAncestorChainEnabled(
  id: string,
  definitions: ReadonlyMap<string, ExperimentDefinition>,
  enabled: ReadonlyMap<string, boolean>,
  seen = new Set<string>(),
): boolean {
  const def = definitions.get(id);
  if (!def?.parentId) return true;
  if (seen.has(def.parentId)) return false;
  seen.add(def.parentId);
  const parent = definitions.get(def.parentId);
  if (!parent || !enabled.get(parent.id)) return false;
  return isAncestorChainEnabled(parent.id, definitions, enabled, seen);
}

export function evaluateExperiments(
  definitions: readonly ExperimentDefinition[],
  params: EvaluateFlagsParams = {},
): EvaluateFlagsResult {
  const level = params.accessLevel ?? 'dev';
  const accessFlags = accessFlagsForLevel(level);
  const overrides = params.overrides ?? {};
  const temporaryOverrides = params.temporaryOverrides ?? {};
  const definitionMap = new Map(definitions.map((def) => [def.id, def]));
  const resolved = new Map<string, { state: ExperimentState; requested: boolean; canAccess: boolean }>();

  for (const def of definitions) {
    const visibility = def.visibility ?? 'all_users';
    const defaultOn = def.defaultOn ?? 'none';
    const canAccess = canAudienceAccess(visibility, level);
    const canConfigure = isConfigurable(def);
    const baseValue = defaultOptedIn(defaultOn, level);
    const explicitOverride = canConfigure ? (overrides[def.id] ?? null) : null;
    const temporaryOverride = temporaryOverrides[def.id] ?? null;
    const lockedOff = def.forceDisabledRemotely === true || def.disabledByPolicy === true;
    let requested = def.setAtLaunch === true ? true : applyInput(def, baseValue, explicitOverride, canAccess);
    if (def.setAtLaunch !== true && temporaryOverride !== null) {
      requested = applyInput(def, baseValue, temporaryOverride, canAccess);
    }
    if (lockedOff) requested = false;
    const enabled = requested;
    resolved.set(def.id, {
      requested,
      canAccess,
      state: {
        id: def.id,
        name: def.name,
        description: def.description,
        group: def.group,
        parentId: def.parentId ?? null,
        visibility,
        defaultOn,
        userConfigurable: def.userConfigurable ?? 'Override',
        platforms: def.platforms,
        requiresRestart: def.requiresRestart === true,
        privatePreview: def.privatePreview === true,
        displayed: def.displayed !== false,
        canAccess,
        canConfigure,
        enabled,
        optedIn: def.setAtLaunch === true ? true : canAccess ? requested : false,
        explicitOverride,
        localDefaultOn: baseValue,
        introducedOn: def.introducedOn,
        introducedBy: def.introducedBy,
        reviewAfter: def.reviewAfter,
        forceDisabledRemotely: def.forceDisabledRemotely === true,
        disabledByPolicy: def.disabledByPolicy === true,
        setAtLaunch: def.setAtLaunch === true,
        resolutionMetadata: {
          exp: {
            key: `copilot.${def.id}`,
            behavior: ((def.userConfigurable ?? 'Override') === 'none' ? 'Override' : (def.userConfigurable ?? 'Override')) as ExperimentInputBehavior,
            source: temporaryOverride !== null ? 'environment' : explicitOverride !== null ? 'response' : null,
            value: temporaryOverride !== null ? temporaryOverride : explicitOverride,
          },
        },
      },
    });
  }

  const enabledMap = new Map<string, boolean>();
  for (const [id, entry] of resolved) {
    const gated = entry.state.enabled && isAncestorChainEnabled(id, definitionMap, enabledMap);
    enabledMap.set(id, gated);
    entry.state.enabled = gated;
  }

  const experiments = definitions.map((def) => resolved.get(def.id)!.state);
  const enabledExperimentIds = experiments.filter((item) => item.displayed && item.enabled).map((item) => item.id);
  const snapshot: ExperimentSnapshot = {
    version: params.backendInstanceId
      ? { backendInstanceId: params.backendInstanceId, revision: params.revision ?? 0 }
      : undefined,
    experiments,
    enabledExperimentIds,
    access: {
      ...accessFlags,
      streaming: true,
      resolutionPending: false,
      canInspectExpFlags: true,
      hasPrereleaseUpdateAccess: level === 'dev',
    },
    presentation: {
      sensitiveDetailsVisible: level === 'dev' || level === 'staff',
      developerToolsAllowed: level === 'dev',
      sideQuestionsAllowed: level === 'dev' || level === 'staff',
    },
    expResolution: null,
  };

  if (!params.includeInspector) return { snapshot };

  const rows: ExpInspectorRow[] = definitions.map((def) => {
    const entry = resolved.get(def.id)!;
    const state = entry.state;
    const temporaryOverride = temporaryOverrides[def.id] ?? null;
    const behavior: ExperimentInputBehavior =
      state.userConfigurable === 'none' ? 'Override' : state.userConfigurable;
    const baselineValue = temporaryOverride ?? state.explicitOverride ?? null;
    const source: ExperimentResolutionSource | null =
      temporaryOverride !== null ? 'environment' : state.explicitOverride !== null ? 'response' : null;
    let explanation: string;
    if (state.forceDisabledRemotely) {
      explanation = 'Forced off by remote configuration.';
    } else if (state.disabledByPolicy) {
      explanation = 'Disabled by a Copilot policy.';
    } else if (state.setAtLaunch) {
      explanation = 'Turned on when this app launched.';
    } else if (!state.canAccess) {
      explanation = 'Not available for this audience.';
    } else if (temporaryOverride !== null) {
      explanation = `A temporary ExP input is ${temporaryOverride ? 'On' : 'Off'}.`;
    } else if (state.explicitOverride !== null) {
      explanation = `Your saved preference is ${state.explicitOverride ? 'On' : 'Off'}.`;
    } else {
      explanation = `The local default is ${state.localDefaultOn ? 'On' : 'Off'}.`;
    }
    return {
      experiment: state,
      baseline: {
        key: `exp.${def.id}.enabled`,
        value: baselineValue,
        source,
        behavior,
      },
      temporaryOverride,
      explanation,
      applicability:
        def.requiresRestart === true ? 'Takes effect after restarting the app.' : 'Applies immediately.',
      savedChoiceWins: state.explicitOverride !== null && temporaryOverride === null,
    };
  });

  const inspector: ExpInspectorSnapshot = {
    version: snapshot.version ?? { backendInstanceId: 'local', revision: params.revision ?? 0 },
    accountId: params.accountId ?? null,
    resolved: true,
    rows,
  };

  return { snapshot, inspector };
}

export interface ExperimentRowFilterOptions {
  accessLevel?: ExperimentAudience;
  includeUnsupportedPlatforms?: boolean;
  platform?: ExperimentPlatform | null;
}

export function selectExperimentRows(
  experiments: readonly ExperimentState[],
  options: ExperimentRowFilterOptions = {},
): ExperimentState[] {
  const level = options.accessLevel ?? 'dev';
  const platform = options.platform ?? null;
  return experiments
    .filter((item) => item.displayed && item.id !== 'dispatch')
    .filter((item) => item.setAtLaunch || (item.canConfigure && item.canAccess && canAudienceAccess(item.visibility, level)))
    .map((item) => ({ ...item, supportedOnCurrentPlatform: isPlatformSupported(item.platforms, platform) }))
    .filter((item) => item.supportedOnCurrentPlatform || options.includeUnsupportedPlatforms === true)
    .sort((a, b) => AUDIENCE_ORDER[b.visibility] - AUDIENCE_ORDER[a.visibility]);
}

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

export function decorateRoutesWithPageViewTelemetry<T extends RouteLike>(routes: readonly T[], parentPath = '/'): T[] {
  return routes.map((route) => {
    const pattern = joinRoutePattern(parentPath, route.path);
    const handle = isRecord(route.handle) ? route.handle : {};
    const raw = handle[PAGE_VIEW_TELEMETRY_HANDLE_KEY];
    const rawMeta = isRecord(raw) ? raw : {};
    const deferUntilReady = typeof rawMeta.deferUntilReady === 'boolean' ? rawMeta.deferUntilReady : false;
    const telemetry = raw !== false ? { deferUntilReady, routePattern: pattern } : false;
    const nextHandle = { ...handle, [PAGE_VIEW_TELEMETRY_HANDLE_KEY]: telemetry };
    if (route.index) return { ...route, handle: nextHandle };
    return {
      ...route,
      handle: nextHandle,
      ...(route.children ? { children: decorateRoutesWithPageViewTelemetry(route.children, pattern) } : {}),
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
