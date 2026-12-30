import { describe, expect, it } from 'vitest';
import {
  buildCleanupPlan,
  isUnsafeTarget,
  parseArgs,
  parseMergedBranches,
  parseWorktreePorcelain,
  runCleanupPlan,
  usage,
} from '../scripts/cleanup-worktrees.mjs';

const PORCELAIN = [
  'worktree D:/31702/github-copilot-opensoure',
  'HEAD 848fb9d51a91c14aabc78310533b941580b4e13a',
  'branch refs/heads/master',
  '',
  'worktree D:/31702/github-copilot-opensoure-feat-r2-01-composer-popup',
  'HEAD 10187e9301358207aeee01e9ca91ceb173e92de4',
  'branch refs/heads/feat/r2-01-composer-popup',
  '',
  'worktree D:/31702/github-copilot-opensoure-feat-wip',
  'HEAD 2222222222222222222222222222222222222222',
  'detached',
  '',
  'worktree D:/31702/github-copilot-opensoure-feat-gone',
  'HEAD 3333333333333333333333333333333333333333',
  'branch refs/heads/feat/gone',
  'prunable gitdir file points to non-existent location',
  '',
].join('\n');

describe('parseWorktreePorcelain', () => {
  it('parses main, linked, detached and prunable worktrees', () => {
    const list = parseWorktreePorcelain(PORCELAIN);
    expect(list).toHaveLength(4);
    expect(list[0]).toMatchObject({ path: 'D:/31702/github-copilot-opensoure', branch: 'master', isMain: true, detached: false });
    expect(list[1]).toMatchObject({ branch: 'feat/r2-01-composer-popup', isMain: false });
    expect(list[2]).toMatchObject({ branch: null, detached: true });
    expect(list[3]).toMatchObject({ branch: 'feat/gone', prunable: 'gitdir file points to non-existent location' });
  });

  it('handles CRLF output and empty input', () => {
    expect(parseWorktreePorcelain(PORCELAIN.replace(/\n/g, '\r\n'))).toHaveLength(4);
    expect(parseWorktreePorcelain('')).toEqual([]);
  });
});

describe('parseMergedBranches', () => {
  it('strips branch markers and ignores blank lines', () => {
    const set = parseMergedBranches('  master\n+ feat/r2-01-composer-popup\n* current\n\n');
    expect([...set]).toEqual(['master', 'feat/r2-01-composer-popup', 'current']);
  });
});

describe('isUnsafeTarget', () => {
  const main = 'D:/31702/github-copilot-opensoure';
  it('refuses the main repo itself and its ancestors', () => {
    expect(isUnsafeTarget(main, main)).toBe(true);
    expect(isUnsafeTarget('D:/31702', main)).toBe(true);
    expect(isUnsafeTarget('D:/', main)).toBe(true);
  });
  it('refuses filesystem roots and empty paths', () => {
    expect(isUnsafeTarget('D:/', main)).toBe(true);
    expect(isUnsafeTarget('', main)).toBe(true);
    expect(isUnsafeTarget(main, '')).toBe(true);
  });
  it('accepts sibling worktree folders', () => {
    expect(isUnsafeTarget('D:/31702/github-copilot-opensoure-feat-r2-01', main)).toBe(false);
    expect(isUnsafeTarget('D:/31702/github-copilot-opensoure.wt', main)).toBe(false);
  });
  it('is case-insensitive on win32-style paths', () => {
    if (process.platform === 'win32') {
      expect(isUnsafeTarget('d:/31702/GITHUB-COPILOT-OPENSOURE', main)).toBe(true);
    }
  });
});

