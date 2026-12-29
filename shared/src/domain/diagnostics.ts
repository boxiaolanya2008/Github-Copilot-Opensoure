export const DIAGNOSTICS_COMMANDS = {
  getHealthcheck: 'get_healthcheck',
  diagnosticsHealth: 'diagnostics_health',
  diagnosticsReport: 'diagnostics_report',
  getAppState: 'get_app_state',
  getAppLogs: 'get_app_logs',
  getLogFiles: 'get_log_files',
  exportDiagnosticsZip: 'export_diagnostics_zip',
  shareDiagnosticsGist: 'share_diagnostics_gist',
  saveDiagnosticsSnapshot: 'save_diagnostics_snapshot',
  getCliProcessDebug: 'get_cli_process_debug',
  clearPlatformCacheDebug: 'clear_platform_cache_debug',
  getSessionChannelDebug: 'get_session_channel_debug',
  getDatabaseVersionDebug: 'get_database_version_debug',
  getResourceSubscriptionDebug: 'get_resource_subscription_debug',
  getWorkspaceChangesDebug: 'get_workspace_changes_debug',
  getGithubNetworkDebug: 'get_github_network_debug',
  clearGithubNetworkDebug: 'clear_github_network_debug',
  getPlatformDataDiagnostics: 'get_platform_data_diagnostics',
  clearPlatformDataDiagnostics: 'clear_platform_data_diagnostics',
  armPlatformChecksCanary: 'arm_platform_checks_canary',
  getYearInReview: 'get_year_in_review',
  yearInReviewAlias: 'year_in_review',
  productUpdates: 'product_updates',
  updatesCheck: 'updates_check',
} as const;

export const APP_PRODUCT_NAME = 'GitHub Copilot';
export const APP_VERSION = '0.2.0';
export const YEAR_IN_REVIEW_CAMPAIGN_ID = 'year-in-review-2026-v1';
export const YEAR_IN_REVIEW_YEAR = 2026;

export type HealthStatus = 'ok' | 'warning' | 'error' | 'loading';
export type HealthCheckStatus = 'ok' | 'warning' | 'error';

export interface HealthAppInfo {
  name: string;
  version: string;
  commit?: string;
  branch?: string;
  platform?: string;
  arch?: string;
  build_debug?: boolean;
  exe_path?: string;
}

export interface HealthRuntimeInfo {
  pid: number;
  uptime_seconds: number;
  websocket_port: number;
  log_file?: string;
  node_version?: string;
  websocket_connections?: number;
  memory_rss_bytes?: number;
  memory_total_bytes?: number;
  started_at?: string;
}

export interface HealthAuthInfo {
  status: 'ok' | 'missing' | 'invalid' | 'unknown';
  message: string;
  login?: string;
  host?: string;
}

export interface HealthToolInfo {
  found: boolean;
  version?: string;
  version_error?: string;
  source?: string;
  bundled_version?: string;
  path?: string;
}

export interface HealthGitInfo extends HealthToolInfo {
  resolution_source?: 'embedded' | 'system' | 'process' | 'registry' | string;
  embedded_skipped_reason?: string;
  on_process_path?: boolean;
  on_extended_path?: boolean;
  on_live_registry_path?: boolean;
  process_path_entry_count?: number;
  registry_install_path?: string;
  where_exe_results?: string[];
}

export interface HealthGhCliInfo extends HealthToolInfo {
  meets_minimum_version: boolean;
  minimum_version: string;
}

export interface HealthEnvInfo {
  copilot_home?: string;
  copilot_home_exists?: boolean;
  copilot_home_foreign_owned?: string[];
  copilot_home_ownership_error?: string;
  copilot_cli_path?: string;
  path_entries?: number;
  effective_path_entries?: number;
  path?: string;
  effective_path?: string;
}

