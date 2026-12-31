import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function row(index: string, id: string): string | undefined {
  return index.split('\n').find((line) => new RegExp(`^\\|\\s*${id}\\s*\\|`).test(line));
}

describe('round-18 documentation conventions', () => {
  it('ships research and subsystem docs for S101', () => {
    for (const rel of ['docs/research/101-round18.md', 'docs/subsystems/101-round18.md']) {
      expect(fs.existsSync(path.join(ROOT, rel)), rel).toBe(true);
    }
    const research = read('docs/research/101-round18.md');
    expect(research).toContain('r18-edits-context-tokens');
    expect(research).toContain('Custom headers');
    expect(research).toContain('Delete workspace');
    expect(research).toContain('Remove repository');
    expect(research).toContain('System tools');
    expect(research).toContain('Pulse');
    expect(research).toContain('repo_token_usage');
    expect(research).toContain('Uploaded tokens');
    expect(research).toContain('Edit message');
    expect(research).toContain('Revert code changes & edit');
    expect(research).toContain('session_edit_message');
    expect(research).toContain('conversation-status-retry');
    expect(research).toContain('docs/qa/round18');

    const subsystem = read('docs/subsystems/101-round18.md');
    expect(subsystem).toContain('r18-edits-context-tokens');
    expect(subsystem).toContain('UsageSummary');
    expect(subsystem).toContain('SessionContextMenu');
    expect(subsystem).toContain('WorkspaceContextMenu');
    expect(subsystem).toContain('EditMessageDialog');
    expect(subsystem).toContain('SESSION_COMMANDS.editMessage');
    expect(subsystem).toContain('101-round18.md');
  });

  it('registers S101 in tools/audit-coverage.mjs DOMAINS and scans 3-digit doc ids', () => {
    const audit = read('tools/audit-coverage.mjs');
    expect(audit).toContain("[101, 'r18-edits-context-tokens'");
    expect(audit).toContain('^(\\d{2,3})[-_.]');
  });

  it('lists S101 as complete in docs/INDEX.md and docs/COVERAGE.md with no missing domain', () => {
    const index = read('docs/INDEX.md');
    const coverage = read('docs/COVERAGE.md');
    const indexRow = row(index, 'S101');
    expect(indexRow).toBeDefined();
    expect(indexRow).toContain('research/101-round18.md');
    expect(indexRow).toContain('subsystems/101-round18.md');
    expect(indexRow).toContain('| complete |');
    expect(row(coverage, 'R101')).toContain('complete');
    expect(index).toContain('领域登记表（S01–S101）');
    expect(index).not.toMatch(/missing [1-9]/);
    expect(coverage).not.toMatch(/missing [1-9]/);
  });

  it('ships CHANGELOG 3.12.0 ahead of 3.10.0', () => {
    const changelog = read('CHANGELOG.md');
    expect(changelog).toContain('## [3.12.0] - 2026-12-31');
    expect(changelog).toContain('r18-edits-context-tokens');
    expect(changelog).toContain('Custom headers');
    expect(changelog).toContain('session_edit_message');
    expect(changelog).toContain('repo_token_usage');
    expect(changelog).toContain('101-round18.md');
    expect(changelog.indexOf('## [3.12.0]')).toBeLessThan(changelog.indexOf('## [3.10.0]'));
  });

  it('documents round-18 changes in README.md and README-ZH.md', () => {
    const en = read('README.md');
    expect(en).toContain('## Round 18 changes');
    expect(en).toContain('docs/research/101-round18.md');
    expect(en).toContain('Custom headers');
    expect(en).toContain('Delete workspace');
    expect(en).toContain('Edit message');
    expect(en).toContain('Retry');
    expect(en.indexOf('## Round 18 changes')).toBeLessThan(en.indexOf('## Round 10 changes'));
    const zh = read('README-ZH.md');
    expect(zh).toContain('## 第十八轮变更');
    expect(zh).toContain('docs/research/101-round18.md');
    expect(zh).toContain('自定义请求头');
    expect(zh).toContain('编辑消息');
    expect(zh.indexOf('## 第十八轮变更')).toBeLessThan(zh.indexOf('## 第十轮变更'));
  });

  it('keeps required repository convention files', () => {
    for (const rel of [
      'LICENSE',
      'README.md',
      'README-ZH.md',
      'AGENTS.md',
      'CLAUDE.md',
      'CHANGELOG.md',
      'docs/INDEX.md',
      'docs/COVERAGE.md',
      'tools/audit-coverage.mjs',
    ]) {
      expect(fs.existsSync(path.join(ROOT, rel)), rel).toBe(true);
    }
    expect(read('CLAUDE.md').trim()).toBe('@../AGENTS.md');
  });
});
