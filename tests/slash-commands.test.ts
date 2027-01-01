import { describe, expect, it } from 'vitest';
import {
  SLASH_COMMANDS,
  filterSlashCommands,
} from '../frontend/src/features/composer/slashCommands';

function findCommand(command: string) {
  return SLASH_COMMANDS.find((entry) => entry.command === command);
}

describe('SLASH_COMMANDS registry', () => {
  it('contains every original entry once', () => {
    expect(SLASH_COMMANDS).toHaveLength(73);
    const commands = SLASH_COMMANDS.map((entry) => entry.command);
    expect(new Set(commands).size).toBe(commands.length);
  });

  it('keeps the original copy for the commands shown in the composer menu', () => {
    expect(findCommand('/review')).toMatchObject({
      label: 'Run code review',
      description: 'Review changes in the current session. ',
      surfaces: [],
    });
    expect(findCommand('/mcp')).toMatchObject({
      label: 'Manage MCP servers',
      description: 'Manage MCP servers in this session.',
    });
    expect(findCommand('/pr-open')).toMatchObject({
      label: 'Open pull request',
      description: 'Opens a pull request with the current session changes. ',
    });
    expect(findCommand('/pr-merge')).toMatchObject({
      label: 'Merge pull request',
      description: 'Merges the current pull request.',
    });
    expect(findCommand('/pr-request-changes')).toMatchObject({
      label: 'Submit review: request changes',
      description: 'Requests changes on the current pull request.',
    });
    expect(findCommand('/pr-approve')).toMatchObject({
      label: 'Submit review: approve',
      description: 'Approves the current pull request.',
    });
    expect(findCommand('/pr-review-comment')).toMatchObject({
      label: 'Submit review: comment',
      description: 'Submits a comment-only pull request review.',
    });
    expect(findCommand('/rubber-duck')).toMatchObject({
      label: 'Get an independent critique',
      description:
        'Dispatch the rubber-duck sub-agent for an independent critique of the current approach, plan, or recent work.',
      surfaces: ['workspace', 'chat', 'home', 'draft'],
    });
    expect(findCommand('/clear')).toMatchObject({
      label: 'Clear session',
      description: 'Clears the current transcript and starts fresh in this session.',
    });
    expect(findCommand('/reset')).toMatchObject({
      label: 'Reset session',
      description: 'Alias for /clear. Starts a fresh session here.',
    });
    expect(findCommand('/new')).toMatchObject({
      label: 'New session',
      description: 'Alias for /clear. Starts a fresh session here.',
    });
    expect(findCommand('/rename')).toMatchObject({
      label: 'Rename',
      description: 'Renames the current chat or session.',
    });
    expect(findCommand('/fork')).toMatchObject({
      label: 'Fork session',
      description:
        'Forks the current session at the latest turn, then optionally sends a follow-up prompt.',
    });
    expect(findCommand('/merge-to-parent')).toMatchObject({
      label: 'Merge to parent',
      description: "Starts a merge of this fork's changes back into its parent session.",
    });
  });

  it('restores the entries missing from the previous extraction', () => {
    expect(findCommand('/pr-fix-checks')).toMatchObject({
      label: 'Fix failing checks',
      description: 'Runs a prompt to fix failing pull request checks.',
    });
    expect(findCommand('/pr-resolve-comment')).toMatchObject({
      label: 'Resolve review comment',
      hidden: true,
    });
    expect(findCommand('/pr-resolve-comments')).toMatchObject({
      label: 'Resolve review comments',
    });
    expect(findCommand('/mcp reload')).toMatchObject({
      label: 'Reload MCP servers',
      description: 'Reconnect MCP servers in this session.',
    });
    expect(findCommand('/goal')).toMatchObject({
      label: 'Set autopilot goal',
      description: 'Set a persistent objective for autopilot to work towards.',
    });
    expect(findCommand('/autopilot')).toMatchObject({
      label: 'Set autopilot goal',
      description: 'Alias for /goal. Set a persistent objective for autopilot to work towards.',
    });
    for (const command of [
      '/chronicle standup',
      '/chronicle search',
      '/chronicle tips',
      '/chronicle cost-tips',
      '/chronicle improve',
      '/chronicle reindex',
    ]) {
      const entry = findCommand(command);
      expect(entry, command).toBeDefined();
      expect(entry?.surfaces).toEqual(['workspace', 'chat', 'home', 'draft']);
    }
  });

  it('keeps the original keywords, hidden and staffOnly flags', () => {
    expect(findCommand('/review')?.keywords).toEqual([
      'review',
      'code review',
      'self-review',
      'findings',
    ]);
    expect(findCommand('/blame')?.staffOnly).toBe(true);
    expect(findCommand('/blame')?.surfaces).toEqual(['workspace']);
    expect(findCommand('/gist')?.hidden).toBe(true);
    expect(findCommand('/issue-fix')?.surfaces).toEqual(['draft']);
    expect(findCommand('/restart-session')?.surfaces).toEqual(['chat']);
  });
});

