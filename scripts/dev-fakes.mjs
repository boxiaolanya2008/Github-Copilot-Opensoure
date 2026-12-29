#!/usr/bin/env node
// Local fake services for offline verification: GitHub REST/OAuth and OpenAI/Anthropic compatible LLM.
// No third-party dependencies; pure node:http. Importable from tests, or run directly.
import http from 'node:http';
import path from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const DEFAULT_GITHUB_PORT = 4545;
export const DEFAULT_LLM_PORT = 4546;
export const FAKE_GITHUB_TOKEN = 'ghp_fakeGitHubToken0000000000000000000000';
export const FAKE_LLM_API_KEY = 'sk-fake-local-key';
export const FAKE_STREAM_MARKER = 'FAKE_STREAM_OK';
export const FAKE_REJECTED_TOKENS = new Set(['invalid', 'invalid-token', 'bad-token']);

const USAGE = `Usage: node scripts/dev-fakes.mjs [options]

Starts two local HTTP servers for offline verification:

  GitHub fake   http://127.0.0.1:4545  (env FAKE_GITHUB_PORT)
    - REST: GET /user, /user/repos, /repos/:o/:r, /pulls, /issues, /commits,
      /branches, /contents/:path, /notifications, /search/issues,
      /search/repositories, POST/PATCH/PUT/DELETE mutations
    - OAuth device flow: POST /login/device/code, POST /login/oauth/access_token
    - Any non-empty Authorization header is accepted, except tokens in
      ${[...FAKE_REJECTED_TOKENS].join(', ')} which return 401.
    - Also served under the /api/v3 prefix (GitHub Enterprise Server style).
    - Point the backend at it:
        set GITHUB_API_BASE_URL=http://127.0.0.1:4545
        set GITHUB_WEB_BASE_URL=http://127.0.0.1:4545

  LLM fake      http://127.0.0.1:4546  (env FAKE_LLM_PORT)
    - OpenAI compatible:  baseUrl http://127.0.0.1:4546/v1
        GET /v1/models
        POST /v1/chat/completions   (stream:true emits SSE data chunks + [DONE])
    - Anthropic compatible: baseUrl http://127.0.0.1:4546 (or .../v1)
        GET /v1/models
        POST /v1/messages           (stream:true emits Anthropic SSE events)
    - When the request carries tools and no tool result yet, the first reply is
      one tool_call / tool_use (list_dir, read_file or write_file); the follow-up
      request with the tool result answer streams plain text containing
      "${FAKE_STREAM_MARKER}".

Options:
  --github-port <n>   GitHub fake port (default 4545, 0 = random)
  --llm-port <n>      LLM fake port (default 4546, 0 = random)
  --host <addr>       Bind address (default 127.0.0.1)
  --quiet             Do not print per-request lines
  --help, -h          Show this help
`;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stripTrailingSlash(value) {
  return value.replace(/\/+$/, '');
}

function readBody(req, limit = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function readJson(req) {
  const text = await readBody(req);
  if (!text.trim()) return {};
  try {
    const parsed = JSON.parse(text);
    return isRecord(parsed) || Array.isArray(parsed) ? parsed : {};
  } catch {
    return null;
  }
}

async function readFormOrJson(req) {
  const text = await readBody(req);
  const trimmed = text.trim();
  if (!trimmed) return {};
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      return isRecord(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  const params = new URLSearchParams(trimmed);
  return Object.fromEntries(params.entries());
}

function sendJson(res, status, body, extraHeaders = {}) {
  if (res.writableEnded) return;
  const text = body === undefined ? '' : JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': '*',
    ...extraHeaders,
  });
  res.end(text);
}

function sendEmpty(res, status) {
  if (res.writableEnded) return;
  res.writeHead(status, { 'access-control-allow-origin': '*' });
  res.end();
}

const CORS_PREFLIGHT = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'access-control-allow-headers': 'Authorization, Content-Type, Accept, X-API-Key, anthropic-version, X-GitHub-Api-Version',
};

// ---------------------------------------------------------------------------
// Fake GitHub
// ---------------------------------------------------------------------------

function actor(login) {
  return {
    login,
    id: login === 'octocat' ? 583231 : login === 'hubot' ? 2 : 9000,
    node_id: `MDQ6VXNlcj${login.length}`,
    avatar_url: `https://github.com/${login}.png?size=64`,
    gravatar_id: '',
    url: `https://api.github.com/users/${login}`,
    html_url: `https://github.com/${login}`,
    type: login === 'acme' ? 'Organization' : 'User',
    site_admin: false,
  };
}

const OCTOCAT = actor('octocat');
const HUBOT = actor('hubot');
const ACME = actor('acme');

function label(id, name, color, description = '') {
  return { id, node_id: `LA_${id}`, name, color, default: false, description };
}

const LABELS = {
  bug: label(101, 'bug', 'd73a4a', "Something isn't working"),
  enhancement: label(102, 'enhancement', 'a2eeef', 'New feature or request'),
  documentation: label(103, 'documentation', '0075ca', 'Improvements or additions to documentation'),
};

function makeRepo(id, owner, name, overrides = {}) {
  const full = `${owner.login}/${name}`;
  return {
    id,
    node_id: `R_kgDO${id}`,
    name,
    full_name: full,
    private: false,
    owner,
    html_url: `https://github.com/${full}`,
    url: `https://api.github.com/repos/${full}`,
    description: '',
    fork: false,
    default_branch: 'main',
    language: 'TypeScript',
    stargazers_count: 10,
    watchers_count: 10,
    forks_count: 0,
    open_issues_count: 0,
    topics: [],
    visibility: 'public',
    archived: false,
    disabled: false,
    has_issues: true,
    has_projects: true,
    has_wiki: true,
    allow_squash_merge: true,
    allow_merge_commit: true,
    allow_rebase_merge: true,
    pushed_at: '2026-01-14T09:00:00Z',
    created_at: '2025-01-01T00:00:00Z',
    updated_at: '2026-01-14T09:00:00Z',
    permissions: { admin: true, maintain: true, push: true, triage: true, pull: true },
    ...overrides,
  };
}

function sha(seed) {
  return seed.repeat(40).slice(0, 40);
}

function makeCommit(repoFullName, commitSha, message, author, date, parentSha) {
  return {
    sha: commitSha,
    node_id: `C_${commitSha.slice(0, 8)}`,
    url: `https://api.github.com/repos/${repoFullName}/commits/${commitSha}`,
    html_url: `https://github.com/${repoFullName}/commit/${commitSha}`,
    commit: {
      author: { name: author.login, email: `${author.login}@example.com`, date },
      committer: { name: author.login, email: `${author.login}@example.com`, date },
      message,
      tree: { sha: sha('t'), url: `https://api.github.com/repos/${repoFullName}/git/trees/${sha('t')}` },
      comment_count: 0,
      verification: { verified: false, reason: 'unsigned', signature: null, payload: null },
    },
    author,
    committer: author,
    parents: parentSha ? [{ sha: parentSha, url: `https://api.github.com/repos/${repoFullName}/commits/${parentSha}` }] : [],
  };
}

function makePull(repoFullName, number, fields) {
  const base = fields.base ?? 'main';
  const headRef = fields.head ?? `feature/pr-${number}`;
  const author = fields.user ?? OCTOCAT;
  const createdAt = fields.created_at ?? '2026-01-13T08:00:00Z';
  return {
    url: `https://api.github.com/repos/${repoFullName}/pulls/${number}`,
    id: 10000 + number,
    node_id: `PR_${number}`,
    html_url: `https://github.com/${repoFullName}/pull/${number}`,
    diff_url: `https://github.com/${repoFullName}/pull/${number}.diff`,
    patch_url: `https://github.com/${repoFullName}/pull/${number}.patch`,
    issue_url: `https://api.github.com/repos/${repoFullName}/issues/${number}`,
    number,
    state: fields.state ?? 'open',
    locked: false,
    title: fields.title ?? `Pull request #${number}`,
    user: author,
    body: fields.body ?? '',
    created_at: createdAt,
    updated_at: fields.updated_at ?? createdAt,
    closed_at: fields.closed_at ?? null,
    merged_at: fields.merged_at ?? null,
    merge_commit_sha: fields.merge_commit_sha ?? null,
    draft: fields.draft ?? false,
    merged: Boolean(fields.merged_at),
    mergeable: fields.mergeable ?? true,
    mergeable_state: fields.mergeable_state ?? 'clean',
    rebaseable: true,
    comments: fields.comments ?? 0,
    review_comments: fields.review_comments ?? 0,
    commits: fields.commits ?? 1,
    additions: fields.additions ?? 12,
    deletions: fields.deletions ?? 3,
    changed_files: fields.changed_files ?? 1,
    labels: fields.labels ?? [],
    requested_reviewers: fields.requested_reviewers ?? [],
    requested_teams: [],
    head: {
      label: `${author.login}:${headRef}`,
      ref: headRef,
      sha: fields.head_sha ?? sha('b'),
      user: author,
      repo: null,
    },
    base: {
      label: `octocat:${base}`,
      ref: base,
      sha: fields.base_sha ?? sha('a'),
      user: OCTOCAT,
    },
    _links: {
      self: { href: `https://api.github.com/repos/${repoFullName}/pulls/${number}` },
      html: { href: `https://github.com/${repoFullName}/pull/${number}` },
      issue: { href: `https://api.github.com/repos/${repoFullName}/issues/${number}` },
      review_comments: { href: `https://api.github.com/repos/${repoFullName}/pulls/${number}/comments` },
      review_comment: { href: `https://api.github.com/repos/${repoFullName}/pulls/comments{/number}` },
      commits: { href: `https://api.github.com/repos/${repoFullName}/pulls/${number}/commits` },
      statuses: { href: `https://api.github.com/repos/${repoFullName}/statuses/${fields.head_sha ?? sha('b')}` },
    },
  };
}

function makeIssue(repoFullName, number, fields) {
  const author = fields.user ?? OCTOCAT;
  const createdAt = fields.created_at ?? '2026-01-12T08:00:00Z';
  const issue = {
    url: `https://api.github.com/repos/${repoFullName}/issues/${number}`,
    repository_url: `https://api.github.com/repos/${repoFullName}`,
    labels_url: `https://api.github.com/repos/${repoFullName}/issues/${number}/labels{/name}`,
    comments_url: `https://api.github.com/repos/${repoFullName}/issues/${number}/comments`,
    events_url: `https://api.github.com/repos/${repoFullName}/issues/${number}/events`,
    html_url: `https://github.com/${repoFullName}/issues/${number}`,
    id: 20000 + number,
    node_id: `I_${number}`,
    number,
    title: fields.title ?? `Issue #${number}`,
    user: author,
    labels: fields.labels ?? [],
    state: fields.state ?? 'open',
    locked: false,
    assignee: fields.assignees?.[0] ?? null,
    assignees: fields.assignees ?? [],
    milestone: null,
    comments: fields.comments ?? 0,
    created_at: createdAt,
    updated_at: fields.updated_at ?? createdAt,
    closed_at: fields.closed_at ?? null,
    author_association: 'OWNER',
    active_lock_reason: null,
    body: fields.body ?? '',
    reactions: { url: '', total_count: 0, '+1': 0, '-1': 0, laugh: 0, hooray: 0, confused: 0, heart: 0, rocket: 0, eyes: 0 },
  };
  if (fields.pull_request) issue.pull_request = fields.pull_request;
  return issue;
}

