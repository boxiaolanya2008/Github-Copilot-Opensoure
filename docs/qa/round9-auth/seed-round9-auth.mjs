#!/usr/bin/env node
// Seeds a temporary QA database and workspace for the round-9 A-domain visual QA.
// Usage: node docs/qa/round9-auth/seed-round9-auth.mjs <qaDir>
// Only writes inside <qaDir>; never touches backend/data/app.db or backend/.env.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const rawArgs = process.argv.slice(2);
const fresh = rawArgs.includes('--fresh');
const positionalArgs = rawArgs.filter((arg) => !arg.startsWith('--'));
const qaDir = path.resolve(positionalArgs[0] || path.join(process.env.TEMP || '/tmp', 'r9authqa'));
const dbPath = path.join(qaDir, 'qa.db');
const workspaceDir = path.join(qaDir, '1t-code');

fs.rmSync(qaDir, { recursive: true, force: true });
fs.mkdirSync(path.join(workspaceDir, 'src'), { recursive: true });
fs.writeFileSync(path.join(workspaceDir, 'README.md'), '# 1t-code sample workspace\n\nSeeded for the round-9 A-domain visual QA.\n');
fs.writeFileSync(path.join(workspaceDir, 'src', 'app.ts'), "export const app = 'ready';\n");

const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('CREATE TABLE IF NOT EXISTS records (collection TEXT, id TEXT, data TEXT, updated_at TEXT, PRIMARY KEY (collection, id))');
db.exec('CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT)');

const upsert = db.prepare(
  'INSERT INTO records (collection, id, data, updated_at) VALUES (?,?,?,?) ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at',
);
const put = (collection, id, data) => upsert.run(collection, id, JSON.stringify(data), new Date().toISOString());

const now = Date.now();
const ago = (seconds) => new Date(now - seconds * 1000).toISOString();

if (!fresh) {
  put('accounts', 'acct_r9_qa', {
    id: 'acct_r9_qa',
    kind: 'github',
    login: 'qa-viewer',
    name: 'QA Viewer',
    avatarUrl: '',
    host: 'github.com',
    token: 'qa-placeholder-token',
    isDefault: true,
    createdAt: ago(3600),
    updatedAt: ago(3600),
  });
}

put('workspaces', 'ws_r9_1t', {
  id: 'ws_r9_1t',
  name: '1t-code',
  path: workspaceDir,
  isGit: false,
  branch: null,
  baseBranch: null,
  remoteUrl: null,
  repositoryFullName: null,
  lastOpenedAt: ago(3600),
  createdAt: ago(3600),
  updatedAt: ago(3600),
  archivedAt: null,
  pinned: false,
  layout: null,
});

const sessionId = 'sess_r9_status';
put('sessions', sessionId, {
  id: sessionId,
  title: 'Round 9 status bar QA',
  cwd: workspaceDir,
  createdAt: ago(40),
  updatedAt: ago(5),
  sessionType: 'general_chat',
  executionLocation: 'local',
  workspaceId: 'ws_r9_1t',
  model: 'claude-sonnet-4.5',
  modelId: 'claude-sonnet-4.5',
  status: 'completed',
  isRunning: false,
  isLoading: false,
  hasUnread: false,
  pinned: false,
  archivedAt: null,
  currentMode: 'interactive',
});

const messages = [
  { id: 'm01', role: 'user', content: 'Inspect the workspace and summarize it.', createdAt: ago(30) },
  { id: 'm02', role: 'assistant', kind: 'text', content: 'The workspace contains `README.md` and `src/app.ts`.', status: 'complete', createdAt: ago(20) },
];
for (const message of messages) put('messages', message.id, { sessionId, ...message });

db.close();
console.log(`seeded ${dbPath}`);
console.log(`workspace ${workspaceDir}`);
