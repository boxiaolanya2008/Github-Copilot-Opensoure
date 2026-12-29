import {
  buildAvatarUrl,
  buildCloneUrl,
  buildRepoWebUrl,
  buildWebUrl,
  DOTCOM_HOST,
  type Commit,
  type GithubUser,
  type Issue,
  type PullRequest,
  type Repository,
  type RepositoryFile,
} from '../../../shared/src/domain/github';

const BASE_TIME = Date.UTC(2025, 0, 15, 10, 0, 0);

export function deterministicSha(seed: string): string {
  let hash = 0x811c9dc5;
  const parts: string[] = [];
  for (let round = 0; round < 5; round += 1) {
    let value = hash ^ (round * 0x9e3779b1);
    for (let index = 0; index < seed.length; index += 1) {
      value ^= seed.charCodeAt(index) + round;
      value = Math.imul(value, 0x01000193) >>> 0;
    }
    parts.push((value >>> 0).toString(16).padStart(8, '0'));
  }
  hash = 0;
  return parts.join('').slice(0, 40);
}

function isoAt(dayOffset: number, hourOffset = 0): string {
  return new Date(BASE_TIME + dayOffset * 86_400_000 + hourOffset * 3_600_000).toISOString();
}

function makeFile(path: string, content: string, language: string): RepositoryFile {
  return {
    path,
    name: path.split('/').pop() ?? path,
    kind: 'file',
    size: content.length,
    sha: deterministicSha(`file:${path}`),
    content,
    encoding: 'utf-8',
    mediaType: 'text/plain',
    truncated: false,
    language,
  };
}

interface DemoRepositorySpec {
  owner: string;
  name: string;
  description: string;
  visibility: Repository['visibility'];
  language: string;
  topics: string[];
  stars: number;
  forks: number;
  defaultBranch: string;
  createdAt: string;
  updatedAt: string;
  files: RepositoryFile[];
}

const HELLO_WORLD_FILES: RepositoryFile[] = [
  makeFile(
    'README.md',
    '# Hello World\n\nThis repository is a demonstration of a minimal GitHub project.\n\n## Quick start\n\n1. Clone the repository.\n2. Run `node index.js` to print a greeting.\n\n## Contributing\n\nPull requests are welcome. For major changes, open an issue first.\n',
    'Markdown',
  ),
  makeFile(
    'index.js',
    "const greeting = 'Hello, World!';\n\nfunction greet(name = greeting) {\n  return `Hello, ${name}!`;\n}\n\nconsole.log(greet());\n\nexport default greet;\n",
    'JavaScript',
  ),
  makeFile('LICENSE', 'MIT License\n\nCopyright (c) 2024 octocat\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software.\n', 'Text'),
  makeFile('.gitignore', 'node_modules/\ndist/\n.env\n.DS_Store\n', 'Text'),
];

const SPOON_KNIFE_FILES: RepositoryFile[] = [
  makeFile(
    'README.md',
    '# Spoon-Knife\n\nThis repo is for demonstration purposes only.\n\n```bash\ngit clone https://github.com/octocat/Spoon-Knife.git\n```\n',
    'Markdown',
  ),
  makeFile(
    'index.html',
    '<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="utf-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1" />\n    <title>Spoon-Knife</title>\n    <link rel="stylesheet" href="styles.css" />\n  </head>\n  <body>\n    <main>\n      <h1>Spoon-Knife</h1>\n      <p>This repo is for demonstration purposes only.</p>\n    </main>\n  </body>\n</html>\n',
    'HTML',
  ),
  makeFile(
    'styles.css',
    ':root {\n  color-scheme: light dark;\n  font-family: system-ui, sans-serif;\n}\n\nbody {\n  margin: 0;\n  padding: 2rem;\n}\n\nmain {\n  max-width: 42rem;\n  margin: 0 auto;\n}\n',
    'CSS',
  ),
];