function makeComment(id, body, user, createdAt, htmlUrl, apiUrl) {
  return {
    id,
    node_id: `IC_${id}`,
    url: apiUrl,
    html_url: htmlUrl,
    body,
    user,
    created_at: createdAt,
    updated_at: createdAt,
    author_association: 'OWNER',
    issue_url: apiUrl.replace(/\/comments$/, ''),
  };
}

export function createFakeGithubState(options = {}) {
  const helloWorld = makeRepo(1296269, OCTOCAT, 'hello-world', {
    description: 'My first repository on GitHub!',
    language: 'TypeScript',
    stargazers_count: 1500,
    watchers_count: 1500,
    forks_count: 800,
    open_issues_count: 2,
    topics: ['hello-world', 'sample'],
  });
  const spoonKnife = makeRepo(1300001, OCTOCAT, 'spoon-knife', {
    description: 'A tiny CLI helper.',
    language: 'JavaScript',
    stargazers_count: 3,
    open_issues_count: 0,
  });
  const widgets = makeRepo(1300002, ACME, 'widgets', {
    description: 'Widget toolkit',
    language: 'Go',
    stargazers_count: 42,
    forks_count: 4,
    open_issues_count: 1,
    topics: ['widgets'],
  });

  const state = {
    user: {
      login: 'octocat',
      id: 583231,
      node_id: 'MDQ6VXNlcjU4MzIzMQ==',
      avatar_url: 'https://github.com/octocat.png?size=64',
      gravatar_id: '',
      url: 'https://api.github.com/users/octocat',
      html_url: 'https://github.com/octocat',
      type: 'User',
      site_admin: false,
      name: 'The Octocat',
      company: '@github',
      blog: 'https://github.blog',
      location: 'San Francisco',
      email: 'octocat@github.com',
      hireable: null,
      bio: 'Fake GitHub user served by scripts/dev-fakes.mjs',
      twitter_username: null,
      public_repos: 2,
      public_gists: 0,
      followers: 100,
      following: 5,
      created_at: '2011-01-25T18:44:36Z',
      updated_at: '2026-01-14T09:00:00Z',
      plan: { name: 'pro', space: 976562499, collaborators: 0, private_repos: 9999 },
    },
    orgs: [
      { login: 'acme', id: 9000, node_id: 'O_kgDOacme', avatar_url: 'https://github.com/acme.png?size=64', description: 'Fake organization', url: 'https://api.github.com/orgs/acme', html_url: 'https://github.com/acme' },
    ],
    repos: [helloWorld, spoonKnife, widgets],
    branches: {
      'octocat/hello-world': [
        { name: 'main', commit: { sha: sha('a'), url: 'https://api.github.com/repos/octocat/hello-world/commits/' + sha('a') }, protected: true },
        { name: 'feature/greeting', commit: { sha: sha('b'), url: 'https://api.github.com/repos/octocat/hello-world/commits/' + sha('b') }, protected: false },
      ],
      'octocat/spoon-knife': [
        { name: 'main', commit: { sha: sha('c'), url: 'https://api.github.com/repos/octocat/spoon-knife/commits/' + sha('c') }, protected: true },
      ],
      'acme/widgets': [
        { name: 'main', commit: { sha: sha('d'), url: 'https://api.github.com/repos/acme/widgets/commits/' + sha('d') }, protected: true },
        { name: 'develop', commit: { sha: sha('e'), url: 'https://api.github.com/repos/acme/widgets/commits/' + sha('e') }, protected: false },
      ],
    },
    commits: {
      'octocat/hello-world': [
        makeCommit('octocat/hello-world', sha('1'), 'Add README', OCTOCAT, '2026-01-10T09:00:00Z'),
        makeCommit('octocat/hello-world', sha('2'), 'Add package.json', OCTOCAT, '2026-01-11T09:00:00Z', sha('1')),
        makeCommit('octocat/hello-world', sha('a'), 'Add greet helper', OCTOCAT, '2026-01-14T09:00:00Z', sha('2')),
        makeCommit('octocat/hello-world', sha('b'), 'Add greeting helper for PR', OCTOCAT, '2026-01-13T08:00:00Z', sha('a')),
      ],
      'octocat/spoon-knife': [
        makeCommit('octocat/spoon-knife', sha('c'), 'Initial commit', OCTOCAT, '2025-12-01T09:00:00Z'),
      ],
      'acme/widgets': [
        makeCommit('acme/widgets', sha('d'), 'Release v1.9', ACME, '2026-01-08T09:00:00Z'),
        makeCommit('acme/widgets', sha('e'), 'Start v2 branch', ACME, '2026-01-13T09:00:00Z', sha('d')),
      ],
    },
    // Files per repo. Binary entries use base64 with a `encoding: 'base64'` flag.
    contents: {
      'octocat/hello-world': {
        'README.md': '# hello-world\n\nFake README for octocat/hello-world.\n',
        'package.json': '{\n  "name": "hello-world",\n  "version": "1.0.0",\n  "main": "src/index.ts"\n}\n',
        'src/index.ts': 'export function greet(name: string): string {\n  return `Hello, ${name}!`;\n}\n',
        'src/greeting.ts': 'export function greetPerson(name: string) {\n  return `Hi there, ${name}!`;\n}\n',
      },
      'octocat/spoon-knife': {
        'README.md': '# spoon-knife\n\nA tiny CLI helper.\n',
        'index.js': 'export function main() {\n  console.log("spoon-knife");\n}\n',
      },
      'acme/widgets': {
        'README.md': '# widgets\n\nWidget toolkit used by the fake GitHub server.\n',
        'cmd/widget/main.go': 'package main\n\nfunc main() {}\n',
      },
    },
    pulls: {
      'octocat/hello-world': [
        makePull('octocat/hello-world', 1, {
          title: 'Add greeting helper',
          body: 'Adds a small greeting helper for the PR view.',
          head: 'feature/greeting',
          user: OCTOCAT,
          comments: 1,
          review_comments: 1,
          changed_files: 1,
          additions: 5,
          deletions: 0,
        }),
        makePull('octocat/hello-world', 2, {
          title: 'Fix typo in README',
          body: 'Corrects a typo in the README.',
          head: 'patch-1',
          base: 'main',
          state: 'closed',
          merged_at: '2026-01-10T12:00:00Z',
          closed_at: '2026-01-10T12:00:00Z',
          merge_commit_sha: sha('5'),
          comments: 0,
          review_comments: 0,
        }),
      ],
      'octocat/spoon-knife': [],
      'acme/widgets': [
        makePull('acme/widgets', 1, {
          title: 'Release v2 prep',
          body: 'Prepare the v2 release branch.',
          head: 'develop',
          base: 'main',
          user: ACME,
          comments: 0,
        }),
      ],
    },
    pullFiles: {
      'octocat/hello-world#1': [
        {
          sha: sha('f'),
          filename: 'src/greeting.ts',
          status: 'added',
          additions: 5,
          deletions: 0,
          changes: 5,
          blob_url: 'https://github.com/octocat/hello-world/blob/feature/greeting/src/greeting.ts',
          raw_url: 'https://github.com/octocat/hello-world/raw/feature/greeting/src/greeting.ts',
          contents_url: 'https://api.github.com/repos/octocat/hello-world/contents/src/greeting.ts',
          patch: '@@ -0,0 +1,5 @@\n+export function greetPerson(name: string) {\n+  return `Hi there, ${name}!`;\n+}\n',
        },
      ],
      'octocat/hello-world#2': [
        {
          sha: sha('9'),
          filename: 'README.md',
          status: 'modified',
          additions: 1,
          deletions: 1,
          changes: 2,
          blob_url: 'https://github.com/octocat/hello-world/blob/main/README.md',
          raw_url: 'https://github.com/octocat/hello-world/raw/main/README.md',
          contents_url: 'https://api.github.com/repos/octocat/hello-world/contents/README.md',
          patch: '@@ -1,2 +1,2 @@\n-# Hello World\n+# hello-world\n',
        },
      ],
      'acme/widgets#1': [
        {
          sha: sha('8'),
          filename: 'cmd/widget/main.go',
          status: 'modified',
          additions: 2,
          deletions: 0,
          changes: 2,
          blob_url: 'https://github.com/acme/widgets/blob/develop/cmd/widget/main.go',
          raw_url: 'https://github.com/acme/widgets/raw/develop/cmd/widget/main.go',
          contents_url: 'https://api.github.com/repos/acme/widgets/contents/cmd/widget/main.go',
          patch: '@@ -1,3 +1,5 @@\n package main\n \n func main() {}\n+\n+// v2\n',
        },
      ],
    },
    pullReviews: {
      'octocat/hello-world#1': [
        {
          id: 9001,
          node_id: 'PRR_9001',
          user: { ...HUBOT, type: 'User' },
          body: 'Looks good to me; one small suggestion.',
          state: 'COMMENTED',
          html_url: 'https://github.com/octocat/hello-world/pull/1#pullrequestreview-9001',
          pull_request_url: 'https://api.github.com/repos/octocat/hello-world/pulls/1',
          submitted_at: '2026-01-13T09:30:00Z',
          commit_id: sha('b'),
          author_association: 'COLLABORATOR',
        },
      ],
    },
    pullReviewComments: {
      'octocat/hello-world#1': [
        {
          id: 7001,
          node_id: 'PRRC_7001',
          url: 'https://api.github.com/repos/octocat/hello-world/pulls/comments/7001',
          html_url: 'https://github.com/octocat/hello-world/pull/1#discussion_r7001',
          pull_request_url: 'https://api.github.com/repos/octocat/hello-world/pulls/1',
          body: 'Could use a default name for empty input.',
          path: 'src/greeting.ts',
          position: 1,
          original_position: 1,
          commit_id: sha('b'),
          original_commit_id: sha('b'),
          diff_hunk: '@@ -0,0 +1,5 @@\n+export function greetPerson(name: string) {',
          user: HUBOT,
          created_at: '2026-01-13T09:25:00Z',
          updated_at: '2026-01-13T09:25:00Z',
          author_association: 'COLLABORATOR',
        },
      ],
    },
    issueComments: {
      'octocat/hello-world#1': [
        makeComment(3001, 'I can take this one.', OCTOCAT, '2026-01-12T10:00:00Z', 'https://github.com/octocat/hello-world/issues/1#issuecomment-3001', 'https://api.github.com/repos/octocat/hello-world/issues/1/comments'),
      ],
      'octocat/hello-world#2': [],
      'octocat/hello-world#3': [],
      'acme/widgets#1': [],
      'octocat/hello-world#pulls/1': [
        makeComment(8001, 'Thanks for the pull request!', OCTOCAT, '2026-01-13T08:10:00Z', 'https://github.com/octocat/hello-world/pull/1#issuecomment-8001', 'https://api.github.com/repos/octocat/hello-world/issues/1/comments'),
      ],
    },
    issues: {
      'octocat/hello-world': [
        makeIssue('octocat/hello-world', 1, {
          title: 'Greeting helper should handle empty names',
          body: 'When name is empty the helper should fall back to "world".',
          user: HUBOT,
          labels: [LABELS.bug],
          assignees: [OCTOCAT],
          comments: 1,
        }),
        makeIssue('octocat/hello-world', 2, {
          title: 'Add tests for greet()',
          body: 'We need unit tests for the greet helper.',
          user: OCTOCAT,
          labels: [LABELS.enhancement],
          comments: 0,
        }),
        makeIssue('octocat/hello-world', 3, {
          title: 'Initial import',
          body: 'First commit of the repository.',
          user: OCTOCAT,
          state: 'closed',
          closed_at: '2026-01-02T10:00:00Z',
          comments: 0,
        }),
      ],
      'octocat/spoon-knife': [],
      'acme/widgets': [
        makeIssue('acme/widgets', 1, {
          title: 'Widget rendering flickers on resize',
          body: 'Resizing the window repaints the widget twice.',
          user: HUBOT,
          labels: [LABELS.bug],
          assignees: [ACME],
          comments: 0,
        }),
      ],
    },
    notifications: [
      {
        id: 'notif-1',
        unread: true,
        reason: 'review_requested',
        updated_at: '2026-01-14T10:00:00Z',
        last_read_at: null,
        subject: {
          title: 'Add greeting helper',
          url: 'https://api.github.com/repos/octocat/hello-world/pulls/1',
          latest_comment_url: 'https://api.github.com/repos/octocat/hello-world/issues/1/comments',
          type: 'PullRequest',
        },
        repository: helloWorld,
        url: 'https://api.github.com/notifications/threads/notif-1',
        subscription_url: 'https://api.github.com/notifications/threads/notif-1/subscription',
      },
      {
        id: 'notif-2',
        unread: true,
        reason: 'assigned',
        updated_at: '2026-01-13T09:00:00Z',
        last_read_at: null,
        subject: {
          title: 'Greeting helper should handle empty names',
          url: 'https://api.github.com/repos/octocat/hello-world/issues/1',
          latest_comment_url: 'https://api.github.com/repos/octocat/hello-world/issues/1/comments',
          type: 'Issue',
        },
        repository: helloWorld,
        url: 'https://api.github.com/notifications/threads/notif-2',
        subscription_url: 'https://api.github.com/notifications/threads/notif-2/subscription',
      },
      {
        id: 'notif-3',
        unread: false,
        reason: 'mention',
        updated_at: '2026-01-12T09:00:00Z',
        last_read_at: '2026-01-12T10:00:00Z',
        subject: {
          title: 'Release v2 prep',
          url: 'https://api.github.com/repos/acme/widgets/pulls/1',
          latest_comment_url: 'https://api.github.com/repos/acme/widgets/issues/1/comments',
          type: 'PullRequest',
        },
        repository: widgets,
        url: 'https://api.github.com/notifications/threads/notif-3',
        subscription_url: 'https://api.github.com/notifications/threads/notif-3/subscription',
      },
    ],
    deviceFlows: new Map(),
    pendingDevicePolls: options.pendingDevicePolls ?? 1,
    acceptedTokens: new Set(),
    nextId: 5000,
    requests: [],
  };
  return state;
}

