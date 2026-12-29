import { wsInvoke } from '@/protocol/client';
import {
  SECURITY_ALERT_SOURCES,
  type SecurityAlert,
  type SecurityAlertRow,
  type SecurityAlertSource,
  type SecurityAlertStreamEntry,
  type SecuritySeverity,
  type SecuritySourceFilter,
  type SecurityTarget,
} from './types';

export interface SecurityAlertLoadResult {
  rows: SecurityAlertRow[];
  source: 'backend' | 'demo';
  error?: string;
  truncated?: boolean;
}

const DEMO_REPOS = ['octo-org/copilot-desktop', 'octo-org/copilot-core', 'octo-org/copilot-web'];

export function demoSecurityTarget(owner?: string, repo?: string): SecurityTarget {
  if (owner && repo) return { owner, repo, host: 'github.com' };
  return { owner: 'octo-org', repo: 'copilot-desktop', host: 'github.com' };
}

function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3600 * 1000).toISOString();
}

export function demoSecurityRows(owner?: string, repo?: string): SecurityAlertRow[] {
  const target = demoSecurityTarget(owner, repo);
  const multi = !owner || !repo;
  const pick = (index: number): SecurityTarget => {
    if (!multi) return target;
    const [repoOwner, repoName] = (DEMO_REPOS[index % DEMO_REPOS.length] ?? 'octo-org/copilot-desktop').split('/');
    return { owner: repoOwner, repo: repoName, host: 'github.com' };
  };
  const entries: Array<{ targetIndex: number; alert: SecurityAlert }> = [
    {
      targetIndex: 0,
      alert: {
        number: 12,
        source: 'secret-scanning',
        title: 'GitHub personal access token exposed in source',
        severity: null,
        state: 'open',
        locationPath: 'src/config.ts',
        startLine: 14,
        createdAt: hoursAgo(2),
      },
    },
    {
      targetIndex: 1,
      alert: {
        number: 7,
        source: 'code-scanning',
        title: 'Potential prototype pollution',
        severity: 'high',
        state: 'open',
        toolName: 'CodeQL',
        locationPath: 'src/lib/merge.ts',
        startLine: 88,
        createdAt: hoursAgo(9),
      },
    },
    {
      targetIndex: 2,
      alert: {
        number: 34,
        source: 'dependabot',
        title: 'Moderate severity vulnerability in ws',
        severity: 'medium',
        state: 'open',
        locationPath: 'package-lock.json',
        createdAt: hoursAgo(26),
      },
    },
    {
      targetIndex: 0,
      alert: {
        number: 13,
        source: 'secret-scanning',
        title: 'Stripe live secret key committed in workflow',
        severity: null,
        state: 'open',
        locationPath: '.github/workflows/deploy.yml',
        startLine: 27,
        createdAt: hoursAgo(31),
      },
    },
    {
      targetIndex: 1,
      alert: {
        number: 9,
        source: 'code-scanning',
        title: 'User input flows into innerHTML',
        severity: 'warning',
        state: 'open',
        toolName: 'CodeQL',
        locationPath: 'src/panels/Preview.tsx',
        startLine: 142,
        createdAt: hoursAgo(52),
      },
    },
    {
      targetIndex: 2,
      alert: {
        number: 41,
        source: 'dependabot',
        title: 'High severity vulnerability in serialize-javascript',
        severity: 'high',
        state: 'open',
        locationPath: 'package.json',
        createdAt: hoursAgo(74),
      },
    },
  ];
  return entries.map(({ targetIndex, alert }) => ({ target: pick(targetIndex), alert }));
}

function asSource(value: unknown): SecurityAlertSource | null {
  return typeof value === 'string' && (SECURITY_ALERT_SOURCES as readonly string[]).includes(value) ? (value as SecurityAlertSource) : null;
}

function asSeverity(value: unknown): SecuritySeverity | null {
  const allowed: readonly string[] = ['critical', 'high', 'medium', 'low', 'error', 'warning', 'note'];
  return typeof value === 'string' && allowed.includes(value) ? (value as SecuritySeverity) : null;
}

