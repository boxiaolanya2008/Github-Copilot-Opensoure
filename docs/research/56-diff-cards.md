# 56 — Diff / 文件变更卡片原版核对（R5-07 / R6-04）

本文记录 `frontend/src/features/conversation/DiffToolCard.tsx` 与 `FileChangesTool.tsx` 对照原版
Copilot 桌面端提取产物（`github-app-no-soure/files/github-exe-extracted/assets/`，只读）的依据与实现。
第六轮 R6-04 收敛目标：两张卡片只展示 diff 或变更文件统计，不再输出任何原始 JSON 或多余元数据。

## 1. 原版文件清单与依据

| 文件 | 关键符号 / 片段 | 用途 |
|---|---|---|
| `useConversationTaskOpener-Bff7rtj7.js` | `cZ`（`apply-patch-tool-call`）、`dZ`/`fZ`/`lZ`、`g$`/`_$`（`edit-tool-call`）、`z$`（`get_changes_overview` / `get_pr_overview`）、`oZ`、`nZ`、`sZ`/`rZ`、`R$`/`L$`/`I$` | 卡片结构、标题、空态、错误体、概览行与摘要 |
| `useWebSocketTransport-B_zITPWP.js` | `nme`/`lme`/`sa`/`ame`（补丁解析）、`Vve`/`Hve`/`Bve`（增删统计）、`$pe`（动词）、`kfe`（`get_pr_overview` 归一） | 补丁/统一 diff 解析与动词映射 |
| `DiffViewer-DRsaPty8.js` | `wt`（内嵌 diff）、`it`、`K`、`J`、`q`、`Y`（`Diff too large; showing new content only`）、`G`（1,000,000 字符上限） | 内嵌 diff 的 hunk、分段、超大提示与行号 |
| `DiffSurfaceV4-CsyEUOfd.js` | `diff-surface-v4`、`diff-viewport-proxy`、`diff-no-file-changes` | 工作区完整 diff 视图（对话卡片不直接使用） |
| `DiffSurfaceV4-BGsAOV3i.css` → `styles/original/diff-surface.css` | `.diff-row`、`.diff-row-add`/`.diff-row-del`/`.diff-row-ctx`、`.diff-cell-old/new/sign/text`、`.diff-row-hunk`、`.diff-row-hunk-notice` | 内嵌 diff 行网格、着色与左侧色条 |
| `DiffViewer-B4azO_hV.css` → `styles/original/diff-viewer.css` | diff 容器与滚动/折行（`[data-wrap="on"]`） | 工具卡片内嵌 diff 布局 |
| `diffRenderShared-CM_26_rf.js` | 行类名映射与 intraline 工具 | diff 行渲染共享逻辑 |
| `StartupPermissionPrompt-B3VSX06M.js` | `rr`（导出 `l`，即 `xT` 内嵌 diff 包装） | `emptyMessage` 默认 `No diff`，透传 `sections` |
| `Conversation-DTjFx5aJ.js` | 时间线行 `tool-call-list-item` / `tool-call-list-item-key` | 卡片宿主容器，不定义卡片本体 |
| `styles/original/app-base.part*.css` | `text-body-ui`、`text-muted`、`text-disabled`、`text-danger`、`rounded-medium`、`border-muted` 等工具类 | 卡片 class token |

## 2. 原版逐字文案与结构

### 2.1 `apply_patch`（`apply-patch-tool-call`）

- 根：`div[data-testid="apply-patch-tool-call"]`、`data-a11y-chat-announcement` 单文件 `add` 为 `file-create`，否则 `file-edit`。
- 标题：单文件 `${verb} ${displayPath}`（`Create`/`Edit`/`Delete`/`Move`，重命名 `old → new`）；多文件 `${n} files edited`；
  无解析结果 `Apply patch`。
- 展开体：失败且 `error` 时 `nZ` 错误体；否则内嵌 diff；move 无改动 `File renamed without changes`；空 diff `No diff`。
- 超大 diff：`Diff too large; showing new content only`，只展示新内容前 2000 行；多分段插入 `Separate diff sections`。

### 2.2 `edit` / `create`（`edit-tool-call`）

- 根 `div[data-testid="edit-tool-call"]`；标题 `Create/Edit <path>`；增删统计 `DiffStat`。
- 展开体与 `apply_patch` 共用内嵌 diff 与错误体。

### 2.3 `get_changes_overview` / `get_pr_overview`

