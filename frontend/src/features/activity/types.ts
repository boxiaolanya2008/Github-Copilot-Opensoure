export type ActivityKind = 'session' | 'pull_request' | 'issue' | 'commit';

export type ActivityFilter = 'all' | ActivityKind;

export type ActivityTone = 'accent' | 'success' | 'danger' | 'neutral' | 'purple';

export interface ActivityEntry {
  id: string;
  kind: ActivityKind;
  title: string;
  detail: string;
  actor: string;
  repo: string | null;
  reference: string | null;
  timestamp: string;
  tone: ActivityTone;
}

export interface ActivityFeedResult {
  entries: ActivityEntry[];
  source: 'live' | 'demo';
  failedSources: ActivityKind[];
}

export interface ActivityDayGroup {
  key: string;
  label: string;
  entries: ActivityEntry[];
}

export interface ActivityKindMeta {
  kind: ActivityKind;
  label: string;
  pluralLabel: string;
  glyph: string;
}

export const ACTIVITY_KIND_META: Record<ActivityKind, ActivityKindMeta> = {
  session: { kind: 'session', label: 'Session', pluralLabel: 'Sessions', glyph: '✦' },
  pull_request: { kind: 'pull_request', label: 'Pull request', pluralLabel: 'Pull requests', glyph: '⇄' },
  issue: { kind: 'issue', label: 'Issue', pluralLabel: 'Issues', glyph: '◎' },
  commit: { kind: 'commit', label: 'Commit', pluralLabel: 'Commits', glyph: '⋯' },
};

export const ACTIVITY_KIND_ORDER: ActivityKind[] = ['session', 'pull_request', 'issue', 'commit'];
