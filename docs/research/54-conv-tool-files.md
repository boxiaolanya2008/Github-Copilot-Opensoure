# 54 — 文件类工具卡片还原调研（R4-07）

本文记录原版 Copilot 桌面端（提取产物 `github-app-no-soure/files/github-exe-extracted/assets/`）中
“读取文件 / 写入或创建文件 / 编辑文件 / 删除文件”工具卡片的实际实现依据、工具名映射、DOM 结构、逐字文案与
本轮重建实现（`frontend/src/features/conversation/{Read,Write,Edit,Delete}FileTool.tsx`）的差异。
原版文件均视为只读数据，仅用于行为与文案取证。

## 1. 原版代码位置与关键函数

原版文件工具卡片并不在 `Conversation-DTjFx5aJ.js` 内，而在主 chunk **`useConversationTaskOpener-Bff7rtj7.js`**
（约 1.66 MB）中；工具名规范化与结果/参数解析辅助函数位于 **`useWebSocketTransport-B_zITPWP.js`**。
`Conversation-DTjFx5aJ.js` 只负责渲染单个工具调用行 `ze(toolCall)`、折叠工具栏与无障碍播报。
`ChatPanel-CQdhw6-p.js` 仅 1 KB，只导入会话槽位，不含卡片 DOM。

| 函数 / 符号（原版混淆名） | 文件 | 作用 |
|---|---|---|
| `kfe` 映射表 + `Ai` / `Di` / `Oi` | `useWebSocketTransport` | 工具名小写归一化（`Di` 返回 normalizedName，`Oi` 返回 canonicalName）；别名：`read`→`view`、`read_file`→`view`、`rg`/`grep`/`glob`→`search`、`str_replace_editor`→`edit`、`create`→`edit`、`write`→`edit`、`write_file`→`edit`、`powershell`→`bash` |
| `ga(e)` | `useWebSocketTransport` | 参数解析：对象直接返回；字符串仅当 `JSON.parse` 得到非数组对象时返回，否则 `null` |
| `ha(e)` / `fs(e)` / `ed(e)` | `useWebSocketTransport` / `useConversationTaskOpener` | 取 `file_path` 或 `path`，trim 后作为路径 |
| `Yme(toolName, arguments)` | `useWebSocketTransport` | 生成工具标题：`edit`/`str_replace_editor`/`create`/`write` 有路径时为 `Edit <basename>`，无路径为 `Editing file`；`view`/`read` 为 `View <basename>` / `Reading file`；`apply_patch` 用补丁解析结果；`bash`、`glob`/`grep`/`search`、`task`、`skill` 等其它分支 |
| `Jme(e)` / `nme(patch)` / `Kme(files)` / `$pe(change)` | `useWebSocketTransport` | `apply_patch` 补丁解析：按 `*** Add File:` / `*** Update File:` / `*** Delete File:` 拆分；单文件标题为 `Create`/`Edit`/`Delete` + basename，多文件为 `Edit N files` |
| `u5e(toolCall)` | `useWebSocketTransport` | 决定无障碍播报类别：`view`→`file-read`；`edit` 且原始名在 `create`/`write`/`write_file` 中→`file-create`，否则 `file-edit`；`apply_patch` 且仅一处 `add`→`file-create`，否则 `file-edit` |
| `d5e(toolCall)` | `useWebSocketTransport` | 在 `u5e` 为 `file-create` 时把标题 `Edit X` 改写为 `Create X`、`Editing file` 改写为 `Creating file` |
| `Uve` / `Bve` / `Hve` / `_a` / `xo` | `useWebSocketTransport` | 变更行数统计：`write`/`create` 取 `content`/`file_text` 行数作为 insertions；`edit`/`str_replace_editor` 对比 `old_string`/`old_str` 与 `new_string`/`new_str` 统计增删行；`apply_patch` 累加各段 |
| `Qce`（`view-tool-call` 卡片） | `useConversationTaskOpener` | 读取文件卡片组件（React.memo） |
| `g$` / `_$`（`edit-tool-call` 卡片） | `useConversationTaskOpener` | 编辑 / 创建文件卡片组件（React.memo）与展开体 |
| `h$(toolCall)` | `useConversationTaskOpener` | 编辑卡片数据：`isCreate`（`create`/`write`/`write_file`）、`filePath`、`displayPath`、`oldString`（`old_string`/`old_str`）、`newString`（创建取 `content`/`file_text`，编辑取 `new_string`/`new_str`）、`hasContent` |
| `ZD(toolCall)` | `useConversationTaskOpener` | 工具图标选择：`view` 为文件图标（目录/内容形状不同），`edit` 为文件图标或新建图标，失败时为错误图标 `Ah` |
| `MT` / `sT` / `TS` / `xT` / `JD` / `UD` / `qD` / `Fz` / `OT` | `useConversationTaskOpener`（外部 chunk 绑定） | 折叠行头、折叠展开容器、增删行统计 `TS`（`insertions`/`deletions`）、diff 视图 `xT`、元信息行 `JD`（`Started` / `Duration` / `Output` / `Stored output` / `Sandbox`）、自动批准徽标 `qD`、路径 tooltip `Fz`、文件头 `OT` |

