# S13 Git / Diff 子系统

负责范围：共享 diff 算法与契约、后端真实本地 Git 命令、前端差异视图组件。视觉与 class 以 `docs/research/13-git-diff.md` 抽取的原版 `DiffSurfaceV4` / `DiffViewer` 为准；原版样式文件已按领域重命名：`DiffSurfaceV4-BGsAOV3i.css` → `styles/original/diff-surface.css`，`DiffViewer-B4azO_hV.css` → `styles/original/diff-viewer.css`。

所有 Git 数据来自真实本地仓库：按 `workspace_id` 从 `records` 表 `workspaces` 集合读取记录的 `path`，用 `child_process.execFile('git', ...)` 执行命令。无演示仓库、无内联种子、无内存伪造提交。无 workspace / 非 Git 目录 / 无变更时返回明确错误或真实空态。

## 文件清单

| 文件 | 职责 |
|---|---|
| `shared/src/domain/git.ts` | 领域类型（`GitStatus`、`GitBranch`、`GitCommit`、`GitFileChange`、`GitDiffResult`、`GitChangesResult`、`GitCheckoutResult`、`GitStageResult`、`GitDiscardResult`、`DiffDocumentManifest`、`DiffRow`、`ParsedFileDiff`、`InlineReviewComment` 等）、命令名常量 `GIT_COMMANDS`（含 `git.*` 别名）、diff 解析/构造纯函数 |
| `backend/src/commands/git.ts` | `registerCommands(registry, { db, broadcast })`，注册真实 Git 命令，`registry.has` 守卫；评论持久化在 `records/git_review_comments`；diff 文档缓存在进程内 Map（最多 40 个） |
| `frontend/src/features/diff/index.tsx` | 统一导出（`DiffViewer`、`DiffStat`、`DiffHunkView`、`InlineCommentCard`、`DiffFileList` 等）与默认导出 `DiffViewer` |
| `frontend/src/features/diff/DiffViewer.tsx` | 真实数据加载（manifest + rows + comments）、刷新按钮与 `git_status_result` 自动刷新、加载/错误/空态/未选工作区态、文件列表 + 表面布局 |
| `frontend/src/features/diff/DiffSurface.tsx` | `.diff-surface-v4` 表面：吸顶文件头、hunk 折叠、行内评论挂载、横向滚动测量 |
| `frontend/src/features/diff/DiffHunkView.tsx` / `DiffFileHeader.tsx` / `DiffFileList.tsx` / `DiffStat.tsx` / `DiffHorizontalScrollbar.tsx` / `InlineCommentCard.tsx` | 行号/±着色/hunk 折叠等展示组件 |
| `frontend/src/features/diff/gitClient.ts` | `wsInvoke` 封装（`@/protocol/client`） |
| `frontend/src/features/diff/README.md` | 模块说明 |

## 共享 diff 算法（`shared/src/domain/git.ts`）

- `splitLines(text)`、`computeLineDiff(original, modified, options)`、`buildHunks(lines, contextLines)`、`buildUnifiedDiff(original, modified, options)`：保留原有文本 diff 纯函数。
- `parseUnifiedDiff(patch)`：状态机解析多文件补丁，按 hunk 头行数精确消费 body，返回 `ParsedFileDiff[]`（含 `hunks`、`lines` 行号、`additions`/`deletions`）。
- `parseHunkHeader(header)`、`buildDiffRowsForFile(filePath, original, modified, options)`、`diffStats`、`maxLineNumber`、`summarizeStats`、`hashText`。
- `buildDiffDocumentFromPatch(patch, statuses)`（新增）：把 `git diff` 原始补丁转成 `DiffDocumentFile[]` + `DiffRow[]`（`hunk_header` + `code_line`，保留 git 自己的 hunk 边界与行号），供 `DiffSurface` 直接渲染；`statuses` 提供文件状态映射。

## 后端命令（`backend/src/commands/git.ts`）

命令均为 snake_case，保留原命令名并新增 `git.*` 别名（同一处理函数）：

