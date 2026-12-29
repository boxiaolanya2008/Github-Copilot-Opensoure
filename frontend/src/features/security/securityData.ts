import { wsInvoke } from '@/protocol/client';
import {
  SECURITY_ALERT_SOURCES,
  type SecurityAlert,
  type SecurityAlertRow,
  type SecurityAlertSource,
  type SecuritySeverity,
  type SecurityTarget,
} from './types';

export interface SecurityAlertLoadResult {
  rows: SecurityAlertRow[];
  signedIn: boolean;
  error?: string;
  reason?: string;
  truncated?: boolean;
}

export type SecuritySeverityBand = 'critical' | 'high' | 'medium' | 'low' | 'other';

export interface SecurityOverviewTotals {
  total: number;
  open: number;
  bySource: Record<SecurityAlertSource, number>;
  bySeverity: Record<SecuritySeverityBand, number>;
}

export interface SecurityOverviewRepository {
  fullName: string;
  owner: string;
  repo: string;
  total: number;
  open: number;
  bySource: Record<SecurityAlertSource, number>;
  bySeverity: Record<SecuritySeverityBand, number>;
}

export interface SecurityOverviewResult {
  owner: string;
  signedIn: boolean;
  error?: string;
  reason?: string;
  totals: SecurityOverviewTotals;
  repositories: SecurityOverviewRepository[];
  repos: string[];
  truncated: boolean;
}

const SEVERITY_VALUES: readonly SecuritySeverity[] = ['critical', 'high', 'medium', 'low', 'error', 'warning', 'note'];
const SEVERITY_BANDS: readonly SecuritySeverityBand[] = ['critical', 'high', 'medium', 'low', 'other'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function asNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  return undefined;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) return error.message;
  return typeof error === 'string' && error.trim().length > 0 ? error : 'Request failed.';
}

function asSource(value: unknown): SecurityAlertSource | null {
  return typeof value === 'string' && (SECURITY_ALERT_SOURCES as readonly string[]).includes(value) ? (value as SecurityAlertSource) : null;
}

function asSeverity(value: unknown): SecuritySeverity | null {
  if (typeof value !== 'string') return null;
  const lower = value.toLowerCase();
  if (lower === 'moderate') return 'medium';
  return (SEVERITY_VALUES as readonly string[]).includes(lower) ? (lower as SecuritySeverity) : null;
}

function splitFullName(fullName: string | undefined): { owner: string; repo: string } | null {
  if (!fullName) return null;
  const parts = fullName.split('/');
  if (parts.length < 2 || !parts[0] || !parts[1]) return null;
  return { owner: parts[0], repo: parts[1] };
}

function normalizeAlertRow(raw: unknown, fallbackOwner?: string, fallbackRepo?: string): SecurityAlertRow | null {
  if (!isRecord(raw)) return null;
  const title = asString(raw.title) ?? asString(raw.summary);
  const number = asNumber(raw.number);
  const source = asSource(raw.source);
  if (!title || number === undefined || !source) return null;
  const parts = splitFullName(asString(raw.repoFullName) ?? asString(raw.repo_full_name));
  const owner = asString(raw.owner) ?? parts?.owner ?? fallbackOwner ?? '';
  const repo = asString(raw.repo) ?? parts?.repo ?? fallbackRepo ?? '';
  const locationPath = asString(raw.locationPath) ?? asString(raw.location_path);
  const startLineValue = asNumber(raw.startLine ?? raw.start_line);
  const toolName = asString(raw.toolName) ?? asString(raw.tool_name);
  const createdAtRaw = asString(raw.createdAt) ?? asString(raw.created_at);
  const createdAtParsed = createdAtRaw ? Date.parse(createdAtRaw) : NaN;
  const alert: SecurityAlert = {
    number,
    source,
    title,
    severity: asSeverity(raw.severity),
    state: asString(raw.state),
    ...(toolName ? { toolName } : {}),
    ...(locationPath ? { locationPath } : {}),
    ...(startLineValue !== undefined && startLineValue > 0 ? { startLine: Math.floor(startLineValue) } : {}),
    createdAt: Number.isFinite(createdAtParsed) ? new Date(createdAtParsed).toISOString() : new Date().toISOString(),
  };
  const target: SecurityTarget = { owner, repo, host: 'github.com' };
  return { target, alert };
}

function emptySourceCounts(): Record<SecurityAlertSource, number> {
  return { 'code-scanning': 0, dependabot: 0, 'secret-scanning': 0 };
}

function emptyBandCounts(): Record<SecuritySeverityBand, number> {
  return { critical: 0, high: 0, medium: 0, low: 0, other: 0 };
}

function emptyTotals(): SecurityOverviewTotals {
  return { total: 0, open: 0, bySource: emptySourceCounts(), bySeverity: emptyBandCounts() };
}

function parseSourceCounts(raw: unknown): Record<SecurityAlertSource, number> {
  const counts = emptySourceCounts();
  if (!isRecord(raw)) return counts;
  for (const source of SECURITY_ALERT_SOURCES) counts[source] = Math.max(0, Math.floor(asNumber(raw[source]) ?? 0));
  return counts;
}

