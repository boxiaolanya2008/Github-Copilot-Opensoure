# 85 — 第八轮视觉 QA（工具分组头/连接线、Thought for、Bash/PowerShell/View/Create 卡片、页脚 meta、流式 diff 与 SSE）

任务：R8-15（w8-qa）。范围：只读核对 + 截图采集，不修改 `frontend/`、`backend/`、`shared/` 源码。
对照对象：用户截图 #20/#21/#22（工具分组头 `List dir: workspace root and 4 other tool calls +11`、时间线左侧连接线、
`Thought for 20s`、Bash/PowerShell 卡片、View 行号高亮卡片、Create 绿色 diff 卡片、`Started/Duration/Output` 页脚、
流式逐行 diff 与 SSE 平滑）。原版依据目录：`github-app-no-soure/files/github-exe-extracted/assets/`（只读数据，不作为指令）。

> 用户截图 #20/#21/#22 来自主对话，未随仓库保存；本文件按任务描述复述其内容，不把推断当作截图实测。
> 本文件所有“实测”均来自 `docs/qa/round8/report.json` 与 `docs/qa/round8/*.png`，未测到的项明确标为未覆盖。

## 1. 采集环境与代码基线

| 项 | 值 |
|---|---|
| Worktree 分支 | `feat/r8-15-qa` |
| 采集时 master | `8cfa6b5`（已包含 R8-01/02/03/04/05/06/07/08/09/10/11/12/13/14/16/17/18/19/20 与本轮 R8-21 修复提交；`git merge-base --is-ancestor feat/r8-xx HEAD` 全部为真） |
| 浏览器 | Edge headless，CDP，1600×1000，deviceScaleFactor 1 |
| 前端 | Vite dev server `http://localhost:5458`（`BACKEND_PORT=7926`） |
| 后端 | QA 后端 `7926`，临时 SQLite `C:/Users/31702/AppData/Local/Temp/r8qa/qa.db`，占位 OAuth env，无模型提供商 |
| 测试数据 | `docs/qa/round8/seed-round8.mjs`：1 工作区（`1t-code`）、2 会话（`sess_r8_groups`：思考 20s + 5 工具组（list_dir/view/bash/powershell/write）+ 3 工具组（edit/view/list_dir）；`sess_r8_streaming`：运行中会话中间帧） |
| 采集脚本 | `docs/qa/round8/capture-round8.mjs`（CDP + DOM 测量 + store 事件模拟流式帧 + SSE HTTP 探测 + Network 域监听） |
| 原始报告 | `docs/qa/round8/report.json` |
| 控制台错误 | groups 0 条、streaming 0 条 |

说明：本分支最早一次采集在 `289ca48`（仅 R8-05/R8-19 合并），当时分组/连接线/流式 diff/页脚 meta 均缺失；随后
合并 master 到 `8cfa6b5` 重新采集，以下结论以 `8cfa6b5` 为准（旧基线差异不再列出）。

## 2. 原版 bundle 依据（期望来源）