| 命令（别名） | 行为 |
|---|---|
| `get_git_status`（`git.status`） | 真实 `git status --porcelain=v1 -z -uall` + `git diff --numstat HEAD`（未跟踪文件按行数计 additions）；返回 `GitStatus`（`currentBranch`、`upstream`、`ahead`/`behind` 来自 `rev-list --left-right --count`、`operation` 来自 `.git/MERGE_HEAD` 等、`conflictPaths`、`files`） |
| `git.changes` | 返回 `{ workspace_id, mode, baseBranch, changes, stats }`；`mode`：`uncommitted`/`all`（工作区相对 HEAD）、`branch`（相对基线 `merge-base`，基线取 workspace.baseBranch、`origin/HEAD`、`main`、`master`）、`lastcommit`/`commit`（`diff-tree --root`，可带 `commit_sha`）、`conflicts`（未合并项） |
| `get_workspace_changes_summary` | 同 `git.changes`，附加 `status:'ready'` 与 `generated_at` |
| `git.diff` | `{ workspace_id, path?, paths?, staged?, mode?, commit_sha?, ignore_whitespace?, context_lines? }` → `GitDiffResult`：`unified_diff` 为真实 `git diff`/`git show` 输出（新增/未跟踪文件用 `buildUnifiedDiff('', content)` 合成），`files` 为 `parseUnifiedDiff` 解析出的 hunks；`staged:true` 走 `git diff --cached` |
| `get_diff_document_manifest` | 按 `mode`/`commit_sha` 收集变更并逐文件生成补丁，`buildDiffDocumentFromPatch` 生成 `files`/`rows`，写入进程内文档缓存，返回 manifest（`document_id`、`revision_token`、`total_rows`、`chunk_size=200`、`initial_rows`） |
| `get_diff_document_rows` / `eager_load_diff_document_rows` | 按 `row_start`/`row_end` 或 `chunk_size` 分页返回缓存文档行 |
| `search_diff_document` | 在 `code_line` 行内检索（大小写可选、可排除文件、最多 500 条） |
| `resolve_diff_anchor` | 解析 `file:<path>` / `path:<path>` / `row:<n>` / `hunk:<n>` / 纯数字，返回 `row_index` 与 `overscan` 范围 |
| `get_expanded_diff_hunk` | 用更大 `-U` 上下文（`direction:'all'` 为整文件）重新获取该文件补丁并解析为行 |
| `get_workspace_file_diff` | 返回 `old_content`（`git show HEAD:<oldPath>`）、`new_content`（工作区文件）、`unified_diff`、`status`、`old_path`；带 `request_id` 时通过 `ctx.send` 发送 `workspace_file_diff` 事件 |
| `commit_workspace_branch` / `commit_workspace_files`（`git.commit`） | 真实 `git add -A [-- paths]` + `git commit -m <message>`；`user.name`/`user.email` 缺失时用参数 `author_name`/`author_email` 或 `Copilot <copilot@localhost>` 兜底（`-c` 传入）；无变更抛 `no_changes`；成功后广播 `git_status_result` 与 `workspace_changes` |
| `push_workspace_branch` / `pull_workspace_branch` | 真实 `git push` / `git pull --ff-only`，失败时抛出 git stderr（无远程/无上游为明确错误） |
| `check_workspace_safety` | 基于真实状态返回 `{ safe, has_uncommitted_changes, has_unpushed_commits }` |
| `list_workspace_commits`（`git.log`） | 真实 `git log`（默认 30 条，最多 500），每条含 `sha`、`message`、`summary`、`author`、`authorEmail`、`date`、`parents` 与 `git show --numstat` 统计的 `filesChanged`/`additions`/`deletions`；空仓库返回 `[]` |
| `get_branches`（`git.branches`） | `git for-each-ref refs/heads refs/remotes`，标注 `current`、`remote`、`isDefault`（`origin/HEAD` → `main`/`master` → 当前分支），支持 `query` 过滤 |
| `git.checkout` | `git checkout <branch>`；`create:true` 时 `git checkout -b <branch>`；分支名校验；成功后广播状态 |
| `git.stage` | `git add -A -- <paths>`；`staged:false`/`unstage:true` 时 `git reset HEAD -- <paths>`（无 HEAD 用 `git rm --cached`） |
| `git.discard` | 未跟踪文件直接删除；已跟踪文件 `git restore --staged --worktree -- <path>`（回退 `git checkout` + `git reset`） |
| `discard_workspace_file_draft` / `discard_all_workspace_file_drafts` | 调用 `git.discard` 逻辑丢弃单文件或全部未提交更改 |
| `get_inline_review_comments` / `save_inline_review_comment` / `delete_inline_review_comment` | 评论持久化在 `records` 集合 `git_review_comments`（id = `workspace_id`）；支持新增、`parent_id` 回复、带 `id` 更新 `resolved`/`body`/`outdated`、删除 |