describe('filterSlashCommands', () => {
  it('returns every visible command in registry order for an empty or slash-only query', () => {
    const all = filterSlashCommands('');
    const visible = SLASH_COMMANDS.filter((entry) => !entry.hidden && !entry.staffOnly);
    expect(all.map((entry) => entry.command)).toEqual(visible.map((entry) => entry.command));
    expect(all).toHaveLength(70);
    expect(filterSlashCommands('/').map((entry) => entry.command)).toEqual(
      all.map((entry) => entry.command),
    );
  });

  it('never lists hidden or staffOnly commands', () => {
    const commands = filterSlashCommands('').map((entry) => entry.command);
    expect(commands).not.toContain('/gist');
    expect(commands).not.toContain('/pr-resolve-comment');
    expect(commands).not.toContain('/blame');
  });

  it('ranks command prefix matches before substring and fuzzy matches', () => {
    const result = filterSlashCommands('rev').map((entry) => entry.command);
    expect(result[0]).toBe('/review');
    expect(result.indexOf('/pr-review-comment')).toBeGreaterThan(0);
    expect(result.indexOf('/pr-review-comment')).toBeLessThan(result.indexOf('/pr-resolve-comments'));
  });

  it('matches after the leading slash and is case-insensitive', () => {
    expect(filterSlashCommands('/PR-APPROVE')[0].command).toBe('/pr-approve');
    expect(filterSlashCommands('  Pr-Open ')[0].command).toBe('/pr-open');
  });

  it('falls back to label, description and keywords matches', () => {
    const byLabel = filterSlashCommands('automatic approvals').map((entry) => entry.command);
    expect(byLabel).toContain('/allow-all-tools');
    expect(byLabel).toContain('/yolo');

    const byKeyword = filterSlashCommands('findings').map((entry) => entry.command);
    expect(byKeyword[0]).toBe('/review');
  });

  it('orders command matches by single-character length difference on equal rank', () => {
    const result = filterSlashCommands('pr').map((entry) => entry.command);
    expect(result.slice(0, 2)).toEqual(['/pr-open', '/pr-merge']);
  });

  it('applies surface restrictions and maps workspace variants', () => {
    const home = filterSlashCommands('', 'home').map((entry) => entry.command);
    expect(home).toContain('/rubber-duck');
    expect(home).toContain('/clear');
    expect(home).not.toContain('/issue-fix');
    expect(home).not.toContain('/security-review');

    const chat = filterSlashCommands('', 'chat').map((entry) => entry.command);
    expect(chat).toContain('/restart-session');
    expect(chat).toContain('/ask');
    expect(chat).not.toContain('/permissions');

    const draft = filterSlashCommands('', 'draft').map((entry) => entry.command);
    expect(draft).toContain('/issue-fix');
    expect(draft).toContain('/permissions');
    expect(draft).not.toContain('/ask');

    const workspace = filterSlashCommands('', 'workspace').map((entry) => entry.command);
    expect(workspace).toContain('/security-review');
    expect(workspace).not.toContain('/issue-fix');

    const cloud = filterSlashCommands('', 'cloud-workspace').map((entry) => entry.command);
    expect(cloud).toContain('/security-review');
    expect(filterSlashCommands('', 'folder-workspace').map((entry) => entry.command)).toContain(
      '/security-review',
    );
  });
});