const ONE_T_CODE_FILES: RepositoryFile[] = [
  makeFile(
    'README.md',
    '# 1t-code\n\nAn open-source AI coding workspace with a desktop shell, a local WebSocket backend and a shared protocol package.\n\n## Development\n\n```bash\nnpm install\nnpm run dev\n```\n',
    'Markdown',
  ),
  makeFile(
    'package.json',
    '{\n  "name": "1t-code",\n  "private": true,\n  "version": "1.4.0",\n  "workspaces": ["shared", "backend", "frontend"],\n  "scripts": {\n    "dev": "node scripts/dev.mjs",\n    "test": "vitest run"\n  }\n}\n',
    'JSON',
  ),
  makeFile(
    'tsconfig.base.json',
    '{\n  "compilerOptions": {\n    "target": "ES2022",\n    "module": "ESNext",\n    "moduleResolution": "Bundler",\n    "strict": true,\n    "skipLibCheck": true\n  }\n}\n',
    'JSON',
  ),
  makeFile(
    'src/index.ts',
    "export interface Task {\n  id: string;\n  prompt: string;\n}\n\nexport function describeTask(task: Task): string {\n  return `#${task.id}: ${task.prompt}`;\n}\n",
    'TypeScript',
  ),
  makeFile(
    'src/agent/loop.ts',
    "export interface AgentStep {\n  kind: 'plan' | 'tool' | 'answer';\n  text: string;\n}\n\nexport function nextStep(steps: AgentStep[]): AgentStep {\n  const hasPlan = steps.some((step) => step.kind === 'plan');\n  return hasPlan\n    ? { kind: 'answer', text: 'Summarize the results for the user.' }\n    : { kind: 'plan', text: 'Break the request into small steps.' };\n}\n",
    'TypeScript',
  ),
  makeFile(
    'docs/ARCHITECTURE.md',
    '# Architecture\n\n- `shared/` holds protocol frames and domain types.\n- `backend/` runs the Node.js WebSocket command server and the SQLite store.\n- `frontend/` renders the React shell and feature views.\n',
    'Markdown',
  ),
];

const REPOSITORY_SPECS: DemoRepositorySpec[] = [
  {
    owner: 'octocat',
    name: 'hello-world',
    description: 'My first repository on GitHub!',
    visibility: 'public',
    language: 'JavaScript',
    topics: ['demo', 'hello-world', 'getting-started'],
    stars: 2751,
    forks: 2114,
    defaultBranch: 'main',
    createdAt: isoAt(-720),
    updatedAt: isoAt(-2, 3),
    files: HELLO_WORLD_FILES,
  },
  {
    owner: 'octocat',
    name: 'Spoon-Knife',
    description: 'This repo is for demonstration purposes only.',
    visibility: 'public',
    language: 'HTML',
    topics: ['demo', 'html'],
    stars: 12840,
    forks: 19521,
    defaultBranch: 'main',
    createdAt: isoAt(-1500),
    updatedAt: isoAt(-6, 5),
    files: SPOON_KNIFE_FILES,
  },
  {
    owner: '1Titan',
    name: '1t-code',
    description: 'Open-source AI coding workspace with a desktop shell and local WebSocket backend',
    visibility: 'public',
    language: 'TypeScript',
    topics: ['copilot', 'typescript', 'agent', 'cli'],
    stars: 128,
    forks: 14,
    defaultBranch: 'main',
    createdAt: isoAt(-240),
    updatedAt: isoAt(-1, 2),
    files: ONE_T_CODE_FILES,
  },
];

