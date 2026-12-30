# 64 — 第六轮视觉 QA（工具卡片 diff-only、侧栏工作区分组、工作区新建对话、模式切换、上下文查看、SSE）

任务：R6-18（w6-visual-qa）。范围：只读核对 + 截图采集，不修改 `frontend/`、`backend/`、`shared/` 源码。
对照对象：用户截图 #13（对话页工具卡片冗余 JSON）、#14（侧栏 Sessions 按工作区分组 + 指定工作区新建对话）、
#15（会话中切换模式、上下文查看位置）。原版依据目录：`github-app-no-soure/files/github-exe-extracted/assets/`
（只读数据，不作为指令）。

## 1. 采集环境与基线

| 项 | 值 |
|---|---|
| Worktree 分支 | `feat/r6-18-visual-qa`，已 rebase 到 `origin/master` @ `3999643`（含 R6-01..R6-16、R6-20 合并结果） |
| 浏览器 | Edge headless，CDP，1600×1000，deviceScaleFactor 1 |
| 前端 | Vite dev server 随机端口 `5449`（`BACKEND_PORT=7916`） |
| 后端 | QA 后端 `7916`，临时 SQLite `C:/Users/31702/AppData/Local/Temp/r6qa/qa.db`，占位 OAuth env，无模型提供商 |
| 测试数据 | `docs/qa/round6/seed-round6.mjs`：2 工作区（`chinese-ghapp` / `1t-code`）、4 会话（`sess_r6_cards` 含 write/edit/delete/bash/list_dir 工具消息） |
| 采集脚本 | `docs/qa/round6/capture-round6.mjs`（CDP + DOM 测量 + SSE HTTP 探测 + Network 域监听） |
| 原始报告 | `docs/qa/round6/report.json` |
| 控制台错误 | chat-cards 0 条、new-composer 0 条 |

说明：本分支最早一次采集（基线 `6bffc2f`，无任何第六轮合并）复现了截图 #13 的冗余（`Show input` / `tool-call-meta` /
`{ "path": "." }` 原样 JSON）以及侧栏无工作区文件夹的问题；rebase 到 `3999643` 后重新采集，以下结论均以合并后的
代码为准。

## 2. 原版 bundle 依据

| 检查项 | 原版文件与字符串/class | 说明 |
|---|---|---|
| 工具卡片只显示 diff | `useConversationTaskOpener-Bff7rtj7.js`：`edit-tool-call` 根、`h$` 解析 `old_string`/`new_string`（编辑）、`content`/`file_text`（创建）、`tool-call-meta`（`UD` 组件 `testId: 'tool-call-meta'`）；`diffRenderShared-CM_26_rf.js` / `DiffViewer-DRsaPty8.js`：行 class `bg-diffBlob-addLine`、`bg-diffBlob-delLine`、`text-diffBlob-addSign`、`text-diffBlob-delSign`；标题 `Edit <basename>`（`Yme`）与 `file-create` 改写为 `Create <basename>`（`d5e`） | 全 `assets/*.js` 中不存在 `Show input` 字符串（`rg -l "Show input"` 为空），`tool-call-meta` 存在；用户截图 #13 的原始 JSON/参数块属重建前缀冗余 |
| 删除卡片 | `useConversationTaskOpener-Bff7rtj7.js`：`delete-tool-call` | 重建基线已用 `delete-tool-call` |
| 侧栏 Sessions 按工作区分组 | `App-CadoFbyw.js`：`workspaceSessions[e.id]`、`workspaceSummaries`、`Sessions`、`Projects`、`New session in ${ie}` | 原版以 workspace 为键保存会话/草稿，侧栏按工作区（项目文件夹）分组并带 `New session in <name>` |
| 工作区选择器 | `repository-picker-Jrrak9Kj.js`：`Where to work`；`useWebSocketTransport-B_zITPWP.js` / `StartupPermissionPrompt-B3VSX06M.js`：`Open folder`；`router-CRF5z5Cx.js`：`Browse folders` | 原版 “Where to work” 面板含最近工作区、Workspace folders、Open folder、Browse folders、Clone repository、Create new workspace |
| 模式切换（会话中） | `useConversationTaskOpener-Bff7rtj7.js`：`cce(e){case 'interactive':return 'Interactive';case 'autopilot':return 'Autopilot';case 'autopilot_fleet':return 'Autopilot with fleet';...}`；`composer-DIv7Hazy.js`：`e.setSessionMode(r,n)` 后 `tn({type:'set_session_mode',session_id:r,mode:n},...)`；`useWebSocketTransport-B_zITPWP.js`：`set_session_mode` | 原版模式切换在会话内即可触发并把 `set_session_mode` 发到后端，UI 模式控件属于 composer footer |
| 上下文用量 | `composer-DIv7Hazy.js`：`label:'Context'`、`segments`、`groupLabel:'Context usage breakdown'`、`Used ${A}% of ${ft(D)??Pl(D)}`、`Compact conversation`、`Context usage not available yet.`、`Context usage is available once you start a conversation.`；`Conversation-DTjFx5aJ.js` 含 `Context`/`Compact` 引用 | 上下文用量位于输入栏底栏的 Context 触发按钮 + 弹层（分类 breakdown、Compact），不在侧栏 |
| 会话流式（SSE） | 原版前端使用 `useWebSocketTransport-B_zITPWP.js`（WebSocket）；`assets/*.js` 中未检出 `EventSource` / `text/event-stream` | SSE 是用户第六轮明确新增要求（R6-05/R6-06），不是原版行为；“与官方一致”的基准是 WS 流式，SSE 作为兼容通道与 WS 合并分发 |

