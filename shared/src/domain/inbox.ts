import { GITHUB_SIGN_IN_REQUIRED_MESSAGE } from './github';

export const INBOX_COMMANDS = {
  myWorkList: 'mywork_list',
  inboxList: 'inbox_list',
  inboxMarkRead: 'inbox_mark_read',
  inboxMarkAllRead: 'inbox_mark_all_read',
  inboxRespond: 'inbox_respond',
} as const;

export const INBOX_LEGACY_COMMANDS = {
  myWorkList: 'my_work_list',
} as const;

export const INBOX_EVENTS = {
  updated: 'inbox_updated',
} as const;

export const GITHUB_SIGN_IN_MESSAGE = GITHUB_SIGN_IN_REQUIRED_MESSAGE;

export const INBOX_CONNECT_PROMPT = 'Connect your GitHub account to see your work items and notifications.';

export type WorkItemKind =
  | 'issue'
  | 'pull_request'
  | 'discussion'
  | 'release'
  | 'commit'
  | 'check_suite'
  | 'notification';

export type WorkItemState = 'open' | 'closed' | 'merged' | 'draft';

export type MyWorkGroup = 'assigned' | 'review_requested' | 'authored' | 'notifications';

export const MY_WORK_GROUPS: readonly { id: MyWorkGroup; label: string }[] = [
  { id: 'assigned', label: 'Assigned to me' },
  { id: 'review_requested', label: 'Review requested' },
  { id: 'authored', label: 'Authored by me' },
  { id: 'notifications', label: 'Notifications' },
];

const MY_WORK_GROUP_LABELS: Record<MyWorkGroup, string> = {
  assigned: 'Assigned to me',
  review_requested: 'Review requested',
  authored: 'Authored by me',
  notifications: 'Notifications',
};

const WORK_ITEM_KIND_LABELS: Record<WorkItemKind, string> = {
  issue: 'Issue',
  pull_request: 'Pull request',
  discussion: 'Discussion',
  release: 'Release',
  commit: 'Commit',
  check_suite: 'Check suite',
  notification: 'Notification',
};

export const INBOX_REASON_LABELS: Record<string, string> = {
  assign: 'Assigned',
  author: 'Author',
  ci_activity: 'CI activity',
  comment: 'Comment',
  manual: 'Subscribed',
  mention: 'Mentioned',
  review_requested: 'Review requested',
  security_alert: 'Security alert',
  state_change: 'State changed',
  subscribed: 'Subscribed',
  team_mention: 'Team mentioned',
  invited: 'Invitation',
  approval_requested: 'Approval requested',
  workflow_approval: 'Workflow approval',
};

export function myWorkGroupLabel(group: MyWorkGroup): string {
  return MY_WORK_GROUP_LABELS[group];
}

export function workItemKindLabel(kind: WorkItemKind): string {
  return WORK_ITEM_KIND_LABELS[kind];
}

