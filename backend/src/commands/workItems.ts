import type { DatabaseSync } from 'node:sqlite';
import type { CommandRegistry } from '../registry';
import { getGithubClient, type GithubClient } from '../github/client';
import {
  WORK_ITEM_COMMANDS,
  githubAvatarUrl,
  matchesIssueFilter,
  parseIssueQuery,
  sortIssues,
  type CreateIssueResult,
  type IssueComment,
  type IssueCommentResult,
  type IssueDetail,
  type IssueLabel,
  type IssueListResult,
  type IssueMutationResult,
  type IssueQueryFilter,
  type IssueSummary,
  type RepoAssignee,
} from '../../../shared/src/domain/workItems';

interface Dependencies {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
}

interface IssueRef {
  owner: string;
  repo: string;
}

interface IssueLocation extends IssueRef {
  number: number;
}

interface RawGithubUser {
  login?: unknown;
  avatar_url?: unknown;
  name?: unknown;
}

interface RawGithubIssue {
  number?: unknown;
  title?: unknown;
  state?: unknown;
  state_reason?: unknown;
  user?: RawGithubUser | null;
  labels?: unknown;
  assignees?: unknown;
  comments?: unknown;
  created_at?: unknown;
  updated_at?: unknown;
  closed_at?: unknown;
  body?: unknown;
  html_url?: unknown;
  repository_url?: unknown;
  pull_request?: unknown;
}

const MAX_COMMENT_PAGES = 10;
const LABEL_PAGE_SIZE = 100;
const ISSUE_PAGE_SIZE = 100;

function fail(message: string, code: string): never {
  const error = new Error(message) as Error & { code?: string };
  error.code = code;
  throw error;
}

function hasErrorCode(error: unknown, code: string): boolean {
  return Boolean(error && typeof error === 'object' && (error as { code?: unknown }).code === code);
}

function str(params: Record<string, unknown>, key: string): string {
  const value = params[key];
  return typeof value === 'string' ? value.trim() : '';
}

function positiveInt(value: unknown, fallback: number): number {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
  if (!Number.isFinite(parsed)) return fallback;
  const truncated = Math.trunc(parsed);
  return truncated > 0 ? truncated : fallback;
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      if (typeof entry === 'string') return entry.trim();
      if (entry && typeof entry === 'object' && 'name' in entry) {
        const name = (entry as { name?: unknown }).name;
        return typeof name === 'string' ? name.trim() : '';
      }
      return '';
    })
    .filter((entry) => entry.length > 0);
}

function resolveIssueRef(params: Record<string, unknown>): IssueRef {
  const owner = str(params, 'owner');
  const repo = str(params, 'repo');
  if (!owner || !repo) fail('Select a repository', 'bad_request');
  return { owner, repo };
}

function resolveIssueLocation(params: Record<string, unknown>): IssueLocation {
  const { owner, repo } = resolveIssueRef(params);
  const raw = params.number;
  const number = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() ? Number(raw) : NaN;
  if (!Number.isSafeInteger(number) || number <= 0) fail('Invalid issue reference.', 'bad_request');
  return { owner, repo, number };
}

function resolveRepoRefs(params: Record<string, unknown>): IssueRef[] {
  const owner = str(params, 'owner');
  const repo = str(params, 'repo');
  if (owner && repo) return [{ owner, repo }];
  const refs: IssueRef[] = [];
  for (const entry of stringList(params.repos)) {
    const segments = entry.split('/');
    if (segments.length === 2 && segments[0] && segments[1]) refs.push({ owner: segments[0], repo: segments[1] });
  }
  return refs;
}

function issuePath(ref: IssueLocation): string {
  return `/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}/issues/${ref.number}`;
}

function repoPath(ref: IssueRef, suffix: string): string {
  return `/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}${suffix}`;
}

function normalizeUser(raw: unknown): { login: string; avatarUrl: string | null; name: string | null } {
  if (!raw || typeof raw !== 'object') return { login: '', avatarUrl: null, name: null };
  const record = raw as Record<string, unknown>;
  const login = typeof record.login === 'string' ? record.login.trim() : '';
  const avatarUrl = typeof record.avatar_url === 'string' && record.avatar_url ? record.avatar_url : null;
  const name = typeof record.name === 'string' && record.name.trim() ? record.name.trim() : null;
  return { login, avatarUrl, name };
}

