# 54 — 对话内文件预览与打开文件集成（R4-20）调研

范围：还原对话时间线中「View / Read 文件」工具调用的内联文件预览卡片（`ConversationFilePreview`）与打开文件 hook
（`useOpenFile`）。原版依据只读数据位于
`github-app-no-soure/files/github-exe-extracted/assets/`。

## 1. 原版依据

### 1.1 `Conversation-DTjFx5aJ.js`（约 269 KB）

- `view-tool-call-group`（函数 `xu`，约字符 37700–41880）：
  - 同一文件的多段 `view` 工具结果归入一个折叠组：`data-testid="view-tool-call-group"`，
    头部图标 + `View <文件名>` + 折叠时右侧 `${k} ${k===1?'section':'sections'}`（`1 section` / `N sections`）。
  - 从会话/工作区取路径：`ba(path, workspacePath)` 归一化得到 `{ path, isWithinWorkspace, isSafeRelative }`；
    仅当 `workspaceId` 存在、路径在工作区内且为安全相对路径、且 `filePath !== "unknown"` 时允许打开文件。
  - 点击头部文件名：目录走 `openFolder`（`be`），文件走 store 的 `openFile(workspaceId, relativePath, line)`（`Su(e){return e.openFile}`），
    并 `Kt(workspaceId, 'files')` 切到 `files` 标签。
  - 容器：`mt-1 w-full overflow-hidden rounded-medium border border-muted bg-default`，每段之间 `border-t border-muted`。
- 单段文件预览（函数 `Cu`，约字符 41880–45800）：
  - 从 `on(arguments)` 解析参数对象；面板状态 `failed`（`status === 'failed'`）、`running`（`status === 'running'`）。
  - 结果文本：失败取 `error`，否则取 `result`；非失败时用 `fhe` 剥离末尾 `\n\n[Output truncated…]` 并保留为 notice。
  - `uhe(content, filePath)` 判断输出是「文件列表」而非文件内容（见 §1.3）。
  - 仅当非失败、有内容且不是文件列表时显示代码查看器；否则显示等宽 `<pre>`（`whitespace-pre-wrap break-all`，
    失败 `text-danger`，否则 `text-default`）。
  - 头部（`flex items-center justify-between gap-3 border-b border-muted px-3 py-1.5`）：
    - 左侧 `Ac`（`StartupPermissionPrompt` 的 `nr`）：文件图标 + 文件名按钮，`rangeLabel` 以 `:<range>` 显示在文件名后；
      可打开时是 `button`，带原版链接样式 `$n`（`cursor-pointer underline-offset-3 hover:text-default hover:underline … dashed`）。
    - 右侧状态：运行中 `Loading…`（`text-body-ui leading-body-ui text-muted`）；失败 `Failed`（`text-danger`）；
      内容被截断时显示 `Dc` 原始输出按钮（`title` 为 `Raw file output` / `Raw error output`，带复制原始输出）。
  - 行号范围 `w2(view_range, count, isListing)`：
    - `view_range = [start, end]`；`start` 必须为正整数；
    - 有合法 `end >= start` → `${start}-${end}`；
    - 仅 `start` 且不是文件列表且有行数 → `${start}-${start + count - 1}`；
    - 否则 `${start}`。
  - 截断 `Rve(text, { maxChars: 1200, maxLines: 18 })`（`useWebSocketTransport`）：超过 18 行或 1200 字符截断，
    返回 `{ text, isClamped }`；`Cu` 仅在渲染代码查看器且没有行号范围时把 `maxLines: 18` 交给查看器，
    列表/纯文本分支则总是用 `Rve` 截断。
  - 内容预处理 `un`（`Qme`）：非空行中 ≥80% 命中 `/^\s*\d+[→|:.] ?/` 时去掉行号前缀。
  - 空状态文案：运行中 `Loading…`，失败 `No error details`，否则 `No content`。
  - 截断提示 `x2`（`Oo`）：`p[data-testid="view-truncation-notice"][data-selectable][data-agent-transcript-ancillary]`
    类名 `border-t border-muted px-3 py-2 text-body-small text-muted`。
  - 底部 `JD`（`fs`，`tool-call-meta`）为工具元信息条，不在本次范围。

### 1.2 `DiffViewer-DRsaPty8.js`（代码查看器 `wt`，导出为 `t`）

- 属性：`filePath, originalContent, newContent, maxLines, fileStartLine, viewerMode: 'file' | 'diff', truncationStyle`。
- 行号从 `fileStartLine` 开始；`rows.length > maxLines` 时截断，`truncationStyle: 'link'` 渲染底部整宽按钮
  `Show full file`（`diff` 模式为 `Show full diff`）。
