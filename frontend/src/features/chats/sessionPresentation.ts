import {
  isSessionArchived,
  type SessionRecord,
  type SessionStatus,
} from '@shared/domain/sessions';
import {
  getSessionStatusPriority,
  type SessionStatusSource,
} from './sessionStatusModel';

export const NEW_SESSION_TITLE = 'New session';
export const NO_REPOSITORY_LABEL = 'No repository';
export const SESSIONS_SECTION_LABEL = 'Sessions';
export const PINNED_SECTION_LABEL = 'Pinned';
export const NO_SESSIONS_TEXT = 'No sessions';
export const NO_SESSIONS_YET_TEXT = 'No sessions yet';
export const NO_SESSIONS_FOUND_TEXT = 'No sessions found';
export const NO_SESSIONS_FILTERED_TEXT = 'No sessions match these filters';
export const SESSIONS_LOAD_ERROR_TITLE = "Couldn't load sessions";
export const SESSIONS_LOAD_ERROR_DESCRIPTION = 'Something went wrong loading your sessions.';
export const SESSIONS_RETRY_LABEL = 'Try again';
export const SESSIONS_RETRYING_LABEL = 'Retrying…';
export const SESSIONS_RETRY_ARIA_LABEL = 'Try again, reload sessions';
export const SESSIONS_RETRYING_ARIA_LABEL = 'Retrying, reloading sessions';

export type SessionViewMode = 'grouped' | 'flat' | 'state' | 'environment';
export type SessionSortMode = 'activity' | 'creation' | 'status' | 'alphabetically-asc' | 'alphabetically-desc';
export type SessionStatusFilter = 'needs-attention' | 'unread' | 'working' | 'done';
export type SessionPullRequestFilter = 'draft' | 'open' | 'merged' | 'closed' | 'none';
export type SessionEnvironmentFilter = 'local' | 'cloud';
export type SessionSourceFilter = 'desktop' | 'cli' | 'automation';
export type SessionDetailField = 'project' | 'branch';

export interface SessionFilterState {
  statusFilters: SessionStatusFilter[];
  pullRequestFilters: SessionPullRequestFilter[];
  environmentFilters: SessionEnvironmentFilter[];
  sourceFilters: SessionSourceFilter[];
}

export interface SessionSection {
  id: string;
  label: string;
  rows: SessionRecord[];
}

export interface SessionProjection {
  pinned: SessionRecord[];
  sections: SessionSection[];
}

export const SESSION_VIEW_MODES: readonly SessionViewMode[] = ['grouped', 'flat', 'state', 'environment'];
export const SESSION_SORT_MODES: readonly SessionSortMode[] = [
  'activity',
  'creation',
  'status',
  'alphabetically-asc',
  'alphabetically-desc',
];

export const SESSION_VIEW_MODE_LABELS: Record<SessionViewMode, string> = {
  grouped: 'Repository',
  flat: 'Last updated',
  state: 'Status',
  environment: 'Environment',
};

export const SESSION_SORT_MODE_LABELS: Record<SessionSortMode, string> = {
  activity: 'Last activity',
  creation: 'Created',
  status: 'Status',
  'alphabetically-asc': 'Name (A-Z)',
  'alphabetically-desc': 'Name (Z-A)',
};

export const SESSION_STATUS_FILTER_OPTIONS: ReadonlyArray<{ value: SessionStatusFilter; label: string }> = [
  { value: 'needs-attention', label: 'Needs attention' },
  { value: 'unread', label: 'Unread' },
  { value: 'working', label: 'Working' },
  { value: 'done', label: 'Done' },
];

export const SESSION_PULL_REQUEST_FILTER_OPTIONS: ReadonlyArray<{ value: SessionPullRequestFilter; label: string }> = [
  { value: 'draft', label: 'Draft' },
  { value: 'open', label: 'Open' },
  { value: 'merged', label: 'Merged' },
  { value: 'closed', label: 'Closed' },
  { value: 'none', label: 'No PR' },
];

export const SESSION_ENVIRONMENT_FILTER_OPTIONS: ReadonlyArray<{ value: SessionEnvironmentFilter; label: string }> = [
  { value: 'local', label: 'Local' },
  { value: 'cloud', label: 'Cloud' },
];

export const SESSION_SOURCE_FILTER_OPTIONS: ReadonlyArray<{ value: SessionSourceFilter; label: string }> = [
  { value: 'desktop', label: 'Desktop' },
  { value: 'cli', label: 'CLI' },
  { value: 'automation', label: 'Automations' },
];

export const SESSION_DETAIL_FIELD_OPTIONS: ReadonlyArray<{ value: SessionDetailField; label: string }> = [
  { value: 'project', label: 'Repository' },
  { value: 'branch', label: 'Branch' },
];

export const SESSION_EMPTY_FILTERS: SessionFilterState = {
  statusFilters: [],
  pullRequestFilters: [],
  environmentFilters: [],
  sourceFilters: [],
};