function repoKey(owner, repo) {
  return `${owner}/${repo}`.toLowerCase();
}

function findRepoByPath(state, owner, repo) {
  return state.repos.find((item) => item.full_name.toLowerCase() === repoKey(owner, repo)) ?? null;
}

function repoByFullName(state, fullName) {
  return state.repos.find((item) => item.full_name.toLowerCase() === fullName.toLowerCase()) ?? null;
}

function nextId(state) {
  state.nextId += 1;
  return state.nextId;
}

function paginate(items, url) {
  const perPageRaw = Number(url.searchParams.get('per_page') ?? 30);
  const pageRaw = Number(url.searchParams.get('page') ?? 1);
  const perPage = Number.isFinite(perPageRaw) && perPageRaw > 0 ? Math.min(100, Math.floor(perPageRaw)) : 30;
  const page = Number.isFinite(pageRaw) && pageRaw > 0 ? Math.floor(pageRaw) : 1;
  return items.slice((page - 1) * perPage, page * perPage);
}

function matchStateFilter(item, filter) {
  if (!filter || filter === 'all') return true;
  return item.state === filter;
}

const LABEL_PALETTE = ['d73a4a', '0075ca', 'a2eeef', 'cfd3d7', '7057ff', '008672', 'e4e669', 'fbca04'];

function labelObjects(names) {
  return names
    .map((entry) => {
      if (isRecord(entry)) return entry;
      const name = String(entry);
      if (LABELS[name]) return LABELS[name];
      let hash = 0;
      for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
      return label(7000 + (hash % 9000), name, LABEL_PALETTE[hash % LABEL_PALETTE.length], '');
    })
    .filter(Boolean);
}

function fileTreeEntries(state, repo) {
  const files = state.contents[repo.full_name] ?? {};
  const dirs = new Set();
  const entries = [];
  for (const [filePath, content] of Object.entries(files)) {
    const parts = filePath.split('/');
    for (let i = 1; i < parts.length; i += 1) dirs.add(parts.slice(0, i).join('/'));
    const buf = Buffer.from(content, 'utf8');
    entries.push({ path: filePath, mode: '100644', type: 'blob', sha: sha('7'), size: buf.length, url: `https://api.github.com/repos/${repo.full_name}/git/blobs/${sha('7')}` });
  }
  for (const dir of dirs) {
    entries.push({ path: dir, mode: '040000', type: 'tree', sha: sha('6'), url: `https://api.github.com/repos/${repo.full_name}/git/trees/${sha('6')}` });
  }
  entries.sort((a, b) => a.path.localeCompare(b.path));
  return entries;
}

function contentResponseFor(state, repo, reqPath, ref) {
  const files = state.contents[repo.full_name] ?? {};
  const clean = reqPath.replace(/^\/+|\/+$/g, '');
  const baseUrl = `https://api.github.com/repos/${repo.full_name}/contents`;
  const htmlBase = `https://github.com/${repo.full_name}/blob/${ref ?? repo.default_branch}`;
  if (clean === '') {
    const seenDirs = new Set();
    const items = [];
    for (const filePath of Object.keys(files).sort()) {
      const parts = filePath.split('/');
      if (parts.length === 1) {
        const content = files[filePath];
        const buf = Buffer.from(content, 'utf8');
        items.push({
          name: filePath,
          path: filePath,
          sha: sha('7'),
          size: buf.length,
          url: `${baseUrl}/${filePath}?ref=${ref ?? repo.default_branch}`,
          html_url: `${htmlBase}/${filePath}`,
          git_url: `https://api.github.com/repos/${repo.full_name}/git/blobs/${sha('7')}`,
          download_url: `https://raw.githubusercontent.com/${repo.full_name}/${ref ?? repo.default_branch}/${filePath}`,
          type: 'file',
          _links: { self: `${baseUrl}/${filePath}`, git: '', html: `${htmlBase}/${filePath}` },
        });
      } else if (!seenDirs.has(parts[0])) {
        seenDirs.add(parts[0]);
        items.push({
          name: parts[0],
          path: parts[0],
          sha: sha('6'),
          size: 0,
          url: `${baseUrl}/${parts[0]}?ref=${ref ?? repo.default_branch}`,
          html_url: `https://github.com/${repo.full_name}/tree/${ref ?? repo.default_branch}/${parts[0]}`,
          git_url: `https://api.github.com/repos/${repo.full_name}/git/trees/${sha('6')}`,
          download_url: null,
          type: 'dir',
          _links: { self: `${baseUrl}/${parts[0]}`, git: '', html: '' },
        });
      }
    }
    return { status: 200, body: items };
  }
  if (Object.prototype.hasOwnProperty.call(files, clean)) {
    const content = files[clean];
    const buf = Buffer.from(content, 'utf8');
    const name = clean.split('/').pop();
    return {
      status: 200,
      body: {
        name,
        path: clean,
        sha: sha('7'),
        size: buf.length,
        url: `${baseUrl}/${clean}?ref=${ref ?? repo.default_branch}`,
        html_url: `${htmlBase}/${clean}`,
        git_url: `https://api.github.com/repos/${repo.full_name}/git/blobs/${sha('7')}`,
        download_url: `https://raw.githubusercontent.com/${repo.full_name}/${ref ?? repo.default_branch}/${clean}`,
        type: 'file',
        content: buf.toString('base64'),
        encoding: 'base64',
        _links: { self: `${baseUrl}/${clean}`, git: '', html: `${htmlBase}/${clean}` },
      },
    };
  }
  const prefix = `${clean}/`;
  const children = Object.keys(files).filter((filePath) => filePath.startsWith(prefix));
  if (children.length > 0) {
    const seen = new Set();
    const items = [];
    for (const filePath of children.sort()) {
      const rest = filePath.slice(prefix.length);
      const parts = rest.split('/');
      if (parts.length === 1) {
        const content = files[filePath];
        const buf = Buffer.from(content, 'utf8');
        items.push({
          name: parts[0],
          path: filePath,
          sha: sha('7'),
          size: buf.length,
          url: `${baseUrl}/${filePath}?ref=${ref ?? repo.default_branch}`,
          html_url: `${htmlBase}/${filePath}`,
          git_url: `https://api.github.com/repos/${repo.full_name}/git/blobs/${sha('7')}`,
          download_url: `https://raw.githubusercontent.com/${repo.full_name}/${ref ?? repo.default_branch}/${filePath}`,
          type: 'file',
          _links: { self: `${baseUrl}/${filePath}`, git: '', html: `${htmlBase}/${filePath}` },
        });
      } else if (!seen.has(parts[0])) {
        seen.add(parts[0]);
        const dirPath = `${clean}/${parts[0]}`;
        items.push({
          name: parts[0],
          path: dirPath,
          sha: sha('6'),
          size: 0,
          url: `${baseUrl}/${dirPath}?ref=${ref ?? repo.default_branch}`,
          html_url: `https://github.com/${repo.full_name}/tree/${ref ?? repo.default_branch}/${dirPath}`,
          git_url: `https://api.github.com/repos/${repo.full_name}/git/trees/${sha('6')}`,
          download_url: null,
          type: 'dir',
          _links: { self: `${baseUrl}/${dirPath}`, git: '', html: '' },
        });
      }
    }
    return { status: 200, body: items };
  }
  return { status: 404, body: { message: 'Not Found' } };
}

function threadRepoSummary(repo) {
  return {
    id: repo.id,
    node_id: repo.node_id,
    name: repo.name,
    full_name: repo.full_name,
    private: repo.private,
    owner: repo.owner,
    html_url: repo.html_url,
    description: repo.description,
    fork: repo.fork,
    url: repo.url,
  };
}

function issueToSearchItem(issue) {
  return {
    url: issue.url,
    repository_url: issue.repository_url,
    labels_url: issue.labels_url,
    comments_url: issue.comments_url,
    events_url: issue.events_url,
    html_url: issue.html_url,
    id: issue.id,
    node_id: issue.node_id,
    number: issue.number,
    title: issue.title,
    user: issue.user,
    labels: issue.labels,
    state: issue.state,
    locked: issue.locked,
    assignee: issue.assignee,
    assignees: issue.assignees,
    milestone: issue.milestone,
    comments: issue.comments,
    created_at: issue.created_at,
    updated_at: issue.updated_at,
    closed_at: issue.closed_at,
    author_association: issue.author_association,
    body: issue.body,
    score: 1.0,
  };
}

function pullToSearchItem(pull) {
  return {
    url: pull.url,
    repository_url: pull.issue_url.replace(/\/issues\/\d+$/, ''),
    labels_url: pull.issue_url + '/labels{/name}',
    comments_url: pull.issue_url + '/comments',
    events_url: pull.issue_url + '/events',
    html_url: pull.html_url,
    id: pull.id,
    node_id: pull.node_id,
    number: pull.number,
    title: pull.title,
    user: pull.user,
    labels: pull.labels,
    state: pull.state,
    locked: pull.locked,
    assignee: null,
    assignees: [],
    milestone: null,
    comments: pull.comments,
    created_at: pull.created_at,
    updated_at: pull.updated_at,
    closed_at: pull.closed_at,
    author_association: 'OWNER',
    draft: pull.draft,
    pull_request: {
      url: pull.url,
      html_url: pull.html_url,
      diff_url: pull.diff_url,
      patch_url: pull.patch_url,
      merged_at: pull.merged_at,
    },
    body: pull.body,
    score: 1.0,
  };
}

