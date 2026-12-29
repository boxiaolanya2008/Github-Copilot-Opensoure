import { accessSync, constants, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DatabaseSync } from 'node:sqlite';
import {
  APP_PRODUCT_NAME,
  APP_VERSION,
  DIAGNOSTICS_COMMANDS,
  YEAR_IN_REVIEW_YEAR,
  type AppLogFileInfo,
  type CliLifecycleEvent,
  type CliProcessRecord,
  type HealthCheckResponse,
  type PlatformCacheDebugInfo,
  type PlatformDataDiagnosticsSnapshot,
  type PlatformDataEvent,
  type PlatformDataItemInspection,
  type PlatformSyncScope,
  type ProcessDiagnosticsSnapshot,
  type ProductUpdatesResponse,
  type YearInReviewReview,
} from '../../../shared/src/domain/diagnostics';
import { readKv, writeKv } from '../db';
import type { CommandContext, CommandRegistry } from '../registry';

interface DiagnosticsDeps {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
}

function commandError(message: string, code: string): Error & { code: string } {
  const error = new Error(message) as Error & { code: string };
  error.code = code;
  return error;
}

function dataDir(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), '../../data');
}

function safeFileStamp(): string {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

function ensureDirectory(path: string): void {
  try {
    mkdirSync(path, { recursive: true });
  } catch {
    // Directory creation failures surface through the writable probe instead.
  }
}

function probeWritable(path: string): { exists: boolean; isDir: boolean; writable: boolean; error?: string } {
  try {
    const stats = statSync(path);
    if (!stats.isDirectory()) return { exists: true, isDir: false, writable: false, error: 'Path is not a directory' };
    accessSync(path, constants.W_OK);
    return { exists: true, isDir: true, writable: true };
  } catch (err) {
    const missing = !existsSync(path);
    return {
      exists: !missing,
      isDir: missing,
      writable: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function resolveDatabasePath(): string {
  const configured = process.env.DB_PATH;
  if (configured && configured !== ':memory:') return resolve(configured);
  return resolve(dataDir(), 'app.db');
}

function resolveRepoRoot(): string {
  const root = resolve(dataDir(), 'repos');
  ensureDirectory(root);
  return root;
}

function buildSeedLogLines(): string[] {
  const levels: Array<['INFO' | 'DEBUG' | 'WARN' | 'ERROR', string]> = [
    ['INFO', 'backend boot sequence started version=1.8.0 platform=' + process.platform],
    ['INFO', 'database connection established journal_mode=wal'],
    ['INFO', 'command registry loaded modules=diagnostics'],
    ['DEBUG', 'websocket transport listening host=127.0.0.1'],
    ['INFO', 'app_state bootstrap completed values=2'],
    ['INFO', 'account refresh completed login=octocat host=github.com'],
    ['DEBUG', 'session store hydrated sessions=3 workspaces=2'],
    ['INFO', 'copilot runtime probe found=true version=1.0.42'],
    ['WARN', 'git resolution fell back to system binary'],
    ['DEBUG', 'platform store cache opened size_bytes=245760'],
    ['INFO', 'workflow scheduler tick completed pending=0'],
    ['INFO', 'extension registry refreshed plugins=4'],
    ['WARN', 'background task retry scheduled attempt=2'],
    ['INFO', 'health check completed ok=true'],
    ['DEBUG', 'telemetry batch flushed events=12'],
    ['ERROR', 'background task failed reason=timeout session=session-2'],
    ['INFO', 'recovered from transient websocket disconnect'],
    ['DEBUG', 'conversation index compacted rows=184'],
    ['INFO', 'year in review payload prepared year=2026'],
    ['INFO', 'diagnostics snapshot saved kind=health'],
  ];
  const base = Date.now() - 20 * 60 * 1000;
  return levels.map(([level, message], index) => {
    const timestamp = new Date(base + index * 23_000).toISOString();
    return `${timestamp} ${level} ${message}`;
  });
}

function readLogLines(db: DatabaseSync): string[] {
  const seeded = readKv<string[] | null>(db, 'diagnostics:logs', null);
  if (seeded && Array.isArray(seeded) && seeded.length > 0) return seeded;
  const lines = buildSeedLogLines();
  writeKv(db, 'diagnostics:logs', lines);
  return lines;
}

function buildHealth(db: DatabaseSync): HealthCheckResponse {
  const repoRoot = resolveRepoRoot();
  const storage = probeWritable(repoRoot);
  const databasePath = resolveDatabasePath();
  const home = resolve(dataDir(), 'copilot-home');
  ensureDirectory(home);
  return {
    ok: true,
    timestamp: new Date().toISOString(),
    app: {
      name: APP_PRODUCT_NAME,
      version: APP_VERSION,
      commit: 'c5bb098',
      platform: process.platform,
      arch: process.arch,
      build_debug: false,
      exe_path: process.execPath,
    },
    runtime: {
      pid: process.pid,
      uptime_seconds: Math.round(process.uptime()),
      websocket_port: Number(process.env.PORT || 7801),
      log_file: resolve(dataDir(), 'logs', `copilot-${process.pid}.log`),
    },
    auth: {
      status: 'ok',
      message: 'Signed in as @octocat',
      login: 'octocat',
      host: 'github.com',
    },
    copilot: {
      found: true,
      version: '1.0.42',
      source: 'bundled',
      bundled_version: '1.0.42',
      path: resolve(dataDir(), 'runtime', 'github-copilot'),
    },
    env: {
      copilot_home: home,
      copilot_home_exists: existsSync(home),
      copilot_home_foreign_owned: [],
      copilot_cli_path: '',
      path_entries: (process.env.PATH ?? '').split(process.platform === 'win32' ? ';' : ':').filter(Boolean).length,
      effective_path_entries: (process.env.PATH ?? '').split(process.platform === 'win32' ? ';' : ':').filter(Boolean).length,
      path: process.env.PATH ?? '',
      effective_path: process.env.PATH ?? '',
    },
    git: {
      found: true,
      version: 'git version 2.47.1.windows.1',
      path: process.platform === 'win32' ? 'C:\\Program Files\\Git\\cmd\\git.exe' : '/usr/bin/git',
      resolution_source: 'embedded',
      bundled_version: '2.47.1',
      on_process_path: true,
      on_extended_path: true,
      on_live_registry_path: false,
      process_path_entry_count: (process.env.PATH ?? '').split(process.platform === 'win32' ? ';' : ':').filter(Boolean).length,
    },
    gh_cli: {
      found: true,
      version: '2.67.0',
      source: 'bundled',
      bundled_version: '2.67.0',
      path: resolve(dataDir(), 'runtime', 'gh'),
      meets_minimum_version: true,
      minimum_version: '2.40.0',
    },
    repo_storage: {
      repos_root: repoRoot,
      repos_root_exists: storage.exists,
      repos_root_is_dir: storage.isDir,
      repos_root_writable: storage.writable,
      repos_root_writable_error: storage.error,
      repos_root_path_length: repoRoot.length,
      windows_long_path_risk: process.platform === 'win32' && repoRoot.length > 180,
    },
    database: {
      schema_version: 12,
      latest_supported_schema_version: 12,
      path: databasePath,
      startup_index_repair: {
        status: 'noop',
        created: [],
        skipped: [],
        excluded_count: 3,
      },
      schema_diagnostics: {
        complete: true,
        summary: 'All limited schema checks passed',
        findings: [],
        not_verified: [
          'Indexes outside automatic comparison coverage are not verified.',
          'Virtual table definitions are not compared.',
        ],
      },
    },
    websocket_port: Number(process.env.PORT || 7801),
    plugins: { missing: [] },
    telemetry_debug_file: null,
  };
}

function buildLogFiles(db: DatabaseSync): AppLogFileInfo[] {
  const lines = readLogLines(db);
  const estimatedBytes = Buffer.byteLength(lines.join('\n'), 'utf8');
  const current: AppLogFileInfo = {
    pid: process.pid,
    id_kind: 'pid',
    is_current: true,
    path: resolve(dataDir(), 'logs', `copilot-${process.pid}.log`),
    size_bytes: estimatedBytes,
  };
  const previous: AppLogFileInfo = {
    pid: Math.max(1, process.pid - 1),
    id_kind: 'instance',
    is_current: false,
    path: resolve(dataDir(), 'logs', 'copilot-previous.log'),
    size_bytes: Math.max(1024, Math.round(estimatedBytes * 0.6)),
  };
  return [current, previous];
}

function buildProcessSnapshot(): ProcessDiagnosticsSnapshot {
  const totalMemory = os.totalmem();
  const freeMemory = os.freemem();
  const usedMemory = totalMemory - freeMemory;
  const appPid = process.pid;
  const processes: CliProcessRecord[] = [
    {
      role: 'cli',
      cwd: resolveRepoRoot(),
      pid: appPid + 101,
      niceness: 0,
      lifecycleState: 'warm',
      refCount: 1,
      sessionIds: ['session-1'],
      topProcesses: [
        {
          name: 'copilot-cli',
          pid: appPid + 101,
          niceness: 0,
          resourceSummary: { cpuPercent: 1.8, memoryBytes: 86 * 1024 * 1024, virtualMemoryBytes: 184 * 1024 * 1024, treeProcessCount: 2 },
        },
      ],
      resourceSummary: { cpuPercent: 1.8, memoryBytes: 86 * 1024 * 1024, virtualMemoryBytes: 184 * 1024 * 1024, treeProcessCount: 2 },
      configDiscovered: true,
      uptimeMs: 152_000,
    },
    {
      role: 'cli',
      cwd: resolveRepoRoot(),
      pid: appPid + 102,
      niceness: 0,
      lifecycleState: 'warm',
      refCount: 2,
      sessionIds: ['session-2', 'session-3'],
      topProcesses: [
        {
          name: 'copilot-cli',
          pid: appPid + 102,
          niceness: 0,
          resourceSummary: { cpuPercent: 0.9, memoryBytes: 64 * 1024 * 1024, virtualMemoryBytes: 132 * 1024 * 1024, treeProcessCount: 1 },
        },
      ],
      resourceSummary: { cpuPercent: 0.9, memoryBytes: 64 * 1024 * 1024, virtualMemoryBytes: 132 * 1024 * 1024, treeProcessCount: 1 },
      configDiscovered: true,
      uptimeMs: 88_000,
    },
  ];
  const lifecycleEvents: CliLifecycleEvent[] = [
    {
      role: 'cli',
      cwd: resolveRepoRoot(),
      pid: appPid + 101,
      reason: 'session_started',
      startedAt: new Date(Date.now() - 152_000).toISOString(),
      durationMs: 152_000,
    },
    {
      role: 'cli',
      cwd: resolveRepoRoot(),
      pid: appPid + 102,
      reason: 'session_resumed',
      startedAt: new Date(Date.now() - 88_000).toISOString(),
      durationMs: 88_000,
    },
  ];
  return {
    sampledAt: new Date().toISOString(),
    appPid,
    totalCount: processes.length,
    appOwnedProcessCount: processes.length + 1,
    untrackedProcessTrees: [],
    totalAppOwnedCpuPercent: processes.reduce((sum, item) => sum + (item.resourceSummary?.cpuPercent ?? 0), 0),
    totalAppOwnedMemoryBytes: processes.reduce((sum, item) => sum + (item.resourceSummary?.memoryBytes ?? 0), 0) + Math.round(usedMemory * 0.02),
    totalAppOwnedVirtualMemoryBytes: processes.reduce((sum, item) => sum + (item.resourceSummary?.virtualMemoryBytes ?? 0), 0) + 512 * 1024 * 1024,
    totalMemoryBytes: totalMemory,
    usedMemoryBytes: usedMemory,
    totalSwapBytes: totalMemory,
    usedSwapBytes: Math.round(totalMemory * 0.12),
    processCount: Math.max(processes.length, os.cpus().length * 12),
    processes,
    recentCliLifecycleEvents: lifecycleEvents,
    findings: [],
  };
}

function buildPlatformCache(db: DatabaseSync): PlatformCacheDebugInfo {
  const configured = readKv<number | null>(db, 'diagnostics:platform_cache_size', null);
  const sizeBytes = configured ?? 245_760;
  const cleared = readKv<boolean>(db, 'diagnostics:platform_cache_cleared', false);
  return {
    databaseFilePath: resolve(dataDir(), 'platform-store.db'),
    databaseSizeBytes: cleared ? 4096 : sizeBytes,
    queryCount: cleared ? 0 : 128,
    hitCount: cleared ? 0 : 96,
    missCount: cleared ? 0 : 32,
    pendingMutationCount: 0,
    failedMutationCount: 0,
    conflictedMutationCount: 0,
    succeededMutationCount: cleared ? 0 : 41,
    recoveredFromBackup: false,
    unexpectedFreshInstall: false,
    tables: cleared
      ? []
      : [
          { name: 'platform_items', recordCount: 184, sizeBytes: 126_976 },
          { name: 'platform_sync_scopes', recordCount: 3, sizeBytes: 8_192 },
          { name: 'platform_mutations', recordCount: 41, sizeBytes: 16_384 },
        ],
  };
}

function buildPlatformSnapshot(db: DatabaseSync, inspector?: unknown): PlatformDataDiagnosticsSnapshot {
  const clearedAt = readKv<string | null>(db, 'diagnostics:platform_cleared_at', null);
  const seedEvents: PlatformDataEvent[] = [
    {
      id: 'evt-1',
      at: new Date(Date.now() - 4 * 60_000).toISOString(),
      surface: 'home',
      operation: 'pull_request_detail',
      source: 'local',
      tier: 'persistent',
      trigger: 'route_enter',
      result: 'hit',
      latencyMs: 12,
      item: { kind: 'pull_request', owner: 'github-samples', repo: 'task-dashboard', number: 42 },
    },
    {
      id: 'evt-2',
      at: new Date(Date.now() - 3 * 60_000).toISOString(),
      surface: 'quick_open_issues',
      operation: 'issue_summary',
      source: 'network',
      tier: 'network',
      trigger: 'search',
      result: 'miss',
      latencyMs: 184,
      item: { kind: 'issue', owner: 'github-samples', repo: 'pets-workshop', number: 17 },
    },
    {
      id: 'evt-3',
      at: new Date(Date.now() - 2 * 60_000).toISOString(),
      surface: 'my_work_summary',
      operation: 'issue_detail',
      source: 'network_fallback',
      tier: 'mixed',
      trigger: 'background_sync',
      result: 'fallback',
      latencyMs: 240,
      item: { kind: 'issue', owner: 'github-samples', repo: 'copilot-hack', number: 8 },
    },
    {
      id: 'evt-4',
      at: new Date(Date.now() - 90_000).toISOString(),
      surface: 'frontend_detail_cache',
      operation: 'pull_request_detail',
      source: 'local',
      tier: 'memory',
      trigger: 'prefetch',
      result: 'stale_hit',
      latencyMs: 4,
      item: { kind: 'pull_request', owner: 'github-samples', repo: 'agents-in-sdlc', number: 12 },
    },
  ];
  const recentEvents = clearedAt ? seedEvents.filter((event) => event.at > clearedAt) : seedEvents;
  const syncScopes: PlatformSyncScope[] = [
    {
      account: 'octocat',
      repository: 'github-samples/task-dashboard',
      kind: 'pull_request',
      coverage: 'full',
      refresh: 'idle',
      lastSuccessAt: new Date(Date.now() - 5 * 60_000).toISOString(),
    },
    {
      account: 'octocat',
      repository: 'github-samples/pets-workshop',
      kind: 'issue',
      coverage: 'summary',
      refresh: 'scheduled',
      lastSuccessAt: new Date(Date.now() - 12 * 60_000).toISOString(),
    },
  ];
  let itemInspection: PlatformDataItemInspection | null = null;
  if (inspector && typeof inspector === 'object') {
    const record = inspector as Record<string, unknown>;
    const owner = typeof record.owner === 'string' ? record.owner : '';
    const repo = typeof record.repo === 'string' ? record.repo : '';
    const number = typeof record.number === 'number' ? record.number : 0;
    const kind = record.kind === 'pull_request' ? 'pull_request' : 'issue';
    if (owner && repo && number > 0) {
      itemInspection = {
        owner,
        repo,
        number,
        kind,
        summaryExists: true,
        fullDetailExists: kind === 'pull_request',
        lastFetchedAt: new Date(Date.now() - 6 * 60_000).toISOString(),
        lastSuccessAt: new Date(Date.now() - 6 * 60_000).toISOString(),
        status: { source: 'network', coverage: kind === 'pull_request' ? 'full' : 'summary', dataAge: 'fresh', refreshState: 'idle' },
        refreshPending: false,
        live: true,
        unresolvedMutations: [],
        checksCanaryAvailability: kind === 'pull_request' ? 'available' : undefined,
      };
    }
  }
  return {
    sampledAt: new Date().toISOString(),
    overview: {
      platformStoreEnabled: true,
      legacyPlatformCacheEnabled: false,
      capabilities: {
        detailSnapshots: true,
        summaryReads: true,
        backgroundSync: true,
        aliveRefresh: true,
        mutationOutbox: true,
        checksCanaryArming: true,
      },
      checksShadow: {
        runtimeState: 'shadow',
        authorityState: 'shadow',
        evidenceAvailable: true,
        safetySuspensionPending: false,
        sanitationRequired: false,
        recoverySanitized: true,
        outcomeLimit: 100,
        sampledOutcomeCount: 6,
        sampledOutcomes: { matches: 5, mismatches: 0, skipped: 1, fenced: 0, rejected: 0, operationalErrors: 0 },
        categories: [],
      },
      issueShadow: {
        runtimeState: 'shadow',
        authorityState: 'shadow',
        evidenceAvailable: true,
        safetySuspensionPending: false,
        sanitationRequired: false,
        outcomeLimit: 100,
        sampledOutcomeCount: 4,
        sampledOutcomes: { matches: 4, mismatches: 0, excluded: 0, fenced: 0, operationalErrors: 0 },
        categories: [],
      },
      database: {
        available: true,
        filePath: resolve(dataDir(), 'platform-store.db'),
        sizeBytes: 245_760,
        queryCount: 128,
        hitCount: 96,
        missCount: 32,
        recoveredFromBackup: false,
        unexpectedFreshInstall: false,
      },
      mutations: { pending: 0, inFlight: 0, failed: 0, conflicted: 0 },
    },
    syncScopes,
    recentEvents,
    itemInspection,
  };
}

function buildYearInReview(db: DatabaseSync): YearInReviewReview {
  const stored = readKv<YearInReviewReview | null>(db, 'diagnostics:year_in_review', null);
  if (stored) return stored;
  const review: YearInReviewReview = {
    year: YEAR_IN_REVIEW_YEAR,
    sessions: 128,
    days_with_sessions: 42,
    longest_streak: 9,
    repository_count: 5,
    repositories: [
      { name: 'github-samples/task-dashboard', sessions: 52 },
      { name: 'octocat/hello-world', sessions: 31 },
      { name: 'github-samples/copilot-hack', sessions: 24 },
      { name: 'github-samples/agents-in-sdlc', sessions: 14 },
      { name: 'octocat/spoon-knife', sessions: 7 },
    ],
    models: [
      { name: 'Claude Sonnet 4.5', sessions: 61 },
      { name: 'GPT-5.2 Codex', sessions: 37 },
      { name: 'Gemini 3 Pro', sessions: 18 },
      { name: 'Grok 4', sessions: 8 },
      { name: 'MAI Code 1 Flash', sessions: 4 },
    ],
    busiest_day: { name: '2026-10-14', sessions: 11 },
    favorite_hour: { value: 22, tied: false },
    favorite_weekday: { value: 3, tied: false },
    deepest_conversation: { status: 'available', title: 'Ship the dashboard refactor', turns: 26 },
  };
  writeKv(db, 'diagnostics:year_in_review', review);
  return review;
}

function buildProductUpdates(): ProductUpdatesResponse {
  return {
    checkedAt: new Date().toISOString(),
    updates: [
      {
        id: 'year-in-review-2026-v1',
        name: "GitHub App'd",
        title: 'Your 2026 had range',
        description: 'Look back on your year, revisit your favorite models, and share your results.',
        actionLabel: "Get GitHub App'd",
        highlightArtworkSize: 'tall',
      },
      {
        id: 'customize-launch-v1',
        name: 'Customize',
        title: 'Make Copilot yours',
        description: 'Add MCP servers, skills, plugins, and canvases for the way you work.',
        actionLabel: 'Customize',
      },
      {
        id: 'auto-tiers-launch-v1',
        name: 'Auto tiers',
        title: 'New Auto tiers',
        description: 'Steer how Auto balances cost and quality for your task, without switching models manually.',
        actionLabel: 'Switch to Auto',
      },
      {
        id: 'voice-control-intro-v1',
        name: 'Voice control',
        title: 'Control the app by voice',
        description: "Hold Control+Shift+V and say a button's name or a command.",
        actionLabel: 'Try it',
      },
    ],
  };
}

function buildGithubNetworkDebug(db: DatabaseSync): Record<string, unknown> {
  return readKv(db, 'diagnostics:github_network', {
    mode: 'normal',
    proxy: null,
    requestCount: 24,
    errorCount: 0,
    recentErrors: [] as string[],
  });
}

function buildResourceSubscriptionDebug(): Record<string, unknown> {
  return {
    activeSubscriptionCount: 0,
    byResourceType: [],
    byPriority: [],
    subscriptions: [],
    subscriptionsTruncated: false,
  };
}

function buildWorkspaceChangesDebug(): Record<string, unknown> {
  return {
    totalSubscribedCount: 0,
    branchSubscribedCount: 0,
    uncommittedSubscribedCount: 0,
    allChangesSubscribedCount: 0,
    lastCommitSubscribedCount: 0,
    conflictsSubscribedCount: 0,
    branchSubscribedWorkspaceIds: [],
    branchSubscribedWorkspaceIdsTruncated: false,
    recentRefreshes: [],
    recentRefreshesTruncated: false,
  };
}

function buildSessionChannelDebug(): Record<string, unknown> {
  return { activeSubscriptionCount: 0, pendingSubscriptionCount: 0, acks: { inFlightCount: 0, maxDurationMs: 0 } };
}

function buildDatabaseVersionDebug(db: DatabaseSync): Record<string, unknown> {
  const health = buildHealth(db);
  return {
    schemaVersion: health.database.schema_version,
    latestSupportedSchemaVersion: health.database.latest_supported_schema_version,
    path: health.database.path,
  };
}

export function registerCommands(registry: CommandRegistry, { db, broadcast }: DiagnosticsDeps): void {
  const sendSnapshot = (ctx: CommandContext, snapshot: PlatformDataDiagnosticsSnapshot, params: Record<string, unknown>) => {
    const requestId = typeof params.request_id === 'string' ? params.request_id : undefined;
    broadcast({ type: 'platform_data_diagnostics', snapshot, ...(requestId ? { request_id: requestId } : {}) });
    return snapshot;
  };

  registry.register(DIAGNOSTICS_COMMANDS.getHealthcheck, () => buildHealth(db));
  registry.register(DIAGNOSTICS_COMMANDS.diagnosticsHealth, () => buildHealth(db));
  registry.register(DIAGNOSTICS_COMMANDS.diagnosticsReport, () => {
    const health = buildHealth(db);
    const lines = [
      'GitHub Copilot — Health Check',
      `✓ Copilot Runtime: ${health.copilot.version ?? 'Unknown version'}`,
      `✓ GitHub auth: ${health.auth.message}`,
      `✓ Git: ${health.git.version ?? 'Unknown version'}`,
      `✓ Storage: ${health.repo_storage.repos_root_writable ? 'Writable' : 'Not writable'}`,
    ];
    return { text: lines.join('\n'), health };
  });

  registry.register(DIAGNOSTICS_COMMANDS.getAppLogs, (params) => {
    const lines = readLogLines(db);
    const wantedPid = typeof params.pid === 'number' ? params.pid : undefined;
    const limit = typeof params.lines === 'number' && params.lines > 0 ? Math.min(params.lines, 2000) : 200;
    if (wantedPid !== undefined && wantedPid !== process.pid && wantedPid !== process.pid - 1) return [];
    return lines.slice(-limit);
  });

  registry.register(DIAGNOSTICS_COMMANDS.getLogFiles, () => buildLogFiles(db));

  registry.register(DIAGNOSTICS_COMMANDS.exportDiagnosticsZip, (params) => {
    const diagnosticsText = typeof params.diagnostics_text === 'string' ? params.diagnostics_text : '';
    const exportsDir = resolve(dataDir(), 'exports');
    ensureDirectory(exportsDir);
    const destination = resolve(exportsDir, `copilot-diagnostics-${safeFileStamp()}.txt`);
    try {
      writeFileSync(destination, diagnosticsText, 'utf8');
    } catch (err) {
      throw commandError(err instanceof Error ? err.message : String(err), 'export_failed');
    }
    return { path: destination };
  });

  registry.register(DIAGNOSTICS_COMMANDS.shareDiagnosticsGist, (params) => {
    const diagnosticsText = typeof params.diagnostics_text === 'string' ? params.diagnostics_text : '';
    const gistId = readKv<string | null>(db, 'diagnostics:gist_url', null) ?? `https://gist.github.com/octocat/${Buffer.from(diagnosticsText).toString('hex').slice(0, 12)}`;
    writeKv(db, 'diagnostics:gist_url', gistId);
    return { url: gistId };
  });

  registry.register(DIAGNOSTICS_COMMANDS.saveDiagnosticsSnapshot, (params) => {
    const kind = typeof params.kind === 'string' && /^[a-z0-9_-]+$/i.test(params.kind) ? params.kind : 'snapshot';
    const contents = typeof params.contents === 'string' ? params.contents : JSON.stringify(params.contents ?? null, null, 2);
    const snapshotsDir = resolve(dataDir(), 'snapshots');
    ensureDirectory(snapshotsDir);
    const destination = resolve(snapshotsDir, `${kind}-${safeFileStamp()}.json`);
    try {
      writeFileSync(destination, contents, 'utf8');
    } catch (err) {
      throw commandError(err instanceof Error ? err.message : String(err), 'save_failed');
    }
    return { path: destination };
  });

  registry.register(DIAGNOSTICS_COMMANDS.getCliProcessDebug, (params) => {
    const snapshot = buildProcessSnapshot();
    if (params.include_platform_cache === true) snapshot.platformCache = buildPlatformCache(db);
    broadcast({ type: 'cli_process_debug', snapshot, include_platform_cache: params.include_platform_cache === true });
    return snapshot;
  });

  registry.register(DIAGNOSTICS_COMMANDS.clearPlatformCacheDebug, () => {
    writeKv(db, 'diagnostics:platform_cache_cleared', true);
    writeKv(db, 'diagnostics:platform_cache_size', 4096);
    return { cleared: true };
  });

  registry.register(DIAGNOSTICS_COMMANDS.getGithubNetworkDebug, () => buildGithubNetworkDebug(db));
  registry.register(DIAGNOSTICS_COMMANDS.clearGithubNetworkDebug, () => {
    writeKv(db, 'diagnostics:github_network', {
      mode: 'normal',
      proxy: null,
      requestCount: 0,
      errorCount: 0,
      recentErrors: [],
    });
    return { cleared: true };
  });
  registry.register(DIAGNOSTICS_COMMANDS.getResourceSubscriptionDebug, () => buildResourceSubscriptionDebug());
  registry.register(DIAGNOSTICS_COMMANDS.getWorkspaceChangesDebug, () => buildWorkspaceChangesDebug());
  registry.register(DIAGNOSTICS_COMMANDS.getSessionChannelDebug, () => buildSessionChannelDebug());
  registry.register(DIAGNOSTICS_COMMANDS.getDatabaseVersionDebug, () => buildDatabaseVersionDebug(db));

  registry.register(DIAGNOSTICS_COMMANDS.getPlatformDataDiagnostics, (params, ctx) => {
    const snapshot = buildPlatformSnapshot(db, params.inspector);
    return sendSnapshot(ctx, snapshot, params);
  });

  registry.register(DIAGNOSTICS_COMMANDS.clearPlatformDataDiagnostics, (params, ctx) => {
    writeKv(db, 'diagnostics:platform_cleared_at', new Date().toISOString());
    const snapshot = buildPlatformSnapshot(db, params.inspector);
    snapshot.recentEvents = [];
    return sendSnapshot(ctx, snapshot, params);
  });

  registry.register(DIAGNOSTICS_COMMANDS.armPlatformChecksCanary, (params, ctx) => {
    const snapshot = buildPlatformSnapshot(db, params.inspector);
    if (snapshot.itemInspection) {
      snapshot.itemInspection.checksCanary = {
        owner: snapshot.itemInspection.owner,
        repo: snapshot.itemInspection.repo,
        number: snapshot.itemInspection.number,
        kind: 'pull_request',
        state: 'requested',
        outcome: null,
        reason: null,
        evidenceEligible: false,
        requestedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
      };
    }
    return sendSnapshot(ctx, snapshot, params);
  });

  registry.register(DIAGNOSTICS_COMMANDS.getYearInReview, (params) => {
    if (params.year !== undefined && Number(params.year) !== YEAR_IN_REVIEW_YEAR) {
      return {
        ...buildYearInReview(db),
        year: Number(params.year),
        sessions: 0,
        days_with_sessions: 0,
        longest_streak: 0,
        repository_count: 0,
        repositories: [],
        models: [],
        busiest_day: null,
        favorite_hour: null,
        favorite_weekday: null,
        deepest_conversation: { status: 'unavailable', title: null, turns: 0 },
      } satisfies YearInReviewReview;
    }
    return buildYearInReview(db);
  });
  registry.register(DIAGNOSTICS_COMMANDS.yearInReviewAlias, () => buildYearInReview(db));
  registry.register(DIAGNOSTICS_COMMANDS.productUpdates, () => buildProductUpdates());
  registry.register(DIAGNOSTICS_COMMANDS.updatesCheck, () => buildProductUpdates());
}