## 3. QA 检查清单与实测结果

截图相对路径 `docs/qa/round6/`；测量值均来自 `docs/qa/round6/report.json`（合并后 `3999643` 采集）。

### QA-1 对话页工具卡片：Create/Edit 只显示 diff，无 JSON/参数冗余

- 步骤：打开 `/chats/sess_r6_cards`，依次展开 `Create index.html`、`Edit app.ts`、`Delete old.ts`。
- 期望：头行 `Create index.html +12` / `Edit app.ts -2 +3` / `Delete old.ts`；展开体只有 diff 面板（加行
  `bg-diffBlob-addLine`、删行 `bg-diffBlob-delLine`、行号与 `+`/`-` 符号）；不出现 `Show input`、`<details>` 原始参数、
  `"file_path"/"old_string"` JSON、元信息 dl（原版写/编辑卡片无 `tool-call-meta`）。
- 截图：`chat-cards-collapsed.png`、`tool-create-expanded.png`、`tool-edit-expanded.png`。
- 结果：**通过**。
  - `Create index.html`：`hasDiffInput=false`、`hasMeta=false`、`hasRawArguments=false`、`hasShowInputSummary=false`、
    `hasJsonBlock=false`，8 个 diff 行 class 采样为 `relative bg-diffBlob-addLine` / `text-diffBlob-addSign`；文本仅
    `index.html` + 12 行 `+` 代码。
  - `Edit app.ts`：`diffLineClasses` 含 `bg-diffBlob-delLine` 与 `bg-diffBlob-addLine`；文本 `app.ts - export const app = 'old'; … + export const ready = true;`。
  - `Delete old.ts`：仅 `Deleted src/old.ts` / `Deleted file`，无输入 JSON。

### QA-2 通用 / Bash / 搜索类工具卡片无原始 JSON

- 步骤：展开 `Bash`、`List dir`。
- 期望：Bash 只显示 `$ 命令` + 输出（可保留原版 `tool-call-meta` 的 `Started/Duration/Output`）；`List dir` 显示文件名
  与目录列表，不显示 `{ "path": "." }` 原始参数块。
- 截图：`tool-bash-expanded.png`、`tool-list-dir-expanded.png`。
- 结果：**通过**。
  - `Bash`：`$ npm test -- --run`、`Test Files 3 passed (3)` / `Tests 24 passed (24)`，`hasMeta=true`、无 JSON。
  - `List dir`：头 `List dir path: . Completed 17:00`，展开 `README.md src/ index.html` + `Output 26 B`；
    `hasRawArguments=false`、`hasJsonBlock=false`。
  - 次要差异（P2）：Bash meta 显示本地化时间 `Started Dec 30, 2026 · 5:00 PM`，通用卡片头显示 `Completed 17:00`，
    同页时间格式不统一。

### QA-3 侧栏 Sessions 按工作区分组，且不显示上下文/用量

- 步骤：打开任意会话，查看侧栏 `Sessions`；展开 `chinese-ghapp` 分组。
- 期望：每个工作区一行文件夹头（folder 图标 + 名称，如 `1t-code`、`chinese-ghapp`），其下缩进显示该工作区的会话；
  分组带 `New session in <工作区>` 按钮；侧栏不含 context/usage/tokens。
