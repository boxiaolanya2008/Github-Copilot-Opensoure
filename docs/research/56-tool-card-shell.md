# R56 调研 — 工具调用卡片统一外壳（ToolCardShell）与通用行还原

源切片目录（只读数据）：`github-app-no-soure/files/github-exe-extracted/assets/`。
本文件记录第五轮 R5-02 的原版依据：工具卡片头部（disclosure 行）、单层卡片外壳、通用工具卡片内容、
状态与耗时、图标/chevron，以及重建 `ToolCardShell.tsx` 与 `ToolCallRow.tsx` 的对照关系。

## 1. 来源切片

| 源文件 | 关键位置 | 内容与结论 |
|---|---:|---|
| `StartupPermissionPrompt-B3VSX06M.js` | 12.0KB–14.2KB（`un`，导出 `y as MT`） | 原版折叠/展开触发行：`<button type="button" data-disclosure-row-button aria-expanded data-panel-open?>`，class 为 `group flex w-full cursor-pointer items-center gap-2 rounded-small text-left text-body-ui leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default`；左侧图标由 `xt` 包裹 `sizeClassName="size-3.5"`（图标本体 12px），随后是标题子节点；无边框、无背景盒 |
| `StartupPermissionPrompt-B3VSX06M.js` | 14.2KB–17.4KB（`mn`，导出 `g as _T`） | 原版通用工具卡片外壳：外层 `mb-2 w-full overflow-hidden rounded-medium border border-muted bg-default`；可选头部 `px-3 py-2` + `border-b border-muted`（`headerLayout="inline"` 为 `py-1.5`），flex `justify-between gap-3 items-start`；内容区 `data-testid="tool-call-output"`，`data-selectable` 内 `px-3 py-2`（截断时 `h-auto overflow-auto max-h-44 pr-24`）；空态 `text-body-ui leading-body-ui text-muted` |
| `StartupPermissionPrompt-B3VSX06M.js` | 8.2KB–10.8KB（`Jt`，导出 `E as sT`） | 折叠面板本体，紧随 disclosure 按钮之后，无额外间距容器；展开内容直接落在卡片内 |
| `useConversationTaskOpener-Bff7rtj7.js` | 约 57KB–64KB（bash `iO` / `oO` / `sO`） | bash 卡片：头部 `MT`（图标 `ZD` 12px + 标题 `displayLabel` + 折叠态命令预览 `max-w-[250px] truncate font-mono text-code-inline text-disabled`）；面板外层非 flush 时 `w-full overflow-hidden rounded-medium border border-muted bg-default`；命令区 `px-3 py-2` 无上边框，输出区 `border-t border-muted`，自动批准说明 `border-t border-muted px-3 py-2`，元信息 `border-t border-muted px-3 py-2 text-body-small text-muted` |
| `useConversationTaskOpener-Bff7rtj7.js` | 约 358KB–376KB（通用工具卡片 `Az` + 详情 `jz`） | 通用工具调用外层 `data-testid="generic-tool-call"`，结构为 `[disclosure 行][sr-only 进度/说明][图片][折叠面板(详情 _T)]`；disclosure 行图标由 `ZD` 选择（12px），标题 `min-w-0 truncate`，参数摘要 `min-w-0 max-w-[250px] truncate text-body-ui leading-body-ui text-disabled`；`displayName` 与参数摘要同时存在时折叠态显示摘要；进度提示 `data-testid="tool-call-progress"` 为 `min-w-0 truncate pl-5.5 text-body-small leading-body-small text-disabled` |
| `useConversationTaskOpener-Bff7rtj7.js` | 约 174KB（`Yme`） | 工具标题词汇：`view`/`read` → `View ${basename}`（缺失时 `Reading file`）；`edit`/`create`/`write` → `Edit ${file}`（缺失时 `Editing file`）；`bash`/`powershell` → 描述或 `Running command`；`search` → `Search "pattern"` / `Searching`；`task` → 描述或 `Running task`；`skill` → `Load skill` |
| `useConversationTaskOpener-Bff7rtj7.js` | `lO` 与 `jse` | 原版耗时：`<1s` 显示 `<1s`；`lO(ms)` 取整秒，`<60s` → `${s}s`，`<60m` → `${m}m ${s}s`（无秒为 `${m}m`），否则 `${h}h ${m}m` |
| `useConversationTaskOpener-Bff7rtj7.js` | `qie` / `JD`（元信息） | 元信息项：`Started`、`Duration`、`Output`（字节）、`Sandbox`；渲染为 `dl` class `flex flex-wrap gap-x-4 gap-y-1 border-t border-muted px-3 py-2 text-body-small text-muted` |
| `Conversation-DTjFx5aJ.js` | 约 50KB–58KB（`Bu` 列表容器） | 行容器 `data-testid="tool-call-list-item"` / `data-tool-call-list-item-key` / `data-a11y-announcement-id`，`marginBottom` 非末行为 8；点击捕获委托到 `[data-disclosure-row-button]` 展开/收起 |
| `Conversation-DTjFx5aJ.js` | 约 54.6KB（`he` 委托） | 列表容器通过 `closest('[data-disclosure-row-button]')` 检测 `aria-expanded === 'false'` 后触发展开逻辑，因此头行按钮必须保留 `data-disclosure-row-button` 与 `aria-expanded` |
| `app-base.part2.css` | 4406–4540 行 | `rounded-medium` / `rounded-small` 圆角 token 定义，卡片与触发按钮均使用 |
| `app-base.part*.css` | `border-muted` / `bg-default` / `text-muted` 等 | 原版工具卡片配色：卡片底色 `var(--background-color-default)`，边框 `border-muted`，正文 `text-muted`，hover 提升为 `text-default` |