`get_workspace_changes` / `subscribe_workspace_changes` / `unsubscribe_workspace_changes` 由 `backend/src/commands/workspaces.ts` 注册（返回 `WorkspaceChangesSnapshot`，同样基于真实 git 状态）；本模块通过 `git.changes` 提供 git 形状的变更列表。

### 错误码

- `invalid_params`：缺少 `workspace_id` 或参数非法（含 `../`、绝对路径、非法分支名）。
- `workspace_not_found`：`records/workspaces` 中没有该 workspace。
- `workspace_path_missing`：workspace 记录无 `path` 或目录不存在。
- `not_a_git_repository`：`git rev-parse --show-toplevel` 失败（明确提示 `This folder is not a Git repository.`）。
- `git_not_available`：PATH 上找不到 git。
- `git_error`：git 命令非零退出（附清理后的 stderr）。
- `no_changes`：提交时没有可提交变更。
- `commit_not_found` / `not_found`（diff 文档或文件不在变更中）。

## 前端组件

### `DiffViewer({ workspaceId?, path?, mode?, commitSha?, ignoreWhitespace?, wrapLines?, className?, style? })`

- `mode` 默认 `uncommitted`；不再有 `'demo'` 默认工作区。
- 未传 `workspaceId`：`data-state="no-workspace"` 空态（`No workspace selected` / `Open a local folder to view Git changes.`）。
- 加载：`get_diff_document_manifest(workspaceId, mode, …)` → 若 `initial_rows` 未覆盖 `total_rows` 用 `get_diff_document_rows` 补全 → `get_inline_review_comments`（失败降级为空列表）。
- 三态：
  - loading：`role="status" aria-label="Loading"`，文案 `Loading changes...`。
  - error：`Couldn't load changes.` + 后端错误消息（如 `This folder is not a Git repository.`）+ `Retry`；`data-state="error"`。
  - empty：`uncommitted`/`all` → `No uncommitted changes.`；`conflicts` → `No unresolved conflicts`；`lastcommit`/`commit` → `No changes in this commit`；其余 → `No files changed`；`data-state="empty"`。
- 就绪：左侧 `DiffFileList`（未传 `path` 时）+ `DiffSurface`。外层工具栏（摘要、刷新按钮）由宿主面板 `ChangesTab` 提供，不在本组件内重复渲染。
- 评论操作持久化：回复（`parent_id`）、Resolve/Unresolve（带 `id` 更新 `resolved`）、Delete 均调用真实命令并更新本地状态。
- 监听服务端事件 `git_status_result` / `workspace_changed`（匹配 `workspace_id`）自动刷新。

### `DiffSurface`

