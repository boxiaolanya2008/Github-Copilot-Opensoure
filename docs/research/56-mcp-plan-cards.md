# 56 — 会话 MCP / 计划 / 审批 / 提问卡片原版核对（R5-08）

本文件记录第五轮 R5-08 对 `McpToolCard`、`PlanToolCard`、`ToolApprovalCard`、`QuestionToolCard`
四个会话卡片的原版 bundle 逐项核对结果、修正点与遗留差异。对应子系统文档：
`docs/subsystems/56-mcp-plan-cards.md`。

## 1. 原版依据（只读素材）

素材目录：`github-app-no-soure/files/github-exe-extracted/assets/`。

| 文件 | 关键符号 / 字符串 | 用途 |
|---|---|---|
| `useWebSocketTransport-B_zITPWP.js` | `B7`（MCP 标题 `server · tool`）、`$Gn`（server 标签）、`XGn`/`YGn`（Office 内置 server 标签仅限 `builtin`/`unknown`/缺省）、`ma`（按 `[\s_-]+` 拆分并首字母大写）、`Dz`（剥离 `MCP server '<name>':` 与 `MCP request failed:` 前缀）、`yRe='ask_user'`、`_Re='[Skipped by user]'`、`vRe='[Not answered]'`、`xRe`（自动应答文本）、`Fa` 等 | MCP 标题/错误文案与 `ask_user` 结果协议 |
| `officeToolCallProgress-Bdnbf8S2.js` | `u`（`lw` MCP 判定）、`v`（`fw` MCP/MCP-server 判定）、`y`（`dw` 进度解析：剥离 `^\d+(?:\.\d+)?:\s*`，首行 `headline`，其余 `details`）、`x`（`mw` 进度全文） | MCP 运行中进度解析 |
| `useConversationTaskOpener-Bff7rtj7.js` | `Az`/`jz`（通用工具卡片与展开面板）、`mn`（`_T` 详情面板：`dl` 行 `Progress`/`Arguments` + 输出区 `tool-call-output` + 空态）、`un`（`MT` 折叠行按钮）、`gse`/`_se`（行标签/尾注/图标容器）、`Kce`（待办进度行）、`Gce`/`Hce`/`Wce`/`Uce`（参数进度统计）、`FQ`/`TQ`/`EQ`/`zQ`/`RQ`/`IQ`（`ask_user` 工具摘要与答案行）、`Fue`/`Due`/`C4`/`Eue`/`kue`（交互提问面板）、`aSt`/`iSt`（`(recommended)` 后缀） | 四类卡片的主实现 |
| `StartupPermissionPrompt-B3VSX06M.js` | `hi`/`fi`（权限标题、`Don’t …` 拒绝文案、`Always allow …`）、`gi`（详情标题，`mcp` → `toolTitle || serverName/toolName`）、`mn`/`un`（详情面板与折叠行）、`ea`/`Gi`/`Ki`（权限卡片） | 审批卡片文案与按钮 |
| `permissionModeStore-COTkSL_y.js`、`DontAskAgainCheckbox-QYwLbL_x.js` | 权限模式与 “Don’t ask again” 复选框 | 本轮核对，未改动 |
| `useConversationTaskOpener-Fs_o9AXK.css`、`StartupPermissionPrompt-t9wv_ozH.css`、`App-qt0aIhk0.css` | 卡片使用的 Tailwind token 类（`text-body-ui`、`rounded-medium`、`border-muted`、`bg-default` 等） | 类名核对 |

## 2. 逐组件核对结论

### 2.1 `McpToolCard.tsx`

原版行为（`B7` / `Az` / `jz` / `mn` / `dw`）：