function searchMatches(text, query) {
  const terms = query
    .split(/\s+/)
    .filter((term) => term && !/^[a-z-]+:/i.test(term))
    .map((term) => term.toLowerCase());
  if (terms.length === 0) return true;
  const haystack = text.toLowerCase();
  return terms.every((term) => haystack.includes(term));
}

function searchQualifier(query, key) {
  const match = new RegExp(`(?:^|\\s)${key}:([^\\s]+)`, 'i').exec(query);
  return match ? match[1] : null;
}

function recordRequest(state, req, url, extra = {}) {
  state.requests.push({ method: req.method, path: url.pathname, query: url.search, at: Date.now(), ...extra });
  if (state.requests.length > 200) state.requests.splice(0, state.requests.length - 200);
}

function createGithubRequestHandler(state) {
  const routes = [];
  const route = (method, pattern, handler) => {
    const keys = [];
    const source = pattern
      .replace(/:([a-zA-Z]+)/g, (_m, key) => {
        keys.push(key);
        return '([^/]+)';
      })
      .replace(/\*/g, () => {
        keys.push('*');
        return '(.*)';
      });
    routes.push({ method, regex: new RegExp(`^${source}$`), keys, handler });
  };

  // --- user & orgs ---
  route('GET', '/user', (_p, { state: s, req }) => sendJson(req.res, 200, s.user));
  route('PATCH', '/user', async (_p, { state: s, req }) => {
    const body = await readJson(req);
    if (!isRecord(body)) return sendJson(req.res, 400, { message: 'Problems parsing JSON' });
    for (const key of ['name', 'bio', 'company', 'location', 'blog', 'email']) {
      if (typeof body[key] === 'string') s.user[key] = body[key];
    }
    s.user.updated_at = new Date().toISOString();
    sendJson(req.res, 200, s.user);
  });
  route('GET', '/user/emails', (_p, { req }) =>
    sendJson(req.res, 200, [
      { email: 'octocat@github.com', primary: true, verified: true, visibility: 'public' },
      { email: 'octocat@example.com', primary: false, verified: true, visibility: 'private' },
    ]),
  );
  route('GET', '/user/orgs', (_p, { state: s, req }) => sendJson(req.res, 200, s.orgs));
  route('GET', '/user/repos', (_p, { state: s, req, url }) => {
    const sort = url.searchParams.get('sort') ?? 'full_name';
    const repos = [...s.repos];
    if (sort === 'updated') repos.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    else if (sort === 'pushed') repos.sort((a, b) => b.pushed_at.localeCompare(a.pushed_at));
    else if (sort === 'created') repos.sort((a, b) => b.created_at.localeCompare(a.created_at));
    else repos.sort((a, b) => a.full_name.localeCompare(b.full_name));
    sendJson(req.res, 200, paginate(repos, url));
  });
  route('POST', '/user/repos', async (_p, { state: s, req }) => {
    const body = await readJson(req);
    if (!isRecord(body) || typeof body.name !== 'string' || !body.name.trim()) {
      return sendJson(req.res, 422, { message: 'Repository creation failed.', errors: [{ resource: 'Repository', field: 'name', code: 'missing_field' }] });
    }
    const name = body.name.trim();
    if (s.repos.some((repo) => repo.name.toLowerCase() === name.toLowerCase() && repo.owner.login === s.user.login)) {
      return sendJson(req.res, 422, { message: 'Repository creation failed.', errors: [{ resource: 'Repository', field: 'name', code: 'custom', message: 'name already exists on this account' }] });
    }
    const repo = makeRepo(nextId(s), OCTOCAT, name, {
      description: typeof body.description === 'string' ? body.description : '',
      private: body.private === true,
      default_branch: typeof body.default_branch === 'string' && body.default_branch ? body.default_branch : 'main',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    s.repos.unshift(repo);
    s.branches[repo.full_name] = [{ name: repo.default_branch, commit: { sha: sha('a'), url: `https://api.github.com/repos/${repo.full_name}/commits/${sha('a')}` }, protected: true }];
    s.commits[repo.full_name] = [];
    s.contents[repo.full_name] = { 'README.md': `# ${name}\n\n${repo.description}\n` };
    s.pulls[repo.full_name] = [];
    s.issues[repo.full_name] = [];
    sendJson(req.res, 201, repo);
  });
  route('GET', '/user/:login', (params, { state: s, req }) => {
    const login = params.login.toLowerCase();
    if (login === 'octocat') return sendJson(req.res, 200, s.user);
    if (login === 'hubot') return sendJson(req.res, 200, { ...HUBOT, name: 'Hubot', company: 'GitHub' });
    if (login === 'acme') return sendJson(req.res, 200, { ...ACME, name: 'Acme Inc' });
    sendJson(req.res, 404, { message: 'Not Found' });
  });
  route('GET', '/rate_limit', (_p, { req }) => {
    const reset = Math.floor(Date.now() / 1000) + 3600;
    const core = { limit: 5000, remaining: 4999, reset, used: 1, resource: 'core' };
    sendJson(req.res, 200, { resources: { core, search: { ...core, limit: 30 }, graphql: core, integration_manifest: core }, rate: core });
  });
  route('GET', '/users/:login/repos', (params, { state: s, req, url }) => {
    const repos = s.repos.filter((repo) => repo.owner.login.toLowerCase() === params.login.toLowerCase());
    sendJson(req.res, 200, paginate(repos, url));
  });

  // --- repositories ---
  route('GET', '/repos/:owner/:repo', (params, { state: s, req }) => {
    const repo = findRepoByPath(s, params.owner, params.repo);
    if (!repo) return sendJson(req.res, 404, { message: 'Not Found' });
    sendJson(req.res, 200, repo);
  });
  route('DELETE', '/repos/:owner/:repo', (params, { state: s, req }) => {
    const repo = findRepoByPath(s, params.owner, params.repo);
    if (!repo) return sendJson(req.res, 404, { message: 'Not Found' });
    s.repos = s.repos.filter((item) => item !== repo);
    sendEmpty(req.res, 204);
  });
  route('GET', '/repos/:owner/:repo/languages', (params, { state: s, req }) => {
    const repo = findRepoByPath(s, params.owner, params.repo);
    if (!repo) return sendJson(req.res, 404, { message: 'Not Found' });
    sendJson(req.res, 200, { [repo.language || 'TypeScript']: 4096 });
  });
  route('GET', '/repos/:owner/:repo/branches', (params, { state: s, req, url }) => {
    const repo = findRepoByPath(s, params.owner, params.repo);
    if (!repo) return sendJson(req.res, 404, { message: 'Not Found' });
    sendJson(req.res, 200, paginate(s.branches[repo.full_name] ?? [], url));
  });
  route('GET', '/repos/:owner/:repo/branches/:branch', (params, { state: s, req }) => {
    const repo = findRepoByPath(s, params.owner, params.repo);
    if (!repo) return sendJson(req.res, 404, { message: 'Not Found' });
    const branch = (s.branches[repo.full_name] ?? []).find((item) => item.name === decodeURIComponent(params.branch));
    if (!branch) return sendJson(req.res, 404, { message: 'Branch not found' });
    sendJson(req.res, 200, branch);
  });
  route('POST', '/repos/:owner/:repo/branches', async (params, { state: s, req }) => {
    const repo = findRepoByPath(s, params.owner, params.repo);
    if (!repo) return sendJson(req.res, 404, { message: 'Not Found' });
    const body = await readJson(req);
    const name = isRecord(body) && typeof body.name === 'string' ? body.name : '';
    if (!name) return sendJson(req.res, 422, { message: 'Validation Failed' });
    s.branches[repo.full_name] = s.branches[repo.full_name] ?? [];
    if (!s.branches[repo.full_name].some((item) => item.name === name)) {
      const sourceSha = isRecord(body) && typeof body.sha === 'string' ? body.sha : sha('a');
      s.branches[repo.full_name].push({ name, commit: { sha: sourceSha, url: `https://api.github.com/repos/${repo.full_name}/commits/${sourceSha}` }, protected: false });
    }
    sendJson(req.res, 201, s.branches[repo.full_name].find((item) => item.name === name));
  });
  route('GET', '/repos/:owner/:repo/commits', (params, { state: s, req, url }) => {
    const repo = findRepoByPath(s, params.owner, params.repo);
    if (!repo) return sendJson(req.res, 404, { message: 'Not Found' });
    let commits = s.commits[repo.full_name] ?? [];
    const branch = url.searchParams.get('sha');
    if (branch && branch !== 'main' && branch !== repo.default_branch) {
      const exists = (s.branches[repo.full_name] ?? []).some((item) => item.name === branch);
      if (exists) commits = commits.filter((commit) => commit.sha === sha('b') || commit.sha === sha('e') || commit.sha === sha('a') || commit.sha === sha('d'));
    }
    sendJson(req.res, 200, paginate(commits, url));
  });
  route('GET', '/repos/:owner/:repo/commits/:sha/check-runs', (params, { state: s, req }) => {
    const repo = findRepoByPath(s, params.owner, params.repo);
    if (!repo) return sendJson(req.res, 404, { message: 'Not Found' });
    sendJson(req.res, 200, { total_count: 0, check_runs: [] });
  });
  route('GET', '/repos/:owner/:repo/commits/:sha/status', (params, { state: s, req }) => {
    const repo = findRepoByPath(s, params.owner, params.repo);
    if (!repo) return sendJson(req.res, 404, { message: 'Not Found' });
    sendJson(req.res, 200, { state: 'success', total_count: 0, statuses: [], sha: params.sha });
  });
  route('GET', '/repos/:owner/:repo/commits/:sha', (params, { state: s, req }) => {
    const repo = findRepoByPath(s, params.owner, params.repo);
    if (!repo) return sendJson(req.res, 404, { message: 'Not Found' });
    const ref = decodeURIComponent(params.sha);
    let commit = (s.commits[repo.full_name] ?? []).find((item) => item.sha === ref || item.sha.startsWith(ref));
    if (!commit) {
      const branch = (s.branches[repo.full_name] ?? []).find((item) => item.name === ref);
      if (branch) commit = (s.commits[repo.full_name] ?? []).find((item) => item.sha === branch.commit.sha);
    }
    if (!commit) return sendJson(req.res, 404, { message: 'No commit found for SHA' });
    sendJson(req.res, 200, commit);
  });
  route('GET', '/repos/:owner/:repo/git/trees/:sha', (params, { state: s, req, url }) => {
    const repo = findRepoByPath(s, params.owner, params.repo);
    if (!repo) return sendJson(req.res, 404, { message: 'Not Found' });
    const entries = fileTreeEntries(s, repo);
    sendJson(req.res, 200, { sha: params.sha, url: `https://api.github.com/repos/${repo.full_name}/git/trees/${params.sha}`, tree: entries, truncated: false });
  });
  route('GET', '/repos/:owner/:repo/contents', (params, { state: s, req, url }) => {
    const repo = findRepoByPath(s, params.owner, params.repo);
    if (!repo) return sendJson(req.res, 404, { message: 'Not Found' });
    const result = contentResponseFor(s, repo, '', url.searchParams.get('ref') ?? undefined);
    sendJson(req.res, result.status, result.body);
  });
  route('GET', '/repos/:owner/:repo/contents/*', (params, { state: s, req, url }) => {
    const repo = findRepoByPath(s, params.owner, params.repo);
    if (!repo) return sendJson(req.res, 404, { message: 'Not Found' });
    const result = contentResponseFor(s, repo, decodeURIComponent(params['*'] ?? ''), url.searchParams.get('ref') ?? undefined);
    sendJson(req.res, result.status, result.body);
  });
  route('PUT', '/repos/:owner/:repo/contents/*', async (params, { state: s, req }) => {
    const repo = findRepoByPath(s, params.owner, params.repo);
    if (!repo) return sendJson(req.res, 404, { message: 'Not Found' });
    const body = await readJson(req);
    if (!isRecord(body) || typeof body.content !== 'string' || typeof body.message !== 'string') {
      return sendJson(req.res, 422, { message: 'Validation Failed' });
    }
    const filePath = decodeURIComponent(params['*'] ?? '');
    s.contents[repo.full_name] = s.contents[repo.full_name] ?? {};
    s.contents[repo.full_name][filePath] = Buffer.from(body.content, 'base64').toString('utf8');
    sendJson(req.res, 200, { content: { path: filePath }, commit: { sha: sha('c'), message: body.message } });
  });
  route('GET', '/repos/:owner/:repo/readme', (params, { state: s, req }) => {
    const repo = findRepoByPath(s, params.owner, params.repo);
    if (!repo) return sendJson(req.res, 404, { message: 'Not Found' });
    const result = contentResponseFor(s, repo, 'README.md');
    sendJson(req.res, result.status, result.body);
  });

  // --- pulls ---
  const requireRepo = (req, res, s, params) => {
    const repo = findRepoByPath(s, params.owner, params.repo);
    if (!repo) {
      sendJson(res, 404, { message: 'Not Found' });
      return null;
    }
    return repo;
  };
  const pullsOf = (s, repo) => s.pulls[repo.full_name] ?? (s.pulls[repo.full_name] = []);

  route('GET', '/repos/:owner/:repo/pulls', (params, { state: s, req, url }) => {
    const repo = requireRepo(req, req.res, s, params);
    if (!repo) return;
    const stateFilter = url.searchParams.get('state') ?? 'open';
    const head = url.searchParams.get('head');
    const base = url.searchParams.get('base');
    let pulls = pullsOf(s, repo).filter((pull) => matchStateFilter(pull, stateFilter));
    if (head) pulls = pulls.filter((pull) => pull.head.label === head || pull.head.ref === head.split(':').pop());
    if (base) pulls = pulls.filter((pull) => pull.base.ref === base);
    sendJson(req.res, 200, paginate(pulls, url));
  });
  route('POST', '/repos/:owner/:repo/pulls', async (params, { state: s, req }) => {
    const repo = requireRepo(req, req.res, s, params);
    if (!repo) return;
    const body = await readJson(req);
    if (!isRecord(body) || typeof body.title !== 'string' || !body.title.trim() || typeof body.head !== 'string' || typeof body.base !== 'string') {
      return sendJson(req.res, 422, { message: 'Validation Failed', errors: [{ resource: 'PullRequest', field: 'title', code: 'missing_field' }] });
    }
    const pulls = pullsOf(s, repo);
    const number = pulls.reduce((max, pull) => Math.max(max, pull.number), 0) + 1;
    const pull = makePull(repo.full_name, number, {
      title: body.title,
      body: typeof body.body === 'string' ? body.body : '',
      head: body.head,
      base: body.base,
      draft: body.draft === true,
      created_at: new Date().toISOString(),
    });
    pulls.push(pull);
    s.pullFiles[`${repo.full_name}#${number}`] = [];
    s.pullReviews[`${repo.full_name}#${number}`] = [];
    s.pullReviewComments[`${repo.full_name}#${number}`] = [];
    s.issueComments[`${repo.full_name}#pulls/${number}`] = [];
    sendJson(req.res, 201, pull);
  });
  route('GET', '/repos/:owner/:repo/pulls/:number', (params, { state: s, req }) => {
    const repo = requireRepo(req, req.res, s, params);
    if (!repo) return;
    const pull = pullsOf(s, repo).find((item) => item.number === Number(params.number));
    if (!pull) return sendJson(req.res, 404, { message: 'Not Found' });
    sendJson(req.res, 200, pull);
  });
  route('PATCH', '/repos/:owner/:repo/pulls/:number', async (params, { state: s, req }) => {
    const repo = requireRepo(req, req.res, s, params);
    if (!repo) return;
    const pull = pullsOf(s, repo).find((item) => item.number === Number(params.number));
    if (!pull) return sendJson(req.res, 404, { message: 'Not Found' });
    const body = await readJson(req);
    if (!isRecord(body)) return sendJson(req.res, 400, { message: 'Problems parsing JSON' });
    for (const field of ['title', 'body', 'base', 'state']) {
      if (typeof body[field] === 'string' && field !== 'base') pull[field] = body[field];
    }
    if (typeof body.base === 'string') pull.base = { ...pull.base, ref: body.base, label: `octocat:${body.base}` };
    if (pull.state === 'closed' && !pull.closed_at) pull.closed_at = new Date().toISOString();
    if (pull.state === 'open') pull.closed_at = null;
    pull.updated_at = new Date().toISOString();
    sendJson(req.res, 200, pull);
  });
  route('PUT', '/repos/:owner/:repo/pulls/:number/merge', async (params, { state: s, req }) => {
    const repo = requireRepo(req, req.res, s, params);
    if (!repo) return;
    const pull = pullsOf(s, repo).find((item) => item.number === Number(params.number));
    if (!pull) return sendJson(req.res, 404, { message: 'Not Found' });
    if (pull.merged) return sendJson(req.res, 405, { message: 'Pull Request is not mergeable' });
    const body = await readJson(req);
    const mergeMethod = isRecord(body) && typeof body.merge_method === 'string' ? body.merge_method : 'merge';
    const now = new Date().toISOString();
    pull.merged = true;
    pull.merged_at = now;
    pull.closed_at = now;
    pull.state = 'closed';
    pull.merge_commit_sha = sha('9');
    pull.updated_at = now;
    sendJson(req.res, 200, { sha: pull.merge_commit_sha, merged: true, message: `Pull Request successfully merged (${mergeMethod})` });
  });
  route('GET', '/repos/:owner/:repo/pulls/:number/files', (params, { state: s, req, url }) => {
    const repo = requireRepo(req, req.res, s, params);
    if (!repo) return;
    const files = s.pullFiles[`${repo.full_name}#${Number(params.number)}`] ?? [];
    sendJson(req.res, 200, paginate(files, url));
  });
  route('GET', '/repos/:owner/:repo/pulls/:number/commits', (params, { state: s, req }) => {
    const repo = requireRepo(req, req.res, s, params);
    if (!repo) return;
    sendJson(req.res, 200, (s.commits[repo.full_name] ?? []).slice(0, 1));
  });
  route('GET', '/repos/:owner/:repo/pulls/:number/reviews', (params, { state: s, req }) => {
    const repo = requireRepo(req, req.res, s, params);
    if (!repo) return;
    sendJson(req.res, 200, s.pullReviews[`${repo.full_name}#${Number(params.number)}`] ?? []);
  });
  route('POST', '/repos/:owner/:repo/pulls/:number/reviews', async (params, { state: s, req }) => {
    const repo = requireRepo(req, req.res, s, params);
    if (!repo) return;
    const pull = pullsOf(s, repo).find((item) => item.number === Number(params.number));
    if (!pull) return sendJson(req.res, 404, { message: 'Not Found' });
    const body = await readJson(req);
    const stateMap = { APPROVE: 'APPROVED', REQUEST_CHANGES: 'CHANGES_REQUESTED', COMMENT: 'COMMENTED' };
    const event = isRecord(body) && typeof body.event === 'string' ? body.event.toUpperCase() : 'COMMENT';
    const review = {
      id: nextId(s),
      node_id: `PRR_${s.nextId}`,
      user: OCTOCAT,
      body: isRecord(body) && typeof body.body === 'string' ? body.body : '',
      state: stateMap[event] ?? 'COMMENTED',
      html_url: `${pull.html_url}#pullrequestreview-${s.nextId}`,
      pull_request_url: pull.url,
      submitted_at: new Date().toISOString(),
      commit_id: pull.head.sha,
      author_association: 'OWNER',
    };
    (s.pullReviews[`${repo.full_name}#${pull.number}`] ??= []).push(review);
    sendJson(req.res, 200, review);
  });
  route('GET', '/repos/:owner/:repo/pulls/:number/comments', (params, { state: s, req }) => {
    const repo = requireRepo(req, req.res, s, params);
    if (!repo) return;
    sendJson(req.res, 200, s.pullReviewComments[`${repo.full_name}#${Number(params.number)}`] ?? []);
  });
  route('POST', '/repos/:owner/:repo/pulls/:number/comments', async (params, { state: s, req }) => {
    const repo = requireRepo(req, req.res, s, params);
    if (!repo) return;
    const pull = pullsOf(s, repo).find((item) => item.number === Number(params.number));
    if (!pull) return sendJson(req.res, 404, { message: 'Not Found' });
    const body = await readJson(req);
    if (!isRecord(body) || typeof body.body !== 'string') return sendJson(req.res, 422, { message: 'Validation Failed' });
    const id = nextId(s);
    const comment = {
      id,
      node_id: `PRRC_${id}`,
      url: `https://api.github.com/repos/${repo.full_name}/pulls/comments/${id}`,
      html_url: `${pull.html_url}#discussion_r${id}`,
      pull_request_url: pull.url,
      body: body.body,
      path: typeof body.path === 'string' ? body.path : null,
      position: typeof body.position === 'number' ? body.position : null,
      commit_id: pull.head.sha,
      user: OCTOCAT,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      author_association: 'OWNER',
      in_reply_to_id: typeof body.in_reply_to === 'number' ? body.in_reply_to : undefined,
    };
    (s.pullReviewComments[`${repo.full_name}#${pull.number}`] ??= []).push(comment);
    if (typeof comment.in_reply_to_id === 'undefined') delete comment.in_reply_to_id;
    pull.review_comments = s.pullReviewComments[`${repo.full_name}#${pull.number}`].length;
    sendJson(req.res, 201, comment);
  });
  route('PATCH', '/repos/:owner/:repo/pulls/comments/:id', async (params, { state: s, req }) => {
    const repo = requireRepo(req, req.res, s, params);
    if (!repo) return;
    const body = await readJson(req);
    for (const list of Object.values(s.pullReviewComments)) {
      const comment = list.find((item) => item.id === Number(params.id));
      if (comment && isRecord(body) && typeof body.body === 'string') {
        comment.body = body.body;
        comment.updated_at = new Date().toISOString();
        return sendJson(req.res, 200, comment);
      }
    }
    sendJson(req.res, 404, { message: 'Not Found' });
  });
  route('DELETE', '/repos/:owner/:repo/pulls/comments/:id', (params, { state: s, req }) => {
    const repo = requireRepo(req, req.res, s, params);
    if (!repo) return;
    for (const [key, list] of Object.entries(s.pullReviewComments)) {
      const index = list.findIndex((item) => item.id === Number(params.id));
      if (index >= 0) {
        list.splice(index, 1);
        s.pullReviewComments[key] = list;
        return sendEmpty(req.res, 204);
      }
    }
    sendJson(req.res, 404, { message: 'Not Found' });
  });

  // --- issues ---
  const issuesOf = (s, repo) => s.issues[repo.full_name] ?? (s.issues[repo.full_name] = []);

  route('GET', '/repos/:owner/:repo/issues', (params, { state: s, req, url }) => {
    const repo = requireRepo(req, req.res, s, params);
    if (!repo) return;
    const stateFilter = url.searchParams.get('state') ?? 'open';
    const labels = (url.searchParams.get('labels') ?? '').split(',').filter(Boolean);
    const assignee = url.searchParams.get('assignee');
    const creator = url.searchParams.get('creator');
    const mentioned = url.searchParams.get('mentioned');
    let issues = issuesOf(s, repo).filter((issue) => matchStateFilter(issue, stateFilter));
    if (labels.length > 0) issues = issues.filter((issue) => labels.every((name) => issue.labels.some((item) => item.name === name)));
    if (assignee) issues = issues.filter((issue) => issue.assignees.some((user) => user.login === assignee));
    if (creator) issues = issues.filter((issue) => issue.user.login === creator);
    if (mentioned) issues = issues.filter((issue) => issue.body.includes(`@${mentioned}`) || issue.user.login === mentioned);
    sendJson(req.res, 200, paginate(issues, url));
  });
  route('POST', '/repos/:owner/:repo/issues', async (params, { state: s, req }) => {
    const repo = requireRepo(req, req.res, s, params);
    if (!repo) return;
    const body = await readJson(req);
    if (!isRecord(body) || typeof body.title !== 'string' || !body.title.trim()) {
      return sendJson(req.res, 422, { message: 'Validation Failed', errors: [{ resource: 'Issue', field: 'title', code: 'missing_field' }] });
    }
    const issues = issuesOf(s, repo);
    const number = issues.reduce((max, issue) => Math.max(max, issue.number), 0) + 1;
    const issue = makeIssue(repo.full_name, number, {
      title: body.title,
      body: typeof body.body === 'string' ? body.body : '',
      labels: Array.isArray(body.labels) ? labelObjects(body.labels) : [],
      assignees: Array.isArray(body.assignees) ? body.assignees.map((login) => actor(String(login))) : [],
      user: OCTOCAT,
      created_at: new Date().toISOString(),
    });
    issues.push(issue);
    s.issueComments[`${repo.full_name}#${number}`] = [];
    repo.open_issues_count = issues.filter((item) => item.state === 'open').length;
    sendJson(req.res, 201, issue);
  });
  route('GET', '/repos/:owner/:repo/issues/:number', (params, { state: s, req }) => {
    const repo = requireRepo(req, req.res, s, params);
    if (!repo) return;
    const number = Number(params.number);
    const issue = issuesOf(s, repo).find((item) => item.number === number);
    if (issue) return sendJson(req.res, 200, issue);
    const pull = pullsOf(s, repo).find((item) => item.number === number);
    if (pull) {
      return sendJson(req.res, 200, {
        url: pull.issue_url,
        repository_url: `https://api.github.com/repos/${repo.full_name}`,
        labels_url: `${pull.issue_url}/labels{/name}`,
        comments_url: `${pull.issue_url}/comments`,
        events_url: `${pull.issue_url}/events`,
        html_url: pull.html_url,
        id: pull.id,
        node_id: pull.node_id,
        number: pull.number,
        title: pull.title,
        user: pull.user,
        labels: pull.labels,
        state: pull.state,
        locked: pull.locked,
        assignee: null,
        assignees: [],
        milestone: null,
        comments: pull.comments,
        created_at: pull.created_at,
        updated_at: pull.updated_at,
        closed_at: pull.closed_at,
        author_association: 'OWNER',
        body: pull.body,
        pull_request: { url: pull.url, html_url: pull.html_url, diff_url: pull.diff_url, patch_url: pull.patch_url, merged_at: pull.merged_at },
      });
    }
    sendJson(req.res, 404, { message: 'Not Found' });
  });
  route('PATCH', '/repos/:owner/:repo/issues/:number', async (params, { state: s, req }) => {
    const repo = requireRepo(req, req.res, s, params);
    if (!repo) return;
    const number = Number(params.number);
    const issue = issuesOf(s, repo).find((item) => item.number === number);
    if (!issue) return sendJson(req.res, 404, { message: 'Not Found' });
    const body = await readJson(req);
    if (!isRecord(body)) return sendJson(req.res, 400, { message: 'Problems parsing JSON' });
    if (typeof body.title === 'string') issue.title = body.title;
    if (typeof body.body === 'string') issue.body = body.body;
    if (body.state === 'open' || body.state === 'closed') {
      issue.state = body.state;
      issue.closed_at = body.state === 'closed' ? new Date().toISOString() : null;
    }
    if (Array.isArray(body.labels)) issue.labels = labelObjects(body.labels);
    if (Array.isArray(body.assignees)) {
      issue.assignees = body.assignees.map((login) => actor(String(login)));
      issue.assignee = issue.assignees[0] ?? null;
    }
    issue.updated_at = new Date().toISOString();
    repo.open_issues_count = issuesOf(s, repo).filter((item) => item.state === 'open').length;
    sendJson(req.res, 200, issue);
  });
  route('POST', '/repos/:owner/:repo/issues/:number/labels', async (params, { state: s, req }) => {
    const repo = requireRepo(req, req.res, s, params);
    if (!repo) return;
    const issue = issuesOf(s, repo).find((item) => item.number === Number(params.number));
    if (!issue) return sendJson(req.res, 404, { message: 'Not Found' });
    const body = await readJson(req);
    const names = Array.isArray(body) ? body : isRecord(body) && Array.isArray(body.labels) ? body.labels : [];
    for (const entry of labelObjects(names)) {
      if (!issue.labels.some((item) => item.name === entry.name)) issue.labels.push(entry);
    }
    sendJson(req.res, 200, issue.labels);
  });
  route('PUT', '/repos/:owner/:repo/issues/:number/labels', async (params, { state: s, req }) => {
    const repo = requireRepo(req, req.res, s, params);
    if (!repo) return;
    const issue = issuesOf(s, repo).find((item) => item.number === Number(params.number));
    if (!issue) return sendJson(req.res, 404, { message: 'Not Found' });
    const body = await readJson(req);
    const names = Array.isArray(body) ? body : isRecord(body) && Array.isArray(body.labels) ? body.labels : [];
    issue.labels = labelObjects(names);
    sendJson(req.res, 200, issue.labels);
  });
  route('DELETE', '/repos/:owner/:repo/issues/:number/labels/:name', (params, { state: s, req }) => {
    const repo = requireRepo(req, req.res, s, params);
    if (!repo) return;
    const issue = issuesOf(s, repo).find((item) => item.number === Number(params.number));
    if (!issue) return sendJson(req.res, 404, { message: 'Not Found' });
    issue.labels = issue.labels.filter((item) => item.name !== decodeURIComponent(params.name));
    sendJson(req.res, 200, issue.labels);
  });
  route('POST', '/repos/:owner/:repo/issues/:number/assignees', async (params, { state: s, req }) => {
    const repo = requireRepo(req, req.res, s, params);
    if (!repo) return;
    const issue = issuesOf(s, repo).find((item) => item.number === Number(params.number));
    if (!issue) return sendJson(req.res, 404, { message: 'Not Found' });
    const body = await readJson(req);
    const names = isRecord(body) && Array.isArray(body.assignees) ? body.assignees : [];
    for (const login of names) {
      if (!issue.assignees.some((item) => item.login === login)) issue.assignees.push(actor(String(login)));
    }
    issue.assignee = issue.assignees[0] ?? null;
    sendJson(req.res, 201, issue);
  });
  route('PUT', '/repos/:owner/:repo/issues/:number/assignees', async (params, { state: s, req }) => {
    const repo = requireRepo(req, req.res, s, params);
    if (!repo) return;
    const issue = issuesOf(s, repo).find((item) => item.number === Number(params.number));
    if (!issue) return sendJson(req.res, 404, { message: 'Not Found' });
    const body = await readJson(req);
    const names = isRecord(body) && Array.isArray(body.assignees) ? body.assignees : [];
    issue.assignees = names.map((login) => actor(String(login)));
    issue.assignee = issue.assignees[0] ?? null;
    sendJson(req.res, 200, issue);
  });
  route('DELETE', '/repos/:owner/:repo/issues/:number/assignees', async (params, { state: s, req }) => {
    const repo = requireRepo(req, req.res, s, params);
    if (!repo) return;
    const issue = issuesOf(s, repo).find((item) => item.number === Number(params.number));
    if (!issue) return sendJson(req.res, 404, { message: 'Not Found' });
    const body = await readJson(req);
    const names = isRecord(body) && Array.isArray(body.assignees) ? body.assignees : [];
    issue.assignees = issue.assignees.filter((item) => !names.includes(item.login));
    issue.assignee = issue.assignees[0] ?? null;
    sendJson(req.res, 200, issue);
  });
  route('GET', '/repos/:owner/:repo/issues/:number/comments', (params, { state: s, req, url }) => {
    const repo = requireRepo(req, req.res, s, params);
    if (!repo) return;
    const comments = s.issueComments[`${repo.full_name}#${Number(params.number)}`] ?? [];
    sendJson(req.res, 200, paginate(comments, url));
  });
  route('POST', '/repos/:owner/:repo/issues/:number/comments', async (params, { state: s, req }) => {
    const repo = requireRepo(req, req.res, s, params);
    if (!repo) return;
    const number = Number(params.number);
    const body = await readJson(req);
    if (!isRecord(body) || typeof body.body !== 'string' || !body.body.trim()) {
      return sendJson(req.res, 422, { message: 'Validation Failed' });
    }
    const key = `${repo.full_name}#${number}`;
    const list = (s.issueComments[key] ??= []);
    const id = nextId(s);
    const comment = makeComment(id, body.body, OCTOCAT, new Date().toISOString(), `https://github.com/${repo.full_name}/issues/${number}#issuecomment-${id}`, `https://api.github.com/repos/${repo.full_name}/issues/${number}/comments`);
    list.push(comment);
    const issue = issuesOf(s, repo).find((item) => item.number === number);
    if (issue) issue.comments = list.length;
    sendJson(req.res, 201, comment);
  });
  route('PATCH', '/repos/:owner/:repo/issues/comments/:id', async (params, { state: s, req }) => {
    const repo = requireRepo(req, req.res, s, params);
    if (!repo) return;
    const body = await readJson(req);
    if (!isRecord(body) || typeof body.body !== 'string') return sendJson(req.res, 422, { message: 'Validation Failed' });
    for (const list of Object.values(s.issueComments)) {
      const comment = list.find((item) => item.id === Number(params.id));
      if (comment) {
        comment.body = body.body;
        comment.updated_at = new Date().toISOString();
        return sendJson(req.res, 200, comment);
      }
    }
    sendJson(req.res, 404, { message: 'Not Found' });
  });
  route('DELETE', '/repos/:owner/:repo/issues/comments/:id', (params, { state: s, req }) => {
    const repo = requireRepo(req, req.res, s, params);
    if (!repo) return;
    for (const list of Object.values(s.issueComments)) {
      const index = list.findIndex((item) => item.id === Number(params.id));
      if (index >= 0) {
        list.splice(index, 1);
        return sendEmpty(req.res, 204);
      }
    }
    sendJson(req.res, 404, { message: 'Not Found' });
  });

  // --- notifications ---
  route('GET', '/notifications', (_p, { state: s, req, url }) => {
    let list = [...s.notifications];
    const all = url.searchParams.get('all') === 'true';
    if (!all) list = list.filter((item) => item.unread);
    if (url.searchParams.get('participating') === 'true') list = list.filter((item) => ['mention', 'review_requested', 'assigned'].includes(item.reason));
    sendJson(req.res, 200, list);
  });
  route('PUT', '/notifications', (_p, { state: s, req }) => {
    const now = new Date().toISOString();
    for (const item of s.notifications) {
      item.unread = false;
      item.last_read_at = now;
    }
    sendEmpty(req.res, 205);
  });
  route('PATCH', '/notifications/threads/:id', (params, { state: s, req }) => {
    const thread = s.notifications.find((item) => item.id === params.id);
    if (!thread) return sendJson(req.res, 404, { message: 'Not Found' });
    thread.unread = false;
    thread.last_read_at = new Date().toISOString();
    sendJson(req.res, 200, {});
  });
  route('DELETE', '/notifications/threads/:id', (params, { state: s, req }) => {
    s.notifications = s.notifications.filter((item) => item.id !== params.id);
    sendEmpty(req.res, 204);
  });

  // --- search ---
  route('GET', '/search/issues', (_p, { state: s, req, url }) => {
    const q = url.searchParams.get('q') ?? '';
    const isPr = /(?:^|\s)is:pr(?:\s|$)/i.test(q);
    const isIssue = /(?:^|\s)is:issue(?:\s|$)/i.test(q);
    const repoQualifier = searchQualifier(q, 'repo');
    const items = [];
    for (const repo of s.repos) {
      if (repoQualifier && repo.full_name.toLowerCase() !== repoQualifier.toLowerCase()) continue;
      if (!isPr) {
        for (const issue of issuesOf(s, repo)) {
          if (searchMatches(`${issue.title}\n${issue.body}`, q)) items.push(issueToSearchItem(issue));
        }
      }
      if (!isIssue) {
        for (const pull of pullsOf(s, repo)) {
          if (searchMatches(`${pull.title}\n${pull.body}`, q)) items.push(pullToSearchItem(pull));
        }
      }
    }
    sendJson(req.res, 200, { total_count: items.length, incomplete_results: false, items });
  });
  route('GET', '/search/repositories', (_p, { state: s, req, url }) => {
    const q = url.searchParams.get('q') ?? '';
    const items = s.repos.filter((repo) => searchMatches(`${repo.full_name}\n${repo.description}\n${(repo.topics ?? []).join(' ')}`, q));
    sendJson(req.res, 200, { total_count: items.length, incomplete_results: false, items });
  });

  // --- OAuth device flow ---
  route('POST', '/login/device/code', async (_p, { state: s, req }) => {
    const body = await readFormOrJson(req);
    if (!body.client_id) return sendJson(req.res, 400, { error: 'invalid_client', error_description: 'client_id is required' });
    const deviceCode = `dev_${randomUUID().replace(/-/g, '')}`;
    const userCode = `${randomBytes(2).toString('hex').toUpperCase()}-${randomBytes(2).toString('hex').toUpperCase()}`;
    s.deviceFlows.set(deviceCode, {
      deviceCode,
      userCode,
      polls: 0,
      pendingPolls: s.pendingDevicePolls,
      token: `gho_fake_${randomBytes(8).toString('hex')}`,
      scope: body.scope ?? 'repo read:user notifications',
      createdAt: Date.now(),
    });
    sendJson(req.res, 200, {
      device_code: deviceCode,
      user_code: userCode,
      verification_uri: 'https://github.com/login/device',
      expires_in: 900,
      interval: 1,
    });
  });
  route('POST', '/login/oauth/access_token', async (_p, { state: s, req }) => {
    const body = await readFormOrJson(req);
    if (body.grant_type === 'authorization_code' || body.code) {
      return sendJson(req.res, 200, { access_token: `gho_fake_code_${randomBytes(6).toString('hex')}`, token_type: 'bearer', scope: body.scope ?? 'repo read:user notifications' });
    }
    const flow = s.deviceFlows.get(String(body.device_code ?? ''));
    if (!flow) return sendJson(req.res, 200, { error: 'expired_token', error_description: 'The device code has expired.' });
    flow.polls += 1;
    if (flow.polls <= flow.pendingPolls) {
      return sendJson(req.res, 200, { error: 'authorization_pending', error_description: 'The authorization request is still pending.' });
    }
    s.acceptedTokens.add(flow.token);
    sendJson(req.res, 200, { access_token: flow.token, token_type: 'bearer', scope: flow.scope });
  });
  route('GET', '/login/device', (_p, { state: s, req, url }) => {
    const userCode = url.searchParams.get('user_code');
    for (const flow of s.deviceFlows.values()) {
      if (!userCode || flow.userCode === userCode.toUpperCase()) flow.pendingPolls = flow.polls;
    }
    sendJson(req.res, 200, { verified: true, user_code: userCode ?? null });
  });

  route('GET', '/', (_p, { state: s, req }) => {
    sendJson(req.res, 200, {
      service: 'dev-fakes github',
      endpoints: ['/user', '/user/repos', '/repos/:owner/:repo', '/repos/:owner/:repo/pulls', '/repos/:owner/:repo/issues', '/repos/:owner/:repo/commits', '/repos/:owner/:repo/branches', '/repos/:owner/:repo/contents/:path', '/notifications', '/search/issues', '/search/repositories', '/login/device/code', '/login/oauth/access_token'],
      repos: s.repos.map((repo) => repo.full_name),
    });
  });
  route('GET', '/__state', (_p, { state: s, req }) => {
    sendJson(req.res, 200, { repos: s.repos.map((repo) => repo.full_name), pulls: Object.fromEntries(Object.entries(s.pulls).map(([k, v]) => [k, v.map((p) => p.number)])), issues: Object.fromEntries(Object.entries(s.issues).map(([k, v]) => [k, v.map((i) => i.number)])), requests: s.requests.slice(-20) });
  });

  return async function handleGithubRequest(req, res) {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, CORS_PREFLIGHT);
      res.end();
      return;
    }
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    let pathname = url.pathname;
    let prefixed = false;
    if (pathname === '/api/v3') pathname = '/';
    else if (pathname.startsWith('/api/v3/')) {
      pathname = pathname.slice('/api/v3'.length);
      prefixed = true;
    }

    const isPublic = pathname === '/' || pathname === '/__state' || pathname.startsWith('/login/');
    const authorization = req.headers.authorization ?? '';
    if (!isPublic) {
      const match = /^(?:Bearer|token)\s+(.+)$/i.exec(authorization.trim());
      const token = match ? match[1].trim() : '';
      recordRequest(state, req, url, { token: token ? token.slice(0, 8) : null, apiPrefix: prefixed });
      if (!token) {
        sendJson(res, 401, { message: 'Requires authentication', documentation_url: 'https://docs.github.com/rest' });
        return;
      }
      if (FAKE_REJECTED_TOKENS.has(token) || /^bad/i.test(token)) {
        sendJson(res, 401, { message: 'Bad credentials', documentation_url: 'https://docs.github.com/rest' });
        return;
      }
      state.acceptedTokens.add(token);
    } else {
      recordRequest(state, req, url, { apiPrefix: prefixed });
    }

    for (const entry of routes) {
      if (entry.method !== req.method) continue;
      const match = entry.regex.exec(pathname);
      if (!match) continue;
      const params = {};
      entry.keys.forEach((key, index) => {
        params[key] = match[index + 1];
      });
      try {
        req.res = res;
        await entry.handler(params, { state, req, res, url });
      } catch (err) {
        if (!res.writableEnded) sendJson(res, 500, { message: err instanceof Error ? err.message : String(err) });
      }
      return;
    }
    sendJson(res, 404, { message: 'Not Found', documentation_url: 'https://docs.github.com/rest' });
  };
}