- 原版为静态单行 `Qk`：无展开面板、无文件列表。
- 图标：失败红色错误图标 `Ah`；运行中不渲染图标；否则 PR / 变更图标。
- 标题：`get_pr_overview` → `Read pull request`，其余 → `Read changes`。
- 尾部摘要 `R$`：仅 `completed` 且非失败时显示 `` `${n} commit(s)` ``、`` `${n} file(s)` ``，逗号空格连接；无数据时不显示。
- 数据解析：结果 JSON 对象取 `commits` / `changed_files` 数组长度；文本取 `changed_files_total: N` 与
  `commit_log:` 段（直到 `diff_stat:`，跳过空行与 `(no commits in range)`）。

## 3. R6-04 重建实现

### 3.1 `DiffToolCard.tsx`

- 只渲染 diff 本身：文件头（路径 / 动词 / `DiffStat`）、hunk 头（可折叠）、行号与 `+`/`-` 行（`.diff-row-*`，`data-wrap="on"`）。
- 解析顺序（`resolveDiff`）：参数补丁文本 → 结果 diff/patch → `old_string`/`new_string` 合成；统一 diff/补丁解析复用 `@shared/domain/git`。
- **无原始 JSON**：`readToolResult()` 不再对数组/对象执行 `JSON.stringify` 作为文本；错误文本 `diffErrorMessage()`
  只接受字符串错误或非 JSON、非补丁的纯文本（`isJsonText()` 过滤 `{…}` / `[…]`），否则回退 `No error details`。
- 状态：失败自动展开；运行中标题后 `…`；无内容 `Running...` / `No diff`。
- 保留导出：`DiffToolCard`、`DiffHunkBlocks`、`filesFromApplyPatchText`、`filesFromUnifiedDiff`、`filesFromEditArguments`、
  `readToolResult`、`isJsonText`、`parseToolArguments`、`looksLikePatch`、`normalizeToolName`、`DIFF_TOO_LARGE_MESSAGE`。

### 3.2 `FileChangesTool.tsx`

- 按原版 `z$` 收敛为静态单行：根 `data-testid="file-changes-tool-call"`、`data-a11y-chat-announcement="tool-call"`、
  `data-tool-status`；行类 `flex w-full min-w-0 items-center gap-2 text-body-ui leading-body-ui text-muted`。
- 内容只含：状态图标（失败 `ToolIcon` `text-danger`，运行中无图标，其余 `FileIcon` `text-muted`）、标题
  （`Read pull request` / `Read changes`）、摘要（`N commits, M files`，非运行非失败才显示）。
- 统计来源：结果 JSON 对象/数组（`commits`、`changed_files`/`changedFiles`/`files`/`changes`/`entries`、`*_total`）→
  结果文本（JSON、`changed_files_total:`、`commit_log:`、`diff_stat:` 行、补丁/统一 diff）→ 参数兜底。
- 已移除：文件列表、`A/M/D/R` 徽标、逐文件展开、`Open file`、`DiffStat` 总览、`View changes` 悬停提示、
  错误 `<pre>` 输出（原版只以红色错误图标表示失败）。任何 JSON 仅用于计数，不再渲染。

## 4. 与原版的已知差异

1. 内嵌 diff 复用 `features/diff` 的 `DiffHunkView` / `DiffCodeRow`（`.diff-row-*`），未实现原版 `wt` 的 intraline 高亮、
   横向滚动同步与虚拟化；`max-h-96 overflow-auto` 限制高度，超大内容截断 2000 行。
2. 未实现原版 `contextLines` 折叠提示 `${n} unchanged lines omitted`。
3. 未渲染内嵌 diff 的 `JD` 元信息（`Started`/`Duration`/`Output`）与 `qD` 自动批准徽标，`ConversationMessage` 无对应字段。
4. 原版补丁解析为空且非失败时返回 `null`；重建保留 `Apply patch` + `No diff` 占位以稳定流式/失败态。
5. `FileChangesTool` 的摘要显示条件用“非运行且非失败”，不依赖 `status === 'completed'` 字面值。
6. 路径直接展示原始值，未做工作区相对化。

## 5. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`：0 退出码。
- `npx vitest run tests/conversation-tools.test.ts`：18 passed / 15 skipped。
- `npx vitest run tests/conversation-components.test.ts tests/conversation-css.test.ts`：21 passed / 2 skipped。
