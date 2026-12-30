# R54 调研 — 工具调用行分发器与工具注册表（ToolCallRow / toolRegistry）

源切片目录（只读数据）：`github-app-no-soure/files/github-exe-extracted/assets/`。
本文件记录第四轮 R4-06 的原版依据：工具调用分派、通用工具行（bash/edit/search/view/generic）、折叠/展开、
状态图标、耗时与输出截断，以及重建 `ToolCallRow.tsx` 与注册表契约的对应关系。

## 1. 来源切片

| 源文件 | 关键位置 | 内容与结论 |
|---|---:|---|
| `Conversation-DTjFx5aJ.js` | 约 41.7KB–56KB | 时间线工具调用列表容器 `Bu`：`data-testid="tool-call-list-item"`、`data-tool-call-list-item-key`、最多 50 条与 `Show N earlier tool calls`；`view-tool-call-group` / `tool-call-group` 分组；单条 `view-tool-call` 分组成员 `Cu` 使用 `on(arguments)`、`status === 'failed' \| 'running'`、空态 `Loading…` / `No error details` / `No content`，外框 `mt-1 w-full overflow-hidden rounded-medium border border-muted bg-default` |
| `useConversationTaskOpener-Bff7rtj7.js` | 约 36.7KB（generic）、61.9KB（bash `iO`/`oO`/`sO`）、70.6KB（github-code-search `VQ`）、72.9KB（edit `g$`/`_$`）、82.8KB（search `bce`/`xce`）、85.2KB（view `Qce`/`D2`）、85.9KB（注册表 `nle` 与分发器 `A2`） | 原版工具名 → 组件映射表 `nle`；分发器 `A2` 取 `Qi(toolCall).name.canonicalName`，命中 `nle` 且非禁用时渲染专用卡片，未命中回退通用卡片 `Az`；外层 `j2` 提供 `data-tool-call-id` 与 `tool-call-row:${r}:${A}` 观测 id |
| `StartupPermissionPrompt-B3VSX06M.js` | 约 12.3KB–17.4KB | 通用折叠触发 `un`（导出为 `MT`）与详情面板 `mn`（导出为 `_T`）、详情行 `hn`、原始输出入口 `Ht` |
| `ActivityTicker-gwpex6Wx.js` | `xt`（导出为 `Mie`） | 耗时格式：`null → —`；`<1000ms` → `${n}ms`；`<60s` → 取 `Math.round(e/100)` 十分位，`>=600` 为 `1m 0s`，否则 `${(t/10).toFixed(1)}s`；`>=60s` → `${m}m ${s}s`（`>=1h` 为 `${h}h ${m}m`） |
| `formatBytes-CoNO5eYi.js` | `n`（导出为 `US`） | 字节格式：`<1024` → `${n} B`；否则除以 1024 取 `toFixed(1)` 并进位 `KB/MB/GB/TB` |
| `time-ago-format-1OEl4uEw.js` | `h`（导出为 `Ng`） | 元信息 `Started` 时间格式（`MMM d, yyyy · h:mm AM/PM`，UTC） |
| `officeToolCallProgress-Bdnbf8S2.js` | 1.7KB | 办公类工具调用辅助：非 MCP 已知工具判定 `u`、动作标题归一化 `d` / 比较 `f` / 有效标题 `p`、父调用 → 卡片映射 `m`、app+artifactUrl 文件卡片 `h`、办公 app 标题 `g`、`1.5: Headline\nDetails` 进度消息拆分 `y` / `b` / `x`（headline/full message）、办公工具调用判定 `v`（`open_${app}_canvas` 等） |

## 2. 原版工具分派

`useConversationTaskOpener-Bff7rtj7.js` 中注册表 `nle`（原版压缩符号）是工具名到组件的字典：

```text
bash → bash 卡片（iO）
edit → edit 卡片（g$）；apply_patch → 补丁卡片（cZ）
view → view 卡片（Qce）；show_file → show_file 卡片（Nce）
search → search 卡片（bce）；lexical_code_search / semantic_code_search → 代码搜索卡片（VQ）
task / task_complete / create_issue / create_pull_request / publish_chat_update / respond_to_session_plan / ...
     → 各自任务/PR/Issue/计划卡片
update_todo / update_profile / update_project_memory / skill / web_fetch / ...
     → 专用轻量行
未命中 → 通用卡片 Az（generic-tool-call）
```

分发器 `A2` 的行为：

1. `const name = Qi(toolCall).name.canonicalName`；为空直接返回 `null`。
2. 若存在 AHP fusion phase、office 文件卡片（`showsOfficeFileCard`）、workflow 提案或 kit，则优先渲染对应卡片。
3. 否则按 `nle[canonicalName]` 取组件；`!nf(name) || Ro(toolCall)` 条件命中时渲染注册组件，否则回退 `Az`。
4. 每条工具调用外包 `div[data-tool-call-id]`；不可见（`!pa(toolCall, T)`）时返回 `null`。
5. 特例：`view` / `image_generation` / `ask_user` 之外的卡片还会消费 `imageResults`；`remoteFileEdits` 渲染额外编辑摘要。