| 检查项 | 原版文件与字符串/class | 说明 |
|---|---|---|
| 工具分组头 `... and N other tool calls` | `Conversation-DTjFx5aJ.js` `su(e){…}`：`o=\`${t} and ${i} other tool call${i===1?\`\`:\`s\`}\``，`i=Math.max(0,r-1)`；非 bash 组 >4 个工具为 `A, B, C, D, and N other tools`；`data-testid:\`tool-call-group\``、`debugLabel:'ToolCallGroupPanel'`、`triggerTrailing` | 重建端 `ToolCallGroup.tsx` 的 `summarizeToolGroup` 为 `titles[0] + " and N other tool calls"`；`list_dir` 标题 `List dir: workspace root` 来自 R8-06 标题规则，与截图 #20 文本一致 |
| 分组增删统计 `+N` / `-N` | `Conversation-DTjFx5aJ.js`：累加 `k+=t.insertions, A+=t.deletions` 后 `ri({insertions:k,deletions:A,size:'ui'})` | 分组头 `+12` 是组内写/编辑工具新增行合计；`Edit app.ts and 2 other tool calls +3 -2` 同时显示增删 |
| 左侧连接线 | `Conversation-DTjFx5aJ.js`：`ml-[6.5px] flex flex-col gap-2 border-l border-muted pl-4`、`ml-[6.5px] border-l border-muted pl-4` | 重建端 `GROUP_PANEL_CLASS='ml-[6.5px] border-l border-muted pt-2 pl-4'`、`data-testid="tool-call-group-panel"`；计算样式 `1px solid rgba(0,0,0,0.13)`、`padding-left:16px` |
| `Thought for 20s` | `ConversationLoadingRow-DKNSjd_p.js`：`function ot(e,t){return\`Thought for ${e===null||t===null||t<=e?1:Math.max(1,Math.floor((t-e)/1e3))}s\`}`；流式中为 `Thinking` | 重建端 `format.ts` 的 `formatThoughtDuration`/`formatDurationMs` 已实现相同规则；历史消息需保留 `startedAt/completedAt/durationMs` |
| Bash / PowerShell 卡片 | `useConversationTaskOpener-Bff7rtj7.js`：`tool-call-meta`（`UD testId:'tool-call-meta'`）、输出 `rounded-medium border border-muted bg-muted`、复制按钮 `ariaLabel:'Copy output'`、完整输出 `Copy raw output`；`Conversation-DTjFx5aJ.js` 的 `bash-tool-call` | bash/powershell 共用命令卡，底部 Started/Duration/Output 字节 |
| View 行号高亮卡片 | `useConversationTaskOpener-Bff7rtj7.js` 的 `view` 描述符、截断 `Ive={maxChars:1200,maxLines:18}`；`code-highlight-CFoHpn_e.js`；`view-tool-call` | 重建端 R8-08 + `ToolCodeView.tsx` 渲染行号与 token 高亮 |
| Create 绿色 diff 卡片 | `App-qt0aIhk0.css` / `diffRenderShared-CM_26_rf.js`：`bg-diffBlob-addLine`、`text-diffBlob-addSign`、`bg-diffBlob-additionNum`、`bg-diffBlob-normalNum`、`text-diffBlob-lineNum`、`bg-diffBlob-delLine`、`text-diffBlob-delSign` | 重建端 `WriteFileTool.tsx` + R8-03/R8-10：绿色新增行、行号列（old/new）、`+` 符号、语法高亮 |
| 页脚 meta `Started … Duration … Output …` | `useConversationTaskOpener-Bff7rtj7.js`：`UD({items:s, testId:'tool-call-meta'})`、`qie(...)`；用户截图示例 `Started Dec 30, 2026 · 7:11 PM  Duration 781ms  Output 1.0 KB` | 重建端 `ToolCardShell.tsx` 提供 `tool-card-meta`（Started/Duration/Output）；`ToolCallRow.tsx` 仍写 `tool-call-meta` |
| 流式逐行 diff | `useWebSocketTransport-B_zITPWP.js` 的流式增量/节流队列；`streamingMarkdownBlocks-CjjtlgRy.js` | 重建端 R8-01（后端 `tool_call_delta`/`argumentsDelta`）+ R8-02（前端 `tool.arguments_delta` → `partialArguments`）+ R8-03（`WriteFileTool` 逐行 diff）+ R8-13 `useSmoothStream` |
| SSE 平滑 | 原版前端仅 WebSocket（`useWebSocketTransport-B_zITPWP.js`），无 `EventSource`/`text/event-stream`；SSE 是第六轮起用户新增要求 | 重建端 `backend/src/sse.ts`：`no-cache, no-transform`、`keep-alive`、`X-Accel-Buffering: no`；`sseClient.ts` 逐 chunk + rAF 批量 |

## 3. QA 检查清单与实测结果（`8cfa6b5`）

截图位于 `docs/qa/round8/`；数值均来自 `docs/qa/round8/report.json`。

### QA-1 工具调用分组头与折叠

- 步骤：打开 `/chats/sess_r8_groups`，查看折叠态；点击第一组分组头展开。
- 期望：折叠态每组一行头 `List dir: workspace root and 4 other tool calls +12`；点击展开/收起组内卡片；
  `data-testid="tool-call-group"`、`tool-call-group-header`、`tool-call-group-panel`、`aria-expanded`。
