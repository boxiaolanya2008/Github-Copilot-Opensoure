#!/usr/bin/env node
// Seeds a temporary QA database and workspace for the round-5 visual QA (slash menu, tool cards, composer overlap).
// Usage: node docs/qa/round5/seed-round5.mjs <qaDir>
// Only writes inside <qaDir>; never touches the main repository's app.db or .env.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const qaDir = path.resolve(process.argv[2] || path.join(process.env.TEMP || '/tmp', 'r5qa'));
const dbPath = path.join(qaDir, 'qa.db');
const workspaceDir = path.join(qaDir, 'workspace');

fs.rmSync(qaDir, { recursive: true, force: true });
fs.mkdirSync(path.join(workspaceDir, 'src'), { recursive: true });

fs.writeFileSync(path.join(workspaceDir, 'README.md'), '# r5qa sample workspace\n\nSeeded for the round-5 visual QA.\n');
fs.writeFileSync(path.join(workspaceDir, 'src', 'app.ts'), "export const app = 'r5qa';\n");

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

put('accounts', 'acct_r5_qa', {
  id: 'acct_r5_qa',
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

put('workspaces', 'ws_r5_qa', {
  id: 'ws_r5_qa',
  name: 'r5qa',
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
    workspaceId: 'ws_r5_qa',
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

const listing = 'README.md\nsrc/\n';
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

const filler = [];
for (let i = 1; i <= 6; i += 1) {
  filler.push(
    {
      id: `f${String(i).padStart(2, '0')}a`,
      role: 'user',
      content: `Question ${i}: summarize the project layout and note anything unusual.`,
      createdAt: at(-60 + i * 4),
    },
    {
      id: `f${String(i).padStart(2, '0')}b`,
      role: 'assistant',
      kind: 'text',
      content: `Summary ${i}: the workspace holds a README, a source folder, and a few configuration files. Nothing unusual in pass ${i}.`,
      status: 'complete',
      createdAt: at(-59 + i * 4),
    },
  );
}

const toolMessages = [
  ...filler,
  {
    id: 't01',
    role: 'user',
    content: 'Inspect this folder and create a landing page at index.html.',
    createdAt: at(1),
  },
  {
    id: 't02',
    role: 'assistant',
    kind: 'thought',
    content: 'Let me look at the current directory first, then write the landing page.',
    durationMs: 1800,
    status: 'complete',
    createdAt: at(2),
  },
  {
    id: 't03',
    role: 'tool',
    kind: 'tool_call',
    toolName: 'view',
    toolCallId: 'call_view_dot',
    arguments: { path: '.' },
    result: { ok: true, output: listing },
    success: true,
    status: 'complete',
    content: JSON.stringify({ path: '.' }),
    startedAt: at(3),
    completedAt: new Date(baseTime + 3200).toISOString(),
    createdAt: at(3),
  },
  {
    id: 't04',
    role: 'tool',
    kind: 'tool_call',
    toolName: 'list_dir',
    toolCallId: 'call_list_dir',
    arguments: { path: '.' },
    result: { ok: true, output: listing },
    success: true,
    status: 'complete',
    content: JSON.stringify({ path: '.' }),
    startedAt: at(4),
    completedAt: new Date(baseTime + 4200).toISOString(),
    createdAt: at(4),
  },
  {
    id: 't05',
    role: 'tool',
    kind: 'tool_call',
    toolName: 'write',
    toolCallId: 'call_create_index',
    arguments: { file_path: 'index.html', content: indexHtml },
    result: { ok: true, output: 'Created index.html' },
    success: true,
    status: 'complete',
    content: JSON.stringify({ file_path: 'index.html', content: indexHtml }),
    startedAt: at(5),
    completedAt: new Date(baseTime + 5500).toISOString(),
    createdAt: at(5),
  },
  {
    id: 't06',
    role: 'assistant',
    kind: 'text',
    content: 'Created `index.html` with a minimal landing page.',
    status: 'complete',
    createdAt: at(6),
  },
];

for (const message of toolMessages) {
  put('messages', message.id, { sessionId: 'sess_r5_tools', ...message });
}

session('sess_r5_tools', 'R5-19 Tool cards QA', { updatedAt: at(30), status: 'completed' });

db.close();
console.log(JSON.stringify({ qaDir, dbPath, workspaceDir, sessions: ['sess_r5_tools'], toolMessages: toolMessages.length }));
