import { createHash } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { RpcError } from '@copilot-rebuild/shared';
import type {
  AddRepositoryInput,
  CreateRepositoryInput,
  RepositoryBranch,
  RepositoryCommit,
  RepositoryCommitAuthor,
  RepositoryCommitFileChange,
  RepositoryCommitFileStatus,
  RepositoryCommitParams,
  RepositoryCommitsParams,
  RepositoryCommitsResult,
  RepositoryDetail,
  RepositoryFile,
  RepositoryFileParams,
  RepositoryRefParams,
  RepositorySearchHit,
  RepositorySearchParams,
  RepositorySummary,
  RepositoryTree,
} from '@copilot-rebuild/shared';
import {
  buildRepositoryTreeNodes,
  detectRepositoryLanguage,
  isBinaryRepositoryPath,
  repositoryKey,
  REPOSITORY_RPC,
} from '@copilot-rebuild/shared';
import type { CommandRegistry } from '../registry';

export interface RepositoryCommandDeps {
  db: DatabaseSync;
}

interface RepositoryRow {
  id: string;
  owner: string;
  name: string;
  description: string | null;
  private: number;
  default_branch: string | null;
  language: string | null;
  stars: number | null;
  updated_at: string | null;
}

interface DemoAuthor {
  login: string;
  name: string;
}

interface DemoChangeSeed {
  path: string;
  previousPath?: string;
  status: RepositoryCommitFileStatus;
  content?: string;
}

interface DemoCommitSeed {
  message: string;
  author: DemoAuthor;
  daysAgo: number;
  hour?: number;
  minute?: number;
  changes: DemoChangeSeed[];
}

interface DemoBranchSeed {
  name: string;
  protected: boolean;
  forkFromOffset: number;
  extraCommits: DemoCommitSeed[];
}

interface DemoRepositorySeed {
  owner: string;
  name: string;
  description: string;
  isPrivate: boolean;
  defaultBranch: string;
  language: string;
  stars: number;
  topics: string[];
  updatedDaysAgo: number;
  commits: DemoCommitSeed[];
  branches: DemoBranchSeed[];
}

interface RepositoryContent {
  branches: RepositoryBranch[];
  filesByRef: Record<string, Record<string, string>>;
  commitsByRef: Record<string, RepositoryCommit[]>;
  topics: string[];
  createdAt: string;
}

const AUTHOR_OCTOCAT: DemoAuthor = { login: 'octocat', name: 'The Octocat' };
const AUTHOR_MONA: DemoAuthor = { login: 'mona', name: 'Mona Lisa' };
const AUTHOR_HUBOT: DemoAuthor = { login: 'hubot', name: 'Hubot' };

const DAY_MS = 24 * 60 * 60 * 1000;

function isoDaysAgo(daysAgo: number, hour = 10, minute = 0): string {
  const date = new Date(Date.now() - daysAgo * DAY_MS);
  date.setUTCHours(hour, minute, 0, 0);
  return date.toISOString();
}

function hashHex(value: string, length = 40): string {
  return createHash('sha1').update(value).digest('hex').slice(0, length);
}

type DiffOp = { type: 'equal' | 'add' | 'del'; text: string };

function splitLines(text: string): string[] {
  if (text.length === 0) return [];
  const normalized = text.endsWith('\n') ? text.slice(0, -1) : text;
  return normalized.split('\n');
}

