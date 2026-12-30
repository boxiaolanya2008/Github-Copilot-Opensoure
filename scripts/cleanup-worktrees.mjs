#!/usr/bin/env node
// Safe cleanup for linked git worktrees (e.g. `<repo>-feat-*` folders) created during orchestration.
// The main worktree is never removed; only paths reported by `git worktree list --porcelain` are touched.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { pathToFileURL } from 'node:url';

export function parseWorktreePorcelain(text) {
  const entries = [];
  let current = null;
  const flush = () => {
    if (!current) return;
    const branch = current.branch ? current.branch.replace(/^refs\/heads\//, '') : null;
    entries.push({
      path: current.path,
      head: current.head || null,
      branch,
      detached: Boolean(current.detached),
      bare: Boolean(current.bare),
      locked: current.locked || null,
      prunable: current.prunable || null,
      isMain: false,
    });
    current = null;
  };
  for (const rawLine of String(text).split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    if (!line.trim()) continue;
    const space = line.indexOf(' ');
    const key = space === -1 ? line : line.slice(0, space);
    const value = space === -1 ? '' : line.slice(space + 1);
    if (key === 'worktree') {
      flush();
      current = { path: value };
    } else if (!current) {
      continue;
    } else if (key === 'HEAD') {
      current.head = value;
    } else if (key === 'branch') {
      current.branch = value;
    } else if (key === 'detached') {
      current.detached = true;
    } else if (key === 'bare') {
      current.bare = true;
    } else if (key === 'locked') {
      current.locked = value || 'locked';
    } else if (key === 'prunable') {
      current.prunable = value || 'prunable';
    }
  }
  flush();
  if (entries.length > 0) entries[0].isMain = true;
  return entries;
}

function normalizeForCompare(p) {
  if (!p) return '';
  const resolved = path.resolve(p);
  const normalized = resolved.replace(/[\\/]+$/, '') || resolved;
  return process.platform === 'win32' ? normalized.toLowerCase() : normalized;
}

function isSameOrAncestor(candidate, target) {
  const c = normalizeForCompare(candidate);
  const t = normalizeForCompare(target);
  if (!c || !t) return false;
  if (c === t) return true;
  const withSep = c.endsWith(path.sep) ? c : c + path.sep;
  return t.startsWith(withSep);
}

export function isUnsafeTarget(targetPath, mainPath) {
  if (!targetPath || !mainPath) return true;
  const resolved = path.resolve(targetPath);
  if (path.dirname(resolved) === resolved) return true;
  return isSameOrAncestor(resolved, mainPath);
}

export function parseMergedBranches(text) {
  const set = new Set();
  for (const rawLine of String(text).split(/\r?\n/)) {
    const name = rawLine.replace(/^[*+]\s*/, '').trim();
    if (name) set.add(name);
  }
  return set;
}

export function buildCleanupPlan(worktrees, options = {}) {
  const { mergedOnly = false, mergedBranches = new Set(), branchesOnly = false } = options;
  const main = worktrees.find((w) => w.isMain) || worktrees[0] || null;
  const mainPath = main ? main.path : null;
  const targets = [];
  const skipped = [];
  for (const wt of worktrees) {
    if (wt.isMain) continue;
    if (isUnsafeTarget(wt.path, mainPath)) {
      skipped.push({ path: wt.path, branch: wt.branch, reason: 'unsafe-path' });
      continue;
    }
    if (mergedOnly) {
      if (!wt.branch) {
        skipped.push({ path: wt.path, branch: wt.branch, reason: 'detached-head' });
        continue;
      }
      if (!mergedBranches.has(wt.branch)) {
        skipped.push({ path: wt.path, branch: wt.branch, reason: 'branch-not-merged' });
        continue;
      }
    }
    targets.push({
      path: wt.path,
      branch: wt.branch,
      deleteBranch: Boolean(branchesOnly && wt.branch),
      prunable: Boolean(wt.prunable),
    });
  }
  return { mainPath, targets, skipped };
}

export function runCleanupPlan(plan, ops = {}) {
  const removeWorktree =
    ops.removeWorktree ||
    ((wtPath) => {
      execFileSync('git', ['-C', plan.mainPath, 'worktree', 'remove', '--force', wtPath], { stdio: 'pipe' });
    });
  const removeDir =
    ops.removeDir ||
    ((dir) => {
      fs.rmSync(dir, { recursive: true, force: true });
    });
  const prune =
    ops.prune ||
    (() => {
      execFileSync('git', ['-C', plan.mainPath, 'worktree', 'prune'], { stdio: 'pipe' });
    });
  const deleteBranch =
    ops.deleteBranch ||
    ((branch) => {
      execFileSync('git', ['-C', plan.mainPath, 'branch', '-D', branch], { stdio: 'pipe' });
    });

  const results = [];
  for (const target of plan.targets) {
    const result = { path: target.path, branch: target.branch, removedWorktree: false, removedDir: false, pruned: false, branchDeleted: false, errors: [] };
    try {
      removeWorktree(target.path);
      result.removedWorktree = true;
    } catch (err) {
      result.errors.push(`worktree-remove: ${err?.message || err}`);
      try {
        removeDir(target.path);
        result.removedDir = true;
      } catch (rmErr) {
        result.errors.push(`rm: ${rmErr?.message || rmErr}`);
      }
      try {
        prune();
        result.pruned = true;
      } catch (pruneErr) {
        result.errors.push(`prune: ${pruneErr?.message || pruneErr}`);
      }
    }
    if (target.deleteBranch && target.branch) {
      try {
        deleteBranch(target.branch);
        result.branchDeleted = true;
      } catch (branchErr) {
        result.errors.push(`branch: ${branchErr?.message || branchErr}`);
      }
    }
    results.push(result);
  }
  return results;
}

export function parseArgs(argv) {
  const opts = { apply: false, mergedOnly: false, branchesOnly: false, yes: false, help: false, root: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--apply') opts.apply = true;
    else if (arg === '--merged-only') opts.mergedOnly = true;
    else if (arg === '--branches-only') opts.branchesOnly = true;
    else if (arg === '--yes' || arg === '-y') opts.yes = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--root') {
      opts.root = argv[i + 1] || null;
      i += 1;
    } else if (arg.startsWith('--root=')) opts.root = arg.slice('--root='.length);
    else throw new Error(`unknown argument: ${arg}`);
  }
  return opts;
}