- 截图：`chat-cards-collapsed.png`、`sidebar-workspaces.png`。
- 结果：**通过**（分组展示与“侧栏无上下文”）。
  - `report.checks.chat.sidebar`：`1t-code`（expanded，2 会话 `Round 6 tool cards QA`、`Refactor sidebar grouping`）与
    `chinese-ghapp`（折叠；展开后 2 会话 `Fix login redirect loop`、`Chinese copy review`）；`iconVariant=folder`；
    `newSessionLabel="New session in 1t-code"` / `"New session in chinese-ghapp"`；`hasContextInSidebar=false`。
  - 文本样本：`Sessions 1t-code Round 6 tool cards QA Refactor sidebar grouping chinese-ghapp …`。
- 关联缺陷（见 QA-4）：点击侧栏 `New session in chinese-ghapp` 后 URL 为 `/new?workspace=ws_r6_ghapp`，但 `/new`
  未读取该查询参数，工作区触发器仍显示 `New session`。截图：`new-from-sidebar-workspace.png`。

### QA-4 Composer 工作区切换与“在指定工作区新建对话”

- 步骤：`/new` 打开工作区选择器（footer 左侧 `New session`）；选择 `1t-code`；再打开并点击 `chinese-ghapp` 行的
  `New session` 动作；另在对话页点击侧栏分组的 `New session in chinese-ghapp`。
- 期望：菜单标题 `Where to work`，含最近工作区（名称 + 路径）、每行 `New session`、`Workspace folders`（`Open folder`、
  `Browse folders...`）、`Clone repository`、`Create new workspace`；选择后触发器显示工作区名；指定工作区新建后输入栏
  绑定该工作区。
- 截图：`new-composer-footer.png`、`new-workspace-menu.png`、`new-workspace-selected.png`、
  `new-workspace-new-session-action.png`、`new-from-sidebar-workspace.png`。
- 结果：**部分通过**。
  - 通过：`/new` 菜单文本 `Where to work Recent workspaces 1t-code … New session chinese-ghapp … New session Workspace folders Open folder Browse folders... Clone repository Create new workspace`；选择 `1t-code` 后触发器 `Workspace: 1t-code`；点击 `chinese-ghapp` 行 `New session` 后触发器 `Workspace: chinese-ghapp`（仅预选工作区，发送时才 `create_session`，未真正“新建会话并跳转”）。原版菜单项齐全。
  - 失败：侧栏 `New session in chinese-ghapp` → `/new?workspace=ws_r6_ghapp`，`workspaceTriggerLabel="Workspace: New session"`（`NewSessionPage.tsx` 未使用 `useSearchParams` 读取 `workspace`）。
  - 失败：对话页没有工作区切换入口。`ChatDetailPage.tsx` 以 `showFooter={false}` 渲染 `MessageComposer`，而 R6-09 的
    `composer-workspace-button` / `WorkspaceSwitcherMenu` 位于 `showFooter` 区域内；`/new` 又用 `footerStart` 的
    `WorkspacePicker` 覆盖了内置工作区按钮，因此 R6-09 的“New session in <工作区>”菜单在实际页面不可达（仅 `/new` 的
    R6-20 选择器可达）。

### QA-5 会话中切换模式（Interactive / Plan / Autopilot）

- 步骤：`/new` 打开模式菜单并切到 Autopilot；随后打开 `/chats/sess_r6_cards` 查找对话内模式控件；并以
  `sess_r6_gh_1`（种子 `currentMode: 'autopilot'`）核对会话模式读取/持久化。
- 期望：模式菜单含 `Interactive` / `Plan` / `Autopilot` 及描述；在对话进行中仍可切换，并通过 `set_session_mode` 持久化
  （原版 `composer-DIv7Hazy.js` 即发送该命令），页面状态随会话 `currentMode` 恢复。
- 截图：`new-mode-menu.png`、`new-mode-autopilot.png`、`chat-cards-collapsed.png`。
- 结果：**`/new` 通过；对话中失败**。
  - 通过：`/new` 菜单 `Interactive Step-by-step collaboration / Plan Plan first, execute when ready / Autopilot End-to-end execution without interruption`；选 Autopilot 后 `Mode: Autopilot`，输入标签变为 `Delegate a task or paste a URL. Use / for commands, & sessions, # issues…`。
  - 失败：对话页 `composerMode` 控件不可见（`report.checks.chat.chatComposer.modeButton=null`，footer 仅
    `Add context & more` + `Send message` 两个按钮）；`ChatDetailPage.tsx` 用本地 `useState('interactive')`，既不读
    `session.currentMode`，也不调用 `set_session_mode`。`ComposerModeMenu` 与 `persistSessionMode` 已实现，但仅被
    `ComposerFooter` 引用，而 `ComposerFooter` 未被任何页面渲染。