export function formatSessionTitle(title: string | null | undefined): string {
  if (typeof title !== 'string') return NEW_SESSION_TITLE;
  const trimmed = title.trim();
  return trimmed.length > 0 ? trimmed : NEW_SESSION_TITLE;
}

export function trimOptionalTitle(title: string | null | undefined): string | null {
  if (typeof title !== 'string') return null;
  const trimmed = title.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function getSessionDisplayStatus(session: SessionRecord): SessionStatus {
  if (session.status) return session.status;
  if (session.isRunning === true && session.wasInterrupted !== true) return 'working';
  if (session.wasInterrupted === true) return 'interrupted';
  if (session.hasUnread === true) return session.unreadSource === 'agent-merge' ? 'agent-merge-updates' : 'completed';
  return 'idle';
}

export function toSessionStatusSource(session: SessionRecord): SessionStatusSource {
  const status = getSessionDisplayStatus(session);
  const pullRequestState = session.pullRequest?.state;
  return {
    status,
    facts: {
      unread: session.hasUnread === true,
      pullRequest: pullRequestState,
      mergeReady: session.pullRequest?.mergeReady === true,
      agentMerge: session.pullRequest?.agentMerge === true,
      location:
        session.executionLocation && session.executionLocation !== 'local'
          ? session.location ?? session.executionLocation
          : session.location,
      scheduled: session.scheduled === true,
      workflowOwned: session.workflowOwned === true || session.workflowId != null,
      ownWindow: session.ownWindow === true,
      pinned: session.pinned === true,
    },
  };
}

export function isSessionPinned(session: SessionRecord): boolean {
  return session.pinned === true;
}

export function isSessionVisible(session: SessionRecord): boolean {
  return !isSessionArchived(session);
}

export function getSessionSource(session: SessionRecord): SessionSourceFilter {
  if (session.sessionAutomation != null) return 'automation';
  if (session.sessionType === 'cli') return 'cli';
  return 'desktop';
}

function matchesStatusFilter(session: SessionRecord, filter: SessionStatusFilter): boolean {
  const status = getSessionDisplayStatus(session);
  switch (filter) {
    case 'needs-attention':
      return status === 'answer-required' || status === 'failed' || status === 'interrupted' || status === 'paused';
    case 'unread':
      return (
        session.hasUnread === true ||
        status === 'completed' ||
        status === 'agent-merge-updates' ||
        status === 'merge-ready'
      );
    case 'working':
      return status === 'working' || status === 'loading';
    case 'done':
      return status === 'completed' || status === 'merge-ready' || status === 'agent-merge-updates';
  }
}

function matchesPullRequestFilter(session: SessionRecord, filter: SessionPullRequestFilter): boolean {
  const state = session.pullRequest?.state ?? 'none';
  return state === filter;
}

export function matchesSessionFilters(session: SessionRecord, filters: SessionFilterState): boolean {
  if (filters.statusFilters.length > 0 && !filters.statusFilters.some((filter) => matchesStatusFilter(session, filter))) {
    return false;
  }
  if (
    filters.pullRequestFilters.length > 0 &&
    !filters.pullRequestFilters.some((filter) => matchesPullRequestFilter(session, filter))
  ) {
    return false;
  }
  if (filters.environmentFilters.length > 0) {
    const environment: SessionEnvironmentFilter = session.executionLocation === 'cloud' ? 'cloud' : 'local';
    if (!filters.environmentFilters.includes(environment)) return false;
  }
  if (filters.sourceFilters.length > 0) {
    if (!filters.sourceFilters.includes(getSessionSource(session))) return false;
  }
  return true;
}

export function hasActiveSessionFilters(filters: SessionFilterState): boolean {
  return (
    filters.statusFilters.length > 0 ||
    filters.pullRequestFilters.length > 0 ||
    filters.environmentFilters.length > 0 ||
    filters.sourceFilters.length > 0
  );
}

export function filterSessions(sessions: SessionRecord[], filters: SessionFilterState): SessionRecord[] {
  return sessions.filter((session) => matchesSessionFilters(session, filters));
}

export function sortSessions(sessions: SessionRecord[], sortMode: SessionSortMode): SessionRecord[] {
  const copy = [...sessions];
  switch (sortMode) {
    case 'activity':
      return copy.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
    case 'creation':
      return copy.sort((left, right) => right.createdAt.localeCompare(left.createdAt));
    case 'status':
      return copy.sort((left, right) => {
        const priority = getSessionStatusPriority(getSessionDisplayStatus(left)) - getSessionStatusPriority(getSessionDisplayStatus(right));
        return priority !== 0 ? priority : right.updatedAt.localeCompare(left.updatedAt);
      });
    case 'alphabetically-asc':
      return copy.sort((left, right) => formatSessionTitle(left.title).localeCompare(formatSessionTitle(right.title)));
    case 'alphabetically-desc':
      return copy.sort((left, right) => formatSessionTitle(right.title).localeCompare(formatSessionTitle(left.title)));
  }
}

function stateGroupOf(session: SessionRecord): { id: string; label: string } {
  const status = getSessionDisplayStatus(session);
  if (status === 'answer-required' || status === 'failed' || status === 'interrupted' || status === 'paused') {
    return { id: 'needs-attention', label: 'Needs attention' };
  }
  if (status === 'working' || status === 'loading') return { id: 'working', label: 'Working' };
  if (status === 'completed' || status === 'merge-ready' || status === 'agent-merge-updates' || session.hasUnread === true) {
    return { id: 'unread', label: 'Unread' };
  }
  return { id: 'idle', label: 'Idle' };
}

function environmentGroupOf(session: SessionRecord): { id: string; label: string } {
  const location = session.executionLocation ?? 'local';
  if (location === 'local') return { id: 'local', label: 'Local' };
  if (location === 'cloud') return { id: 'cloud', label: 'Cloud' };
  return { id: location, label: location };
}

function repositoryGroupOf(
  session: SessionRecord,
  repositoryNames: Record<string, string> = {},
  workspaceNames: Record<string, string> = {},
): { id: string; label: string } {
  const key = session.repositoryId ?? session.workspaceId;
  if (!key) return { id: NO_REPOSITORY_LABEL, label: NO_REPOSITORY_LABEL };
  const primary = session.repositoryId ? repositoryNames[key] : workspaceNames[key];
  const label = primary ?? workspaceNames[key] ?? repositoryNames[key] ?? key;
  return { id: key, label };
}

function groupBy(
  rows: SessionRecord[],
  getGroup: (session: SessionRecord) => { id: string; label: string },
  prefix: string,
): SessionSection[] {
  const groups = new Map<string, SessionSection>();
  for (const row of rows) {
    const group = getGroup(row);
    let section = groups.get(group.id);
    if (!section) {
      section = { id: `${prefix}:${group.id}`, label: group.label, rows: [] };
      groups.set(group.id, section);
    }
    section.rows.push(row);
  }
  return [...groups.values()];
}

export function projectSessions(
  sessions: SessionRecord[],
  viewMode: SessionViewMode,
  sortMode: SessionSortMode,
  filters: SessionFilterState,
  repositoryNames: Record<string, string> = {},
  workspaceNames: Record<string, string> = {},
): SessionProjection {
  const visible = filterSessions(
    sessions.filter(isSessionVisible),
    filters,
  );
  const sorted = sortSessions(visible, sortMode);
  const pinned = sorted.filter(isSessionPinned).sort((left, right) => {
    if (left.pinnedOrder != null || right.pinnedOrder != null) {
      return (left.pinnedOrder ?? Number.MAX_SAFE_INTEGER) - (right.pinnedOrder ?? Number.MAX_SAFE_INTEGER);
    }
    return right.updatedAt.localeCompare(left.updatedAt);
  });
  const automatic = sorted.filter((session) => !isSessionPinned(session));
  switch (viewMode) {
    case 'flat':
      return { pinned, sections: automatic.length > 0 ? [{ id: 'sessions', label: SESSIONS_SECTION_LABEL, rows: automatic }] : [] };
    case 'grouped':
      return {
        pinned,
        sections: groupBy(automatic, (session) => repositoryGroupOf(session, repositoryNames, workspaceNames), 'repository'),
      };
    case 'state':
      return { pinned, sections: groupBy(automatic, stateGroupOf, 'state') };
    case 'environment':
      return { pinned, sections: groupBy(automatic, environmentGroupOf, 'environment') };
  }
}

export function buildSessionRowAriaLabel(
  name: string,
  badgeLabel: string | null,
  unread: boolean,
  options: { announceIdle?: boolean } = {},
): string {
  const parts = [name];
  if (badgeLabel) parts.push(badgeLabel);
  else if (unread) parts.push('Unread result');
  else if (options.announceIdle) parts.push('Idle');
  return parts.filter(Boolean).join('. ');
}

export function resolveSessionDetailDescription(
  session: SessionRecord,
  detailFields: string[],
  repositoryNames: Record<string, string> = {},
  workspaceNames: Record<string, string> = {},
): string | undefined {
  if (!detailFields.includes('project')) return undefined;
  if (session.repositoryId) {
    return repositoryNames[session.repositoryId] ?? session.repositoryId;
  }
  if (session.workspaceId) {
    return workspaceNames[session.workspaceId] ?? session.workspaceId;
  }
  return undefined;
}

export function sessionRowDescription(session: SessionRecord): string | undefined {
  if (session.lastMessagePreview && session.lastMessagePreview.trim().length > 0) return session.lastMessagePreview.trim();
  if (session.workspaceId) return session.workspaceId;
  return undefined;
}

export function patchFilterList<T>(list: T[], value: T, enabled: boolean): T[] {
  if (enabled) return list.includes(value) ? list : [...list, value];
  return list.filter((entry) => entry !== value);
}

export function patchDetailField(list: SessionDetailField[], field: SessionDetailField, enabled: boolean): SessionDetailField[] {
  if (enabled) return list.includes(field) ? list : [...list, field];
  return list.filter((entry) => entry !== field);
}