export interface HealthRepoStorageInfo {
  repos_root: string;
  repos_root_exists: boolean;
  repos_root_is_dir: boolean;
  repos_root_writable: boolean;
  repos_root_writable_error?: string;
  repos_root_path_length?: number;
  windows_long_path_risk?: boolean;
}

export interface HealthIndexRepairInfo {
  status: 'noop' | 'created' | 'skipped' | 'failed';
  created: string[];
  skipped: string[];
  excluded_count: number;
  error?: string;
  backup_path?: string;
}

export interface HealthSchemaDiagnosticsInfo {
  complete: boolean;
  summary: string;
  error?: string;
  findings: string[];
  not_verified: string[];
}

export interface HealthDatabaseTableInfo {
  name: string;
  rows: number;
}

export interface HealthDatabaseInfo {
  schema_version: number | null;
  latest_supported_schema_version: number;
  path?: string;
  schema_version_error?: string;
  startup_index_repair?: HealthIndexRepairInfo;
  schema_diagnostics?: HealthSchemaDiagnosticsInfo;
  status?: 'ok' | 'error';
  error?: string;
  journal_mode?: string;
  size_bytes?: number;
  tables?: HealthDatabaseTableInfo[];
}

export interface HealthPluginMissingInfo {
  name: string;
  marketplace?: string;
  path: string;
  enabled: boolean;
  reinstallSource?: string;
}

export interface HealthProviderConfigInfo {
  total: number;
  enabled: number;
  with_api_key: number;
}

export interface HealthGithubInfo {
  signed_in: boolean;
  login?: string;
  host?: string;
  account_count: number;
}

export interface HealthCheckResponse {
  ok: boolean;
  timestamp: string;
  app: HealthAppInfo;
  runtime?: HealthRuntimeInfo;
  auth: HealthAuthInfo;
  copilot: HealthToolInfo;
  env: HealthEnvInfo;
  git: HealthGitInfo;
  gh_cli: HealthGhCliInfo;
  repo_storage: HealthRepoStorageInfo;
  database: HealthDatabaseInfo;
  websocket_port: number;
  plugins?: { missing: HealthPluginMissingInfo[] };
  telemetry_debug_file?: string | null;
  providers?: HealthProviderConfigInfo;
  github?: HealthGithubInfo;
}

export interface AppLogFileInfo {
  pid: number;
  id_kind: 'pid' | 'instance';
  is_current: boolean;
  path: string;
  size_bytes: number;
}

export interface ProcessResourceSummary {
  cpuPercent: number;
  memoryBytes: number;
  virtualMemoryBytes: number;
  treeProcessCount: number;
}

export interface ProcessSummary {
  name: string;
  pid: number;
  niceness?: number;
  resourceSummary: ProcessResourceSummary;
}

export interface CliProcessRecord {
  role: string;
  cwd: string;
  pid?: number;
  niceness?: number;
  lifecycleState?: 'warm' | 'stopping' | 'failed' | 'exited';
  refCount: number;
  refMismatch?: boolean;
  sessionIds: string[];
  topProcesses: ProcessSummary[];
  appExtension?: { package: string; activation?: string; generation?: number; status?: string } | null;
  configDiscovered?: boolean;
  uptimeMs?: number;
  resourceSummary?: ProcessResourceSummary;
  exeName?: string;
}

export interface UntrackedProcessTree {
  root: ProcessSummary;
  reason?: string;
  resourceSummary: ProcessResourceSummary;
}

export interface CliLifecycleEvent {
  role: string;
  cwd: string;
  pid?: number;
  reason: string;
  startedAt: string;
  durationMs?: number;
  resolvedAt?: string;
}

export interface PlatformCacheTableStats {
  name: string;
  recordCount: number;
  sizeBytes: number;
}

export interface PlatformCacheDebugInfo {
  databaseFilePath: string;
  databaseSizeBytes: number;
  error?: string;
  queryCount: number;
  hitCount: number;
  missCount: number;
  pendingMutationCount: number;
  failedMutationCount: number;
  conflictedMutationCount: number;
  succeededMutationCount: number;
  recoveredFromBackup: boolean;
  unexpectedFreshInstall: boolean;
  tables: PlatformCacheTableStats[];
}