## 3. 原版通用工具行结构

### 3.1 折叠触发 `un`（`MT`）

```text
button[type=button][data-disclosure-row-button][aria-expanded][aria-label?][aria-describedby?]
  data-panel-open (展开时)
  class="group flex w-full cursor-pointer items-center gap-2 rounded-small text-left text-body-ui leading-body-ui
         text-muted hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
  > span.size-3.5(图标容器) + children(标题/摘要/尾部)
```

### 3.2 通用卡片 `Az` / `jz`（`generic-tool-call`）

- 外层：`div[data-testid="generic-tool-call"][data-a11y-chat-announcement][data-streaming?]`
- 触发行：工具图标（失败为 `text-danger` 的 `x` 图标，否则 `ZD` 按工具类型选择终端/文件/搜索/工具图标）+ 人类可读工具名；
  工具名右侧为非运行态参数摘要 `span.min-w-0.max-w-[250px].truncate.text-body-ui.leading-body-ui.text-disabled`；
  `imageResults` 存在时追加 ` · N image(s)`。
- 展开体 `jz` → 详情面板 `mn`，入参：
  - `details`：`Progress`（运行中进度消息，`pre[data-selectable]`，`whitespace-pre-wrap break-all text-body-ui leading-body-ui text-muted`）、
    `Program`（`run_program` 的代码块）、其余为参数 JSON（`rz(JSON.stringify(args, null, 2), isObject)`）；
  - `content`：失败取 `errorContent ?? error ?? result`，否则取 `derivedDisplayResult ?? result`（配合 `outputChunks` 合并流）；
  - `emptyMessage`：运行中 `Running...`；失败 `No error details`；否则 `No output`；
  - `rawPayload` / `rawTitle`：`Raw ${displayName} output`；
  - `isError`：失败为 `true`（正文 `text-danger`，否则 `text-muted`）；
  - `footer`：`tool-call-meta`。

### 3.3 详情面板 `mn`（`_T`）

```text
div.mb-2.w-full.overflow-hidden.rounded-medium.border.border-muted.bg-default
  (details 或 headerContent 存在时)
    div.px-3[.border-b.border-muted].py-2
      div.flex.justify-between.gap-3(.items-center 当 inline header)
        div.min-w-0.flex-1
          dl.min-w-0.space-y-2 > 每项 div.min-w-0 > dt.mb-1.text-body-small.text-muted + dd(span.block.break-all.text-default)
        (renderContentActionsInHeader && rawButton) div.flex.shrink-0.items-center.gap-1
  (hideOutput 时不渲染)
    div.relative.w-full[data-testid="tool-call-output"]
      (rawButton 绝对定位 top-2 right-3 z-10，非 inline header 时)
      div[data-selectable][class=有内容时 h-auto overflow-auto px-3 py-2 max-h-44(+pr-24 当有 raw 按钮) ；空态 px-3 py-2]
        - 有内容：pre.min-w-0.whitespace-pre-wrap.break-all.font-mono.text-code-block.leading-code-block
                  (失败 text-danger / 默认 text-muted / 可覆盖 contentClassName)
                  文本为 clamp 后内容 + 若截断在字符边界切分
        - 空态：div.text-body-ui.leading-body-ui.text-muted > emptyMessage
  footer（如 tool-call-meta）
```

- 文本截断 `Rve`（`useWebSocketTransport`）：`Ive = { maxChars: 1200, maxLines: 18 }`；
  先按行数截断（`slice(0, 18).join('\n')`），再按字符数截断（`slice(0, 1200)`），任一触发 `isClamped: true`。
- 原始输出按钮 `Ht`：仅在有 `rawTitle` 且内容被截断（或 `showRawButton`）时出现；按钮 `aria-label/title = rawTitle`（`Raw ${name} output`），
  弹窗展示 `rawPayload`，带 `Copy raw output` 操作。

### 3.4 元信息 `tool-call-meta`（`JD` / `qie` / `UD`）

```text
dl[data-testid="tool-call-meta"][data-agent-transcript-ancillary]
  class="flex flex-wrap gap-x-4 gap-y-1 border-t border-muted px-3 py-2 text-body-small text-muted"
  每项 div.flex.min-w-0.items-baseline.gap-1 > dt.shrink-0.text-muted + dd.min-w-0.break-words.text-default
```

字段顺序与规则：

1. `Started`：`startedAt ?? toolCall.startedAt`（`Ng` 格式化时间），已知开始时间且可解析时输出。
2. `Duration`：已结束（`completedAt` 存在或 `status !== 'running'`）且起止可解析且 `end >= start` 时输出 `Mie(end - start)`；
   独立任务运行时取子任务 `completedAt`。
