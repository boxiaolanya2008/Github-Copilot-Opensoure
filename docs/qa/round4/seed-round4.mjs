#!/usr/bin/env node
// Seeds a temporary QA database and workspace for the round-4 conversation visual QA.
// Usage: node docs/qa/round4/seed-round4.mjs <qaDir>
// Only writes inside <qaDir>; never touches the main repository's app.db or .env.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const qaDir = path.resolve(process.argv[2] || path.join(process.env.TEMP || '/tmp', 'r4qa'));
const dbPath = path.join(qaDir, 'qa.db');
const workspaceDir = path.join(qaDir, 'workspace');

fs.rmSync(qaDir, { recursive: true, force: true });
fs.mkdirSync(path.join(workspaceDir, 'src'), { recursive: true });

fs.writeFileSync(
  path.join(workspaceDir, 'README.md'),
  '# r4qa sample workspace\n\nThis folder is seeded by the round-4 visual QA script for the right-panel file preview.\n\n- `src/app.ts` — application entry\n- `src/util.ts` — helpers\n',
);
fs.writeFileSync(
  path.join(workspaceDir, 'src', 'app.ts'),
  `import { greet } from './util';\n\nexport function main(): void {\n  const name = 'r4qa';\n  console.log(greet(name));\n}\n\nmain();\n`,
);
fs.writeFileSync(
  path.join(workspaceDir, 'src', 'util.ts'),
  `export function greet(name: string): string {\n  return \`Hello, \${name}!\`;\n}\n`,
);

const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('CREATE TABLE IF NOT EXISTS records (collection TEXT, id TEXT, data TEXT, updated_at TEXT, PRIMARY KEY (collection, id))');
db.exec('CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT)');

const upsert = db.prepare(
  'INSERT INTO records (collection, id, data, updated_at) VALUES (?,?,?,?) ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at',
);
const put = (collection, id, data) => upsert.run(collection, id, JSON.stringify(data), new Date().toISOString());

const baseTime = Date.parse('2026-12-30T09:00:00.000Z');
const at = (seconds) => new Date(baseTime + seconds * 1000).toISOString();

put('accounts', 'acct_r4_qa', {
  id: 'acct_r4_qa',
  kind: 'github',
  login: 'qa-viewer',
  name: 'QA Viewer',
  avatarUrl: '',
  host: 'github.com',
  token: 'qa-placeholder-token',
  isDefault: true,
  createdAt: at(0),
  updatedAt: at(0),
});

put('workspaces', 'ws_r4_qa', {
  id: 'ws_r4_qa',
  name: 'r4qa',
  path: workspaceDir,
  isGit: false,
  branch: null,
  baseBranch: null,
  remoteUrl: null,
  repositoryFullName: null,
  lastOpenedAt: at(0),
  createdAt: at(0),
  updatedAt: at(0),
  archivedAt: null,
  pinned: false,
  layout: null,
});

function session(id, title, patch = {}) {
  put('sessions', id, {
    id,
    title,
    cwd: workspaceDir,
    createdAt: at(0),
    updatedAt: at(5),
    sessionType: 'general_chat',
    executionLocation: 'local',
    workspaceId: 'ws_r4_qa',
    model: 'claude-sonnet-4.5',
    modelId: 'claude-sonnet-4.5',
    status: 'completed',
    isRunning: false,
    isLoading: false,
    hasUnread: false,
    pinned: false,
    archivedAt: null,
    currentMode: 'interactive',
    ...patch,
  });
}