function normalizeAlert(raw: unknown, fallbackSource: SecurityAlertSource): SecurityAlert | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const title = typeof record.title === 'string' ? record.title : typeof record.summary === 'string' ? record.summary : '';
  const number = Number(record.number);
  if (!title || !Number.isFinite(number)) return null;
  const source = asSource(record.source) ?? fallbackSource;
  const locationPath = typeof record.locationPath === 'string' ? record.locationPath : typeof record.location_path === 'string' ? record.location_path : undefined;
  const startLineValue = Number(record.startLine ?? record.start_line);
  const severity = asSeverity(record.severity);
  return {
    number,
    source,
    title,
    severity,
    state: typeof record.state === 'string' ? record.state : undefined,
    toolName: typeof record.toolName === 'string' ? record.toolName : typeof record.tool_name === 'string' ? record.tool_name : undefined,
    locationPath,
    startLine: Number.isFinite(startLineValue) && startLineValue > 0 ? startLineValue : undefined,
    createdAt: typeof record.createdAt === 'string' ? record.createdAt : typeof record.created_at === 'string' ? record.created_at : new Date().toISOString(),
  };
}

function normalizeStreamEntry(raw: unknown, fallbackSource: SecurityAlertSource): SecurityAlertStreamEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const source = asSource(record.source) ?? fallbackSource;
  const list = Array.isArray(record.alerts) ? record.alerts : Array.isArray(record.entries) ? record.entries : [];
  const alerts = list.map((item) => normalizeAlert(item, source)).filter((item): item is SecurityAlert => item !== null);
  return {
    source,
    alerts,
    error: typeof record.error === 'string' ? record.error : undefined,
    truncated: record.truncated === true,
    hasNextPage: record.hasNextPage === true || record.has_next_page === true,
  };
}

function normalizeResponse(raw: unknown): { entries: SecurityAlertStreamEntry[]; truncated: boolean } {
  if (!raw || typeof raw !== 'object') return { entries: [], truncated: false };
  const record = raw as Record<string, unknown>;
  const rawEntries = Array.isArray(record.entries)
    ? record.entries
    : Array.isArray(record.results)
      ? record.results
      : Array.isArray(record.alerts)
        ? [{ source: undefined, alerts: record.alerts }]
        : [];
  const entries: SecurityAlertStreamEntry[] = [];
  for (const item of rawEntries) {
    const entryRecord = item && typeof item === 'object' ? (item as Record<string, unknown>) : null;
    const entrySource = asSource(entryRecord?.source) ?? 'code-scanning';
    if (entryRecord && entryRecord.data && typeof entryRecord.data === 'object') {
      const nested = normalizeStreamEntry(entryRecord.data, entrySource);
      if (nested) entries.push({ ...nested, error: nested.error ?? (typeof entryRecord.error === 'string' ? entryRecord.error : undefined) });
      continue;
    }
    const normalized = normalizeStreamEntry(item, entrySource);
    if (normalized) entries.push(normalized);
  }
  const truncated = entries.some((entry) => entry.truncated);
  return { entries, truncated };
}

function rowsFromEntries(entries: SecurityAlertStreamEntry[], target: SecurityTarget): SecurityAlertRow[] {
  const rows: SecurityAlertRow[] = [];
  for (const entry of entries) {
    for (const alert of entry.alerts) rows.push({ target, alert });
  }
  return rows;
}

export async function loadSecurityAlerts(
  owner: string | undefined,
  repo: string | undefined,
  source: SecuritySourceFilter,
  signal?: AbortSignal,
): Promise<SecurityAlertLoadResult> {
  const target = demoSecurityTarget(owner, repo);
  const demo = () => ({ rows: demoSecurityRows(owner, repo), source: 'demo' as const });
  try {
    const params: Record<string, unknown> = {};
    if (owner && repo) {
      params.owner = owner;
      params.repo = repo;
      params.github_host = 'github.com';
    }
    if (source !== 'all') params.source = source;
    const response = await wsInvoke<unknown>('get_space_security_alerts', params, {
      signal,
      timeoutMs: 5000,
      queueIfDisconnected: false,
    });
    const { entries, truncated } = normalizeResponse(response);
    const rows = rowsFromEntries(entries, target);
    if (rows.length > 0) return { rows, source: 'backend', truncated };
    if (entries.some((entry) => entry.error)) {
      return { rows: [], source: 'backend', error: entries.find((entry) => entry.error)?.error, truncated };
    }
    const fallback = demo();
    return { ...fallback, truncated };
  } catch {
    return demo();
  }
}
