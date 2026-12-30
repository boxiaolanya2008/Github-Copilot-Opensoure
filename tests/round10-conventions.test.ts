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

describe('round-10 documentation conventions', () => {
  it('ships research and subsystem docs for S98', () => {
    for (const rel of ['docs/research/98-round10.md', 'docs/subsystems/98-round10.md']) {
      expect(fs.existsSync(path.join(ROOT, rel)), rel).toBe(true);
    }
    const research = read('docs/research/98-round10.md');
    expect(research).toContain('r10-status-effort-context');
    expect(research).toContain('Model');
    expect(research).toContain('Effort');
    expect(research).toContain('Context');
    expect(research).toContain('Search models');
    expect(research).toContain('Tokens');
    expect(research).toContain('cached');
    expect(research).toContain('reasoning');
    expect(research).toContain('reasoningEffort');
    expect(research).toContain('contextWindow');
    expect(research).toContain('session_set_preferences');
    expect(research).toContain('Use a custom GitHub OAuth App');
    expect(research).toContain('Library');
    expect(research).toContain('docs/qa/round10');

    const subsystem = read('docs/subsystems/98-round10.md');
    expect(subsystem).toContain('r10-status-effort-context');
    expect(subsystem).toContain('ConversationStatusBar');
    expect(subsystem).toContain('UsageSummary');
    expect(subsystem).toContain('SESSION_COMMANDS.setSessionPreferences');
    expect(subsystem).toContain('98-round10.md');
  });

  it('registers S98 in tools/audit-coverage.mjs DOMAINS', () => {
    const audit = read('tools/audit-coverage.mjs');
    expect(audit).toContain("[98, 'r10-status-effort-context'");
  });

  it('lists S98 as complete in docs/INDEX.md and docs/COVERAGE.md with no missing domain', () => {
    const index = read('docs/INDEX.md');
    const coverage = read('docs/COVERAGE.md');
    const indexRow = row(index, 'S98');
    expect(indexRow).toBeDefined();
    expect(indexRow).toContain('research/98-round10.md');
    expect(indexRow).toContain('subsystems/98-round10.md');
    expect(indexRow).toContain('| complete |');
    expect(row(coverage, 'R98')).toContain('complete');
    expect(index).toMatch(/领域登记表（S01–S\d+）/);
    expect(index).not.toMatch(/missing [1-9]/);
    expect(coverage).not.toMatch(/missing [1-9]/);
  });

  it('ships CHANGELOG 3.10.0 ahead of 3.9.0', () => {
    const changelog = read('CHANGELOG.md');
    expect(changelog).toContain('## [3.10.0] - 2026-12-30');
    expect(changelog).toContain('r10-status-effort-context');
    expect(changelog).toContain('Search models');
    expect(changelog).toContain('UsageSummary');
    expect(changelog).toContain('session_set_preferences');
    expect(changelog).toContain('98-round10.md');
    expect(changelog.indexOf('## [3.10.0]')).toBeLessThan(changelog.indexOf('## [3.9.0]'));
  });

  it('documents round-10 changes in README.md and README-ZH.md', () => {
    const en = read('README.md');
    expect(en).toContain('## Round 10 changes');
    expect(en).toContain('docs/research/98-round10.md');
    expect(en.indexOf('## Round 10 changes')).toBeLessThan(en.indexOf('## Round 9 changes'));
    const zh = read('README-ZH.md');
    expect(zh).toContain('## 第十轮变更');
    expect(zh).toContain('docs/research/98-round10.md');
    expect(zh.indexOf('## 第十轮变更')).toBeLessThan(zh.indexOf('## 第九轮变更'));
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