3. `Stored output`（若传入 `storedOutputByteLength`）否则 `Output`：输出非空时 `US(TextEncoder().encode(output).length)`。
4. `Sandbox`：`Ran outside sandbox` 或 `Enforced` / `Not enforced`（`WD`）。

### 3.5 各专用工具行的标题/空态词汇（对照）

| 类型 | testid | testid / 文案 | 运行中 | 失败 | 空态 |
|---|---|---|---|---|---|
| bash | `bash-tool-call` | 标题 `description` 首字母大写或 `Bash`；折叠时命令预览 `truncateCommand`（首行 60 字符 + `…`）；命令块 `$ ` + `(no command provided)` | 标题用动画文本；空输出 `Running…`（独立任务）或 `No output` | `Failed` / `No error details` | `No output` |
| edit / create | `edit-tool-call` | `Create ` 或 `Edit ` + 基线文件名（`bl(displayPath)`）；`create`/`write`/`write_file` 为 create；运行中尾部 `…`；`data-a11y-chat-announcement="file-create" \| "file-edit"` | 尾部 `…` | 错误文本 + 红色 `x` 图标 | 差异面板（删除/新增行） |
| search | `search-tool-call` | `Searched` + `pattern \|\| query`（缺失 `pattern missing`）；`data-a11y-chat-announcement="code-search"`，失败为 `tool-call` | `Searching...` | `No error details` | `No results`（glob 为 `No matches`） |
| view | `view-tool-call` | `View ${basename}`；`data-a11y-chat-announcement="file-read"`；运行中尾部 `…` | `Loading…` | `Failed` / `No error details` | `No content` |
| generic | `generic-tool-call` | 人类可读工具名（`_`/`-` → 空格并首字母大写）+ 参数摘要 | `Running...` | `No error details` | `No output` |

## 4. 重建映射（R4-06）

| 原版符号 / 机制 | 重建位置 | 说明 |
|---|---|---|
| `nle` 工具字典 + `A2` 分发器 | `frontend/src/features/conversation/toolRegistry.tsx`（由 w4-conv-index 提供） | 导出 `renderRegisteredTool(message: ConversationMessage): ReactNode \| null`；工具名 → 专用卡片（ReadFile/WriteFile/EditFile/DeleteFile/Bash/Search/Web/Mcp/Diff/FileChanges/Plan/ToolApproval/Question 等） |
| `jz` / `Az` 通用卡片 | `ToolCallRow.tsx` 通用回退分支 | 保持 `generic-tool-call` testid、人类可读名称、参数摘要、详情面板 |
| `un`（`MT`）折叠触发 | `ToolCallRow.tsx` 触发按钮 | 保留 `data-disclosure-row-button`、`aria-expanded`、`TRIGGER_CLASS` |
| `mn`（`_T`）详情面板 | `ToolCallRow.tsx` 展开面板 | 保留 `tool-call-output` / `tool-call-arguments` / `tool-call-result` / `tool-call-error`；新增 `Raw output` 切换（`tool-call-raw-output`） |
| `Rve` 截断参数 | `ToolCallRow.tsx` `clampText` | `OUTPUT_MAX_CHARS = 1200`、`OUTPUT_MAX_LINES = 18`，截断容器 `max-h-44 overflow-auto` |
| `Mie` / `US` | `ToolCallRow.tsx` `formatToolDuration` / `formatByteSize` | 与原版算法逐字对齐 |
| `JD` 元信息 | `ToolCallRow.tsx` `tool-call-meta` | `Duration` 与 `Output` 字节数（重建未接入独立任务存储，不输出 `Sandbox` / `Stored output`） |
| `Ht` 原始输出入口 | `ToolCallRow.tsx` `tool-call-raw-output` | 重建以行内展开/收起切换代替原版弹窗 |
| `officeToolCallProgress-Bdnbf8S2.js` | 注册表/办公卡片（其他 worker） | 进度消息 `headline`/`details` 拆分与办公 app 卡片归属由办公工具卡片使用 |

## 5. 已知差异

- 原版按工具名在 `nle` 中精确分派并区分 `canonicalName`、AHP fusion、office 文件卡、workflow 提案、kit 等前置分支；重建注册表以 `ConversationMessage` 的 `toolName` 为准，未还原这些会话级前置分支。
- 原版原始输出按钮打开居中弹窗（含 `Copy raw output`），重建在行内切换完整文本（`Raw output` / `Show less`），未引入对话框依赖。
- 原版 `tool-call-meta` 还包含 `Started`、`Stored output`、`Sandbox`（`Ran outside sandbox` / `Enforced` / `Not enforced`）；重建只输出 `Duration` 与 `Output` 字节数，因为前端消息模型没有 sandbox 与独立任务输出字段。
- 原版输出正文默认 `text-muted`，重建对非失败输出沿用 `text-muted`，失败输出 `text-danger`；与原版一致。
- 原版 `tool-call-list-item` 属于分组容器，重建保持单条工具行渲染（时间线仍由 `ConversationTimeline` 负责 `Show N earlier tool calls`）。
