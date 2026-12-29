import type { DatabaseSync } from 'node:sqlite';
import { createBackendSeedRecords } from '../../shared/src/mock/backendRecords';
import { deleteRecord, getRecord, readKv, upsertRecord, writeKv } from './db';

export const SEED_VERSION = 3;
const SEED_VERSION_KEY = 'seed:version';
const APP_STATE_VALUES_KEY = 'app_state:values';

type SeedEntity = { id: string } & Record<string, unknown>;

const ACCOUNT_PRIMARY = 'acc_octocat';
const REPO_DESKTOP = 'repo_octocat_copilot-desktop';
const REPO_DOCS = 'repo_octocat_copilot-docs';
const REPO_AGENTS = 'repo_github_awesome-agents';

const seedData: Record<string, SeedEntity[]> = {
  accounts: [
    {
      id: ACCOUNT_PRIMARY,
      login: 'octocat',
      name: 'The Octocat',
      email: 'octocat@github.com',
      avatarUrl: '/images/avatar-octocat.png',
      accountType: 'individual',
      plan: 'individual',
      isActive: true,
      createdAt: '2026-01-12T09:00:00.000Z',
    },
    {
      id: 'acc_mona',
      login: 'mona',
      name: 'Mona Lisa',
      email: 'mona@github.com',
      avatarUrl: '/images/avatar-mona.png',
      accountType: 'organization',
      organization: 'github',
      plan: 'business',
      isActive: false,
      createdAt: '2026-02-03T10:30:00.000Z',
    },
  ],

  repositories: [
    {
      id: REPO_DESKTOP,
      owner: 'octocat',
      name: 'copilot-desktop',
      fullName: 'octocat/copilot-desktop',
      description: 'GitHub Copilot desktop client',
      defaultBranch: 'main',
      visibility: 'public',
      isPrivate: false,
      language: 'TypeScript',
      stars: 128,
      forks: 12,
      openIssues: 2,
      openPullRequests: 1,
      cloneUrl: 'https://github.com/octocat/copilot-desktop.git',
      htmlUrl: 'https://github.com/octocat/copilot-desktop',
      accountId: ACCOUNT_PRIMARY,
      updatedAt: '2026-12-28T16:20:00.000Z',
    },
    {
      id: REPO_DOCS,
      owner: 'octocat',
      name: 'copilot-docs',
      fullName: 'octocat/copilot-docs',
      description: 'Documentation for the Copilot desktop client',
      defaultBranch: 'main',
      visibility: 'public',
      isPrivate: false,
      language: 'MDX',
      stars: 42,
      forks: 5,
      openIssues: 1,
      openPullRequests: 0,
      cloneUrl: 'https://github.com/octocat/copilot-docs.git',
      htmlUrl: 'https://github.com/octocat/copilot-docs',
      accountId: ACCOUNT_PRIMARY,
      updatedAt: '2026-12-27T11:05:00.000Z',
    },
    {
      id: REPO_AGENTS,
      owner: 'github',
      name: 'awesome-agents',
      fullName: 'github/awesome-agents',
      description: 'A curated list of coding agents and integrations',
      defaultBranch: 'main',
      visibility: 'public',
      isPrivate: false,
      language: 'Python',
      stars: 860,
      forks: 94,
      openIssues: 0,
      openPullRequests: 0,
      cloneUrl: 'https://github.com/github/awesome-agents.git',
      htmlUrl: 'https://github.com/github/awesome-agents',
      accountId: 'acc_mona',
      updatedAt: '2026-12-20T08:45:00.000Z',
    },
  ],

  workspaces: [
    {
      id: 'ws_copilot_desktop',
      name: 'copilot-desktop',
      workspaceType: 'worktree',
      lifecycleStatus: 'ready',
      isInitialized: true,
      displayPath: '/Users/octocat/work/copilot-desktop',
      repositoryId: REPO_DESKTOP,
      repositoryOwner: 'octocat',
      repositoryName: 'copilot-desktop',
      repositoryFullName: 'octocat/copilot-desktop',
      baseBranch: 'main',
      branch: 'feat/ws-transport',
      parentWorkspaceId: null,
      sessionId: 'sess_001',
      projectId: 'proj_desktop',
      hostId: 'local',
      executionLocation: 'local',
      createdAt: '2026-12-28T09:10:00.000Z',
      updatedAt: '2026-12-28T16:20:00.000Z',
      archivedAt: null,
      pinned: true,
      unread: false,
      needsInput: false,
      worktreeMissing: false,
      agentMergeEnabled: false,
      pullRequest: {
        number: 12,
        title: 'Restore flat WebSocket envelope',
        url: 'https://github.com/octocat/copilot-desktop/pull/12',
        state: 'open',
        provider: 'github',
        repositoryFullName: 'octocat/copilot-desktop',
        checksStatus: 'success',
        insertions: 186,
        deletions: 42,
        filesChanged: 3,
      },
      statusText: 'Ready',
    },
    {
      id: 'ws_copilot_docs',
      name: 'copilot-docs',
      workspaceType: 'folder',
      lifecycleStatus: 'ready',
      isInitialized: true,
      displayPath: '/Users/octocat/work/copilot-docs',
      repositoryId: REPO_DOCS,
      repositoryOwner: 'octocat',
      repositoryName: 'copilot-docs',
      repositoryFullName: 'octocat/copilot-docs',
      baseBranch: 'main',
      branch: 'main',
      parentWorkspaceId: null,
      sessionId: 'sess_003',
      projectId: 'proj_desktop',
      hostId: 'local',
      executionLocation: 'local',
      createdAt: '2026-12-27T10:00:00.000Z',
      updatedAt: '2026-12-27T11:05:00.000Z',
      archivedAt: null,
      pinned: false,
      unread: false,
      needsInput: false,
      worktreeMissing: false,
      agentMergeEnabled: false,
      pullRequest: null,
      statusText: 'Ready',
    },
    {
      id: 'ws_awesome_agents',
      name: 'awesome-agents',
      workspaceType: 'worktree',
      lifecycleStatus: 'ready',
      isInitialized: true,
      displayPath: '/Users/octocat/work/awesome-agents',
      repositoryId: REPO_AGENTS,
      repositoryOwner: 'github',
      repositoryName: 'awesome-agents',
      repositoryFullName: 'github/awesome-agents',
      baseBranch: 'main',
      branch: 'docs/add-desktop-entry',
      parentWorkspaceId: null,
      sessionId: 'sess_004',
      projectId: 'proj_agents',
      hostId: 'local',
      executionLocation: 'local',
      createdAt: '2026-12-20T08:50:00.000Z',
      updatedAt: '2026-12-20T09:15:00.000Z',
      archivedAt: null,
      pinned: false,
      unread: false,
      needsInput: false,
      worktreeMissing: false,
      agentMergeEnabled: false,
      pullRequest: null,
      statusText: 'Ready',
    },
  ],

  sessions: [
    {
      id: 'sess_001',
      title: 'Restore flat WebSocket envelope',
      workspaceId: 'ws_copilot_desktop',
      repositoryId: REPO_DESKTOP,
      accountId: ACCOUNT_PRIMARY,
      model: 'claude-sonnet-4.5',
      status: 'idle',
      executionLocation: 'local',
      archived: false,
      pinned: true,
      unread: false,
      messageCount: 3,
      lastMessagePreview: 'The server now replies with request_id and data.',
      createdAt: '2026-12-28T09:12:00.000Z',
      updatedAt: '2026-12-28T16:20:00.000Z',
    },
    {
      id: 'sess_002',
      title: 'Add workspace activity summary',
      workspaceId: 'ws_copilot_desktop',
      repositoryId: REPO_DESKTOP,
      accountId: ACCOUNT_PRIMARY,
      model: 'gpt-5',
      status: 'idle',
      executionLocation: 'local',
      archived: false,
      pinned: false,
      unread: true,
      messageCount: 2,
      lastMessagePreview: 'I drafted a summary panel for changed files.',
      createdAt: '2026-12-28T13:02:00.000Z',
      updatedAt: '2026-12-28T13:40:00.000Z',
    },
    {
      id: 'sess_003',
      title: 'Document sync protocol',
      workspaceId: 'ws_copilot_docs',
      repositoryId: REPO_DOCS,
      accountId: ACCOUNT_PRIMARY,
      model: 'claude-sonnet-4.5',
      status: 'completed',
      executionLocation: 'local',
      archived: false,
      pinned: false,
      unread: false,
      messageCount: 2,
      lastMessagePreview: 'Updated docs/sync.md with the reconnect backoff.',
      createdAt: '2026-12-27T10:15:00.000Z',
      updatedAt: '2026-12-27T11:05:00.000Z',
    },
    {
      id: 'sess_004',
      title: 'Review agent registry entry',
      workspaceId: 'ws_awesome_agents',
      repositoryId: REPO_AGENTS,
      accountId: 'acc_mona',
      model: 'gpt-5-mini',
      status: 'idle',
      executionLocation: 'cloud',
      archived: false,
      pinned: false,
      unread: false,
      messageCount: 1,
      lastMessagePreview: 'Added the desktop client to the list.',
      createdAt: '2026-12-20T08:52:00.000Z',
      updatedAt: '2026-12-20T09:15:00.000Z',
    },
  ],

  session_messages: [
    {
      id: 'msg_001',
      sessionId: 'sess_001',
      role: 'user',
      content: 'The WebSocket responses no longer include request_id. Restore the original flat envelope.',
      createdAt: '2026-12-28T09:12:10.000Z',
    },
    {
      id: 'msg_002',
      sessionId: 'sess_001',
      role: 'assistant',
      content: 'I will update the transport so successes return { request_id, data } and failures return { request_id, error, error_code, data: null }.',
      createdAt: '2026-12-28T09:12:40.000Z',
    },
    {
      id: 'msg_003',
      sessionId: 'sess_001',
      role: 'assistant',
      content: 'The server now replies with request_id and data.',
      createdAt: '2026-12-28T16:20:00.000Z',
    },
    {
      id: 'msg_004',
      sessionId: 'sess_002',
      role: 'user',
      content: 'Can you summarize changed files for the workspace view?',
      createdAt: '2026-12-28T13:02:20.000Z',
    },
    {
      id: 'msg_005',
      sessionId: 'sess_002',
      role: 'assistant',
      content: 'I drafted a summary panel for changed files.',
      createdAt: '2026-12-28T13:40:00.000Z',
    },
    {
      id: 'msg_006',
      sessionId: 'sess_003',
      role: 'user',
      content: 'Document the reconnect rules.',
      createdAt: '2026-12-27T10:15:30.000Z',
    },
    {
      id: 'msg_007',
      sessionId: 'sess_003',
      role: 'assistant',
      content: 'Updated docs/sync.md with the reconnect backoff.',
      createdAt: '2026-12-27T11:05:00.000Z',
    },
    {
      id: 'msg_008',
      sessionId: 'sess_004',
      role: 'assistant',
      content: 'Added the desktop client to the list.',
      createdAt: '2026-12-20T09:15:00.000Z',
    },
  ],

  models: [
    { id: 'auto', name: 'Auto', provider: 'copilot', contextWindow: 128000, isDefault: true },
    { id: 'claude-sonnet-4.5', name: 'Claude Sonnet 4.5', provider: 'anthropic', contextWindow: 200000 },
    { id: 'gpt-5', name: 'GPT-5', provider: 'openai', contextWindow: 272000 },
    { id: 'gpt-5-mini', name: 'GPT-5 mini', provider: 'openai', contextWindow: 128000 },
  ],

  feature_flags: [
    { id: 'flag_agent_mode', key: 'copilot.agent_mode', name: 'Agent mode', description: 'Multi-step agent sessions', enabled: true, defaultValue: true },
    { id: 'flag_canvas', key: 'canvas.enabled', name: 'Canvas', description: 'Open extension canvases in Spaces', enabled: true, defaultValue: true },
    { id: 'flag_voice', key: 'voice.dispatch', name: 'Voice dispatch', description: 'Dictate prompts and dispatch tasks', enabled: false, defaultValue: false },
    { id: 'flag_worktrees', key: 'workspaces.worktrees', name: 'Workspace worktrees', description: 'Run sessions in isolated worktrees', enabled: true, defaultValue: true },
    { id: 'flag_mcp_marketplace', key: 'mcp.marketplace', name: 'MCP marketplace', description: 'Browse MCP servers from a marketplace', enabled: true, defaultValue: true },
  ],

  projects: [
    {
      id: 'proj_desktop',
      name: 'Copilot Desktop',
      description: 'Desktop client reconstruction',
      repositoryIds: [REPO_DESKTOP, REPO_DOCS],
      workspaceIds: ['ws_copilot_desktop', 'ws_copilot_docs'],
      color: 'blue',
      createdAt: '2026-12-27T09:00:00.000Z',
      updatedAt: '2026-12-28T09:30:00.000Z',
    },
    {
      id: 'proj_agents',
      name: 'Agent Ecosystem',
      description: 'Agent list and integrations',
      repositoryIds: [REPO_AGENTS],
      workspaceIds: ['ws_awesome_agents'],
      color: 'purple',
      createdAt: '2026-12-20T08:30:00.000Z',
      updatedAt: '2026-12-20T08:30:00.000Z',
    },
  ],

  templates: [
    { id: 'tpl_bug-fix', name: 'Fix a bug', description: 'Reproduce, fix, and add a regression test', prompt: 'Find and fix the bug described below.', category: 'engineering' },
    { id: 'tpl_review', name: 'Review a pull request', description: 'Review local changes for correctness and style', prompt: 'Review the current changes and list issues by severity.', category: 'review' },
  ],

  gists: [
    {
      id: 'gist_001',
      description: 'Flat WS envelope example',
      filename: 'envelope.json',
      language: 'JSON',
      content: '{"type":"get_app_state","request_id":"<uuid>"}',
      isPublic: true,
      createdAt: '2026-12-28T12:00:00.000Z',
      updatedAt: '2026-12-28T12:00:00.000Z',
    },
  ],

  activity: [
    { id: 'act_001', type: 'session_created', actor: 'octocat', summary: 'Created session "Restore flat WebSocket envelope"', repositoryId: REPO_DESKTOP, createdAt: '2026-12-28T09:12:00.000Z' },
    { id: 'act_002', type: 'pull_request_opened', actor: 'octocat', summary: 'Opened pull request #12', repositoryId: REPO_DESKTOP, createdAt: '2026-12-28T09:30:00.000Z' },
    { id: 'act_003', type: 'issue_opened', actor: 'mona', summary: 'Opened issue #14', repositoryId: REPO_DESKTOP, createdAt: '2026-12-27T14:10:00.000Z' },
  ],
};