const DEMO_ISSUE_SEEDS: Array<Omit<Issue, 'htmlUrl' | 'id' | 'host'>> = [
  {
    number: 1,
    repoFullName: 'octocat/hello-world',
    title: 'README: add quick start section',
    body: 'The README only describes the project. A short quick start would help new contributors run the example.',
    state: 'open',
    stateReason: null,
    author: { login: 'mona', avatarUrl: buildAvatarUrl('mona') },
    assignees: [{ login: 'octocat', avatarUrl: buildAvatarUrl('octocat') }],
    labels: [
      { name: 'documentation', color: '0075ca' },
      { name: 'good first issue', color: '7057ff' },
    ],
    comments: 3,
    createdAt: isoAt(-20, 4),
    updatedAt: isoAt(-2, 1),
    closedAt: null,
  },
  {
    number: 2,
    repoFullName: 'octocat/hello-world',
    title: 'Typo in LICENSE year',
    body: 'The copyright year in LICENSE should be 2024 instead of 2023.',
    state: 'closed',
    stateReason: 'completed',
    author: { login: 'octocat', avatarUrl: buildAvatarUrl('octocat') },
    assignees: [],
    labels: [{ name: 'bug', color: 'd73a4a' }],
    comments: 1,
    createdAt: isoAt(-45, 2),
    updatedAt: isoAt(-30, 6),
    closedAt: isoAt(-30, 6),
  },
  {
    number: 3,
    repoFullName: 'octocat/hello-world',
    title: 'Add CI workflow for tests',
    body: 'Run the test script on every push and pull request using GitHub Actions.',
    state: 'open',
    stateReason: null,
    author: { login: 'mona', avatarUrl: buildAvatarUrl('mona') },
    assignees: [],
    labels: [{ name: 'enhancement', color: 'a2eeef' }],
    comments: 0,
    createdAt: isoAt(-8, 7),
    updatedAt: isoAt(-8, 7),
    closedAt: null,
  },
  {
    number: 1,
    repoFullName: 'octocat/Spoon-Knife',
    title: 'Broken link in index.html',
    body: 'The footer link points to a missing page and renders a 404.',
    state: 'open',
    stateReason: null,
    author: { login: 'octocat', avatarUrl: buildAvatarUrl('octocat') },
    assignees: [{ login: 'mona', avatarUrl: buildAvatarUrl('mona') }],
    labels: [{ name: 'bug', color: 'd73a4a' }],
    comments: 2,
    createdAt: isoAt(-12, 3),
    updatedAt: isoAt(-3, 5),
    closedAt: null,
  },
  {
    number: 2,
    repoFullName: 'octocat/Spoon-Knife',
    title: 'Update styles for mobile',
    body: 'Add responsive spacing below 640px so the page does not overflow horizontally.',
    state: 'closed',
    stateReason: 'completed',
    author: { login: 'mona', avatarUrl: buildAvatarUrl('mona') },
    assignees: [],
    labels: [{ name: 'enhancement', color: 'a2eeef' }],
    comments: 4,
    createdAt: isoAt(-28, 1),
    updatedAt: isoAt(-14, 8),
    closedAt: isoAt(-14, 8),
  },
  {
    number: 1,
    repoFullName: '1Titan/1t-code',
    title: 'Streaming diff viewer flickers on large files',
    body: 'When a pull request changes more than 2000 lines, the diff viewer re-renders on every streamed chunk.',
    state: 'open',
    stateReason: null,
    author: { login: 'mona', avatarUrl: buildAvatarUrl('mona') },
    assignees: [{ login: '1Titan', avatarUrl: buildAvatarUrl('1Titan') }],
    labels: [
      { name: 'bug', color: 'd73a4a' },
      { name: 'performance', color: 'fbca04' },
    ],
    comments: 5,
    createdAt: isoAt(-9, 2),
    updatedAt: isoAt(-1, 4),
    closedAt: null,
  },
  {
    number: 2,
    repoFullName: '1Titan/1t-code',
    title: 'Add workspace-level terminal persistence',
    body: 'Terminal sessions should survive a window reload and restore their scrollback.',
    state: 'open',
    stateReason: null,
    author: { login: 'octocat', avatarUrl: buildAvatarUrl('octocat') },
    assignees: [],
    labels: [{ name: 'enhancement', color: 'a2eeef' }],
    comments: 1,
    createdAt: isoAt(-6, 9),
    updatedAt: isoAt(-4, 2),
    closedAt: null,
  },
  {
    number: 3,
    repoFullName: '1Titan/1t-code',
    title: 'Support enterprise GitHub hosts',
    body: 'Allow accounts on GitHub Enterprise Cloud (.ghe.com) and GitHub Enterprise Server hosts.',
    state: 'closed',
    stateReason: 'completed',
    author: { login: '1Titan', avatarUrl: buildAvatarUrl('1Titan') },
    assignees: [{ login: '1Titan', avatarUrl: buildAvatarUrl('1Titan') }],
    labels: [{ name: 'enhancement', color: 'a2eeef' }],
    comments: 3,
    createdAt: isoAt(-18, 6),
    updatedAt: isoAt(-5, 7),
    closedAt: isoAt(-5, 7),
  },
  {
    number: 4,
    repoFullName: '1Titan/1t-code',
    title: 'Docs: document the RPC command surface',
    body: 'List every WebSocket command, its request fields and its response shape.',
    state: 'open',
    stateReason: null,
    author: { login: 'mona', avatarUrl: buildAvatarUrl('mona') },
    assignees: [],
    labels: [{ name: 'documentation', color: '0075ca' }],
    comments: 0,
    createdAt: isoAt(-2, 5),
    updatedAt: isoAt(-2, 5),
    closedAt: null,
  },
];

