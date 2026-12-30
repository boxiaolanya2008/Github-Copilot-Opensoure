#!/usr/bin/env node
// Seeds temporary QA databases for the round-9 final visual check:
//   qa.db            one GitHub account, one workspace, a rich conversation session,
//                    a long session for the wheel-scroll check and a local model provider
//                    whose baseUrl points at the capture script's mock LLM server (port 7991).
//   qa-noaccount.db  same workspace/sessions, no account: used to render /sign-in.
// Usage: node docs/qa/round9-final/seed-round9.mjs <qaDir>
// Writes only inside <qaDir>; never touches the repository's data/app.db.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const qaDir = path.resolve(process.argv[2] || path.join(process.env.TEMP || '/tmp', 'r9finalqa'));
const oneDir = path.join(qaDir, '1t-code');

fs.rmSync(path.join(oneDir), { recursive: true, force: true });
fs.mkdirSync(path.join(oneDir, 'src', 'features'), { recursive: true });
fs.mkdirSync(path.join(oneDir, 'src', 'styles'), { recursive: true });
fs.mkdirSync(path.join(oneDir, 'assets'), { recursive: true });
fs.writeFileSync(path.join(oneDir, 'README.md'), '# 1t-code sample workspace\n\nSeeded for the round-9 final visual QA.\n');
fs.writeFileSync(path.join(oneDir, 'package.json'), '{\n  "name": "sample-app",\n  "private": true,\n  "scripts": { "test": "vitest run" }\n}\n');
fs.writeFileSync(path.join(oneDir, 'tsconfig.json'), '{\n  "compilerOptions": { "strict": true, "jsx": "react-jsx" }\n}\n');
fs.writeFileSync(path.join(oneDir, 'src', 'app.ts'), "export const app = 'old';\nconst debug = true;\nexport function boot() {\n  return app;\n}\n");
fs.writeFileSync(path.join(oneDir, 'src', 'features', 'parser.ts'), "export function parse(input: string) {\n  return input.trim().split(/\\s+/);\n}\n");
fs.writeFileSync(path.join(oneDir, 'src', 'styles', 'app.css'), ':root {\n  --accent: #0969da;\n}\n');
fs.writeFileSync(path.join(oneDir, 'assets', 'logo.png'), '');

const indexHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Landing</title>
    <link rel="stylesheet" href="./assets/logo.png" />
  </head>
  <body>
    <header class="site-header">
      <nav aria-label="Primary">
        <a href="#features">Features</a>
        <a href="#pricing">Pricing</a>
        <a href="#docs">Docs</a>
      </nav>
    </header>
    <main>
      <section id="hero">
        <h1>Ship faster with one workspace</h1>
        <p>Plan, build and review in a single place.</p>
        <button type="button">Get started</button>
      </section>
      <section id="features">
        <h2>Features</h2>
        <ul>
          <li>Parallel sessions</li>
          <li>Diff review</li>
          <li>Workspaces</li>
        </ul>
      </section>
    </main>
    <footer>
      <p>&copy; 2026 Sample App</p>
    </footer>
  </body>