export async function createFakeGithubServer(options = {}) {
  const state = options.state ?? createFakeGithubState(options);
  const handler = createGithubRequestHandler(state);
  const server = http.createServer((req, res) => {
    handler(req, res).catch((err) => {
      if (!res.headersSent) sendJson(res, 500, { message: err instanceof Error ? err.message : String(err) });
      else res.end();
    });
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port ?? 0, options.host ?? '127.0.0.1', resolve);
  });
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : options.port ?? 0;
  const host = options.host ?? '127.0.0.1';
  return {
    server,
    port,
    url: `http://${host}:${port}`,
    state,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      }),
  };
}

// ---------------------------------------------------------------------------
// Fake LLM (OpenAI + Anthropic compatible)
// ---------------------------------------------------------------------------

const FAKE_MODELS = ['fake-gpt', 'fake-gpt-mini', 'fake-claude'];

function splitIntoChunks(text) {
  const words = text.match(/\S+\s*/g) ?? [text];
  const chunks = [];
  let current = '';
  for (const word of words) {
    if (current.length + word.length > 18 && current.length > 0) {
      chunks.push(current);
      current = word;
    } else {
      current += word;
    }
  }
  if (current.length > 0) chunks.push(current);
  return chunks.length > 0 ? chunks : [''];
}

