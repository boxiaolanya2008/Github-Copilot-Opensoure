import type { DatabaseSync } from 'node:sqlite';
import type { CommandRegistry } from '../registry';
import { listRecords } from '../db';
import { getActiveAccount, getGithubClient, type GithubClient } from '../github/client';
import {
  GLOBAL_SEARCH_COMMAND,
  GLOBAL_SEARCH_GROUP_LABELS,
  GLOBAL_SEARCH_GROUP_TYPES,
  groupSearchResults,
  isGlobalSearchScope,
  type GlobalSearchGroupType,
  type GlobalSearchResultItem,
  type GlobalSearchScope,
  type SearchAllResponse,
} from '../../../shared/src/domain/search';

const LOCAL_RESULT_LIMIT = 20;
const GITHUB_RESULT_LIMIT = 10;
const SNIPPET_LENGTH = 120;
const MESSAGE_COLLECTIONS = ['messages', 'session_messages'] as const;

interface SearchCommandDeps {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
}

interface SessionCandidate {
  id: string;
  title: string;
  cwd: string;
  repo: string;
  updatedAt: string;
  haystack: string[];
}

interface WorkspaceCandidate {
  id: string;
  name: string;
  path: string;
  branch: string;
  repo: string;
  isGit: boolean;
  updatedAt: string;
  haystack: string[];
}

interface RankedResult {
  score: number;
  item: GlobalSearchResultItem;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function firstText(record: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = text(record[key]);
    if (value) return value;
  }
  return '';
}

function tokenize(query: string): string[] {
  return query.trim().toLowerCase().split(/\s+/).filter(Boolean);
}

function fieldIndex(textValue: string, tokens: string[]): number {
  const lower = textValue.toLowerCase();
  let matched = 0;
  for (const token of tokens) {
    const index = lower.indexOf(token);
    if (index === -1) return 0;
    matched += index === 0 ? 6 : 3;
  }
  return matched;
}

function matchScore(title: string, haystack: string[], tokens: string[]): number {
  if (tokens.length === 0) return 0;
  const titleScore = fieldIndex(title, tokens);
  if (titleScore > 0) return titleScore * 3;
  const combined = haystack.join('\n').toLowerCase();
  if (!tokens.every((token) => combined.includes(token))) return 0;
  return 2;
}

function excerpt(content: string, tokens: string[]): string {
  const flat = content.replace(/\s+/g, ' ').trim();
  if (flat.length <= SNIPPET_LENGTH) return flat;
  const lower = flat.toLowerCase();
  let hit = -1;
  for (const token of tokens) {
    const index = lower.indexOf(token);
    if (index !== -1 && (hit === -1 || index < hit)) hit = index;
  }
  if (hit === -1) return `${flat.slice(0, SNIPPET_LENGTH)}…`;
  const start = Math.max(0, hit - 30);
  const end = Math.min(flat.length, start + SNIPPET_LENGTH);
  return `${start > 0 ? '…' : ''}${flat.slice(start, end)}${end < flat.length ? '…' : ''}`;
}

function readSessions(db: DatabaseSync): SessionCandidate[] {
  const sessions: SessionCandidate[] = [];
  for (const raw of listRecords<unknown>(db, 'sessions')) {
    const record = asRecord(raw);
    if (!record) continue;
    const id = firstText(record, ['id', 'session_id', 'sessionId']);
    if (!id) continue;
    const title = firstText(record, ['title', 'promptDerivedTitle', 'name']) || 'Untitled chat';
    const cwd = firstText(record, ['cwd', 'path', 'workingDirectory']);
    const repo = firstText(record, ['repositoryFullName', 'repositoryId', 'repoFullName']);
    const updatedAt = firstText(record, ['updatedAt', 'updated_at', 'createdAt', 'created_at']);
    const preview = firstText(record, ['lastMessagePreview', 'summary']);
    sessions.push({
      id,
      title,
      cwd,
      repo,
      updatedAt,
      haystack: [cwd, repo, preview].filter(Boolean),
    });
  }
  return sessions;
}