## 2. 原版 DOM、testid 与逐字文案

### 2.1 读取文件（`view-tool-call`）

- 根：`div[data-testid="view-tool-call"][data-a11y-chat-announcement="file-read"]`。
- 折叠行头（`MT`，按钮带 `data-disclosure-row-button`，`aria-expanded`）：
  - 图标：失败为红色错误图标；否则 `ZD`（`view` 分支为文件图标 `Bl` / 目录图标 `lh`）。
  - 标题：`View ` + `<basename>`（`Fz` 包裹，hover 显示完整路径 `displayPath` / `filePath`）。
  - 运行中追加 `…`（`span.text-disabled`）。
- 展开体（`sT` 包裹 `k2`）：
  - 头部：文件名 + 可选行范围（`view_range` 计算为 `start-end`），若可打开文件则点击打开（`OT.onClick`）。
  - 内容：成功时显示 `result` 文本（去行号前缀、代码视图），错误时显示 `error`，空态按状态取
    `Loading…`（running）/ `No error details`（failed）/ `No content`（completed）。
  - 截断提示：`p[data-testid="view-truncation-notice"]`，文案来自结果中的截断说明。
  - 底部元信息 `JD`（`data-testid="tool-call-meta"`）：`Started`、`Duration`、`Output`（字节数）、`Sandbox` 等。
  - 图片读取分支另渲染 `view-tool-call-image`（`JR` / `Ny`），不在本轮文本卡片范围内。

### 2.2 创建 / 写入文件（`edit-tool-call` + `file-create`）

- 原始工具名：`create`、`write`、`write_file`。
- 根：`div[data-testid="edit-tool-call"][data-a11y-chat-announcement="file-create"]`。
- 标题由 `h$` + `d5e` 决定：`Create ` + basename（工具内部为 `Edit` 前缀，`file-create` 分支改写为 `Create`）。
- 折叠行头：文件/新建图标（失败为红色错误图标）；标题；有内容且非失败/非运行中时显示增删行统计 `+<insertions>`（`TS`）；
  运行中 `…`。
- 展开体：失败时显示 `error`；成功时显示 diff 视图（原内容为空，新内容取 `content`/`file_text`，全部为新增行）；
  底部 `JD` 元信息（`Started`、`Duration`、`Output` 等）与 `qD` 自动批准徽标。

### 2.3 编辑文件（`edit-tool-call` + `file-edit`）

- 原始工具名：`edit`、`str_replace_editor`；`apply_patch` 走补丁分支（多文件时 `Edit N files`，单文件按 `Create`/`Edit`/`Delete`）。
- 根：`div[data-testid="edit-tool-call"][data-a11y-chat-announcement="file-edit"]`。
- 标题：`Edit ` + basename（带完整路径 tooltip）；`apply_patch` 时为补丁解析结果。
- 增删行统计：旧串取 `old_string`/`old_str`，新串取 `new_string`/`new_str`，逐行 diff 后统计 `insertions`/`deletions`。
- 展开体：失败时显示 `error`（不显示 diff）；成功时 `xT` diff 视图（`originalContent` = oldString，`newContent` = newString），
  底部 `JD` 元信息 + `qD` 自动批准徽标。

### 2.4 删除文件

- 原版 bundle 中**没有**独立的 `delete_file` / `remove_file` 工具名或删除卡片组件：
  - `kfe` 别名表未映射删除类工具；
  - `u5e` 只产出 `cli-command`、`file-read`、`file-create`、`file-edit`、`code-search`、`tool-call`；
  - `Yme` 无删除分支；
  - 删除文件的唯一原版路径是 `apply_patch` 中的 `*** Delete File: <path>`，由 `$pe` 生成 `Delete <basename>` 标题，
    归入 `edit-tool-call`（`file-edit` 类别）。
- 因此本轮 `DeleteFileTool` 属于**合理扩展**：沿用原版编辑卡片的视觉结构，使用 `data-testid="delete-tool-call"`、
  `data-a11y-chat-announcement="file-delete"`、标题 `Delete <basename>`、展开体显示被删内容（若有，`-` 行）与输出/错误/元信息。

## 3. 工具名映射（重建实现）

| 重建组件 | 识别工具名（大小写不敏感，保留 `_`/`-` 归一化） | variant / testid | 播报类别 | 标题 |
|---|---|---|---|---|
| `ReadFileTool` | `view`, `read`, `read_file`, `readfile`, `view_file`, `open_file`, `cat`, `inspect` | `view-tool-call` | `file-read` | `View <basename>` |
| `WriteFileTool` | `write`, `write_file`, `writefile`, `create`, `create_file`, `createfile` | `edit-tool-call` | `file-create` | `Create <basename>` |
| `EditFileTool` | `edit`, `edit_file`, `editfile`, `str_replace_editor`, `str_replace`, `replace`, `replace_in_file`, `apply_patch`, `patch` | `edit-tool-call` | `file-edit`（补丁单文件 `add` 时显示 `Create`） | `Edit <basename>`（单文件补丁按 `Create`/`Edit`/`Delete`，多文件 `Edit N files`） |
| `DeleteFileTool` | `delete`, `delete_file`, `deletefile`, `remove`, `remove_file`, `removefile`, `rm`, `unlink` | `delete-tool-call` | `file-delete` | `Delete <basename>` |