function toolCatalogOpenAi(tools) {
  return tools
    .map((entry) => (isRecord(entry) && isRecord(entry.function) && typeof entry.function.name === 'string' ? entry.function.name : ''))
    .filter(Boolean);
}

function toolCatalogAnthropic(tools) {
  return tools.map((entry) => (isRecord(entry) && typeof entry.name === 'string' ? entry.name : '')).filter(Boolean);
}

const TOOL_PREFERENCE = ['list_dir', 'read_file', 'write_file', 'search_files', 'run_command'];

function pickToolName(names) {
  for (const preferred of TOOL_PREFERENCE) {
    if (names.includes(preferred)) return preferred;
  }
  return names[0] ?? null;
}

function toolArgumentsFor(name) {
  switch (name) {
    case 'list_dir':
      return { path: '.' };
    case 'read_file':
      return { path: 'README.md' };
    case 'write_file':
      return { path: 'fake-llm-output.txt', content: 'written by the fake LLM tool call\n' };
    case 'search_files':
      return { query: 'hello' };
    case 'run_command':
      return { command: 'echo fake-tool-ok' };
    default:
      return {};
  }
}

function lastUserText(messages) {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (!isRecord(message) || message.role !== 'user') continue;
    if (typeof message.content === 'string') return message.content;
    if (Array.isArray(message.content)) {
      const parts = message.content
        .filter((block) => isRecord(block) && block.type === 'text' && typeof block.text === 'string')
        .map((block) => block.text);
      if (parts.length > 0) return parts.join(' ');
    }
  }
  return '';
}

