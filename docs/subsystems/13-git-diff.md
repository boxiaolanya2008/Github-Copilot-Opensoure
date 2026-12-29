# S13 Git / Diff 子系统

负责范围：共享 diff 算法与契约、后端 Git/Diff 命令与演示数据、前端差异视图组件。视觉与 class 以 `docs/research/13-git-diff.md` 抽取的原版 `DiffSurfaceV4` / `DiffViewer` 为准。

## 文件清单

| 文件 | 职责 |
|---|---|
| `shared/src/domain/git.ts` | 领域类型（`GitStatus`、`GitBranch`、`GitCommit`、`GitFileChange`、`DiffDocumentManifest`、`DiffDocumentFile`、`DiffRow`、`DiffHunk`、`InlineReviewComment` 等）、命令名常量 `GIT_COMMANDS`、diff 纯函数 |
| `backend/src/commands/git.ts` | `registerCommands(registry, { db, broadcast })`，注册 21 个 snake_case 命令；`records` 表存演示仓库与 diff 文档 |
| `frontend/src/features/diff/index.tsx` | 统一导出（`DiffViewer`、`DiffStat`、`DiffHunkView`、`InlineCommentCard`、`DiffFileList` 等）与默认导出 `DiffViewer` |
| `frontend/src/features/diff/DiffViewer.tsx` | 数据加载（manifest + rows + comments）、加载/错误/空三态、文件列表 + 表面布局 |
| `frontend/src/features/diff/DiffSurface.tsx` | `.diff-surface-v4` 表面：吸顶文件头、hunk 折叠、行内评论挂载、横向滚动测量 |
| `frontend/src/features/diff/DiffHunkView.tsx` / `DiffFileHeader.tsx` / `DiffFileList.tsx` / `DiffStat.tsx` / `DiffHorizontalScrollbar.tsx` / `InlineCommentCard.tsx` | 对应原版 DOM/class 的展示组件 |
| `frontend/src/features/diff/gitClient.ts` | `wsInvoke` 封装（`@/protocol/client`） |
| `frontend/src/features/diff/README.md` | 模块说明 |

## 共享 diff 算法（`shared/src/domain/git.ts`）