function normalizeLabel(raw: unknown): IssueLabel | null {
  if (typeof raw === 'string') {
    const name = raw.trim();
    return name ? { name, color: 'ededed' } : null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const name = typeof record.name === 'string' ? record.name.trim() : '';
  if (!name) return null;
  const color = typeof record.color === 'string' && record.color.trim() ? record.color.trim().replace(/^#/, '') : 'ededed';
  const description = typeof record.description === 'string' ? record.description : null;
  return { name, color, description };
}

function normalizeLabels(raw: unknown): IssueLabel[] {
  if (!Array.isArray(raw)) return [];
  const labels: IssueLabel[] = [];
  for (const entry of raw) {
    const label = normalizeLabel(entry);
    if (label) labels.push(label);
  }
  return labels;
}

function normalizeAssignees(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const logins: string[] = [];
  for (const entry of raw) {
    if (typeof entry === 'string' && entry.trim()) logins.push(entry.trim());
    else if (entry && typeof entry === 'object' && 'login' in entry) {
      const login = normalizeUser(entry).login;
      if (login) logins.push(login);
    }
  }
  return logins;
}

function repoFromRepositoryUrl(value: string): IssueRef | null {
  let pathname = value;
  try {
    pathname = new URL(value).pathname;
  } catch {
    pathname = value;
  }
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length < 2) return null;
  return { owner: decodeURIComponent(segments[segments.length - 2]), repo: decodeURIComponent(segments[segments.length - 1]) };
}

function normalizeIssue(raw: RawGithubIssue, fallback: IssueRef): IssueDetail {
  const fromUrl = typeof raw.repository_url === 'string' && raw.repository_url ? repoFromRepositoryUrl(raw.repository_url) : null;
  const { owner, repo } = fromUrl ?? fallback;
  const numberValue = typeof raw.number === 'number' ? raw.number : Number(raw.number);
  const number = Number.isFinite(numberValue) ? Math.trunc(numberValue) : 0;
  const state = raw.state === 'closed' ? 'closed' : 'open';
  const author = normalizeUser(raw.user);
  const authorLogin = author.login || 'ghost';
  const createdAt = typeof raw.created_at === 'string' && raw.created_at ? raw.created_at : new Date().toISOString();
  const updatedAt = typeof raw.updated_at === 'string' && raw.updated_at ? raw.updated_at : createdAt;
  const commentCount = typeof raw.comments === 'number' && Number.isFinite(raw.comments) ? raw.comments : 0;
  return {
    kind: 'issue',
    number,
    title: typeof raw.title === 'string' ? raw.title : '',
    state,
    stateReason: typeof raw.state_reason === 'string' ? raw.state_reason : null,
    repoFullName: `${owner}/${repo}`,
    owner,
    repo,
    authorLogin,
    authorAvatarUrl: author.avatarUrl ?? githubAvatarUrl(authorLogin),
    labels: normalizeLabels(raw.labels),
    assignees: normalizeAssignees(raw.assignees),
    commentCount,
    createdAt,
    updatedAt,
    closedAt: typeof raw.closed_at === 'string' && raw.closed_at ? raw.closed_at : null,
    unread: false,
    body: typeof raw.body === 'string' ? raw.body : '',
    htmlUrl:
      typeof raw.html_url === 'string' && raw.html_url
        ? raw.html_url
        : `https://github.com/${owner}/${repo}/issues/${number}`,
    comments: [],
  };
}

function toSummary(issue: IssueDetail): IssueSummary {
  const { body: _body, comments: _comments, htmlUrl: _htmlUrl, ...summary } = issue;
  return summary;
}

function normalizeComment(raw: unknown): IssueComment {
  const record = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const user = normalizeUser(record.user);
  const authorLogin = user.login || 'ghost';
  const createdAt = typeof record.created_at === 'string' && record.created_at ? record.created_at : new Date().toISOString();
  const updatedAt = typeof record.updated_at === 'string' && record.updated_at ? record.updated_at : undefined;
  const comment: IssueComment = {
    id: record.id !== undefined && record.id !== null ? String(record.id) : '',
    authorLogin,
    authorAvatarUrl: user.avatarUrl ?? githubAvatarUrl(authorLogin),
    body: typeof record.body === 'string' ? record.body : '',
    createdAt,
  };
  if (updatedAt && updatedAt !== createdAt) comment.updatedAt = updatedAt;
  return comment;
}

function hasNextPage(headers: Record<string, string>): boolean {
  return typeof headers.link === 'string' && headers.link.includes('rel="next"');
}

async function fetchRawIssue(client: GithubClient, location: IssueLocation): Promise<RawGithubIssue> {
  const response = await client.request<RawGithubIssue>({ method: 'GET', path: issuePath(location) });
  return response.data ?? {};
}

async function fetchComments(client: GithubClient, location: IssueLocation): Promise<IssueComment[]> {
  const comments: IssueComment[] = [];
  for (let page = 1; page <= MAX_COMMENT_PAGES; page += 1) {
    const response = await client.request<unknown>({
      method: 'GET',
      path: `${issuePath(location)}/comments`,
      query: { per_page: ISSUE_PAGE_SIZE, page },
    });
    const rows = Array.isArray(response.data) ? response.data : [];
    for (const row of rows) comments.push(normalizeComment(row));
    if (rows.length < ISSUE_PAGE_SIZE) break;
  }
  return comments;
}

async function fetchIssueDetail(client: GithubClient, location: IssueLocation): Promise<IssueDetail> {
  const [raw, comments] = await Promise.all([fetchRawIssue(client, location), fetchComments(client, location)]);
  const detail = normalizeIssue(raw, location);
  detail.comments = comments;
  if (detail.commentCount === 0 && comments.length > 0) detail.commentCount = comments.length;
  return detail;
}

async function patchIssue(client: GithubClient, location: IssueLocation, body: Record<string, unknown>): Promise<void> {
  await client.request({ method: 'PATCH', path: issuePath(location), body });
}

function quoteQualifier(value: string): string {
  return /\s/.test(value) ? `"${value.replace(/"/g, '')}"` : value;
}

function buildSearchQuery(filter: IssueQueryFilter, repoRefs: IssueRef[]): string {
  const parts = ['is:issue'];
  if (filter.state !== 'all') parts.push(`state:${filter.state}`);
  if (filter.assignee) parts.push(`assignee:${filter.assignee}`);
  if (filter.author) parts.push(`author:${filter.author}`);
  if (filter.mentions) parts.push(`mentions:${filter.mentions}`);
  for (const label of filter.labels) parts.push(`label:${quoteQualifier(label)}`);
  for (const ref of repoRefs) parts.push(`repo:${ref.owner}/${ref.repo}`);
  if (filter.text) parts.push(filter.text);
  return parts.join(' ');
}

async function listRepositoryIssues(
  client: GithubClient,
  repoRefs: IssueRef[],
  filter: IssueQueryFilter,
  page: number,
): Promise<IssueListResult> {
  const collected: IssueDetail[] = [];
  let hasMore = false;
  for (const ref of repoRefs) {
    const response = await client.request<unknown>({
      method: 'GET',
      path: repoPath(ref, '/issues'),
      query: {
        state: filter.state === 'all' ? 'all' : filter.state,
        assignee: filter.assignee || undefined,
        labels: filter.labels.length > 0 ? filter.labels.join(',') : undefined,
        sort: filter.sort,
        direction: filter.order,
        per_page: ISSUE_PAGE_SIZE,
        page,
      },
    });
    if (hasNextPage(response.headers)) hasMore = true;
    const rows = Array.isArray(response.data) ? (response.data as RawGithubIssue[]) : [];
    for (const raw of rows) {
      if (!raw || typeof raw !== 'object' || raw.pull_request) continue;
      const issue = normalizeIssue(raw, ref);
      if (matchesIssueFilter(issue, filter)) collected.push(issue);
    }
  }
  const sorted = sortIssues(collected, filter.sort, filter.order);
  return { issues: sorted.map(toSummary), total: sorted.length, hasMore };
}

async function listSearchedIssues(client: GithubClient, filter: IssueQueryFilter, page: number): Promise<IssueListResult> {
  const response = await client.request<{ total_count?: unknown; items?: unknown }>({
    method: 'GET',
    path: '/search/issues',
    query: {
      q: buildSearchQuery(filter, []),
      sort: filter.sort,
      order: filter.order,
      per_page: 50,
      page,
    },
  });
  const payload = response.data && typeof response.data === 'object' ? response.data : {};
  const rows = Array.isArray(payload.items) ? (payload.items as RawGithubIssue[]) : [];
  const issues: IssueSummary[] = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== 'object' || raw.pull_request) continue;
    const detail = normalizeIssue(raw, { owner: '', repo: '' });
    if (!detail.owner || !detail.repo) continue;
    issues.push(toSummary(detail));
  }
  const totalValue = typeof payload.total_count === 'number' && Number.isFinite(payload.total_count) ? payload.total_count : issues.length;
  const hasMore = hasNextPage(response.headers) || page * 50 < totalValue;
  return { issues, total: totalValue, hasMore };
}

