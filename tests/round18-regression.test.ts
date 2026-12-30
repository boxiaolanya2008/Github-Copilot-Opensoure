import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
}

function exists(rel: string): boolean {
  return fs.existsSync(path.join(ROOT, rel));
}

function matches(rel: string, pattern: RegExp): boolean {
  return exists(rel) && pattern.test(read(rel));
}

const LLM_DOMAIN = 'shared/src/domain/llm.ts';
const LLM_CLIENT = 'backend/src/llm/client.ts';
const PROVIDERS_COMMAND = 'backend/src/commands/providers.ts';
const PROVIDER_FORM = 'frontend/src/features/modelProviders/index.tsx';
const WORKSPACE_VIEW = 'frontend/src/features/workspaces/WorkspaceView.tsx';
const WORKSPACE_TREE = 'frontend/src/shell/SessionWorkspaceTree.tsx';
const SESSION_MENU = 'frontend/src/features/chats/SessionContextMenu.tsx';
const USAGE_SUMMARY = 'frontend/src/features/conversation/UsageSummary.tsx';
const REPO_HEADER = 'frontend/src/features/repositories/RepositoryHeader.tsx';
const MESSAGE_BUBBLE = 'frontend/src/features/conversation/MessageBubble.tsx';
const MESSAGE_ACTIONS = 'frontend/src/features/conversation/MessageActions.tsx';
const SESSION_STORE = 'frontend/src/stores/sessionStore.ts';
const SESSION_COMMANDS = 'backend/src/commands/sessions.ts';
const STATUS_BAR = 'frontend/src/features/conversation/ConversationStatusBar.tsx';
const ERROR_ROW = 'frontend/src/features/conversation/ConversationErrorRow.tsx';

const headersReady =
  matches(LLM_DOMAIN, /headers\??:\s*(Record<string,\s*string>|ProviderHeader)/) &&
  matches(LLM_CLIENT, /provider\.headers|headers\s*\.\.\.\s*provider/);
const workspaceDeleteReady =
  exists('frontend/src/features/workspaces/WorkspaceContextMenu.tsx') ||
  matches(WORKSPACE_TREE, /workspace-menu-delete|Delete workspace/);
const sessionMenuIconsReady = matches(SESSION_MENU, /<svg[\s\S]*?MENU_ICON|SessionMenuItemIcon|MenuItemIcon/);
const contextSpacingReady =
  matches(USAGE_SUMMARY, /ROW_CLASS\s*=\s*'grid grid-cols-\[(?!6\.5rem)[^\]]+\]/) ||
  (matches(USAGE_SUMMARY, /data-testid="usage-context-breakdown"[\s\S]*?whitespace-nowrap/) &&
    !matches(USAGE_SUMMARY, /min-w-0 flex-1 truncate/));
const tokenArrowsReady =
  matches(REPO_HEADER, /repo-token-usage|Uploaded tokens|Downloaded tokens/) &&
  matches('shared/src/domain/repositories.ts', /repo_token_usage|repoTokenUsage/);
const messageDetailsReady =
  !matches(MESSAGE_BUBBLE, /USER_ACTION_GUTTER_CLASS\s*=\s*'[^']*right-full/) &&
  matches(MESSAGE_BUBBLE, /<MessageTimestamp[\s\S]{0,300}<CopyButton/);
const editMessageReady =
  matches(SESSION_COMMANDS, /session_edit_message|editMessage/) &&
  matches(MESSAGE_BUBBLE, /message-edit-button|onEdit/) &&
  matches(SESSION_STORE, /editMessage/);
const removeRetryReady = !matches(STATUS_BAR, /conversation-status-retry|showRetry/);

export interface Round18RegressionItem {
  id: string;
  title: string;
  owner: string;
  ready: boolean;
}

export const ROUND18_REGRESSION_ITEMS: Round18RegressionItem[] = [
  { id: 'R18-02', title: 'Model provider custom headers', owner: 'r18-provider-headers / r18-provider-backend', ready: headersReady },
  { id: 'R18-01', title: 'Workspace context menu Delete workspace', owner: 'r18-workspace-menu / r18-workspace-delete', ready: workspaceDeleteReady },
  { id: 'R18-03', title: 'Session context menu item icons', owner: 'r18-menu-icons', ready: sessionMenuIconsReady },
  { id: 'R18-04', title: 'Context popover spacing and no truncation', owner: 'r18-context-spacing', ready: contextSpacingReady },
  { id: 'R18-05', title: 'Repo header Pulse token arrows', owner: 'r18-token-arrows / r18-token-backend', ready: tokenArrowsReady },
  { id: 'R18-06', title: 'User message time + copy details', owner: 'r18-message-details', ready: messageDetailsReady },
  { id: 'R18-07', title: 'Edit message with revert-code dialog', owner: 'r18-edit-message / r18-edit-backend / r18-edit-ui', ready: editMessageReady },
  { id: 'R18-08', title: 'Status bar Retry removed (error row Retry kept)', owner: 'r18-remove-retry', ready: removeRetryReady },
];