</html>
`;

// 93 non-empty lines so the Create / diff card shows +93.
const indexLines = indexHtml.split('\n').filter((line) => line.trim().length > 0);
while (indexLines.length < 93) indexLines.push(`  <div class="section-${indexLines.length}" data-slot="${indexLines.length}"></div>`);
const indexContent = indexLines.slice(0, 93).join('\n');

const baseTime = Date.parse('2026-12-30T19:11:00.000Z');
const at = (seconds) => new Date(baseTime + seconds * 1000).toISOString();

function seedDatabase(dbPath, withAccount) {
  fs.rmSync(dbPath, { force: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('CREATE TABLE IF NOT EXISTS records (collection TEXT, id TEXT, data TEXT, updated_at TEXT, PRIMARY KEY (collection, id))');
  db.exec('CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT)');
  const upsert = db.prepare(
    'INSERT INTO records (collection, id, data, updated_at) VALUES (?,?,?,?) ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at',
  );
  const put = (collection, id, data) => upsert.run(collection, id, JSON.stringify(data), new Date().toISOString());

  if (withAccount) {
    put('accounts', 'acct_r9_qa', {
      id: 'acct_r9_qa',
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
  }

  put('model_providers', 'prov_r9_qa', {
    id: 'prov_r9_qa',
    name: 'QA Local',
    kind: 'openai',
    baseUrl: 'http://127.0.0.1:7991/v1',
    apiKey: 'sk-qa-placeholder',
    models: ['gpt-4o-mini', 'gpt-4.1', 'o3-mini', 'gpt-4o'],
    enabled: true,
    createdAt: at(0),
    updatedAt: at(0),
  });

  put('workspaces', 'ws_r9_1t', {
    id: 'ws_r9_1t',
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
      workspaceId: 'ws_r9_1t',
      model: 'gpt-4o-mini',
      modelId: 'gpt-4o-mini',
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

  const oldApp = "export const app = 'old';\nconst debug = true;\n";
  const newApp = "export const app = 'new';\nconst debug = false;\nexport const ready = true;\n";
  const listResult = {
    ok: true,
    output: 'README.md\npackage.json\nsrc/\nsrc/app.ts\nsrc/features/\nsrc/features/parser.ts\nsrc/styles/app.css\nassets/logo.png\ntsconfig.json\n',
  };
  const viewResult = {
    ok: true,
    output: "1→export const app = 'old';\n2→const debug = true;\n3→export function boot() {\n4→  return app;\n5→}",
  };
  const bashResult = { ok: true, output: 'Test Files  3 passed (3)\nTests  24 passed (24)\n' };

  const chatMessages = [
    {
      id: 'c01',
      role: 'user',
      content: 'Audit the repository, inspect the config, run the tests and create the landing page.',
      createdAt: at(1),
    },
    {
      id: 'c02',
      role: 'assistant',
      kind: 'thought',
      content: 'I should check the workspace layout, inspect the app config, run the test suite, then create index.html.',
      durationMs: 20000,
      status: 'complete',
      startedAt: at(1),
      completedAt: at(21),
      createdAt: at(2),
    },
    toolMessage('c03', 'list_dir', 'call_list_root', { path: '.' }, listResult, 22, 410),
    toolMessage('c04', 'view', 'call_view_app', { path: 'src/app.ts' }, viewResult, 24, 520),
    toolMessage('c05', 'bash', 'call_bash_test', { command: 'npm test -- --run', description: 'Run the test suite' }, bashResult, 26, 781),
    toolMessage('c06', 'write', 'call_create_index', { file_path: 'index.html', content: indexContent }, { ok: true, output: 'Created index.html' }, 30, 1200),
    {
      id: 'c07',
      role: 'assistant',
      kind: 'text',
      content: 'The repository uses a small TypeScript app.\nSingle newline stays on its own line.\n\n\n\nSecond paragraph after several blank lines.',
      status: 'complete',
      createdAt: at(36),
    },
    toolMessage('c08', 'edit', 'call_edit_app', { file_path: 'src/app.ts', old_string: oldApp, new_string: newApp }, { ok: true, output: 'Edited src/app.ts' }, 37, 640),
    {
      id: 'c09',
      role: 'assistant',
      kind: 'text',
      content: 'All checks pass and `index.html` is ready.',
      status: 'complete',
      createdAt: at(42),
    },
  ];
  for (const message of chatMessages) put('messages', message.id, { sessionId: 'sess_r9_chat', ...message });
  session('sess_r9_chat', 'Round 9 conversation QA', { updatedAt: at(40) });

  const longMessages = [];
  for (let i = 0; i < 30; i += 1) {
    longMessages.push({
      id: `l${String(i * 2 + 1).padStart(3, '0')}`,
      role: 'user',
      content: `Follow-up question ${i + 1}: what should we change next?`,
      createdAt: at(100 + i * 2),
    });
    longMessages.push({
      id: `l${String(i * 2 + 2).padStart(3, '0')}`,
      role: 'assistant',
      kind: 'text',
      content: `Answer ${i + 1}: keep the change small and verify it with a targeted test.`,
      status: 'complete',
      createdAt: at(101 + i * 2),
    });
  }
  for (const message of longMessages) put('messages', message.id, { sessionId: 'sess_r9_scroll', ...message });
  session('sess_r9_scroll', 'Round 9 long conversation scroll QA', { updatedAt: at(200) });

  db.close();
  return { dbPath, chatMessages: chatMessages.length, longMessages: longMessages.length };
}

fs.mkdirSync(qaDir, { recursive: true });
const main = seedDatabase(path.join(qaDir, 'qa.db'), true);
const auth = seedDatabase(path.join(qaDir, 'qa-noaccount.db'), false);
console.log(
  JSON.stringify({
    qaDir,
    workspace: oneDir,
    main,
    auth,
    sessions: ['sess_r9_chat', 'sess_r9_scroll'],
    provider: 'prov_r9_qa',
  }),
);