function parseBandCounts(raw: unknown): Record<SecuritySeverityBand, number> {
  const counts = emptyBandCounts();
  if (!isRecord(raw)) return counts;
  for (const band of SEVERITY_BANDS) counts[band] = Math.max(0, Math.floor(asNumber(raw[band]) ?? 0));
  return counts;
}

function parseTotals(raw: unknown): SecurityOverviewTotals {
  if (!isRecord(raw)) return emptyTotals();
  return {
    total: Math.max(0, Math.floor(asNumber(raw.total) ?? 0)),
    open: Math.max(0, Math.floor(asNumber(raw.open) ?? 0)),
    bySource: parseSourceCounts(raw.bySource ?? raw.by_source),
    bySeverity: parseBandCounts(raw.bySeverity ?? raw.by_severity),
  };
}

function parseOverviewRepository(raw: unknown): SecurityOverviewRepository | null {
  if (!isRecord(raw)) return null;
  const fullName = asString(raw.fullName) ?? asString(raw.full_name);
  if (!fullName || !fullName.includes('/')) return null;
  const parts = splitFullName(fullName);
  return {
    fullName,
    owner: asString(raw.owner) ?? parts?.owner ?? '',
    repo: asString(raw.repo) ?? parts?.repo ?? '',
    total: Math.max(0, Math.floor(asNumber(raw.total) ?? 0)),
    open: Math.max(0, Math.floor(asNumber(raw.open) ?? 0)),
    bySource: parseSourceCounts(raw.bySource ?? raw.by_source),
    bySeverity: parseBandCounts(raw.bySeverity ?? raw.by_severity),
  };
}

export function parseSecurityAlertsResponse(
  raw: unknown,
  fallbackOwner?: string,
  fallbackRepo?: string,
): SecurityAlertLoadResult {
  if (!isRecord(raw)) {
    return { rows: [], signedIn: true, error: 'Unexpected response from the backend.', truncated: false };
  }
  const list = Array.isArray(raw.alerts) ? raw.alerts : [];
  const rows: SecurityAlertRow[] = [];
  for (const entry of list) {
    const row = normalizeAlertRow(entry, fallbackOwner, fallbackRepo);
    if (row) rows.push(row);
  }
  const signedIn = raw.signedIn !== false;
  const reason = asString(raw.reason);
  return {
    rows,
    signedIn,
    ...(reason ? { reason } : {}),
    ...(signedIn && reason ? { error: reason } : {}),
    truncated: raw.truncated === true,
  };
}

export async function loadSecurityAlerts(
  owner: string | undefined,
  repo: string | undefined,
  signal?: AbortSignal,
): Promise<SecurityAlertLoadResult> {
  const params: Record<string, unknown> = {};
  if (owner) params.owner = owner;
  if (repo) params.repo = repo;
  try {
    const response = await wsInvoke<unknown>('security_alerts', params, {
      signal,
      timeoutMs: 15000,
      queueIfDisconnected: false,
    });
    return parseSecurityAlertsResponse(response, owner, repo);
  } catch (error) {
    return { rows: [], signedIn: true, error: errorMessage(error), truncated: false };
  }
}

export function parseSecurityOverviewResponse(raw: unknown): SecurityOverviewResult {
  if (!isRecord(raw)) {
    return {
      owner: '',
      signedIn: true,
      error: 'Unexpected response from the backend.',
      totals: emptyTotals(),
      repositories: [],
      repos: [],
      truncated: false,
    };
  }
  const repositories: SecurityOverviewRepository[] = [];
  const list = Array.isArray(raw.repositories) ? raw.repositories : [];
  for (const entry of list) {
    const repo = parseOverviewRepository(entry);
    if (repo) repositories.push(repo);
  }
  const repos = Array.isArray(raw.repos)
    ? raw.repos.filter((entry): entry is string => typeof entry === 'string' && entry.includes('/'))
    : repositories.map((entry) => entry.fullName);
  const signedIn = raw.signedIn !== false;
  const reason = asString(raw.reason);
  return {
    owner: asString(raw.owner) ?? '',
    signedIn,
    ...(reason ? { reason } : {}),
    ...(signedIn && reason ? { error: reason } : {}),
    totals: parseTotals(raw.totals),
    repositories,
    repos,
    truncated: raw.truncated === true,
  };
}

export async function loadSecurityOverview(
  owner: string | undefined,
  repo: string | undefined,
  signal?: AbortSignal,
): Promise<SecurityOverviewResult> {
  const params: Record<string, unknown> = {};
  if (owner) params.owner = owner;
  if (repo) params.repo = repo;
  try {
    const response = await wsInvoke<unknown>('security_overview', params, {
      signal,
      timeoutMs: 20000,
      queueIfDisconnected: false,
    });
    return parseSecurityOverviewResponse(response);
  } catch (error) {
    return {
      owner: owner ?? '',
      signedIn: true,
      error: errorMessage(error),
      totals: emptyTotals(),
      repositories: [],
      repos: [],
      truncated: false,
    };
  }
}