const DEMO_PULL_SEEDS: Array<Omit<PullRequest, 'htmlUrl' | 'id' | 'host'>> = [
  {
    number: 4,
    repoFullName: 'octocat/hello-world',
    title: 'docs: expand README quick start',
    body: 'Adds a step-by-step quick start and a contributing section.',
    state: 'open',
    draft: false,
    merged: false,
    mergedAt: null,
    closedAt: null,
    author: { login: 'mona', avatarUrl: buildAvatarUrl('mona') },
    reviewers: [{ login: 'octocat', avatarUrl: buildAvatarUrl('octocat') }],
    labels: [{ name: 'documentation', color: '0075ca' }],
    headRef: 'mona/readme-quick-start',
    headSha: deterministicSha('pr:hello-world:4:head'),
    baseRef: 'main',
    baseSha: deterministicSha('pr:hello-world:4:base'),
    mergeable: true,
    reviewDecision: 'REVIEW_REQUIRED',
    additions: 24,
    deletions: 2,
    changedFiles: 1,
    commits: 2,
    comments: 2,
    checks: { total: 3, passing: 3, failing: 0, pending: 0 },
    createdAt: isoAt(-4, 3),
    updatedAt: isoAt(-1, 6),
  },
  {
    number: 5,
    repoFullName: 'octocat/hello-world',
    title: 'chore: bump dependencies',
    body: 'Updates the development dependencies to their latest patch releases.',
    state: 'merged',
    draft: false,
    merged: true,
    mergedAt: isoAt(-15, 4),
    closedAt: isoAt(-15, 4),
    author: { login: 'dependabot', avatarUrl: buildAvatarUrl('dependabot') },
    reviewers: [{ login: 'octocat', avatarUrl: buildAvatarUrl('octocat') }],
    labels: [{ name: 'dependencies', color: '0366d6' }],
    headRef: 'dependabot/npm/patch-bump',
    headSha: deterministicSha('pr:hello-world:5:head'),
    baseRef: 'main',
    baseSha: deterministicSha('pr:hello-world:5:base'),
    mergeable: true,
    reviewDecision: 'APPROVED',
    additions: 118,
    deletions: 96,
    changedFiles: 2,
    commits: 1,
    comments: 0,
    checks: { total: 2, passing: 2, failing: 0, pending: 0 },
    createdAt: isoAt(-16, 2),
    updatedAt: isoAt(-15, 4),
  },
  {
    number: 3,
    repoFullName: 'octocat/Spoon-Knife',
    title: 'fix: repair broken footer link',
    body: 'Points the footer link at the repository README.',
    state: 'open',
    draft: false,
    merged: false,
    mergedAt: null,
    closedAt: null,
    author: { login: 'mona', avatarUrl: buildAvatarUrl('mona') },
    reviewers: [{ login: 'octocat', avatarUrl: buildAvatarUrl('octocat') }],
    labels: [{ name: 'bug', color: 'd73a4a' }],
    headRef: 'fix/footer-link',
    headSha: deterministicSha('pr:Spoon-Knife:3:head'),
    baseRef: 'main',
    baseSha: deterministicSha('pr:Spoon-Knife:3:base'),
    mergeable: true,
    reviewDecision: 'REVIEW_REQUIRED',
    additions: 6,
    deletions: 4,
    changedFiles: 1,
    commits: 1,
    comments: 1,
    checks: { total: 1, passing: 0, failing: 1, pending: 0 },
    createdAt: isoAt(-3, 7),
    updatedAt: isoAt(-1, 1),
  },
  {
    number: 4,
    repoFullName: 'octocat/Spoon-Knife',
    title: 'style: mobile responsive layout',
    body: 'Adds a narrow-viewport breakpoint to styles.css.',
    state: 'closed',
    draft: false,
    merged: false,
    mergedAt: null,
    closedAt: isoAt(-10, 5),
    author: { login: 'octocat', avatarUrl: buildAvatarUrl('octocat') },
    reviewers: [],
    labels: [{ name: 'enhancement', color: 'a2eeef' }],
    headRef: 'style/mobile-layout',
    headSha: deterministicSha('pr:Spoon-Knife:4:head'),
    baseRef: 'main',
    baseSha: deterministicSha('pr:Spoon-Knife:4:base'),
    mergeable: false,
    reviewDecision: 'CHANGES_REQUESTED',
    additions: 31,
    deletions: 8,
    changedFiles: 1,
    commits: 3,
    comments: 4,
    checks: { total: 2, passing: 1, failing: 0, pending: 1 },
    createdAt: isoAt(-13, 2),
    updatedAt: isoAt(-10, 5),
  },
  {
    number: 12,
    repoFullName: '1Titan/1t-code',
    title: 'feat: streaming diff viewer for pull requests',
    body: 'Introduces an incremental diff renderer that only re-computes changed hunks while a pull request updates.',
    state: 'open',
    draft: false,
    merged: false,
    mergedAt: null,
    closedAt: null,
    author: { login: '1Titan', avatarUrl: buildAvatarUrl('1Titan') },
    reviewers: [
      { login: 'mona', avatarUrl: buildAvatarUrl('mona') },
      { login: 'octocat', avatarUrl: buildAvatarUrl('octocat') },
    ],
    labels: [
      { name: 'enhancement', color: 'a2eeef' },
      { name: 'frontend', color: '1d76db' },
    ],
    headRef: 'feat/streaming-diff-viewer',
    headSha: deterministicSha('pr:1t-code:12:head'),
    baseRef: 'main',
    baseSha: deterministicSha('pr:1t-code:12:base'),
    mergeable: true,
    reviewDecision: 'REVIEW_REQUIRED',
    additions: 842,
    deletions: 137,
    changedFiles: 11,
    commits: 7,
    comments: 9,
    checks: { total: 5, passing: 4, failing: 0, pending: 1 },
    createdAt: isoAt(-5, 4),
    updatedAt: isoAt(0, 2),
  },
  {
    number: 13,
    repoFullName: '1Titan/1t-code',
    title: 'feat: GitHub enterprise host validation',
    body: 'Validates GitHub Enterprise Cloud and Server addresses and normalizes stored host names.',
    state: 'merged',
    draft: false,
    merged: true,
    mergedAt: isoAt(-7, 6),
    closedAt: isoAt(-7, 6),
    author: { login: 'mona', avatarUrl: buildAvatarUrl('mona') },
    reviewers: [{ login: '1Titan', avatarUrl: buildAvatarUrl('1Titan') }],
    labels: [{ name: 'enhancement', color: 'a2eeef' }],
    headRef: 'feat/enterprise-host-validation',
    headSha: deterministicSha('pr:1t-code:13:head'),
    baseRef: 'main',
    baseSha: deterministicSha('pr:1t-code:13:base'),
    mergeable: true,
    reviewDecision: 'APPROVED',
    additions: 268,
    deletions: 41,
    changedFiles: 6,
    commits: 4,
    comments: 3,
    checks: { total: 5, passing: 5, failing: 0, pending: 0 },
    createdAt: isoAt(-11, 3),
    updatedAt: isoAt(-7, 6),
  },
];

