#!/usr/bin/env node
// Seeds a temporary QA database and workspaces for the round-8 visual QA (tool call groups,
// connector line, thought rows, Bash/PowerShell/View/Create cards, footer meta and a mid-stream frame).
// Usage: node docs/qa/round8/seed-round8.mjs <qaDir>
// Only writes inside <qaDir>; never touches the main repository's app.db or .env.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const qaDir = path.resolve(process.argv[2] || path.join(process.env.TEMP || '/tmp', 'r8qa'));
const dbPath = path.join(qaDir, 'qa.db');
const oneDir = path.join(qaDir, '1t-code');

fs.rmSync(qaDir, { recursive: true, force: true });
fs.mkdirSync(path.join(oneDir, 'src'), { recursive: true });
fs.writeFileSync(path.join(oneDir, 'README.md'), '# 1t-code sample workspace\n\nSeeded for the round-8 visual QA.\n');
fs.writeFileSync(path.join(oneDir, 'src', 'app.ts'), "export const app = 'old';\nconst debug = true;\nexport function boot() {\n  return app;\n}\n");

const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('CREATE TABLE IF NOT EXISTS records (collection TEXT, id TEXT, data TEXT, updated_at TEXT, PRIMARY KEY (collection, id))');
db.exec('CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT)');

const upsert = db.prepare(
  'INSERT INTO records (collection, id, data, updated_at) VALUES (?,?,?,?) ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at',
);
const put = (collection, id, data) => upsert.run(collection, id, JSON.stringify(data), new Date().toISOString());

const baseTime = Date.parse('2026-12-30T19:11:00.000Z');
const at = (seconds) => new Date(baseTime + seconds * 1000).toISOString();
const now = Date.now();
const ago = (seconds) => new Date(now - seconds * 1000).toISOString();

