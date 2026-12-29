# R13 Git / Diff 调研

来源：`github-app-no-soure/files/github-exe-extracted/assets/`（只读数据）与 `frontend/src/styles/original/` 中原版 CSS。

## 源分块清单

| 分块 | 大小 | 内容 |
|---|---|---|
| `DiffSurfaceV4-CsyEUOfd.js` | 365 KB | 工作区/PR 差异主表面：虚拟化行渲染、`diff-surface-v4`、文件头（`ma`）、行模板 `Za`/`Qa`、hunk 头、上下文折叠、行内评论动态块、图片对比、空态/错误文案 |
| `DiffSurfaceV4-BGsAOV3i.css` → `styles/original/diff-surface.css` | 14.7 KB | `.diff-row`、`.diff-cell-old/new/sign/text`、`.diff-row-add/del/ctx/hunk/split/card/selected`、`.diff-code-scroll-text`、`.diff-line-selection-indicator`、`.diff-row-handle-l/r`、`.diff-file-editor-*`、`.diff-text-link-*`、CSS 变量 `--background-color-diffBlob-addLine` / `delLine` / `hunkLine` / `additionNum` / `deletionNum`、`--text-color-diffBlob-addSign` / `delSign` / `lineNum` |
| `DiffViewer-DRsaPty8.js` | 27.8 KB | 紧凑内联 diff 查看器：`wt` 组件、行内差异算法（`Ze`/`Qe`/`rt`）、上下文折叠 `q`（`N unchanged lines omitted`）、`diff-change-outline`、`Show full file` / `Show full diff`、`No diff content.` / `No file content.`、`highlight_rows` worker 消息、expo 常量 |
| `DiffViewer-B4azO_hV.css` → `styles/original/diff-viewer.css` | 1.1 KB | `.agent-transcript-text` 排版规则（内联 diff 在会话转录中复用） |
| `DiffStat-CjerlshW.js` | 834 B | 统计徽章组件：`inline-flex items-center gap-1 whitespace-nowrap` + `text-body-small`/`text-body-ui leading-body-ui`；`+N` `text-success`、`-N` `text-danger`；0/0 返回 `null` |
| `DiffHorizontalScrollbar-BVbRyhkw.js` | 3 KB | 横向滚动条：`data-testid="diff-horizontal-scrollbar"`、`diff-horizontal-scrollbar-control`、8px 高度、`role="group"`、`aria-label`、shift+wheel 透传 |
| `diffRenderShared-CM_26_rf.js` | 2.4 KB | 行渲染共享常量：行容器 `flex h-full min-w-0 w-full items-center font-mono text-[12px] leading-[20px]`、行号 `flex h-full w-10 shrink-0 items-center justify-end pr-1 text-right select-none`、符号 `flex h-full w-4 shrink-0 items-center justify-center text-center select-none`、文本 `h-full min-w-max flex-1 whitespace-pre text-default cursor-text leading-[20px]`、行颜色映射、intraline 分段函数 |
| `diffFindTargetController-E45O6PHm.js` | 5.6 KB | Find 控制器上下文：`data-selection-boundary="diff-content"`、`getDiffDocumentManifest` / `getDiffDocumentRows` / `searchDiffDocument` / `resolveDiffAnchor` 等调用 |
| `WorkspaceDiffViewMenu-BXafEPsf.js` | 32 KB | 变更文件列表：`Filter files...`、`Search and filter files`、`Changed files`、`No files changed`、`No files match “…”`、tree/flat 切换、文件条目 class 与 `data-file-path` / `data-selected` / `data-file-comment-count`、状态图标颜色（added/untracked `text-success`，deleted `text-danger`，其他 `text-muted`）、`Collapse all files` / `Expand all files` |
| `diff-ChtP43wD.js`、`diff-woXpYk--.js`、`git-commit-dUGrvm6Q.js`、`git-rebase-Dms6AVhM.js` | — | CodeMirror/Shiki 的 diff / git-commit / git-rebase 语法定义，非 UI |
| `useWebSocketTransport-B_zITPWP.js` | 4.0 MB | 原版 Git/Diff RPC 命令与事件分发（见下） |

## 原版 RPC 命令（grep 自 `useWebSocketTransport-B_zITPWP.js`）

请求帧均为 `{ type, request_id, ...params }`：