function openAiHasToolResult(messages) {
  return messages.some((message) => isRecord(message) && message.role === 'tool');
}

function anthropicHasToolResult(messages) {
  return messages.some(
    (message) =>
      isRecord(message) &&
      Array.isArray(message.content) &&
      message.content.some((block) => isRecord(block) && block.type === 'tool_result'),
  );
}

function buildReplyText(model, userText, usedTool) {
  const echo = userText.replace(/\s+/g, ' ').trim().slice(0, 120) || '(empty prompt)';
  const prefix = usedTool ? 'Tool result received. ' : '';
  return `${prefix}Fake reply from ${model}: you said "${echo}". ${FAKE_STREAM_MARKER}`;
}

async function writeChunk(res, text) {
  if (res.writableEnded || res.destroyed) return false;
  res.write(text);
  await sleep(2);
  return !res.destroyed;
}

function sseData(payload) {
  return `data: ${typeof payload === 'string' ? payload : JSON.stringify(payload)}\n\n`;
}

function sseEvent(event, payload) {
  return `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
}

async function handleOpenAiChat(res, body, state) {
  const model = typeof body.model === 'string' && body.model ? body.model : 'fake-gpt';
  const messages = Array.isArray(body.messages) ? body.messages : [];
  const tools = Array.isArray(body.tools) ? body.tools : [];
  const stream = body.stream === true && !state.forceJson;
  const toolNames = toolCatalogOpenAi(tools);
  const allowTool = body.tool_choice !== 'none' && toolNames.length > 0 && !openAiHasToolResult(messages);
  const toolName = allowTool ? pickToolName(toolNames) : null;
  const toolArgs = toolName ? toolArgumentsFor(toolName) : null;
  const usedTool = openAiHasToolResult(messages);
  const reply = buildReplyText(model, lastUserText(messages), usedTool);
  const completionId = `chatcmpl-${randomUUID().slice(0, 12)}`;
  const created = Math.floor(Date.now() / 1000);
  state.requests.push({ method: 'POST', path: '/v1/chat/completions', model, stream, toolName, usedTool, at: Date.now() });

  if (!stream) {
    const message = toolName
      ? { role: 'assistant', content: null, tool_calls: [{ id: 'call_fake_1', type: 'function', function: { name: toolName, arguments: JSON.stringify(toolArgs) } }] }
      : { role: 'assistant', content: reply };
    sendJson(res, 200, {
      id: completionId,
      object: 'chat.completion',
      created,
      model,
      choices: [{ index: 0, message, finish_reason: toolName ? 'tool_calls' : 'stop' }],
      usage: { prompt_tokens: 12, completion_tokens: 8, total_tokens: 20 },
    });
    return;
  }

  res.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache',
    connection: 'keep-alive',
    'access-control-allow-origin': '*',
  });
  const chunk = (delta, finishReason = null, extra = {}) =>
    sseData({
      id: completionId,
      object: 'chat.completion.chunk',
      created,
      model,
      choices: [{ index: 0, delta, finish_reason: finishReason }],
      ...extra,
    });

  if (toolName) {
    await writeChunk(res, chunk({ role: 'assistant', content: null, tool_calls: [{ index: 0, id: 'call_fake_1', type: 'function', function: { name: toolName, arguments: '' } }] }));
    await writeChunk(res, chunk({ tool_calls: [{ index: 0, function: { arguments: JSON.stringify(toolArgs) } }] }));
    await writeChunk(res, chunk({}, 'tool_calls', { usage: { prompt_tokens: 12, completion_tokens: 8, total_tokens: 20 } }));
  } else {
    const pieces = splitIntoChunks(reply);
    for (let index = 0; index < pieces.length; index += 1) {
      const delta = index === 0 ? { role: 'assistant', content: pieces[index] } : { content: pieces[index] };
      if (!(await writeChunk(res, chunk(delta)))) return;
    }
    await writeChunk(res, chunk({}, 'stop', { usage: { prompt_tokens: 12, completion_tokens: pieces.length + 2, total_tokens: 14 + pieces.length } }));
  }
  await writeChunk(res, sseData('[DONE]'));
  res.end();
}

async function handleAnthropicMessages(res, body, state) {
  const model = typeof body.model === 'string' && body.model ? body.model : 'fake-claude';
  const messages = Array.isArray(body.messages) ? body.messages : [];
  const tools = Array.isArray(body.tools) ? body.tools : [];
  const stream = body.stream === true && !state.forceJson;
  const toolNames = toolCatalogAnthropic(tools);
  const allowTool = toolNames.length > 0 && !anthropicHasToolResult(messages);
  const toolName = allowTool ? pickToolName(toolNames) : null;
  const toolArgs = toolName ? toolArgumentsFor(toolName) : null;
  const usedTool = anthropicHasToolResult(messages);
  const reply = buildReplyText(model, lastUserText(messages), usedTool);
  const messageId = `msg_fake_${randomUUID().slice(0, 12)}`;
  state.requests.push({ method: 'POST', path: '/v1/messages', model, stream, toolName, usedTool, at: Date.now() });

  if (!stream) {
    sendJson(res, 200, {
      id: messageId,
      type: 'message',
      role: 'assistant',
      model,
      content: toolName ? [{ type: 'tool_use', id: 'toolu_fake_1', name: toolName, input: toolArgs }] : [{ type: 'text', text: reply }],
      stop_reason: toolName ? 'tool_use' : 'end_turn',
      stop_sequence: null,
      usage: { input_tokens: 12, output_tokens: 8 },
    });
    return;
  }

  res.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache',
    connection: 'keep-alive',
    'access-control-allow-origin': '*',
  });
  await writeChunk(
    res,
    sseEvent('message_start', {
      type: 'message_start',
      message: { id: messageId, type: 'message', role: 'assistant', model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 12, output_tokens: 1 } },
    }),
  );
  if (toolName) {
    const argsJson = JSON.stringify(toolArgs);
    const middle = Math.max(1, Math.floor(argsJson.length / 2));
    await writeChunk(res, sseEvent('content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_fake_1', name: toolName, input: {} } }));
    await writeChunk(res, sseEvent('content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: argsJson.slice(0, middle) } }));
    await writeChunk(res, sseEvent('content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: argsJson.slice(middle) } }));
    await writeChunk(res, sseEvent('content_block_stop', { type: 'content_block_stop', index: 0 }));
    await writeChunk(res, sseEvent('message_delta', { type: 'message_delta', delta: { stop_reason: 'tool_use', stop_sequence: null }, usage: { output_tokens: 9 } }));
  } else {
    await writeChunk(res, sseEvent('content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }));
    for (const piece of splitIntoChunks(reply)) {
      if (!(await writeChunk(res, sseEvent('content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: piece } })))) return;
    }
    await writeChunk(res, sseEvent('content_block_stop', { type: 'content_block_stop', index: 0 }));
    await writeChunk(res, sseEvent('message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 20 } }));
  }
  await writeChunk(res, sseEvent('message_stop', { type: 'message_stop' }));
  res.end();
}

export function createFakeLlmServer(options = {}) {
  const state = { requests: [], forceJson: options.forceJson === true };
  const server = http.createServer(async (req, res) => {
    try {
      if (req.method === 'OPTIONS') {
        res.writeHead(204, CORS_PREFLIGHT);
        res.end();
        return;
      }
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      let pathname = url.pathname;
      if (pathname.startsWith('/v1/')) pathname = pathname.slice(3);
      else if (pathname === '/v1') pathname = '/';

      if (req.method === 'GET' && (pathname === '/' || pathname === '/health')) {
        sendJson(res, 200, { service: 'dev-fakes llm', models: FAKE_MODELS, openai: '/v1/chat/completions', anthropic: '/v1/messages', marker: FAKE_STREAM_MARKER });
        return;
      }
      if (req.method === 'GET' && pathname === '/models') {
        const created = 1735689600;
        sendJson(res, 200, {
          object: 'list',
          data: FAKE_MODELS.map((id) => ({ id, object: 'model', created, owned_by: id === 'fake-claude' ? 'anthropic' : 'fake', type: 'model', display_name: id })),
          has_more: false,
          first_id: FAKE_MODELS[0],
          last_id: FAKE_MODELS[FAKE_MODELS.length - 1],
        });
        return;
      }
      if (req.method === 'GET' && pathname === '/__requests') {
        sendJson(res, 200, { requests: state.requests.slice(-50) });
        return;
      }
      if (req.method === 'POST' && (pathname === '/chat/completions' || pathname === '/completions')) {
        const body = await readJson(req);
        if (!isRecord(body)) return sendJson(res, 400, { error: { message: 'Invalid JSON body', type: 'invalid_request_error' } });
        await handleOpenAiChat(res, body, state);
        return;
      }
      if (req.method === 'POST' && pathname === '/messages') {
        const body = await readJson(req);
        if (!isRecord(body)) return sendJson(res, 400, { type: 'error', error: { type: 'invalid_request_error', message: 'Invalid JSON body' } });
        await handleAnthropicMessages(res, body, state);
        return;
      }
      sendJson(res, 404, { error: { message: `Not found: ${req.method} ${url.pathname}`, type: 'not_found_error' } });
    } catch (err) {
      if (!res.headersSent) sendJson(res, 500, { error: { message: err instanceof Error ? err.message : String(err) } });
      else res.end();
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port ?? 0, options.host ?? '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : options.port ?? 0;
      const host = options.host ?? '127.0.0.1';
      resolve({
        server,
        port,
        url: `http://${host}:${port}`,
        v1Url: `http://${host}:${port}/v1`,
        state,
        close: () =>
          new Promise((closeResolve) => {
            server.closeAllConnections?.();
            server.close(() => closeResolve());
          }),
      });
    });
  });
}

