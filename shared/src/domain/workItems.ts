export type IssueState = 'open' | 'closed';
export type IssueSortField = 'updated' | 'created' | 'comments';
export type SortDirection = 'asc' | 'desc';

export interface IssueLabel {
  name: string;
  color: string;
  description?: string | null;
}

export interface IssueSummary {
  kind: 'issue';
  number: number;
  title: string;
  state: IssueState;
  stateReason?: string | null;
  repoFullName: string;
  owner: string;
  repo: string;
  authorLogin: string;
  authorAvatarUrl?: string;
  labels: IssueLabel[];
  assignees: string[];
  commentCount: number;
  createdAt: string;
  updatedAt: string;
  closedAt?: string | null;
  unread: boolean;
}

export interface IssueComment {
  id: string;
  authorLogin: string;
  authorAvatarUrl?: string;
  body: string;
  createdAt: string;
  updatedAt?: string;
}

export interface IssueDetail extends IssueSummary {
  body: string;
  htmlUrl: string;
  comments: IssueComment[];
}

export interface IssueListParams {
  query?: string;
  repos?: string[];
  account_id?: string;
  include_closed?: boolean;
  request_id?: string;
  page?: number;
  per_page?: number;
}

export interface IssueListResult {
  issues: IssueSummary[];
  total: number;
  hasMore: boolean;
}

export interface CreateIssueInput {
  owner: string;
  repo: string;
  account_id?: string;
  title: string;
  body?: string;
  assignees?: string[];
  labels?: string[];
  is_sub_issue?: boolean;
}

export interface CreateIssueResult {
  issue: IssueSummary & { htmlUrl: string; body: string };
}

export interface IssueMutationResult {
  issue: IssueDetail;
}

export interface IssueCommentResult {
  comment: IssueComment;
  issue: IssueDetail;
}

export interface RepoAssignee {
  login: string;
  name?: string;
  avatarUrl?: string;
  isCopilot?: boolean;
}

export interface SavedWorkView {
  id: string;
  name: string;
  itemType: 'issue' | 'pull_request';
  query: string;
  builtIn?: boolean;
  unreadOnly?: boolean;
}

export interface MyWorkCounts {
  open: number;
  closed: number;
  unread: number;
  total: number;
  assigned: number;
}

export interface MyWorkListResult {
  views: SavedWorkView[];
  counts: MyWorkCounts;
}

export type InboxItemKind = 'approval' | 'failing_check' | 'question' | 'missing_secret' | 'dependency' | 'permission';

export interface InboxItemChoice {
  id: string;
  label: string;
}

export interface InboxItemResolution {
  kind: 'permission' | 'input' | 'input_decline';
  approved?: boolean;
  answer?: string;
}

export interface InboxItem {
  id: string;
  kind: InboxItemKind;
  kindLabel: string;
  title: string;
  detail?: string;
  repoFullName?: string;
  issueNumber?: number;
  sessionTitle?: string;
  choices: InboxItemChoice[];
  allowFreeform: boolean;
  read: boolean;
  resolved: boolean;
  createdAt: string;
  resolution?: InboxItemResolution;
}

export interface InboxListResult {
  items: InboxItem[];
  unread: number;
  total: number;
}

export interface InboxRespondInput {
  id: string;
  kind: 'permission' | 'choice' | 'freeform' | 'skip';
  approved?: boolean;
  choice?: string;
  text?: string;
}

export interface InboxRespondResult {
  item: InboxItem;
}

export const WORK_ITEM_COMMANDS = {
  listInboxIssues: 'list_inbox_issues',
  listIssues: 'list_issues',
  getIssue: 'get_issue',
  createIssue: 'create_issue',
  updateIssue: 'update_issue',
  updateIssueTitle: 'update_issue_title',
  updateIssueBody: 'update_issue_body',
  setIssueLabels: 'set_issue_labels',
  updateIssueLabels: 'update_issue_labels',
  setIssueAssignees: 'set_issue_assignees',
  closeIssue: 'close_issue',
  reopenIssue: 'reopen_issue',
  createIssueComment: 'create_issue_comment',
  deleteIssueComment: 'delete_issue_comment',
  getRepoAssignees: 'get_repo_assignees',
  listRepoLabels: 'list_repo_labels',
  myWorkList: 'my_work_list',
  inboxList: 'inbox_list',
  inboxRespond: 'inbox_respond',
  inboxMarkRead: 'inbox_mark_read',
  issuesList: 'issues_list',
  issuesGet: 'issues_get',
  issuesCreate: 'issues_create',
  issuesUpdate: 'issues_update',
  issuesClose: 'issues_close',
} as const;

export const INBOX_KIND_LABELS: Record<InboxItemKind, string> = {
  approval: 'Approval needed',
  failing_check: 'Failing check',
  question: 'Question',
  missing_secret: 'Missing secret',
  dependency: 'Waiting on a dependency',
  permission: 'Permission',
};

export const BUILT_IN_MY_WORK_VIEWS: SavedWorkView[] = [
  { id: 'section-issues-assigned', name: 'Assigned to me', itemType: 'issue', query: 'state:open assignee:@me', builtIn: true },
  { id: 'section-issues-created', name: 'Created by me', itemType: 'issue', query: 'state:open author:@me', builtIn: true },
  { id: 'section-issues-mentioning', name: 'Mentioning me', itemType: 'issue', query: 'state:open mentions:@me', builtIn: true },
  { id: 'section-issues-done', name: 'Done', itemType: 'issue', query: 'state:closed assignee:@me', builtIn: true },
];

