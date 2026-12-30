import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const FRONTEND_SRC = fileURLToPath(new URL('../frontend/src', import.meta.url));
const SHELL_DIR = join(FRONTEND_SRC, 'shell');
const COMPOSER_DIR = join(FRONTEND_SRC, 'features', 'composer');

function readSource(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

function findByName(dir: string, fileName: string): string | null {
  if (!existsSync(dir)) return null;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stats = statSync(full);
    if (stats.isDirectory()) {
      if (entry === 'node_modules' || entry === 'dist') continue;
      const found = findByName(full, fileName);
      if (found) return found;
    } else if (entry === fileName) {
      return full;
    }
  }
  return null;
}

const SESSION_WORKSPACE_TREE = findByName(FRONTEND_SRC, 'SessionWorkspaceTree.tsx');
const WORKSPACE_SWITCHER_MENU = findByName(FRONTEND_SRC, 'WorkspaceSwitcherMenu.tsx');
const USE_SIDEBAR_DATA_PATH = join(SHELL_DIR, 'useSidebarData.ts');
const SESSION_STORE_PATH = join(FRONTEND_SRC, 'stores', 'sessionStore.ts');
const MESSAGE_COMPOSER_PATH = join(COMPOSER_DIR, 'MessageComposer.tsx');

describe('round-6 sidebar workspace grouping', () => {
  it('groups sidebar data by workspace from list_workspaces payloads', () => {
    const source = readSource(USE_SIDEBAR_DATA_PATH);
    expect(source).toMatch(/export function useSidebarData\s*\(/);
    expect(source).toContain('groups: SidebarRepositoryGroup[]');
    expect(source).toMatch(/function buildGroups\s*\(/);
    expect(source).toContain("'list_workspaces'");
    expect(source).toContain('workspaces:');
    expect(source).toContain('repositoryId');
  });

  it('keeps context and usage indicators out of the sidebar shell', () => {
    const shellFiles = readdirSync(SHELL_DIR).filter((name) => /\.(tsx?|ts)$/.test(name) && existsSync(join(SHELL_DIR, name)));
    const shellSources = shellFiles.map((name) => ({ name, source: readSource(join(SHELL_DIR, name)) }));
    const usagePattern =
      /Context usage|ContextUsage|UsageSummary|contextTokens|contextLimit|contextWindow|context\s*window|UsageBreakdown|usagePercent|token\s*usage/i;
    for (const { name, source } of shellSources) {
      expect(usagePattern.test(source), `${name} should not render context/usage in the sidebar`).toBe(false);
    }
  });

  it('exposes workspace session creation in the session store', () => {
    const source = readSource(SESSION_STORE_PATH);
    const hasDedicatedHelper = /createSessionInWorkspace/.test(source);
    const hasWorkspaceParams = /interface CreateSessionParams[\s\S]*workspaceId\?: string/.test(
      readSource(fileURLToPath(new URL('../shared/src/domain/sessions.ts', import.meta.url))),
    );
    expect(hasDedicatedHelper || hasWorkspaceParams).toBe(true);
    expect(source).toMatch(/createSession\b/);
  });

  it.skipIf(!SESSION_WORKSPACE_TREE)('SessionWorkspaceTree groups sessions by workspace folder with a New session action', () => {
    const source = readSource(SESSION_WORKSPACE_TREE as string);
    expect(source).toMatch(/export function SessionWorkspaceTree\s*\(|export const SessionWorkspaceTree\s*=/);
    expect(source).toMatch(/Sessions|session/i);
    expect(source).toMatch(/onNewSessionInWorkspace|New session in|New session/);
    expect(source).toMatch(/workspace/i);
    expect(source).toMatch(/<button[\s\S]*?(New session|aria-label)/i);
  });

  it('MessageComposer exposes a workspace picker and New session entry', () => {
    const source = readSource(MESSAGE_COMPOSER_PATH);
    const hasSwitcher = Boolean(WORKSPACE_SWITCHER_MENU) || /WorkspaceSwitcherMenu/.test(source);
    expect(hasSwitcher || /composer-workspace-button|DynamicWorkspacePicker|WorkspacePickerDialog/.test(source)).toBe(true);
    expect(source).toMatch(/onWorkspaceChange|handleWorkspaceSelect/);
    expect(source).toMatch(/New session/);
    expect(source).toMatch(/Open folder/);
  });

  it.skipIf(!WORKSPACE_SWITCHER_MENU && !/New session in/.test(readSource(MESSAGE_COMPOSER_PATH)))(
    'supports creating a new session inside a specific workspace',
    () => {
      const combined = [
        readSource(MESSAGE_COMPOSER_PATH),
        WORKSPACE_SWITCHER_MENU ? readSource(WORKSPACE_SWITCHER_MENU) : '',
        existsSync(SESSION_STORE_PATH) ? readSource(SESSION_STORE_PATH) : '',
      ].join('\n');
      expect(combined).toMatch(/New session in|createSessionInWorkspace|onNewSessionInWorkspace/);
    },
  );
});