导出常量：`READ_FILE_TOOLS`、`WRITE_FILE_TOOLS`、`EDIT_FILE_TOOLS`、`DELETE_FILE_TOOLS`（供 `ToolCallRow` / 时间线分发复用）。

## 4. 解析规则（与原版对齐）

- 参数：`message.arguments` 若为对象直接使用；若为 JSON 字符串则解析；仅当 `arguments` 为 `undefined` 时回退解析 `message.content`。
- 路径：依次读 `file_path`、`filePath`、`path`、`file`、`filename`（删除额外支持 `target`）；缺失时显示 `unknown file`，tooltip/aria-label 给出完整路径。
- 创建内容：`content`、`file_text`、`text`、`contents`。
- 编辑：旧串 `old_string`/`old_str`/`oldString`/`oldText`，新串 `new_string`/`new_str`/`newString`/`newText`；`apply_patch`/`patch` 解析 `patch`/`input`/`diff` 字段或字符串参数，按 `*** Add|Update|Delete File:` 头拆分并统计 `+`/`-` 行。
- 结果：字符串直接作为输出/错误；对象依次取 `error` 与 `content`/`output`/`text`（或嵌套 `result`），否则 `JSON.stringify`。
- 状态：`status === 'running' | 'streaming'` 为运行中（标题后 `…`，空态 `Loading…`）；`status === 'failed' | 'error'` 或 `success === false` 为失败（错误图标、自动展开、显示错误）；其余为完成。
  - 失败且无 `result` 时，若 `message.content` 为错误文本则显示 `message.content`，否则 `No error details`。
- 元信息 `tool-call-meta`：`Started`（`startedAt ?? createdAt` 的完整时间）、`Duration`（`durationMs` 秒）、`Lines`（读取/创建行数）、`Output`（字符数，原版为字节数）。

## 5. 与原版的差异与取舍

1. **组件拆分**：原版 `view-tool-call` 与 `edit-tool-call` 各自是一个大组件；本轮按任务契约拆为四个具名导出的纯组件
   （`ReadFileTool`、`WriteFileTool`、`EditFileTool`、`DeleteFileTool`），签名为 `ToolCardProps`（`{ message, className }`），
   由 `w4-conv-types` 在 `./types` 定义；不依赖其它 worker 的新文件，仅使用现有 `./icons`、`./format`。
2. **状态展示**：原版卡片运行/失败主要靠 `…`、图标与错误面板表达，无独立状态文字；本轮额外在根节点输出 `data-status`
   （`running` / `failed` / `completed`），并在展开体保留原版 `Started`/`Duration`/`Output` 元信息。
3. **diff 渲染**：原版展开体复用完整的 `xT` 代码 diff 查看器（虚拟滚动、语法高亮、点击打开文件等）；本轮实现轻量行级
   LCS diff（超过 600 行截断）与 `+`/`-` 着色行，保持“增删行统计 + 可展开 diff 摘要”的行为，不含代码查看器的高级交互。
4. **打开文件**：原版通过工作区 store 打开文件/预览；本轮纯组件不依赖 store，在读取卡片展开体点击文件名时派发自定义事件
   `conversation:file-open`（`detail: { path, messageId }`），由外层订阅处理。
5. **图片与截断提示**：原版读取图片工具结果渲染 `view-tool-call-image` 与截断提示 `view-truncation-notice`；本轮以文本方式展示
   `result`，未实现图片预览（不在 R4-07 文本卡片范围内）。
6. **补丁卡片**：原版 `apply_patch` 有独立的补丁解析与逐段 diff，多文件 `Edit N files`；本轮在 `EditFileTool` 中实现补丁文件头解析与
   行级统计/着色，未实现按文件分组的完整 diff 段落。
7. **删除文件**：见 §2.4，原版无独立删除卡片，本轮以扩展实现补齐 `DeleteFileTool`。
8. **自动批准 / 沙箱徽标**：原版 `qD`（`autoApproval`）与 `Sandbox` 信息依赖会话协议字段，`ConversationMessage` 当前无对应字段，未渲染。

## 6. 验证

- 类型检查（在临时补上 `ToolCardProps` 声明、其他 worker 的 `types.ts` 尚未合并时实测通过，退出码 0）：
  `npx tsc --noEmit -p frontend/tsconfig.json`
- 依赖：`ToolCardProps` 由 `w4-conv-types` 在 `frontend/src/features/conversation/types.ts` 中提供（`{ message: ConversationMessage; className?: string }`）。