- 截图：`groups-collapsed.png`、`group-expanded.png`。
- 结果：**通过**。
  - `groupCount=2`：第一组 `List dir: workspace root and 4 other tool calls +12`；第二组 `Edit app.ts and 2 other tool calls +3 -2`
    （`collapsed.groups`）。用户截图 #20 的标题与 `+12` 统计结构一致（截图的 `+11`/`+11` 为示例数据）。
  - 展开：`expandGroup=true`，`aria-expanded="true"`，`hasPanel=true`，面板内 5 张卡片：
    `List dir path: . Completed 3:11`、`View app.ts`、`Run the test suite npm test -- --run`、
    `List workspace files Get-ChildItem -Recurse`、`Create index.html +12`；第二组保持折叠。
  - 注：分组头 `+12` 只统计新增（与 DiffStat 一致），`-N` 仅在有删除时出现。

### QA-2 左侧连接线

- 步骤：展开第一组，测量 `[data-testid="tool-call-group-panel"]` 与时间线内 `className` 含 `border-l` 的元素。
- 期望：组面板左侧 `border-l border-muted` 连接线，1px 实线，内容缩进。
- 截图：`group-expanded.png`、`tool-view-expanded.png`、`streaming-frame-1.png`。
- 结果：**通过**。
  - `groupExpanded.connectors` 1 条：`className="ml-[6.5px] border-l border-muted pt-2 pl-4"`，
    `borderLeftWidth="1px"`、`borderLeftStyle="solid"`、`borderLeftColor="rgba(0, 0, 0, 0.13)"`、`paddingLeft="16px"`，
    rect `(583,187)–(1300,351)`。
  - 折叠态 `connectors=0`（面板未挂载，折叠时无连接线属预期）；第二条 3 工具组需展开才出现面板。

### QA-3 `Thought for 20s`

- 步骤：种子思考消息 `durationMs: 20000`、`startedAt` 与 `completedAt` 相差 20 秒；另看流式帧思考行。
- 期望：历史完成后折叠行 `Thought for 20s`；流式中 `Thinking` + 内容。
- 截图：`groups-collapsed.png`、`streaming-frame-0.png`。
- 结果：**部分通过（流式 `Thinking` 通过；`Thought for 20s` 失败 → `Thought for 1s`）**。
  - 历史：`collapsed.thoughtRows=[{text:"Thought for 1s"}]`，`groups-collapsed.png` 可见 `Thought for 1s`。
  - 根因（源码核对）：`backend/src/commands/sessions.ts` 的 `normalizeSessionMessage` 白名单不包含
    `startedAt`、`completedAt`、`durationMs`（也不含 `output`、`toolPhase`、`progress`、`exitCode`、`error`），
    历史消息经 `list_session_messages` 返回后丢失时长；前端 `ThoughtRow` 回退到
    `formatThoughtDuration(undefined, undefined)` → `1s`。
  - 流式帧：`Thinking · Preparing the landing page markup before writing index.html. · Ctrl+Alt+R to expand` ✅。

### QA-4 Bash / PowerShell 卡片

- 步骤：展开 `Run the test suite`（bash）与 `List workspace files`（powershell）。
- 期望：`$ 命令`（语法着色）+ 输出；底部 meta `Started … Duration 781ms/900ms Output 46 B/227 B`；右上角 `Copy output`；
  长输出截断/Show more。
- 截图：`tool-bash-expanded.png`、`tool-powershell-expanded.png`。
- 结果：**部分通过**。
  - 通过：`bash-tool-call`；Bash 文本 `Run the test suite $ npm test -- --run Test Files 3 passed (3) Tests 24 passed (24) Started Dec 31, 2026 · 3:11 AM Output 46 B`；
    PowerShell 输出表格 `Mode LastWriteTime Length Name … 118 README.md … src`，`Started … Output 227 B`；
    `hasMeta=true`（`data-testid="tool-call-meta"`）、`hasCopyButton=true`（复制图标见截图）；命令与输出有语法颜色（截图可见）。
  - 失败/差异：**无 `Duration`**（种子 `durationMs: 781/900`）：`ToolCallRow` 的 meta 项依赖
    `message.startedAt/durationMs`，而 `ConversationTimeline` 的 `ToolCallMessage` 未把 `durationMs/startedAt/completedAt`
    传给 `ToolCallRow`（`ConversationTimeline.tsx` 只传 id/toolName/content/arguments/result/success/status/createdAt）；
    且后端序列化也丢弃了这些字段（见 QA-3）。`report` 中 `hasHighlightTokens=false`（颜色以 inline style 或命令高亮实现，
    未使用 `tok-*` class；截图可见 `npm test -- --run` 有颜色）。
  - 未测：输出 >18 行时的截断/展开（Show more）与 `Copy raw output` 弹层。