- `splitLines(text)`：归一化 `\r\n`/`\r`，空文本返回 `[]`，去掉末尾换行产生的空项。
- `computeLineDiff(original, modified, { oldStartLine?, newStartLine?, ignoreWhitespace? })`：公共前后缀裁剪 + LCS（Uint32Array 动态规划），超过 4,000,000 单元时回退为整块删除+插入；返回 `DiffLine[]`（带 `kind`、`sign`、`oldLine`、`newLine`），删除排在新增之前。
- `buildHunks(lines, contextLines = 3)`：按变更索引聚合（间距 `<= 2*context+1` 合并），生成 `DiffHunk`（`header` 为 git 风格 `@@ -a,b +c,d @@`，行数为 1 时省略 `,1`，0 行时输出 `,0`）。
- `buildUnifiedDiff(original, modified, options)`：输出 `diff --git`、`new/deleted file mode`、`--- /dev/null` 或 `a/{oldPath}`、`+++ /dev/null` 或 `b/{newPath}`、hunks；两文本相等返回 `''`。
- `parseUnifiedDiff(patch)`：状态机解析多文件补丁，按 hunk 头行数精确消费 body（`+`/`-`/空格/空行/`\` 标记），返回 `ParsedFileDiff[]`（`oldPath`/`newPath` 去除 `a/`、`b/` 前缀，`/dev/null` 归一为 `''`，统计 `additions`/`deletions`）。
- `parseHunkHeader(header)`：解析 range 与 section 文本。
- `buildDiffRowsForFile(filePath, original, modified, options)`：把文件 diff 转成 DiffSurfaceV4 行契约：`hunk_header` 行后跟 `code_line` 行（`old_line`/`new_line`/`sign`/`text`/`file_path`/`row_index` 连续编号）。
- `diffStats`、`maxLineNumber`、`summarizeStats`、`hashText`（FNV-1a，输出 40 位十六进制串模拟 SHA）。

## 后端命令（`backend/src/commands/git.ts`）

所有命令均为 snake_case，参数与返回值对应 `GIT_COMMANDS` 及原版事件形状。注册时使用 `registry.has(type)` 防止并行成员重复实现同一命令导致加载失败。

命令归属约定（与并行成员协调后）：
- `get_workspace_changes`、`subscribe_workspace_changes`、`unsubscribe_workspace_changes` 由 `backend/src/commands/workspaces.ts` 注册（`frontend/src/stores/workspaceStore.ts` 依赖其 `WorkspaceChangesSnapshot` 形状），本模块不再注册，仅保留内部 `buildWorkspaceChanges` 用于 `get_workspace_changes_summary` 与 `workspace_changes` 广播事件。
- `get_inline_review_comments` 在原版 bundle 中是工作区作用域命令，本模块注册（`pullRequests.ts` 的同名注册带 `registry.has` 守卫，不会抛错；PR 评论通过 `pulls_get` 返回）。

| 命令 | 行为 |
|---|---|
| `get_git_status` | 返回 `GitStatus`（`isClean`、`currentBranch`、`upstream`、`ahead`、`behind`、`operation`、`operationId`、`conflictPaths`、`hasUncommittedChanges`、`hasUnpushedCommits`、`files`） |
| `get_branches` | 返回 `{ workspace_id, branches, default_branch, current_branch }`，支持 `query` 过滤 |
| `get_workspace_changes_summary` | 按 `mode`（`branch`/`uncommitted`/`lastcommit`/`conflicts`/`all`）返回 `{ workspace_id, mode, status: 'ready', stats, changes, generated_at }` |
| `get_diff_document_manifest` | 生成 diff 文档并持久化到 `git_documents`，返回 manifest（`document_id`、`revision_token`、`total_rows`、`chunk_size=200`、`generated_at`、`files[]`、`stats`、`initial_rows`、`expansion_ref:null`、`dynamic_blocks:[]`） |
| `get_diff_document_rows` | 按 `row_start`/`row_end` 分页返回 `rows`（越界自动裁剪） |
| `eager_load_diff_document_rows` | 按 `chunk_size` 预取行 |
| `search_diff_document` | 在 `code_line` 行内大小写敏感/不敏感检索，支持 `excluded_file_path`，最多 500 条，返回 `{ request_id?, document_id, query, total_matches, matches }` |
| `resolve_diff_anchor` | 支持 `file:<path>` / `path:<path>` / `row:<n>` / `hunk:<n>` / 纯数字，返回 `row_index` 与 `overscan` 范围 |
| `get_expanded_diff_hunk` | 按 `direction`/`count` 重新生成更大上下文的文件行（`all` 为整文件） |
| `get_workspace_file_diff` | 返回 `old_content`、`new_content`、`unified_diff`、`status`、`old_path`；带 `request_id` 时同时通过 `ctx.send` 发送 `workspace_file_diff` 事件 |
| `commit_workspace_branch` / `commit_workspace_files` | 将未提交文件生成新 `GitCommit`（`ahead+1`，文件转为 `lastCommit`），无变更抛 `no_changes`；成功后广播 `git_status_result` 与各 `mode` 的 `workspace_changes` |
| `push_workspace_branch` | `ahead` 归零并广播事件，返回 `pushed` |
| `pull_workspace_branch` | `behind` 归零并广播事件，返回 `updated` |
| `check_workspace_safety` | 返回 `{ safe, has_uncommitted_changes, has_unpushed_commits }` |
| `list_workspace_commits` | 返回 `{ workspace_id, commits }`（支持 `limit`） |
| `get_inline_review_comments` | 返回 `{ workspace_id, comments }`（支持 `path` 过滤） |
| `save_inline_review_comment` | 新增评论或（带 `parent_id`）追回回复，返回 `{ comment }`（回复时附带 `reply`） |
| `delete_inline_review_comment` | 删除评论，返回 `{ success }` |
| `discard_workspace_file_draft` / `discard_all_workspace_file_drafts` | 丢弃未提交文件并广播状态/变更事件 |

### 持久化（SQLite `records` 表）

- `git_workspaces`（id = `workspace_id`）：`StoredWorkspaceGit`，含 `repository`、`baseBranch`、`currentBranch`、`upstream`、`ahead`、`behind`、`operation`、`operationId`、`conflictPaths`、`files[]`（`path`、`status`、`oldPath?`、`oldContent`、`newContent`、`uncommitted`、`lastCommit`）、`commits[]`、`branches[]`、`reviewComments[]`、`reviewedFiles[]`、`updatedAt`。
- `git_documents`（id = `document_id`）：`{ manifest, rows }`，`document_id` 由 `workspace_id:mode:revision_token` 哈希得到（确定性，revision 变化即新文档）。
- 任意 `workspace_id` 首次访问时懒 seeding（`createDemoWorkspace(workspaceId)`），因此其它领域传入的不同工作区 ID 都能直接拿到演示 diff。

### 演示仓库（`octocat/hello-world`，分支 `feature/diff-viewer`，基线 `main`）

| 文件 | 状态 | 模式归属 |
|---|---|---|
| `src/lib/diffRenderer.ts` | modified（+6/-1） | uncommitted、branch |
| `src/components/DiffViewer.tsx` | added（+19） | uncommitted、branch |
| `src/utils/diffParser.ts` ← `src/utils/parseDiff.ts` | renamed（+11/-2） | uncommitted、branch |
| `src/legacy/parsePatch.ts` | deleted（-7） | lastcommit、branch |
| `README.md` | modified（+5） | lastcommit、branch |

- 3 条演示提交（`Add diff viewer surface` / `Refactor diff renderer` / `Initial commit`）、4 个分支、2 条行内评审评论（1 条 bot）。
- `conflicts` 模式在演示快照无冲突时返回空 diff，用于验证空态。

## 前端组件

### `DiffViewer({ workspaceId?, path?, mode?, commitSha?, ignoreWhitespace?, wrapLines?, className?, style? })`

- 默认 `workspaceId = 'demo'`、`mode = 'branch'`。
- 加载顺序：`get_diff_document_manifest` → 若 `initial_rows` 未覆盖 `total_rows` 则 `get_diff_document_rows` 补全 → 若传入 `path` 且不在 manifest 文件中则 `get_workspace_file_diff` + `buildDiffRowsForFile` 合成单文件视图 → `get_inline_review_comments`（失败降级为空列表）。
- 三态：
  - loading：`role="status" aria-label="Loading"`，12 条 `animate-pulse bg-muted` 骨架行。
  - error：`Couldn't load changes.` + `Retry` 按钮（重跑加载）。
  - empty：`mode === 'uncommitted'` → `No uncommitted changes.`；`conflicts` → `No changes`；其余 → `No files changed`；容器 `rounded-large border border-muted`。