export interface ProcessDiagnosticsSnapshot {
  sampledAt: string;
  appPid: number;
  totalCount: number;
  appOwnedProcessCount: number;
  untrackedProcessTrees: UntrackedProcessTree[];
  totalAppOwnedCpuPercent: number;
  totalAppOwnedMemoryBytes: number;
  totalAppOwnedVirtualMemoryBytes: number;
  totalMemoryBytes: number;
  usedMemoryBytes: number;
  totalSwapBytes: number;
  usedSwapBytes: number;
  processCount: number;
  processes: CliProcessRecord[];
  recentCliLifecycleEvents: CliLifecycleEvent[];
  platformCache?: PlatformCacheDebugInfo;
  findings?: string[];
}

export interface PlatformChecksShadowInfo {
  runtimeState: string;
  authorityState: string;
  evidenceAvailable: boolean;
  safetySuspensionPending: boolean;
  sanitationRequired: boolean;
  recoverySanitized: boolean;
  outcomeLimit: number;
  sampledOutcomeCount: number;
  sampledOutcomes: {
    matches: number;
    mismatches: number;
    skipped: number;
    fenced: number;
    rejected: number;
    operationalErrors: number;
  };
  categories: string[];
}

export interface PlatformIssueShadowInfo {
  runtimeState: string;
  authorityState: string;
  evidenceAvailable: boolean;
  safetySuspensionPending: boolean;
  sanitationRequired: boolean;
  outcomeLimit: number;
  sampledOutcomeCount: number;
  sampledOutcomes: {
    matches: number;
    mismatches: number;
    excluded: number;
    fenced: number;
    operationalErrors: number;
  };
  categories: string[];
}

export interface PlatformStoreDatabaseInfo {
  available: boolean;
  filePath?: string;
  sizeBytes: number;
  queryCount: number;
  hitCount: number;
  missCount: number;
  recoveredFromBackup: boolean;
  unexpectedFreshInstall: boolean;
  error?: string;
}

export interface PlatformMutationQueueInfo {
  pending: number;
  inFlight: number;
  failed: number;
  conflicted: number;
}

export interface PlatformDataOverview {
  platformStoreEnabled: boolean;
  legacyPlatformCacheEnabled: boolean;
  capabilities: {
    detailSnapshots: boolean;
    summaryReads: boolean;
    backgroundSync: boolean;
    aliveRefresh: boolean;
    mutationOutbox: boolean;
    checksCanaryArming: boolean;
  };
  checksShadow: PlatformChecksShadowInfo;
  issueShadow: PlatformIssueShadowInfo;
  database: PlatformStoreDatabaseInfo;
  mutations: PlatformMutationQueueInfo;
}

export interface PlatformSyncScope {
  account: string;
  repository: string;
  kind: string;
  coverage: string;
  refresh: string;
  lastSuccessAt: string | null;
}

export type PlatformDataSurface =
  | 'all'
  | 'my_work_search'
  | 'my_work_summary'
  | 'home'
  | 'quick_open_issues'
  | 'quick_open_prs'
  | 'hash_mentions'
  | 'resource_subscription'
  | 'platform_sync'
  | 'frontend_detail_cache';

export interface PlatformDataEventItem {
  kind: 'issue' | 'pull_request';
  owner: string;
  repo: string;
  number: number;
}

export interface PlatformDataEvent {
  id: string;
  at: string;
  surface: PlatformDataSurface;
  operation: string;
  source: 'local' | 'network' | 'network_fallback' | 'mixed';
  tier: 'memory' | 'frontend_memory' | 'platform_store_summary' | 'platform_store_detail' | 'persistent' | 'network' | 'mixed';
  trigger: string;
  result: 'hit' | 'stale_hit' | 'miss' | 'unsupported' | 'fallback' | 'skipped';
  latencyMs?: number;
  item?: PlatformDataEventItem;
}