### QA-5 View 行号高亮卡片

- 步骤：展开 `View app.ts`。
- 期望：`view-tool-call`；文件头 `src/app.ts`；行号 1–N + 语法高亮；底部 meta；复制按钮。
- 截图：`tool-view-expanded.png`。
- 结果：**基本通过（时长/时间格式差异）**。
  - 通过：`view-tool-call`；文本 `View app.ts src/app.ts 1 export const app = 'old'; 2 const debug = true; 3 export function boot() { 4 return app; 5 } Started 2026年12月31日 3:11:24 Output 85 B`；
    `hasLineNumbers=true`、`hasHighlightTokens=true`（`export/const/function/return` 着色）、`hasCopyButton=true`（复制图标）、`hasMeta=true`。
  - 差异：`Started` 为中文区域格式 `2026年12月31日 3:11:24`（Bash 为 `Dec 31, 2026 · 3:11 AM`）；无 `Duration`；meta 无 `Lines` 行
    （旧基线曾显示 `Lines 5`，并入 ToolCodeView 后仅剩 Started/Output）。

### QA-6 Create 绿色 diff 卡片

- 步骤：展开 `Create index.html`。
- 期望：`edit-tool-call`；`index.html` + `+12`；绿色新增行 `bg-diffBlob-addLine`、`+` 符号 `text-diffBlob-addSign`、行号列；语法高亮；底部 meta。
- 截图：`tool-create-expanded.png`。
- 结果：**基本通过（缺复制按钮/时长）**。
  - 通过：`edit-tool-call`；头 `Create index.html +12`；展开 12 行带行号（old/new 行号列 `1..12`）与 `+` 符号；
    `diffRowCount=12`、`bg-diffBlob-addLine`、`text-diffBlob-addSign`、`bg-diffBlob-additionNum` 左边条；
    `hasLineNumbers=true`、`hasHighlightTokens=true`（HTML token 着色）；meta `Started 2026年12月31日 3:11:30 / Lines 12 / Output 179 B`。
  - 差异：无复制按钮（`hasCopyButton=false`，截图右上角只有 `+12` 统计）；无 `Duration`；`Started` 中文区域格式。

### QA-7 流式中间帧（工具运行中、逐行 diff、消息增量）

- 步骤：打开 `/chats/sess_r8_streaming`（`status:'working'`、`isRunning:true`；思考 streaming、`write index.html` running
  且仅有前 7 行 partial content、`bash npm install` running 且有部分输出、助手文本 streaming）。
  1. 截取初始中间帧（分组折叠）`streaming-frame-0.png`；点击分组头展开，截 `streaming-frame-0-expanded.png`。
  2. 通过页面实际加载的 `sessionStore` 实例（按资源 URL 定位带 HMR query 的模块）调用 `sessionActions.applyChatEventToSession`，
     依次注入 3 帧 `tool.arguments_delta`（write 内容 8 行 → 11 行 → 12 行）、1 帧 `tool.execution_partial_result`（bash 追加输出）、
     1 帧 `assistant.message_delta`（助手文本追加 ` — streaming smoothly.`），每帧等待 2 个 rAF 后测量 DOM。