| 命令 | 请求字段 | 结果/事件 |
|---|---|---|
| `get_git_status` | `workspace_id`、`include_safety?` | 状态对象（`isClean`、`operation`、`operationId`、`conflictPaths` 等）；客户端封装为 `git_status_result` |
| `get_branches` | `workspace_id` / `repository_id`、`query?` | 分支列表、`default_branch`、`current_branch` |
| `get_workspace_changes` | `workspace_id`、`mode`、`commit_sha?` | `{ baseBranch, changes, stats }`（`result.Ok` 包裹同构） |
| `get_workspace_changes_summary` | `workspace_id`、`mode`、`generation?`、`candidate_paths?` | 摘要统计 |
| `subscribe_workspace_changes` / `unsubscribe_workspace_changes` | `workspace_id`、`mode?` | `workspace_changes` 事件 |
| `get_diff_document_manifest` | `workspace_id`、`mode`、`commit_sha?`、`ignore_whitespace?`、`retain_document_id?`、`visible_file_rows?`、`request_seq?`、`request_id?` | manifest：`document_id`、`revision_token`、`total_rows`、`chunk_size`、`generated_at`、`files[]`（`path`、`status`、`old_path`、`row_start`、`row_end`、`additions`、`deletions`、`max_old_line`、`max_new_line`）、`stats.files_changed/insertions/deletions`、`initial_rows` |
| `get_diff_document_rows` | `document_id`、`row_start`、`row_end` | `rows`（`row_index`、`kind: code_line \| hunk_header`、`old_line`、`new_line`、`sign`、`text`、`file_path`） |
| `eager_load_diff_document_rows` | `document_id`、`row_start`、`row_end`、`chunk_size` | 同 rows，按 chunk 预取 |
| `search_diff_document` | `request_id`、`document_id`、`query`、`case_sensitive?`、`excluded_file_path?` | `{ request_id, document_id, query, total_matches, matches[] }` |
| `resolve_diff_anchor` | `document_id`、`anchor_key`、`overscan?` | `{ document_id, anchor_key, row_index, row_start, row_end, total_rows }` |
| `get_expanded_diff_hunk` | `workspace_id`、`document_id`、`file_path`、`hunk_row_index`、`direction`、`count`、`revealed_up`、`revealed_down` | 扩展上下文行 |
| `get_workspace_file_diff` | `workspace_id`、`path`、`status`、`old_path`、`include_contents`、`mode`、`commit_sha`、`request_id` | `workspace_file_diff` 事件：`old_content`、`new_content`、`error`、`commit_sha`、`request_id` |
| `commit_workspace_branch` / `commit_workspace_files` | `workspace_id`、`message`（+ 文件路径） | 提交结果并刷新 Git 状态 |
| `push_workspace_branch` / `pull_workspace_branch` | `workspace_id` | `workspace_branch_push_result` / `workspace_branch_pull_result` |
| `check_workspace_safety` | `workspace_id` | `safety_check_result`：`safe`、`has_uncommitted_changes`、`has_unpushed_commits` |
| `list_workspace_commits` | `workspace_id` | 工作区提交列表 |
| `get_inline_review_comments` / `save_inline_review_comment` / `delete_inline_review_comment` | `workspace_id`、`path`、`line`、`body` 等 | 行内评审评论 |
| `discard_workspace_file_draft` / `discard_all_workspace_file_drafts` | `workspace_id`、`path?` | 丢弃演示草稿 |

服务端事件（`useWebSocketTransport` 事件分发 `case`）：`git_status_result`、`workspace_changes`、`workspace_changes_summary`、`workspace_file_diff`、`diff_document_manifest`、`diff_document_manifest_error`、`diff_document_rows`、`diff_document_search_result`、`diff_anchor_resolved`、`diff_anchors_resolved`、`diff_document_invalidated`、`expanded_diff_hunk`、`safety_check_result`、`workspace_branch_push_result`、`workspace_branch_pull_result`。

视图模式（`mode`）：`branch`（默认，`Branch changes`）、`uncommitted`（`Uncommitted`）、`lastcommit`（`Last commit`）、`conflicts`（`Conflicts`）、`all`（`All changes`）。

## 原版 DOM 结构与 class（逐字抽取）

### 主表面（DiffSurfaceV4）

根节点：

```html
<div class="relative flex h-full min-w-0 flex-col overflow-hidden text-body-small bg-muted"
     data-testid="diff-surface-v4" data-selection-boundary="diff-content"
     data-selectable="true" data-select-all-scope="" data-text-selection-mode="custom"
     data-wrap="on|off" tabindex="-1">
```

根节点背景：`blockGapPx > 0`（`spacedFileBlocks`，PR/分段文件块）时为 `bg-default`，默认（工作区模式）为 `bg-muted`。可选属性 `data-diff-content-outcome="non-code"`、`data-line-selection="on|off"`。

