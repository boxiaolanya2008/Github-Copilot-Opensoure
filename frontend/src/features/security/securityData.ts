import {
  SECURITY_SEVERITY_ORDER,
  type SecurityAlert,
  type SecurityAlertState,
  type SecuritySeverity,
  type SecuritySourceId,
} from './types';

const SOURCE_STATE_STORAGE_KEY = 'copilot-rebuild.security.sources';

const DAY = 24 * 60 * 60 * 1000;

export type SecuritySourceToggleMap = Record<SecuritySourceId, boolean>;

export const DEFAULT_SOURCE_TOGGLES: SecuritySourceToggleMap = {
  dependabot: true,
  'code-scanning': true,
  'secret-scanning': true,
};

export function readSourceToggles(): SecuritySourceToggleMap {
  if (typeof window === 'undefined') return { ...DEFAULT_SOURCE_TOGGLES };
  try {
    const raw = window.localStorage.getItem(SOURCE_STATE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SOURCE_TOGGLES };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return { ...DEFAULT_SOURCE_TOGGLES };
    const record = parsed as Record<string, unknown>;
    return {
      dependabot: record.dependabot !== false,
      'code-scanning': record['code-scanning'] !== false,
      'secret-scanning': record['secret-scanning'] !== false,
    };
  } catch {
    return { ...DEFAULT_SOURCE_TOGGLES };
  }
}

export function writeSourceToggles(toggles: SecuritySourceToggleMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SOURCE_STATE_STORAGE_KEY, JSON.stringify(toggles));
  } catch {
    // Toggles remain active for this session when storage is unavailable.
  }
}

interface DemoAlertSeed {
  id: string;
  source: SecuritySourceId;
  severity: SecuritySeverity;
  state?: SecurityAlertState;
  title: string;
  description: string;
  packageName?: string;
  advisory?: string;
  filePath?: string;
  line?: number;
  secretType?: string;
  ageDays: number;
}

const DEMO_ALERT_SEEDS: DemoAlertSeed[] = [
  {
    id: 'dependabot-lodash-prototype-pollution',
    source: 'dependabot',
    severity: 'critical',
    title: 'Prototype pollution in lodash',
    description: 'Versions of lodash prior to 4.17.21 are vulnerable to prototype pollution through crafted path arguments.',
    packageName: 'lodash',
    advisory: 'GHSA-35jh-r3h4-6jhm',
    filePath: 'package.json',
    line: 24,
    ageDays: 1,
  },
  {
    id: 'dependabot-minimatch-regex-dos',
    source: 'dependabot',
    severity: 'high',
    title: 'Regular expression denial of service in minimatch',
    description: 'Crafted glob patterns can cause excessive backtracking and block the event loop.',
    packageName: 'minimatch',
    advisory: 'GHSA-9c5f-2m7q-8w3v',
    filePath: 'frontend/package.json',
    line: 18,
    ageDays: 2,
  },
  {
    id: 'dependabot-tar-path-traversal',
    source: 'dependabot',
    severity: 'high',
    title: 'Path traversal when extracting tar archives',
    description: 'A malicious archive can write files outside of the extraction directory.',
    packageName: 'tar',
    advisory: 'GHSA-7h2x-5q4m-9r6p',
    filePath: 'backend/package.json',
    line: 15,
    ageDays: 4,
  },
  {
    id: 'dependabot-braces-validation',
    source: 'dependabot',
    severity: 'medium',
    title: 'Improper input validation in braces',
    description: 'Large brace expansions can exhaust memory when parsing untrusted patterns.',
    packageName: 'braces',
    advisory: 'GHSA-3p4m-8w2c-1x7n',
    filePath: 'package.json',
    line: 41,
    ageDays: 6,
  },
  {
    id: 'dependabot-follow-redirects-exposure',
    source: 'dependabot',
    severity: 'low',
    title: 'Information exposure in follow-redirects',
    description: 'Authorization headers may leak to a different host during cross-origin redirects.',
    packageName: 'follow-redirects',
    advisory: 'GHSA-9k2q-4m7v-2b8d',
    filePath: 'package.json',
    line: 57,
    ageDays: 9,
  },
  {
    id: 'dependabot-ws-resource-exhaustion',
    source: 'dependabot',
    severity: 'high',
    state: 'fixed',
    title: 'Uncontrolled resource consumption in ws',
    description: 'A flood of small frames can exhaust the server memory before the connection is closed.',
    packageName: 'ws',
    advisory: 'GHSA-6m5p-2x8c-4t9r',
    filePath: 'backend/package.json',
    line: 22,
    ageDays: 12,
  },
  {
    id: 'codeql-sql-injection-search',
    source: 'code-scanning',
    severity: 'critical',
    title: 'SQL injection in repository search query',
    description: 'User-supplied search text is concatenated into a SQL statement instead of using bound parameters.',
    filePath: 'backend/src/commands/search.ts',
    line: 84,
    ageDays: 1,
  },
  {
    id: 'codeql-reflected-xss-preview',
    source: 'code-scanning',
    severity: 'high',
    title: 'Reflected cross-site scripting in preview handler',
    description: 'The preview route writes the query parameter into the document without escaping.',
    filePath: 'frontend/src/features/preview/previewPage.tsx',
    line: 42,
    ageDays: 3,
  },
  {
    id: 'codeql-insecure-randomness',
    source: 'code-scanning',
    severity: 'medium',
    title: 'Insecure randomness used for session token',
    description: 'Math.random() is used to generate a value that should be cryptographically unpredictable.',
    filePath: 'backend/src/auth/token.ts',
    line: 17,
    ageDays: 5,
  },
  {
    id: 'codeql-prototype-pollution-merge',
    source: 'code-scanning',
    severity: 'low',
    title: 'Prototype pollution via recursive object merge',
    description: 'The merge helper copies __proto__ and constructor keys from untrusted input.',
    filePath: 'shared/src/util/merge.ts',
    line: 29,
    ageDays: 8,
  },
  {
    id: 'codeql-unused-variable',
    source: 'code-scanning',
    severity: 'note',
    state: 'dismissed',
    title: 'Unused local variable in workflow runner',
    description: 'The variable assigned on this line is never read in the remainder of the function.',
    filePath: 'frontend/src/features/workflows/runner.ts',
    line: 61,
    ageDays: 14,
  },
  {
    id: 'secret-github-pat',
    source: 'secret-scanning',
    severity: 'high',
    title: 'GitHub personal access token exposed',
    description: 'A token with repository scope was committed in a sample configuration file. Revoke and rotate it.',
    secretType: 'GitHub Personal Access Token',
    filePath: '.env.example',
    line: 12,
    ageDays: 1,
  },
  {
    id: 'secret-aws-access-key',
    source: 'secret-scanning',
    severity: 'critical',
    title: 'AWS access key exposed',
    description: 'An access key ID and secret were found in an infrastructure workflow definition.',
    secretType: 'AWS Access Key',
    filePath: 'infra/deploy.yml',
    line: 27,
    ageDays: 2,
  },
  {
    id: 'secret-slack-token',
    source: 'secret-scanning',
    severity: 'medium',
    state: 'dismissed',
    title: 'Slack bot token exposed',
    description: 'The token was confirmed as a revoked test credential and dismissed.',
    secretType: 'Slack Token',
    filePath: 'scripts/notify.mjs',
    line: 9,
    ageDays: 11,
  },
];

