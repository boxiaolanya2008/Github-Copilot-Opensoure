// Builds the isolated demo database + workspace inside os.tmpdir(); never opens the real user DB.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const ACCOUNT_ID = 'acct_promo';
const PROVIDER_ID = 'prov_promo';
const WORKSPACE_ID = 'ws_promo';
const MODEL = 'promo-model';
const ACTIVE_MODEL = `${PROVIDER_ID}::${MODEL}`;

function writeFileRecursive(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, 'utf8');
}

function seedWorkspace(workspaceDir) {
  writeFileRecursive(
    path.join(workspaceDir, 'README.md'),
    '# promo-workspace\n\nDemo workspace used by the promo recording. Edit `src/app.ts` to refactor the API layer.\n',
  );
  writeFileRecursive(
    path.join(workspaceDir, 'package.json'),
    `${JSON.stringify({ name: 'promo-workspace', version: '1.0.0', private: true, scripts: { test: 'vitest run' } }, null, 2)}\n`,
  );
  writeFileRecursive(
    path.join(workspaceDir, 'src', 'app.ts'),
    [
      "import { formatDate } from './utils';",
      '',
      "export const API_BASE = 'https://api.example.com';",
      '',
      'export async function fetchUser(id: string) {',
      '  const res = await fetch(`${API_BASE}/users/${id}`);',
      '  return res.json();',
      '}',
      '',
      'export function greet(name: string) {',
      '  return `Hello, ${name} (${formatDate(new Date())})`;',
      '}',
      '',
    ].join('\n'),
  );
  writeFileRecursive(
    path.join(workspaceDir, 'src', 'utils.ts'),
    [
      'export function formatDate(date: Date): string {',
      '  return date.toISOString().slice(0, 10);',
      '}',
      '',
      'export function clamp(value: number, min: number, max: number): number {',
      '  return Math.min(max, Math.max(min, value));',
      '}',
      '',
    ].join('\n'),
  );
  writeFileRecursive(
    path.join(workspaceDir, 'src', 'styles.css'),
    [':root {', '  --accent: #0969da;', '  --bg: #ffffff;', '}', '', 'body {', '  margin: 0;', '  font-family: system-ui, sans-serif;', '  background: var(--bg);', '}', ''].join('\n'),
  );
}

function seedDatabase(dbPath, { workspaceDir, mockBaseUrl }) {
  const now = new Date();
  const base = now.getTime() - 60 * 60 * 1000;
  const at = (seconds) => new Date(base + seconds * 1000).toISOString();

  const db = new DatabaseSync(dbPath);
  try {
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT)');
    db.exec('CREATE TABLE IF NOT EXISTS records (collection TEXT, id TEXT, data TEXT, updated_at TEXT, PRIMARY KEY (collection, id))');
    db.exec('CREATE INDEX IF NOT EXISTS records_collection_idx ON records (collection)');

    const upsertRecord = db.prepare(
      'INSERT INTO records (collection, id, data, updated_at) VALUES (?,?,?,?) ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at',
    );
    const upsertKv = db.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
    const put = (collection, id, data, updatedAt) => upsertRecord.run(collection, id, JSON.stringify(data), updatedAt);
    const putKv = (key, value) => upsertKv.run(key, JSON.stringify(value));

    put(
      'accounts',
      ACCOUNT_ID,
      {
        id: ACCOUNT_ID,
        kind: 'github',
        login: 'promo-demo',
        name: 'Promo Demo',
        avatarUrl: '',
        host: 'github.com',
        token: 'promo-demo-token',
        isDefault: true,
        createdAt: at(0),
        updatedAt: at(0),
      },
      at(0),
    );
    putKv('auth.last_account_id', ACCOUNT_ID);

    put(
      'model_providers',
      PROVIDER_ID,
      {
        id: PROVIDER_ID,
        name: 'Promo Local',
        kind: 'openai',
        baseUrl: mockBaseUrl,
        apiKey: 'sk-promo-demo',
        models: [MODEL],
        enabled: true,
        createdAt: at(0),
        updatedAt: at(0),
      },
      at(0),
    );
    putKv('active_model', ACTIVE_MODEL);

    put(
      'workspaces',
      WORKSPACE_ID,
      {
        id: WORKSPACE_ID,
        name: 'promo-workspace',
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
      },
      at(0),
    );

    const session = (id, title, updatedSec, preview, messageCount) => ({
      id,
      title,
      cwd: workspaceDir,
      createdAt: at(0),
      updatedAt: at(updatedSec),
      sessionType: 'general_chat',
      executionLocation: 'local',
      workspaceId: WORKSPACE_ID,
      workspaceName: 'promo-workspace',
      workspacePath: workspaceDir,
      accountId: ACCOUNT_ID,
      model: MODEL,
      modelId: MODEL,
      status: 'idle',
      isRunning: false,
      isLoading: false,
      hasUnread: false,
      pinned: false,
      archivedAt: null,
      currentMode: 'interactive',
      lastMessagePreview: preview,
      messageCount,
    });

    const sessions = [
      session('sess_promo_1', '重构 API 层', 120, '已将请求封装到 api.ts，并移除 any。', 2),
      session('sess_promo_2', '修复登录页样式', 60, '窄屏下登录卡片已居中显示。', 2),
    ];
    for (const item of sessions) put('sessions', item.id, item, item.updatedAt);

    const messages = [
      {
        id: 'promo_m1_1',
        sessionId: 'sess_promo_1',
        role: 'user',
        kind: 'text',
        content: '请帮我重构 src/app.ts 的 API 层，并说明改动要点',
        createdAt: at(100),
      },
      {
        id: 'promo_m1_2',
        sessionId: 'sess_promo_1',
        role: 'assistant',
        kind: 'text',
        status: 'complete',
        content: '已将请求封装到 `src/api.ts` 并统一处理错误。\n\n- 抽出 `request` 函数\n- 移除 `any`，补齐类型\n- `fetchUser` 改用新封装',
        createdAt: at(110),
      },
      {
        id: 'promo_m2_1',
        sessionId: 'sess_promo_2',
        role: 'user',
        kind: 'text',
        content: '登录页在窄屏下错位，帮我修一下样式',
        createdAt: at(30),
      },
      {
        id: 'promo_m2_2',
        sessionId: 'sess_promo_2',
        role: 'assistant',
        kind: 'text',
        status: 'complete',
        content: '已调整 `.login-card` 的宽度与居中方式，窄屏下不再溢出。',
        createdAt: at(40),
      },
    ];
    for (const message of messages) put('messages', message.id, message, message.createdAt);
  } finally {
    db.close();
  }
}