- 根节点复刻原版 `data-testid="diff-surface-v4"`、`data-selection-boundary="diff-content"`、`data-selectable="true"`、`data-select-all-scope=""`、`data-text-selection-mode="custom"`、`data-wrap`；背景按原版 `spacedFileBlocks`（`blockGapPx > 0`）切换 `bg-default` / 默认 `bg-muted`。
- 每个文件渲染吸顶 `diff-sticky-file-header` + `DiffFileHeader`；支持整文件折叠与 `Reviewed` 复选；`DiffFileHeader` 含 `Generated` 徽章与悬停显现的 `diff-file-header-trailing` 操作区。
- 每个 hunk 由 `DiffHunkView` 渲染：行号列（`old_line`/`new_line`）、± 行着色（`diff-row-add`/`diff-row-del`/`diff-row-ctx`）、符号列内 `.diff-line-selection-indicator`；hunk 头为原版纯展示行（`@@…@@` 包 `.diff-code-scroll-text`，notice 行加 `diff-row-hunk-notice` / 末行 `diff-row-hunk-notice-last`，无折叠箭头）。
- 传入 `onlyPath` 且没有对应文件时显示 `No files changed`（`data-testid="diff-no-file-changes"`）。
- `DiffFileList` 支持 `annotatedPaths`：无评论计数但存在批注时显示 `Has review annotations` 圆点。
- 行内评论按 `side` 与 `new_line`/`old_line` 匹配挂到对应代码行之后；未匹配评论渲染在文件尾部；横向滚动条与原版一致。

### 组件契约

- `DiffStat({ insertions, deletions, size?: 'small' | 'ui', className? })`、`DiffHunkView(...)`（新增 `isLastDisplayItem?`）、`DiffFileList(...)`（新增 `annotatedPaths?`）、`DiffFileHeader(...)`（新增 `isGenerated?`）、`DiffSurface(...)`（新增 `spacedFileBlocks?`）、`InlineCommentCard(...)`、`DiffHorizontalScrollbar(...)` 保持既有 props。
- `gitClient` 导出：`getDiffDocumentManifest`、`getDiffDocumentRows`、`getInlineReviewComments`、`getWorkspaceFileDiff`、`saveInlineReviewComment`、`deleteInlineReviewComment`、`getGitStatus`、`getBranches`、`getWorkspaceChanges`、`getWorkspaceChangesSummary`、`diffWorkspace`、`getWorkspaceCommits`、`stageWorkspacePaths`、`discardWorkspacePaths`、`discardWorkspaceFile`、`checkoutWorkspaceBranch`、`commitWorkspaceChanges`。

## 验证

- `npx tsc --noEmit -p shared`、`-p backend` 均 0 错误；`-p frontend` 中 `features/diff/**` 0 错误。
- 后端冒烟（tsx 临时脚本，临时 git 仓库 + `:memory:` 数据库）：`get_git_status`/`git.status` 干净状态 → 修改 + 未跟踪文件 → `git.changes`（additions/deletions 正确）→ `git.diff`（含 hunks、未跟踪合成 diff、staged `--cached` diff、unstage/restage）→ `get_diff_document_manifest`/`get_diff_document_rows`/`search_diff_document`/`get_workspace_file_diff`/`get_expanded_diff_hunk` → `git.commit` 只提交指定文件（`git.log` 统计正确、未跟踪保留）→ `commit_workspace_branch` 提交剩余并变干净 → 空提交抛 `no_changes` → `git.branches` / `git.checkout -b` → `git.discard` 还原已跟踪文件、丢弃未跟踪文件 → 评论新增/回复/resolve/删除持久化 → 非 git 目录 `not_a_git_repository`、未知 workspace `workspace_not_found`、缺 id `invalid_params`、`../` 路径 `invalid_path` → `branch`/`lastcommit` manifest。
- 全量后端 `bootstrap()`（PORT=0，临时 DB）加载 26 个命令模块 / 473 个方法无注册冲突。

## 已知边界

- 未实现原版虚拟化/编辑态 diff、分屏 `<->` 切换、图片对比、词级高亮与语法着色；大文件 diff 仅受 git maxBuffer 限制。
- `push`/`pull` 需要真实 remote/upstream，未配置时直接返回 git 错误而非模拟成功。
- 冲突解析（选择 ours/theirs）未提供 UI；`conflicts` 模式仅列出未合并文件。