// Domain-shaped records (PullRequestDetail, IssueDetail, SavedWorkView, InboxItem, NotificationRecord,
// ExtensionItem) come from the shared mock bridge so seed rows match the owning command schemas.
const domainSeedData: Record<string, SeedEntity[]> = createBackendSeedRecords();

// Collections whose owning domain seeds its own records when the collection is empty
// (spaces, workflows, ...) are intentionally not seeded here.
const LEGACY_V1_RECORDS: Record<string, string[]> = {
  issues: ['issue_copilot-desktop_14', 'issue_copilot-desktop_15', 'issue_copilot-docs_4'],
  issue_comments: ['ic_001', 'ic_002'],
  pull_requests: ['pr_copilot-desktop_12', 'pr_copilot-desktop_9', 'pr_awesome-agents_31'],
  notifications: ['notif_001', 'notif_002', 'notif_003'],
  extensions: ['ext_github', 'ext_markdown-preview', 'ext_playwright'],
  mcp_servers: ['mcp_github', 'mcp_filesystem'],
  skills: ['skill_code-review', 'skill_docs'],
  connectors: ['conn_github', 'conn_slack'],
  workflows: ['wf_triage', 'wf_nightly-docs'],
  workflow_runs: ['run_001', 'run_002'],
  scheduled_tasks: ['task_001', 'task_002'],
  automations: ['auto_001', 'auto_002'],
  spaces: ['space_desktop', 'space_notes'],
  canvases: ['canvas_board', 'canvas_metrics'],
  plugin_marketplaces: ['mkt_official', 'mkt_community'],
};