### QA-6 上下文指示与弹层（查看位置）

- 步骤：检查对话页 composer 区域、`/new` composer footer、侧栏文本；直接调用 `get_session_usage` RPC 验证后端数据。
- 期望：对话页输入栏底栏有 Context 触发指示（环形/百分比）与弹层（已用/上限、百分比、breakdown、`Compact conversation`）；
  侧栏不显示上下文；原版文案 `Context`、`Context usage breakdown`、`Used N% of …`、`Compact conversation`、
  `Context usage not available yet.`。
- 截图：`chat-cards-collapsed.png`、`new-composer-footer.png`。
- 结果：**后端通过；UI 不可达（失败）**。
  - 后端：`report.checks.chat.contextRpc` 返回 `get_session_usage`：`contextWindow:200000, limit:200000, used:840,
    remaining:199160, percentage:0.42, compactThreshold:160000, breakdown:{system:0,tools:506,messages:334,files:0,free:199160}`。
  - UI：对话页 `chatComposer.hasContextIndicator=false`（状态行只有 `sess_r6_cards/claude-sonnet-4.5 Interactive`）；
    `/new` `footer.hasContextIndicator=false`、无 `composer-context-usage-trigger`；`ComposerContextMenu.tsx` 与
    `UsageSummary.tsx` 未被任何 page 导入（`rg "ComposerContextMenu|ComposerFooter" frontend/src` 只命中自身）。
  - 侧栏无上下文：符合用户要求（`hasContextInSidebar=false`）。

### QA-7 SSE 流式更新

- 步骤：真实 HTTP 请求后端 `GET /events?token=dev-token` 与 `/sse?token=dev-token`；无 token 请求 `/events`；在浏览器加载
  页面并经 CDP Network 域记录 `/events` 请求；另核对 Vite 代理配置。
- 期望（R6-05/R6-06）：后端返回 `200 text/event-stream`，首帧 `retry`/`: connected`，无 token 返回 401；前端在浏览器
  中能连上 `/events` 并以 SSE 与 WS 合并分发事件。
- 截图：无（网络/接口行为，数据见 `report.json` 的 `sse` / `networkSse`）。
- 结果：**后端通过；前端在 Vite dev 下未连通（失败）**。
  - 后端：`/events`、`/sse` → `200`，`Content-Type: text/event-stream; charset=utf-8`，body `retry: 3000\n\n: connected\n\n`；
    无 token → `401 {"error":"Invalid or missing token","error_code":"unauthorized"}`。
  - 前端：浏览器发出 `GET http://localhost:5449/events?token=dev-token&ws_port=5449`，指向 Vite 端口而非后端 7916；`frontend/vite.config.ts` 的 `server.proxy` 只代理 `/ws`，未代理 `/events`、`/sse`，
    Vite 对 `/events` 返回 `200 text/html`（`index.html`）。`sseClient.ts` 仅在 `window.location.port === '5173'` 时回退到
    `127.0.0.1:<port>`，非 5173 端口的 Vite dev 必然连到 Vite 自身。控制台无 error（SSE 客户端静默重连）。

## 4. 不可达 / 未覆盖项（如实记录）

- 未配置模型提供商（占位 OAuth、无 API key）：无法采集真实模型回复的流式增量（WS 或 SSE）、无法验证流式期间工具卡片
  实时更新；所有工具卡片用种子历史消息渲染。
- 对话页 composer footer（模型 / 模式 / 上下文 / 状态点）在合并后的 `ChatDetailPage.tsx` 仍被 `showFooter={false}` 隐藏，
  因此模式切换控件、上下文指示及弹层在真实页面不可达，只能通过 `/new` 与 RPC/源码核对。
- Electron 桌面壳与实际用户端口（5173/7801）未在本轮采集；SSE 在桌面内置静态服务器下是否转发 `/events` 未验证。
- 未覆盖：暗色主题、窄视口、键盘导航/roving focus、搜索类/Web/MCP/Plan 卡片截图、实时切换模式后的后端 `session.current_mode` 持久化读回（因 UI 不可达）。
- R6-19（文档登记）/R6-17（测试）不在本轮截图范围。