export interface PlatformChecksCanaryState {
  owner: string;
  repo: string;
  number: number;
  kind: 'pull_request';
  state: 'arming' | 'requested' | 'pending' | 'eligible' | 'expired' | 'consumed' | 'completed' | 'failed';
  outcome?: string | null;
  reason?: string | null;
  evidenceEligible?: boolean;
  requestedAt?: string;
  expiresAt?: string;
  consumedAt?: string;
  completedAt?: string;
}

export interface PlatformDataItemInspection {
  owner: string;
  repo: string;
  number: number;
  kind: 'issue' | 'pull_request';
  summaryExists: boolean;
  fullDetailExists: boolean;
  lastFetchedAt: string | null;
  lastSuccessAt: string | null;
  status?: { source: string; coverage: string; dataAge: string; refreshState: string } | null;
  refreshPending?: boolean | null;
  live?: boolean | null;
  unresolvedMutations: Array<{ id: string; operation: string; state: string; attemptCount: number }>;
  checksCanary?: PlatformChecksCanaryState;
  checksCanaryAvailability?: 'available' | 'unavailable';
}

export interface PlatformDataDiagnosticsSnapshot {
  sampledAt: string;
  overview: PlatformDataOverview;
  syncScopes: PlatformSyncScope[];
  recentEvents: PlatformDataEvent[];
  itemInspection: PlatformDataItemInspection | null;
}

export interface WebViewStorageEstimate {
  available: boolean;
  keyCount: number;
  estimatedBytes: number;
  error?: string;
}

export interface WebViewDiagnosticsSnapshot {
  sampledAt: string;
  appUptimeMs: number;
  routePath: string;
  visibilityState: string;
  focused: boolean;
  viewport: { width: number; height: number; devicePixelRatio: number };
  memory: {
    source: 'performance.memory' | 'unavailable';
    usedJSHeapSizeBytes?: number;
    totalJSHeapSizeBytes?: number;
    jsHeapSizeLimitBytes?: number;
    userAgentSpecificMemorySupported: boolean;
  };
  dom: { elements: number };
  storage: { localStorage: WebViewStorageEstimate; sessionStorage: WebViewStorageEstimate };
  appState: {
    workspaces: number;
    workspaceSummaries: number;
    sessions: number;
    backgroundTasks: number;
    conversationSessions: number;
    conversationMessages: number;
    conversationTurns: number;
    conversationToolCalls: number;
    conversationVisibleRows: number;
    conversationContentChars: number;
    conversationContentCharsTruncated: boolean;
    queuedOptimisticMessages: number;
    pendingPermissions: number;
    widgetSlots: number;
    canvases: number;
    workspaceSessionBindings: number;
  };
  activity: {
    resourceSubscriptions: {
      activeSubscriptionCount: number;
      byResourceType: Array<{ label: string; count: number }>;
      byPriority: Array<{ label: string; count: number }>;
      subscriptions: Array<{ key: string; resourceType: string; subscriptionId: string; priority: string; target: string | null }>;
      subscriptionsTruncated: boolean;
    };
    workspaceChanges: {
      totalSubscribedCount: number;
      branchSubscribedCount: number;
      uncommittedSubscribedCount: number;
      allChangesSubscribedCount: number;
      lastCommitSubscribedCount: number;
      conflictsSubscribedCount: number;
      branchSubscribedWorkspaceIds: string[];
      branchSubscribedWorkspaceIdsTruncated: boolean;
      recentRefreshes: Array<{ workspaceId: string; mode: string; lastRefreshAgoMs: number }>;
      recentRefreshesTruncated: boolean;
    };
    workspaceView: {
      activeWorkspaceId: string | null;
      mountedWorkspaceIds: string[];
      renderedWorkspaceIds: string[];
      mountedCount: number;
      renderedCount: number;
      inactiveRenderedCount: number;
      activeWorkspaceIsMounted: boolean;
      activeDomElementCount: number;
      inactiveDomElementCount: number;
      quickOpenOpen: boolean;
      lastUpdatedAt: string | null;
      renderCount: number;
    };
    sessionEventChannels: {
      activeSubscriptionCount: number;
      pendingSubscriptionCount: number;
      acks: { inFlightCount: number; maxDurationMs: number };
    };
  };
  runtime: {
    status: string;
    lastLatencyMs?: number;
    error?: string | null;
    frameLoop: {
      frameSampleCount: number;
      averageFrameGapMs: number;
      lastFrameGapMs: number;
      maxFrameGapMs: number;
      eventLoopSampleCount: number;
      averageEventLoopLagMs: number;
      eventLoopLagCount: number;
      longEventLoopLagCount: number;
      longFrameCount: number;
      recentLongFrames: Array<{ recordedAt: string; durationMs: number }>;
      lastEventLoopLagMs: number;
      maxEventLoopLagMs: number;
    };
    longTasks: {
      supported: boolean;
      count: number;
      maxDurationMs: number;
      totalDurationMs: number;
      error?: string | null;
      recent: Array<{ recordedAt: string; name: string; durationMs: number }>;
    };
    webSocket: {
      receivedCount: number;
      receivedEstimatedBytes: number;
      topReceivedMessages: Array<{ type: string; count: number; estimatedBytes: number }>;
      topSentMessages: Array<{ type: string; count: number; estimatedBytes: number }>;
      callbacks: number;
    };
    reactProfiler?: { calls: number; sessions: number; items: number; textChars: number; toolDetailBytes: number };
    interactionProbe: {
      state: 'idle' | 'running' | 'done' | 'failed';
      error?: string | null;
    };
  };
  environment: {
    userAgent: string;
    hardwareConcurrency?: number;
    language?: string;
  };
  transcriptV2?: {
    sessions: number;
    shown: number;
    items: number;
    textChars: number;
    detailBytes: number;
    detailEntries: number;
    notInstalled: { bytes: number; pages: number };
    heldEvents: number;
    views: { attached: number; kept: number; blocks: number; behind: number };
  };
}

