import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('round-9 B documentation conventions', () => {
  it('ships research and subsystem docs for S95', () => {
    for (const rel of [
      'docs/research/95-r9b-conversation-composer.md',
      'docs/subsystems/95-r9b-conversation-composer.md',
    ]) {
      expect(fs.existsSync(path.join(ROOT, rel)), rel).toBe(true);
    }
    const research = read('docs/research/95-r9b-conversation-composer.md');
    expect(research).toContain('r9b-conversation-composer');
    expect(research).toContain('useConversationScroll');
    expect(research).toContain('DirectoryTree');
    expect(research).toContain('LibraryMenu');
    expect(research).toContain('fileTypeIcons');
    expect(research).toContain('useMentionItems');
    expect(research).toContain('Thought for');
    expect(research).toContain('Steer this session');
    const subsystem = read('docs/subsystems/95-r9b-conversation-composer.md');
    expect(subsystem).toContain('r9b-conversation-composer');
    expect(subsystem).toContain('useConversationScroll');
    expect(subsystem).toContain('DirectoryTree');
    expect(subsystem).toContain('LibraryMenu');
    expect(subsystem).toContain('fileTypeIcons');
    expect(subsystem).toContain('useMentionItems');
    expect(subsystem).toContain('ConversationStatusBar');
  });

  it('lists round-9 components in module READMEs', () => {
    const conversation = read('frontend/src/features/conversation/README.md');
    for (const name of ['useConversationScroll', 'DirectoryTree', 'ToolCardShell', 'DiffStat', '95-r9b-conversation-composer.md']) {
      expect(conversation).toContain(name);
    }
    const composer = read('frontend/src/features/composer/README.md');
    for (const name of ['LibraryMenu', 'useMentionItems', 'fileTypeIcons', 'Steer this session', '95-r9b-conversation-composer.md']) {
      expect(composer).toContain(name);
    }
    const chats = read('frontend/src/features/chats/README.md');
    expect(chats).toContain('Round 9 (S95)');
    expect(chats).toContain('r9b-chats-workspaces.test.ts');

    const workspaces = read('frontend/src/features/workspaces/README.md');
    expect(workspaces).toContain('Round 9 (S95)');
    expect(workspaces).toContain('WorkspaceAgentConversationTab.tsx');
    expect(workspaces).toContain('WorkspaceFilesPane.tsx');

    const diff = read('frontend/src/features/diff/README.md');
    expect(diff).toContain('DiffStat');
    expect(diff).toContain('r9b-tool-diff.test.ts');
  });

  it('ships CHANGELOG 3.9.0 with the round-9 B summary', () => {
    const changelog = read('CHANGELOG.md');
    expect(changelog).toContain('## [3.9.0] - 2026-12-30');
    expect(changelog).toContain('r9b-conversation-composer');
    expect(changelog).toContain('useConversationScroll');
    expect(changelog).toContain('DirectoryTree');
    expect(changelog).toContain('LibraryMenu');
    expect(changelog).toContain('fileTypeIcons');
    expect(changelog).toContain('grid-template-rows');
    expect(changelog).toContain('95-r9b-conversation-composer.md');
    expect(changelog.indexOf('## [3.9.0]')).toBeLessThan(changelog.indexOf('## [3.8.0]'));
  });

  it('registers S95 in INDEX and audit-coverage once the conventions branch is merged', () => {
    const audit = read('tools/audit-coverage.mjs');
    const index = read('docs/INDEX.md');
    const hasDomain = audit.includes('r9b-conversation-composer');
    const hasRow = /\|\s*S95\s*\|/.test(index);
    if (!hasDomain && !hasRow) {
      // Round-9 conventions task (R9-A-11) owns these files and registers S95 after merging.
      return;
    }
    expect(audit).toMatch(/\[95,\s*'r9b-conversation-composer'/);
    const row = index.split('\n').find((line) => /^\|\s*S95\s*\|/.test(line));
    expect(row).toBeDefined();
    if (row?.includes('| missing |')) {
      // INDEX regenerated before the S95 docs were merged; a later --write-index turns it complete.
      return;
    }
    expect(row).toContain('95-r9b-conversation-composer.md');
    expect(row).toContain('complete');
  });
});