function normalizeLabelResponse(data: unknown): IssueLabel[] {
  if (!Array.isArray(data)) return [];
  const labels: IssueLabel[] = [];
  for (const entry of data) {
    const label = normalizeLabel(entry);
    if (label) labels.push(label);
  }
  return labels;
}

export function registerCommands(registry: CommandRegistry, deps: Dependencies): void {
  const { db, broadcast } = deps;
  const client = getGithubClient({ db });

  const register = (type: string, handler: (params: Record<string, unknown>) => unknown): void => {
    if (!registry.has(type)) registry.register(type, (params) => handler(params));
  };

  const listIssues = async (params: Record<string, unknown>): Promise<IssueListResult> => {
    const viewerLogin = client.getActiveAccount()?.login ?? '';
    const rawQuery = str(params, 'query');
    const includeClosed = params.include_closed === true || params.includeClosed === true;
    const hasExplicitState = /(^|\s)(state|is):/i.test(rawQuery);
    const filter = parseIssueQuery(rawQuery || 'state:open', viewerLogin);
    if (includeClosed && !hasExplicitState) filter.state = 'all';
    const page = positiveInt(params.page, 1);
    const repoRefs = resolveRepoRefs(params);
    if (repoRefs.length > 0) return listRepositoryIssues(client, repoRefs, filter, page);
    return listSearchedIssues(client, filter, page);
  };

  const getIssue = async (params: Record<string, unknown>): Promise<IssueDetail> => {
    const location = resolveIssueLocation(params);
    try {
      return await fetchIssueDetail(client, location);
    } catch (error) {
      if (hasErrorCode(error, 'github_not_found')) fail("Couldn't load this issue. Please try again.", 'not_found');
      throw error;
    }
  };

  const createIssue = async (params: Record<string, unknown>): Promise<CreateIssueResult> => {
    const { owner, repo } = resolveIssueRef(params);
    const title = str(params, 'title');
    if (!title) fail('Add a title', 'bad_request');
    const bodyValue = typeof params.body === 'string' ? params.body : '';
    const assignees = stringList(params.assignees);
    const labels = stringList(params.labels);
    const payload: Record<string, unknown> = { title };
    if (bodyValue.trim().length > 0) payload.body = bodyValue;
    if (assignees.length > 0) payload.assignees = assignees;
    if (labels.length > 0) payload.labels = labels;
    const response = await client.request<RawGithubIssue>({ method: 'POST', path: repoPath({ owner, repo }, '/issues'), body: payload });
    const detail = normalizeIssue(response.data ?? {}, { owner, repo });
    const created = { ...toSummary(detail), htmlUrl: detail.htmlUrl, body: detail.body };
    broadcast({ type: 'issue_created', issue: { ...toSummary(detail), htmlUrl: detail.htmlUrl } });
    return { issue: created };
  };

  const updateIssueTitle = async (params: Record<string, unknown>): Promise<IssueMutationResult> => {
    const location = resolveIssueLocation(params);
    const title = str(params, 'title');
    if (!title) fail('Add a title', 'bad_request');
    if (typeof params.expected_title === 'string') {
      const current = await fetchRawIssue(client, location);
      if ((typeof current.title === 'string' ? current.title : '') !== params.expected_title) {
        fail('This title changed after you started editing. Refresh it before re-applying your edit.', 'conflict');
      }
    }
    await patchIssue(client, location, { title });
    const issue = await fetchIssueDetail(client, location);
    broadcast({ type: 'issue_updated', issue: toSummary(issue) });
    return { issue };
  };

  const updateIssueBody = async (params: Record<string, unknown>): Promise<IssueMutationResult> => {
    const location = resolveIssueLocation(params);
    const body = typeof params.body === 'string' ? params.body : '';
    if (typeof params.expected_body === 'string') {
      const current = await fetchRawIssue(client, location);
      if ((typeof current.body === 'string' ? current.body : '') !== params.expected_body) {
        fail('This issue changed after you started editing. Refresh it before re-applying your edit.', 'conflict');
      }
    }
    await patchIssue(client, location, { body });
    const issue = await fetchIssueDetail(client, location);
    broadcast({ type: 'issue_updated', issue: toSummary(issue) });
    return { issue };
  };

  const setIssueLabels = async (params: Record<string, unknown>): Promise<IssueMutationResult> => {
    const location = resolveIssueLocation(params);
    const labels = stringList(params.labels);
    await client.request({ method: 'PUT', path: `${issuePath(location)}/labels`, body: { labels } });
    const issue = await fetchIssueDetail(client, location);
    broadcast({ type: 'issue_updated', issue: toSummary(issue) });
    return { issue };
  };

  const setIssueAssignees = async (params: Record<string, unknown>): Promise<IssueMutationResult> => {
    const location = resolveIssueLocation(params);
    await patchIssue(client, location, { assignees: stringList(params.assignees) });
    const issue = await fetchIssueDetail(client, location);
    broadcast({ type: 'issue_updated', issue: toSummary(issue) });
    return { issue };
  };

  const closeIssue = async (params: Record<string, unknown>): Promise<IssueMutationResult> => {
    const location = resolveIssueLocation(params);
    const requestedReason = str(params, 'state_reason');
    const stateReason = requestedReason === 'not_planned' ? 'not_planned' : 'completed';
    await patchIssue(client, location, { state: 'closed', state_reason: stateReason });
    const issue = await fetchIssueDetail(client, location);
    broadcast({ type: 'issue_closed', issue: toSummary(issue) });
    return { issue };
  };

  const reopenIssue = async (params: Record<string, unknown>): Promise<IssueMutationResult> => {
    const location = resolveIssueLocation(params);
    await patchIssue(client, location, { state: 'open' });
    const issue = await fetchIssueDetail(client, location);
    broadcast({ type: 'issue_reopened', issue: toSummary(issue) });
    return { issue };
  };

  const updateIssue = async (params: Record<string, unknown>): Promise<IssueMutationResult> => {
    const location = resolveIssueLocation(params);
    const payload: Record<string, unknown> = {};
    if (typeof params.title === 'string' && params.title.trim()) payload.title = params.title.trim();
    if (typeof params.body === 'string') payload.body = params.body;
    if (Array.isArray(params.labels)) payload.labels = stringList(params.labels);
    if (Array.isArray(params.assignees)) payload.assignees = stringList(params.assignees);
    const state = str(params, 'state');
    if (state === 'closed') {
      payload.state = 'closed';
      payload.state_reason = str(params, 'state_reason') === 'not_planned' ? 'not_planned' : 'completed';
    } else if (state === 'open') {
      payload.state = 'open';
    }
    if (Object.keys(payload).length > 0) await patchIssue(client, location, payload);
    const issue = await fetchIssueDetail(client, location);
    broadcast({ type: 'issue_updated', issue: toSummary(issue) });
    return { issue };
  };

  const createIssueComment = async (params: Record<string, unknown>): Promise<IssueCommentResult> => {
    const location = resolveIssueLocation(params);
    const body = typeof params.body === 'string' ? params.body.trim() : '';
    if (!body) fail('Add a comment', 'bad_request');
    const response = await client.request<unknown>({ method: 'POST', path: `${issuePath(location)}/comments`, body: { body } });
    const comment = normalizeComment(response.data);
    const issue = await fetchIssueDetail(client, location);
    broadcast({ type: 'issue_comment_created', owner: location.owner, repo: location.repo, number: location.number, comment });
    return { comment, issue };
  };

  const deleteIssueComment = async (params: Record<string, unknown>): Promise<IssueMutationResult> => {
    const location = resolveIssueLocation(params);
    const rawId = params.comment_id;
    const commentId = typeof rawId === 'number' ? String(rawId) : typeof rawId === 'string' ? rawId.trim() : '';
    if (!commentId) fail('Invalid comment reference.', 'bad_request');
    await client.request({ method: 'DELETE', path: repoPath(location, `/issues/comments/${encodeURIComponent(commentId)}`) });
    const issue = await fetchIssueDetail(client, location);
    broadcast({ type: 'issue_updated', issue: toSummary(issue) });
    return { issue };
  };

  const getRepoAssignees = async (params: Record<string, unknown>): Promise<RepoAssignee[]> => {
    const ref = resolveIssueRef(params);
    const query = str(params, 'query').replace(/^@/, '').toLowerCase();
    try {
      const response = await client.request<unknown>({ method: 'GET', path: repoPath(ref, '/assignees'), query: { per_page: LABEL_PAGE_SIZE } });
      const rows = Array.isArray(response.data) ? (response.data as RawGithubUser[]) : [];
      const assignees: RepoAssignee[] = [];
      for (const row of rows) {
        const user = normalizeUser(row);
        if (!user.login) continue;
        if (query && !user.login.toLowerCase().includes(query) && !(user.name ?? '').toLowerCase().includes(query)) continue;
        const assignee: RepoAssignee = { login: user.login, avatarUrl: user.avatarUrl ?? githubAvatarUrl(user.login) };
        if (user.name) assignee.name = user.name;
        assignees.push(assignee);
      }
      return assignees;
    } catch (error) {
      if (hasErrorCode(error, 'github_not_found') || hasErrorCode(error, 'github_forbidden')) return [];
      throw error;
    }
  };

  const listRepoLabels = async (params: Record<string, unknown>): Promise<IssueLabel[]> => {
    const ref = resolveIssueRef(params);
    try {
      const response = await client.request<unknown>({ method: 'GET', path: repoPath(ref, '/labels'), query: { per_page: LABEL_PAGE_SIZE } });
      return normalizeLabelResponse(response.data);
    } catch (error) {
      if (hasErrorCode(error, 'github_not_found') || hasErrorCode(error, 'github_forbidden')) return [];
      throw error;
    }
  };

  register(WORK_ITEM_COMMANDS.listInboxIssues, listIssues);
  register(WORK_ITEM_COMMANDS.listIssues, listIssues);
  register(WORK_ITEM_COMMANDS.getIssue, getIssue);
  register(WORK_ITEM_COMMANDS.createIssue, createIssue);
  register(WORK_ITEM_COMMANDS.updateIssue, updateIssue);
  register(WORK_ITEM_COMMANDS.updateIssueTitle, updateIssueTitle);
  register(WORK_ITEM_COMMANDS.updateIssueBody, updateIssueBody);
  register(WORK_ITEM_COMMANDS.setIssueLabels, setIssueLabels);
  register(WORK_ITEM_COMMANDS.updateIssueLabels, setIssueLabels);
  register(WORK_ITEM_COMMANDS.setIssueAssignees, setIssueAssignees);
  register(WORK_ITEM_COMMANDS.closeIssue, closeIssue);
  register(WORK_ITEM_COMMANDS.reopenIssue, reopenIssue);
  register(WORK_ITEM_COMMANDS.createIssueComment, createIssueComment);
  register(WORK_ITEM_COMMANDS.deleteIssueComment, deleteIssueComment);
  register(WORK_ITEM_COMMANDS.getRepoAssignees, getRepoAssignees);
  register(WORK_ITEM_COMMANDS.listRepoLabels, listRepoLabels);
  register(WORK_ITEM_COMMANDS.issuesList, listIssues);
  register(WORK_ITEM_COMMANDS.issuesGet, getIssue);
  register(WORK_ITEM_COMMANDS.issuesCreate, createIssue);
  register(WORK_ITEM_COMMANDS.issuesUpdate, updateIssue);
  register(WORK_ITEM_COMMANDS.issuesClose, closeIssue);
}