- 原版 `Show full file` 按钮类名：
  `w-full cursor-pointer border-muted border-t bg-[color-mix(in_srgb,var(--background-color-muted)_55%,var(--background-color-default))] px-3 py-2 text-center text-caption leading-caption text-muted hover:bg-muted hover:text-default focus-visible:bg-muted focus-visible:text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default`。
- `truncationStyle: 'fade'` 时底部是渐隐遮罩 + 悬浮圆角按钮；对话内文件预览使用 `'link'`。

### 1.3 `useWebSocketTransport-B_zITPWP.js` 辅助函数

- `fhe` → `{ content, notice }`：正则 `/\n\n\[(Output truncated\.[^\n]*)\]\s*$/`。
- `Rve`（导出别名 `Rrt`）：`{ maxChars: 1200, maxLines: 18 }` 截断。
- `Qme`（导出别名 `xat`）：剥离 `^\s*\d+[→|:.] ?` 行号前缀。
- `uhe`（导出别名 `mat`）/ `che` / `rhe` / `ihe` / `va`：判断输出是文件列表还是文件内容：
  - 路径以 `/` 结尾或末段是隐藏目录（`.git`、`.github`、`.vscode` 等）→ 文件列表；
  - 内容中有 `^\s*\d+[→|:.]`、或路径是隐藏文件/无后缀常见文件（`README`、`LICENSE`、`Makefile`、`Dockerfile` 等）→ 文件内容；
  - 内容行含 `[{};=<>`]` 或以 `#!`、`//`、`/*`、`*/`、`# `、`> `、`* `、`+ `、`- `、`1. ` 开头 → 文件内容；
  - 行数 <2、有空行或含空白 → 文件列表；
  - 否则行含 `[./\\_-]` → 文件列表；再否则路径不像文件 → 文件列表。
- `Xme`（导出别名 `uat`）：`text.trim().length > 0`。

### 1.4 打开文件（`RightPanelStore`，位于 `useWebSocketTransport`）

- 原版 store 方法 `openFile(workspaceId, path, focusLine, options)`：
  - 记录 `pendingFileByWorkspace[workspaceId] = { path, focusLine?, newViewerUnlessOpen? }`，打开右侧面板并切到 `files` 标签。
  - 由 `WorkspaceView` / `FilesTab` 消费 `pendingFile` 后调用 `openFileInFilesViewer(path, focusLine, options)`。
- 对话 view 工具调用点击时传入的第三参即 `view_range[0]`（起始行）。
- 原版没有全局 `copilot:open-file` 事件；本仓库前端以 `window.dispatchEvent(new CustomEvent(...))` 作为跨订阅区通知宿主
  （先例：`copilot:open-settings-tab`、`navigationStore` 的 `copilot:navigate-session` 等）。

### 1.5 原版文案清单（逐字）

| 文案 | 来源 |
|---|---|
| `Loading…`（U+2026） | `Conversation-DTjFx5aJ.js` 函数 `Cu` |
| `Failed` | `Conversation-DTjFx5aJ.js` 函数 `Cu` |
| `No content` | `Conversation-DTjFx5aJ.js` 函数 `Cu` |
| `No error details` | `Conversation-DTjFx5aJ.js` 函数 `Cu` |
| `Raw file output` | `Conversation-DTjFx5aJ.js` 函数 `Cu` |
| `Raw error output` | `Conversation-DTjFx5aJ.js` 函数 `Cu` |
| `Show full file` | `DiffViewer-DRsaPty8.js` |
| `Open file` / `Open file in a new tab ${path}` | `DiffSurfaceV4-CsyEUOfd.js`（`diff-file-header-open-file-action`） |
| `Copy` / `Copied` / `Copied to clipboard` / `Copy failed` | `copyTextWithToast-ggvoBAgj.js`、`useCopyToClipboard-Cqek6WpN.js` |
| `View ` 前缀 | `Conversation-DTjFx5aJ.js` 函数 `xu` |

非原版（复用本仓库 `CodeFileViewer` / `useWorkspaceFile` 已有文案，供远端读取分支使用）：
`This file is binary and cannot be shown in the text editor.`、`Large file — read-only`。

## 2. 还原设计

### 2.1 `ConversationFilePreview`

- 位置：`frontend/src/features/conversation/ConversationFilePreview.tsx`。
- 导出：`ConversationFilePreview`（具名 + 默认）与 `ConversationFilePreviewProps`。
- 只读展示，不写文件；内容来源两种：
  - 可控：调用方传入 `content`（对话里 `view` 工具调用结果）。
  - 远端：`content === undefined` 时用 `workspaceStore.activeWorkspaceId` + `useWorkspaceFile` 读取当前工作区文件。
