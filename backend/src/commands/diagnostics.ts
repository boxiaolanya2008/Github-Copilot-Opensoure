import { spawnSync } from 'node:child_process';
import { accessSync, appendFileSync, constants, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DatabaseSync } from 'node:sqlite';
import {
  APP_PRODUCT_NAME,
  APP_VERSION,
  DIAGNOSTICS_COMMANDS,
  YEAR_IN_REVIEW_YEAR,
  type AppLogFileInfo,
  type CliProcessRecord,
  type HealthAuthInfo,
  type HealthCheckResponse,
  type HealthDatabaseInfo,
  type HealthGitInfo,
  type HealthToolInfo,
  type PlatformCacheDebugInfo,
  type PlatformDataDiagnosticsSnapshot,
  type PlatformDataEvent,
  type ProcessDiagnosticsSnapshot,
  type ProductUpdateCampaign,
  type ProductUpdatesResponse,
  type UpdatesCheckResponse,
  type YearInReviewGithubStats,
  type YearInReviewNamedCount,
  type YearInReviewReview,
  type YearInReviewDeepestConversation,
} from '../../../shared/src/domain/diagnostics';
import { SESSION_COLLECTION } from '../../../shared/src/domain/sessions';
import { WORKSPACE_COLLECTION } from '../../../shared/src/domain/workspaces';
import { listRecords, readKv, writeKv } from '../db';
import { getActiveStoredAccount, loadStoredAccounts } from '../github/auth';
import { getActiveAccountToken, getGithubClient } from '../github/client';
import { listModelProviders } from '../llm';
import type { CommandContext, CommandRegistry } from '../registry';

interface DiagnosticsDeps {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
  connectionCount?: () => number;
}

const SCHEMA_VERSION = 1;
const LOG_RING_LIMIT = 2000;
const MIN_GH_VERSION = '2.40.0';
const STARTED_AT = new Date().toISOString();
const MESSAGE_COLLECTIONS = ['messages', 'session_messages'] as const;

const logRing: string[] = [];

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

function currentLogFile(): string {
  return resolve(dataDir(), 'logs', `backend-${process.pid}.log`);
}

type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';

function appendLog(level: LogLevel, message: string): void {
  const line = `${new Date().toISOString()} ${level} ${message}`;
  logRing.push(line);
  if (logRing.length > LOG_RING_LIMIT) logRing.splice(0, logRing.length - LOG_RING_LIMIT);
  try {
    const file = currentLogFile();
    ensureDirectory(dirname(file));
    appendFileSync(file, `${line}\n`, 'utf8');
  } catch {
    // Log file writes are best effort; the in-memory ring still holds the line.
  }
}

function readLogLines(): string[] {
  try {
    const file = currentLogFile();
    if (existsSync(file)) {
      const text = readFileSync(file, 'utf8');
      const lines = text.split(/\r?\n/).filter((line) => line.length > 0);
      return lines.slice(-LOG_RING_LIMIT);
    }
  } catch {
    // Fall back to the in-memory ring below.
  }
  return [...logRing];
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
  if (configured === ':memory:') return ':memory:';
  if (configured && configured.trim().length > 0) return resolve(configured);
  return resolve(dataDir(), 'app.db');
}

function resolveRepoRoot(): string {
  const root = resolve(dataDir(), 'repos');
  ensureDirectory(root);
  return root;
}

interface ProbeResult {
  ok: boolean;
  stdout: string;
  stderr: string;
  error?: string;
}