function readMessageSnippets(db: DatabaseSync, tokens: string[]): Map<string, string> {
  const snippets = new Map<string, string>();
  if (tokens.length === 0) return snippets;
  for (const collection of MESSAGE_COLLECTIONS) {
    for (const raw of listRecords<unknown>(db, collection)) {
      const record = asRecord(raw);
      if (!record) continue;
      const sessionId = firstText(record, ['sessionId', 'session_id']);
      if (!sessionId || snippets.has(sessionId)) continue;
      const content = typeof record.content === 'string' ? record.content : text(record.content) || text(record.text);
      if (!content) continue;
      const lower = content.toLowerCase();
      if (!tokens.every((token) => lower.includes(token))) continue;
      snippets.set(sessionId, excerpt(content, tokens));
    }
  }
  return snippets;
}

function searchLocalSessions(db: DatabaseSync, tokens: string[]): RankedResult[] {
  const snippets = readMessageSnippets(db, tokens);
  const ranked: RankedResult[] = [];
  for (const session of readSessions(db)) {
    const messageSnippet = snippets.get(session.id);
    const score = matchScore(session.title, session.haystack, tokens);
    if (score <= 0 && !messageSnippet) continue;
    const subtitle = messageSnippet || session.repo || session.cwd || 'Chat';
    ranked.push({
      score: score > 0 ? score : 1,
      item: {
        type: 'session',
        id: session.id,
        title: session.title,
        subtitle,
        route: `/chats/${session.id}`,
        ...(session.updatedAt ? { updatedAt: session.updatedAt } : {}),
      },
    });
  }
  ranked.sort((left, right) => right.score - left.score || right.item.updatedAt?.localeCompare(left.item.updatedAt ?? '') || 0);
  return ranked.slice(0, LOCAL_RESULT_LIMIT);
}

function readWorkspaces(db: DatabaseSync): WorkspaceCandidate[] {
  const workspaces: WorkspaceCandidate[] = [];
  for (const raw of listRecords<unknown>(db, 'workspaces')) {
    const record = asRecord(raw);
    if (!record) continue;
    const id = firstText(record, ['id', 'workspace_id', 'workspaceId']);
    if (!id) continue;
    const path = firstText(record, ['path', 'displayPath', 'workingDirectory', 'cwd']);
    const name = firstText(record, ['name', 'title']) || path || 'Untitled workspace';
    const branch = firstText(record, ['branch', 'baseBranch']);
    const repo = firstText(record, ['repositoryFullName', 'repoFullName', 'repositoryId']);
    const updatedAt = firstText(record, ['updatedAt', 'updated_at', 'createdAt', 'created_at']);
    workspaces.push({
      id,
      name,
      path,
      branch,
      repo,
      isGit: record.isGit === true,
      updatedAt,
      haystack: [path, repo, branch].filter(Boolean),
    });
  }
  return workspaces;
}

function searchLocalWorkspaces(db: DatabaseSync, tokens: string[]): RankedResult[] {
  const ranked: RankedResult[] = [];
  for (const workspace of readWorkspaces(db)) {
    const score = matchScore(workspace.name, workspace.haystack, tokens);
    if (score <= 0) continue;
    const subtitleParts = [workspace.repo, workspace.branch, workspace.path].filter(Boolean);
    ranked.push({
      score,
      item: {
        type: 'workspace',
        id: workspace.id,
        title: workspace.name,
        subtitle: subtitleParts.join(' · ') || 'Workspace',
        route: `/workspaces/${workspace.id}`,
        ...(workspace.updatedAt ? { updatedAt: workspace.updatedAt } : {}),
      },
    });
  }
  ranked.sort((left, right) => right.score - left.score || right.item.updatedAt?.localeCompare(left.item.updatedAt ?? '') || 0);
  return ranked.slice(0, LOCAL_RESULT_LIMIT);
}