export interface YearInReviewNamedCount {
  name: string;
  sessions: number;
  modelId?: string;
  hideModelIcon?: boolean;
}

export interface YearInReviewBusiestDay {
  name: string;
  sessions: number;
}

export interface YearInReviewFavoriteTime {
  value: number;
  tied: boolean;
}

export interface YearInReviewDeepestConversation {
  status: 'available' | 'unavailable';
  title: string | null;
  turns: number;
}

export interface YearInReviewGithubStats {
  status: 'ok' | 'signed_out' | 'error';
  login?: string;
  pull_requests: number;
  issues: number;
  commits: number;
  message?: string;
}

export interface YearInReviewReview {
  year: number;
  sessions: number;
  message_count: number;
  workspace_count: number;
  days_with_sessions: number;
  longest_streak: number;
  repository_count: number;
  repositories: YearInReviewNamedCount[];
  models: YearInReviewNamedCount[];
  busiest_day: YearInReviewBusiestDay | null;
  favorite_hour: YearInReviewFavoriteTime | null;
  favorite_weekday: YearInReviewFavoriteTime | null;
  deepest_conversation: YearInReviewDeepestConversation;
  github: YearInReviewGithubStats;
}

export interface YearInReviewUser {
  login: string;
  name?: string | null;
  avatarUrl?: string | null;
}

export interface ProductUpdateCampaign {
  id: string;
  name: string;
  title: string;
  description: string;
  actionLabel: string;
  highlightArtworkSize?: 'default' | 'compact' | 'tall';
}

export interface ProductUpdatesResponse {
  updates: ProductUpdateCampaign[];
  checkedAt: string;
  appVersion?: string;
  notice?: string;
}

