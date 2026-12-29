import { createHash } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { CommandContext, CommandRegistry } from '../registry';
import {
  REPOSITORY_COMMANDS,
  type RepositoryActivityWeek,
  type RepositoryCommit,
  type RepositoryCommitDetail,
  type RepositoryCommitFile,
  type RepositoryCommitMetadataResult,
  type RepositoryContributor,
  type RepositoryCoauthor,
  type RepositoryCodeResult,
  type RepositoryCreateInput,
  type RepositoryDirectoryResult,
  type RepositoryFileEntry,
  type RepositoryFileLastCommit,
  type RepositoryFileResult,
  type RepositoryLanguage,
  type RepositoryLatestCommit,
  type RepositoryListResult,
  type RepositoryMetadata,
  type RepositorySummary,
} from '../../../shared/src/domain/repositories';

const COLLECTION = 'repositories';
const GITHUB = 'https://github.com';
const DEFAULT_BRANCH = 'main';
const DAY_SECONDS = 86400;
const WEEK_SECONDS = 7 * DAY_SECONDS;

interface StoredFile {
  path: string;
  content: string;
  encoding?: 'utf8' | 'base64';
  mediaType?: string;
}

interface StoredChange {
  path: string;
  oldPath?: string;
  status: RepositoryCommitFile['status'];
  additions: number;
  deletions: number;
  patch: string;
}

interface StoredCommit {
  sha: string;
  message: string;
  committedAt: string;
  authorName: string;
  authorLogin: string;
  authorAvatarUrl: string;
  coauthors?: RepositoryCoauthor[];
  parentShas: string[];
  pullRequestNumber?: number | null;
  pullRequestBaseRef?: string | null;
  signature?: { state: string } | null;
  changes: StoredChange[];
}

interface StoredRepository {
  summary: RepositorySummary;
  homepageUrl: string | null;
  topics: string[];
  license: { name: string; spdxId: string | null } | null;
  release: RepositoryMetadata['release'];
  releaseCount: number;
  files: StoredFile[];
  commits: StoredCommit[];
  branches: string[];
  languages: RepositoryLanguage[];
}

type Params = Record<string, unknown>;
type Handler = (params: Params, ctx: CommandContext) => unknown;

function repoError(message: string, code = 'bad_request'): Error & { code: string } {
  const error = new Error(message) as Error & { code: string };
  error.code = code;
  return error;
}

function summaryFromRecord(record: Record<string, unknown>): RepositorySummary {
  const owner = String(record.owner ?? record.githubOwner ?? '');
  const name = String(record.name ?? record.githubRepo ?? '');
  const fullName = typeof record.fullName === 'string' && record.fullName ? record.fullName : `${owner}/${name}`;
  const updatedAt = typeof record.updatedAt === 'string' ? record.updatedAt : new Date().toISOString();
  return {
    id: typeof record.id === 'string' && record.id ? record.id : fullName,
    name,
    owner,
    fullName,
    description: typeof record.description === 'string' ? record.description : null,
    defaultBranch: typeof record.defaultBranch === 'string' && record.defaultBranch ? record.defaultBranch : DEFAULT_BRANCH,
    isPrivate: record.isPrivate === true || record.visibility === 'private' || record.private === true,
    isArchived: record.isArchived === true || record.archived === true,
    archivedAt: typeof record.archivedAt === 'string' ? record.archivedAt : null,
    htmlUrl: typeof record.htmlUrl === 'string' && record.htmlUrl ? record.htmlUrl : `${GITHUB}/${fullName}`,
    githubAccountId:
      typeof record.githubAccountId === 'string'
        ? record.githubAccountId
        : typeof record.accountId === 'string'
          ? record.accountId
          : undefined,
    githubHost: typeof record.githubHost === 'string' ? record.githubHost : 'github.com',
    language: typeof record.language === 'string' ? record.language : null,
    stars: typeof record.stars === 'number' ? record.stars : 0,
    forks: typeof record.forks === 'number' ? record.forks : 0,
    watching: typeof record.watching === 'number' ? record.watching : 0,
    viewerHasStarred: record.viewerHasStarred === true,
    viewerSubscription:
      record.viewerSubscription === 'subscribed' || record.viewerSubscription === 'ignored' ? record.viewerSubscription : 'unsubscribed',
    createdAt: typeof record.createdAt === 'string' ? record.createdAt : updatedAt,
    updatedAt,
  };
}

function wrapLegacy(record: Record<string, unknown>): StoredRepository {
  const summary = summaryFromRecord(record);
  const now = summary.updatedAt;
  const sha = makeSha(`${summary.fullName}:initial`);
  return {
    summary,
    homepageUrl: null,
    topics: [],
    license: null,
    release: null,
    releaseCount: 0,
    files: [{ path: 'README.md', content: `# ${summary.name}\n\n${summary.description ?? ''}\n` }],
    commits: [
      {
        sha,
        message: 'Initial commit',
        committedAt: now,
        authorName: summary.owner,
        authorLogin: summary.owner,
        authorAvatarUrl: '',
        parentShas: [],
        changes: [{ path: 'README.md', status: 'added', additions: 1, deletions: 0, patch: `+# ${summary.name}` }],
      },
    ],
    branches: [summary.defaultBranch],
    languages: [],
  };
}

function readAll(db: DatabaseSync): StoredRepository[] {
  const rows = db
    .prepare(`SELECT data FROM records WHERE collection = ? ORDER BY updated_at ASC`)
    .all(COLLECTION) as Array<{ data: string }>;
  return rows.map((row) => {
    const parsed = JSON.parse(row.data) as Record<string, unknown>;
    if (parsed && typeof parsed === 'object' && parsed.summary && typeof parsed.summary === 'object') {
      return parsed as unknown as StoredRepository;
    }
    return wrapLegacy(parsed);
  });
}