- 就绪：左侧 `DiffFileList`（`w-64`，未传 `path` 时显示）+ 右侧 `#changes-view.diff-surface` 内的 `DiffSurface`。
- 评论回复调用 `save_inline_review_comment`（`parent_id`），成功后替换本地评论对象。

### `DiffSurface`

- 根节点复刻原版 `data-testid="diff-surface-v4"`、`data-selection-boundary="diff-content"`、`data-selectable="true"`、`data-select-all-scope=""`、`data-text-selection-mode="custom"`、`data-wrap`。
- 每个文件渲染吸顶 `diff-sticky-file-header`（`position: sticky; top: 0`）+ `DiffFileHeader`；支持整文件折叠（`aria-label="Collapse|Expand {path}"`，`aria-expanded`）与 `Reviewed` 复选。
- 每个 hunk 由 `DiffHunkView` 渲染：hunk 头行可点击/回车折叠（`role="button"`、`aria-expanded`、`▸/▾` 指示）；非 `@@` 文本加 `diff-row-hunk-notice`。
- 行内评论按 `side` 与 `new_line`/`old_line` 匹配挂到对应代码行之后；未匹配的评论渲染在文件尾部；文件无行时显示 `No diff content.`。
- 横向滚动：`useLayoutEffect` 测量所有 `[data-diff-text-cell]` 的 `scrollWidth - clientWidth` 最大值，驱动 `DiffHorizontalScrollbar`，通过 `--diff-file-scroll-left` 变量让 `.diff-code-scroll-text` 平移；`wrapLines` 时关闭（`data-wrap="on"`）。
- `scrollToPath` 变化时调用 `scrollIntoView({ block: 'start' })` 定位文件。