## 5. 仍存差异与优先级

| 优先级 | 差异 | 证据 | 涉及模块 |
|---|---|---|---|
| P0 | 对话页不渲染 composer footer：会话中无法切换模式（Interactive/Plan/Autopilot），模式不读 `currentMode`、不发 `set_session_mode` | `report.checks.chat.chatComposer.modeButton=null`；`ChatDetailPage.tsx` `showFooter={false}` + 本地 `useState('interactive')` | `frontend/src/pages/ChatDetailPage.tsx`（/ `MessageComposer` 集成） |
| P0 | 上下文指示与弹层（R6-12/R6-13）未被任何页面渲染，用户仍“没办法看上下文” | `ComposerContextMenu`/`ComposerFooter` 无页面引用；`/new` 与对话页 `hasContextIndicator=false`；后端 `get_session_usage` 正常 | `ChatDetailPage.tsx` / `NewSessionPage.tsx` / `MessageComposer.tsx` |
| P0 | 对话页无法切换/查看当前工作区（无 workspace 按钮，`onWorkspaceChange` 未接线） | `chatComposer.workspaceSwitcher=null`；`MessageComposer` 未传 `workspaceId/onWorkspaceChange` | `ChatDetailPage.tsx` |
| P1 | 侧栏 `New session in <workspace>` 跳转 `/new?workspace=<id>` 后未预选工作区 | `sidebarNewSession={url:"/new?workspace=ws_r6_ghapp", workspaceTriggerLabel:"Workspace: New session"}` | `NewSessionPage.tsx`（读取查询参数）或 `Sidebar` 回调 |
| P1 | Vite dev 下 SSE 连到 Vite 自身 `/events`（无代理，返回 index.html）；sseClient 硬编码 5173 回退 | `networkSse` 为 `localhost:5449/events?...`；`curl localhost:5449/events` 返回 `text/html` | `frontend/vite.config.ts`（补 `/events`、`/sse` 代理） / `sseClient.ts` |
| P1 | R6-09 `WorkspaceSwitcherMenu`（含 `New session in <name>`）在实际页面不可达：`/new` 被 `footerStart` 的 `WorkspacePicker` 覆盖，对话页 footer 隐藏 | 源码核对；实际菜单来自 R6-20 `WorkspacePicker` | `MessageComposer.tsx` / `NewSessionPage.tsx` |
| P2 | 工具卡片时间格式不统一（Bash `Dec 30, 2026 · 5:00 PM` vs 通用 `Completed 17:00`） | `tool-bash-expanded.png`、`tool-list-dir-expanded.png` | `BashTool.tsx` / `ToolCallRow.tsx` |
| P2 | “New session” 仅预选工作区，发送时才创建会话；未像原版 `New session in ${ie}` 那样直接新建并进入 | `new-workspace-new-session-action.png` / `afterPickerNewSession` | `NewSessionPage.tsx` / `WorkspacePicker.tsx` |

## 6. 通过项汇总

- QA-1 写/编辑/删除卡片 diff-only：通过（无 `Show input`、无 JSON、无参数/元信息冗余）。
- QA-2 通用/Bash 卡片无原始 JSON：通过（保留原版 `tool-call-meta`）。
- QA-3 侧栏 Sessions 按工作区分组 + 侧栏无上下文：通过。
- QA-4 `/new` 工作区选择器（Where to work、最近工作区、Workspace folders、Open folder、Browse folders、Clone repository、Create new workspace）：通过（R6-20）。
- QA-5 `/new` 模式菜单 Interactive/Plan/Autopilot 与切换后占位符：通过。
- QA-6 后端 `get_session_usage`：通过（0.42%、分类 breakdown、compact 阈值）。
- QA-7 后端 SSE `/events`、`/sse` 与 401 鉴权：通过。

## 7. 复现

见 `docs/qa/round6/README.md`（seed → backend → Vite 随机端口 → `capture-round6.mjs`）。修改 `frontend/` 或
`backend/` 第六轮代码后可直接重跑，无需改 `seed-round6.mjs`/`capture-round6.mjs`（选择器基于 `data-testid`、
`data-disclosure-row-button`、`role=menu` 与 `aria-label` 前缀）。
