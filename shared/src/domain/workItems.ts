export type IssueState = 'open' | 'closed';

export interface Issue {
  id: string;
  repoId: string;
  number: number;
  title: string;
  body: string;
  author: string;
  state: IssueState;
  labels: string[];
  assignees: string[];
  commentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface IssueComment {
  id: string;
  repoId: string;
  issueNumber: number;
  author: string;
  body: string;
  createdAt: string;
}

export interface IssueRepositoryFacet {
  id: string;
  openCount: number;
  totalCount: number;
}

export interface IssueListParams {
  repo?: string;
  state?: IssueState | 'all';
  label?: string;
  search?: string;
}

export interface IssueListResult {
  items: Issue[];
  repositories: IssueRepositoryFacet[];
  labels: string[];
}

export interface IssueLocator {
  number: number;
  repo?: string;
}

export interface IssueDetail {
  issue: Issue;
  comments: IssueComment[];
}

export interface IssueCreateParams {
  repo: string;
  title: string;
  body?: string;
  labels?: string[];
  assignees?: string[];
}

export interface IssuePatch {
  title?: string;
  body?: string;
  state?: IssueState;
  labels?: string[];
  assignees?: string[];
}

export interface IssueUpdateParams extends IssueLocator {
  patch: IssuePatch;
}

export interface IssueCommentParams extends IssueLocator {
  body: string;
}

export interface IssueChangedEvent {
  repoId: string;
  number: number;
}

export type WorkItemKind = 'issue' | 'pull_request' | 'review_request' | 'security_alert';
export type WorkItemStatus = 'todo' | 'in_progress' | 'in_review' | 'done';
export type WorkItemPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface WorkItem {
  id: string;
  kind: WorkItemKind;
  title: string;
  subtitle: string;
  repoId: string;
  status: WorkItemStatus;
  priority: WorkItemPriority;
  dueAt: string | null;
  updatedAt: string;
}

export interface WorkItemPatch {
  title?: string;
  subtitle?: string;
  status?: WorkItemStatus;
  priority?: WorkItemPriority;
  dueAt?: string | null;
}

export interface MyWorkListResult {
  items: WorkItem[];
}

export interface MyWorkUpdateParams {
  id: string;
  patch: WorkItemPatch;
}

export type InboxKind =
  | 'mention'
  | 'review_request'
  | 'assignment'
  | 'comment'
  | 'ci_failure'
  | 'security_alert';

export interface InboxItem {
  id: string;
  kind: InboxKind;
  title: string;
  source: string;
  read: boolean;
  createdAt: string;
}

export interface InboxListParams {
  kind?: InboxKind | 'all';
}

export interface InboxListResult {
  items: InboxItem[];
  unreadCount: number;
}

export interface InboxMarkReadParams {
  id: string;
  read?: boolean;
}

export interface InboxMarkReadResult {
  item: InboxItem;
  unreadCount: number;
}

export interface InboxMarkAllReadResult {
  markedCount: number;
  unreadCount: number;
}

export const ISSUE_STATE_LABELS: Record<IssueState, string> = {
  open: 'Open',
  closed: 'Closed',
};

export const WORK_ITEM_KINDS: WorkItemKind[] = ['issue', 'pull_request', 'review_request', 'security_alert'];

export const WORK_ITEM_STATUS_ORDER: WorkItemStatus[] = ['todo', 'in_progress', 'in_review', 'done'];

export const WORK_ITEM_STATUS_LABELS: Record<WorkItemStatus, string> = {
  todo: 'To do',
  in_progress: 'In progress',
  in_review: 'In review',
  done: 'Done',
};

export const WORK_ITEM_PRIORITY_ORDER: WorkItemPriority[] = ['urgent', 'high', 'medium', 'low'];

export const WORK_ITEM_PRIORITY_LABELS: Record<WorkItemPriority, string> = {
  urgent: 'Urgent',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

export const WORK_ITEM_KIND_LABELS: Record<WorkItemKind, string> = {
  issue: 'Issue',
  pull_request: 'Pull request',
  review_request: 'Review request',
  security_alert: 'Security alert',
};

export const INBOX_KIND_ORDER: InboxKind[] = [
  'mention',
  'review_request',
  'assignment',
  'comment',
  'ci_failure',
  'security_alert',
];

export const INBOX_KIND_LABELS: Record<InboxKind, string> = {
  mention: 'Mention',
  review_request: 'Review request',
  assignment: 'Assignment',
  comment: 'Comment',
  ci_failure: 'Failing check',
  security_alert: 'Security alert',
};

export const WORK_ITEM_RPC = {
  issuesList: 'issues.list',
  issuesGet: 'issues.get',
  issuesCreate: 'issues.create',
  issuesUpdate: 'issues.update',
  issuesClose: 'issues.close',
  issuesComment: 'issues.comment',
  myWorkList: 'mywork.list',
  myWorkUpdate: 'mywork.update',
  inboxList: 'inbox.list',
  inboxMarkRead: 'inbox.markRead',
  inboxMarkAllRead: 'inbox.markAllRead',
} as const;

export const WORK_ITEM_EVENTS = {
  issuesChanged: 'issues.changed',
  myWorkChanged: 'mywork.changed',
  inboxChanged: 'inbox.changed',
} as const;