const demoMessages = [
  {
    id: 'm01',
    role: 'system',
    kind: 'model_change',
    content: 'Model changed from Claude Sonnet 4.5 to Claude Opus 5.5',
    createdAt: at(1),
  },
  {
    id: 'm02',
    role: 'user',
    content: 'Please review this repository, run the tests, and explain the **key** files in `backend/src`.',
    createdAt: at(2),
  },
  {
    id: 'm03',
    role: 'assistant',
    kind: 'thought',
    content:
      'The user wants a repository review.\nI should check the test suite first, then read the entry point and search for the agent engine.',
    durationMs: 4200,
    status: 'complete',
    createdAt: at(3),
  },
  {
    id: 'm04',
    role: 'tool',
    kind: 'tool_call',
    toolName: 'bash',
    toolCallId: 'call_bash_1',
    arguments: { command: 'npm test', description: 'Run unit tests' },
    result: { ok: true, output: 'Test Files  42 passed (42)\nTests  318 passed (318)' },
    success: true,
    status: 'complete',
    content: JSON.stringify({ command: 'npm test', description: 'Run unit tests' }),
    createdAt: at(4),
  },
  {
    id: 'm05',
    role: 'tool',
    kind: 'tool_call',
    toolName: 'read',
    toolCallId: 'call_read_1',
    arguments: { path: 'backend/src/index.ts' },
    result: { ok: true, output: "import './env';\nexport async function bootstrap() { ... }" },
    success: true,
    status: 'complete',
    content: JSON.stringify({ path: 'backend/src/index.ts' }),
    createdAt: at(5),
  },
  {
    id: 'm06',
    role: 'tool',
    kind: 'tool_call',
    toolName: 'grep',
    toolCallId: 'call_search_1',
    arguments: { pattern: 'createAgentEngine' },
    result: { output: 'backend/src/commands/sessions.ts:295: const engine = createAgentEngine({ db, broadcast })' },
    success: true,
    status: 'complete',
    content: JSON.stringify({ pattern: 'createAgentEngine' }),
    createdAt: at(6),
  },
  {
    id: 'm07',
    role: 'tool',
    kind: 'tool_call',
    toolName: 'write',
    toolCallId: 'call_write_1',
    arguments: { path: 'docs/NOTES.md', content: '# Notes\n' },
    result: { ok: true, output: 'Wrote docs/NOTES.md' },
    success: true,
    status: 'complete',
    content: JSON.stringify({ path: 'docs/NOTES.md', content: '# Notes\n' }),
    createdAt: at(7),
  },
  {
    id: 'm08',
    role: 'tool',
    kind: 'tool_call',
    toolName: 'edit',
    toolCallId: 'call_edit_1',
    arguments: { path: 'frontend/src/App.tsx', old_string: 'const a = 1;', new_string: 'const a = 2;' },
    result: { ok: true, output: 'Applied 1 edit' },
    success: true,
    status: 'complete',
    content: JSON.stringify({ path: 'frontend/src/App.tsx', old_string: 'const a = 1;', new_string: 'const a = 2;' }),
    createdAt: at(8),
  },
  {
    id: 'm09',
    role: 'tool',
    kind: 'tool_call',
    toolName: 'mcp__github__search_issues',
    toolCallId: 'call_mcp_1',
    arguments: { query: 'is:open label:bug' },
    result: { ok: true, output: '3 issues found' },
    success: true,
    status: 'complete',
    content: JSON.stringify({ query: 'is:open label:bug' }),
    createdAt: at(9),
  },
  {
    id: 'm10',
    role: 'tool',
    kind: 'tool_call',
    toolName: 'diff',
    toolCallId: 'call_diff_1',
    arguments: { path: 'frontend/src/App.tsx' },
    result: { ok: true, output: '- const a = 1;\n+ const a = 2;' },
    success: true,
    status: 'complete',
    content: JSON.stringify({ path: 'frontend/src/App.tsx' }),
    createdAt: at(10),
  },
  {
    id: 'm11',
    role: 'tool',
    kind: 'tool_call',
    toolName: 'plan',
    toolCallId: 'call_plan_1',
    arguments: { steps: ['Run tests', 'Review files', 'Report findings'] },
    result: { ok: true, output: '3 steps recorded' },
    success: true,
    status: 'complete',
    content: JSON.stringify({ steps: ['Run tests', 'Review files', 'Report findings'] }),
    createdAt: at(11),
  },
  {
    id: 'm12',
    role: 'tool',
    kind: 'tool_call',
    toolName: 'request_approval',
    toolCallId: 'call_approval_1',
    arguments: { action: 'git push origin main', reason: 'Publish the review notes' },
    result: { ok: true, output: 'Approved' },
    success: true,
    status: 'complete',
    content: JSON.stringify({ action: 'git push origin main' }),
    createdAt: at(12),
  },
  {
    id: 'm13',
    role: 'tool',
    kind: 'tool_call',
    toolName: 'ask_user',
    toolCallId: 'call_question_1',
    arguments: { question: 'Which branch should I target?' },
    result: { ok: true, output: 'main' },
    success: true,
    status: 'complete',
    content: JSON.stringify({ question: 'Which branch should I target?' }),
    createdAt: at(13),
  },
  {
    id: 'm14',
    role: 'tool',
    kind: 'tool_call',
    toolName: 'bash',
    toolCallId: 'call_bash_failed',
    arguments: { command: 'npm run build', description: 'Build frontend' },
    result: { error: "error TS2322: Type 'string' is not assignable to type 'number'." },
    success: false,
    status: 'failed',
    content: JSON.stringify({ command: 'npm run build', description: 'Build frontend' }),
    createdAt: at(14),
  },
  {
    id: 'm15',
    role: 'assistant',
    kind: 'text',
    content:
      '## Summary\n\nI reviewed the repository and ran the test suite.\n\n- **Tests:** 318 passing\n- **Entry point:** `backend/src/index.ts`\n- See [the README](https://example.com/readme) for setup.\n\n```ts\nexport function greet(name: string): string {\n  return `Hello, ${name}!`;\n}\n```\n\nEverything looks consistent.',
    status: 'complete',
    createdAt: at(15),
  },
  {
    id: 'm16',
    role: 'system',
    kind: 'error',
    content: 'Rate limit reached for model claude-opus-5-5. Retry in 30s.',
    status: 'error',
    createdAt: at(16),
  },
  {
    id: 'm17',
    role: 'user',
    content: 'Thanks. Also check the composer.',
    attachments: [
      { type: 'file', name: 'review-notes.pdf', path: 'review-notes.pdf', mime_type: 'application/pdf', size: 2048 },
      { type: 'file', name: 'screenshot.png', path: 'screenshot.png', mime_type: 'image/png', size: 1024 },
    ],
    createdAt: at(17),
  },
  {
    id: 'm18',
    role: 'assistant',
    kind: 'text',
    content: 'Done. The composer is wired to `send_message`.',
    status: 'interrupted',
    createdAt: at(18),
  },
];