## 2. 原版 DOM 结构（通用工具行 + bash 卡片）

```text
div[data-testid="tool-call-row"] (flex justify-start)
  div[data-testid="tool-call-list-item"][data-tool-call-list-item-key][style="margin-bottom: 8px"]
    div[data-testid="generic-tool-call" | "bash-tool-call"][data-a11y-chat-announcement]
      button[data-disclosure-row-button][aria-expanded]           ← 头行：无边框/无背景
        span.size-3.5  (icon 12px)
        span.flex-1 (title + 参数摘要)
        [右侧：状态 chip + 耗时 + 可选时间戳 + chevron]
      div[data-testid="tool-call-card"]                           ← 唯一的圆角边框盒
        div.px-3.py-2  ($ 命令 / 参数)
        div.border-t.border-muted.px-3.py-2[data-testid="tool-call-result"]
        dl.border-t.border-muted.px-3.py-2[data-testid="tool-call-meta"]
```

原版头部与卡片是**两个平级元素**：头行按钮本身没有 border/bg/rounded-medium，只有 `rounded-small` 的 focus/hover 文本色；
内容卡片是唯一带 `rounded-medium border border-muted bg-default` 的容器。重建旧版把头部包进外层盒并在卡片内再放一层
「toolName + 状态」标题条，导致截图 #12 中多层嵌套盒与重复边框；R5-02 按原版改为单层卡片，并移除卡片内重复标题条。

## 3. 旧版与新版差异

| 项目 | 旧版 `ToolCallRow` | R5-02 还原 |
|---|---|---|
| 头部 | `TRIGGER_CLASS` 无 `rounded-small`，outline offset 为 `1` | 与原版 `un` 一致：`rounded-small`、`-outline-offset-2` |
| 图标 | 14px，无固定 `size-3.5` 槽 | 12px，外层 `size-3.5` 居中槽 |
| 展开体 | 外层卡片内再放标题条（toolName + 状态），再分 section | 单层卡片；无重复标题条；首段无上边框，其余段 `border-t border-muted` |
| bash 命令/输出 | 命令段与输出段均 `border-b` | 命令段在首部无边框；输出段 `border-t border-muted` |
| 耗时 | `52.0s` / `12ms` | 原版 `lO`：`52s` / `1m 2s` / `1h 3m`（`<1s` 在行内为 `0s`） |
| 折叠失败态 | 本地 effect 强制展开 | `ToolCardShell` 统一处理 `statusKind === 'error'` 自动展开 |
| 通用性 | 逻辑全部内联 | `ToolCardShell` 提供统一 `title/icon/statusLabel/statusKind/durationLabel/createdAt/defaultExpanded/errorPreview/cardTestId/announcement...` API，供专用工具卡片接入 |

