import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { catalog, catalogSources } from '../frontend/src/i18n/catalog';

const ROOT = path.resolve(__dirname, '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('round-7 documentation conventions', () => {
  it('registers domains S66–S73 in docs/INDEX.md', () => {
    const index = read('docs/INDEX.md');
    expect(index).toContain('领域登记表（S01–S73）');
    for (const code of ['S66', 'S67', 'S68', 'S69', 'S70', 'S71', 'S72', 'S73']) {
      expect(index).toContain(`| ${code} | redo-${code.slice(1)} |`);
    }
    expect(index).toContain('S66 | redo-66 | 登录持久化');
    expect(index).toContain('S67 | redo-67 | 账户菜单向上展开');
    expect(index).toContain('S68 | redo-68 | 移除 Projects 分区与思考过程显示修复');
    expect(index).toContain('S69 | redo-69 | 移除工具下方重复结果行');
    expect(index).toContain('S70 | redo-70 | Composer 底栏可点击控件');
    expect(index).toContain('S71 | redo-71 | 原版系统提示词提取与接入');
    expect(index).toContain('S72 | redo-72 | 默认桌面端启动');
    expect(index).toContain('S73 | redo-73 | worktree 清理脚本');
  });

  it('records round-7 domains in tools/audit-coverage.mjs and docs/COVERAGE.md', () => {
    const audit = read('tools/audit-coverage.mjs');
    for (const slug of [
      'login-persist',
      'account-menu',
      'remove-projects',
      'thinking',
      'tool-results',
      'composer-controls',
      'system-prompt',
      'desktop-default',
      'worktree-cleanup',
    ]) {
      expect(audit).toContain(`'${slug}'`);
    }
    const coverage = read('docs/COVERAGE.md');
    expect(coverage).toContain('R66');
    expect(coverage).toContain('R73');
  });

  it('ships CHANGELOG 3.7.0 with the round-7 summary', () => {
    const changelog = read('CHANGELOG.md');
    expect(changelog).toContain('## [3.7.0] - 2026-12-30');
    expect(changelog).toContain('登录持久化');
    expect(changelog).toContain('账户菜单向上展开');
    expect(changelog).toContain('移除 Projects 分区');
    expect(changelog).toContain('思考过程显示');
    expect(changelog).toContain('移除工具下方重复结果行');
    expect(changelog).toContain('Composer 底栏控件');
    expect(changelog).toContain('原版系统提示词');
    expect(changelog).toContain('默认桌面端启动');
    expect(changelog).toContain('cleanup-worktrees.mjs');
  });

  it('documents round-7 behavior in README.md and README-ZH.md', () => {
    const readme = read('README.md');
    expect(readme).toContain('## Round 7 changes');
    expect(readme).toContain('scripts/cleanup-worktrees.mjs');
    expect(readme).toContain('--web');
    expect(readme).toContain('System prompt');
    const readmeZh = read('README-ZH.md');
    expect(readmeZh).toContain('## 第七轮变更');
    expect(readmeZh).toContain('scripts/cleanup-worktrees.mjs');
    expect(readmeZh).toContain('--web');
    expect(readmeZh).toContain('系统提示词');
  });

  it('keeps required repository convention files', () => {
    for (const rel of [
      'LICENSE',
      'README.md',
      'README-ZH.md',
      'AGENTS.md',
      'CHANGELOG.md',
      'docs/INDEX.md',
      'docs/COVERAGE.md',
      'docs/ISSUES.md',
      'docs/PR.md',
      'docs/research/27-i18n.md',
      'frontend/src/i18n/README.md',
      'frontend/src/i18n/catalog.ts',
      'tools/audit-coverage.mjs',
    ]) {
      expect(fs.existsSync(path.join(ROOT, rel)), rel).toBe(true);
    }
    expect(read('CLAUDE.md').trim()).toBe('@../AGENTS.md');
  });

  it('logs the round-7 conventions task in ISSUES.md and PR.md', () => {
    expect(read('docs/ISSUES.md')).toContain('R7-10');
    expect(read('docs/PR.md')).toContain('R7-10');
  });
});

describe('round-7 i18n catalog', () => {
  it('exposes the new round-7 groups and sources', () => {
    expect(Object.keys(catalog.loginPersist).length).toBeGreaterThanOrEqual(2);
    expect(catalog.loginPersist.restoringSession).toBe('Restoring session');
    expect(catalog.loginPersist.restoredSession).toBe('Restored session');
    expect(catalog.accountMenu.signOut).toBe('Sign out');
    expect(catalog.accountMenu.manageAccounts).toBe('Manage accounts');
    expect(catalog.composerControls.selectModel).toBe('Select model');
    expect(catalog.composerControls.workspace).toBe('Workspace');
    expect(catalog.composerControls.model).toBe('Model');
    expect(catalog.composerControls.mode).toBe('Mode');
    expect(catalog.composerControls.context).toBe('Context');
    expect(catalog.systemPrompt.systemPrompt).toBe('System prompt');
    expect(catalog.systemPrompt.showSystemPrompt).toBe('Show system prompt');
    expect(catalog.systemPrompt.copySystemPrompt).toBe('Copy system prompt');
    expect(catalog.worktree.worktree).toBe('Worktree');
    expect(catalog.worktree.recreateWorktree).toBe('Recreate worktree');
    expect(catalog.conversation.expandThinking).toBe('Expand thinking');
    expect(catalog.conversation.collapseThinking).toBe('Collapse thinking');
    expect(catalog.conversation.toolResult).toBe('Result');
    for (const domain of ['loginPersist', 'accountMenu', 'composerControls', 'systemPrompt', 'worktree'] as const) {
      expect(Array.isArray(catalogSources[domain])).toBe(true);
    }
  });

  it('records the round-7 additions in docs/research/27-i18n.md', () => {
    const doc = read('docs/research/27-i18n.md');
    expect(doc).toContain('## 14. 第七轮 R7-10');
    expect(doc).toContain('1295');
    expect(doc).toContain('非 bundle 逐字');
  });
});