const LEGACY_V2_RECORDS: Record<string, string[]> = {
  pull_requests: ['octocat/copilot-desktop#12', 'octocat/copilot-desktop#9', 'github/awesome-agents#31'],
  issues: ['octocat/copilot-desktop#14', 'octocat/copilot-desktop#15', 'octocat/copilot-docs#4'],
};

const seedAppStateValues: Record<string, string> = {
  'a11y-settings': JSON.stringify({ reduceMotion: false, highContrast: false }),
  'home-background': JSON.stringify({ kind: 'default' }),
  'canvas-appearance': JSON.stringify({ theme: 'system' }),
  'theme-settings-v2': JSON.stringify({ mode: 'system' }),
  'ui-zoom-level-v2': JSON.stringify({ level: 0 }),
  'landmark-navigation-tip': JSON.stringify({ dismissed: false }),
  'agent-merge-settings': JSON.stringify({ mode: 'manual' }),
  'archived-session-retention': JSON.stringify({ days: 30 }),
  'auto-clean-settings': JSON.stringify({ enabled: false }),
  'default-agent-settings': JSON.stringify({ model: 'auto' }),
  'image-generation-settings': JSON.stringify({ enabled: false }),
  'session-lifecycle-settings': JSON.stringify({ autoArchive: false }),
  'terminal-settings': JSON.stringify({ shell: 'default' }),
  'voice-mode-settings': JSON.stringify({ enabled: false }),
};