- 标题：`server · tool`；server = `mcpServerDisplayName` → Office 标签（仅 `builtin`/`unknown`/缺省，`YGn`）→ `ma(server)`；tool = `mcpToolName` 存在且 `toolTitle` 非空、不以 `/<tool>` 结尾且（`mcpPresentationSource === 'cloud'` 或 `toolTitle !== tool`）时取 `toolTitle`，否则 `ma(tool)`，缺省 `MCP tool`；`takeoff` 服务省略 server。重建 `resolveIdentity` 与此一致。
- 折叠行（原版 `un`）：`group flex w-full cursor-pointer items-center gap-2 rounded-small text-left text-body-ui leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default`；图标容器 `flex size-3.5 shrink-0 items-center justify-center`（失败 `text-danger`）。
- 运行中（原版 `dw` / `mw`）：进度剥离 `^\d+(?:\.\d+)?:\s*` 前缀，首行 `headline`，其余 `details`；`fw` 且 `details` 非空时，行标题改用 `details`，完整进度写入无障碍标签并在展开面板 `Progress` 行显示。
- 错误（原版 `Dz`）：失败时 `error` 优先，再回退 `result`/`derivedDisplayResult`/字符串结果；剥离 `MCP server '<name>':` 与 `MCP request failed:` 前缀；折叠时作为行内 `text-disabled` 上下文（`max-w-[250px] truncate`，失败时 `data-testid="tool-call-error-preview"`），不再单独渲染红色段落。
- 展开面板（原版 `mn`）：`mb-2 w-full overflow-hidden rounded-medium border border-muted bg-default`；上部 `px-3 py-2` + `dl`（`dt` = `mb-1 text-body-small text-muted`，`Progress`/`Arguments`，参数 `max-h-40 overflow-auto`），有输出时带 `border-b border-muted`；下部 `relative w-full` + `data-testid="tool-call-output"`，有内容时渲染 `<pre class="min-w-0 whitespace-pre-wrap break-all font-mono text-code-block leading-code-block ...">`（失败 `text-danger`，否则 `text-default`），空态渲染 `<div class="text-body-ui leading-body-ui text-muted">`，逐字 `Running...` / `No error details` / `No output`。
- 图标改用 `icons.tsx` 的 `McpIcon` / `ErrorIcon`（`size={12}`），不再内联自定义 SVG。

保留的重建扩展：`data-testid="mcp-tool-call"`、`data-mcp-server`、`data-mcp-tool`、状态标签（`Running`/`Failed`/`Cancelled`/`Completed`）与时间戳（原版通用工具行不显示状态文字/时间）；失败时自动展开；`arguments` 也接受 `content` 回退与 JSON 字符串。

### 2.2 `PlanToolCard.tsx`

原版行为（`Kce` / `Gce` / `Hce` / `Wce` / `Uce`）：

- 标题：运行中 `Updating todo list`，否则 `Updated todo list`。
- 进度摘要只从 `arguments` 计算：字符串形态按 `^\s*[-*]\s+\[( |x|X)\]\s*(.*)$` 逐行计数（空标题也计数），数组形态要求条目为对象且 `content`/`title`/`text` 至少一项为字符串，`status` 小写为 `completed`/`done` 或 `done`/`completed`/`checked===true` 计完成。
- 尾部：失败时不显示；否则 `total > 0` → `${completed}/${total} done`；否则运行中 `Updating`、其余 `No checklist items`。
- 图标：`failed` → 错误图标 `text-danger`（`size={12}`）；仅 `status === 'completed'` → 成功图标 `text-success`；其余无图标（原版运行中不显示 spinner）。
- 行结构与类名对齐原版 `Qk` / `gse` / `un`：外行 `mb-2 w-full min-w-0`（原版 `mb-2`），标签 `data-conversation-activity-slot="label"`，尾注 `shrink-0 text-body-ui text-disabled` + `data-coordinator-event-ancillary=""`；按钮沿用原版折叠行类（`rounded-small`、`-outline-offset-2`）。

保留的重建扩展：原版 `Kce` 为 `static` 不可展开；重建按任务契约保留折叠展开的 `Tasks` 清单（`data-testid="plan-tool-card-toggle"` / `plan-tool-card-panel`）与 `TodoList`，以及失败错误文本（`plan-tool-card-error`）。

### 2.3 `ToolApprovalCard.tsx`

原版文案（`hi` / `fi` / `gi`）：

| 工具种类 | 标题 | 拒绝文案 |
|---|---|---|
| 命令类 | `Run this command` | `Don’t run this command` |
| 写文件 | `Write this file` | `Don’t write this file` |
| 读文件 | `Read this file` | `Don’t read this file` |
| MCP 工具（`kind: mcp`） | `Use this MCP tool` | `Don’t use this MCP tool` |
| 其他 / hook / 搜索 | `Run this tool` | `Don’t run this tool` |

- 本轮补齐 MCP 分支：`toolName` 以 `mcp__`/`mcp.`/`mcp_` 开头、等于 `mcp`，或消息带 `mcpServerName` 时使用 `Use this MCP tool` / `Don’t use this MCP tool`，图标 `McpIcon`。
- 状态标签：待审批 `Approval needed`（`attention` 色），通过 `Approved`，拒绝 `Denied`；状态字符串映射保留 `approve*`/`allow*`、`deny*`/`reject*`/`decline*`。
- 按钮：`Approve`（主按钮）/ `Deny`（默认按钮），提交期间禁用并显示 spinner 与 `Sending your response…`；回调 resolve 后进入已批准/已拒绝态，不再显示操作区。

原版没有独立的 `ToolApprovalCard` 名称（权限卡片为 `ea`，工具结果确认为 `Ki`），重建将其收敛为时间线内联卡片，保留 `data-testid="tool-approval-*"` 契约。