## 4. 验收

- `ToolCardShell` 导出 `ToolCardShell`、`ToolStatusChip`、`TOOL_DISCLOSURE_TRIGGER_CLASS`、`TOOL_CARD_BODY_CLASS`、
  `ToolCardShellProps`、`ToolStatusKind`。
- `ToolCallRow` 保持 `ToolCallRowProps` 与全部既有 testid：`tool-call-row`、`tool-call-list-item`、
  `bash-tool-call` / `edit-tool-call` / `search-tool-call` / `view-tool-call` / `generic-tool-call`、
  `tool-call-status`、`tool-call-card`、`tool-call-result`、`tool-call-output`、`tool-call-error`、`tool-call-error-preview`、
  `tool-call-arguments`、`tool-call-meta`、`tool-call-raw-output`、`tool-call-duration`。
- `renderRegisteredTool` 优先逻辑保持不变。
- 行内仅一个带边框圆角的卡片；头行保留 `data-disclosure-row-button` 与 `aria-expanded`，兼容列表容器点击委托。
- 验证命令：`npx tsc --noEmit -p frontend/tsconfig.json`（本模块文件无错误；仓库已有的 `toolRegistry.tsx` 错误不属于本任务）；
  `npx vitest run tests/conversation-tools.test.ts tests/workspace-picker.test.ts`。

## 5. R6-02 通用/查看类卡片去冗余（2026-12-30）

用户截图 #12/#13 指出通用/查看类工具卡片仍铺开原始 JSON 参数、`arguments` 键值对与对象结果字段。按原版 bundle
重新核对后，本任务只做“精简内容”清理，不改动专用卡片（Bash / Write / Edit / Diff / MCP / Plan 等）。

### 5.1 本次读取的原版文件与关键符号

| 源文件 | 关键位置/符号 | 结论 |
|---|---|---|
| `useConversationTaskOpener-Bff7rtj7.js` | `Az`（约 356KB–365KB，通用工具行）、`jz`（展开面板）、`Vj`（参数转 JSON/文本）、`Hj`（头部折叠态参数摘要）、`rz`（`Arguments` 明细行）、`qie`/`JD`（`tool-call-meta`）、`nO`（流式输出分片合并） | 原版头行是 `MT` 单行 disclosure，右侧可带 `Hj` 生成的单条 `key: value` 摘要；展开体 `_T` 的内容是输出 `<pre>`，元信息在 `JD` 页脚 |
| `useConversationTaskOpener-Bff7rtj7.js` | `Qce`/`D2`/`k2`/`Zce`/`w2`/`x2`（约 850KB–862KB，`view-tool-call`）、`uhe`/`Qme`/`phe`/`Ive`/`fhe` | 原版 `view`/`read` 卡片：`View <basename>` 头行；文件模式走 `eC` 代码查看器（带行号、`maxLines: 18`、`Show more`），目录模式直接把结果文本放进 `<pre>` |
| `StartupPermissionPrompt-B3VSX06M.js` | `mn`/`_T`（约 14.7KB，单层卡片）、`hn`（明细行）、`Ht`（Raw output 弹窗触发）、`nr`/`tr`/`er`（文件头）、`Jt`/`sT`（折叠面板） | `_T` 头部 `dl` 只承载 `details`（`Progress`、`Arguments` 等），输出区 `data-testid="tool-call-output"` 只放内容与空态，没有 “Output” 标题行；无原始 JSON 输出时走 `emptyMessage` |
| `Conversation-DTjFx5aJ.js` | 约 54.6KB（`tool-call-list-item`、`[data-disclosure-row-button]` 点击委托） | 头行按钮必须保留 `data-disclosure-row-button` 与 `aria-expanded`，容器靠它展开/收起 |
| `useWebSocketTransport-B_zITPWP.js` | `kfe`（工具别名）、`uhe`/`Qme`/`phe`/`Ive`/`fhe`（查看类解析）、`Yme`/`Vme`（标题词汇） | 原版无 `list_dir` 注册项，未知工具标题由通用标签 `Vme` 生成：`list_dir` → `List dir` |
| `sessionDisclosure-CTf4nkfc.js` | `i`/`a`（`Expand nested sessions` 折叠图标） | 仅是侧栏嵌套会话 disclosure，不参与工具卡片渲染；确认无需照搬 |
| `frontend/src/styles/original/app-base.part*.css` | `rounded-medium`、`rounded-small`、`border-muted`、`bg-default`、`text-muted`、`text-disabled`、`max-h-44` | 通用卡片沿用原版 token：单层 `rounded-medium border border-muted bg-default`，内容区 `px-3 py-2`，截断 `max-h-44 overflow-auto`，正文等宽 `text-code-block leading-code-block` |