export interface SeedSummary {
  seeded: boolean;
  version: number;
  inserted: Record<string, number>;
}

export function seedDatabase(db: DatabaseSync): SeedSummary {
  const current = readKv<number>(db, SEED_VERSION_KEY, 0);
  if (current >= SEED_VERSION) return { seeded: false, version: current, inserted: {} };

  const inserted: Record<string, number> = {};
  if (current > 0 && current < 2) {
    for (const [collection, ids] of Object.entries(LEGACY_V1_RECORDS)) {
      for (const id of ids) deleteRecord(db, collection, id);
    }
    for (const workspace of seedData.workspaces) {
      const existing = getRecord<Record<string, unknown>>(db, 'workspaces', workspace.id);
      if (existing && typeof existing.workspaceType !== 'string') {
        upsertRecord(db, 'workspaces', workspace.id, workspace);
        inserted.workspaces = (inserted.workspaces ?? 0) + 1;
      }
    }
  }
  if (current > 0 && current < 3) {
    for (const [collection, ids] of Object.entries(LEGACY_V2_RECORDS)) {
      for (const id of ids) deleteRecord(db, collection, id);
    }
    const awesomeAgents = getRecord<Record<string, unknown>>(db, 'workspaces', 'ws_awesome_agents');
    if (awesomeAgents && awesomeAgents.pullRequest) {
      upsertRecord(db, 'workspaces', 'ws_awesome_agents', { ...awesomeAgents, pullRequest: null });
      inserted.workspaces = (inserted.workspaces ?? 0) + 1;
    }
  }

  for (const [collection, items] of Object.entries({ ...seedData, ...domainSeedData })) {
    let count = 0;
    for (const item of items) {
      if (getRecord(db, collection, item.id) !== undefined) continue;
      upsertRecord(db, collection, item.id, item);
      count += 1;
    }
    if (count > 0) inserted[collection] = (inserted[collection] ?? 0) + count;
  }

  const existingValues = readKv<Record<string, string> | null>(db, APP_STATE_VALUES_KEY, null);
  if (!existingValues) writeKv(db, APP_STATE_VALUES_KEY, seedAppStateValues);
  else writeKv(db, APP_STATE_VALUES_KEY, { ...seedAppStateValues, ...existingValues });

  writeKv(db, SEED_VERSION_KEY, SEED_VERSION);
  return { seeded: true, version: SEED_VERSION, inserted };
}