代码行（`Za` 生成的 HTML 字符串，统一视图）：

```html
<div class="diff-row diff-row-code diff-row-add|del|ctx" data-display-index=".." data-row-index=".."
     data-row-kind="code_line" data-diff-file-path="..." data-diff-row-index="..">
  <div class="diff-cell diff-cell-old" data-diff-side="deletions">旧行号</div>
  <div class="diff-cell diff-cell-new" data-diff-side="additions">新行号</div>
  <div class="diff-cell diff-cell-sign" data-diff-side="deletions|additions">+/-/空格<span class="diff-line-selection-indicator" data-diff-side=".." aria-hidden="true"></span></div>
  <div class="diff-cell diff-cell-text" data-diff-side=".." data-diff-text-cell="true" data-select-all-text>
    <span class="diff-code-scroll-text">行文本</span>
  </div>
</div>
```

- 新增：`.diff-row-add`（`.diff-row-add:before` 左侧 3px 颜色条，`--background-color-diffBlob-additionNum`）。
- 删除：`.diff-row-del`（`--background-color-diffBlob-deletionNum`）。
- 上下文：`.diff-row-ctx`（`--background-color-default`，悬停 `--background-color-muted`）。
- 文本列使用 `.diff-code-scroll-text{min-width:max-content;transform:translateX(calc(-1 * var(--diff-file-scroll-left,0px)))}`，横向滚动通过 `--diff-file-scroll-left` 变量驱动。

Hunk 头：

```html
<div class="diff-row diff-row-hunk [diff-row-hunk-notice diff-row-hunk-notice-last]" data-row-kind="hunk_header">
  <div class="diff-cell diff-cell-hunk" data-selectable="true" data-select-all-text>
    <span class="diff-code-scroll-text">@@ -a,b +c,d @@</span>
  </div>
</div>
```

- 非 `@@` 文本（如 `No patch received`）作为 notice 居中显示（`.diff-row-hunk-notice`，最后一个显示项追加 `.diff-row-hunk-notice-last`），notice 文本不包 `diff-code-scroll-text`。
- Hunk 头是纯展示行：原版没有 `role="button"` / `aria-expanded` / `▸▾` 折叠箭头。
- 文件尾部卡片/展开态：`.diff-row-card`、`.diff-row-card-bottom`、`.diff-row-expanded`。

分屏行（`Qa`）：`.diff-row.diff-row-code.diff-row-split` + `.diff-cell-old-l` / `.diff-cell-sign-l` / `.diff-cell-text-l` / `.diff-cell-divider` / `.diff-cell-old-r`?（源中为 `diff-cell-new-r`、`diff-cell-sign-r`、`diff-cell-text-r`、`diff-row-handle-l/r`）。

文件头（`ma`）：

```html
<div class="group relative flex h-full min-h-0 w-full min-w-0 items-center gap-1 rounded-[inherit] py-1 pl-3 pr-2 font-sans"
     style="height:40px" data-selection-ignore="true">
  <button data-testid="diff-file-header-toggle" class="absolute inset-0 z-0 cursor-default rounded-[inherit] text-left ..."
          aria-label="Collapse|Expand {path}" aria-expanded>
  <div data-testid="diff-file-header-title" class="relative z-10 flex min-w-0 flex-1 items-center gap-2.5 overflow-hidden pointer-events-none">
    <span data-testid="diff-file-header-file-icon" class="group/file-icon-toggle pointer-events-auto relative inline-flex size-5 shrink-0 items-center justify-center">…</span>
    <div data-testid="diff-file-header-copy-path-container" ... aria-label="File path {path}">
      <div data-testid="diff-file-header-path-slot" class="min-w-0 flex-1 cursor-default overflow-hidden">
        <!-- 重命名 --> <div data-testid="diff-file-header-rename-old-slot">…</div>
        <span data-testid="diff-file-header-rename-arrow">→</span>
        <div data-testid="diff-file-header-rename-new-slot">…</div>
        <!-- 或 --> <span class="text-body-ui font-medium text-default">{path}</span>
      </div>
    </div>
  </div>
  <div data-testid="diff-file-header-right-slot" class="relative z-10 ml-auto flex shrink-0 items-center gap-1 pointer-events-none">
    <span data-testid="diff-file-header-idle-stat" class="flex items-center gap-1 justify-self-end">
      <span data-testid="diff-file-header-diffstat" class="inline-flex shrink-0 items-center">
        <span class="inline-flex items-center gap-1 whitespace-nowrap text-body-small">
          <span class="text-success">+N</span><span class="text-danger">-N</span>
        </span>
      </span>
    </span>
    <label data-testid="diff-file-header-reviewed" ...>Reviewed</label>
  </div>
</div>
```