function runProbe(command: string, args: string[]): ProbeResult {
  try {
    const options = { encoding: 'utf8' as const, timeout: 4000, windowsHide: true };
    const result =
      process.platform === 'win32'
        ? spawnSync(`${command} ${args.join(' ')}`, { ...options, shell: true })
        : spawnSync(command, args, options);
    if (result.error) return { ok: false, stdout: '', stderr: '', error: result.error.message };
    return { ok: result.status === 0, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
  } catch (err) {
    return { ok: false, stdout: '', stderr: '', error: err instanceof Error ? err.message : String(err) };
  }
}

function firstLine(text: string): string {
  return (
    text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? ''
  );
}

function resolveExecutable(command: string): string | undefined {
  const finder = process.platform === 'win32' ? 'where' : 'which';
  const result = runProbe(finder, [command]);
  if (!result.ok) return undefined;
  return firstLine(result.stdout) || undefined;
}

function probeTool(command: string, versionArgs: string[], parseVersion: (line: string) => string | undefined): HealthToolInfo {
  const executablePath = resolveExecutable(command);
  const result = runProbe(command, versionArgs);
  if (!result.ok) {
    const reason = executablePath
      ? result.error || firstLine(result.stderr) || `${command} --version failed.`
      : `'${command}' is not available on PATH.`;
    return {
      found: false,
      ...(executablePath ? { path: executablePath } : {}),
      version_error: reason,
    };
  }
  const line = firstLine(result.stdout);
  const version = parseVersion(line) ?? line;
  return {
    found: true,
    ...(version ? { version } : { version_error: 'Unable to determine version' }),
    ...(executablePath ? { path: executablePath } : {}),
  };
}

function parseSemver(value: string): [number, number, number] {
  const match = /(\d+)\.(\d+)\.(\d+)/.exec(value);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : [0, 0, 0];
}

function compareSemver(left: string, right: string): number {
  const a = parseSemver(left);
  const b = parseSemver(right);
  for (let index = 0; index < 3; index += 1) {
    if (a[index] !== b[index]) return a[index] - b[index];
  }
  return 0;
}

function inspectDatabase(db: DatabaseSync): HealthDatabaseInfo {
  const databasePath = resolveDatabasePath();
  const fallback: HealthDatabaseInfo = {
    schema_version: null,
    latest_supported_schema_version: SCHEMA_VERSION,
    path: databasePath,
    startup_index_repair: { status: 'noop', created: [], skipped: [], excluded_count: 0 },
    schema_diagnostics: {
      complete: false,
      summary: 'Unable to inspect database',
      findings: [],
      not_verified: [],
    },
  };
  try {
    db.prepare('SELECT 1').get();
    const journalRow = db.prepare('PRAGMA journal_mode').get() as { journal_mode?: string } | undefined;
    const tableRows = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all() as Array<{ name: string }>;
    const tables = tableRows.map(({ name }) => {
      const escaped = name.replace(/"/g, '""');
      const row = db.prepare(`SELECT COUNT(*) AS count FROM "${escaped}"`).get() as { count: number };
      return { name, rows: Number(row.count) };
    });
    const tableNames = new Set(tables.map((table) => table.name));
    const findings: string[] = [];
    if (!tableNames.has('kv')) findings.push('Missing required table: kv');
    if (!tableNames.has('records')) findings.push('Missing required table: records');
    const sizeBytes =
      databasePath !== ':memory:' && existsSync(databasePath) ? statSync(databasePath).size : undefined;
    const schemaOk = findings.length === 0;
    return {
      schema_version: schemaOk ? SCHEMA_VERSION : null,
      latest_supported_schema_version: SCHEMA_VERSION,
      path: databasePath,
      ...(journalRow?.journal_mode ? { journal_mode: journalRow.journal_mode } : {}),
      ...(sizeBytes !== undefined ? { size_bytes: sizeBytes } : {}),
      tables,
      status: schemaOk ? 'ok' : 'error',
      startup_index_repair: { status: 'noop', created: [], skipped: [], excluded_count: 0 },
      schema_diagnostics: {
        complete: true,
        summary: schemaOk ? 'Schema is up to date' : 'Schema issues found',
        findings,
        not_verified: ['Indexes and SQLite internal tables are not compared.'],
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ...fallback,
      status: 'error',
      error: message,
      schema_version_error: message,
      schema_diagnostics: {
        complete: false,
        summary: 'Unable to inspect database',
        error: message,
        findings: [],
        not_verified: [],
      },
    };
  }
}

function buildHealth(db: DatabaseSync, connectionCount?: () => number): HealthCheckResponse {
  const repoRoot = resolveRepoRoot();
  const storage = probeWritable(repoRoot);
  const pathDelimiter = process.platform === 'win32' ? ';' : ':';
  const pathValue = process.env.PATH ?? process.env.Path ?? '';
  const pathEntries = pathValue.split(pathDelimiter).filter(Boolean);
  const copilotHome = process.env.COPILOT_HOME ? resolve(process.env.COPILOT_HOME) : join(os.homedir(), '.copilot');
  const copilotHomeExists = existsSync(copilotHome);

  const gitProbe = probeTool('git', ['--version'], (line) => /^git version\s+(.+)$/i.exec(line)?.[1]);
  const ghProbe = probeTool('gh', ['--version'], (line) => /gh version\s+([0-9][^\s]*)/i.exec(line)?.[1]);
  const copilotProbe = probeTool('copilot', ['--version'], (line) => /(\d+\.\d+\.\d+[^\s]*)/.exec(line)?.[0] ?? line);

  const accounts = loadStoredAccounts(db);
  const activeAccount = getActiveStoredAccount(db);
  const providers = listModelProviders(db);
  const enabledProviders = providers.filter((provider) => provider.enabled);
  const providersWithKey = enabledProviders.filter((provider) => provider.apiKey.trim().length > 0);
  const database = inspectDatabase(db);
  const port = Number(process.env.PORT || 7801);
  const memory = process.memoryUsage();

  const auth: HealthAuthInfo =
    activeAccount && activeAccount.token.trim().length > 0
      ? {
          status: 'ok',
          message: `Signed in as @${activeAccount.login}`,
          login: activeAccount.login,
          host: activeAccount.host,
        }
      : {
          status: 'missing',
          message: 'Not signed in to GitHub. Sign in to connect your GitHub account.',
        };

  const git: HealthGitInfo = {
    found: gitProbe.found,
    ...(gitProbe.version ? { version: gitProbe.version } : {}),
    ...(gitProbe.version_error ? { version_error: gitProbe.version_error } : {}),
    ...(gitProbe.path ? { path: gitProbe.path } : {}),
    ...(gitProbe.found ? { source: 'process_path', resolution_source: 'process_path' } : {}),
    on_process_path: gitProbe.found,
    on_extended_path: gitProbe.found,
    on_live_registry_path: false,
    process_path_entry_count: pathEntries.length,
  };

  const ghCli: HealthCheckResponse['gh_cli'] = {
    found: ghProbe.found,
    ...(ghProbe.version ? { version: ghProbe.version } : {}),
    ...(ghProbe.version_error ? { version_error: ghProbe.version_error } : {}),
    ...(ghProbe.path ? { path: ghProbe.path } : {}),
    ...(ghProbe.found ? { source: 'process_path' } : {}),
    meets_minimum_version:
      ghProbe.found && ghProbe.version ? compareSemver(ghProbe.version, MIN_GH_VERSION) >= 0 : false,
    minimum_version: MIN_GH_VERSION,
  };

  const ok = storage.writable && database.status === 'ok';

  return {
    ok,
    timestamp: new Date().toISOString(),
    app: {
      name: APP_PRODUCT_NAME,
      version: APP_VERSION,
      platform: process.platform,
      arch: process.arch,
      build_debug: process.env.NODE_ENV !== 'production',
      exe_path: process.execPath,
    },
    runtime: {
      pid: process.pid,
      uptime_seconds: Math.round(process.uptime()),
      websocket_port: port,
      log_file: currentLogFile(),
      node_version: process.version,
      ...(connectionCount !== undefined ? { websocket_connections: connectionCount() } : {}),
      memory_rss_bytes: memory.rss,
      memory_total_bytes: os.totalmem(),
      started_at: STARTED_AT,
    },
    auth,
    copilot: {
      found: copilotProbe.found,
      ...(copilotProbe.version ? { version: copilotProbe.version } : {}),
      ...(copilotProbe.version_error ? { version_error: copilotProbe.version_error } : {}),
      ...(copilotProbe.path ? { path: copilotProbe.path } : {}),
      ...(copilotProbe.found ? { source: 'process_path' } : {}),
    },
    env: {
      copilot_home: copilotHome,
      copilot_home_exists: copilotHomeExists,
      copilot_home_foreign_owned: [],
      copilot_cli_path: process.env.COPILOT_CLI_PATH ?? '',
      path_entries: pathEntries.length,
      effective_path_entries: pathEntries.length,
      path: pathValue,
      effective_path: pathValue,
    },
    git,
    gh_cli: ghCli,
    repo_storage: {
      repos_root: repoRoot,
      repos_root_exists: storage.exists,
      repos_root_is_dir: storage.isDir,
      repos_root_writable: storage.writable,
      repos_root_writable_error: storage.error,
      repos_root_path_length: repoRoot.length,
      windows_long_path_risk: process.platform === 'win32' && repoRoot.length > 180,
    },
    database,
    websocket_port: port,
    plugins: { missing: [] },
    telemetry_debug_file: null,
    providers: {
      total: providers.length,
      enabled: enabledProviders.length,
      with_api_key: providersWithKey.length,
    },
    github: {
      signed_in: Boolean(activeAccount && activeAccount.token.trim().length > 0),
      ...(activeAccount ? { login: activeAccount.login, host: activeAccount.host } : {}),
      account_count: accounts.length,
    },
  };
}

function buildLogFiles(): AppLogFileInfo[] {
  const file = currentLogFile();
  let size = 0;
  try {
    if (existsSync(file)) size = statSync(file).size;
  } catch {
    size = 0;
  }
  return [
    {
      pid: process.pid,
      id_kind: 'pid',
      is_current: true,
      path: file,
      size_bytes: size,
    },
  ];
}

function systemProcessCount(): number {
  const isWindows = process.platform === 'win32';
  const result = runProbe(isWindows ? 'tasklist' : 'ps', isWindows ? ['/NH', '/FO', 'CSV'] : ['-e', '-o', 'pid=']);
  if (!result.ok) return 0;
  return result.stdout.split(/\r?\n/).filter((line) => line.trim().length > 0).length;
}

function buildProcessSnapshot(): ProcessDiagnosticsSnapshot {
  const totalMemory = os.totalmem();
  const freeMemory = os.freemem();
  const usedMemory = totalMemory - freeMemory;
  const memory = process.memoryUsage();
  const cpu = process.cpuUsage();
  const uptimeSeconds = Math.max(1, process.uptime());
  const cpuPercent = Math.min(100, (cpu.user + cpu.system) / 1_000_000 / uptimeSeconds * 100);
  const virtualMemoryBytes = memory.rss + memory.external;
  const resourceSummary = {
    cpuPercent: Number(cpuPercent.toFixed(2)),
    memoryBytes: memory.rss,
    virtualMemoryBytes,
    treeProcessCount: 1,
  };
  const processes: CliProcessRecord[] = [];
  const findings: string[] = [];
  if (totalMemory > 0 && usedMemory / totalMemory > 0.9) {
    findings.push('System memory usage is above 90%.');
  }
  return {
    sampledAt: new Date().toISOString(),
    appPid: process.pid,
    totalCount: processes.length,
    appOwnedProcessCount: 1,
    untrackedProcessTrees: [],
    totalAppOwnedCpuPercent: resourceSummary.cpuPercent,
    totalAppOwnedMemoryBytes: resourceSummary.memoryBytes,
    totalAppOwnedVirtualMemoryBytes: virtualMemoryBytes,
    totalMemoryBytes: totalMemory,
    usedMemoryBytes: usedMemory,
    totalSwapBytes: 0,
    usedSwapBytes: 0,
    processCount: systemProcessCount(),
    processes,
    recentCliLifecycleEvents: [],
    findings,
  };
}

function buildPlatformCache(): PlatformCacheDebugInfo {
  const filePath = resolve(dataDir(), 'platform-store.db');
  let sizeBytes = 0;
  try {
    if (existsSync(filePath)) sizeBytes = statSync(filePath).size;
  } catch {
    sizeBytes = 0;
  }
  return {
    databaseFilePath: filePath,
    databaseSizeBytes: sizeBytes,
    ...(existsSync(filePath) ? {} : { error: 'Platform store is not enabled in this build.' }),
    queryCount: 0,
    hitCount: 0,
    missCount: 0,
    pendingMutationCount: 0,
    failedMutationCount: 0,
    conflictedMutationCount: 0,
    succeededMutationCount: 0,
    recoveredFromBackup: false,
    unexpectedFreshInstall: false,
    tables: [],
  };
}

function buildPlatformSnapshot(_db: DatabaseSync, _inspector?: unknown): PlatformDataDiagnosticsSnapshot {
  const filePath = resolve(dataDir(), 'platform-store.db');
  return {
    sampledAt: new Date().toISOString(),
    overview: {
      platformStoreEnabled: false,
      legacyPlatformCacheEnabled: false,
      capabilities: {
        detailSnapshots: false,
        summaryReads: false,
        backgroundSync: false,
        aliveRefresh: false,
        mutationOutbox: false,
        checksCanaryArming: false,
      },
      checksShadow: {
        runtimeState: 'disabled',
        authorityState: 'disabled',
        evidenceAvailable: false,
        safetySuspensionPending: false,
        sanitationRequired: false,
        recoverySanitized: false,
        outcomeLimit: 0,
        sampledOutcomeCount: 0,
        sampledOutcomes: { matches: 0, mismatches: 0, skipped: 0, fenced: 0, rejected: 0, operationalErrors: 0 },
        categories: [],
      },
      issueShadow: {
        runtimeState: 'disabled',
        authorityState: 'disabled',
        evidenceAvailable: false,
        safetySuspensionPending: false,
        sanitationRequired: false,
        outcomeLimit: 0,
        sampledOutcomeCount: 0,
        sampledOutcomes: { matches: 0, mismatches: 0, excluded: 0, fenced: 0, operationalErrors: 0 },
        categories: [],
      },
      database: {
        available: false,
        filePath,
        sizeBytes: 0,
        queryCount: 0,
        hitCount: 0,
        missCount: 0,
        recoveredFromBackup: false,
        unexpectedFreshInstall: false,
      },
      mutations: { pending: 0, inFlight: 0, failed: 0, conflicted: 0 },
    },
    syncScopes: [],
    recentEvents: [] as PlatformDataEvent[],
    itemInspection: null,
  };
}

function recordYear(value: unknown): number | null {
  if (typeof value !== 'string' || value.length < 4) return null;
  const year = Number(value.slice(0, 4));
  return Number.isInteger(year) ? year : null;
}

function localDateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function dayOrdinal(key: string): number {
  const [year, month, day] = key.split('-').map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

function longestStreak(dayKeys: string[]): number {
  if (dayKeys.length === 0) return 0;
  const ordinals = [...new Set(dayKeys.map(dayOrdinal))].sort((a, b) => a - b);
  let best = 1;
  let current = 1;
  for (let index = 1; index < ordinals.length; index += 1) {
    if (ordinals[index] - ordinals[index - 1] === 1) {
      current += 1;
      best = Math.max(best, current);
    } else {
      current = 1;
    }
  }
  return best;
}

function topEntry(counts: Map<string | number, number>): { key: string | number; count: number; tied: boolean } | null {
  let bestKey: string | number | null = null;
  let bestCount = 0;
  let tied = false;
  for (const [key, count] of counts) {
    if (count > bestCount) {
      bestKey = key;
      bestCount = count;
      tied = false;
    } else if (count === bestCount && count > 0) {
      tied = true;
    }
  }
  if (bestKey === null) return null;
  return { key: bestKey, count: bestCount, tied };
}

function normalizeNamedCounts(counts: Map<string, number>): YearInReviewNamedCount[] {
  return [...counts.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .map(([name, sessions]) => ({ name, sessions }));
}

function normalizeModelCounts(counts: Map<string, number>): YearInReviewNamedCount[] {
  return [...counts.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .map(([modelId, sessions]) => ({ name: modelId, modelId, sessions }));
}

async function fetchGithubYearStats(db: DatabaseSync, year: number): Promise<YearInReviewGithubStats> {
  const account = getActiveStoredAccount(db);
  if (!account || account.token.trim().length === 0) {
    return {
      status: 'signed_out',
      pull_requests: 0,
      issues: 0,
      commits: 0,
      message: 'Sign in to GitHub to include pull request, issue, and commit counts.',
    };
  }
  const client = getGithubClient({ db });
  const login = account.login;
  const range = `${year}-01-01..${year}-12-31`;
  try {
    const [pulls, issues, commits] = await Promise.all([
      client.request<{ total_count?: number }>({
        path: '/search/issues',
        query: { q: `author:${login} type:pr created:${range}`, per_page: 1 },
        host: account.host,
      }),
      client.request<{ total_count?: number }>({
        path: '/search/issues',
        query: { q: `author:${login} type:issue created:${range}`, per_page: 1 },
        host: account.host,
      }),
      client.request<{ total_count?: number }>({
        path: '/search/commits',
        query: { q: `author:${login} author-date:${range}`, per_page: 1 },
        host: account.host,
      }),
    ]);
    return {
      status: 'ok',
      login,
      pull_requests: Number(pulls.data?.total_count ?? 0),
      issues: Number(issues.data?.total_count ?? 0),
      commits: Number(commits.data?.total_count ?? 0),
    };
  } catch (err) {
    return {
      status: 'error',
      login,
      pull_requests: 0,
      issues: 0,
      commits: 0,
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

async function buildYearInReview(db: DatabaseSync, year: number): Promise<YearInReviewReview> {
  const sessions = listRecords<Record<string, unknown>>(db, SESSION_COLLECTION).filter(
    (record) => typeof record.id === 'string' && recordYear(record.createdAt) === year,
  );
  const yearSessionIds = new Set(sessions.map((session) => session.id as string));
  const workspaces = listRecords<Record<string, unknown>>(db, WORKSPACE_COLLECTION);
  const workspaceRepos = new Map<string, string>();
  for (const workspace of workspaces) {
    if (typeof workspace.id !== 'string') continue;
    const repoFullName = typeof workspace.repositoryFullName === 'string' && workspace.repositoryFullName ? workspace.repositoryFullName : undefined;
    if (repoFullName) workspaceRepos.set(workspace.id, repoFullName);
  }

  const dayCounts = new Map<string, number>();
  const hourCounts = new Map<number, number>();
  const weekdayCounts = new Map<number, number>();
  const repoCounts = new Map<string, number>();
  const modelCounts = new Map<string, number>();

  for (const session of sessions) {
    const createdAt = typeof session.createdAt === 'string' ? new Date(session.createdAt) : new Date(NaN);
    if (!Number.isNaN(createdAt.getTime())) {
      const key = localDateKey(createdAt);
      dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
      hourCounts.set(createdAt.getHours(), (hourCounts.get(createdAt.getHours()) ?? 0) + 1);
      weekdayCounts.set(createdAt.getDay(), (weekdayCounts.get(createdAt.getDay()) ?? 0) + 1);
    }
    const workspaceId = typeof session.workspaceId === 'string' ? session.workspaceId : undefined;
    const repository =
      (workspaceId ? workspaceRepos.get(workspaceId) : undefined) ??
      (typeof session.repositoryId === 'string' && session.repositoryId ? session.repositoryId : undefined) ??
      (typeof session.cwd === 'string' && session.cwd ? basename(session.cwd) : undefined);
    if (repository) repoCounts.set(repository, (repoCounts.get(repository) ?? 0) + 1);
    const rawModel =
      typeof session.modelId === 'string' && session.modelId
        ? session.modelId
        : typeof session.model === 'string' && session.model
          ? session.model
          : undefined;
    const model = rawModel?.includes('::') ? rawModel.split('::').pop() : rawModel;
    if (model) modelCounts.set(model, (modelCounts.get(model) ?? 0) + 1);
  }

  const seenMessageIds = new Set<string>();
  const messagesBySession = new Map<string, number>();
  let messageCount = 0;
  for (const collection of MESSAGE_COLLECTIONS) {
    for (const raw of listRecords<Record<string, unknown>>(db, collection)) {
      const id = typeof raw.id === 'string' ? raw.id : undefined;
      const sessionId = typeof raw.sessionId === 'string' ? raw.sessionId : typeof raw.session_id === 'string' ? raw.session_id : undefined;
      if (id) {
        const dedupeKey = `${collection}:${id}`;
        if (seenMessageIds.has(dedupeKey)) continue;
        seenMessageIds.add(dedupeKey);
      }
      const createdAt = typeof raw.createdAt === 'string' ? raw.createdAt : typeof raw.created_at === 'string' ? raw.created_at : undefined;
      const inYear = recordYear(createdAt) === year || (sessionId !== undefined && yearSessionIds.has(sessionId));
      if (!inYear) continue;
      messageCount += 1;
      if (sessionId) messagesBySession.set(sessionId, (messagesBySession.get(sessionId) ?? 0) + 1);
    }
  }

  const workspaceCount = workspaces.filter((workspace) => {
    const createdYear = recordYear(workspace.createdAt);
    const updatedYear = recordYear(workspace.updatedAt);
    return createdYear === year || updatedYear === year;
  }).length;

  const dayDays = [...dayCounts.keys()];
  const busiestDayEntry = [...dayCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  const favoriteHour = topEntry(hourCounts);
  const favoriteWeekday = topEntry(weekdayCounts);

  let deepest: YearInReviewDeepestConversation = { status: 'unavailable', title: null, turns: 0 };
  const deepestEntry = [...messagesBySession.entries()].filter(([sessionId]) => yearSessionIds.has(sessionId)).sort((a, b) => b[1] - a[1])[0];
  if (deepestEntry) {
    const session = sessions.find((item) => item.id === deepestEntry[0]);
    const titleRaw =
      (session && typeof session.title === 'string' && session.title.trim()) ||
      (session && typeof session.promptDerivedTitle === 'string' && session.promptDerivedTitle.trim()) ||
      '';
    deepest = {
      status: 'available',
      title: titleRaw || null,
      turns: deepestEntry[1],
    };
  }

  const github = await fetchGithubYearStats(db, year);
  const repositories = normalizeNamedCounts(repoCounts);

  return {
    year,
    sessions: sessions.length,
    message_count: messageCount,
    workspace_count: workspaceCount,
    days_with_sessions: dayDays.length,
    longest_streak: longestStreak(dayDays),
    repository_count: repositories.length,
    repositories,
    models: normalizeModelCounts(modelCounts),
    busiest_day: busiestDayEntry ? { name: busiestDayEntry[0], sessions: busiestDayEntry[1] } : null,
    favorite_hour: favoriteHour ? { value: Number(favoriteHour.key), tied: favoriteHour.tied } : null,
    favorite_weekday: favoriteWeekday ? { value: Number(favoriteWeekday.key), tied: favoriteWeekday.tied } : null,
    deepest_conversation: deepest,
    github,
  };
}

function buildProductUpdates(): ProductUpdatesResponse {
  return {
    checkedAt: new Date().toISOString(),
    updates: [],
    appVersion: APP_VERSION,
    notice: 'No product announcements are available from this build. Check for releases with a configured GitHub repository.',
  };
}

function resolveReleasesRepo(db: DatabaseSync): string | null {
  const pattern = /^[\w.-]+\/[\w.-]+$/;
  const fromEnv = process.env.GITHUB_RELEASES_REPO?.trim();
  if (fromEnv && pattern.test(fromEnv)) return fromEnv;
  const settings = readKv<Record<string, unknown> | null>(db, 'settings:values', null);
  if (settings && typeof settings === 'object' && !Array.isArray(settings)) {
    for (const key of ['github.releasesRepo', 'updates.repo', 'github.releases_repo']) {
      const value = settings[key];
      if (typeof value === 'string' && pattern.test(value.trim())) return value.trim();
    }
  }
  return null;
}

interface GithubReleasePayload {
  tag_name?: string;
  name?: string;
  body?: string;
  html_url?: string;
  published_at?: string;
  draft?: boolean;
  prerelease?: boolean;
}

async function checkUpdates(db: DatabaseSync): Promise<UpdatesCheckResponse> {
  const checkedAt = new Date().toISOString();
  const repo = resolveReleasesRepo(db);
  if (!repo) {
    return {
      checkedAt,
      currentVersion: APP_VERSION,
      configured: false,
      available: false,
      latestVersion: null,
      updateAvailable: false,
      message:
        'No release repository configured. Set GITHUB_RELEASES_REPO or the github.releasesRepo setting to check for updates.',
      updates: [],
    };
  }
  const token = getActiveAccountToken(db);
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'copilot-desktop-rebuild/0.2',
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  let response: Response;
  try {
    response = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers,
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      checkedAt,
      currentVersion: APP_VERSION,
      configured: true,
      available: false,
      latestVersion: null,
      updateAvailable: false,
      error: `Could not reach GitHub releases for ${repo}: ${message}`,
      updates: [],
    };
  }
  if (response.status === 404) {
    return {
      checkedAt,
      currentVersion: APP_VERSION,
      configured: true,
      available: true,
      latestVersion: null,
      updateAvailable: false,
      message: `No published releases found for ${repo}.`,
      updates: [],
    };
  }
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok) {
    const record = typeof payload === 'object' && payload !== null ? (payload as Record<string, unknown>) : {};
    const detail = typeof record.message === 'string' && record.message ? `: ${record.message}` : '';
    return {
      checkedAt,
      currentVersion: APP_VERSION,
      configured: true,
      available: false,
      latestVersion: null,
      updateAvailable: false,
      error: `GitHub releases request for ${repo} failed (${response.status})${detail}`,
      updates: [],
    };
  }
  const release = (payload ?? {}) as GithubReleasePayload;
  const latestVersion = typeof release.tag_name === 'string' && release.tag_name.trim() ? release.tag_name.trim().replace(/^v/i, '') : null;
  const updateAvailable = latestVersion !== null && compareSemver(latestVersion, APP_VERSION) > 0;
  const releaseName = release.name ?? latestVersion ?? release.tag_name ?? null;
  const releaseNotes = typeof release.body === 'string' ? release.body : null;
  const updates: ProductUpdateCampaign[] = updateAvailable
    ? [
        {
          id: release.tag_name ?? latestVersion ?? repo,
          name: repo,
          title: releaseName ?? `New release ${latestVersion}`,
          description: (releaseNotes ?? '').trim().slice(0, 400) || `Version ${latestVersion} is available on GitHub Releases.`,
          actionLabel: 'View release',
        },
      ]
    : [];
  return {
    checkedAt,
    currentVersion: APP_VERSION,
    configured: true,
    available: true,
    latestVersion,
    updateAvailable,
    releaseName,
    releaseUrl: release.html_url ?? null,
    releaseNotes,
    publishedAt: release.published_at ?? null,
    ...(updateAvailable ? {} : { message: latestVersion ? `You're on the latest release (${APP_VERSION}).` : `The latest release for ${repo} has no tag.` }),
    updates,
  };
}

function buildGithubNetworkDebug(db: DatabaseSync): Record<string, unknown> {
  return readKv(db, 'diagnostics:github_network', {
    mode: 'normal',
    proxy: null,
    requestCount: 0,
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

export function registerCommands(registry: CommandRegistry, { db, broadcast, connectionCount }: DiagnosticsDeps): void {
  const sendSnapshot = (ctx: CommandContext, snapshot: PlatformDataDiagnosticsSnapshot, params: Record<string, unknown>) => {
    const requestId = typeof params.request_id === 'string' ? params.request_id : undefined;
    broadcast({ type: 'platform_data_diagnostics', snapshot, ...(requestId ? { request_id: requestId } : {}) });
    return snapshot;
  };

  const health = () => {
    const response = buildHealth(db, connectionCount);
    appendLog('INFO', `health check completed ok=${response.ok} ws_connections=${response.runtime?.websocket_connections ?? 0}`);
    return response;
  };

  registry.register(DIAGNOSTICS_COMMANDS.getHealthcheck, () => health());
  registry.register(DIAGNOSTICS_COMMANDS.diagnosticsHealth, () => health());
  registry.register(DIAGNOSTICS_COMMANDS.diagnosticsReport, () => {
    const response = buildHealth(db, connectionCount);
    const database = response.database;
    const tables = (database.tables ?? []).map((table) => `${table.name}=${table.rows}`).join(', ');
    const providers = response.providers;
    const lines = [
      `${APP_PRODUCT_NAME} ${response.app.version} — Health Check`,
      `${database.status === 'ok' ? '✓' : '✗'} Node.js: ${response.runtime?.node_version ?? process.version} (${response.app.platform}/${response.app.arch})`,
      `${response.auth.status === 'ok' ? '✓' : '✗'} GitHub auth: ${response.auth.message}`,
      `${response.git.found ? '✓' : '✗'} Git: ${response.git.found ? (response.git.version ?? 'Unknown version') : 'Not found'}`,
      `${response.gh_cli.found ? '✓' : '✗'} GitHub CLI: ${response.gh_cli.found ? (response.gh_cli.version ?? 'Unknown version') : 'Not found'}`,
      `${response.repo_storage.repos_root_writable ? '✓' : '✗'} Storage: ${response.repo_storage.repos_root_writable ? 'Writable' : 'Not writable'}`,
      `${database.status === 'ok' ? '✓' : '✗'} Database: ${database.status === 'ok' ? `ok schema=${database.schema_version ?? 'unknown'}` : `error: ${database.error ?? 'unknown'}`}${tables ? ` (${tables})` : ''}`,
      `${providers && providers.with_api_key > 0 ? '✓' : '✗'} Model providers: ${providers ? `${providers.with_api_key} configured / ${providers.total} saved` : 'unknown'}`,
      `WebSocket: ws://127.0.0.1:${response.websocket_port}, connections=${response.runtime?.websocket_connections ?? 'unknown'}`,
      `Uptime: ${Math.round(process.uptime())}s, PID: ${process.pid}`,
    ];
    appendLog('INFO', 'diagnostics report generated');
    return { text: lines.join('\n'), health: response };
  });

  registry.register(DIAGNOSTICS_COMMANDS.getAppLogs, (params) => {
    const lines = readLogLines();
    const wantedPid = typeof params.pid === 'number' ? params.pid : undefined;
    const limit = typeof params.lines === 'number' && params.lines > 0 ? Math.min(params.lines, 2000) : 200;
    if (wantedPid !== undefined && wantedPid !== process.pid) return [];
    return lines.slice(-limit);
  });

  registry.register(DIAGNOSTICS_COMMANDS.getLogFiles, () => buildLogFiles());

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
    appendLog('INFO', `diagnostics exported path=${destination}`);
    return { path: destination };
  });

  registry.register(DIAGNOSTICS_COMMANDS.shareDiagnosticsGist, async (params) => {
    const diagnosticsText = typeof params.diagnostics_text === 'string' ? params.diagnostics_text : '';
    const token = getActiveAccountToken(db);
    if (!token) {
      throw commandError('Sign in to GitHub before sharing diagnostics as a gist.', 'github_unauthorized');
    }
    const response = await fetch('https://api.github.com/gists', {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'copilot-desktop-rebuild/0.2',
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        description: `${APP_PRODUCT_NAME} diagnostics`,
        public: false,
        files: { 'copilot-diagnostics.txt': { content: diagnosticsText || 'GitHub Copilot diagnostics' } },
      }),
      signal: AbortSignal.timeout(15_000),
    }).catch((err: unknown) => {
      throw commandError(`Could not reach GitHub Gists: ${err instanceof Error ? err.message : String(err)}`, 'github_network_error');
    });
    const payload = (await response.json().catch(() => null)) as { html_url?: string; message?: string } | null;
    if (!response.ok) {
      throw commandError(payload?.message ? `GitHub rejected the gist (${response.status}): ${payload.message}` : `GitHub rejected the gist (${response.status}).`, 'github_error');
    }
    const url = payload?.html_url;
    if (!url) throw commandError('GitHub did not return a gist URL.', 'github_error');
    writeKv(db, 'diagnostics:gist_url', url);
    appendLog('INFO', `diagnostics shared as gist url=${url}`);
    return { url };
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
    appendLog('INFO', `diagnostics snapshot saved path=${destination}`);
    return { path: destination };
  });

  registry.register(DIAGNOSTICS_COMMANDS.getCliProcessDebug, (params) => {
    const snapshot = buildProcessSnapshot();
    if (params.include_platform_cache === true) snapshot.platformCache = buildPlatformCache();
    broadcast({ type: 'cli_process_debug', snapshot, include_platform_cache: params.include_platform_cache === true });
    return snapshot;
  });

  registry.register(DIAGNOSTICS_COMMANDS.clearPlatformCacheDebug, () => {
    writeKv(db, 'diagnostics:platform_cache_cleared', true);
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
  registry.register(DIAGNOSTICS_COMMANDS.getDatabaseVersionDebug, () => {
    const database = inspectDatabase(db);
    return {
      schemaVersion: database.schema_version,
      latestSupportedSchemaVersion: database.latest_supported_schema_version,
      path: database.path,
      tables: database.tables ?? [],
      status: database.status ?? 'error',
    };
  });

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
    return sendSnapshot(ctx, snapshot, params);
  });

  registry.register(DIAGNOSTICS_COMMANDS.getYearInReview, async (params) => {
    const requested = params.year !== undefined ? Number(params.year) : YEAR_IN_REVIEW_YEAR;
    const year = Number.isInteger(requested) && requested >= 1970 && requested <= 3000 ? requested : YEAR_IN_REVIEW_YEAR;
    const review = await buildYearInReview(db, year);
    appendLog('INFO', `year in review generated year=${year} sessions=${review.sessions} messages=${review.message_count}`);
    return review;
  });
  registry.register(DIAGNOSTICS_COMMANDS.yearInReviewAlias, async (params) => {
    const requested = params.year !== undefined ? Number(params.year) : YEAR_IN_REVIEW_YEAR;
    const year = Number.isInteger(requested) && requested >= 1970 && requested <= 3000 ? requested : YEAR_IN_REVIEW_YEAR;
    return buildYearInReview(db, year);
  });
  registry.register(DIAGNOSTICS_COMMANDS.productUpdates, () => buildProductUpdates());
  registry.register(DIAGNOSTICS_COMMANDS.updatesCheck, () => checkUpdates(db));
}
