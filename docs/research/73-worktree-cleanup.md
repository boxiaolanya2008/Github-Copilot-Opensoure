# 73 — Worktree 清理调研（R7-09）

## 现状（`git worktree list --porcelain` 实测，2026-12-30）

- 主工作树：`D:/31702/github-copilot-opensoure`（`master`）。
- 其余 166 个条目全部是并列的 linked worktree，目录名为 `<repo>-<branch 以 - 连接>`，例如
  `github-copilot-opensoure-feat-r2-01-composer-popup`，各自检出 `feat/...` 分支。
- 这些目录由 `git worktree add` 创建，git 知道每一个的归属（`worktree` / `HEAD` / `branch` 行；
  目录丢失的条目会带 `prunable` 行）。因此清理必须以 porcelain 列表为唯一输入，不能按目录名通配符删除。
- `git branch --merged master` 可列出已合并到 master 的分支（当前 149 个），未合并的分支需要显式保留或人工确认。

## 清理策略

1. 默认 dry-run：只打印将删除的 linked worktree 路径与分支，不做任何修改。
2. `--apply`：对每个 linked worktree 执行 `git worktree remove --force <path>`；失败（例如目录已被删、gitdir 失效）则
   `fs.rmSync(path, { recursive: true, force: true })` 后执行 `git worktree prune`。
3. `--merged-only`：先用 `git branch --merged master` 取已合并分支集合，只清理分支在集合内的 worktree；detached HEAD 一律跳过。
4. `--branches-only`：在移除 worktree 后额外 `git branch -D <branch>` 删除对应分支；默认保留分支。
5. 非交互：`--apply` 且无 `--yes` 时要求终端确认（输入 `yes`）；stdin 非 TTY 时直接拒绝并退出码 2。

## 安全规则

- 只处理 porcelain 中非首项的 linked worktree；主工作树本身永不进入计划。
- 拒绝路径等于主工作树、是主工作树祖先（包含主工作树）、或为文件系统根目录；路径比较在 Windows 上大小写不敏感。
- 不在工作树列表里的普通文件夹（即使名字形如 `*-feat-*`）永远不会被触碰。
- 主仓库路径取自 porcelain 第一项，所有 git 子命令都用 `git -C <mainPath>` 执行，与脚本所在目录无关。
- 脚本不修改工作树内的任何文件，也不 push/pull；删除分支仅在显式 `--branches-only` 时发生，且用 `-D`
  是因为用户已经显式确认清理（未合并保护由 `--merged-only` 提供）。