function diffLines(beforeLines: string[], afterLines: string[]): DiffOp[] {
  const beforeCount = beforeLines.length;
  const afterCount = afterLines.length;
  const table: number[][] = Array.from({ length: beforeCount + 1 }, () => new Array<number>(afterCount + 1).fill(0));
  for (let i = beforeCount - 1; i >= 0; i -= 1) {
    for (let j = afterCount - 1; j >= 0; j -= 1) {
      table[i][j] = beforeLines[i] === afterLines[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const ops: DiffOp[] = [];
  let i = 0;
  let j = 0;
  while (i < beforeCount && j < afterCount) {
    if (beforeLines[i] === afterLines[j]) {
      ops.push({ type: 'equal', text: beforeLines[i] });
      i += 1;
      j += 1;
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      ops.push({ type: 'del', text: beforeLines[i] });
      i += 1;
    } else {
      ops.push({ type: 'add', text: afterLines[j] });
      j += 1;
    }
  }
  while (i < beforeCount) ops.push({ type: 'del', text: beforeLines[i++] });
  while (j < afterCount) ops.push({ type: 'add', text: afterLines[j++] });
  return ops;
}

const PATCH_CONTEXT_LINES = 3;

function buildUnifiedPatch(before: string | undefined, after: string | undefined): { patch: string; additions: number; deletions: number } {
  const beforeLines = before === undefined ? [] : splitLines(before);
  const afterLines = after === undefined ? [] : splitLines(after);
  const ops = diffLines(beforeLines, afterLines);
  const additions = ops.filter((op) => op.type === 'add').length;
  const deletions = ops.filter((op) => op.type === 'del').length;
  if (additions === 0 && deletions === 0) return { patch: '', additions: 0, deletions: 0 };

  const oldLineAt: number[] = [];
  const newLineAt: number[] = [];
  let oldCursor = 1;
  let newCursor = 1;
  for (const op of ops) {
    oldLineAt.push(oldCursor);
    newLineAt.push(newCursor);
    if (op.type !== 'add') oldCursor += 1;
    if (op.type !== 'del') newCursor += 1;
  }

  const changedIndices = ops.map((op, index) => (op.type === 'equal' ? -1 : index)).filter((index) => index >= 0);
  const ranges: Array<[number, number]> = [];
  for (const index of changedIndices) {
    const start = Math.max(0, index - PATCH_CONTEXT_LINES);
    const end = Math.min(ops.length - 1, index + PATCH_CONTEXT_LINES);
    const last = ranges[ranges.length - 1];
    if (last && start <= last[1] + 1) last[1] = Math.max(last[1], end);
    else ranges.push([start, end]);
  }

  const lines: string[] = [];
  for (const [start, end] of ranges) {
    let oldCount = 0;
    let newCount = 0;
    for (let index = start; index <= end; index += 1) {
      if (ops[index].type !== 'add') oldCount += 1;
      if (ops[index].type !== 'del') newCount += 1;
    }
    const oldStart = oldCount === 0 ? Math.max(0, oldLineAt[start] - 1) : oldLineAt[start];
    const newStart = newCount === 0 ? Math.max(0, newLineAt[start] - 1) : newLineAt[start];
    lines.push(`@@ -${oldStart},${oldCount} +${newStart},${newCount} @@`);
    for (let index = start; index <= end; index += 1) {
      const op = ops[index];
      const prefix = op.type === 'equal' ? ' ' : op.type === 'add' ? '+' : '-';
      lines.push(`${prefix}${op.text}`);
    }
  }
  return { patch: lines.join('\n'), additions, deletions };
}

const HELLO_WORLD_README_INITIAL = `# Hello World

A small TypeScript starter that greets the world.

## Quick start

\`\`\`bash
npm install
npm run dev
\`\`\`
`;

const HELLO_WORLD_README_FINAL = `# Hello World

A small TypeScript starter that greets the world and demonstrates the reconstructed repository browser.

## Quick start

\`\`\`bash
npm install
npm run dev
\`\`\`

## Project layout

- \`src/index.ts\` — command entry point
- \`src/greeting.ts\` — greeting helpers
- \`tests/greeting.test.ts\` — unit tests
- \`docs/architecture.md\` — design notes

## Examples

\`\`\`ts
import { greet } from './src/greeting';

console.log(greet('Copilot', { greeting: 'Welcome' }));
\`\`\`

## License

MIT
`;

const ARCHITECTURE_DOC = `# Architecture

The starter is split into three focused modules.

## Modules

1. \`src/greeting.ts\` builds greeting strings and stays free of I/O.
2. \`src/index.ts\` reads command line arguments and prints results.
3. \`tests/greeting.test.ts\` covers the public greeting helpers.

## Data flow

Arguments flow from \`index.ts\` into \`greeting.ts\`; the returned strings are printed to stdout.
`;

const ARCHITECTURE_DOC_WITH_TESTING = `${ARCHITECTURE_DOC}
## Testing

Run \`npm test\` to execute the Vitest suite. Every exported helper in \`greeting.ts\` has a matching test case.
`;

const HELLO_WORLD_GREETING = `export interface GreetingOptions {
  greeting?: string;
  excited?: boolean;
}

export function greet(name: string, options: GreetingOptions = {}): string {
  const greeting = options.greeting ?? 'Hello';
  const message = \`\${greeting}, \${name}!\`;
  return options.excited ? \`\${message}!\` : message;
}

export function greetAll(names: string[], options: GreetingOptions = {}): string[] {
  return names.map((name) => greet(name, options));
}
`;

const HELLO_WORLD_INDEX = `import { greet, greetAll } from './greeting';

const target = process.argv[2] ?? 'world';

console.log(greet(target, { excited: true }));
console.log(greetAll(['Copilot', 'Desktop']).join('\\n'));
`;

const HELLO_WORLD_TEST = `import { describe, expect, it } from 'vitest';
import { greet, greetAll } from '../src/greeting';

describe('greet', () => {
  it('greets by name', () => {
    expect(greet('world')).toBe('Hello, world!');
  });

  it('supports a custom greeting', () => {
    expect(greet('Copilot', { greeting: 'Hi' })).toBe('Hi, Copilot!');
  });

  it('greets a list of names', () => {
    expect(greetAll(['a', 'b'])).toEqual(['Hello, a!', 'Hello, b!']);
  });
});
`;

const HELLO_WORLD_PACKAGE_JSON = `{
  "name": "hello-world",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "tsx src/index.ts",
    "test": "vitest run"
  }
}
`;

const HELLO_WORLD_TSCONFIG = `{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "noEmit": true
  },
  "include": ["src", "tests"]
}
`;

const HELLO_WORLD_GITIGNORE = `node_modules
dist
.DS_Store
`;

const HELLO_WORLD_LICENSE = `MIT License

Copyright (c) 2026 The Octocat

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction.
`;

const SPOON_KNIFE_README = `# Spoon-Knife

A tiny landing page used to practise HTML and CSS changes.

## Structure

- \`index.html\` — page markup
- \`styles.css\` — page styles
- \`script.js\` — optional theme toggle
`;

const SPOON_KNIFE_HTML_V1 = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Spoon Knife</title>
    <link rel="stylesheet" href="styles.css" />
  </head>
  <body>
    <main>
      <h1>Spoon Knife</h1>
      <p>A small static page.</p>
    </main>
  </body>
</html>
`;

const SPOON_KNIFE_HTML_V2 = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Spoon Knife</title>
    <link rel="stylesheet" href="styles.css" />
  </head>
  <body>
    <main>
      <h1>Spoon Knife</h1>
      <p>A small static page.</p>
      <button id="theme-toggle" type="button">Toggle theme</button>
    </main>
    <script src="script.js"></script>
  </body>
</html>
`;

const SPOON_KNIFE_CSS_V1 = `body {
  margin: 0;
  font-family: system-ui, sans-serif;
  color: #1f2328;
  background: #ffffff;
}

main {
  max-width: 640px;
  margin: 64px auto;
  padding: 0 24px;
}
`;

const SPOON_KNIFE_CSS_V2 = `body {
  margin: 0;
  font-family: system-ui, sans-serif;
  color: #1f2328;
  background: #ffffff;
}

body.is-dark {
  color: #e6edf3;
  background: #0d1117;
}

main {
  max-width: 640px;
  margin: 64px auto;
  padding: 0 24px;
}

button {
  padding: 8px 16px;
  border-radius: 6px;
  cursor: pointer;
}
`;

const SPOON_KNIFE_SCRIPT = `const button = document.getElementById('theme-toggle');

button?.addEventListener('click', () => {
  document.body.classList.toggle('is-dark');
});
`;

const ONE_TITAN_README = `# 1t-code

An agentic coding workspace that combines chat sessions, cloud projects and software factories.

## Features

- Session-based chats with streaming agent replies
- Workspace management with terminals and diffs
- Repository browser for files, commits and branches

## Getting started

\`\`\`bash
npm install
npm run dev:backend
npm run dev:frontend
\`\`\`
`;

const ONE_TITAN_PACKAGE = `{
  "name": "1t-code",
  "version": "0.4.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "tsx src/cli.ts",
    "test": "vitest run"
  }
}
`;

const ONE_TITAN_CONFIG_V1 = `export interface WorkspaceConfig {
  model: string;
  workspaceRoot: string;
}

export function loadConfig(env: Record<string, string | undefined> = process.env): WorkspaceConfig {
  return {
    model: env.CODING_MODEL ?? 'claude-sonnet-5-5',
    workspaceRoot: env.WORKSPACE_ROOT ?? process.cwd(),
  };
}
`;

const ONE_TITAN_AGENT_V1 = `import { loadConfig } from './config';

export interface AgentReply {
  role: 'assistant';
  text: string;
}

export async function runAgent(prompt: string): Promise<AgentReply> {
  const config = loadConfig();
  return {
    role: 'assistant',
    text: \`[\${config.model}] Running task: \${prompt}\`,
  };
}
`;

const ONE_TITAN_AGENT_V2 = `import { loadConfig } from './config';

export interface AgentReply {
  role: 'assistant';
  text: string;
}

export async function* streamAgent(prompt: string): AsyncGenerator<string> {
  const config = loadConfig();
  const header = \`[\${config.model}] Running task: \${prompt}\`;
  for (const chunk of header.match(/.{1,16}/g) ?? []) {
    yield chunk;
  }
}

export async function runAgent(prompt: string): Promise<AgentReply> {
  let text = '';
  for await (const chunk of streamAgent(prompt)) text += chunk;
  return { role: 'assistant', text };
}
`;

const ONE_TITAN_CLI = `import { runAgent } from './agent';

const prompt = process.argv.slice(2).join(' ') || 'summarise this workspace';

const reply = await runAgent(prompt);
console.log(reply.text);
`;

const ONE_TITAN_GUIDE = `# Usage guide

## Running the CLI

\`\`\`bash
npm run dev -- "explain the agent loop"
\`\`\`

## Configuration

Set \`CODING_MODEL\` to override the default model and \`WORKSPACE_ROOT\` to point at another checkout.
`;

const ONE_TITAN_GITIGNORE = `node_modules
dist
*.log
`;

const DEMO_REPOSITORIES: DemoRepositorySeed[] = [
  {
    owner: 'octocat',
    name: 'hello-world',
    description: 'A small TypeScript starter that greets the world.',
    isPrivate: false,
    defaultBranch: 'main',
    language: 'TypeScript',
    stars: 1284,
    topics: ['typescript', 'starter', 'demo'],
    updatedDaysAgo: 1,
    commits: [
      {
        message: 'Initial commit',
        author: AUTHOR_OCTOCAT,
        daysAgo: 14,
        hour: 9,
        changes: [
          { path: 'README.md', status: 'added', content: HELLO_WORLD_README_INITIAL },
          { path: '.gitignore', status: 'added', content: HELLO_WORLD_GITIGNORE },
          { path: 'LICENSE', status: 'added', content: HELLO_WORLD_LICENSE },
          { path: 'package.json', status: 'added', content: HELLO_WORLD_PACKAGE_JSON },
        ],
      },
      {
        message: 'Add greeting module',
        author: AUTHOR_OCTOCAT,
        daysAgo: 9,
        hour: 11,
        minute: 20,
        changes: [
          { path: 'src/greeting.ts', status: 'added', content: HELLO_WORLD_GREETING },
          { path: 'src/index.ts', status: 'added', content: HELLO_WORLD_INDEX },
        ],
      },
      {
        message: 'Document architecture',
        author: AUTHOR_MONA,
        daysAgo: 6,
        hour: 15,
        changes: [{ path: 'docs/architecture.md', status: 'added', content: ARCHITECTURE_DOC }],
      },
      {
        message: 'Add greeting tests',
        author: AUTHOR_OCTOCAT,
        daysAgo: 3,
        hour: 10,
        minute: 5,
        changes: [{ path: 'tests/greeting.test.ts', status: 'added', content: HELLO_WORLD_TEST }],
      },
      {
        message: 'Polish README and add TypeScript config',
        author: AUTHOR_MONA,
        daysAgo: 1,
        hour: 16,
        minute: 40,
        changes: [
          { path: 'README.md', status: 'modified', content: HELLO_WORLD_README_FINAL },
          { path: 'tsconfig.json', status: 'added', content: HELLO_WORLD_TSCONFIG },
        ],
      },
    ],
    branches: [
      {
        name: 'feature/readme-polish',
        protected: false,
        forkFromOffset: 4,
        extraCommits: [
          {
            message: 'Expand README examples',
            author: AUTHOR_MONA,
            daysAgo: 0,
            hour: 8,
            minute: 30,
            changes: [
              { path: 'README.md', status: 'modified', content: `${HELLO_WORLD_README_FINAL}\n## Contributing\n\nOpen an issue before sending a large pull request.\n` },
              { path: 'docs/examples.md', status: 'added', content: `# Examples\n\n\`\`\`ts\ngreet('world', { excited: true });\n\`\`\`\n` },
            ],
          },
        ],
      },
      {
        name: 'docs/architecture-notes',
        protected: false,
        forkFromOffset: 3,
        extraCommits: [
          {
            message: 'Add architecture testing notes',
            author: AUTHOR_HUBOT,
            daysAgo: 2,
            hour: 13,
            changes: [{ path: 'docs/architecture.md', status: 'modified', content: ARCHITECTURE_DOC_WITH_TESTING }],
          },
        ],
      },
    ],
  },
  {
    owner: 'octocat',
    name: 'Spoon-Knife',
    description: 'A tiny static landing page for practising HTML and CSS.',
    isPrivate: false,
    defaultBranch: 'main',
    language: 'HTML',
    stars: 352,
    topics: ['html', 'css', 'static-site'],
    updatedDaysAgo: 4,
    commits: [
      {
        message: 'Initial commit',
        author: AUTHOR_OCTOCAT,
        daysAgo: 21,
        hour: 12,
        changes: [
          { path: 'README.md', status: 'added', content: SPOON_KNIFE_README },
          { path: 'index.html', status: 'added', content: SPOON_KNIFE_HTML_V1 },
          { path: 'styles.css', status: 'added', content: SPOON_KNIFE_CSS_V1 },
        ],
      },
      {
        message: 'Add theme toggle',
        author: AUTHOR_MONA,
        daysAgo: 11,
        hour: 14,
        changes: [
          { path: 'index.html', status: 'modified', content: SPOON_KNIFE_HTML_V2 },
          { path: 'script.js', status: 'added', content: SPOON_KNIFE_SCRIPT },
        ],
      },
      {
        message: 'Refresh page styles',
        author: AUTHOR_OCTOCAT,
        daysAgo: 4,
        hour: 9,
        minute: 45,
        changes: [{ path: 'styles.css', status: 'modified', content: SPOON_KNIFE_CSS_V2 }],
      },
    ],
    branches: [
      {
        name: 'redesign',
        protected: false,
        forkFromOffset: 3,
        extraCommits: [
          {
            message: 'Start redesign: add hero spacing',
            author: AUTHOR_MONA,
            daysAgo: 1,
            hour: 17,
            changes: [
              {
                path: 'styles.css',
                status: 'modified',
                content: `${SPOON_KNIFE_CSS_V2}\nh1 {\n  letter-spacing: -0.02em;\n  font-size: 2.5rem;\n}\n`,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    owner: '1Titan',
    name: '1t-code',
    description: 'Agentic coding workspace with sessions, cloud projects and software factories.',
    isPrivate: false,
    defaultBranch: 'main',
    language: 'TypeScript',
    stars: 8740,
    topics: ['agent', 'cli', 'typescript', 'copilot'],
    updatedDaysAgo: 0,
    commits: [
      {
        message: 'Initial commit',
        author: AUTHOR_OCTOCAT,
        daysAgo: 30,
        hour: 8,
        changes: [
          { path: 'README.md', status: 'added', content: ONE_TITAN_README },
          { path: 'package.json', status: 'added', content: ONE_TITAN_PACKAGE },
          { path: '.gitignore', status: 'added', content: ONE_TITAN_GITIGNORE },
        ],
      },
      {
        message: 'Add config loader',
        author: AUTHOR_MONA,
        daysAgo: 18,
        hour: 10,
        changes: [{ path: 'src/config.ts', status: 'added', content: ONE_TITAN_CONFIG_V1 }],
      },
      {
        message: 'Add agent runtime and CLI entry',
        author: AUTHOR_OCTOCAT,
        daysAgo: 7,
        hour: 16,
        minute: 10,
        changes: [
          { path: 'src/agent.ts', status: 'added', content: ONE_TITAN_AGENT_V1 },
          { path: 'src/cli.ts', status: 'added', content: ONE_TITAN_CLI },
        ],
      },
      {
        message: 'Document CLI usage',
        author: AUTHOR_HUBOT,
        daysAgo: 2,
        hour: 9,
        minute: 30,
        changes: [{ path: 'docs/guide.md', status: 'added', content: ONE_TITAN_GUIDE }],
      },
    ],
    branches: [
      {
        name: 'feat/streaming',
        protected: false,
        forkFromOffset: 4,
        extraCommits: [
          {
            message: 'Stream agent output in chunks',
            author: AUTHOR_MONA,
            daysAgo: 0,
            hour: 11,
            changes: [{ path: 'src/agent.ts', status: 'modified', content: ONE_TITAN_AGENT_V2 }],
          },
        ],
      },
    ],
  },
];

function findDemoSeed(owner: string, name: string): DemoRepositorySeed | undefined {
  const wanted = repositoryKey(owner, name);
  return DEMO_REPOSITORIES.find((seed) => repositoryKey(seed.owner, seed.name) === wanted);
}

function buildInitialReadme(name: string, description: string, owner: string): string {
  return `# ${name}

${description}

Created by ${owner} in the reconstructed Copilot workspace.
`;
}

function buildGenericSeed(owner: string, name: string, description: string): DemoRepositorySeed {
  const readme = buildInitialReadme(name, description || 'A workspace repository.', owner);
  return {
    owner,
    name,
    description: description || 'A workspace repository.',
    isPrivate: false,
    defaultBranch: 'main',
    language: 'TypeScript',
    stars: 0,
    topics: [],
    updatedDaysAgo: 0,
    commits: [
      {
        message: 'Initial commit',
        author: { login: owner, name: owner },
        daysAgo: 0,
        hour: 12,
        changes: [
          { path: 'README.md', status: 'added', content: readme },
          { path: '.gitignore', status: 'added', content: 'node_modules\ndist\n' },
        ],
      },
      {
        message: 'Add entry point',
        author: { login: owner, name: owner },
        daysAgo: 0,
        hour: 12,
        minute: 5,
        changes: [{ path: 'src/index.ts', status: 'added', content: `export const repositoryName = '${name}';\n` }],
      },
    ],
    branches: [],
  };
}

interface ReplayResult {
  state: Map<string, string>;
  commits: RepositoryCommit[];
}

function replayCommitSeeds(
  owner: string,
  name: string,
  seeds: DemoCommitSeed[],
  initialFiles: Map<string, string>,
  parentSha: string | null,
): ReplayResult {
  const state = new Map(initialFiles);
  const commits: RepositoryCommit[] = [];
  let previousSha = parentSha;

  seeds.forEach((seed, index) => {
    const sha = hashHex(`${owner}/${name}:${seed.message}:${seed.daysAgo}:${seed.hour ?? 10}:${index}`);
    const files: RepositoryCommitFileChange[] = [];
    let additions = 0;
    let deletions = 0;

    for (const change of seed.changes) {
      const beforePath = change.previousPath ?? change.path;
      const before = change.status === 'added' ? undefined : state.get(beforePath);
      const after = change.status === 'deleted' ? undefined : change.content ?? '';
      const diff = buildUnifiedPatch(before, after);
      additions += diff.additions;
      deletions += diff.deletions;
      files.push({
        path: change.path,
        previousPath: change.previousPath,
        status: change.status,
        language: detectRepositoryLanguage(change.path),
        additions: diff.additions,
        deletions: diff.deletions,
        patch: diff.patch,
      });
      if (change.status === 'deleted') state.delete(change.path);
      else {
        if (change.status === 'renamed') state.delete(beforePath);
        state.set(change.path, after ?? '');
      }
    }

    const committedAt = isoDaysAgo(seed.daysAgo, seed.hour ?? 10, seed.minute ?? 0);
    const author: RepositoryCommitAuthor = { login: seed.author.login, name: seed.author.name };
    commits.push({
      sha,
      message: seed.message,
      author,
      committer: author,
      authoredAt: committedAt,
      committedAt,
      parents: previousSha ? [previousSha] : [],
      additions,
      deletions,
      changedFiles: files.length,
      files,
    });
    previousSha = sha;
  });

  return { state, commits };
}

function buildRepositoryContent(seed: DemoRepositorySeed): RepositoryContent {
  const filesByRef: Record<string, Record<string, string>> = {};
  const commitsByRef: Record<string, RepositoryCommit[]> = {};
  const branches: RepositoryBranch[] = [];

  const mainReplay = replayCommitSeeds(seed.owner, seed.name, seed.commits, new Map(), null);
  const mainCommitsNewestFirst = [...mainReplay.commits].reverse();
  filesByRef[seed.defaultBranch] = Object.fromEntries(mainReplay.state);
  commitsByRef[seed.defaultBranch] = mainCommitsNewestFirst;
  branches.push({
    name: seed.defaultBranch,
    isDefault: true,
    protected: true,
    headSha: mainCommitsNewestFirst[0]?.sha ?? hashHex(`${seed.owner}/${seed.name}:empty`),
    updatedAt: mainCommitsNewestFirst[0]?.committedAt ?? isoDaysAgo(seed.updatedDaysAgo),
  });

  for (const branchSeed of seed.branches) {
    const prefixSeeds = seed.commits.slice(0, Math.min(branchSeed.forkFromOffset, seed.commits.length));
    const prefixReplay = replayCommitSeeds(seed.owner, seed.name, prefixSeeds, new Map(), null);
    const parentSha = prefixReplay.commits[prefixReplay.commits.length - 1]?.sha ?? null;
    const extraReplay = replayCommitSeeds(seed.owner, seed.name, branchSeed.extraCommits, prefixReplay.state, parentSha);
    const branchCommits = [...prefixReplay.commits, ...extraReplay.commits].reverse();
    filesByRef[branchSeed.name] = Object.fromEntries(extraReplay.state);
    commitsByRef[branchSeed.name] = branchCommits;
    branches.push({
      name: branchSeed.name,
      isDefault: false,
      protected: branchSeed.protected,
      headSha: branchCommits[0]?.sha ?? parentSha ?? hashHex(`${seed.owner}/${seed.name}:${branchSeed.name}`),
      updatedAt: branchCommits[0]?.committedAt ?? isoDaysAgo(seed.updatedDaysAgo),
    });
  }

  branches.sort((left, right) => {
    if (left.isDefault !== right.isDefault) return left.isDefault ? -1 : 1;
    return left.name.localeCompare(right.name);
  });

  return {
    branches,
    filesByRef,
    commitsByRef,
    topics: seed.topics,
    createdAt: isoDaysAgo(seed.updatedDaysAgo + 30, 8),
  };
}

function repositoryIdFor(owner: string, name: string): string {
  return `repo-${hashHex(repositoryKey(owner, name), 10)}`;
}

function toSummary(row: RepositoryRow): RepositorySummary {
  return {
    id: row.id,
    owner: row.owner,
    name: row.name,
    description: row.description ?? '',
    private: Boolean(row.private),
    defaultBranch: row.default_branch || 'main',
    language: row.language || 'Text',
    stars: row.stars ?? 0,
    updatedAt: row.updated_at ?? new Date().toISOString(),
  };
}

export function registerCommands(registry: CommandRegistry, deps: unknown): void {
  const { db } = deps as RepositoryCommandDeps;
  const contentByRepo = new Map<string, RepositoryContent>();

  function findRow(owner: string, name: string): RepositoryRow | undefined {
    return db
      .prepare('SELECT * FROM repositories WHERE lower(owner) = lower(?) AND lower(name) = lower(?) LIMIT 1')
      .get(owner, name) as RepositoryRow | undefined;
  }

  function insertRow(seed: DemoRepositorySeed, privateFlag: boolean, updatedAt: string): RepositoryRow {
    const row: RepositoryRow = {
      id: repositoryIdFor(seed.owner, seed.name),
      owner: seed.owner,
      name: seed.name,
      description: seed.description,
      private: privateFlag ? 1 : 0,
      default_branch: seed.defaultBranch,
      language: seed.language,
      stars: seed.stars,
      updated_at: updatedAt,
    };
    db.prepare(
      'INSERT INTO repositories (id, owner, name, description, private, default_branch, language, stars, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(row.id, row.owner, row.name, row.description, row.private, row.default_branch, row.language, row.stars, row.updated_at);
    return row;
  }

  function ensureDemoRepositories(): void {
    for (const seed of DEMO_REPOSITORIES) {
      if (!findRow(seed.owner, seed.name)) {
        insertRow(seed, seed.isPrivate, isoDaysAgo(seed.updatedDaysAgo, 16));
      }
    }
  }

  function ensureContent(row: RepositoryRow): RepositoryContent {
    const key = repositoryKey(row.owner, row.name);
    const cached = contentByRepo.get(key);
    if (cached) return cached;
    const seed = findDemoSeed(row.owner, row.name) ?? buildGenericSeed(row.owner, row.name, row.description ?? '');
    const content = buildRepositoryContent(seed);
    contentByRepo.set(key, content);
    return content;
  }

  function requireRow(owner: string, name: string): RepositoryRow {
    const row = findRow(owner, name);
    if (!row) throw new RpcError('NOT_FOUND', `Repository not found: ${owner}/${name}`);
    return row;
  }

  function requireString(value: unknown, field: string): string {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new RpcError('BAD_REQUEST', `Missing required field: ${field}`);
    }
    return value.trim();
  }

  function resolveBranch(content: RepositoryContent, ref: string | undefined, row: RepositoryRow): RepositoryBranch {
    const branchName = ref && ref.trim().length > 0 ? ref.trim() : row.default_branch || 'main';
    const branch = content.branches.find((item) => item.name === branchName);
    if (!branch) throw new RpcError('NOT_FOUND', `Branch not found: ${branchName}`);
    return branch;
  }

  function toDetail(row: RepositoryRow, content: RepositoryContent): RepositoryDetail {
    const countRows = (table: string, stateColumn?: string): number => {
      try {
        const query = stateColumn
          ? `SELECT COUNT(*) AS n FROM ${table} WHERE repo_id = ? AND ${stateColumn} = 'open'`
          : `SELECT COUNT(*) AS n FROM ${table} WHERE repo_id = ?`;
        const result = db.prepare(query).get(row.id) as { n: number } | undefined;
        return result?.n ?? 0;
      } catch {
        return 0;
      }
    };
    const summary = toSummary(row);
    return {
      ...summary,
      visibility: summary.private ? 'private' : 'public',
      fullName: `${summary.owner}/${summary.name}`,
      watchers: summary.stars + 12,
      openIssues: countRows('issues', 'state'),
      openPullRequests: countRows('pull_requests', 'state'),
      topics: content.topics,
      createdAt: content.createdAt,
    };
  }

  ensureDemoRepositories();

  registry.register(REPOSITORY_RPC.list, () => {
    ensureDemoRepositories();
    const rows = db.prepare('SELECT * FROM repositories ORDER BY updated_at DESC, lower(owner), lower(name)').all() as unknown as RepositoryRow[];
    return rows.map(toSummary);
  });

  registry.register(REPOSITORY_RPC.get, (params: RepositoryRefParams) => {
    const owner = requireString(params?.owner, 'owner');
    const name = requireString(params?.name, 'name');
    const row = requireRow(owner, name);
    return toDetail(row, ensureContent(row));
  });

  registry.register(REPOSITORY_RPC.branches, (params: RepositoryRefParams): RepositoryBranch[] => {
    const owner = requireString(params?.owner, 'owner');
    const name = requireString(params?.name, 'name');
    const row = requireRow(owner, name);
    return ensureContent(row).branches;
  });

  registry.register(REPOSITORY_RPC.tree, (params: RepositoryRefParams): RepositoryTree => {
    const owner = requireString(params?.owner, 'owner');
    const name = requireString(params?.name, 'name');
    const row = requireRow(owner, name);
    const content = ensureContent(row);
    const branch = resolveBranch(content, params?.ref, row);
    const files = content.filesByRef[branch.name] ?? {};
    return {
      owner: row.owner,
      name: row.name,
      ref: branch.name,
      defaultBranch: row.default_branch || 'main',
      truncated: false,
      totalFiles: Object.keys(files).length,
      entries: buildRepositoryTreeNodes(files),
    };
  });

  registry.register(REPOSITORY_RPC.file, (params: RepositoryFileParams): RepositoryFile => {
    const owner = requireString(params?.owner, 'owner');
    const name = requireString(params?.name, 'name');
    const rawPath = requireString(params?.path, 'path');
    const path = rawPath.replace(/^\/+|\/+$/g, '');
    const row = requireRow(owner, name);
    const content = ensureContent(row);
    const branch = resolveBranch(content, params?.ref, row);
    const files = content.filesByRef[branch.name] ?? {};
    if (!(path in files)) throw new RpcError('NOT_FOUND', `File not found: ${path} in ${owner}/${name}@${branch.name}`);
    const fileContent = files[path];
    return {
      owner: row.owner,
      name: row.name,
      ref: branch.name,
      path,
      language: detectRepositoryLanguage(path),
      size: Buffer.byteLength(fileContent, 'utf8'),
      isBinary: isBinaryRepositoryPath(path),
      content: fileContent,
    };
  });

  registry.register(REPOSITORY_RPC.commits, (params: RepositoryCommitsParams): RepositoryCommitsResult => {
    const owner = requireString(params?.owner, 'owner');
    const name = requireString(params?.name, 'name');
    const row = requireRow(owner, name);
    const content = ensureContent(row);
    const branch = resolveBranch(content, params?.ref, row);
    const all = content.commitsByRef[branch.name] ?? [];
    const requested = typeof params?.limit === 'number' && Number.isFinite(params.limit) ? Math.floor(params.limit) : 20;
    const limit = Math.min(Math.max(requested, 1), 100);
    return {
      owner: row.owner,
      name: row.name,
      ref: branch.name,
      total: all.length,
      hasMore: all.length > limit,
      commits: all.slice(0, limit).map((commit) => ({ ...commit, files: undefined })),
    };
  });

  registry.register(REPOSITORY_RPC.commit, (params: RepositoryCommitParams): RepositoryCommit => {
    const owner = requireString(params?.owner, 'owner');
    const name = requireString(params?.name, 'name');
    const sha = requireString(params?.sha, 'sha').toLowerCase();
    const row = requireRow(owner, name);
    const content = ensureContent(row);
    const branches = params?.ref?.trim()
      ? content.branches.filter((branch) => branch.name === params.ref!.trim())
      : content.branches;
    for (const branch of branches) {
      const match = (content.commitsByRef[branch.name] ?? []).find(
        (commit) => commit.sha === sha || (sha.length >= 4 && commit.sha.startsWith(sha)),
      );
      if (match) return match;
    }
    throw new RpcError('NOT_FOUND', `Commit not found: ${sha} in ${owner}/${name}`);
  });

  registry.register(REPOSITORY_RPC.create, (params: CreateRepositoryInput, ctx) => {
    const rawName = requireString(params?.name, 'name');
    if (!/^[A-Za-z0-9._-]{1,100}$/.test(rawName)) {
      throw new RpcError('BAD_REQUEST', 'Repository name may only contain letters, numbers, dots, dashes and underscores');
    }
    const accountRow = db.prepare('SELECT login FROM accounts WHERE is_default = 1 LIMIT 1').get() as { login?: string } | undefined;
    const owner = accountRow?.login || 'octocat';
    if (findRow(owner, rawName)) {
      throw new RpcError('CONFLICT', `Repository already exists: ${owner}/${rawName}`);
    }
    const description = typeof params?.description === 'string' ? params.description.trim() : '';
    const isPrivate = Boolean(params?.private);
    const seed = buildGenericSeed(owner, rawName, description);
    seed.isPrivate = isPrivate;
    const updatedAt = new Date().toISOString();
    const row = insertRow(seed, isPrivate, updatedAt);
    contentByRepo.set(repositoryKey(row.owner, row.name), buildRepositoryContent(seed));
    ctx.broadcast('repos.changed', { owner: row.owner, name: row.name, action: 'created' });
    return toDetail(row, ensureContent(row));
  });

  registry.register(REPOSITORY_RPC.add, (params: AddRepositoryInput, ctx) => {
    const owner = requireString(params?.owner, 'owner');
    const name = requireString(params?.name, 'name');
    if (!/^[A-Za-z0-9._-]+$/.test(owner) || !/^[A-Za-z0-9._-]+$/.test(name)) {
      throw new RpcError('BAD_REQUEST', 'Invalid repository identifier');
    }
    const existing = findRow(owner, name);
    if (existing) return toDetail(existing, ensureContent(existing));
    const demoSeed = findDemoSeed(owner, name);
    const seed = demoSeed ?? buildGenericSeed(owner, name, '');
    const updatedAt = new Date().toISOString();
    const row = insertRow(seed, seed.isPrivate, updatedAt);
    contentByRepo.set(repositoryKey(row.owner, row.name), buildRepositoryContent(seed));
    ctx.broadcast('repos.changed', { owner: row.owner, name: row.name, action: 'added' });
    return toDetail(row, ensureContent(row));
  });

  registry.register(REPOSITORY_RPC.search, (params: RepositorySearchParams): RepositorySearchHit[] => {
    const query = (params?.query ?? '').trim().toLowerCase();
    const scopeOwner = params?.owner?.trim().toLowerCase();
    const scopeName = params?.name?.trim().toLowerCase();
    const requested = typeof params?.limit === 'number' && Number.isFinite(params.limit) ? Math.floor(params.limit) : 50;
    const limit = Math.min(Math.max(requested, 1), 200);
    const hits: RepositorySearchHit[] = [];
    if (!query) return hits;

    const rows = db.prepare('SELECT * FROM repositories ORDER BY updated_at DESC, lower(owner), lower(name)').all() as unknown as RepositoryRow[];
    for (const row of rows) {
      if (scopeOwner && row.owner.toLowerCase() !== scopeOwner) continue;
      if (scopeName && row.name.toLowerCase() !== scopeName) continue;
      const content = ensureContent(row);
      const ref = row.default_branch || 'main';
      const files = content.filesByRef[ref] ?? {};
      for (const [path, text] of Object.entries(files)) {
        if (hits.length >= limit) break;
        if (path.toLowerCase().includes(query)) {
          hits.push({
            owner: row.owner,
            name: row.name,
            ref,
            path,
            language: detectRepositoryLanguage(path),
            line: 1,
            excerpt: path,
          });
        }
        const lines = text.split('\n');
        let matchesInFile = 0;
        for (let index = 0; index < lines.length && hits.length < limit && matchesInFile < 3; index += 1) {
          const line = lines[index];
          if (line.toLowerCase().includes(query)) {
            const trimmed = line.trim();
            hits.push({
              owner: row.owner,
              name: row.name,
              ref,
              path,
              language: detectRepositoryLanguage(path),
              line: index + 1,
              excerpt: trimmed.length > 200 ? `${trimmed.slice(0, 197)}...` : trimmed,
            });
            matchesInFile += 1;
          }
        }
      }
      if (hits.length >= limit) break;
    }
    return hits;
  });
}