for (const message of demoMessages) {
  put('messages', message.id, { sessionId: 'sess_r4_demo', ...message });
}

const streamMessages = [
  {
    id: 's01',
    role: 'user',
    content: 'Run the dev server and wait for it to be ready.',
    createdAt: at(21),
  },
  {
    id: 's02',
    role: 'assistant',
    kind: 'thought',
    content: 'Inspecting the failing test output before starting the dev server.',
    status: 'streaming',
    createdAt: at(22),
  },
  {
    id: 's03',
    role: 'tool',
    kind: 'tool_call',
    toolName: 'bash',
    toolCallId: 'call_stream_1',
    arguments: { command: 'npm run dev', description: 'Start dev server' },
    status: 'running',
    content: JSON.stringify({ command: 'npm run dev', description: 'Start dev server' }),
    createdAt: at(23),
  },
  {
    id: 's04',
    role: 'assistant',
    kind: 'text',
    content: '',
    status: 'streaming',
    createdAt: at(24),
  },
];

for (const message of streamMessages) {
  put('messages', message.id, { sessionId: 'sess_r4_stream', ...message });
}

session('sess_r4_demo', 'R4-26 Conversation QA', { updatedAt: at(18), status: 'completed' });
session('sess_r4_empty', 'R4-26 Empty session', { updatedAt: at(19), status: 'idle' });
session('sess_r4_stream', 'R4-26 Streaming session', { updatedAt: at(24), status: 'working', isRunning: true });

db.close();
console.log(JSON.stringify({ qaDir, dbPath, workspaceDir, sessions: ['sess_r4_demo', 'sess_r4_empty', 'sess_r4_stream'], demoMessages: demoMessages.length }));