export const REPOSITORY_BUILT_IN_ISSUE_VIEWS: SavedWorkView[] = [
  { id: 'repository-issues-open', name: 'Open issues', itemType: 'issue', query: 'state:open', builtIn: true },
  { id: 'repository-issues-assigned', name: 'Assigned to me', itemType: 'issue', query: 'state:open assignee:@me', builtIn: true },
  { id: 'repository-issues-closed', name: 'Closed issues', itemType: 'issue', query: 'state:closed', builtIn: true },
];

export interface IssueQueryFilter {
  state: IssueState | 'all';
  assignee?: string;
  author?: string;
  mentions?: string;
  labels: string[];
  text: string;
  sort: IssueSortField;
  order: SortDirection;
}

function resolveHandle(value: string, viewerLogin: string): string | undefined {
  const lower = value.toLowerCase();
  if (lower === '@me' || lower === 'me') {
    const login = viewerLogin.trim().toLowerCase();
    return login || undefined;
  }
  return lower;
}

export function parseIssueQuery(query: string, viewerLogin: string = ''): IssueQueryFilter {
  const filter: IssueQueryFilter = { state: 'open', labels: [], text: '', sort: 'updated', order: 'desc' };
  const tokens = query.trim().split(/\s+/).filter(Boolean);
  const textTokens: string[] = [];
  for (const token of tokens) {
    const colon = token.indexOf(':');
    if (colon <= 0) {
      textTokens.push(token);
      continue;
    }
    const key = token.slice(0, colon).toLowerCase();
    const rawValue = token.slice(colon + 1);
    const value = rawValue.toLowerCase();
    switch (key) {
      case 'state':
        if (value === 'open' || value === 'closed') filter.state = value;
        break;
      case 'is':
        if (value === 'open' || value === 'closed') filter.state = value;
        else if (value === 'issue') filter.state = filter.state;
        else textTokens.push(token);
        break;
      case 'assignee': {
        const handle = resolveHandle(rawValue, viewerLogin);
        if (handle) filter.assignee = handle;
        break;
      }
      case 'author': {
        const handle = resolveHandle(rawValue, viewerLogin);
        if (handle) filter.author = handle;
        break;
      }
      case 'mentions': {
        const handle = resolveHandle(rawValue, viewerLogin);
        if (handle) filter.mentions = handle;
        break;
      }
      case 'label':
        if (rawValue) filter.labels.push(rawValue);
        break;
      case 'sort':
        if (value === 'updated' || value === 'created' || value === 'comments') filter.sort = value;
        break;
      case 'order':
        if (value === 'asc' || value === 'desc') filter.order = value;
        break;
      default:
        textTokens.push(token);
    }
  }
  filter.text = textTokens.join(' ').trim();
  return filter;
}

export function issueMentionsLogin(issue: IssueSummary & { body?: string }, login: string): boolean {
  const needle = `@${login.toLowerCase()}`;
  return (issue.body ?? '').toLowerCase().includes(needle);
}

export function matchesIssueFilter(issue: IssueSummary & { body?: string }, filter: IssueQueryFilter): boolean {
  if (filter.state !== 'all' && issue.state !== filter.state) return false;
  if (filter.assignee && !issue.assignees.some((login) => login.toLowerCase() === filter.assignee)) return false;
  if (filter.author && issue.authorLogin.toLowerCase() !== filter.author) return false;
  if (filter.mentions) {
    const login = filter.mentions;
    const mentioned = issueMentionsLogin(issue, login) || issue.assignees.some((a) => a.toLowerCase() === login);
    if (!mentioned) return false;
  }
  if (filter.labels.length > 0) {
    const names = new Set(issue.labels.map((label) => label.name.toLowerCase()));
    if (!filter.labels.every((name) => names.has(name.toLowerCase()))) return false;
  }
  if (filter.text) {
    const needle = filter.text.toLowerCase();
    const haystack = `${issue.title} ${issue.repoFullName} #${issue.number} ${issue.labels.map((l) => l.name).join(' ')}`.toLowerCase();
    if (!haystack.includes(needle)) return false;
  }
  return true;
}

export function sortIssues<T extends IssueSummary>(issues: T[], sort: IssueSortField, order: SortDirection): T[] {
  const direction = order === 'asc' ? 1 : -1;
  return [...issues].sort((left, right) => {
    if (sort === 'comments') return (left.commentCount - right.commentCount) * direction;
    if (sort === 'created') return (Date.parse(left.createdAt) - Date.parse(right.createdAt)) * direction;
    return (Date.parse(left.updatedAt) - Date.parse(right.updatedAt)) * direction;
  });
}

export function filterAndSortIssues<T extends IssueSummary & { body?: string }>(issues: T[], query: string, viewerLogin: string = ''): T[] {
  const filter = parseIssueQuery(query, viewerLogin);
  return sortIssues(issues.filter((issue) => matchesIssueFilter(issue, filter)), filter.sort, filter.order);
}

export function githubAvatarUrl(login: string, size = 40): string {
  return `https://avatars.githubusercontent.com/${encodeURIComponent(login)}?size=${size}`;
}

export function issueKey(owner: string, repo: string, number: number): string {
  return `${owner}/${repo}#${number}`;
}

export function issueHtmlUrl(owner: string, repo: string, number: number): string {
  return `https://github.com/${owner}/${repo}/issues/${number}`;
}