const DEMO_USERS: GithubUser[] = [
  {
    id: '1',
    host: DOTCOM_HOST,
    login: 'octocat',
    name: 'The Octocat',
    avatarUrl: buildAvatarUrl('octocat'),
    htmlUrl: buildWebUrl('/octocat'),
    type: 'User',
    email: null,
    company: '@github',
    location: 'San Francisco',
    bio: 'There once was a cat named Octocat...',
    followers: 16500,
    following: 9,
    publicRepos: 8,
  },
  {
    id: '2',
    host: DOTCOM_HOST,
    login: 'mona',
    name: 'Mona Lisa',
    avatarUrl: buildAvatarUrl('mona'),
    htmlUrl: buildWebUrl('/mona'),
    type: 'User',
    email: null,
    company: 'GitHub',
    location: 'Remote',
    bio: 'Octocat enthusiast and maintainer.',
    followers: 2140,
    following: 42,
    publicRepos: 23,
  },
  {
    id: '3',
    host: DOTCOM_HOST,
    login: '1Titan',
    name: '1Titan',
    avatarUrl: buildAvatarUrl('1Titan'),
    htmlUrl: buildWebUrl('/1Titan'),
    type: 'User',
    email: null,
    company: '1Titan',
    location: null,
    bio: 'Building open-source developer tools.',
    followers: 318,
    following: 12,
    publicRepos: 17,
  },
  {
    id: '4',
    host: DOTCOM_HOST,
    login: 'dependabot',
    name: 'dependabot[bot]',
    avatarUrl: buildAvatarUrl('dependabot'),
    htmlUrl: buildWebUrl('/apps/dependabot'),
    type: 'Bot',
    email: null,
    company: null,
    location: null,
    bio: null,
    followers: 0,
    following: 0,
    publicRepos: 0,
  },
];

