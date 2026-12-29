import type { DatabaseSync } from 'node:sqlite';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

interface SeedRow {
  [column: string]: string | number | null;
}

function insertIgnore(db: DatabaseSync, table: string, rows: SeedRow[]): void {
  if (rows.length === 0) return;
  const columns = Object.keys(rows[0]);
  const placeholders = columns.map(() => '?').join(', ');
  const statement = db.prepare(
    `INSERT OR IGNORE INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`,
  );
  for (const row of rows) {
    statement.run(...columns.map((column) => row[column] ?? null));
  }
}

/**
 * Seeds the shared base tables (accounts, settings, repositories, workspaces,
 * sessions, canvases, workflows, flags). Feature slices such as pull requests,
 * issues, notifications, extensions, cloud projects and spaces seed their own
 * richer demo rows (with companion tables) when their table is empty, so those
 * tables are deliberately left untouched here.
 */
export function seedDatabase(db: DatabaseSync): void {
  const now = Date.now();
  const at = (offsetMs: number): string => new Date(now - offsetMs).toISOString();

  insertIgnore(db, 'accounts', [
    {
      id: 'acc-1',
      login: 'octocat',
      name: 'The Octocat',
      host: 'github.com',
      avatar_url: '',
      is_default: 1,
      created_at: at(30 * DAY),
    },
  ]);

  const settingEntries: Array<[string, unknown]> = [
    ['general.language', 'en'],
    ['general.autoUpdate', true],
    ['general.telemetry', false],
    ['appearance.theme', 'system'],
    ['appearance.fontSize', 14],
    ['appearance.density', 'comfortable'],
    ['editor.tabSize', 2],
    ['editor.wordWrap', false],
    ['notifications.sound', true],
    ['notifications.desktop', true],
    ['telemetry.enabled', false],
    ['terminal.shell', ''],
    ['terminal.fontSize', 13],
    ['onboarding.completed', true],
  ];
  insertIgnore(
    db,
    'settings',
    settingEntries.map(([key, value]) => ({ key, value: JSON.stringify(value) })),
  );

  insertIgnore(db, 'repositories', [
    {
      id: 'repo-1',
      owner: 'octocat',
      name: 'copilot-desktop',
      description: 'Reconstructed Copilot desktop workspace',
      private: 0,
      default_branch: 'main',
      language: 'TypeScript',
      stars: 128,
      updated_at: at(45 * MINUTE),
    },
    {
      id: 'repo-2',
      owner: 'octocat',
      name: 'hello-world',
      description: 'A small TypeScript starter that greets the world.',
      private: 0,
      default_branch: 'main',
      language: 'TypeScript',
      stars: 1284,
      updated_at: at(3 * HOUR),
    },
  ]);

  insertIgnore(db, 'workspaces', [
    {
      id: 'ws-1',
      repo_id: 'repo-1',
      name: 'copilot-desktop',
      branch: 'main',
      path: '/workspaces/copilot-desktop',
      status: 'ready',
      layout: JSON.stringify({ version: 1, rightPanel: { open: false, widthPercent: 38 } }),
      created_at: at(2 * DAY),
    },
    {
      id: 'ws-2',
      repo_id: 'repo-1',
      name: 'copilot-desktop / streaming-diff',
      branch: 'feature/streaming-diff',
      path: '/workspaces/copilot-desktop-streaming-diff',
      status: 'ready',
      layout: JSON.stringify({ version: 1, rightPanel: { open: true, widthPercent: 38 } }),
      created_at: at(8 * HOUR),
    },
  ]);

  insertIgnore(db, 'terminals', [
    {
      id: 'term-1',
      workspace_id: 'ws-1',
      cwd: '/workspaces/copilot-desktop',
      cols: 80,
      rows: 24,
      created_at: at(2 * DAY),
    },
  ]);

  insertIgnore(db, 'sessions', [
    {
      id: 'sess-1',
      title: 'Explain the project structure',
      model: 'gpt-5',
      status: 'completed',
      workspace_id: 'ws-1',
      repo_id: 'repo-1',
      created_at: at(3 * HOUR),
      updated_at: at(2 * HOUR),
    },
    {
      id: 'sess-2',
      title: 'Add streaming diff viewer for pull requests',
      model: 'claude-sonnet-4.5',
      status: 'idle',
      workspace_id: 'ws-2',
      repo_id: 'repo-1',
      created_at: at(90 * MINUTE),
      updated_at: at(25 * MINUTE),
    },
    {
      id: 'sess-3',
      title: 'Draft release notes for v0.2',
      model: 'gpt-5-mini',
      status: 'paused',
      workspace_id: null,
      repo_id: 'repo-2',
      created_at: at(5 * HOUR),
      updated_at: at(4 * HOUR),
    },
  ]);

  insertIgnore(db, 'messages', [
    {
      id: 'msg-1',
      session_id: 'sess-1',
      role: 'user',
      content: 'Explain the project structure and where sessions are stored.',
      kind: 'text',
      tool_name: null,
      created_at: at(3 * HOUR),
    },
    {
      id: 'msg-2',
      session_id: 'sess-1',
      role: 'tool',
      content: '{"path":"backend/src/db.ts","matches":["sessions","messages"]}',
      kind: 'tool-call',
      tool_name: 'search_repo',
      created_at: at(3 * HOUR - 20_000),
    },
    {
      id: 'msg-3',
      session_id: 'sess-1',
      role: 'assistant',
      content:
        'The backend persists sessions and messages in SQLite. `backend/src/commands/sessions.ts` exposes the RPC surface, while `backend/src/db.ts` owns the schema.',
      kind: 'text',
      tool_name: null,
      created_at: at(3 * HOUR - 45_000),
    },
    {
      id: 'msg-4',
      session_id: 'sess-2',
      role: 'user',
      content: 'Add a streaming diff viewer for pull requests so large patches load in pages.',
      kind: 'text',
      tool_name: null,
      created_at: at(90 * MINUTE),
    },
    {
      id: 'msg-5',
      session_id: 'sess-2',
      role: 'assistant',
      content:
        'Plan: 1) paginate the patch payload, 2) virtualize diff rows with measured heights, 3) keep hunk expansion stable while the next page loads.',
      kind: 'plan',
      tool_name: null,
      created_at: at(85 * MINUTE),
    },
    {
      id: 'msg-6',
      session_id: 'sess-3',
      role: 'user',
      content: 'Summarize the changes since the last release.',
      kind: 'text',
      tool_name: null,
      created_at: at(5 * HOUR),
    },
  ]);

  insertIgnore(db, 'canvases', [
    {
      id: 'canvas-1',
      space_id: null,
      kind: 'document',
      title: 'Architecture notes',
      state: JSON.stringify({
        content: '# Architecture\n\nBackend RPC + SQLite, React frontend, shared protocol.',
        format: 'markdown',
      }),
    },
    {
      id: 'canvas-2',
      space_id: null,
      kind: 'chart',
      title: 'Session activity',
      state: JSON.stringify({
        chart: 'bar',
        series: [
          { label: 'Mon', value: 4 },
          { label: 'Tue', value: 9 },
        ],
      }),
    },
    {
      id: 'canvas-3',
      space_id: null,
      kind: 'browser',
      title: 'Roadmap preview',
      state: JSON.stringify({ url: 'https://github.com/octocat/copilot-desktop' }),
    },
  ]);

  insertIgnore(db, 'workflows', [
    {
      id: 'wf-1',
      name: 'Nightly triage',
      description: 'Labels new issues and assigns an owner every night.',
      trigger: JSON.stringify({ kind: 'daily', hour: 2, minute: 0 }),
      steps: JSON.stringify([
        { id: 'step-1', title: 'List new issues', kind: 'tool', detail: 'Collect issues opened since the last run.', tool: 'issues.list' },
        { id: 'step-2', title: 'Classify issues', kind: 'prompt', detail: 'Ask the agent to label and prioritize each issue.' },
        { id: 'step-3', title: 'Verify labels', kind: 'check', detail: 'Ensure every issue has at least one label.' },
      ]),
      enabled: 1,
      last_run_at: at(15 * MINUTE),
    },
    {
      id: 'wf-2',
      name: 'PR review assistant',
      description: 'Runs a review checklist whenever a pull request opens.',
      trigger: JSON.stringify({ kind: 'repository-event', event: 'pull_request.opened' }),
      steps: JSON.stringify([
        { id: 'step-1', title: 'Load diff', kind: 'tool', detail: 'Fetch the changed files for the pull request.', tool: 'git.diff' },
        { id: 'step-2', title: 'Review changes', kind: 'prompt', detail: 'Review the diff against the repository guidelines.' },
        { id: 'step-3', title: 'Notify author', kind: 'notify', detail: 'Post the review summary to the pull request thread.' },
      ]),
      enabled: 1,
      last_run_at: at(40 * MINUTE),
    },
  ]);

  insertIgnore(db, 'workflow_runs', [
    {
      id: 'run-1',
      workflow_id: 'wf-1',
      status: 'succeeded',
      started_at: at(16 * MINUTE),
      finished_at: at(15 * MINUTE),
      log: JSON.stringify([
        { at: at(16 * MINUTE), level: 'info', stepId: 'step-1', message: 'Listed 1 new issue' },
        { at: at(15.5 * MINUTE), level: 'success', stepId: 'step-2', message: 'Applied labels: bug, sessions' },
        { at: at(15 * MINUTE), level: 'success', stepId: 'step-3', message: 'Assigned octocat' },
      ]),
    },
    {
      id: 'run-2',
      workflow_id: 'wf-2',
      status: 'running',
      started_at: at(2 * MINUTE),
      finished_at: null,
      log: JSON.stringify([
        { at: at(2 * MINUTE), level: 'info', stepId: 'step-1', message: 'Loaded 3 changed files' },
        { at: at(1 * MINUTE), level: 'info', stepId: 'step-2', message: 'Reviewing frontend/src/features/diff/DiffViewer.tsx' },
      ]),
    },
    {
      id: 'run-3',
      workflow_id: 'wf-1',
      status: 'failed',
      started_at: at(1 * DAY),
      finished_at: at(1 * DAY - 40_000),
      log: JSON.stringify([
        { at: at(1 * DAY), level: 'info', stepId: 'step-1', message: 'Listed 3 new issues' },
        { at: at(1 * DAY - 40_000), level: 'error', stepId: 'step-2', message: 'Agent request timed out' },
      ]),
    },
  ]);

  insertIgnore(db, 'flags', [
    { key: 'chat.streaming', value: 'true', rollout: 100 },
    { key: 'canvas.extensions', value: 'true', rollout: 100 },
    { key: 'voice.mode', value: 'true', rollout: 100 },
    { key: 'experiments.v2', value: 'false', rollout: 0 },
  ]);
}
