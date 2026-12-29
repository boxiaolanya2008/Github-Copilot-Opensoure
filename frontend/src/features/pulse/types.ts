export type PulsePeriod = 'week' | 'month';

export type PulseSourceKind = 'pull_request' | 'issue' | 'commit';

export interface PulseContributor {
  login: string;
  commits: number;
}

export interface PulseStats {
  mergedPullRequests: number;
  openedPullRequests: number;
  openedIssues: number;
  closedIssues: number;
  commits: number;
}

export interface PulseMergedPull {
  id: string;
  number: number | null;
  title: string;
  author: string;
  mergedAt: string;
}

export interface PulseSummary {
  period: PulsePeriod;
  rangeStart: string;
  rangeEnd: string;
  stats: PulseStats;
  contributors: PulseContributor[];
  recentMergedPulls: PulseMergedPull[];
  source: 'live' | 'demo';
  failedSources: PulseSourceKind[];
}

export interface PulsePeriodOption {
  period: PulsePeriod;
  label: string;
  shortLabel: string;
  days: number;
  description: string;
}

export const PULSE_PERIOD_OPTIONS: PulsePeriodOption[] = [
  { period: 'week', label: 'Weekly', shortLabel: 'Week', days: 7, description: 'Last 7 days' },
  { period: 'month', label: 'Monthly', shortLabel: 'Month', days: 30, description: 'Last 30 days' },
];

export const PULSE_PERIOD_DAYS: Record<PulsePeriod, number> = {
  week: 7,
  month: 30,
};

export const PULSE_SOURCE_LABELS: Record<PulseSourceKind, string> = {
  pull_request: 'Pull requests',
  issue: 'Issues',
  commit: 'Commits',
};