const DEMO_COMMIT_MESSAGES: Record<string, Array<{ message: string; author: string; paths: string[]; additions: number; deletions: number }>> = {
  'octocat/hello-world': [
    { message: 'docs: add quick start section to README', author: 'mona', paths: ['README.md'], additions: 14, deletions: 1 },
    { message: 'chore: add .gitignore for node_modules', author: 'octocat', paths: ['.gitignore'], additions: 4, deletions: 0 },
    { message: 'fix: correct copyright year in LICENSE', author: 'octocat', paths: ['LICENSE'], additions: 1, deletions: 1 },
    { message: 'feat: add greet helper', author: 'octocat', paths: ['index.js'], additions: 9, deletions: 0 },
    { message: 'Initial commit', author: 'octocat', paths: ['README.md', 'LICENSE'], additions: 42, deletions: 0 },
  ],
  'octocat/Spoon-Knife': [
    { message: 'fix: repair broken footer link', author: 'mona', paths: ['index.html'], additions: 2, deletions: 2 },
    { message: 'style: add responsive layout rules', author: 'mona', paths: ['styles.css'], additions: 18, deletions: 3 },
    { message: 'style: add base stylesheet', author: 'octocat', paths: ['styles.css'], additions: 15, deletions: 0 },
    { message: 'Initial commit', author: 'octocat', paths: ['README.md', 'index.html'], additions: 24, deletions: 0 },
  ],
  '1Titan/1t-code': [
    { message: 'docs: document architecture layers', author: '1Titan', paths: ['docs/ARCHITECTURE.md'], additions: 8, deletions: 0 },
    { message: 'feat: add agent loop step planner', author: 'mona', paths: ['src/agent/loop.ts'], additions: 13, deletions: 0 },
    { message: 'chore: configure TypeScript base config', author: '1Titan', paths: ['tsconfig.base.json'], additions: 10, deletions: 0 },
    { message: 'feat: add task descriptor helper', author: '1Titan', paths: ['src/index.ts'], additions: 8, deletions: 0 },
    { message: 'chore: initialize workspace package manifest', author: '1Titan', paths: ['package.json'], additions: 11, deletions: 0 },
    { message: 'docs: add project README', author: '1Titan', paths: ['README.md'], additions: 10, deletions: 0 },
  ],
};

export function createDemoIssues(): Issue[] {
  return DEMO_ISSUE_SEEDS.map((issue) => ({
    ...issue,
    id: `issue:${issue.repoFullName}#${issue.number}`,
    host: DOTCOM_HOST,
    htmlUrl: buildWebUrl(`/${issue.repoFullName}/issues/${issue.number}`),
  }));
}