### 组件契约

- `DiffStat({ insertions, deletions, size?: 'small' | 'ui', className? })`：0/0 返回 `null`；`+N` `text-success`、`-N` `text-danger`。
- `DiffHunkView({ header, headerRowIndex, rows, filePath?, collapsed?, onToggleCollapse?, displayIndexStart?, renderAfterRow? })`。
- `DiffFileList({ files, selectedPath?, onSelect?, commentCounts?, className? })`：包含 `Filter files...` 搜索框（`aria-label="Search and filter files"`）、`data-testid="changed-files-scroll-container"`、`Changed files` listbox，条目含状态图标、basename + 目录、评论计数徽章、`DiffStat`。
- `InlineCommentCard({ comment, isResolved?, onReply?, onResolveToggle?, onDelete?, className? })`：原版卡片结构、`Bot`/`Outdated`/`Resolved` 标记、回复列表与回复输入、`Reply`/`Resolve`/`Unresolve`/`Delete`/`Cancel` 按钮；时间格式逐字复刻 `time-ago-format`（`just now`、`Nm ago`、`Nh ago`、`Nd ago`、`Nmo ago`、`Ny ago`）。
- `DiffHorizontalScrollbar({ visible, maxScrollPx, trackWidthPx, scrollLeftPx, label, onScrollLeftChange?, onVerticalWheel? })`。

## 验证

- `npx tsc --noEmit -p shared`：本域 `shared/src/domain/git.ts` 无报错（并行成员的 `flags.ts` 报错与本域无关）。
- `npx tsc --noEmit -p backend`：其他成员文件存在报错时仍通过独立命令校验 `backend/src/commands/git.ts` 与 `shared/src/domain/git.ts`（`tsc --strict --moduleResolution Bundler --types node`）退出码 0。
- `npx tsc --noEmit -p frontend`：`features/diff/**` 无报错（其余报错来自并行成员未完成文件）。
- 运行时脚本验证（临时 `tsx --tsconfig` 外置脚本，不入库）：
  - 共享函数：`@@ -1,4 +1,5 @@` hunks、`parseUnifiedDiff` 解析 additions/deletions 与路径（含新增/删除文件 `/dev/null`）、rows 连续编号。
  - 后端内存库：21 个命令注册成功；`get_git_status`、`get_branches`、各 mode manifest、`get_diff_document_rows`、`search_diff_document`、`resolve_diff_anchor`、`get_workspace_file_diff`、评论回复、`commit_workspace_branch`、`push_workspace_branch`、`get_expanded_diff_hunk`、空提交 `no_changes` 均返回预期结构并触发广播事件。
  - 全量后端启动冒烟（`bootstrap()`，`:memory:` 库）：20 个命令模块、386 个方法加载成功，无重复注册抛错。

## 已知边界

- 未实现原版虚拟化/编辑态 diff（`diff-file-editor-*`）、分屏 `<->` 切换、图片对比、行内词级高亮（`diff-intraline-highlight`）与语法着色；统一视图与 hunk 折叠、上下文折叠提示已覆盖。
- `conflicts` 演示模式当前返回空 diff（无冲突操作状态），用于空态展示。
- 后端 `resolve_workspace_file_diff_with_contents` / PR 文件内容命令不在本域（属于 PR/仓库领域）。