### 5.2 对照改动

| 项目 | R6-02 之前 | R6-02 之后 |
|---|---|---|
| 参数 JSON 块 | `ToolCallRow` 对所有非 bash 变体渲染 `tool-call-arguments` 的 `JSON.stringify(args, null, 2)` | 删除参数块，不再渲染 `Arguments` JSON/`tool-call-arguments` |
| 输出标题 | 输出区顶部渲染 `<span>Output</span>` 与右侧 Raw output 按钮 | 去掉 “Output” 字段名，只在截断时保留右上 `Raw output` / `Show less` 按钮（`tool-call-raw-output`） |
| 通用头行摘要 | 取首个命中值（`summarizeArguments` 返回裸值，如 `List dir .`） | 按原版 `Hj` 取 `query`/`title`/`body` 或首个标量参数字段 → `key: value` 折叠摘要（如 `path: .`），CSS `max-w-[250px] truncate text-disabled` |
| 对象结果兜底 | `extractResult` 对无法识别的对象/数组 `JSON.stringify` 成原始 JSON（即“元素数据”类展示） | 不再序列化对象/数组；无 `output`/`content`/`text`/`result`/`error` 时输出为空并走空态 |
| `list_dir` 内容 | 展开显示 `Arguments {"path":"."}` + `Output` 文本块 | 通用卡片（`generic-tool-call`）标题 `List dir`，展开体用 `directory-listing` 渲染文件夹/文件图标 + 名称（目录追加 `/`），空目录显示 `(empty directory)`，无 JSON、无重复头部 |
| 见 56-view-tool.md R6-02 节 | `ViewTool` 文件内容为纯 `<pre>`，对象结果未知字段会 JSON 序列化 | 文件模式带行号（起始行取 `view_range[0]`，默认 1）；未知对象结果不 JSON 序列化；`parseListingEntries`/`FolderIcon` 导出供通用卡片复用 |

保留项：`renderRegisteredTool` 优先逻辑；`ToolCardShell` 头行/单层卡片结构；testid `tool-call-row`、`tool-call-list-item`、
`tool-call-status`、`tool-call-card`、`tool-call-result`、`tool-call-error`、`tool-call-error-preview`、`tool-call-meta`、
`tool-call-raw-output`、`tool-call-duration`、`bash-tool-call`/`edit-tool-call`/`search-tool-call`/`view-tool-call`/`generic-tool-call`、
`directory-listing`。`tool-call-arguments` 仅从 `ToolCallRow` 通用卡片移除。

### 5.3 验证（R6-02）

- `npx tsc --noEmit -p frontend/tsconfig.json` → 退出码 0。
- `npx vitest run tests/conversation-tools.test.ts tests/conversation-components.test.ts` → 2 files passed，33 passed / 17 skipped（2026-12-30）。
