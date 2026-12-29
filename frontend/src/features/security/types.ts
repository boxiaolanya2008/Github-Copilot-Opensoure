export type SecurityAlertSource = 'code-scanning' | 'dependabot' | 'secret-scanning';

export type SecuritySeverity = 'critical' | 'high' | 'medium' | 'low' | 'error' | 'warning' | 'note';

export type SecuritySourceFilter = 'all' | SecurityAlertSource;

export type SecuritySeverityFilter = 'all' | SecuritySeverity;

export interface SecurityAlert {
  number: number;
  source: SecurityAlertSource;
  title: string;
  severity?: SecuritySeverity | null;
  state?: string;
  toolName?: string;
  locationPath?: string;
  startLine?: number;
  createdAt: string;
}

export interface SecurityTarget {
  owner: string;
  repo: string;
  accountId?: string;
  host: string;
}

export interface SecurityAlertRow {
  target: SecurityTarget;
  alert: SecurityAlert;
}

export interface SecurityView {
  id: string;
  name: string;
  source?: SecurityAlertSource;
  assignees?: string;
  widgetId: string;
  widgetName: string;
}

export interface SecurityAlertStreamResult {
  target: SecurityTarget;
  data: SecurityAlertEntries | null;
  error?: string;
  loading?: boolean;
}

export interface SecurityAlertEntries {
  entries?: SecurityAlertStreamEntry[];
  hasNextPage?: boolean;
  endCursor?: string;
  truncated?: boolean;
  [key: string]: unknown;
}

export interface SecurityAlertStreamEntry {
  source: SecurityAlertSource;
  alerts: SecurityAlert[];
  error?: string;
  truncated?: boolean;
  hasNextPage?: boolean;
}

export const SECURITY_VIEW_TITLE = 'Security';
export const SECURITY_VIEW_LABEL = 'Security views';
export const SECURITY_WIDGET_NAME = 'Security alerts';
export const NEW_SECURITY_VIEW_NAME = 'New view';

export const SECURITY_ALERT_SOURCES: readonly SecurityAlertSource[] = ['code-scanning', 'dependabot', 'secret-scanning'];

export const SECURITY_SOURCE_LABELS: Record<SecurityAlertSource, string> = {
  dependabot: 'Dependabot',
  'code-scanning': 'Code scanning',
  'secret-scanning': 'Secret scanning',
};

export interface SecurityViewPreset {
  id: string;
  name: string;
  source?: SecurityAlertSource;
  assignees?: string;
}

export const SECURITY_VIEW_PRESETS: readonly SecurityViewPreset[] = [
  { id: 'security-all', name: 'All' },
  { id: 'security-me', name: '@me', source: 'code-scanning', assignees: '@me' },
  { id: 'security-code-scanning', name: 'Code scanning', source: 'code-scanning' },
  { id: 'security-dependabot', name: 'Dependabot', source: 'dependabot' },
  { id: 'security-secret-scanning', name: 'Secret scanning', source: 'secret-scanning' },
];

export const SECURITY_SOURCE_OPTIONS: ReadonlyArray<{ value: SecuritySourceFilter; label: string }> = [
  { value: 'all', label: 'All sources' },
  { value: 'code-scanning', label: 'Code scanning' },
  { value: 'dependabot', label: 'Dependabot' },
  { value: 'secret-scanning', label: 'Secret scanning' },
];

export const SECURITY_SEVERITY_LABELS: Record<SecuritySeverityFilter, string> = {
  all: 'All severities',
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  error: 'Error',
  warning: 'Warning',
  note: 'Note',
};

export const SECURITY_SEVERITY_ORDER: readonly SecuritySeverity[] = ['critical', 'high', 'medium', 'low', 'error', 'warning', 'note'];

export function securitySeverityOptions(source: SecuritySourceFilter): Array<{ value: SecuritySeverityFilter; label: string }> {
  const allowed: SecuritySeverityFilter[] =
    source === 'dependabot'
      ? ['all', 'critical', 'high', 'medium', 'low']
      : source === 'secret-scanning'
        ? ['all']
        : ['all', 'critical', 'high', 'medium', 'low', 'error', 'warning', 'note'];
  return allowed.map((value) => ({ value, label: SECURITY_SEVERITY_LABELS[value] }));
}

export function securityWidgetTitle(source?: SecurityAlertSource): string {
  return source ? SECURITY_SOURCE_LABELS[source] : SECURITY_WIDGET_NAME;
}

export function securityWidgetSubtitle(source?: SecurityAlertSource, assignees?: string): string {
  if (source === 'code-scanning' && assignees) return `${SECURITY_SOURCE_LABELS[source]} · ${assignees}`;
  return source ? SECURITY_SOURCE_LABELS[source] : 'Security alerts';
}

export function createDefaultSecurityViews(): SecurityView[] {
  return SECURITY_VIEW_PRESETS.map((preset) => ({
    id: preset.id,
    name: preset.name,
    source: preset.source,
    assignees: preset.assignees,
    widgetId: `${preset.id}:widget`,
    widgetName: SECURITY_WIDGET_NAME,
  }));
}

const SEVERITY_RANK: Record<SecuritySeverity, number> = {
  critical: 1,
  high: 2,
  medium: 3,
  low: 4,
  error: 5,
  warning: 6,
  note: 7,
};

export function severityRank(alert: SecurityAlert): number {
  if (alert.source === 'secret-scanning') return 0;
  if (alert.severity) return SEVERITY_RANK[alert.severity] ?? 8;
  return 8;
}

export function severityVariant(severity: SecuritySeverity | null | undefined): string {
  if (severity === 'critical' || severity === 'high' || severity === 'error') return 'bg-danger-muted text-danger';
  if (severity === 'medium' || severity === 'warning') return 'bg-attention-muted text-attention';
  return 'bg-neutral-muted text-muted';
}

export function filterAndSortSecurityRows(
  rows: SecurityAlertRow[],
  source: SecuritySourceFilter,
  severity: SecuritySeverityFilter,
): SecurityAlertRow[] {
  const seen = new Map<string, SecurityAlertRow>();
  for (const row of rows) {
    if (source !== 'all' && row.alert.source !== source) continue;
    if (severity !== 'all' && row.alert.severity !== severity) continue;
    const key = `${row.target.host}:${row.target.owner}/${row.target.repo}:${row.alert.source}:${row.alert.number}`;
    if (!seen.has(key)) seen.set(key, row);
  }
  return [...seen.values()].sort((left, right) => {
    const severityDelta = severityRank(left.alert) - severityRank(right.alert);
    if (severityDelta !== 0) return severityDelta;
    const createdDelta = Date.parse(left.alert.createdAt) - Date.parse(right.alert.createdAt);
    if (createdDelta !== 0 && Number.isFinite(createdDelta)) return createdDelta;
    return (
      left.target.host.localeCompare(right.target.host) ||
      left.target.owner.localeCompare(right.target.owner) ||
      left.target.repo.localeCompare(right.target.repo) ||
      left.alert.source.localeCompare(right.alert.source) ||
      left.alert.number - right.alert.number
    );
  });
}