吸顶头：`data-testid="diff-sticky-file-header"`，`data-file-path`；容器在吸顶态为 `relative flex items-center border border-muted border-t-transparent bg-muted overflow-hidden`，非吸顶为 `border-b border-b-[color:var(--border-color-muted)] bg-default`。

右侧槽 `diff-file-header-right-slot` 依次为：`diff-file-header-idle-stat`（`diff-file-header-generated` `Generated` 徽章、`diff-file-header-diffstat`）、`diff-file-header-reviewed`、`diff-file-header-trailing`（悬停显现的 `diff-file-header-open-file-action`，class 含 `opacity-0 group-hover:opacity-100 group-has-focus-visible:opacity-100`）。`diff-file-header-idle-stat` 中还可出现 `Edited`（accent 徽章）与 `Changed on disk`（attention 徽章）。

### 紧凑内联查看器（DiffViewer）

- 根：`flex h-full flex-col bg-default`，内含 `isolate overflow-x-hidden overflow-y-auto`、`data-select-all-scope="diff"`、`font-mono text-[12px]`。
- 行：`relative ${lineClass}`，含 `.diff-change-outline`、3px 强调条 `pointer-events-none absolute inset-y-0 left-0 z-10 w-[3px] bg-diffBlob-additionNum|deletionNum`。
- 行内布局：行号（old/new，`w-10 pr-1 text-right select-none`）、符号（`w-4 text-center`）、文本（`h-full min-w-max flex-1 whitespace-pre text-default cursor-text leading-[20px]`），文本列带 `data-diff-scroll-clip` / `data-diff-scroll-content`、`--file-horizontal-content-width`。
- 截断：`Show full file` / `Show full diff` 按钮与底部渐变 `pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-default to-transparent`。
- 空态：`No diff content.` / `No file content.`（`px-3 py-2 text-body-ui leading-body-ui text-muted`）。
- 原文 `DiffViewer` 是会话转录内联查看器，其 CSS（现 `diff-viewer.css`）只含 `.agent-transcript-text` 排版规则；工作区 diff 外壳来自 `WorkspaceView`（加载文案 `Loading changes...`、错误 `Couldn't load changes.`、重试 `Retry`、空态 `No uncommitted changes.` / `No committed changes on this branch.`）。重建的 `features/diff/DiffViewer.tsx` 是工作区外壳，采用这些逐字文案，不再自带重复的摘要工具栏。
- 折叠上下文行文案：`N unchanged lines omitted`；过大 diff：`Diff too large; showing new content only`；多段 diff：`Separate diff sections`。
- 横向滚动条组件见 `DiffHorizontalScrollbar`：外框 `relative shrink-0 overflow-hidden`（8px），滚动控制 `h-full overflow-x-scroll overflow-y-hidden focus-visible:outline-2 focus-visible:outline-offset-[-2px] ...`，`data-testid="diff-horizontal-scrollbar-control"`。

### 文件列表（WorkspaceDiffViewMenu）

- 容器：`data-testid="changed-files-scroll-container"`，`flex-1 overflow-y-auto py-1 text-body-ui`（`px-1` 或 `pl-3 pr-1`）。
- 搜索：`placeholder="Filter files..."`，`aria-label="Search and filter files"`，`role="combobox"`，`aria-autocomplete="list"`。
- 空列表：`px-3 py-4 text-muted` → `No files changed`；无匹配：`px-3 py-4 text-center text-muted` → `No files match “{query}”`。
- 列表：`nav[aria-label="Changed files"]` > `div[role="listbox"][aria-label="Changed files"]`，class `group/sidebar-list m-0 list-none p-0 outline-none`。
- 条目：`role="option"`，`data-file-path`、`data-selected`、`aria-selected`、`aria-label`，class `group mx-px flex h-7 min-w-0 cursor-default items-center gap-1.5 rounded-[6px] py-0 pr-[5px] pl-2 text-left hover:bg-control-transparent-hover`，选中追加 `bg-control-transparent-selected`；状态图标 `shrink-0 !size-4` + `text-success` / `text-danger` / `text-muted`；文件名 `min-w-0 flex-1 truncate` + 目录路径 `ml-1.5 text-body-ui text-muted`；评论计数 `data-file-comment-count` class `inline-flex h-[18px] shrink-0 items-center justify-center rounded-[20px] bg-control-transparent-hover px-1.5 font-normal text-[11px] leading-none text-muted tabular-nums lining-nums hover:bg-control-transparent-active`；无计数但有批注时渲染 `title="Has review annotations"` 的 `size-2 rounded-full bg-attention-emphasis` 圆点；统计使用 `DiffStat`（`size="small"`）。
- 顶部工具栏（`WorkspaceView` 外壳）：tree/flat 切换按钮（`Switch to flat view` / `Switch to tree view`）与搜索框（带前置搜索图标）。

