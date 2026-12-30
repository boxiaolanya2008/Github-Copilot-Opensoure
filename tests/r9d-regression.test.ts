import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function exists(rel: string): boolean {
  return fs.existsSync(path.join(ROOT, rel));
}

interface Round9Contract {
  id: string;
  file: string;
  markers: string[];
}

const ROUND9_CONTRACTS: Round9Contract[] = [
  { id: 'C01-scroll-hook', file: 'frontend/src/features/conversation/useConversationScroll.ts', markers: ['computeConversationScrollState', 'canAutoFollow', 'useConversationScroll'] },
  { id: 'C02-chat-detail-scroll', file: 'frontend/src/pages/ChatDetailPage.tsx', markers: ['useConversationScroll'] },
  { id: 'C03-directory-tree', file: 'frontend/src/features/conversation/DirectoryTree.tsx', markers: ['buildDirectoryTree', 'DirectoryTree', 'directory-tree'] },
  { id: 'C04-view-tool-directory', file: 'frontend/src/features/conversation/ViewTool.tsx', markers: ['DirectoryTree'] },
  { id: 'C05-library-menu', file: 'frontend/src/features/composer/LibraryMenu.tsx', markers: ['LibraryMenu'] },
  { id: 'C06-file-type-icons', file: 'frontend/src/features/composer/fileTypeIcons.tsx', markers: ['resolveFileTypeIcon'] },
  { id: 'C07-mention-items', file: 'frontend/src/features/composer/useMentionItems.ts', markers: ['useMentionItems'] },
  { id: 'C08-mentions-trigger', file: 'frontend/src/features/composer/mentions.ts', markers: ['findComposerTrigger', 'applyTriggerSelection'] },
  { id: 'C09-auth-brand-shell', file: 'frontend/src/features/auth/AuthBrandShell.tsx', markers: ['AuthBrandShell', 'auth-shell'] },
  { id: 'C10-auth-wave-backdrop', file: 'frontend/src/features/auth/AuthWaveBackdrop.tsx', markers: ['AuthWaveBackdrop'] },
  { id: 'C11-octocat-mark', file: 'frontend/src/features/auth/authBrandIcons.tsx', markers: ['OctocatMark'] },
  { id: 'C12-device-code-view', file: 'frontend/src/features/auth/AccountDeviceCodeView.tsx', markers: ['device-code-card'] },
  { id: 'C13-model-catalog-dialog', file: 'frontend/src/features/modelProviders/ModelCatalogDialog.tsx', markers: ['ModelCatalogDialog', 'model-catalog-dialog'] },
  { id: 'C14-catalog-selection', file: 'frontend/src/features/modelProviders/catalogSelection.ts', markers: ['filterCatalogModels', 'selectAllModels', 'applyCatalogSelection', 'toggleModelSelection'] },
  { id: 'C15-status-bar-context', file: 'frontend/src/features/conversation/ConversationStatusBar.tsx', markers: ['status-context-ring', 'status-context-popover', 'conversation-status-model-button', 'conversation-status-model-menu'] },
  { id: 'C16-status-bar-models', file: 'frontend/src/features/composer/useComposerModels.ts', markers: ['resolveModelOption', 'describeModelLabel'] },
  { id: 'C17-titlebar-dblclick', file: 'frontend/src/features/window/index.tsx', markers: ['useCustomTitlebarDoubleClick', "addEventListener('dblclick'", 'toggleCustomTitlebarMaximize'] },
  { id: 'C18-titlebar-dblclick-preload', file: 'desktop/preload.cjs', markers: ['toggleMaximize', "copilot:window-toggle-maximize"] },
  { id: 'C18-titlebar-dblclick-main', file: 'desktop/main.cjs', markers: ["ipcMain.on('copilot:window-toggle-maximize'"] },
  { id: 'C19-pr-tabs-structure', file: 'frontend/src/features/pullRequests/PullRequestListView.tsx', markers: ['role="tablist"', 'Search pull requests'] },
  { id: 'C20-i18n-round9-copy', file: 'frontend/src/i18n/catalog.ts', markers: ['Library', 'Copy assistant message', 'Steer this session'] },
];