export interface UpdatesCheckResponse {
  checkedAt: string;
  currentVersion: string;
  configured: boolean;
  available: boolean;
  latestVersion: string | null;
  updateAvailable: boolean;
  releaseName?: string | null;
  releaseUrl?: string | null;
  releaseNotes?: string | null;
  publishedAt?: string | null;
  message?: string;
  error?: string;
  updates: ProductUpdateCampaign[];
}

export const HEALTH_CHECK_SUMMARY_LABELS = [
  'Copilot Runtime',
  'GitHub auth',
  'Git',
  'Storage',
] as const;

export function formatHealthCheckCopyText(rows: Array<{ status: HealthStatus; label: string; value: string }>): string {
  return `GitHub Copilot — Health Check\n${rows.map((row) => `${row.status === 'ok' ? '✓' : '✗'} ${row.label}: ${row.value}`).join('\n')}`;
}

export function formatByteSize(bytes: number | undefined, options: { wholeKilobytes?: boolean } = {}): string {
  if (bytes === undefined || !Number.isFinite(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  const digits = (index: number): number => (index === 0 && options.wholeKilobytes ? 0 : 1);
  let value = bytes / 1024;
  let index = 0;
  while (index < units.length - 1 && Number(value.toFixed(digits(index))) >= 1024) {
    value /= 1024;
    index += 1;
  }
  return `${value.toFixed(digits(index))} ${units[index]}`;
}

export function formatDurationSeconds(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes < 60) return `${minutes}m ${rest}s`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export function formatPercent(value: number | undefined): string {
  if (value === undefined) return '—';
  if (value < 10) return `${value.toFixed(1)}%`;
  return `${Math.round(value)}%`;
}

export function formatClockTime(value: number | string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', hourCycle: 'h23', minute: '2-digit', second: '2-digit' });
}

export function formatDateTime(value: number | string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    hourCycle: 'h23',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatShortDateTime(value: number | string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return 'Never';
  return date.toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    hourCycle: 'h23',
    minute: '2-digit',
  });
}

const COPILOT_SOURCE_LABELS: Record<string, string> = {
  bundled: 'Bundled',
  extracted: 'Dev cache (SDK-pinned)',
  local: 'System',
  env_override: 'Env override (COPILOT_CLI_PATH)',
};

export function formatCopilotSourceLabel(source: string): string {
  return COPILOT_SOURCE_LABELS[source] ?? source;
}

export function normalizeCopilotSource(source: string | undefined): string {
  switch (source) {
    case 'bundled':
      return 'bundled';
    case 'extracted':
      return 'dev cache';
    case 'local':
      return 'system';
    case 'env_override':
      return 'env override';
    default:
      return source ?? 'unknown';
  }
}

export function normalizeGitResolutionSource(source: string | undefined): string | undefined {
  if (!source || source === 'not_found') return undefined;
  switch (source) {
    case 'embedded':
      return 'bundled';
    case 'local_override':
      return 'override';
    case 'process_path':
    case 'extended_path':
    case 'registry_install_path':
      return 'system';
    default:
      return source;
  }
}

export function isToolVersionMismatch(source: string | undefined, version: string | undefined, bundledVersion: string | undefined): boolean {
  if (!source || source === 'bundled') return false;
  if (!version || !bundledVersion) return false;
  const escaped = bundledVersion.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return !new RegExp(`(?:^|[^\\d.])${escaped}(?:[^\\d.]|$)`).test(version);
}

const LOG_LINE_PATTERN = /^\d{4}-\d{2}-\d{2}T\S+\s+(TRACE|DEBUG|INFO|WARN|ERROR)\s/;

export function filterLogLines(lines: string[], level: 'all' | 'error' | 'warn' | 'info' | 'debug'): string[] {
  if (level === 'all') return lines;
  const wanted = level.toUpperCase();
  return lines.filter((line) => {
    const match = LOG_LINE_PATTERN.exec(line);
    return match !== null && match[1] === wanted;
  });
}