export async function startFakeServers(options = {}) {
  const host = options.host ?? '127.0.0.1';
  const github = await createFakeGithubServer({ port: options.githubPort ?? 0, host, pendingDevicePolls: options.pendingDevicePolls, state: options.githubState });
  const llm = await createFakeLlmServer({ port: options.llmPort ?? 0, host });
  return {
    github,
    llm,
    host,
    githubPort: github.port,
    llmPort: llm.port,
    githubUrl: github.url,
    llmUrl: llm.v1Url,
    llmRootUrl: llm.url,
    close: async () => {
      await Promise.all([github.close(), llm.close()]);
    },
  };
}

function parseCliArgs(argv) {
  const options = {
    githubPort: Number(process.env.FAKE_GITHUB_PORT || DEFAULT_GITHUB_PORT),
    llmPort: Number(process.env.FAKE_LLM_PORT || DEFAULT_LLM_PORT),
    host: process.env.FAKE_HOST || '127.0.0.1',
    quiet: false,
    help: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--quiet') options.quiet = true;
    else if (arg === '--github-port') options.githubPort = Number(argv[++index]);
    else if (arg === '--llm-port') options.llmPort = Number(argv[++index]);
    else if (arg === '--host') options.host = argv[++index];
    else if (arg.startsWith('--github-port=')) options.githubPort = Number(arg.split('=')[1]);
    else if (arg.startsWith('--llm-port=')) options.llmPort = Number(arg.split('=')[1]);
    else if (arg.startsWith('--host=')) options.host = arg.split('=')[1];
    else {
      console.error(`Unknown argument: ${arg}\n`);
      console.error(USAGE);
      process.exit(2);
    }
  }
  if (!Number.isFinite(options.githubPort) || options.githubPort < 0) throw new Error('Invalid --github-port');
  if (!Number.isFinite(options.llmPort) || options.llmPort < 0) throw new Error('Invalid --llm-port');
  return options;
}

async function main() {
  const options = parseCliArgs(process.argv.slice(2));
  if (options.help) {
    process.stdout.write(USAGE);
    return;
  }
  const fakes = await startFakeServers({ githubPort: options.githubPort, llmPort: options.llmPort, host: options.host });
  console.log(`[fakes] GitHub API  ${fakes.githubUrl}  (also ${fakes.githubUrl}/api/v3)`);
  console.log(`[fakes]   env: GITHUB_API_BASE_URL=${fakes.githubUrl} GITHUB_WEB_BASE_URL=${fakes.githubUrl} GITHUB_OAUTH_CLIENT_ID=fake-client-id`);
  console.log(`[fakes]   any Authorization: Bearer <token> is accepted; invalid tokens: ${[...FAKE_REJECTED_TOKENS].join(', ')}`);
  console.log(`[fakes] LLM API     OpenAI baseUrl     ${fakes.llmUrl}`);
  console.log(`[fakes]             Anthropic baseUrl  ${fakes.llmRootUrl} (or ${fakes.llmUrl})`);
  console.log(`[fakes]             models: ${FAKE_MODELS.join(', ')}; streaming replies end with ${FAKE_STREAM_MARKER}`);
  console.log(`[fakes]   first request with tools returns one tool_call/tool_use; follow-up with tool result returns text`);
  console.log('[fakes] press Ctrl+C to stop');
  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    await fakes.close();
    process.exit(0);
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