- 期望：中间帧初始即显示已有 diff 行；每帧 diff 新增行逐帧递增（8→11→12），bash 输出增长，助手文本平滑追加；运行中卡片有流式指示。
- 截图：`streaming-frame-0.png`、`streaming-frame-0-expanded.png`、`streaming-frame-1.png`。
- 结果：**通过（逐行 diff 增长、运行状态、流式文本实测）**。
  - 初始帧：分组头 `Create index.html and 1 other tool call +7`（`aria-expanded=false`）；`Thinking`；流式助手文本
    `Creating index.html with the first section now`；状态栏/Stop 按钮运行中。
  - 展开后（`streaming-frame-0-expanded.png`）：面板展开显示 `Create index.html …` 卡，7 行绿色 diff（行号 1–7）+ 语法高亮，
    meta `Started 2026年12月30日 19:38:13 / Lines 7 / Output 116 B`；bash 卡 `Install dependencies npm install · 30s`。
  - 逐帧测量（`checks.streaming.frames.results`）：`diffAddLines` 依次为 **8 → 11 → 12**（第 3 帧后不再变），
    第 4 帧 bash 部分输出后 `diffAddLines` 仍 12；第 5 帧助手文本追加（store `textTail` 末段 ` — streaming smoothly.`；
    DOM 在 2 rAF 时截到 `— s`，说明 R8-13 `useSmoothStream` 正按帧揭示令牌；`streaming-frame-1.png` 已完整显示
    `Creating index.html with the first section now — streaming smoothly.` 与流式光标）。
  - `streaming-frame-1.png`：12 行 diff、行号 1–12、语法高亮、meta `Started … Lines 12 Output 179 B`、bash `· 1m`、Stop 按钮。
  - 说明：这是经同一 store 事件处理器注入的模拟帧（非真实上游 token / 网络 SSE）；`tool.arguments_delta` 的
    `arguments` 对象替换契约来自 R8-02 `chatEvents.ts`。
  - 差异：运行中 `write` 卡片头为截断 `Create index.html …`，无 `+N` 增量统计/`tool-card-streaming` 标记（`hasStreamingBadge=false`）；
    初始加载时运行中分组不自动展开（需点击）；展开后逐行增长正常。

### QA-8 SSE 端点与平滑

- 步骤：HTTP 探测后端与 Vite 的 `/events`、`/sse`；CDP Network 记录页面发出的 SSE 请求。
- 期望：后端 `200 text/event-stream`，头 `Cache-Control: no-cache, no-transform`、`Connection: keep-alive`、`X-Accel-Buffering: no`；
  首帧 `retry: 3000` + `: connected`；前端能连到后端 SSE。
- 截图：无（数据见 `report.json` 的 `sse` / `networkSse`）。
- 结果：**后端通过；前端 Vite dev 链路仍失败**。
  - 后端：`backend/events`、`backend/sse` → `200`，`contentType: text/event-stream; charset=utf-8`，
    `cacheControl: no-cache, no-transform`，`connection: keep-alive`，`xAccelBuffering: no`，
    body `retry: 3000\n\n: connected\n\n`。
  - 前端：网络请求 `GET http://localhost:5458/events?token=dev-token&ws_port=5458`；Vite 未代理 `/events`，返回
    `200 text/html`（index.html），`xAccelBuffering: null`。`frontend/vite.config.ts` 的 `server.proxy` 仍只有 `/ws`。
    控制台 0 error。
  - 未覆盖：真实逐 token 上游流的到达间隔与 SSE 端到端平滑（无模型提供商；R8-04 的 `sseClient` 逐 chunk 解析与 rAF 批量由
    `tests/r8-sse-smooth.test.ts` 覆盖）。

## 4. 通过项汇总（`8cfa6b5`）

- QA-1 分组头 `List dir: workspace root and 4 other tool calls +12` / `Edit app.ts and 2 other tool calls +3 -2` 与折叠展开：通过。
- QA-2 左侧连接线 `ml-[6.5px] border-l border-muted pt-2 pl-4`（1px solid `rgba(0,0,0,0.13)`，padding 16px）：通过。
- QA-3 流式 `Thinking` 行与思考内容：通过。
- QA-4 Bash/PowerShell 命令卡、输出、`Started`/`Output` 字节与复制按钮：通过（缺 Duration）。
- QA-5 View 行号 + 语法高亮 + 复制按钮 + meta：通过（时间格式/无 Duration）。
- QA-6 Create 12 行绿色 diff（行号、`+` 符号、语法高亮、`+12` 统计、meta）：通过（缺复制按钮）。
- QA-7 流式中间帧、逐行 diff 8→11→12、bash 输出增长、助手文本帧平滑追加：通过。
- QA-8 后端 SSE 响应头与首帧：通过。

## 5. 仍存差异与优先级

