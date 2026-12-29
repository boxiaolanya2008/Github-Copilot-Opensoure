import { invoke } from '@/lib/transport';
import {
  WORK_ITEM_RPC,
  type InboxListResult,
  type InboxMarkAllReadResult,
  type InboxMarkReadResult,
  type Issue,
  type IssueComment,
  type IssueCreateParams,
  type IssueDetail,
  type IssueListParams,
  type IssueListResult,
  type IssueLocator,
  type IssuePatch,
  type IssueUpdateParams,
} from '@shared/domain/workItems';

export function listIssues(params: IssueListParams = {}): Promise<IssueListResult> {
  return invoke<IssueListResult>(WORK_ITEM_RPC.issuesList, params);
}

export function getIssue(locator: IssueLocator): Promise<IssueDetail> {
  return invoke<IssueDetail>(WORK_ITEM_RPC.issuesGet, locator);
}

export function createIssue(params: IssueCreateParams): Promise<Issue> {
  return invoke<Issue>(WORK_ITEM_RPC.issuesCreate, params);
}

export function updateIssue(params: IssueUpdateParams): Promise<Issue> {
  return invoke<Issue>(WORK_ITEM_RPC.issuesUpdate, params);
}

export function closeIssue(locator: IssueLocator): Promise<Issue> {
  return invoke<Issue>(WORK_ITEM_RPC.issuesClose, locator);
}

export function commentOnIssue(locator: IssueLocator, body: string): Promise<IssueComment> {
  return invoke<IssueComment>(WORK_ITEM_RPC.issuesComment, { ...locator, body });
}

export function reopenIssue(locator: IssueLocator, patch: IssuePatch = {}): Promise<Issue> {
  return updateIssue({ ...locator, patch: { ...patch, state: 'open' } });
}

export function listInbox(): Promise<InboxListResult> {
  return invoke<InboxListResult>(WORK_ITEM_RPC.inboxList, {});
}

export function markInboxItemRead(id: string, read = true): Promise<InboxMarkReadResult> {
  return invoke<InboxMarkReadResult>(WORK_ITEM_RPC.inboxMarkRead, { id, read });
}

export function markAllInboxRead(): Promise<InboxMarkAllReadResult> {
  return invoke<InboxMarkAllReadResult>(WORK_ITEM_RPC.inboxMarkAllRead);
}