### 行内评论（InlineCommentCard）

- 卡片：`rounded-large border border-default bg-default`，`data-comment-id`、`data-comment-kind="review_comment"`、`data-review-comment-id`、`data-testid="comment-thread-{type}-{id}"`。
- 头部：`flex items-center gap-2 bg-muted px-4 py-2 rounded-t-large border-b border-muted`，路径 `min-w-0 flex-1 truncate font-mono text-body-small text-muted`（缺失时 `Review comment`），状态 `Outdated`、`Resolved`。
- 主体：`group/roothdr px-4 pt-3`、`data-selectable="true"`，作者行 `flex flex-wrap items-center gap-2`，作者名 `text-body-ui font-medium text-default`，`Bot` 标记，时间 `text-body-small text-muted`。
- 底部：`flex items-center gap-2 border-t border-muted px-4 py-2 rounded-b-large`，按钮 `Reply`、`Resolve` / `Unresolve`、`Delete`（确认文案 `Delete comment?` / `This comment will be permanently deleted. This can't be undone.` / `Cancel` / `Delete`）。
- 折叠已解决线程：`Collapse resolved thread` / `Expand resolved thread`。

### 文案（DiffSurfaceV4 / DiffViewer / WorkspaceDiffViewMenu / PullRequestDetailView）

`No files changed`、`No diff content.`、`No file content.`、`No patch received`、`No uncommitted changes.`、`No changes`、`Couldn't load changes.`、`Couldn't request changes. Reconnect and try again.`、`Retry`、`Collapse {path}`、`Expand {path}`、`Collapse to changes`、`Expand full file`、`Collapse expanded context {n}`、`Show full file`、`Show full diff`、`Reviewed`、`Generated`、`Outdated`、`Resolved`、`Resolve`、`Unresolve`、`Reply`、`Delete`、`Cancel`、`Review comment`、`Filter files...`、`Search and filter files`、`Changed files`、`Has review annotations`、`Discard changes`、`Discard changes to {path}`、`Discard changes to this file?`、`Loading preview...`、`The image is no longer available`、`Branch changes`、`Uncommitted`、`Last commit`、`Conflicts`、`All changes`、`Hide whitespace`、`Wrap lines`。

## 视觉变量摘要

| 语义 | CSS 变量 |
|---|---|
| 新增行背景 | `--background-color-diffBlob-addLine` / hover `--background-color-diffBlob-addLineHover` |
| 删除行背景 | `--background-color-diffBlob-delLine` / hover `--background-color-diffBlob-delLineHover` |
| 新增/删除色条 | `--background-color-diffBlob-additionNum` / `--background-color-diffBlob-deletionNum` |
| Hunk 行背景 | `--background-color-diffBlob-hunkLine` |
| 行号（普通） | `--text-color-diffBlob-lineNum` / 背景 `--background-color-diffBlob-normalNum` |
| 新增/删除符号 | `--text-color-diffBlob-addSign` / `--text-color-diffBlob-delSign` |
| 行内差异词高亮 | `--diffBlob-additionWord-bgColor` / `--diffBlob-deletionWord-bgColor` |
| 网格列宽 | `--diff-gutter-old`(48px)、`--diff-gutter-new`(48px)、`--diff-gutter-sign`(24px) |
| 横向偏移 | `--diff-file-scroll-left`、`--file-horizontal-content-width` |

## 重建映射

- 共享计算：`shared/src/domain/git.ts` 提供 Myers/LCS 行级 diff、hunk 构建、统一 diff 生成/解析、rows 构建、统计、hash。
- 后端命令：`backend/src/commands/git.ts` 从 `records/workspaces` 读取真实本地路径并调用 `git`，diff 文档缓存在进程内 Map（最多 40 个），行内评审评论持久化在 `records/git_review_comments`。
- 前端：`frontend/src/features/diff/**`，class 与 `data-*` 属性逐字沿用上表。
- 样式文件新名：`DiffSurfaceV4-BGsAOV3i.css` → `diff-surface.css`，`DiffViewer-B4azO_hV.css` → `diff-viewer.css`，`useConversationTaskOpener-Fs_o9AXK.css` → `conversation-task-opener.css`。