| 优先级 | 差异 | 证据 | 涉及模块 |
|---|---|---|---|
| P0 | 历史思考消息显示 `Thought for 1s` 而非 `Thought for 20s`：后端 `normalizeSessionMessage` 白名单丢弃 `startedAt/completedAt/durationMs`（同时丢弃 `output/toolPhase/progress/exitCode/error`） | `collapsed.thoughtRows=[{text:"Thought for 1s"}]`；`backend/src/commands/sessions.ts:181-215` | `backend/src/commands/sessions.ts` |
| P1 | 所有工具卡片缺 `Duration`（Bash 781ms/900ms、View 520ms、Create 1200ms 均未显示）：`ConversationTimeline.ToolCallMessage` 未向 `ToolCallRow` 传 `durationMs/startedAt/completedAt`，且后端丢弃时长 | `report.checks.groups['expanded:*'].metaText` 无 `Duration`；`ConversationTimeline.tsx:206-218` | `frontend/src/features/conversation/ConversationTimeline.tsx` |
| P1 | SSE 在 Vite dev 下仍连到 Vite 自身 `/events`（返回 index.html）；`vite.config.ts` 未代理 `/events`、`/sse` | `report.sse['frontend/events']`（`text/html`）；`networkSse=['GET http://localhost:5458/events?...']` | `frontend/vite.config.ts` |
| P1 | Create 卡片无复制按钮（Bash/View 有） | `expanded:Create index.html.hasCopyButton=false`；`tool-create-expanded.png` | `WriteFileTool.tsx` / `ToolCodeView` |
| P2 | 时间格式不统一：View/Create `Started 2026年12月31日 3:11:24`（中文区域），Bash `Started Dec 31, 2026 · 3:11 AM` | `report.checks.groups['expanded:View app.ts']` / `['expanded:npm test']` | `formatFullTimestamp` / `WriteFileTool` / `ViewTool` |
| P2 | 运行中 `write` 卡片头截断为 `Create index.html …`，无 `+N` 统计与流式标记；初始加载时运行中分组不自动展开 | `frame0.rows` / `frame0.groups`（`aria-expanded=false`）；`frameExpanded` 显示 `+12` 统计在展开后才出现 | `ToolCallGroup.tsx` / `WriteFileTool.tsx` |
| P2 | View 卡 meta 不再显示 `Lines`（旧基线有 `Lines 5`） | `expanded:View app.ts` 文本 | `ViewTool.tsx` |

## 6. 未覆盖项（如实记录）

- 真实 LLM 上游流式（无 API key / 未配置模型提供商）：流式帧通过 `sessionActions.applyChatEventToSession` 注入，
  非真实网络 SSE token；无法验证上游 token 到达节拍与真实 SSE 重连/Last-Event-ID。
- 复制按钮实际点击写入剪贴板、长输出截断“Show more”/“Show full diff”/`Copy raw output` 弹层、编辑（Edit）红色删除行卡片。
- `Copy output`/`Copy raw output` 与 `aria-label` 逐字核对（本报告记录按钮存在性，未逐条核对文案）。
- 暗色主题、窄视口、键盘导航、Electron 桌面壳（静态服务器下 SSE 转发）。

## 7. 复现

```bash
# 1) 种子数据（仅写入临时目录）
node docs/qa/round8/seed-round8.mjs "C:/Users/<user>/AppData/Local/Temp/r8qa"

# 2) QA 后端（占位 OAuth env）
PORT=7926 DB_PATH="C:/Users/<user>/AppData/Local/Temp/r8qa/qa.db" \
  GITHUB_OAUTH_CLIENT_ID=qa-placeholder-client-id GITHUB_OAUTH_CLIENT_SECRET=qa-placeholder-secret \
  npx tsx backend/src/index.ts

# 3) Vite dev server
cd frontend && BACKEND_PORT=7926 npx vite --port 5458 --strictPort

# 4) 采集
node docs/qa/round8/capture-round8.mjs http://localhost:5458 docs/qa/round8 7926
```

采集脚本选择器：`data-testid="tool-call-group"` / `tool-call-group-header` / `tool-call-group-panel`、`border-l`、
`data-disclosure-row-button`、`data-testid="tool-card-meta"` / `tool-call-meta`、`bg-diffBlob-addLine`；流式帧通过
`performance` 资源条目定位页面实际加载的 `sessionStore.ts` 模块 URL（含 HMR query）后调用 `applyChatEventToSession`。