export function createDemoSecurityAlerts(repo = 'octocat/hello-world', now = Date.now()): SecurityAlert[] {
  return DEMO_ALERT_SEEDS.map((seed) => ({
    id: seed.id,
    source: seed.source,
    severity: seed.severity,
    state: seed.state ?? 'open',
    title: seed.title,
    description: seed.description,
    packageName: seed.packageName,
    advisory: seed.advisory,
    filePath: seed.filePath,
    line: seed.line,
    secretType: seed.secretType,
    repo,
    createdAt: new Date(now - seed.ageDays * DAY).toISOString(),
  }));
}

export function severityCounts(alerts: SecurityAlert[]): Record<SecuritySeverity, number> {
  const counts: Record<SecuritySeverity, number> = { critical: 0, high: 0, medium: 0, low: 0, note: 0 };
  for (const alert of alerts) counts[alert.severity] += 1;
  return counts;
}

export function sortAlerts(alerts: SecurityAlert[]): SecurityAlert[] {
  return [...alerts].sort((left, right) => {
    const rankDelta =
      SECURITY_SEVERITY_ORDER.indexOf(left.severity) - SECURITY_SEVERITY_ORDER.indexOf(right.severity);
    if (rankDelta !== 0) return rankDelta;
    return Date.parse(right.createdAt) - Date.parse(left.createdAt);
  });
}

export interface AlertFilterCriteria {
  source: 'all' | SecuritySourceId;
  severity: 'all' | SecuritySeverity;
  state: SecurityAlertState | 'all';
  query: string;
}

export function filterAlerts(alerts: SecurityAlert[], criteria: AlertFilterCriteria): SecurityAlert[] {
  const query = criteria.query.trim().toLowerCase();
  return sortAlerts(
    alerts.filter((alert) => {
      if (criteria.source !== 'all' && alert.source !== criteria.source) return false;
      if (criteria.severity !== 'all' && alert.severity !== criteria.severity) return false;
      if (criteria.state !== 'all' && alert.state !== criteria.state) return false;
      if (!query) return true;
      const haystack = [alert.title, alert.description, alert.packageName, alert.filePath, alert.secretType, alert.advisory]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    }),
  );
}
