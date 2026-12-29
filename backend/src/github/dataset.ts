import {
  GITHUB_CLOUD_HOST,
  buildApiUrl,
  buildAvatarUrl,
  buildCloneUrl,
  buildWebUrl,
  type GithubAuthor,
  type GithubBranch,
  type GithubCheckRun,
  type GithubCommit,
  type GithubIssue,
  type GithubLabel,
  type GithubPullFile,
  type GithubPullRequest,
  type GithubRepository,
  type GithubUser,
} from '@copilot-rebuild/shared';

const DEMO_HOST = GITHUB_CLOUD_HOST;

function fnv1a(input: string, offset: number): number {
  let hash = (0x811c9dc5 ^ offset) >>> 0;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function stableSha(seed: string): string {
  let digest = '';
  for (let block = 0; block < 5; block += 1) {
    digest += fnv1a(`${seed}#${block}`, block * 0x9e3779b1).toString(16).padStart(8, '0');
  }
  return digest;
}

function createUser(login: string, name: string, type: GithubUser['type'], extra: Partial<GithubUser> = {}): GithubUser {
  return {
    id: `demo-user-${login.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    login,
    name,
    avatarUrl: buildAvatarUrl(login, DEMO_HOST, 80),
    htmlUrl: buildWebUrl({ host: DEMO_HOST, path: `/${login}` }),
    type,
    host: DEMO_HOST,
    ...extra,
  };
}

export const DEMO_USERS: GithubUser[] = [
  createUser('octocat', 'The Octocat', 'User', {
    bio: 'GitHub mascot and demo repository owner.',
    company: '@github',
    location: 'San Francisco',
    followers: 12800,
    publicRepos: 8,
  }),
  createUser('mona', 'Mona Lisa', 'User', {
    bio: 'Collaborator on the reconstructed Copilot demo data.',
    company: '@github',
    location: 'Remote',
    followers: 420,
    publicRepos: 12,
  }),
  createUser('hubot', 'Hubot', 'Bot', {
    bio: 'A friendly automation bot.',
    followers: 90,
    publicRepos: 3,
  }),
  createUser('1Titan', '1Titan', 'Organization', {
    bio: 'Open-source engineering organization.',
    location: 'Distributed',
    followers: 1500,
    publicRepos: 6,
  }),
  createUser('dependabot[bot]', 'Dependabot', 'Bot', {
    bio: 'Automated dependency updates.',
    followers: 0,
    publicRepos: 0,
  }),
];

const DEMO_USER_INDEX = new Map(DEMO_USERS.map((user) => [user.login.toLowerCase(), user]));

export function findDemoUser(login: string): GithubUser | null {
  return DEMO_USER_INDEX.get(login.trim().toLowerCase()) ?? null;
}

export function demoAuthor(login: string): GithubAuthor {
  const user = findDemoUser(login);
  if (!user) {
    return {
      login,
      name: null,
      avatarUrl: buildAvatarUrl(login, DEMO_HOST, 80),
      htmlUrl: buildWebUrl({ host: DEMO_HOST, path: `/${login}` }),
      type: 'User',
    };
  }
  return { login: user.login, name: user.name, avatarUrl: user.avatarUrl, htmlUrl: user.htmlUrl, type: user.type };
}

function createRepository(input: {
  id: string;
  owner: string;
  name: string;
  description: string;
  language: string;
  stars: number;
  forks: number;
  openIssuesCount: number;
  topics: string[];
  createdAt: string;
  updatedAt: string;
  private?: boolean;
}): GithubRepository {
  return {
    id: input.id,
    owner: input.owner,
    name: input.name,
    fullName: `${input.owner}/${input.name}`,
    description: input.description,
    private: input.private ?? false,
    visibility: input.private ? 'private' : 'public',
    fork: false,
    archived: false,
    defaultBranch: 'main',
    language: input.language,
    stars: input.stars,
    forks: input.forks,
    openIssuesCount: input.openIssuesCount,
    topics: input.topics,
    host: DEMO_HOST,
    htmlUrl: buildWebUrl({ host: DEMO_HOST, owner: input.owner, repo: input.name }),
    apiUrl: buildApiUrl({ host: DEMO_HOST, owner: input.owner, repo: input.name }),
    cloneUrl: buildCloneUrl(input.owner, input.name, DEMO_HOST),
    viewerHasStarred: false,
    createdAt: input.createdAt,
    updatedAt: input.updatedAt,
  };
}

export const DEMO_REPOSITORIES: GithubRepository[] = [
  createRepository({
    id: 'demo-repo-hello-world',
    owner: 'octocat',
    name: 'hello-world',
    description: 'My first repository on GitHub — reconstructed demo data for the Copilot desktop app.',
    language: 'TypeScript',
    stars: 1280,
    forks: 64,
    openIssuesCount: 2,
    topics: ['demo', 'hello-world', 'typescript'],
    createdAt: '2024-01-12T08:00:00.000Z',
    updatedAt: '2026-12-18T15:30:00.000Z',
  }),
  createRepository({
    id: 'demo-repo-spoon-knife',
    owner: 'octocat',
    name: 'Spoon-Knife',
    description: 'This repo is for demonstration purposes only.',
    language: 'HTML',
    stars: 12,
    forks: 4,
    openIssuesCount: 1,
    topics: ['demo', 'html'],
    createdAt: '2024-03-02T10:15:00.000Z',
    updatedAt: '2026-11-05T09:45:00.000Z',
  }),
  createRepository({
    id: 'demo-repo-1t-code',
    owner: '1Titan',
    name: '1t-code',
    description: 'Open-source coding agent workspace with sessions, workspaces and GitHub integration.',
    language: 'TypeScript',
    stars: 256,
    forks: 18,
    openIssuesCount: 1,
    topics: ['copilot', 'typescript', 'agent', 'open-source'],
    createdAt: '2025-06-18T12:00:00.000Z',
    updatedAt: '2026-12-21T11:20:00.000Z',
  }),
];

export function findDemoRepository(owner: string, repo: string): GithubRepository | null {
  const fullName = `${owner}/${repo}`.toLowerCase();
  return DEMO_REPOSITORIES.find((item) => item.fullName.toLowerCase() === fullName) ?? null;
}

export function findDemoRepositoryByFullName(fullName: string): GithubRepository | null {
  const normalized = fullName.toLowerCase();
  return DEMO_REPOSITORIES.find((item) => item.fullName.toLowerCase() === normalized) ?? null;
}

function label(name: string, color: string): GithubLabel {
  return { name, color };
}

function createIssue(input: {
  repository: string;
  number: number;
  title: string;
  body: string;
  author: string;
  state: 'open' | 'closed';
  labels: GithubLabel[];
  assignees?: string[];
  commentCount?: number;
  createdAt: string;
  updatedAt: string;
  closedAt?: string;
}): GithubIssue {
  const [owner, repo] = input.repository.split('/');
  const htmlUrl = buildWebUrl({ host: DEMO_HOST, owner, repo, resource: 'issue', number: input.number });
  return {
    id: `demo-issue-${input.repository}-${input.number}`,
    number: input.number,
    repository: input.repository,
    host: DEMO_HOST,
    title: input.title,
    body: input.body,
    state: input.state,
    stateReason: input.state === 'closed' ? 'completed' : null,
    author: demoAuthor(input.author),
    labels: input.labels,
    assignees: (input.assignees ?? []).map(demoAuthor),
    commentCount: input.commentCount ?? 0,
    htmlUrl,
    apiUrl: buildApiUrl({ host: DEMO_HOST, owner, repo, resource: 'issue', number: input.number }),
    createdAt: input.createdAt,
    updatedAt: input.updatedAt,
    closedAt: input.closedAt ?? null,
  };
}

const DEMO_ISSUES: Record<string, GithubIssue[]> = {
  'octocat/hello-world': [
    createIssue({
      repository: 'octocat/hello-world',
      number: 1,
      title: 'Add contribution guidelines',
      body: 'Document how to open issues, propose pull requests and run the local checks.',
      author: 'mona',
      state: 'open',
      labels: [label('documentation', '0075ca'), label('good first issue', '7057ff')],
      assignees: ['octocat'],
      commentCount: 2,
      createdAt: '2026-10-02T09:15:00.000Z',
      updatedAt: '2026-12-17T08:40:00.000Z',
    }),
    createIssue({
      repository: 'octocat/hello-world',
      number: 2,
      title: 'TypeScript types for the demo GitHub client',
      body: 'Expose typed GitHub resources for repositories, issues, pull requests and checks.',
      author: 'octocat',
      state: 'open',
      labels: [label('enhancement', 'a2eeef')],
      commentCount: 1,
      createdAt: '2026-11-08T14:05:00.000Z',
      updatedAt: '2026-12-12T10:10:00.000Z',
    }),
    createIssue({
      repository: 'octocat/hello-world',
      number: 3,
      title: 'Fix typo in README',
      body: 'Correct the setup heading and the sample command.',
      author: 'hubot',
      state: 'closed',
      labels: [label('bug', 'd73a4a')],
      commentCount: 0,
      createdAt: '2026-09-14T07:30:00.000Z',
      updatedAt: '2026-09-15T16:00:00.000Z',
      closedAt: '2026-09-15T16:00:00.000Z',
    }),
  ],
  'octocat/Spoon-Knife': [
    createIssue({
      repository: 'octocat/Spoon-Knife',
      number: 1,
      title: 'Update demo page layout',
      body: 'Refresh the landing page so it renders cleanly on narrow viewports.',
      author: 'mona',
      state: 'open',
      labels: [label('enhancement', 'a2eeef')],
      createdAt: '2026-10-20T11:00:00.000Z',
      updatedAt: '2026-11-05T09:45:00.000Z',
    }),
  ],
  '1Titan/1t-code': [
    createIssue({
      repository: '1Titan/1t-code',
      number: 12,
      title: 'GitHub data layer seed fallback',
      body: 'Return deterministic demo repositories when SQLite tables are empty.',
      author: '1Titan',
      state: 'open',
      labels: [label('enhancement', 'a2eeef'), label('backend', '1d76db')],
      commentCount: 1,
      createdAt: '2026-12-01T08:20:00.000Z',
      updatedAt: '2026-12-21T11:20:00.000Z',
    }),
    createIssue({
      repository: '1Titan/1t-code',
      number: 13,
      title: 'Cache TTL eviction for repository data',
      body: 'Evict the oldest entry once the cache exceeds the configured entry limit.',
      author: 'mona',
      state: 'closed',
      labels: [label('performance', 'fbca04')],
      createdAt: '2026-11-18T13:10:00.000Z',
      updatedAt: '2026-11-24T09:00:00.000Z',
      closedAt: '2026-11-24T09:00:00.000Z',
    }),
  ],
};

export function findDemoIssues(fullName: string): GithubIssue[] {
  const match = Object.entries(DEMO_ISSUES).find(([key]) => key.toLowerCase() === fullName.toLowerCase());
  return match ? match[1].map((issue) => ({ ...issue })) : [];
}

function createCheck(id: string, name: string, status: GithubCheckRun['status'], conclusion: GithubCheckRun['conclusion']): GithubCheckRun {
  return {
    id,
    name,
    status,
    conclusion,
    htmlUrl: `https://github.com/checks/${id}`,
    startedAt: status === 'queued' ? null : '2026-12-18T15:00:00.000Z',
    completedAt: status === 'completed' ? '2026-12-18T15:04:00.000Z' : null,
  };
}

function createPull(input: {
  repository: string;
  number: number;
  title: string;
  body: string;
  author: string;
  state: 'open' | 'closed' | 'merged';
  draft: boolean;
  headRef: string;
  baseRef?: string;
  additions: number;
  deletions: number;
  changedFiles: number;
  commitCount: number;
  checks: GithubCheckRun[];
  reviewers?: string[];
  labels?: GithubLabel[];
  createdAt: string;
  updatedAt: string;
  closedAt?: string;
  mergedAt?: string;
}): GithubPullRequest {
  const [owner, repo] = input.repository.split('/');
  const merged = input.state === 'merged';
  return {
    id: `demo-pull-${input.repository}-${input.number}`,
    number: input.number,
    repository: input.repository,
    host: DEMO_HOST,
    title: input.title,
    body: input.body,
    state: input.state,
    draft: input.draft,
    merged,
    mergeable: input.state === 'open' ? true : null,
    author: demoAuthor(input.author),
    headRef: input.headRef,
    baseRef: input.baseRef ?? 'main',
    additions: input.additions,
    deletions: input.deletions,
    changedFiles: input.changedFiles,
    commitCount: input.commitCount,
    labels: input.labels ?? [],
    reviewers: input.reviewers ?? [],
    checks: input.checks,
    htmlUrl: buildWebUrl({ host: DEMO_HOST, owner, repo, resource: 'pull', number: input.number }),
    apiUrl: buildApiUrl({ host: DEMO_HOST, owner, repo, resource: 'pull', number: input.number }),
    createdAt: input.createdAt,
    updatedAt: input.updatedAt,
    closedAt: input.closedAt ?? (merged ? input.mergedAt ?? input.updatedAt : null),
    mergedAt: input.mergedAt ?? null,
  };
}

const DEMO_PULLS: Record<string, GithubPullRequest[]> = {
  'octocat/hello-world': [
    createPull({
      repository: 'octocat/hello-world',
      number: 1,
      title: 'Add GitHub API client types',
      body: 'Introduce shared GitHub host configuration, URL builders and typed API resources.',
      author: 'octocat',
      state: 'open',
      draft: false,
      headRef: 'feature/github-client',
      additions: 240,
      deletions: 12,
      changedFiles: 4,
      commitCount: 2,
      checks: [
        createCheck('demo-check-1', 'ci/build', 'completed', 'success'),
        createCheck('demo-check-2', 'ci/lint', 'completed', 'success'),
      ],
      reviewers: ['mona'],
      labels: [label('enhancement', 'a2eeef')],
      createdAt: '2026-12-15T09:30:00.000Z',
      updatedAt: '2026-12-18T15:04:00.000Z',
    }),
    createPull({
      repository: 'octocat/hello-world',
      number: 2,
      title: 'Draft: refresh README examples',
      body: 'Work in progress update to the getting started section.',
      author: 'mona',
      state: 'open',
      draft: true,
      headRef: 'docs/update-readme',
      additions: 36,
      deletions: 8,
      changedFiles: 1,
      commitCount: 1,
      checks: [createCheck('demo-check-3', 'ci/build', 'in_progress', null)],
      createdAt: '2026-12-19T10:00:00.000Z',
      updatedAt: '2026-12-20T09:10:00.000Z',
    }),
    createPull({
      repository: 'octocat/hello-world',
      number: 3,
      title: 'Initial project scaffolding',
      body: 'Bootstrap the repository with a package manifest and README.',
      author: 'octocat',
      state: 'merged',
      draft: false,
      headRef: 'chore/bootstrap',
      additions: 80,
      deletions: 0,
      changedFiles: 3,
      commitCount: 3,
      checks: [createCheck('demo-check-4', 'ci/build', 'completed', 'success')],
      createdAt: '2026-08-10T08:00:00.000Z',
      updatedAt: '2026-08-12T12:00:00.000Z',
      mergedAt: '2026-08-12T12:00:00.000Z',
    }),
  ],
  'octocat/Spoon-Knife': [
    createPull({
      repository: 'octocat/Spoon-Knife',
      number: 1,
      title: 'Add favicon to the demo page',
      body: 'Include a small inline favicon so the page no longer logs a 404.',
      author: 'mona',
      state: 'open',
      draft: false,
      headRef: 'feature/favicon',
      additions: 4,
      deletions: 1,
      changedFiles: 2,
      commitCount: 1,
      checks: [createCheck('demo-check-5', 'html-validate', 'completed', 'success')],
      createdAt: '2026-11-01T10:30:00.000Z',
      updatedAt: '2026-11-05T09:45:00.000Z',
    }),
  ],
  '1Titan/1t-code': [
    createPull({
      repository: '1Titan/1t-code',
      number: 7,
      title: 'GitHub data layer with TTL cache',
      body: 'Add shared GitHub domain contracts, a SQLite-backed client and an in-memory TTL cache.',
      author: '1Titan',
      state: 'open',
      draft: false,
      headRef: 'feature/github-data-layer',
      additions: 520,
      deletions: 4,
      changedFiles: 5,
      commitCount: 2,
      checks: [
        createCheck('demo-check-6', 'typecheck/backend', 'completed', 'success'),
        createCheck('demo-check-7', 'test/vitest', 'completed', 'success'),
      ],
      reviewers: ['octocat'],
      labels: [label('backend', '1d76db')],
      createdAt: '2026-12-20T08:00:00.000Z',
      updatedAt: '2026-12-21T11:20:00.000Z',
    }),
  ],
};

export function findDemoPulls(fullName: string): GithubPullRequest[] {
  const match = Object.entries(DEMO_PULLS).find(([key]) => key.toLowerCase() === fullName.toLowerCase());
  return match ? match[1].map((pull) => ({ ...pull, checks: pull.checks.map((check) => ({ ...check })) })) : [];
}

const DEMO_BRANCHES: Record<string, GithubBranch[]> = {
  'octocat/hello-world': [
    {
      name: 'main',
      commitSha: stableSha('hello-world:main'),
      protected: true,
      htmlUrl: buildWebUrl({ host: DEMO_HOST, owner: 'octocat', repo: 'hello-world', resource: 'tree', ref: 'main' }),
    },
    {
      name: 'feature/github-client',
      commitSha: stableSha('hello-world:feature/github-client'),
      protected: false,
      htmlUrl: buildWebUrl({
        host: DEMO_HOST,
        owner: 'octocat',
        repo: 'hello-world',
        resource: 'tree',
        ref: 'feature/github-client',
      }),
    },
    {
      name: 'docs/update-readme',
      commitSha: stableSha('hello-world:docs/update-readme'),
      protected: false,
      htmlUrl: buildWebUrl({
        host: DEMO_HOST,
        owner: 'octocat',
        repo: 'hello-world',
        resource: 'tree',
        ref: 'docs/update-readme',
      }),
    },
  ],
  'octocat/Spoon-Knife': [
    {
      name: 'main',
      commitSha: stableSha('spoon-knife:main'),
      protected: true,
      htmlUrl: buildWebUrl({ host: DEMO_HOST, owner: 'octocat', repo: 'Spoon-Knife', resource: 'tree', ref: 'main' }),
    },
  ],
  '1Titan/1t-code': [
    {
      name: 'main',
      commitSha: stableSha('1t-code:main'),
      protected: true,
      htmlUrl: buildWebUrl({ host: DEMO_HOST, owner: '1Titan', repo: '1t-code', resource: 'tree', ref: 'main' }),
    },
    {
      name: 'feature/github-data-layer',
      commitSha: stableSha('1t-code:feature/github-data-layer'),
      protected: false,
      htmlUrl: buildWebUrl({
        host: DEMO_HOST,
        owner: '1Titan',
        repo: '1t-code',
        resource: 'tree',
        ref: 'feature/github-data-layer',
      }),
    },
  ],
};

export function findDemoBranches(fullName: string): GithubBranch[] {
  const match = Object.entries(DEMO_BRANCHES).find(([key]) => key.toLowerCase() === fullName.toLowerCase());
  return match ? match[1].map((branch) => ({ ...branch })) : [];
}

function createCommit(input: {
  repository: string;
  seed: string;
  message: string;
  authorLogin: string;
  authorName: string;
  date: string;
  parent?: string;
  verified?: boolean;
}): GithubCommit {
  const [owner, repo] = input.repository.split('/');
  const sha = stableSha(`${input.repository}:${input.seed}`);
  return {
    sha,
    message: input.message,
    author: {
      name: input.authorName,
      login: input.authorLogin,
      avatarUrl: buildAvatarUrl(input.authorLogin, DEMO_HOST, 80),
      date: input.date,
    },
    committer: {
      name: input.authorName,
      login: input.authorLogin,
      avatarUrl: buildAvatarUrl(input.authorLogin, DEMO_HOST, 80),
      date: input.date,
    },
    repository: input.repository,
    host: DEMO_HOST,
    parents: input.parent ? [input.parent] : [],
    verified: input.verified ?? true,
    htmlUrl: buildWebUrl({ host: DEMO_HOST, owner, repo, resource: 'commit', ref: sha }),
    apiUrl: buildApiUrl({ host: DEMO_HOST, owner, repo, resource: 'commit', ref: sha }),
  };
}

const HELLO_WORLD_COMMITS: GithubCommit[] = (() => {
  const newest = createCommit({
    repository: 'octocat/hello-world',
    seed: 'commit-4',
    message: 'feat: add GitHub API client types and URL builders',
    authorLogin: 'octocat',
    authorName: 'The Octocat',
    date: '2026-12-18T15:30:00.000Z',
  });
  const previous = createCommit({
    repository: 'octocat/hello-world',
    seed: 'commit-3',
    message: 'docs: expand README with local setup instructions',
    authorLogin: 'mona',
    authorName: 'Mona Lisa',
    date: '2026-12-10T10:15:00.000Z',
    parent: newest.sha,
  });
  const initial = createCommit({
    repository: 'octocat/hello-world',
    seed: 'commit-2',
    message: 'chore: bootstrap package manifest and source folders',
    authorLogin: 'hubot',
    authorName: 'Hubot',
    date: '2026-11-22T08:00:00.000Z',
    parent: previous.sha,
  });
  const root = createCommit({
    repository: 'octocat/hello-world',
    seed: 'commit-1',
    message: 'Initial commit',
    authorLogin: 'octocat',
    authorName: 'The Octocat',
    date: '2026-08-10T08:00:00.000Z',
    parent: initial.sha,
  });
  return [newest, previous, initial, root].map((commit, index, list) => ({
    ...commit,
    parents: index === list.length - 1 ? [] : [list[index + 1].sha],
  }));
})();

const SPOON_KNIFE_COMMITS: GithubCommit[] = (() => {
  const latest = createCommit({
    repository: 'octocat/Spoon-Knife',
    seed: 'commit-2',
    message: 'style: refresh demo page colors',
    authorLogin: 'mona',
    authorName: 'Mona Lisa',
    date: '2026-11-05T09:45:00.000Z',
  });
  const root = createCommit({
    repository: 'octocat/Spoon-Knife',
    seed: 'commit-1',
    message: 'Initial commit',
    authorLogin: 'octocat',
    authorName: 'The Octocat',
    date: '2024-03-02T10:15:00.000Z',
  });
  return [
    { ...latest, parents: [root.sha] },
    { ...root, parents: [] },
  ];
})();

const ONE_T_CODE_COMMITS: GithubCommit[] = (() => {
  const latest = createCommit({
    repository: '1Titan/1t-code',
    seed: 'commit-3',
    message: 'feat(github): add TTL cache and seed fallback dataset',
    authorLogin: '1Titan',
    authorName: '1Titan',
    date: '2026-12-21T11:20:00.000Z',
  });
  const middle = createCommit({
    repository: '1Titan/1t-code',
    seed: 'commit-2',
    message: 'feat(shared): define GitHub host and resource types',
    authorLogin: 'mona',
    authorName: 'Mona Lisa',
    date: '2026-12-14T09:00:00.000Z',
  });
  const root = createCommit({
    repository: '1Titan/1t-code',
    seed: 'commit-1',
    message: 'chore: scaffold workspace',
    authorLogin: '1Titan',
    authorName: '1Titan',
    date: '2025-06-18T12:00:00.000Z',
  });
  return [
    { ...latest, parents: [middle.sha] },
    { ...middle, parents: [root.sha] },
    { ...root, parents: [] },
  ];
})();

const DEMO_COMMITS: Record<string, GithubCommit[]> = {
  'octocat/hello-world': HELLO_WORLD_COMMITS,
  'octocat/Spoon-Knife': SPOON_KNIFE_COMMITS,
  '1Titan/1t-code': ONE_T_CODE_COMMITS,
};

export function findDemoCommits(fullName: string): GithubCommit[] {
  const match = Object.entries(DEMO_COMMITS).find(([key]) => key.toLowerCase() === fullName.toLowerCase());
  return match ? match[1].map((commit) => ({ ...commit, author: { ...commit.author }, parents: [...commit.parents] })) : [];
}

const HELLO_WORLD_FILES: Record<string, string> = {
  'README.md': [
    '# Hello World',
    '',
    'A small demo repository used by the reconstructed GitHub Copilot desktop app.',
    '',
    '## Getting started',
    '',
    '```bash',
    'npm install',
    'npm run dev',
    '```',
    '',
    '## Topics',
    '',
    '- GitHub data layer',
    '- Shared TypeScript contracts',
    '- Local demo fixtures',
    '',
  ].join('\n'),
  'package.json': JSON.stringify(
    {
      name: 'hello-world',
      version: '1.0.0',
      private: true,
      type: 'module',
      scripts: { dev: 'tsx src/index.ts', test: 'vitest run' },
      dependencies: { typescript: '^5.7.2' },
    },
    null,
    2,
  ),
  'src/index.ts': [
    "import { createGithubClient } from './github/client';",
    '',
    'export async function main(): Promise<void> {',
    "  const client = createGithubClient({ host: 'github.com' });",
    "  const repositories = await client.listRepos('octocat');",
    '  console.log(repositories.map((repo) => repo.fullName));',
    '}',
    '',
    'void main();',
    '',
  ].join('\n'),
  'src/github/client.ts': [
    'export interface ClientOptions {',
    "  host: string;",
    '}',
    '',
    'export function createGithubClient(options: ClientOptions) {',
    '  return {',
    '    host: options.host,',
    "    async listRepos(owner: string) {",
    '      return [{ fullName: `${owner}/hello-world` }];',
    '    },',
    '  };',
    '}',
    '',
  ].join('\n'),
  'docs/guide.md': [
    '# Guide',
    '',
    'This guide explains how repository data is cached and refreshed.',
    '',
    '1. Metadata is cached for 60 seconds.',
    '2. Expired entries are reloaded from the data source.',
    '3. The oldest entry is evicted when the cache is full.',
    '',
  ].join('\n'),
  '.gitignore': ['node_modules', 'dist', '.DS_Store', '*.log', ''].join('\n'),
};

const SPOON_KNIFE_FILES: Record<string, string> = {
  'README.md': [
    '# Spoon-Knife',
    '',
    'This repo is for demonstration purposes only.',
    '',
    'Open `index.html` in a browser to preview the demo page.',
    '',
  ].join('\n'),
  'index.html': [
    '<!doctype html>',
    '<html lang="en">',
    '  <head>',
    '    <meta charset="utf-8" />',
    '    <title>Spoon-Knife demo</title>',
    '    <link rel="stylesheet" href="styles.css" />',
    '  </head>',
    '  <body>',
    '    <main>',
    '      <h1>Spoon-Knife</h1>',
    '      <p>Demo page for the reconstructed Copilot desktop app.</p>',
    '    </main>',
    '  </body>',
    '</html>',
    '',
  ].join('\n'),
  'styles.css': ['body {', '  margin: 0;', '  font-family: system-ui, sans-serif;', '  background: #0d1117;', '  color: #e6edf3;', '}', ''].join(
    '\n',
  ),
};

const ONE_T_CODE_FILES: Record<string, string> = {
  'README.md': [
    '# 1t-code',
    '',
    'Open-source coding agent workspace with sessions, workspaces and GitHub integration.',
    '',
    '## Scripts',
    '',
    '- `npm run dev:backend` starts the WebSocket RPC server.',
    '- `npm run dev:frontend` starts the Vite development server.',
    '',
  ].join('\n'),
  'package.json': JSON.stringify(
    {
      name: '1t-code',
      version: '0.1.0',
      private: true,
      type: 'module',
      scripts: { dev: 'npm run dev:backend', test: 'vitest run' },
      workspace: ['shared', 'backend', 'frontend'],
    },
    null,
    2,
  ),
  'src/main.ts': [
    "import { createGithubClient } from './github';",
    '',
    'export async function bootstrap(): Promise<void> {',
    "  const client = createGithubClient({ host: 'github.com' });",
    "  const repo = await client.getRepo('1Titan', '1t-code');",
    '  console.log(repo?.fullName ?? null);',
    '}',
    '',
  ].join('\n'),
  'src/github.ts': [
    'export interface RepositorySummary {',
    '  fullName: string;',
    '  stars: number;',
    '}',
    '',
    'export function summarizeRepository(fullName: string, stars: number): RepositorySummary {',
    '  return { fullName, stars };',
    '}',
    '',
  ].join('\n'),
};

const DEMO_FILES: Record<string, Record<string, string>> = {
  'octocat/hello-world': HELLO_WORLD_FILES,
  'octocat/Spoon-Knife': SPOON_KNIFE_FILES,
  '1Titan/1t-code': ONE_T_CODE_FILES,
};

export function findDemoFiles(fullName: string): Record<string, string> | null {
  const match = Object.entries(DEMO_FILES).find(([key]) => key.toLowerCase() === fullName.toLowerCase());
  return match ? match[1] : null;
}

const DEMO_PULL_FILES: Record<string, Record<number, GithubPullFile[]>> = {
  'octocat/hello-world': {
    1: [
      {
        filename: 'src/github/client.ts',
        status: 'added',
        additions: 120,
        deletions: 0,
        changes: 120,
        patch: '@@ -0,0 +1,3 @@\n+export interface ClientOptions {\n+  host: string;\n+}',
      },
      {
        filename: 'src/index.ts',
        status: 'modified',
        additions: 48,
        deletions: 6,
        changes: 54,
        patch: '@@ -1,3 +1,5 @@\n-export function main() {}\n+export async function main(): Promise<void> {}',
      },
      {
        filename: 'README.md',
        status: 'modified',
        additions: 40,
        deletions: 6,
        changes: 46,
        patch: '@@ -1,3 +1,7 @@\n # Hello World\n+## Getting started\n+```bash\n+npm install\n+```',
      },
      {
        filename: 'package.json',
        status: 'modified',
        additions: 32,
        deletions: 0,
        changes: 32,
        patch: '@@ -1,4 +1,6 @@\n {"name":"hello-world"}\n+"scripts":{"dev":"tsx src/index.ts"}',
      },
    ],
    2: [
      {
        filename: 'README.md',
        status: 'modified',
        additions: 36,
        deletions: 8,
        changes: 44,
        patch: '@@ -10,6 +10,10 @@\n ## Topics\n+- GitHub data layer\n+- Shared TypeScript contracts',
      },
    ],
    3: [
      {
        filename: 'package.json',
        status: 'added',
        additions: 20,
        deletions: 0,
        changes: 20,
      },
      {
        filename: 'README.md',
        status: 'added',
        additions: 18,
        deletions: 0,
        changes: 18,
      },
      {
        filename: '.gitignore',
        status: 'added',
        additions: 42,
        deletions: 0,
        changes: 42,
      },
    ],
  },
  'octocat/Spoon-Knife': {
    1: [
      {
        filename: 'index.html',
        status: 'modified',
        additions: 4,
        deletions: 1,
        changes: 5,
        patch: '@@ -2,2 +2,5 @@\n <head>\n+  <link rel="icon" href="data:," />',
      },
      {
        filename: 'styles.css',
        status: 'modified',
        additions: 0,
        deletions: 0,
        changes: 0,
      },
    ],
  },
  '1Titan/1t-code': {
    7: [
      {
        filename: 'shared/src/domain/github.ts',
        status: 'added',
        additions: 220,
        deletions: 0,
        changes: 220,
      },
      {
        filename: 'backend/src/github/index.ts',
        status: 'added',
        additions: 180,
        deletions: 0,
        changes: 180,
      },
      {
        filename: 'backend/src/github/cache.ts',
        status: 'added',
        additions: 96,
        deletions: 0,
        changes: 96,
      },
      {
        filename: 'backend/src/github/dataset.ts',
        status: 'added',
        additions: 320,
        deletions: 0,
        changes: 320,
      },
      {
        filename: 'docs/subsystems/33-github-data.md',
        status: 'added',
        additions: 64,
        deletions: 0,
        changes: 64,
      },
    ],
  },
};

export function findDemoPullFiles(fullName: string, number: number): GithubPullFile[] {
  const match = Object.entries(DEMO_PULL_FILES).find(([key]) => key.toLowerCase() === fullName.toLowerCase());
  const files = match?.[1][number];
  return files ? files.map((file) => ({ ...file })) : [];
}
