import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  applyHiddenWorkspaces,
  applyWorkspaceOrder,
  githubRepositoryUrl,
  moveItemUp,
  parseRepositoryFullName,
  WORKSPACE_HIDDEN_STORAGE_KEY,
  WORKSPACE_ORDER_STORAGE_KEY,
} from '../frontend/src/features/workspaces/WorkspaceContextMenu';

const MENU_PATH = fileURLToPath(new URL('../frontend/src/features/workspaces/WorkspaceContextMenu.tsx', import.meta.url));
const TREE_PATH = fileURLToPath(new URL('../frontend/src/shell/SessionWorkspaceTree.tsx', import.meta.url));
const NATIVE_PATH = fileURLToPath(new URL('../frontend/src/lib/native.ts', import.meta.url));
const INDEX_PATH = fileURLToPath(new URL('../frontend/src/features/workspaces/index.tsx', import.meta.url));

function readSource(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

describe('R18-01 workspace context menu items and icons', () => {
  const menu = readSource(MENU_PATH);
  const tree = readSource(TREE_PATH);
  const body = menu.slice(menu.indexOf('const items: JSX.Element[] = [];'));

  it('lists the figure 44 menu items in order', () => {
    const labels = [
      'key="new-session"',
      'key="create-from"',
      'key="show-in-file-manager"',
      'key="open-on-github"',
      'key="settings"',
      'key="hide"',
      'key="customize"',
      'key="move-up"',
      'key="manage-sessions"',
      'key="remove"',
    ];
    let previous = -1;
    for (const label of labels) {
      const index = body.indexOf(label);
      expect(index, `missing ${label}`).toBeGreaterThan(previous);
      previous = index;
    }
  });

  it('renders a 16px icon for every menu item and submenu item', () => {
    const allItems = menu.slice(menu.indexOf('const createFromItems: JSX.Element[] = ['));
    const menuItems = allItems.split('type="button"').slice(1);
    expect(menuItems.length).toBeGreaterThanOrEqual(12);
    for (const item of menuItems) {
      expect(item.slice(0, item.indexOf('</button>'))).toMatch(/<MenuIcon[^>]*>\s*<[A-Za-z]/);
    }
    expect(menuItems.filter((item) => item.includes('<MenuIcon')).length).toBeGreaterThanOrEqual(12);
    expect(menu).toContain('width={16}');
    expect(menu).toContain('height={16}');
    expect(menu).toContain('width={14}');
  });

  it('provides real actions for every item', () => {
    expect(menu).toContain('startNewSession');
    expect(menu).toContain("navigate(`/new?workspace=${encodeURIComponent(target.workspaceId)}`)");
    expect(menu).toContain('pickLocalFolder()');
    expect(menu).toContain('openLocalWorkspace(picked.path)');
    expect(menu).toContain('revealItemInFileManager(workspacePath)');
    expect(menu).toContain('writeClipboardText(workspacePath)');
    expect(menu).toContain('openExternalUrl(githubUrl)');
    expect(menu).toContain("navigate(`/workspaces/${encodeURIComponent(target.workspaceId)}`)");
    expect(menu).toContain('workspaceMenuActions.hideWorkspace(target.folderId)');
    expect(menu).toContain("navigate('/extensions')");
    expect(menu).toContain('onMoveUp');
    expect(menu).toContain("localStorage.setItem(SETTINGS_ACTIVE_TAB_STORAGE_KEY, 'sessions')");
    expect(menu).toContain('deleteWorkspace(workspaceId)');
    expect(menu).toContain('showToast({');
    expect(menu).not.toMatch(/onClick=\{\(\) => \{\}\}/);
    expect(menu).not.toContain('onClick={() => undefined}');
  });

  it('exposes the create-from submenu and keyboard/dismiss behaviour', () => {
    expect(menu).toContain('data-testid="workspace-context-menu-submenu"');
    expect(menu).toContain('data-workspace-submenu-trigger="create-from"');
    expect(menu).toContain('aria-haspopup="menu"');
    expect(menu).toContain('aria-expanded={createFromOpen}');
    expect(menu).toContain("event.key === 'Escape'");
    expect(menu).toContain("event.key === 'ArrowDown' || event.key === 'ArrowUp'");
    expect(menu).toContain("event.key === 'ArrowRight'");
    expect(menu).toContain("event.key === 'ArrowLeft'");
    expect(menu).toContain("event.key === 'Enter' || event.key === ' '");
    expect(menu).toContain('onMouseEnter={onTriggerHover(\'create-from\')}');
    expect(menu).toContain("document.addEventListener('pointerdown', onPointerDown, true)");
    expect(menu).toContain('window.innerWidth - rect.width - 8');
    expect(menu).toContain('window.innerHeight - rect.height - 8');
    expect(menu).toContain('Math.min(Math.max(8, position.x), maxX)');
    expect(menu).toContain('Math.min(Math.max(8, position.y), maxY)');
    expect(menu).toContain('role="menu"');
    expect(menu).toContain('role="menuitem"');
    expect(menu).toContain('data-testid="workspace-context-menu"');
  });

  it('styles danger removal with the red danger classes and label', () => {
    expect(menu).toMatch(/cx\(MENU_ITEM_CLASS, 'text-danger hover:bg-danger-muted'\)/);
    expect(menu).toContain("'Remove repository'");
    expect(menu).toContain("'Remove workspace'");
  });

  it('wires right-click and keyboard context menu onto the workspace group rows', () => {
    expect(tree).toContain('onContextMenu={handleRowContextMenu(folder)}');
    expect(tree).toContain('onKeyDown={handleRowKeyDown(folder)}');
    expect(tree).toContain("event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')");
    expect(tree).toContain('data-testid="repository-group-row"');
    expect(tree).toContain('<WorkspaceContextMenu');
    expect(tree).toContain('applyHiddenWorkspaces(result, hiddenWorkspaceIds)');
    expect(tree).toContain('applyWorkspaceOrder(');
    expect(tree).toContain('handleMoveUp(contextFolder.id)');
    expect(tree).toContain('movableFolderIds.indexOf(contextFolder.id) > 0');
    expect(indexFromWorkspaces()).toContain('WorkspaceContextMenu');
  });

  it('keeps native reveal/open bridge non-throwing without the desktop bridge', () => {
    const native = readSource(NATIVE_PATH);
    expect(native).toContain('copilotDesktop?: DesktopPathBridge');
    expect(native).toContain('copilotDesktop?.revealItem?.(path)');
    expect(native).toContain('copilotDesktop?.openPath?.(path)');
    expect(native).toContain('export async function revealItemInFileManager(path: string): Promise<boolean>');
    expect(native).toContain('export async function openPathInDefaultApp(path: string): Promise<boolean>');
    expect(native).not.toContain('plugin:opener|reveal_item_in_dir');
  });
});

function indexFromWorkspaces(): string {
  return readSource(INDEX_PATH);
}

describe('R18-01 workspace menu helpers', () => {
  it('filters hidden workspace folders by id', () => {
    const folders = [{ id: 'workspace:a' }, { id: 'workspace:b' }, { id: 'pinned' }];
    expect(applyHiddenWorkspaces(folders, []).map((folder) => folder.id)).toEqual(['workspace:a', 'workspace:b', 'pinned']);
    expect(applyHiddenWorkspaces(folders, ['workspace:a']).map((folder) => folder.id)).toEqual(['workspace:b', 'pinned']);
  });

  it('applies a persisted workspace order while keeping pinned first and unknown folders last', () => {
    const folders = [{ id: 'pinned' }, { id: 'workspace:a' }, { id: 'workspace:b' }, { id: 'workspace:c' }];
    expect(applyWorkspaceOrder(folders, ['workspace:b', 'workspace:a']).map((folder) => folder.id)).toEqual([
      'pinned',
      'workspace:b',
      'workspace:a',
      'workspace:c',
    ]);
    expect(applyWorkspaceOrder(folders, []).map((folder) => folder.id)).toEqual(['pinned', 'workspace:a', 'workspace:b', 'workspace:c']);
  });

  it('moves an item up by one position and refuses the first item', () => {
    expect(moveItemUp(['a', 'b', 'c'], 'c')).toEqual(['a', 'c', 'b']);
    expect(moveItemUp(['a', 'b', 'c'], 'a')).toBeNull();
    expect(moveItemUp(['a'], 'missing')).toBeNull();
  });

  it('normalizes repository names from full names and remote URLs', () => {
    expect(parseRepositoryFullName('octocat/Hello-World')).toBe('octocat/Hello-World');
    expect(parseRepositoryFullName('https://github.com/octocat/Hello-World.git')).toBe('octocat/Hello-World');
    expect(parseRepositoryFullName('git@github.com:octocat/Hello-World.git')).toBe('octocat/Hello-World');
    expect(parseRepositoryFullName('not a repo')).toBeNull();
    expect(parseRepositoryFullName(null)).toBeNull();
    expect(githubRepositoryUrl('octocat/Hello-World')).toBe('https://github.com/octocat/Hello-World');
    expect(githubRepositoryUrl('')).toBeNull();
  });

  it('uses stable storage keys for hidden workspaces and ordering', () => {
    expect(WORKSPACE_HIDDEN_STORAGE_KEY).toBe('copilot:sidebar:hidden-workspaces');
    expect(WORKSPACE_ORDER_STORAGE_KEY).toBe('copilot:sidebar:workspace-order');
  });
});