export function usage() {
  return [
    'Usage: node scripts/cleanup-worktrees.mjs [options]',
    '',
    'Safely removes linked git worktrees (never the main repository or plain folders).',
    'Default is a dry run that only lists what would be removed.',
    '',
    'Options:',
    '  --apply            Actually remove each linked worktree (git worktree remove --force,',
    '                     falling back to fs.rmSync + git worktree prune).',
    '  --branches-only    Also delete the branch of each removed worktree (git branch -D).',
    '                     By default branches are kept.',
    '  --merged-only      Only clean worktrees whose branch is merged into master.',
    '  --yes, -y          Skip the interactive confirmation prompt (required when stdin is not a TTY).',
    '  --root <path>      Repository to run git in (default: current directory).',
    '  --help, -h         Show this help.',
    '',
    'Safety rules:',
    '  - Only paths reported by `git worktree list --porcelain` as linked worktrees are touched.',
    '  - The main worktree path, its ancestors and filesystem roots are always refused.',
    '  - Without --apply nothing is deleted; without --yes --apply asks for confirmation.',
  ].join('\n');
}

function gitOutput(root, args) {
  return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function confirm(prompt) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(prompt, (answer) => {
      rl.close();
      resolve(answer.trim().toLowerCase() === 'yes');
    });
  });
}

async function main(argv) {
  let opts;
  try {
    opts = parseArgs(argv);
  } catch (err) {
    console.error(String(err.message || err));
    console.error(usage());
    return 2;
  }
  if (opts.help) {
    console.log(usage());
    return 0;
  }
  const root = path.resolve(opts.root || process.cwd());
  let porcelain;
  try {
    porcelain = gitOutput(root, ['worktree', 'list', '--porcelain']);
  } catch (err) {
    console.error(`failed to list worktrees in ${root}: ${err?.stderr?.toString?.() || err.message || err}`);
    return 2;
  }
  const worktrees = parseWorktreePorcelain(porcelain);
  let mergedBranches = new Set();
  if (opts.mergedOnly) {
    try {
      mergedBranches = parseMergedBranches(gitOutput(root, ['branch', '--merged', 'master']));
    } catch (err) {
      mergedBranches = parseMergedBranches(gitOutput(root, ['branch', '--merged', 'main']));
    }
  }
  const plan = buildCleanupPlan(worktrees, {
    mergedOnly: opts.mergedOnly,
    mergedBranches,
    branchesOnly: opts.branchesOnly,
  });

  const mode = opts.apply ? 'APPLY' : 'DRY-RUN';
  console.log(`[${mode}] main worktree: ${plan.mainPath}`);
  if (plan.targets.length === 0) {
    console.log('nothing to clean');
  } else {
    console.log(`${opts.apply ? 'removing' : 'would remove'} ${plan.targets.length} linked worktree(s):`);
    for (const t of plan.targets) {
      const branchNote = t.branch ? `branch ${t.branch}${t.deleteBranch ? ' (delete)' : ' (keep)'}` : 'detached HEAD';
      console.log(`  - ${t.path} [${branchNote}]${t.prunable ? ' (prunable)' : ''}`);
    }
  }
  if (plan.skipped.length > 0) {
    console.log(`skipped ${plan.skipped.length}:`);
    for (const s of plan.skipped) console.log(`  - ${s.path} [${s.branch || 'detached'}] (${s.reason})`);
  }

  if (!opts.apply || plan.targets.length === 0) {
    if (!opts.apply && plan.targets.length > 0) console.log('dry run: re-run with --apply (and --yes) to remove them');
    return 0;
  }
  if (!opts.yes) {
    if (!process.stdin.isTTY) {
      console.error('refusing to apply without --yes (stdin is not interactive)');
      return 2;
    }
    const ok = await confirm(`Remove ${plan.targets.length} worktree(s)? Type "yes" to continue: `);
    if (!ok) {
      console.log('aborted');
      return 1;
    }
  }

  const results = runCleanupPlan(plan);
  let okCount = 0;
  let failCount = 0;
  let branchCount = 0;
  for (const r of results) {
    const failed = r.errors.length > 0 && !r.removedWorktree && !r.removedDir;
    if (failed) failCount += 1;
    else okCount += 1;
    if (r.branchDeleted) branchCount += 1;
    const how = r.removedWorktree ? 'worktree-remove' : r.removedDir ? 'rm+prune' : 'failed';
    console.log(`${failed ? 'FAIL' : 'ok  '} ${r.path}${r.branch ? ` [${r.branch}${r.branchDeleted ? ' deleted' : ''}]` : ''} (${how})`);
    for (const e of r.errors) console.log(`     ${e}`);
  }
  console.log(`summary: ${okCount} removed, ${failCount} failed, ${branchCount} branch(es) deleted, ${plan.skipped.length} skipped`);
  return failCount > 0 ? 1 : 0;
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isDirectRun) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