describe('buildCleanupPlan', () => {
  const worktrees = parseWorktreePorcelain(PORCELAIN);
  it('selects only linked worktrees by default and keeps branches', () => {
    const plan = buildCleanupPlan(worktrees);
    expect(plan.mainPath).toBe('D:/31702/github-copilot-opensoure');
    expect(plan.targets.map((t: { path: string }) => t.path)).toEqual([
      'D:/31702/github-copilot-opensoure-feat-r2-01-composer-popup',
      'D:/31702/github-copilot-opensoure-feat-wip',
      'D:/31702/github-copilot-opensoure-feat-gone',
    ]);
    expect(plan.targets.every((t: { deleteBranch: boolean }) => !t.deleteBranch)).toBe(true);
    expect(plan.skipped).toEqual([]);
  });
  it('marks branches for deletion with branchesOnly', () => {
    const plan = buildCleanupPlan(worktrees, { branchesOnly: true });
    expect(plan.targets.map((t: { deleteBranch: boolean }) => t.deleteBranch)).toEqual([true, false, true]);
  });
  it('filters to branches merged into master with mergedOnly', () => {
    const merged = parseMergedBranches('master\nfeat/r2-01-composer-popup\n');
    const plan = buildCleanupPlan(worktrees, { mergedOnly: true, mergedBranches: merged, branchesOnly: true });
    expect(plan.targets).toHaveLength(1);
    expect(plan.targets[0]).toMatchObject({ branch: 'feat/r2-01-composer-popup', deleteBranch: true });
    expect(plan.skipped.map((s: { reason: string }) => s.reason)).toEqual(['detached-head', 'branch-not-merged']);
  });
  it('skips a linked worktree whose path is unsafe', () => {
    const forged = [
      { path: 'D:/31702/github-copilot-opensoure', branch: 'master', detached: false, isMain: true },
      { path: 'D:/31702/github-copilot-opensoure', branch: 'evil', detached: false, isMain: false },
      { path: 'D:/31702', branch: 'feat/ancestor', detached: false, isMain: false },
      { path: 'D:/31702/github-copilot-opensoure-feat-ok', branch: 'feat/ok', detached: false, isMain: false },
    ];
    const plan = buildCleanupPlan(forged);
    expect(plan.targets.map((t: { path: string }) => t.path)).toEqual(['D:/31702/github-copilot-opensoure-feat-ok']);
    expect(plan.skipped.map((s: { reason: string }) => s.reason)).toEqual(['unsafe-path', 'unsafe-path']);
  });
});

describe('runCleanupPlan', () => {
  const plan = buildCleanupPlan(parseWorktreePorcelain(PORCELAIN), { branchesOnly: true });

  it('removes worktrees through git and deletes branches when requested', () => {
    const calls: string[] = [];
    const results = runCleanupPlan(plan, {
      removeWorktree: (p: string) => calls.push(`remove:${p}`),
      removeDir: (p: string) => calls.push(`rm:${p}`),
      prune: () => calls.push('prune'),
      deleteBranch: (b: string) => calls.push(`branch:${b}`),
    });
    expect(calls).toEqual([
      'remove:D:/31702/github-copilot-opensoure-feat-r2-01-composer-popup',
      'branch:feat/r2-01-composer-popup',
      'remove:D:/31702/github-copilot-opensoure-feat-wip',
      'remove:D:/31702/github-copilot-opensoure-feat-gone',
      'branch:feat/gone',
    ]);
    expect(results.every((r: { removedWorktree: boolean }) => r.removedWorktree)).toBe(true);
    expect(results.map((r: { branchDeleted: boolean }) => r.branchDeleted)).toEqual([true, false, true]);
  });

  it('falls back to fs.rmSync and prune when git worktree remove fails', () => {
    const calls: string[] = [];
    const results = runCleanupPlan(plan, {
      removeWorktree: (p: string) => {
        calls.push(`remove:${p}`);
        if (p.includes('feat-gone')) throw new Error('not a working tree');
      },
      removeDir: (p: string) => calls.push(`rm:${p}`),
      prune: () => calls.push('prune'),
      deleteBranch: (b: string) => calls.push(`branch:${b}`),
    });
    const gone = results.find((r: { path: string }) => r.path.includes('feat-gone'));
    expect(gone).toMatchObject({ removedWorktree: false, removedDir: true, pruned: true, branchDeleted: true });
    expect(gone.errors[0]).toContain('worktree-remove');
    expect(calls).toContain('rm:D:/31702/github-copilot-opensoure-feat-gone');
    expect(calls).toContain('prune');
  });

  it('records branch deletion failures without losing the worktree removal result', () => {
    const results = runCleanupPlan({ ...plan, targets: [plan.targets[0]] }, {
      removeWorktree: () => {},
      deleteBranch: () => {
        throw new Error('branch is checked out');
      },
    });
    expect(results[0]).toMatchObject({ removedWorktree: true, branchDeleted: false });
    expect(results[0].errors[0]).toContain('branch:');
  });
});

describe('parseArgs / usage', () => {
  it('parses flags and --root', () => {
    expect(parseArgs(['--apply', '--merged-only', '--branches-only', '--yes', '--root', 'D:/repo'])).toEqual({
      apply: true,
      mergedOnly: true,
      branchesOnly: true,
      yes: true,
      help: false,
      root: 'D:/repo',
    });
    expect(parseArgs(['--root=D:/repo', '-h'])).toMatchObject({ root: 'D:/repo', help: true });
  });
  it('rejects unknown arguments', () => {
    expect(() => parseArgs(['--nope'])).toThrow(/unknown argument/);
  });
  it('documents all options in usage', () => {
    const text = usage();
    for (const flag of ['--apply', '--branches-only', '--merged-only', '--yes', '--root', '--help']) {
      expect(text).toContain(flag);
    }
  });
});