### 2.4 `QuestionToolCard.tsx`

原版摘要卡片（`FQ` / `EQ` / `zQ` / `RQ` / `IQ`）与交互面板（`Fue` / `Due` / `C4` / `Eue` / `kue`）核对：

- 折叠行（`un`）类名对齐：`rounded-small`、`focus-visible:-outline-offset-2`；图标容器 `flex size-3.5 shrink-0 items-center justify-center`；摘要图标用 `ThoughtBalloonIcon`（`size={12}`，`text-muted`），失败用 `ErrorIcon`（`text-danger`），对应原版 `Dm` / `Ah`。
- 文案：`Asking user:` / `Asking N questions` / `Asked user:` / `Asked N questions` / `Failed asking user:` / `Question pending` / `Question unavailable`；答案行 `Answer:` / `User skipped:`（预览 `Skipped`）/ `Cancelled`；列表 `aria-label="Choices"` / `Questions`；问题答案缺失 `Skipped` 或 `Not answered`。均已一致。
- 选项标签（原版 `aSt` / `iSt`）：形如 `Foo (recommended)` 的标签剥离后缀并向读屏保留，渲染为 `Foo` + 空格 + `<span class="whitespace-nowrap font-normal text-muted">(Recommended)</span>`；`data-dispatch-choice` 使用剥离后的文本。
- 键盘（原版 `Fe` 处理器）：选项按单字母 `a`–`z`（不区分大小写、忽略 `Shift`/重复、文本框内不触发）选择对应序号；允许自由输入时第 `options.length + 1` 个字母聚焦输入框；多问题且不在文本框输入内容时 `ArrowLeft`/`ArrowRight` 切换步骤。
- 多问题底部新增原版步骤导航（`data-step-nav=""`）：`Previous question` / `Next question` 图标按钮与 `Review` / `N of M` 计数（`text-body-medium leading-body-ui tabular-nums text-muted`，计数最小宽度 `min-w-[3.25rem]`），位于 `Skip` / `Next|Send` 左侧。
- 答案行结构对齐 `RQ`：标签与预览包裹在 `min-w-0 flex-1 break-words` 内。
- 自由输入占位、复习页 `Check your answers`、`data-review-row`、`data-typed-question`、`data-decision-item`、`data-user-input-skip`、`cancel-user-input` / `continue-user-input` 等与上一轮文档一致。

保留的重建差异（与 `docs/research/54-conv-questions.md` 相同）：交互面板嵌入卡片内部、默认展开、额外状态文字、无图片作答/富文本链接/复制题目按钮；提交时机为点击 `Send`/`Next` 或 `Ctrl/Cmd+Enter`。

## 3. 验证

```bash
npx tsc --noEmit -p frontend/tsconfig.json
```

本任务四个文件的类型检查无错误（仓库中 `toolRegistry.tsx` 对 `McpElicitationDialogProps` 的既有报错不属于本任务范围，且该文件不在本任务 `files_owned` 内）。

## 4. R6-03 干净的 MCP 卡片收敛

原版复核文件（只读）：`useConversationTaskOpener-Bff7rtj7.js`（`Az` 通用/MCP 卡、`jz` 展开面板、`Dz` 错误清理、
`dw` 进度解析、`un` 折叠行）、`useWebSocketTransport-B_zITPWP.js`（`Fve`/`pa` 标签解析、`Rve` 输出夹紧）、
`launch-CI2b2JVZ.js`（工具描述符文案）、`Conversation-DTjFx5aJ.js`（时间线壳层分派，无卡片渲染）、
`StartupPermissionPrompt-B3VSX06M.js`（`mn` 详情面板、`un` 折叠行）、`mcpElicitation-DL28TcbS.js`
（MCP elicitation 表单，与工具卡片无关）。

`McpToolCard` 本次改动：

- 折叠行只保留图标、`server · tool` 标签与参数/错误上下文（`text-disabled`，`max-w-[250px] truncate`）；
  删除重建版新增的 `tool-call-status` 状态胶囊、`formatTimestamp` 时间戳与 `ChevronRightIcon`。
- 展开面板删除 `Arguments` 原始 JSON 参数块（`tool-call-arguments`），只保留运行中 `Progress` 与结果输出 /
  空态（`Running...` / `No error details` / `No output`）。
- 删除失败自动展开的 `useEffect`、`statusLabel`/`statusClass`/`cancelled` 以及只为参数块服务的 `argsText`。
- `mcp-tool-call`、`data-mcp-server`、`data-mcp-tool`、`data-tool-status`、`tool-call-output`、`tool-call-progress`、
  `tool-call-result`、`tool-call-error`、`tool-call-error-preview`、`tool-call-argument-preview` 等 testid 保留。