function repoFromIssueItem(record: Record<string, unknown>): string {
  const repository = asRecord(record.repository);
  if (repository) {
    const fullName = firstText(repository, ['full_name', 'nameWithOwner']);
    if (fullName) return fullName;
  }
  const repositoryUrl = firstText(record, ['repository_url']);
  const marker = '/repos/';
  const index = repositoryUrl.indexOf(marker);
  if (index !== -1) return repositoryUrl.slice(index + marker.length);
  return '';
}

function parseRepositories(data: unknown): GlobalSearchResultItem[] {
  const items = asRecord(data)?.items;
  if (!Array.isArray(items)) return [];
  const results: GlobalSearchResultItem[] = [];
  for (const raw of items) {
    const record = asRecord(raw);
    if (!record) continue;
    const fullName = firstText(record, ['full_name', 'nameWithOwner']);
    if (!fullName) continue;
    const description = text(record.description);
    const url = text(record.html_url);
    const updatedAt = text(record.updated_at);
    results.push({
      type: 'repository',
      id: `repository:${fullName}`,
      title: fullName,
      subtitle: description || 'Repository',
      repo: fullName,
      route: `/${fullName}`,
      ...(url ? { url } : {}),
      ...(updatedAt ? { updatedAt } : {}),
    });
  }
  return results.slice(0, GITHUB_RESULT_LIMIT);
}

function parseIssueLike(data: unknown, type: 'issue' | 'pull-request'): GlobalSearchResultItem[] {
  const items = asRecord(data)?.items;
  if (!Array.isArray(items)) return [];
  const results: GlobalSearchResultItem[] = [];
  for (const raw of items) {
    const record = asRecord(raw);
    if (!record) continue;
    const number = typeof record.number === 'number' ? record.number : Number(record.number);
    if (!Number.isFinite(number)) continue;
    const repo = repoFromIssueItem(record);
    const title = text(record.title) || `#${number}`;
    const state = text(record.state);
    const url = text(record.html_url);
    const updatedAt = text(record.updated_at);
    const locator = repo ? `${repo}#${number}` : `#${number}`;
    let route: string | undefined;
    if (repo) {
      route = type === 'pull-request' ? `/${repo}/pulls/${number}` : `/issues/${number}?repo=${encodeURIComponent(repo)}`;
    }
    results.push({
      type,
      id: `${type}:${repo}:${number}`,
      title,
      subtitle: state ? `${locator} · ${state}` : locator,
      ...(repo ? { repo } : {}),
      ...(route ? { route } : {}),
      ...(url ? { url } : {}),
      ...(updatedAt ? { updatedAt } : {}),
    });
  }
  return results.slice(0, GITHUB_RESULT_LIMIT);
}

function firstTextMatchFragment(record: Record<string, unknown>): string {
  const matches = record.text_matches;
  if (!Array.isArray(matches)) return '';
  for (const entry of matches) {
    const match = asRecord(entry);
    const fragment = match ? text(match.fragment) : '';
    if (fragment) return fragment.replace(/\s+/g, ' ');
  }
  return '';
}