export function createDemoPullRequests(): PullRequest[] {
  return DEMO_PULL_SEEDS.map((pull) => ({
    ...pull,
    id: `pull:${pull.repoFullName}#${pull.number}`,
    host: DOTCOM_HOST,
    htmlUrl: buildWebUrl(`/${pull.repoFullName}/pull/${pull.number}`),
  }));
}

export function createDemoUsers(): GithubUser[] {
  return DEMO_USERS.map((user) => ({ ...user }));
}

export function createDemoRepositories(): Repository[] {
  const issues = createDemoIssues();
  return REPOSITORY_SPECS.map((spec) => {
    const fullName = `${spec.owner}/${spec.name}`;
    const openIssues = issues.filter((issue) => issue.repoFullName === fullName && issue.state === 'open').length;
    const repository: Repository = {
      id: `repo:${fullName.toLowerCase()}`,
      host: DOTCOM_HOST,
      owner: spec.owner,
      name: spec.name,
      fullName,
      description: spec.description,
      visibility: spec.visibility,
      private: spec.visibility === 'private',
      defaultBranch: spec.defaultBranch,
      htmlUrl: buildRepoWebUrl(spec.owner, spec.name),
      cloneUrl: buildCloneUrl(spec.owner, spec.name),
      language: spec.language,
      topics: [...spec.topics],
      stars: spec.stars,
      forks: spec.forks,
      watching: spec.stars,
      openIssuesCount: openIssues,
      createdAt: spec.createdAt,
      updatedAt: spec.updatedAt,
      pushedAt: spec.updatedAt,
      archived: false,
      fork: false,
      license: spec.name === 'Spoon-Knife' ? null : { name: 'MIT License', spdxId: 'MIT' },
    };
    return repository;
  });
}

export function createDemoRepositoryFiles(fullName: string): Array<{ path: string; file: RepositoryFile }> {
  const spec = REPOSITORY_SPECS.find((item) => `${item.owner}/${item.name}`.toLowerCase() === fullName.toLowerCase());
  if (!spec) return [];
  return spec.files.map((file) => ({ path: file.path, file: { ...file } }));
}

export function createDemoRepositoryCommits(fullName: string): Commit[] {
  const spec = REPOSITORY_SPECS.find((item) => `${item.owner}/${item.name}`.toLowerCase() === fullName.toLowerCase());
  const seeds = DEMO_COMMIT_MESSAGES[spec ? `${spec.owner}/${spec.name}` : ''];
  if (!spec || !seeds) return [];
  const commits: Commit[] = [];
  seeds.forEach((seed, index) => {
    const sha = deterministicSha(`commit:${spec.owner}/${spec.name}:${index}:${seed.message}`);
    const parentSha = index + 1 < seeds.length ? deterministicSha(`commit:${spec.owner}/${spec.name}:${index + 1}:${seeds[index + 1].message}`) : null;
    const author = { name: seed.author, login: seed.author, avatarUrl: buildAvatarUrl(seed.author) };
    commits.push({
      sha,
      host: DOTCOM_HOST,
      repoFullName: `${spec.owner}/${spec.name}`,
      message: seed.message,
      author,
      committer: author,
      committedAt: isoAt(-(index * 5 + 1), 2),
      authoredAt: isoAt(-(index * 5 + 1), 2),
      htmlUrl: buildWebUrl(`/${spec.owner}/${spec.name}/commit/${sha}`),
      parents: parentSha ? [parentSha] : [],
      additions: seed.additions,
      deletions: seed.deletions,
      filesChanged: seed.paths.length,
    });
  });
  return commits;
}

export function synthesizeDemoUser(login: string, host: string): GithubUser {
  return {
    id: login.toLowerCase(),
    host,
    login,
    name: null,
    avatarUrl: buildAvatarUrl(login, host),
    htmlUrl: buildWebUrl(`/${login}`, host),
    type: 'User',
    email: null,
    company: null,
    location: null,
    bio: null,
    followers: 0,
    following: 0,
    publicRepos: 0,
  };
}