export function inboxReasonLabel(reason: string): string {
  const key = reason.toLowerCase();
  if (INBOX_REASON_LABELS[key]) return INBOX_REASON_LABELS[key];
  return key
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export interface WorkItemLabel {
  name: string;
  color: string;
}

export interface MyWorkItem {
  id: string;
  kind: WorkItemKind;
  kindLabel: string;
  group: MyWorkGroup;
  number: number | null;
  title: string;
  state: WorkItemState;
  repoFullName: string;
  authorLogin: string;
  authorAvatarUrl: string | null;
  labels: WorkItemLabel[];
  assignees: string[];
  commentCount: number;
  createdAt: string;
  updatedAt: string;
  htmlUrl: string;
  isDraft: boolean;
  unread: boolean;
  notificationId: string | null;
  reason: string | null;
  reasonLabel: string | null;
}

export interface MyWorkCounts {
  total: number;
  unread: number;
  assigned: number;
  reviewRequested: number;
  authored: number;
  notifications: number;
}

export interface MyWorkGroupSummary {
  group: MyWorkGroup;
  label: string;
  count: number;
  unread: number;
}

export interface MyWorkListResult {
  signedIn: boolean;
  login: string | null;
  avatarUrl: string | null;
  items: MyWorkItem[];
  counts: MyWorkCounts;
  groups: MyWorkGroupSummary[];
  errors: Partial<Record<MyWorkGroup, string>>;
  message: string | null;
  fetchedAt: string;
}

export interface InboxNotification {
  id: string;
  kind: WorkItemKind;
  kindLabel: string;
  title: string;
  repoFullName: string;
  owner: string;
  repo: string;
  number: number | null;
  reason: string;
  reasonLabel: string;
  unread: boolean;
  updatedAt: string;
  htmlUrl: string;
  apiUrl: string;
  subjectType: string;
}

export interface InboxListResult {
  signedIn: boolean;
  login: string | null;
  items: InboxNotification[];
  unread: number;
  total: number;
  all: boolean;
  message: string | null;
  fetchedAt: string;
}

export interface InboxMarkReadResult {
  ok: boolean;
  id: string | null;
}

export interface InboxMarkAllReadResult {
  ok: boolean;
  lastReadAt: string;
}

export interface InboxReplyComment {
  id: string;
  htmlUrl: string | null;
  body: string;
  authorLogin: string;
  authorAvatarUrl: string | null;
  createdAt: string;
}

export interface InboxRespondInput {
  id?: string;
  repoFullName?: string;
  number?: number;
  body: string;
}

export interface InboxRespondResult {
  ok: boolean;
  itemId: string | null;
  comment: InboxReplyComment;
}

export function emptyMyWorkCounts(): MyWorkCounts {
  return { total: 0, unread: 0, assigned: 0, reviewRequested: 0, authored: 0, notifications: 0 };
}

export function emptyMyWorkGroups(): MyWorkGroupSummary[] {
  return MY_WORK_GROUPS.map((group) => ({ group: group.id, label: group.label, count: 0, unread: 0 }));
}

export function myWorkItemRoutePath(item: Pick<MyWorkItem, 'kind' | 'number' | 'repoFullName'>): string | null {
  if (item.number === null || !item.repoFullName.includes('/')) return null;
  if (item.kind === 'issue') return `/issues/${item.number}?repo=${encodeURIComponent(item.repoFullName)}`;
  if (item.kind === 'pull_request') return `/${item.repoFullName}/pulls/${item.number}`;
  return null;
}

export function inboxNotificationRoutePath(item: Pick<InboxNotification, 'kind' | 'number' | 'repoFullName'>): string | null {
  return myWorkItemRoutePath(item);
}

export type MyWorkSortField = 'updated' | 'created';
export type MyWorkSortDirection = 'asc' | 'desc';

export interface MyWorkQueryFilter {
  group: MyWorkGroup | null;
  kind: WorkItemKind | null;
  states: WorkItemState[];
  repo: string | null;
  author: string | null;
  assignee: string | null;
  labels: string[];
  reason: string | null;
  unreadOnly: boolean;
  readOnly: boolean;
  text: string;
  sort: MyWorkSortField;
  order: MyWorkSortDirection;
}

function normalizeGroupToken(value: string): MyWorkGroup | null {
  switch (value) {
    case 'assigned':
      return 'assigned';
    case 'review_requested':
    case 'review-requested':
    case 'review':
    case 'review-requested-by-me':
      return 'review_requested';
    case 'authored':
    case 'created':
    case 'author':
      return 'authored';
    case 'notifications':
    case 'notification':
      return 'notifications';
    default:
      return null;
  }
}

function normalizeKindToken(value: string): WorkItemKind | null {
  switch (value) {
    case 'issue':
      return 'issue';
    case 'pr':
    case 'pull':
    case 'pull_request':
    case 'pull-request':
      return 'pull_request';
    case 'discussion':
      return 'discussion';
    case 'release':
      return 'release';
    case 'commit':
      return 'commit';
    case 'check_suite':
    case 'check-suite':
      return 'check_suite';
    case 'notification':
      return 'notification';
    default:
      return null;
  }
}

function normalizeStateToken(value: string): WorkItemState | null {
  if (value === 'open' || value === 'closed' || value === 'merged' || value === 'draft') return value;
  return null;
}

function resolveHandle(value: string, viewerLogin: string | null | undefined): string | null {
  const lower = value.toLowerCase();
  if (lower === '@me' || lower === 'me') return viewerLogin ? viewerLogin.toLowerCase() : null;
  return lower;
}

export function parseMyWorkQuery(query: string, viewerLogin?: string | null): MyWorkQueryFilter {
  const filter: MyWorkQueryFilter = {
    group: null,
    kind: null,
    states: [],
    repo: null,
    author: null,
    assignee: null,
    labels: [],
    reason: null,
    unreadOnly: false,
    readOnly: false,
    text: '',
    sort: 'updated',
    order: 'desc',
  };
  const textTokens: string[] = [];
  for (const token of query.trim().split(/\s+/).filter(Boolean)) {
    const colon = token.indexOf(':');
    if (colon <= 0) {
      textTokens.push(token);
      continue;
    }
    const key = token.slice(0, colon).toLowerCase();
    const value = token.slice(colon + 1);
    const lower = value.toLowerCase();
    switch (key) {
      case 'group': {
        const group = normalizeGroupToken(lower);
        if (group) filter.group = group;
        break;
      }
      case 'kind': {
        const kind = normalizeKindToken(lower);
        if (kind) filter.kind = kind;
        break;
      }
      case 'state':
      case 'status': {
        const state = normalizeStateToken(lower);
        if (state && !filter.states.includes(state)) filter.states.push(state);
        break;
      }
      case 'is': {
        if (lower === 'unread') filter.unreadOnly = true;
        else if (lower === 'read') filter.readOnly = true;
        else {
          const kind = normalizeKindToken(lower);
          const state = normalizeStateToken(lower);
          if (kind) filter.kind = kind;
          else if (state && !filter.states.includes(state)) filter.states.push(state);
          else if (lower === 'assigned') filter.group = 'assigned';
          else if (lower === 'authored' || lower === 'created') filter.group = 'authored';
          else if (lower === 'review-requested' || lower === 'review_requested') filter.group = 'review_requested';
          else if (lower === 'notification' || lower === 'notifications') filter.group = 'notifications';
          else textTokens.push(token);
        }
        break;
      }
      case 'repo': {
        const repo = value.replace(/^https?:\/\/[^/]+\//, '').replace(/^\/+|\/+$/g, '').toLowerCase();
        if (repo.includes('/')) filter.repo = repo;
        break;
      }
      case 'author':
      case 'user':
      case 'org': {
        const author = resolveHandle(value, viewerLogin);
        if (author) filter.author = author;
        break;
      }
      case 'assignee': {
        const assignee = resolveHandle(value, viewerLogin);
        if (assignee) filter.assignee = assignee;
        break;
      }
      case 'label': {
        if (value) filter.labels.push(value.toLowerCase());
        break;
      }
      case 'reason': {
        if (lower) filter.reason = lower;
        break;
      }
      case 'unread': {
        if (lower === 'true' || lower === '1') filter.unreadOnly = true;
        else if (lower === 'false' || lower === '0') filter.readOnly = true;
        break;
      }
      case 'sort': {
        if (lower === 'updated' || lower === 'created') filter.sort = lower;
        break;
      }
      case 'order': {
        if (lower === 'asc' || lower === 'desc') filter.order = lower;
        break;
      }
      default:
        textTokens.push(token);
    }
  }
  filter.text = textTokens.join(' ').trim();
  return filter;
}

export function matchesMyWorkItem(item: MyWorkItem, filter: MyWorkQueryFilter): boolean {
  if (filter.group && item.group !== filter.group) return false;
  if (filter.kind && item.kind !== filter.kind) return false;
  if (filter.states.length > 0 && !filter.states.includes(item.state)) return false;
  if (filter.repo && item.repoFullName.toLowerCase() !== filter.repo) return false;
  if (filter.author && item.authorLogin.toLowerCase() !== filter.author) return false;
  if (filter.assignee && !item.assignees.some((login) => login.toLowerCase() === filter.assignee)) return false;
  if (filter.labels.length > 0) {
    const names = new Set(item.labels.map((label) => label.name.toLowerCase()));
    if (!filter.labels.every((name) => names.has(name))) return false;
  }
  if (filter.reason && (item.reason ?? '').toLowerCase() !== filter.reason) return false;
  if (filter.unreadOnly && !item.unread) return false;
  if (filter.readOnly && item.unread) return false;
  if (filter.text) {
    const needle = filter.text.toLowerCase();
    const haystack = [
      item.title,
      item.repoFullName,
      item.number !== null ? `#${item.number}` : '',
      item.kindLabel,
      item.reasonLabel ?? '',
      item.authorLogin,
      ...item.labels.map((label) => label.name),
    ]
      .join(' ')
      .toLowerCase();
    if (!haystack.includes(needle)) return false;
  }
  return true;
}

export function sortMyWorkItems(items: MyWorkItem[], sort: MyWorkSortField, order: MyWorkSortDirection): MyWorkItem[] {
  const direction = order === 'asc' ? 1 : -1;
  return [...items].sort((left, right) => {
    const leftTime = Date.parse(sort === 'created' ? left.createdAt : left.updatedAt);
    const rightTime = Date.parse(sort === 'created' ? right.createdAt : right.updatedAt);
    const leftValue = Number.isFinite(leftTime) ? leftTime : 0;
    const rightValue = Number.isFinite(rightTime) ? rightTime : 0;
    if (leftValue !== rightValue) return (leftValue - rightValue) * direction;
    return left.id.localeCompare(right.id);
  });
}

export function filterAndSortMyWorkItems(items: MyWorkItem[], query: string, viewerLogin?: string | null): MyWorkItem[] {
  const filter = parseMyWorkQuery(query, viewerLogin);
  return sortMyWorkItems(
    items.filter((item) => matchesMyWorkItem(item, filter)),
    filter.sort,
    filter.order,
  );
}
