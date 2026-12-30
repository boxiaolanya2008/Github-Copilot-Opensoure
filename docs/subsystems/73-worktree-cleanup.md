# 73 — Worktree cleanup（R7-09）

Owned paths: `scripts/cleanup-worktrees.mjs`, `tests/cleanup-worktrees.test.ts`, `docs/research/73-worktree-cleanup.md`.

## Purpose

Safely remove linked git worktrees created for orchestration branches (`<repo>-feat-*` sibling folders) without
touching the main repository or plain folders. Research notes and the full safety rules are in
`docs/research/73-worktree-cleanup.md`.

## CLI

```
node scripts/cleanup-worktrees.mjs [--apply] [--branches-only] [--merged-only] [--yes] [--root <path>]
node scripts/cleanup-worktrees.mjs --help
```

- Default: dry run — lists linked worktrees that would be removed and skipped entries with reasons.
- `--apply`: runs `git worktree remove --force <path>` per target; on failure falls back to `fs.rmSync(path, { recursive: true, force: true })` + `git worktree prune`.
- `--branches-only`: also `git branch -D <branch>` for each removed worktree's branch (default keeps branches).
- `--merged-only`: restricts cleanup to worktrees whose branch appears in `git branch --merged master`; detached HEAD is skipped.
- `--yes` / `-y`: skip the interactive confirmation (required when stdin is not a TTY).
- `--root <path>`: repository to run git in (default: current directory).

Exit codes: 0 success/dry-run, 1 aborted or some target failed, 2 usage or git error.

## Exported functions (for tests)

| Export | Behavior |
|---|---|
| `parseWorktreePorcelain(text)` | Parses `git worktree list --porcelain` into `{ path, head, branch, detached, bare, locked, prunable, isMain }[]`; first entry is main; branch drops `refs/heads/`. |
| `isUnsafeTarget(targetPath, mainPath)` | True when target is empty, a filesystem root, equal to main, or an ancestor of main (contains main). Case-insensitive on win32. |
| `parseMergedBranches(text)` | Parses `git branch --merged` output into a Set, stripping `*`/`+` markers. |
| `buildCleanupPlan(worktrees, opts)` | Non-main linked worktrees only; skips unsafe paths (`unsafe-path`), unmerged (`branch-not-merged`) and detached (`detached-head`) when `mergedOnly`; sets `deleteBranch` when `branchesOnly`. |
| `runCleanupPlan(plan, ops)` | Executes injectable `removeWorktree` / `removeDir` / `prune` / `deleteBranch`; falls back to rm + prune on remove failure; records per-target errors. |
| `parseArgs(argv)` / `usage()` | CLI flag parsing and help text. |

## Safety invariants

- Input is exclusively `git worktree list --porcelain`; folders not registered as worktrees are never touched.
- Main worktree, its ancestors and drive roots are refused before any git call.
- All git commands run with `-C <mainPath>`.
- Nothing is deleted without `--apply`, and `--apply` without `--yes` requires typing `yes` on a TTY.

## Verification

```
npx vitest run tests/cleanup-worktrees.test.ts
node scripts/cleanup-worktrees.mjs --help
node scripts/cleanup-worktrees.mjs                 # dry run
node scripts/cleanup-worktrees.mjs --merged-only   # dry run, merged branches only
```

Do not run `--apply` during active orchestration; the coordinator runs it after all workers are done.