put('accounts', 'acct_r8_qa', {
  id: 'acct_r8_qa',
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

put('workspaces', 'ws_r8_1t', {
  id: 'ws_r8_1t',
  name: '1t-code',
  path: oneDir,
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
    cwd: oneDir,
    createdAt: at(0),
    updatedAt: at(5),
    sessionType: 'general_chat',
    executionLocation: 'local',
    workspaceId: 'ws_r8_1t',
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

const oldApp = "export const app = 'old';\nconst debug = true;\n";
const newApp = "export const app = 'new';\nconst debug = false;\nexport const ready = true;\n";
const indexHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Landing</title>
  </head>
  <body>
    <main>
      <h1>Hello</h1>
    </main>
  </body>
</html>
`;
const partialHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Landing</title>
  </head>
  <body>`;

function toolMessage(id, toolName, toolCallId, args, result, startedSec, durationMs, extra = {}) {
  return {
    id,
    role: 'tool',
    kind: 'tool_call',
    toolName,
    toolCallId,
    arguments: args,
    result,
    success: true,
    status: 'complete',
    content: JSON.stringify(args),
    startedAt: at(startedSec),
    completedAt: new Date(baseTime + startedSec * 1000 + durationMs).toISOString(),
    durationMs,
    createdAt: at(startedSec),
    ...extra,
  };
}

const listArg = { path: '.' };
const listResult = { ok: true, output: 'README.md\nsrc/\nindex.html\n' };
const viewResult = {
  ok: true,
  output: "1→export const app = 'old';\n2→const debug = true;\n3→export function boot() {\n4→  return app;\n5→}",
};
const bashResult = { ok: true, output: 'Test Files  3 passed (3)\nTests  24 passed (24)\n' };
const pwshResult = { ok: true, output: 'Mode                 LastWriteTime         Length Name\n----                 -------------         ------ ----\n-a---            12/30/2026  7:10 PM            118 README.md\nd----            12/30/2026  7:10 PM                src\n' };

const groupMessages = [
  {
    id: 'g01',
    role: 'user',
    content: 'Audit the repository, inspect the config, run the tests and create the landing page.',
    createdAt: at(1),
  },
  {
    id: 'g02',
    role: 'assistant',
    kind: 'thought',
    content: 'I should check the workspace layout, inspect the app config, run the test suite, then create index.html.',
    durationMs: 20000,
    status: 'complete',
    startedAt: at(1),
    completedAt: at(21),
    createdAt: at(2),
  },
  toolMessage('g03', 'list_dir', 'call_list_root', listArg, listResult, 22, 410),
  toolMessage('g05', 'view', 'call_view_app', { path: 'src/app.ts' }, viewResult, 24, 520),
  toolMessage(
    'g06',
    'bash',
    'call_bash_test',
    { command: 'npm test -- --run', description: 'Run the test suite' },
    bashResult,
    26,
    781,
  ),
  toolMessage(
    'g07',
    'powershell',
    'call_pwsh_list',
    { command: 'Get-ChildItem -Recurse', description: 'List workspace files' },
    pwshResult,
    28,
    900,
  ),
  toolMessage('g08', 'write', 'call_create_index', { file_path: 'index.html', content: indexHtml }, { ok: true, output: 'Created index.html' }, 30, 1200),
  {
    id: 'g11',
    role: 'assistant',
    kind: 'text',
    content: 'Tests pass and `index.html` is ready.',
    status: 'complete',
    createdAt: at(36),
  },
  toolMessage('g09', 'edit', 'call_edit_app', { file_path: 'src/app.ts', old_string: oldApp, new_string: newApp }, { ok: true, output: 'Edited src/app.ts' }, 37, 640),
  toolMessage('g10', 'view', 'call_view_readme', { path: 'README.md' }, { ok: true, output: '1→# 1t-code sample workspace\n2→\n3→Seeded for the round-8 visual QA.\n' }, 39, 300),
  toolMessage('g04', 'list_dir', 'call_list_src', { path: 'src' }, { ok: true, output: 'app.ts\n' }, 40, 380),
  {
    id: 'g12',
    role: 'assistant',
    kind: 'text',
    content: 'All checks pass and `index.html` is ready.',
    status: 'complete',
    createdAt: at(42),
  },
];
for (const message of groupMessages) put('messages', message.id, { sessionId: 'sess_r8_groups', ...message });
session('sess_r8_groups', 'Round 8 tool cards and groups QA', { updatedAt: at(40) });

const streamingMessages = [
  {
    id: 's01',
    role: 'user',
    content: 'Create the landing page and run the tests.',
    createdAt: ago(25),
  },
  {
    id: 's02',
    role: 'assistant',
    kind: 'thought',
    content: 'Preparing the landing page markup before writing index.html.',
    status: 'streaming',
    startedAt: ago(22),
    createdAt: ago(22),
  },
  {
    id: 's03',
    role: 'tool',
    kind: 'tool_call',
    toolName: 'write',
    toolCallId: 'call_stream_write',
    arguments: { file_path: 'index.html', content: partialHtml },
    content: JSON.stringify({ file_path: 'index.html', content: partialHtml }),
    status: 'running',
    toolPhase: 'running',
    startedAt: ago(12),
    createdAt: ago(12),
  },
  {
    id: 's04',
    role: 'tool',
    kind: 'tool_call',
    toolName: 'bash',
    toolCallId: 'call_stream_bash',
    arguments: { command: 'npm install', description: 'Install dependencies' },
    content: JSON.stringify({ command: 'npm install', description: 'Install dependencies' }),
    output: 'added 12 packages in 2s\n',
    status: 'running',
    toolPhase: 'running',
    startedAt: ago(4),
    createdAt: ago(4),
  },
  {
    id: 's05',
    role: 'assistant',
    kind: 'text',
    content: 'Creating `index.html` with the first section now',
    status: 'streaming',
    startedAt: ago(1),
    createdAt: ago(1),
  },
];
for (const message of streamingMessages) put('messages', message.id, { sessionId: 'sess_r8_streaming', ...message });
session('sess_r8_streaming', 'Round 8 streaming frame QA', {
  status: 'working',
  isRunning: true,
  updatedAt: new Date(now).toISOString(),
});

db.close();
console.log(
  JSON.stringify({
    qaDir,
    dbPath,
    workspace: { id: 'ws_r8_1t', name: '1t-code', path: oneDir },
    sessions: ['sess_r8_groups', 'sess_r8_streaming'],
    groupMessages: groupMessages.length,
    streamingMessages: streamingMessages.length,
  }),
);