- 代码高亮复用 `frontend/src/features/viewers/highlight.ts` 的 `tokenizeLines`，并导入
  `features/viewers/viewers.css` 提供 `.tok-*` 颜色与 `.cm-*` 风格令牌；行号区继承原版
  `--background-color-diffBlob-normalNum` 变量与等宽 `text-code-block leading-code-block`。
- 头部结构：折叠/展开按钮 → 文件图标 + `dir/`（muted）+ 文件名 + `:<range>`（`text-default`）→ 右侧
  `Loading…`/`Failed`、列表截断时的 `Raw file output`/`Raw error output` 切换、`Copy` 按钮、`Open file` 按钮。
- 行为对齐：
  - 文件列表输出走等宽 `<pre>`，截断规则 `18 行 / 1200 字符`，顶部原始输出按钮切换展开。
  - 文件内容输出走带行号与语法高亮的代码视图；无 `startLine` 时按 `18 行 / 1200 字符` 截断并在底部显示 `Show full file`；
    有 `startLine` 时不按行截断（只受 `maxHeight` 滚动约束），与 `maxLines: rangeLabel ? undefined : 18` 一致。
  - 行号范围：`endLine` 优先；缺省时按内容行数补全 `${start}-${start+count-1}`（列表则只显示 `${start}`）。
  - 结果末尾 `[Output truncated…]` 剥离后渲染为 `view-truncation-notice`。
  - `Copy` 写入原始文本，1500ms 后复位；`title` 依次 `Copy` / `Copied to clipboard` / `Copy failed`。
  - `onOpen(path, { line })`：点击文件名或 `Open file` 时触发，`line` 取 `startLine`。

### 2.2 `useOpenFile`

- 位置：`frontend/src/features/conversation/useOpenFile.ts`。
- 导出 `OPEN_FILE_EVENT = 'copilot:open-file'`、类型与 `useOpenFile`。
- `openFile(path, { line?, preview? })`：
  1. 立即向 `window` 派发 `CustomEvent('copilot:open-file', { detail: { path, line?, preview } })`，宿主可监听并将文件打开到
     Files 视图 / 预览标签。
  2. 按 `workspaces.read_file` → `read_workspace_file` → `read_file` → `read_workspace_file_by_path` 依次校验可读
     （未知命令错误回退下一条；参数同时携带 `workspaceId`/`workspace_id`/`id`（若存在活动工作区）与 `line`）。
  3. 读成功 → `{ ok: true, via: 'workspace-read' }`；读失败 → `{ ok: false, via: 'event', error }`，不抛异常。
- hook 额外返回 `status: 'idle' | 'opening' | 'opened' | 'failed'`、`error`、`lastResult`，防止并发请求竞态覆盖状态。

## 3. 与现有 viewer 的集成方式

- 不修改 `features/viewers/**`；直接复用 `tokenizeLines`、`useWorkspaceFile`、`viewers.css`。
- `CodeFileViewer` 面向整页/侧栏可编辑文件（CodeMirror 风格 DOM、保存条、二进制/截断保护），
  `ConversationFilePreview` 面向对话内只读片段（固定卡片、默认 18 行截断 + `Show full file`、行号偏移、打开文件回调），
  两者共享高亮实现但 DOM 契约独立。
- `useOpenFile` 不自建对话框；通过事件与后端读校验交给宿主（右侧面板/文件标签或全局事件监听者）真正打开文件。
- 遵循 `files_owned` 约束，本次不修改 `features/conversation/index.ts`；消费方如需统一入口，由后续任务在 `index.ts`
  追加 `export { ConversationFilePreview, type ConversationFilePreviewProps } from './ConversationFilePreview';`
  与 `export { useOpenFile, OPEN_FILE_EVENT, type ... } from './useOpenFile';`。

## 4. 与原版的差异与已知限制

- `Dc` 原版是浮层查看原始输出（大弹窗 + 复制原始输出按钮）；这里实现为头部 `Raw file output` / `Raw error output`
  内联切换展开，未还原大弹窗 DOM。
- 原版 `Show full file` 在 `DiffViewer` 中用虚拟滚动/行高测量；这里直接渲染全部已截断行，无虚拟化。
- `ConversationFilePreview` 未接入会话分组（`view-tool-call-group` 的 `N sections` 折叠）与 `tool-call-meta` 行；
  这些属于 `ToolCallRow` / 时间线编排，本次未改动。
- `openFile` 仅广播事件并校验可读，不直接操作右侧面板 store；宿主监听 `copilot:open-file` 的实现由右侧面板/工作区模块另行提供。