function writeRepository(db: DatabaseSync, repo: StoredRepository): void {
  db.prepare(
    `INSERT INTO records (collection, id, data, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
  ).run(COLLECTION, repo.summary.id, JSON.stringify(repo), new Date().toISOString());
}

function normalizePath(value: unknown): string {
  return String(value ?? '')
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '');
}

function normalizeSha(value: unknown): string {
  return String(value ?? '').trim().toLowerCase();
}

function isSha(value: string): boolean {
  return /^[0-9a-f]{7,64}$/.test(value);
}

function makeSha(seed: string): string {
  return createHash('sha1').update(seed).digest('hex');
}

function findRepository(all: StoredRepository[], params: Params): StoredRepository | undefined {
  const id = typeof params.repository_id === 'string' ? params.repository_id.toLowerCase() : '';
  if (id) {
    const byId = all.find((repo) => repo.summary.id.toLowerCase() === id || repo.summary.fullName.toLowerCase() === id);
    if (byId) return byId;
  }
  const owner = String(params.github_owner ?? params.owner ?? '').toLowerCase();
  const repo = String(params.github_repo ?? params.repo ?? '').toLowerCase();
  if (!owner || !repo) return undefined;
  return all.find((item) => item.summary.owner.toLowerCase() === owner && item.summary.name.toLowerCase() === repo);
}

function requireRepository(db: DatabaseSync, params: Params): StoredRepository {
  const repo = findRepository(readAll(db), params);
  if (!repo) throw repoError('Repository not found', 'not_found');
  return repo;
}

function changeMatchesPath(changePath: string, path: string): boolean {
  if (!path) return true;
  return changePath === path || changePath.startsWith(`${path}/`);
}

function commitsForPath(repo: StoredRepository, path: string): StoredCommit[] {
  if (!path) return repo.commits;
  return repo.commits.filter((commit) => commit.changes.some((change) => changeMatchesPath(change.path, path)));
}

function stripPullRequestSuffix(message: string): string {
  return message.replace(/\s*\(#\d+\)\s*$/, '');
}

function toLastCommit(commit: StoredCommit): RepositoryFileLastCommit {
  return {
    message: stripPullRequestSuffix(commit.message.split('\n')[0] ?? commit.message),
    committedAt: commit.committedAt,
    pullRequestNumber: commit.pullRequestNumber ?? null,
  };
}

function toLatestCommit(repo: StoredRepository, path: string): RepositoryLatestCommit | null {
  const commits = commitsForPath(repo, path);
  const head = commits[0];
  if (!head) return null;
  return {
    sha: head.sha,
    message: stripPullRequestSuffix(head.message.split('\n')[0] ?? head.message),
    committedAt: head.committedAt,
    authorName: head.authorName,
    authorLogin: head.authorLogin,
    authorAvatarUrl: head.authorAvatarUrl,
    coauthors: head.coauthors,
    pullRequestNumber: head.pullRequestNumber ?? null,
    commitCount: commits.length,
  };
}

function resolveReference(repo: StoredRepository, params: Params): { reference: string; commitSha: string | null } {
  const requestedRef = typeof params.ref_name === 'string' ? params.ref_name.trim() : '';
  const requestedSha = normalizeSha(params.commit_sha);
  const branchNames = new Set([repo.summary.defaultBranch, ...repo.branches]);
  if (requestedSha) {
    const commit = repo.commits.find((item) => item.sha.startsWith(requestedSha));
    if (!commit) throw repoError('This commit does not exist in the repository.', 'not_found');
    return { reference: requestedRef || commit.sha, commitSha: commit.sha };
  }
  if (!requestedRef || requestedRef === 'HEAD') {
    return { reference: repo.summary.defaultBranch, commitSha: repo.commits[0]?.sha ?? null };
  }
  if (branchNames.has(requestedRef)) {
    return { reference: requestedRef, commitSha: repo.commits[0]?.sha ?? null };
  }
  if (isSha(requestedRef)) {
    const commit = repo.commits.find((item) => item.sha.startsWith(requestedRef));
    if (commit) return { reference: commit.sha, commitSha: commit.sha };
  }
  throw repoError('This branch does not exist in the repository.', 'not_found');
}

function findFile(repo: StoredRepository, path: string): StoredFile | undefined {
  return repo.files.find((file) => file.path === path);
}

function isDirectory(repo: StoredRepository, path: string): boolean {
  if (!path) return true;
  const prefix = `${path}/`;
  return repo.files.some((file) => file.path.startsWith(prefix));
}

function buildEntries(repo: StoredRepository, path: string): RepositoryFileEntry[] {
  const prefix = path ? `${path}/` : '';
  const directories = new Map<string, string>();
  const files = new Map<string, StoredFile>();
  for (const file of repo.files) {
    if (!file.path.startsWith(prefix)) continue;
    const rest = file.path.slice(prefix.length);
    if (!rest) continue;
    const slash = rest.indexOf('/');
    if (slash >= 0) {
      const dirName = rest.slice(0, slash);
      directories.set(dirName, prefix + dirName);
    } else {
      files.set(rest, file);
    }
  }
  const build = (name: string, entryPath: string, kind: RepositoryFileEntry['kind'], size: number | null): RepositoryFileEntry => {
    const commits = commitsForPath(repo, entryPath);
    const head = commits[0];
    return {
      name,
      path: entryPath,
      kind,
      size,
      lastCommit: head ? toLastCommit(head) : null,
    };
  };
  const entries: RepositoryFileEntry[] = [];
  for (const [name, entryPath] of [...directories.entries()].sort((a, b) => a[0].localeCompare(b[0], undefined, { sensitivity: 'base' }))) {
    entries.push(build(name, entryPath, 'directory', null));
  }
  for (const [name, file] of [...files.entries()].sort((a, b) => a[0].localeCompare(b[0], undefined, { sensitivity: 'base' }))) {
    entries.push(build(name, file.path, 'file', new TextEncoder().encode(file.content).length));
  }
  return entries;
}

function previewForFile(file: StoredFile): RepositoryFileResult['preview'] {
  if (file.encoding === 'base64') {
    return { kind: 'image', base64: file.content, mediaType: file.mediaType ?? 'application/octet-stream' };
  }
  if (file.mediaType && file.mediaType.startsWith('image/')) {
    return { kind: 'unavailable', reason: 'This repository image cannot be previewed.' };
  }
  return { kind: 'text', text: file.content };
}

function languageColor(name: string): string | null {
  const colors: Record<string, string> = {
    TypeScript: '#3178c6',
    JavaScript: '#f1e05a',
    CSS: '#663399',
    HTML: '#e34c26',
    Markdown: '#083fa1',
    JSON: '#292929',
    Shell: '#89e051',
  };
  return colors[name] ?? null;
}

function languageForPath(path: string): { name: string; bytes: number } | null {
  const lower = path.toLowerCase();
  const base = lower.split('/').pop() ?? '';
  if (base === 'readme.md' || base.endsWith('.md')) return { name: 'Markdown', bytes: 1 };
  if (lower.endsWith('.ts') || lower.endsWith('.tsx')) return { name: 'TypeScript', bytes: 1 };
  if (lower.endsWith('.js') || lower.endsWith('.jsx') || lower.endsWith('.mjs')) return { name: 'JavaScript', bytes: 1 };
  if (lower.endsWith('.css')) return { name: 'CSS', bytes: 1 };
  if (lower.endsWith('.html')) return { name: 'HTML', bytes: 1 };
  if (lower.endsWith('.json')) return { name: 'JSON', bytes: 1 };
  if (lower.endsWith('.sh')) return { name: 'Shell', bytes: 1 };
  return null;
}

function computeLanguages(repo: StoredRepository): RepositoryLanguage[] {
  if (repo.languages.length > 0) return repo.languages;
  const totals = new Map<string, number>();
  for (const file of repo.files) {
    const detected = languageForPath(file.path);
    if (!detected) continue;
    const bytes = file.encoding === 'base64' ? Math.floor(file.content.length * 0.75) : new TextEncoder().encode(file.content).length;
    totals.set(detected.name, (totals.get(detected.name) ?? 0) + bytes);
  }
  return [...totals.entries()]
    .map(([name, size]) => ({ name, color: languageColor(name), size }))
    .sort((a, b) => b.size - a.size);
}

function computeActivity(repo: StoredRepository): RepositoryActivityWeek[] {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const currentWeek = Math.floor(nowSeconds / WEEK_SECONDS) * WEEK_SECONDS;
  const weeks: RepositoryActivityWeek[] = [];
  for (let index = 25; index >= 0; index -= 1) {
    const weekStart = currentWeek - index * WEEK_SECONDS;
    weeks.push({ week: weekStart, total: 0, days: Array.from({ length: 7 }, () => 0) });
  }
  const firstWeek = weeks[0]?.week ?? currentWeek;
  for (const commit of repo.commits) {
    const committed = Math.floor(new Date(commit.committedAt).getTime() / 1000);
    if (!Number.isFinite(committed)) continue;
    const weekStart = Math.floor(committed / WEEK_SECONDS) * WEEK_SECONDS;
    if (weekStart < firstWeek || weekStart > currentWeek) continue;
    const week = weeks.find((item) => item.week === weekStart);
    if (!week) continue;
    const day = Math.min(6, Math.max(0, Math.floor((committed - weekStart) / DAY_SECONDS)));
    week.days[day] += 1;
    week.total += 1;
  }
  return weeks;
}

function computeContributors(repo: StoredRepository): RepositoryContributor[] {
  const counts = new Map<string, { count: number; avatarUrl: string }>();
  for (const commit of repo.commits) {
    const login = commit.authorLogin || commit.authorName || 'Unknown author';
    const current = counts.get(login);
    if (current) current.count += 1;
    else counts.set(login, { count: 1, avatarUrl: commit.authorAvatarUrl });
  }
  return [...counts.entries()]
    .sort((a, b) => b[1].count - a[1].count)
    .map(([login, info]) => ({
      login,
      avatarUrl: info.avatarUrl,
      url: `${GITHUB}/${login}`,
    }));
}

function buildMetadata(repo: StoredRepository): RepositoryMetadata {
  const languages = computeLanguages(repo);
  const languageBytes = languages.reduce((sum, item) => sum + item.size, 0);
  const contributors = computeContributors(repo);
  return {
    url: repo.summary.htmlUrl,
    description: repo.summary.description,
    homepageUrl: repo.homepageUrl,
    hasIssuesEnabled: true,
    topics: repo.topics,
    stars: repo.summary.stars,
    watching: repo.summary.watching,
    forks: repo.summary.forks,
    viewerHasStarred: repo.summary.viewerHasStarred,
    viewerSubscription: repo.summary.viewerSubscription,
    license: repo.license,
    release: repo.release,
    releaseCount: repo.releaseCount,
    deployments: { status: 'ready', totalCount: 0, items: [] },
    activity: { status: 'ready', weeks: computeActivity(repo) },
    languages,
    languageBytes,
    contributors: { status: 'ready', hasMore: false, totalCount: contributors.length, items: contributors },
  };
}

function toCommitSummary(commit: StoredCommit): RepositoryCommit {
  return {
    sha: commit.sha,
    message: commit.message,
    committedAt: commit.committedAt,
    author: {
      name: commit.authorName,
      avatarUrl: commit.authorAvatarUrl,
      user: commit.authorLogin ? { login: commit.authorLogin } : null,
    },
    coauthors: commit.coauthors,
    pullRequestNumber: commit.pullRequestNumber ?? null,
    signature: commit.signature,
  };
}

function toCommitDetail(commit: StoredCommit): RepositoryCommitDetail {
  const files: RepositoryCommitFile[] = commit.changes.map((change) => ({
    path: change.path,
    oldPath: change.oldPath,
    status: change.status,
    additions: change.additions,
    deletions: change.deletions,
    patch: change.patch,
  }));
  return {
    sha: commit.sha,
    message: commit.message,
    committedAt: commit.committedAt,
    authorName: commit.authorName,
    authorLogin: commit.authorLogin,
    authorAvatarUrl: commit.authorAvatarUrl,
    coauthors: commit.coauthors ?? [],
    parentCount: commit.parentShas.length,
    parentShas: commit.parentShas,
    pullRequestNumber: commit.pullRequestNumber ?? null,
    pullRequestBaseRef: commit.pullRequestBaseRef ?? null,
    signature: commit.signature,
    files,
    stats: {
      insertions: files.reduce((sum, file) => sum + file.additions, 0),
      deletions: files.reduce((sum, file) => sum + file.deletions, 0),
    },
  };
}

function seedRepositories(db: DatabaseSync): void {
  const helloFiles: StoredFile[] = [
    {
      path: 'README.md',
      content:
        '# Hello World\n\nThis is a sample repository used to demonstrate the Copilot desktop repository browser.\n\n## Getting started\n\nClone the repository and open `src/hello.js` to see a greeting.\n',
    },
    {
      path: 'CONTRIBUTING.md',
      content: '# Contributing\n\n1. Fork the repository.\n2. Create a topic branch.\n3. Open a pull request with a clear description.\n',
    },
    {
      path: 'LICENSE',
      content: 'MIT License\n\nCopyright (c) 2026 octocat\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software.\n',
    },
    {
      path: 'package.json',
      content: '{\n  "name": "hello-world",\n  "version": "1.0.0",\n  "private": true,\n  "main": "src/hello.js"\n}\n',
    },
    {
      path: 'src/hello.js',
      content: "const { buildGreeting } = require('./greeting');\n\nfunction main() {\n  console.log(buildGreeting('world'));\n}\n\nmain();\n",
    },
    {
      path: 'src/greeting.js',
      content: "function buildGreeting(name) {\n  return `Hello, ${name}!`;\n}\n\nmodule.exports = { buildGreeting };\n",
    },
    {
      path: 'docs/getting-started.md',
      content: '# Getting started\n\nUse `node src/hello.js` to print a greeting.\n',
    },
  ];

  const helloCommits: StoredCommit[] = [
    {
      sha: '7fd1a60b01f91b314f59955a4e4d4e80d8edf11d',
      message: 'Add greeting module (#42)\n\nExtract greeting logic so it can be reused by tests and the CLI entry point.',
      committedAt: '2026-11-18T15:24:08.000Z',
      authorName: 'Mona Lisa',
      authorLogin: 'octocat',
      authorAvatarUrl: '',
      parentShas: ['553c2077f0edc3d5dc5d17262f6aa498e69d6f8e'],
      pullRequestNumber: 42,
      signature: { state: 'VALID' },
      changes: [
        {
          path: 'src/greeting.js',
          status: 'added',
          additions: 5,
          deletions: 0,
          patch: '+function buildGreeting(name) {\n+  return `Hello, ${name}!`;\n+}\n+\n+module.exports = { buildGreeting };',
        },
        {
          path: 'src/hello.js',
          status: 'modified',
          additions: 4,
          deletions: 4,
          patch: "-console.log('Hello, world!');\n+const { buildGreeting } = require('./greeting');\n+\n+function main() {\n+  console.log(buildGreeting('world'));\n+}\n+\n+main();",
        },
      ],
    },
    {
      sha: '553c2077f0edc3d5dc5d17262f6aa498e69d6f8e',
      message: 'Document getting started',
      committedAt: '2026-11-12T09:41:52.000Z',
      authorName: 'Mona Lisa',
      authorLogin: 'octocat',
      authorAvatarUrl: '',
      parentShas: ['b3d1f8c0d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9'],
      changes: [
        {
          path: 'docs/getting-started.md',
          status: 'added',
          additions: 3,
          deletions: 0,
          patch: '+# Getting started\n+\n+Use `node src/hello.js` to print a greeting.',
        },
        {
          path: 'README.md',
          status: 'modified',
          additions: 5,
          deletions: 1,
          patch: '-# Hello World\n+# Hello World\n+\n+This is a sample repository used to demonstrate the Copilot desktop repository browser.\n+\n+## Getting started\n+\n+Clone the repository and open `src/hello.js` to see a greeting.',
        },
      ],
    },
    {
      sha: 'b3d1f8c0d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9',
      message: 'Add package metadata and contribution guide',
      committedAt: '2026-10-28T18:02:11.000Z',
      authorName: 'Hubot',
      authorLogin: 'hubot',
      authorAvatarUrl: '',
      parentShas: ['a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0'],
      changes: [
        {
          path: 'package.json',
          status: 'added',
          additions: 7,
          deletions: 0,
          patch: '+{\n+  "name": "hello-world",\n+  "version": "1.0.0",\n+  "private": true,\n+  "main": "src/hello.js"\n+}',
        },
        {
          path: 'CONTRIBUTING.md',
          status: 'added',
          additions: 5,
          deletions: 0,
          patch: '+# Contributing\n+\n+1. Fork the repository.\n+2. Create a topic branch.\n+3. Open a pull request with a clear description.',
        },
      ],
    },
    {
      sha: 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0',
      message: 'Initial commit',
      committedAt: '2026-10-20T12:00:00.000Z',
      authorName: 'Mona Lisa',
      authorLogin: 'octocat',
      authorAvatarUrl: '',
      parentShas: [],
      changes: [
        { path: 'README.md', status: 'added', additions: 1, deletions: 0, patch: '+# Hello World' },
        { path: 'src/hello.js', status: 'added', additions: 1, deletions: 0, patch: "+console.log('Hello, world!');" },
        { path: 'LICENSE', status: 'added', additions: 5, deletions: 0, patch: '+MIT License' },
      ],
    },
  ];

  const hello: StoredRepository = {
    summary: {
      id: 'octocat/hello-world',
      name: 'hello-world',
      owner: 'octocat',
      fullName: 'octocat/hello-world',
      description: 'My first repository on GitHub!',
      defaultBranch: 'master',
      isPrivate: false,
      isArchived: false,
      archivedAt: null,
      htmlUrl: `${GITHUB}/octocat/hello-world`,
      githubAccountId: 'github-octocat',
      githubHost: 'github.com',
      language: 'JavaScript',
      stars: 2637,
      forks: 1802,
      watching: 149,
      viewerHasStarred: false,
      viewerSubscription: 'unsubscribed',
      createdAt: '2011-01-26T19:01:12Z',
      updatedAt: '2026-11-18T15:24:08Z',
    },
    homepageUrl: null,
    topics: ['demo', 'hello-world'],
    license: { name: 'MIT License', spdxId: 'MIT' },
    release: null,
    releaseCount: 0,
    files: helloFiles,
    commits: helloCommits,
    branches: ['master', 'feature/greeting', 'fix/readme-typo'],
    languages: [],
  };

  const spoonFiles: StoredFile[] = [
    {
      path: 'README.md',
      content: '# Spoon-Knife\n\nThis repo is for demonstration purposes only.\n',
    },
    {
      path: 'index.html',
      content:
        '<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="utf-8" />\n    <title>Spoon-Knife</title>\n    <link rel="stylesheet" href="styles.css" />\n  </head>\n  <body>\n    <h1>Spoon-Knife</h1>\n    <p>This repo is for demonstration purposes only.</p>\n  </body>\n</html>\n',
    },
    {
      path: 'styles.css',
      content: 'body {\n  font-family: system-ui, sans-serif;\n  margin: 2rem;\n}\n',
    },
  ];

  const spoonCommits: StoredCommit[] = [
    {
      sha: '5a6f2c1e9b8d7a6c5b4e3d2f1a0b9c8d7e6f5a4b',
      message: 'Refresh landing page styles',
      committedAt: '2026-11-02T11:15:30.000Z',
      authorName: 'Mona Lisa',
      authorLogin: 'octocat',
      authorAvatarUrl: '',
      parentShas: ['4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c'],
      changes: [
        {
          path: 'styles.css',
          status: 'modified',
          additions: 2,
          deletions: 1,
          patch: '-body {\n-  margin: 1rem;\n+body {\n+  font-family: system-ui, sans-serif;\n+  margin: 2rem;\n }',
        },
      ],
    },
    {
      sha: '4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c',
      message: 'Create index.html',
      committedAt: '2026-10-15T08:30:00.000Z',
      authorName: 'Mona Lisa',
      authorLogin: 'octocat',
      authorAvatarUrl: '',
      parentShas: ['3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b'],
      changes: [
        {
          path: 'index.html',
          status: 'added',
          additions: 14,
          deletions: 0,
          patch: '+<!doctype html>\n+<html lang="en">\n+  <head>\n+    <meta charset="utf-8" />\n+    <title>Spoon-Knife</title>\n+  </head>\n+  <body>\n+    <h1>Spoon-Knife</h1>\n+  </body>\n+</html>',
        },
        {
          path: 'styles.css',
          status: 'added',
          additions: 4,
          deletions: 0,
          patch: '+body {\n+  margin: 1rem;\n+}',
        },
      ],
    },
    {
      sha: '3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b',
      message: 'Initial commit',
      committedAt: '2026-10-01T10:00:00.000Z',
      authorName: 'Mona Lisa',
      authorLogin: 'octocat',
      authorAvatarUrl: '',
      parentShas: [],
      changes: [{ path: 'README.md', status: 'added', additions: 3, deletions: 0, patch: '+# Spoon-Knife\n+\n+This repo is for demonstration purposes only.' }],
    },
  ];

  const spoon: StoredRepository = {
    summary: {
      id: 'octocat/Spoon-Knife',
      name: 'Spoon-Knife',
      owner: 'octocat',
      fullName: 'octocat/Spoon-Knife',
      description: 'This repo is for demonstration purposes only.',
      defaultBranch: 'main',
      isPrivate: false,
      isArchived: false,
      archivedAt: null,
      htmlUrl: `${GITHUB}/octocat/Spoon-Knife`,
      githubAccountId: 'github-octocat',
      githubHost: 'github.com',
      language: 'HTML',
      stars: 12804,
      forks: 41022,
      watching: 219,
      viewerHasStarred: false,
      viewerSubscription: 'unsubscribed',
      createdAt: '2011-01-26T19:01:12Z',
      updatedAt: '2026-11-02T11:15:30Z',
    },
    homepageUrl: null,
    topics: [],
    license: null,
    release: null,
    releaseCount: 0,
    files: spoonFiles,
    commits: spoonCommits,
    branches: ['main', 'gh-pages'],
    languages: [],
  };

  const toolFiles: StoredFile[] = [
    {
      path: 'README.md',
      content:
        '# 1t-code\n\nOpen source coding agent desktop client.\n\n## Development\n\n```sh\nnpm install\nnpm run dev\n```\n',
    },
    {
      path: 'package.json',
      content:
        '{\n  "name": "1t-code",\n  "version": "0.2.0",\n  "private": true,\n  "workspaces": ["shared", "backend", "frontend"],\n  "scripts": {\n    "dev": "node scripts/dev.mjs"\n  }\n}\n',
    },
    {
      path: 'src/index.ts',
      content: "import { loadRepositories } from './repositories';\n\nexport function start() {\n  return loadRepositories();\n}\n",
    },
    {
      path: 'src/repositories.ts',
      content: "export function loadRepositories() {\n  return [];\n}\n",
    },
    {
      path: 'docs/README.md',
      content: '# Documentation\n\nEvery subsystem has a document under docs/subsystems.\n',
    },
  ];

  const toolCommits: StoredCommit[] = [
    {
      sha: 'c9d8e7f6a5b4c3d2e1f0a9b8c7d6e5f4a3b2c1d0',
      message: 'Document repository browser (#16)',
      committedAt: '2026-12-08T16:45:00.000Z',
      authorName: '1Titan',
      authorLogin: '1Titan',
      authorAvatarUrl: '',
      parentShas: ['b8c7d6e5f4a3b2c1d0e9f8a7b6c5d4e3f2a1b0c9'],
      pullRequestNumber: 16,
      changes: [
        {
          path: 'docs/README.md',
          status: 'added',
          additions: 3,
          deletions: 0,
          patch: '+# Documentation\n+\n+Every subsystem has a document under docs/subsystems.',
        },
        {
          path: 'README.md',
          status: 'modified',
          additions: 6,
          deletions: 1,
          patch: '- # 1t-code\n+# 1t-code\n+\n+Open source coding agent desktop client.\n+\n+## Development\n+\n+```sh\n+npm install\n+npm run dev\n+```',
        },
      ],
    },
    {
      sha: 'b8c7d6e5f4a3b2c1d0e9f8a7b6c5d4e3f2a1b0c9',
      message: 'Add repository loader',
      committedAt: '2026-12-01T10:20:41.000Z',
      authorName: '1Titan',
      authorLogin: '1Titan',
      authorAvatarUrl: '',
      parentShas: ['a7b6c5d4e3f2a1b0c9d8e7f6a5b4c3d2e1f0a9b8'],
      changes: [
        {
          path: 'src/repositories.ts',
          status: 'added',
          additions: 3,
          deletions: 0,
          patch: '+export function loadRepositories() {\n+  return [];\n+}',
        },
        {
          path: 'src/index.ts',
          status: 'modified',
          additions: 5,
          deletions: 1,
          patch: "-console.log('hello');\n+import { loadRepositories } from './repositories';\n+\n+export function start() {\n+  return loadRepositories();\n+}",
        },
      ],
    },
    {
      sha: 'a7b6c5d4e3f2a1b0c9d8e7f6a5b4c3d2e1f0a9b8',
      message: 'Add workspace configuration',
      committedAt: '2026-11-20T14:12:00.000Z',
      authorName: 'Copilot',
      authorLogin: 'copilot',
      authorAvatarUrl: '',
      parentShas: [],
      changes: [
        {
          path: 'package.json',
          status: 'added',
          additions: 8,
          deletions: 0,
          patch: '+{\n+  "name": "1t-code",\n+  "version": "0.2.0",\n+  "private": true,\n+  "workspaces": ["shared", "backend", "frontend"]\n+}',
        },
        {
          path: 'README.md',
          status: 'added',
          additions: 1,
          deletions: 0,
          patch: '+# 1t-code',
        },
      ],
    },
  ];

  const tool: StoredRepository = {
    summary: {
      id: '1Titan/1t-code',
      name: '1t-code',
      owner: '1Titan',
      fullName: '1Titan/1t-code',
      description: 'Open source coding agent desktop client.',
      defaultBranch: 'main',
      isPrivate: false,
      isArchived: false,
      archivedAt: null,
      htmlUrl: `${GITHUB}/1Titan/1t-code`,
      githubAccountId: 'github-1titan',
      githubHost: 'github.com',
      language: 'TypeScript',
      stars: 128,
      forks: 14,
      watching: 9,
      viewerHasStarred: false,
      viewerSubscription: 'subscribed',
      createdAt: '2026-09-01T08:00:00Z',
      updatedAt: '2026-12-08T16:45:00Z',
    },
    homepageUrl: 'https://1titan.github.io/1t-code',
    topics: ['copilot', 'desktop', 'agent'],
    license: { name: 'MIT License', spdxId: 'MIT' },
    release: {
      name: 'v0.2.0',
      tagName: 'v0.2.0',
      url: `${GITHUB}/1Titan/1t-code/releases/tag/v0.2.0`,
      publishedAt: '2026-12-05T09:00:00Z',
      isPrerelease: false,
      isDraft: false,
    },
    releaseCount: 2,
    files: toolFiles,
    commits: toolCommits,
    branches: ['main', 'feat/repositories'],
    languages: [],
  };

  const existing = new Set(readAll(db).map((repo) => repo.summary.fullName.toLowerCase()));
  for (const repo of [hello, spoon, tool]) {
    if (!existing.has(repo.summary.fullName.toLowerCase())) writeRepository(db, repo);
  }
}

export function registerCommands(registry: CommandRegistry, deps: { db: DatabaseSync; broadcast: (payload: unknown) => void }): void {
  const { db, broadcast } = deps;
  seedRepositories(db);

  const registerIfAbsent = (type: string, handler: Handler): void => {
    if (!registry.has(type)) registry.register(type, handler);
  };

  const list: Handler = (): RepositoryListResult => ({
    repositories: readAll(db)
      .map((repo) => repo.summary)
      .sort((a, b) => a.owner.localeCompare(b.owner) || a.name.localeCompare(b.name)),
  });

  const get: Handler = (params) => {
    const repo = requireRepository(db, params);
    return repo.summary;
  };

  const code: Handler = (params): RepositoryCodeResult => {
    const repo = requireRepository(db, params);
    const { reference, commitSha } = resolveReference(repo, params);
    const base = { defaultBranch: repo.summary.defaultBranch, reference, commitSha, repositoryUrl: repo.summary.htmlUrl };
    if (repo.files.length === 0) {
      return { kind: 'empty', defaultBranch: repo.summary.defaultBranch, reference, repositoryUrl: repo.summary.htmlUrl };
    }
    const path = normalizePath(params.path);
    if (path) {
      const file = findFile(repo, path);
      if (file) {
        const result: RepositoryFileResult = {
          ...base,
          kind: 'file',
          size: file.encoding === 'base64' ? Math.floor(file.content.length * 0.75) : new TextEncoder().encode(file.content).length,
          preview: previewForFile(file),
        };
        return result;
      }
      if (!isDirectory(repo, path)) {
        throw repoError('This path does not exist on the selected branch.', 'not_found');
      }
    }
    const includeLastCommit = params.include_last_commit !== false;
    const result: RepositoryDirectoryResult = {
      ...base,
      kind: 'directory',
      truncated: false,
      entries: buildEntries(repo, path),
    };
    if (includeLastCommit) {
      result.latestCommit = toLatestCommit(repo, path);
      result.latestCommitUnavailable = result.latestCommit === null;
    }
    return result;
  };

  const commitMetadata: Handler = (params): RepositoryCommitMetadataResult => {
    const repo = requireRepository(db, params);
    const commitSha = normalizeSha(params.commit_sha);
    if (!commitSha) throw repoError('The repository revision is unavailable. Refresh to try again.', 'bad_request');
    if (params.include_latest_commit !== false) {
      return {
        latestCommit: toLatestCommit(repo, normalizePath(params.path)),
        entries: [],
      };
    }
    const entryPaths = Array.isArray(params.entry_paths) ? params.entry_paths.map((entry) => normalizePath(entry)) : [];
    return {
      entries: entryPaths.map((entryPath) => {
        const head = commitsForPath(repo, entryPath)[0];
        return { path: entryPath, lastCommit: head ? toLastCommit(head) : null };
      }),
    };
  };

  const filePaths: Handler = (params) => {
    const repo = requireRepository(db, params);
    resolveReference(repo, params);
    return { paths: repo.files.map((file) => file.path), truncated: false };
  };

  const commits: Handler = (params) => {
    const repo = requireRepository(db, params);
    const requestedRef = typeof params.reference === 'string' && params.reference ? params.reference : repo.summary.defaultBranch;
    const resolved = resolveReference(repo, { ref_name: requestedRef === 'HEAD' ? '' : requestedRef });
    const reference = resolved.reference;
    const commitSha = resolved.commitSha;
    const path = normalizePath(params.path);
    const filtered = commitsForPath(repo, path);
    const offset = Number.parseInt(String(params.after ?? '0'), 10);
    const start = Number.isFinite(offset) && offset > 0 ? offset : 0;
    const pageSize = 20;
    const page = filtered.slice(start, start + pageSize);
    const nextCursor = start + pageSize < filtered.length ? String(start + pageSize) : null;
    return {
      commits: page.map(toCommitSummary),
      nextCursor,
      commitSha,
      reference,
    };
  };

  const commit: Handler = (params): RepositoryCommitDetail => {
    const repo = requireRepository(db, params);
    const sha = normalizeSha(params.sha ?? params.commit_sha);
    if (!isSha(sha)) throw repoError('Commit not found', 'not_found');
    const found = repo.commits.find((item) => item.sha.startsWith(sha));
    if (!found) throw repoError('Commit not found', 'not_found');
    return toCommitDetail(found);
  };

  const branches: Handler = (params): string[] => {
    const repo = requireRepository(db, params);
    const query = String(params.query ?? '').trim().toLowerCase();
    const names = [repo.summary.defaultBranch, ...repo.branches.filter((name) => name !== repo.summary.defaultBranch)];
    if (!query) return names;
    return names.filter((name) => name.toLowerCase().includes(query));
  };

  const metadata: Handler = (params): RepositoryMetadata => {
    const repo = requireRepository(db, params);
    return buildMetadata(repo);
  };

  const visibility: Handler = (params) => {
    const repo = requireRepository(db, params);
    return { private: repo.summary.isPrivate, archived: repo.summary.isArchived, archivedAt: repo.summary.archivedAt };
  };

  const setStarred: Handler = (params, ctx) => {
    const repo = requireRepository(db, params);
    const starred = params.starred === true;
    if (starred !== repo.summary.viewerHasStarred) {
      repo.summary.viewerHasStarred = starred;
      repo.summary.stars = Math.max(0, repo.summary.stars + (starred ? 1 : -1));
      repo.summary.updatedAt = new Date().toISOString();
      writeRepository(db, repo);
      broadcast({ type: 'repository_updated', repository: repo.summary });
    }
    ctx.send({ type: 'repository_updated', repository: repo.summary });
    return { starred: repo.summary.viewerHasStarred, stars: repo.summary.stars };
  };

  const setSubscription: Handler = (params, ctx) => {
    const repo = requireRepository(db, params);
    const subscription = params.subscription === 'subscribed' || params.subscription === 'ignored' ? params.subscription : 'unsubscribed';
    const wasSubscribed = repo.summary.viewerSubscription === 'subscribed';
    const isSubscribed = subscription === 'subscribed';
    if (subscription !== repo.summary.viewerSubscription) {
      repo.summary.viewerSubscription = subscription;
      if (wasSubscribed !== isSubscribed) repo.summary.watching = Math.max(0, repo.summary.watching + (isSubscribed ? 1 : -1));
      repo.summary.updatedAt = new Date().toISOString();
      writeRepository(db, repo);
      broadcast({ type: 'repository_updated', repository: repo.summary });
    }
    ctx.send({ type: 'repository_updated', repository: repo.summary });
    return { subscription: repo.summary.viewerSubscription, watching: repo.summary.watching };
  };

  const create: Handler = (params, ctx) => {
    const input = params as Partial<RepositoryCreateInput> & { private?: boolean; org?: string; path?: string };
    const name = String(input.name ?? '').trim();
    if (!name) throw repoError('Repository name is required.', 'bad_request');
    if (!/^[a-zA-Z0-9._-]+$/.test(name)) {
      throw repoError('Name can only contain alphanumeric characters, hyphens, underscores, and periods.', 'bad_request');
    }
    const owner = String(input.owner ?? input.org ?? 'octocat').trim() || 'octocat';
    const all = readAll(db);
    const duplicate = all.find(
      (repo) => repo.summary.owner.toLowerCase() === owner.toLowerCase() && repo.summary.name.toLowerCase() === name.toLowerCase(),
    );
    if (duplicate) {
      throw repoError('The owner you chose already has a repository with this name. Choose a different name, then try again.', 'repository_name_taken');
    }
    const now = new Date().toISOString();
    const description = typeof input.description === 'string' && input.description.trim() ? input.description.trim() : null;
    const isPrivate = input.isPrivate === true || input.private === true;
    const autoInit = input.autoInit !== false;
    const branch = DEFAULT_BRANCH;
    const files: StoredFile[] = autoInit
      ? [{ path: 'README.md', content: `# ${name}\n\n${description ?? ''}\n`.replace(/\n{3,}/g, '\n\n') }]
      : [];
    const sha = makeSha(`${owner}/${name}:${now}`);
    const commits: StoredCommit[] = autoInit
      ? [
          {
            sha,
            message: 'Initial commit',
            committedAt: now,
            authorName: owner,
            authorLogin: owner,
            authorAvatarUrl: '',
            parentShas: [],
            changes: [{ path: 'README.md', status: 'added', additions: 1, deletions: 0, patch: `+# ${name}` }],
          },
        ]
      : [];
    const repo: StoredRepository = {
      summary: {
        id: `${owner}/${name}`,
        name,
        owner,
        fullName: `${owner}/${name}`,
        description,
        defaultBranch: branch,
        isPrivate,
        isArchived: false,
        archivedAt: null,
        htmlUrl: `${GITHUB}/${owner}/${name}`,
        githubAccountId: typeof input.githubAccountId === 'string' ? input.githubAccountId : undefined,
        githubHost: 'github.com',
        language: autoInit ? 'Markdown' : null,
        stars: 0,
        forks: 0,
        watching: 0,
        viewerHasStarred: false,
        viewerSubscription: 'unsubscribed',
        createdAt: now,
        updatedAt: now,
      },
      homepageUrl: null,
      topics: [],
      license: null,
      release: null,
      releaseCount: 0,
      files,
      commits,
      branches: [branch],
      languages: [],
    };
    writeRepository(db, repo);
    broadcast({ type: 'repository_created', repository: repo.summary });
    ctx.send({ type: 'repository_created', repository: repo.summary });
    return repo.summary;
  };

  const remove: Handler = (params) => {
    const repo = requireRepository(db, params);
    db.prepare(`DELETE FROM records WHERE collection = ? AND id = ?`).run(COLLECTION, repo.summary.id);
    broadcast({ type: 'repository_deleted', repository_id: repo.summary.id });
    return { deleted: true };
  };

  const access: Handler = () => ({ status: 'accessible' });

  registerIfAbsent(REPOSITORY_COMMANDS.list, list);
  registerIfAbsent(REPOSITORY_COMMANDS.code, code);
  registerIfAbsent(REPOSITORY_COMMANDS.commitMetadata, commitMetadata);
  registerIfAbsent(REPOSITORY_COMMANDS.filePaths, filePaths);
  registerIfAbsent(REPOSITORY_COMMANDS.commits, commits);
  registerIfAbsent(REPOSITORY_COMMANDS.commit, commit);
  registerIfAbsent(REPOSITORY_COMMANDS.branches, branches);
  registerIfAbsent(REPOSITORY_COMMANDS.metadata, metadata);
  registerIfAbsent(REPOSITORY_COMMANDS.visibility, visibility);
  registerIfAbsent(REPOSITORY_COMMANDS.setStarred, setStarred);
  registerIfAbsent(REPOSITORY_COMMANDS.setSubscription, setSubscription);
  registerIfAbsent(REPOSITORY_COMMANDS.create, create);
  registerIfAbsent('create_repository_from_folder', create);
  registerIfAbsent('create_repository_from_clone', create);
  registerIfAbsent(REPOSITORY_COMMANDS.delete, remove);
  registerIfAbsent(REPOSITORY_COMMANDS.access, access);

  registerIfAbsent('repos_list', list);
  registerIfAbsent('repos_get', get);
  registerIfAbsent('repos_tree', code);
  registerIfAbsent('repos_file', code);
  registerIfAbsent('repos_commits', commits);
  registerIfAbsent('repos_commit', commit);
  registerIfAbsent('repos_branches', branches);
  registerIfAbsent('repos_create', create);
}