export function createDemoEnv({ rootDir, mockBaseUrl } = {}) {
  const stamp = new Date().toISOString().replace(/[-:.TZ]/g, '') + '-' + process.pid;
  const root = rootDir ? path.resolve(rootDir) : path.join(os.tmpdir(), `copilot-promo-${stamp}`);
  fs.rmSync(root, { recursive: true, force: true });

  const dbPath = path.join(root, 'app.db');
  const userdataDir = path.join(root, 'userdata');
  const workspaceDir = path.join(root, 'workspace');
  const logsDir = path.join(root, 'logs');
  const rawDir = path.join(root, 'raw');
  const framesDir = path.join(root, 'frames');
  for (const dir of [root, userdataDir, workspaceDir, logsDir, rawDir, framesDir]) fs.mkdirSync(dir, { recursive: true });

  seedWorkspace(workspaceDir);
  seedDatabase(dbPath, { workspaceDir, mockBaseUrl: mockBaseUrl ?? 'http://127.0.0.1:0/v1' });

  const cleanup = () => {
    try {
      fs.rmSync(root, { recursive: true, force: true });
    } catch {
      // The demo env is disposable; a locked file must not mask the real failure.
    }
  };

  return { root, dbPath, userdataDir, workspaceDir, logsDir, rawDir, framesDir, cleanup };
}

function realDbPaths() {
  const paths = [path.join(repoRoot, 'backend', 'data', 'app.db')];
  if (process.env.APPDATA) paths.push(path.join(process.env.APPDATA, 'copilot-rebuild', 'data', 'app.db'));
  return paths;
}

export function snapshotRealDb() {
  const snapshot = {};
  for (const file of realDbPaths()) {
    try {
      const stat = fs.statSync(file);
      snapshot[file] = { size: stat.size, mtimeMs: stat.mtimeMs };
    } catch {
      snapshot[file] = null;
    }
  }
  return snapshot;
}

export function assertRealDbUnchanged(before) {
  const after = snapshotRealDb();
  const problems = [];
  for (const file of Object.keys(after)) {
    const prev = before?.[file] ?? null;
    const next = after[file];
    if (!prev && !next) continue;
    if (!prev && next) {
      problems.push(`${file}: was absent before, now exists`);
      continue;
    }
    if (prev && !next) {
      problems.push(`${file}: existed before, now missing`);
      continue;
    }
    if (prev.size !== next.size || prev.mtimeMs !== next.mtimeMs) {
      problems.push(`${file}: changed (size ${prev.size}->${next.size}, mtime ${prev.mtimeMs}->${next.mtimeMs})`);
    }
  }
  if (problems.length > 0) throw new Error(`Real user database was modified:\n${problems.join('\n')}`);
}