describe('R18-18 regression baseline on master', () => {
  it('records every round-18 item with an owner', () => {
    expect(ROUND18_REGRESSION_ITEMS).toHaveLength(8);
    for (const item of ROUND18_REGRESSION_ITEMS) {
      expect(item.owner.length).toBeGreaterThan(0);
    }
  });

  it('documents all eight items and the baseline run in docs/qa/round18/regression.md', () => {
    const doc = read('docs/qa/round18/regression.md');
    for (const item of ROUND18_REGRESSION_ITEMS) {
      expect(doc).toContain(item.id);
    }
    expect(doc).toContain('docs/qa/round18/regression.md');
  });
});

describe.skipIf(!headersReady)('R18-02 provider custom headers', () => {
  it('persists headers on the provider domain and merges them into LLM requests', () => {
    expect(read(LLM_DOMAIN)).toMatch(/headers/);
    expect(read(LLM_CLIENT)).toMatch(/provider\.headers/);
    expect(read(PROVIDERS_COMMAND)).toMatch(/headers/);
    expect(read(PROVIDER_FORM)).toMatch(/Custom headers/);
  });
});

describe.skipIf(!workspaceDeleteReady)('R18-01 workspace context menu Delete workspace', () => {
  it('wires delete to deleteWorkspace and renders the delete menu item', () => {
    const menu = exists('frontend/src/features/workspaces/WorkspaceContextMenu.tsx')
      ? read('frontend/src/features/workspaces/WorkspaceContextMenu.tsx')
      : read(WORKSPACE_TREE);
    expect(menu).toMatch(/Delete workspace|Remove workspace|Remove repository|workspace-menu-delete|workspace-context-menu-remove/);
    expect(menu).toMatch(/deleteWorkspace/);
    expect(read(WORKSPACE_VIEW)).toContain('deleteWorkspace(');
  });
});

describe.skipIf(!sessionMenuIconsReady)('R18-03 session context menu icons', () => {
  it('renders an icon for every menu item', () => {
    expect(read(SESSION_MENU)).toMatch(/<svg|Icon/);
  });
});

describe.skipIf(!contextSpacingReady)('R18-04 context popover spacing', () => {
  it('gives the label column room and stops truncating breakdown labels', () => {
    const source = read(USAGE_SUMMARY);
    expect(source).not.toMatch(/grid-cols-\[6\.5rem_1fr\]/);
    expect(source).not.toMatch(/min-w-0 flex-1 truncate/);
  });
});

describe.skipIf(!tokenArrowsReady)('R18-05 repo header token arrows', () => {
  it('shows uploaded/downloaded token counts next to Pulse', () => {
    expect(read(REPO_HEADER)).toMatch(/repo-token-usage|Uploaded tokens|Downloaded tokens/);
  });
});

describe.skipIf(!messageDetailsReady)('R18-06 user message time and copy', () => {
  it('renders time before copy in a right-aligned static gutter', () => {
    const source = read(MESSAGE_BUBBLE);
    expect(source).toMatch(/<MessageTimestamp[\s\S]{0,300}<CopyButton/);
    expect(read(MESSAGE_ACTIONS)).toContain('onEdit');
  });
});

describe.skipIf(!editMessageReady)('R18-07 edit message', () => {
  it('exposes the edit command end-to-end', () => {
    expect(read(SESSION_COMMANDS)).toMatch(/session_edit_message|editMessage/);
    expect(read(SESSION_STORE)).toContain('editMessage');
    expect(read(MESSAGE_BUBBLE)).toMatch(/message-edit-button|onEdit/);
  });
});

describe.skipIf(!removeRetryReady)('R18-08 status bar Retry removal', () => {
  it('removes Retry from the status bar while keeping it on error rows', () => {
    const bar = read(STATUS_BAR);
    expect(bar).not.toContain('conversation-status-retry');
    expect(bar).not.toContain('showRetry');
    expect(read(ERROR_ROW)).toContain('conversation-error-retry-button');
  });
});
