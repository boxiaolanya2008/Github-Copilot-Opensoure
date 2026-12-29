export type SecuritySourceId = 'dependabot' | 'code-scanning' | 'secret-scanning';

export type SecuritySeverity = 'critical' | 'high' | 'medium' | 'low' | 'note';

export type SecurityAlertState = 'open' | 'dismissed' | 'fixed';

export type SecuritySeverityFilter = 'all' | SecuritySeverity;

export type SecurityStateFilter = 'open' | 'dismissed' | 'fixed' | 'all';

export interface SecurityAlert {
  id: string;
  source: SecuritySourceId;
  severity: SecuritySeverity;
  state: SecurityAlertState;
  title: string;
  description: string;
  packageName?: string;
  advisory?: string;
  filePath?: string;
  line?: number;
  secretType?: string;
  repo: string;
  createdAt: string;
  url?: string;
}

export interface SecuritySourceDefinition {
  id: SecuritySourceId;
  label: string;
  description: string;
  glyph: string;
}

export interface SecuritySeverityMeta {
  severity: SecuritySeverity;
  label: string;
  rank: number;
}

export const SECURITY_SOURCES: SecuritySourceDefinition[] = [
  {
    id: 'dependabot',
    label: 'Dependabot',
    description: 'Dependency vulnerability alerts and automated security updates.',
    glyph: '⛨',
  },
  {
    id: 'code-scanning',
    label: 'Code scanning',
    description: 'Static analysis findings from CodeQL and third-party analyzers.',
    glyph: '⌕',
  },
  {
    id: 'secret-scanning',
    label: 'Secret scanning',
    description: 'Exposed tokens, keys, and credentials found in repository contents.',
    glyph: '⚿',
  },
];

export const SECURITY_SOURCE_BY_ID: Record<SecuritySourceId, SecuritySourceDefinition> = {
  dependabot: SECURITY_SOURCES[0],
  'code-scanning': SECURITY_SOURCES[1],
  'secret-scanning': SECURITY_SOURCES[2],
};

export const SECURITY_SEVERITY_META: Record<SecuritySeverity, SecuritySeverityMeta> = {
  critical: { severity: 'critical', label: 'Critical', rank: 0 },
  high: { severity: 'high', label: 'High', rank: 1 },
  medium: { severity: 'medium', label: 'Medium', rank: 2 },
  low: { severity: 'low', label: 'Low', rank: 3 },
  note: { severity: 'note', label: 'Note', rank: 4 },
};

export const SECURITY_SEVERITY_ORDER: SecuritySeverity[] = ['critical', 'high', 'medium', 'low', 'note'];

export const SECURITY_STATE_LABELS: Record<SecurityAlertState, string> = {
  open: 'Open',
  dismissed: 'Dismissed',
  fixed: 'Fixed',
};
