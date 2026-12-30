#!/usr/bin/env node
// Seeds a temporary QA database and workspaces for the round-6 visual QA (tool card cleanliness, sidebar
// workspace grouping, composer workspace/mode controls, context usage).
// Usage: node docs/qa/round6/seed-round6.mjs <qaDir>
// Only writes inside <qaDir>; never touches the main repository's app.db or .env.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const qaDir = path.resolve(process.argv[2] || path.join(process.env.TEMP || '/tmp', 'r6qa'));
const dbPath = path.join(qaDir, 'qa.db');
const ghDir = path.join(qaDir, 'chinese-ghapp');
const oneDir = path.join(qaDir, '1t-code');

fs.rmSync(qaDir, { recursive: true, force: true });
fs.mkdirSync(path.join(oneDir, 'src'), { recursive: true });
fs.mkdirSync(path.join(ghDir, 'src'), { recursive: true });

fs.writeFileSync(path.join(oneDir, 'README.md'), '# 1t-code sample workspace\n\nSeeded for the round-6 visual QA.\n');
fs.writeFileSync(path.join(oneDir, 'src', 'app.ts'), "export const app = 'old';\nconst debug = true;\n");
fs.writeFileSync(path.join(ghDir, 'README.md'), '# chinese-ghapp sample workspace\n\nSeeded for the round-6 visual QA.\n');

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

put('accounts', 'acct_r6_qa', {
  id: 'acct_r6_qa',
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

function workspace(id, name, dir, offset) {
  put('workspaces', id, {
    id,
    name,
    path: dir,
    isGit: false,
    branch: null,
    baseBranch: null,
    remoteUrl: null,
    repositoryFullName: null,
    lastOpenedAt: at(offset),
    createdAt: at(offset),
    updatedAt: at(offset),
    archivedAt: null,
    pinned: false,
    layout: null,
  });
}

workspace('ws_r6_ghapp', 'chinese-ghapp', ghDir, 0);
workspace('ws_r6_1t', '1t-code', oneDir, 1);

function session(id, title, workspaceId, dir, patch = {}) {
  put('sessions', id, {
    id,
    title,
    cwd: dir,
    createdAt: at(0),
    updatedAt: at(5),
    sessionType: 'general_chat',
    executionLocation: 'local',
    workspaceId,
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

const cardMessages = [
  {
    id: 'c01',
    role: 'user',
    content: 'Create the landing page, tweak the app config, remove the legacy file and run the tests.',
    createdAt: at(1),
  },
  {
    id: 'c02',
    role: 'assistant',
    kind: 'thought',
    content: 'I will create index.html, edit src/app.ts, delete src/old.ts, then run the test suite.',
    durationMs: 1400,
    status: 'complete',
    createdAt: at(2),
  },
  {
    id: 'c03',
    role: 'tool',
    kind: 'tool_call',
    toolName: 'write',
    toolCallId: 'call_create_index',
    arguments: { file_path: 'index.html', content: indexHtml },
    result: { ok: true, output: 'Created index.html' },
    success: true,
    status: 'complete',
    content: JSON.stringify({ file_path: 'index.html', content: indexHtml }),
    startedAt: at(3),
    completedAt: new Date(baseTime + 3500).toISOString(),
    createdAt: at(3),
  },
  {
    id: 'c04',
    role: 'tool',
    kind: 'tool_call',
    toolName: 'edit',
    toolCallId: 'call_edit_app',
    arguments: { file_path: 'src/app.ts', old_string: oldApp, new_string: newApp },
    result: { ok: true, output: 'Edited src/app.ts' },
    success: true,
    status: 'complete',
    content: JSON.stringify({ file_path: 'src/app.ts', old_string: oldApp, new_string: newApp }),
    startedAt: at(4),
    completedAt: new Date(baseTime + 4600).toISOString(),
    createdAt: at(4),
  },
  {
    id: 'c05',
    role: 'tool',
    kind: 'tool_call',
    toolName: 'delete',
    toolCallId: 'call_delete_old',
    arguments: { file_path: 'src/old.ts' },
    result: { ok: true, output: 'Deleted src/old.ts' },
    success: true,
    status: 'complete',
    content: JSON.stringify({ file_path: 'src/old.ts' }),
    startedAt: at(5),
    completedAt: new Date(baseTime + 5200).toISOString(),
    createdAt: at(5),
  },
  {
    id: 'c06',
    role: 'tool',
    kind: 'tool_call',
    toolName: 'bash',
    toolCallId: 'call_bash_test',
    arguments: { command: 'npm test -- --run' },
    result: { ok: true, output: 'Test Files  3 passed (3)\nTests  24 passed (24)' },
    success: true,
    status: 'complete',
    content: JSON.stringify({ command: 'npm test -- --run' }),
    startedAt: at(6),
    completedAt: new Date(baseTime + 7000).toISOString(),
    createdAt: at(6),
  },
  {
    id: 'c07',
    role: 'tool',
    kind: 'tool_call',
    toolName: 'list_dir',
    toolCallId: 'call_list_dir',
    arguments: { path: '.' },
    result: { ok: true, output: 'README.md\nsrc/\nindex.html\n' },
    success: true,
    status: 'complete',
    content: JSON.stringify({ path: '.' }),
    startedAt: at(7),
    completedAt: new Date(baseTime + 7500).toISOString(),
    createdAt: at(7),
  },
  {
    id: 'c08',
    role: 'assistant',
    kind: 'text',
    content: 'Done: created `index.html`, updated `src/app.ts`, deleted `src/old.ts` and all 24 tests pass.',
    status: 'complete',
    createdAt: at(8),
  },
];

for (const message of cardMessages) put('messages', message.id, { sessionId: 'sess_r6_cards', ...message });

session('sess_r6_cards', 'Round 6 tool cards QA', 'ws_r6_1t', oneDir, { updatedAt: at(40), currentMode: 'interactive' });
session('sess_r6_1t_group', 'Refactor sidebar grouping', 'ws_r6_1t', oneDir, { updatedAt: at(35) });
session('sess_r6_gh_1', 'Fix login redirect loop', 'ws_r6_ghapp', ghDir, { updatedAt: at(30), currentMode: 'autopilot' });
session('sess_r6_gh_2', 'Chinese copy review', 'ws_r6_ghapp', ghDir, { updatedAt: at(25) });

db.close();
console.log(
  JSON.stringify({
    qaDir,
    dbPath,
    workspaces: [
      { id: 'ws_r6_ghapp', name: 'chinese-ghapp', path: ghDir },
      { id: 'ws_r6_1t', name: '1t-code', path: oneDir },
    ],
    sessions: ['sess_r6_cards', 'sess_r6_1t_group', 'sess_r6_gh_1', 'sess_r6_gh_2'],
    cardMessages: cardMessages.length,
  }),
);