function parseCodeResults(data: unknown): GlobalSearchResultItem[] {
  const items = asRecord(data)?.items;
  if (!Array.isArray(items)) return [];
  const results: GlobalSearchResultItem[] = [];
  for (const raw of items) {
    const record = asRecord(raw);
    if (!record) continue;
    const path = firstText(record, ['path', 'name']);
    if (!path) continue;
    const repo = repoFromIssueItem(record);
    const url = text(record.html_url);
    const fragment = firstTextMatchFragment(record);
    const subtitleParts = [repo, fragment].filter(Boolean);
    results.push({
      type: 'code',
      id: `code:${repo}:${path}`,
      title: path,
      subtitle: subtitleParts.join(' · ') || 'Code',
      ...(repo ? { repo } : {}),
      ...(url ? { url } : {}),
    });
  }
  return results.slice(0, GITHUB_RESULT_LIMIT);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function searchGitHub(
  client: GithubClient,
  query: string,
  scope: GlobalSearchScope,
  errors: string[],
): Promise<GlobalSearchResultItem[]> {
  const wanted = (group: GlobalSearchGroupType): boolean => scope === 'all' || scope === group;
  const tasks: Array<{ group: GlobalSearchGroupType; run: () => Promise<GlobalSearchResultItem[]> }> = [];

  if (wanted('repositories')) {
    tasks.push({
      group: 'repositories',
      run: async () => {
        const response = await client.request<unknown>({
          path: '/search/repositories',
          query: { q: query, per_page: GITHUB_RESULT_LIMIT },
        });
        return parseRepositories(response.data);
      },
    });
  }
  if (wanted('issues')) {
    tasks.push({
      group: 'issues',
      run: async () => {
        const response = await client.request<unknown>({
          path: '/search/issues',
          query: { q: `is:issue ${query}`, per_page: GITHUB_RESULT_LIMIT },
        });
        return parseIssueLike(response.data, 'issue');
      },
    });
  }
  if (wanted('pull-requests')) {
    tasks.push({
      group: 'pull-requests',
      run: async () => {
        const response = await client.request<unknown>({
          path: '/search/issues',
          query: { q: `is:pr ${query}`, per_page: GITHUB_RESULT_LIMIT },
        });
        return parseIssueLike(response.data, 'pull-request');
      },
    });
  }
  if (wanted('code')) {
    tasks.push({
      group: 'code',
      run: async () => {
        const response = await client.request<unknown>({
          path: '/search/code',
          query: { q: query, per_page: GITHUB_RESULT_LIMIT },
          headers: { Accept: 'application/vnd.github.text-match+json' },
        });
        return parseCodeResults(response.data);
      },
    });
  }

  const settled = await Promise.all(
    tasks.map(async (task) => {
      try {
        return await task.run();
      } catch (error) {
        errors.push(`${GLOBAL_SEARCH_GROUP_LABELS[task.group]}: ${errorMessage(error)}`);
        return [] as GlobalSearchResultItem[];
      }
    }),
  );
  return settled.flat();
}

export async function searchAll(db: DatabaseSync, params: Record<string, unknown>): Promise<SearchAllResponse> {
  const query = typeof params.query === 'string' ? params.query.trim() : '';
  const scope: GlobalSearchScope = isGlobalSearchScope(params.scope) ? params.scope : 'all';
  const account = getActiveAccount(db);
  const githubConnected = Boolean(account?.token);

  if (!query) {
    return { query: '', scope, githubConnected, results: [], groups: [], errors: [] };
  }

  const tokens = tokenize(query);
  const results: GlobalSearchResultItem[] = [];
  if (scope === 'all' || scope === 'sessions') {
    results.push(...searchLocalSessions(db, tokens).map((entry) => entry.item));
  }
  if (scope === 'all' || scope === 'workspaces') {
    results.push(...searchLocalWorkspaces(db, tokens).map((entry) => entry.item));
  }

  const errors: string[] = [];
  if (githubConnected) {
    const client = getGithubClient({ db });
    results.push(...(await searchGitHub(client, query, scope, errors)));
  }

  const order = GLOBAL_SEARCH_GROUP_TYPES.filter((group) => scope === 'all' || group === scope);
  return {
    query,
    scope,
    githubConnected,
    results,
    groups: groupSearchResults(results, order),
    errors,
  };
}

export function registerCommands(registry: CommandRegistry, deps: SearchCommandDeps): void {
  const { db } = deps;
  if (registry.has(GLOBAL_SEARCH_COMMAND)) return;
  registry.register(GLOBAL_SEARCH_COMMAND, async (params) => searchAll(db, params));
}