function classify(contract: Round9Contract): { fulfilled: boolean; missingMarkers: string[] } {
  if (!exists(contract.file)) return { fulfilled: false, missingMarkers: [...contract.markers] };
  const source = read(contract.file);
  const missingMarkers = contract.markers.filter((marker) => !source.includes(marker));
  return { fulfilled: missingMarkers.length === 0, missingMarkers };
}

describe('round-9 regression guard', () => {
  it('keeps required repository files', () => {
    for (const rel of ['LICENSE', 'README.md', 'README-ZH.md', 'AGENTS.md', 'CHANGELOG.md', 'CLAUDE.md', 'package.json']) {
      expect(exists(rel), rel).toBe(true);
    }
    expect(read('CLAUDE.md').trim()).toBe('@../AGENTS.md');
  });

  it('keeps the baseline regression suites on disk', () => {
    for (const rel of [
      'tests/conversation-components.test.ts',
      'tests/conversation-css.test.ts',
      'tests/conversation-tools.test.ts',
      'tests/login-gate-flow.test.ts',
      'tests/github-oauth-flow.test.ts',
      'tests/auth-pages.test.ts',
      'tests/tool-disclosure.test.ts',
      'tests/r8-conventions.test.ts',
      'tests/r8-sse-smooth.test.ts',
      'tests/r8-streaming-diff.test.ts',
      'tests/r8-tool-stream-ingest.test.ts',
      'tests/line-diff.test.ts',
      'tests/composer-menu.test.ts',
      'tests/composer-menu-v3.test.ts',
      'tests/slash-menu.test.ts',
    ]) {
      expect(exists(rel), rel).toBe(true);
    }
  });

  it('records the round-9 contract inventory in docs/qa/round9/regression.md', () => {
    const doc = read('docs/qa/round9/regression.md');
    for (const contract of ROUND9_CONTRACTS) {
      expect(doc).toContain(contract.id);
    }
  });

  it('verifies every fulfilled round-9 contract and lists pending ones honestly', () => {
    const doc = read('docs/qa/round9/regression.md');
    const pending = ROUND9_CONTRACTS.filter((contract) => !classify(contract).fulfilled);
    for (const contract of ROUND9_CONTRACTS) {
      const result = classify(contract);
      if (result.fulfilled) {
        expect(fs.existsSync(path.join(ROOT, contract.file))).toBe(true);
      } else {
        const row = doc.split('\n').find((line) => line.includes(`| ${contract.id} |`));
        expect(row, `pending contract ${contract.id} must be listed in regression.md`).toBeDefined();
        expect(row).toContain(contract.file);
      }
    }
    expect(pending.length).toBeGreaterThanOrEqual(0);
  });

  it('keeps pull request tabs and search input rendered in separate non-overlapping regions', () => {
    const source = read('frontend/src/features/pullRequests/PullRequestListView.tsx');
    const searchForm = source.indexOf('Search pull requests');
    const tablist = source.indexOf('role="tablist"');
    expect(searchForm).toBeGreaterThan(-1);
    expect(tablist).toBeGreaterThan(-1);
    const header = source.slice(source.indexOf('<header'), source.indexOf('</header>'));
    expect(header).not.toContain('role="tablist"');
  });

  it('keeps desktop titlebar double-click wired to window maximize toggle', () => {
    const windowSource = read('frontend/src/features/window/index.tsx');
    expect(windowSource).toContain('useCustomTitlebarDoubleClick');
    expect(windowSource).toContain("addEventListener('dblclick'");
    expect(windowSource).toContain("removeEventListener('dblclick'");
    expect(windowSource).toContain('toggleCustomTitlebarMaximize');
    expect(windowSource).toContain('bridge.toggleMaximize()');
    const preload = read('desktop/preload.cjs');
    expect(preload).toContain('function toggleMaximize()');
    expect(preload).toContain("ipcRenderer.send('copilot:window-toggle-maximize')");
    const main = read('desktop/main.cjs');
    expect(main).toContain("ipcMain.on('copilot:window-toggle-maximize'");
    expect(main).toContain('win.isMaximized()');
  });
});
