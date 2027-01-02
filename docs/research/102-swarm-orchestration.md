# 102 — Swarm 多子代理编排模式（/swarm）

任务：S14（worker `sw-docs`，分支 `feat/s14-swarm-docs`）。范围：只改 `docs/research/102-swarm-orchestration.md`、
`docs/subsystems/102-swarm-orchestration.md`、`tools/audit-coverage.mjs`（DOMAINS）、`docs/INDEX.md`、`docs/COVERAGE.md`、
`CHANGELOG.md`、`README.md`、`README-ZH.md`、`tests/s14-swarm-docs.test.ts`。不改 `frontend/`、`backend/`、`shared/`、
`desktop/` 源码。

依据：协调者第十九轮/ swarm 任务 brief（board `#557`–`#596`：S01 … S20）、`AGENTS.md`。领域登记：
`tools/audit-coverage.mjs` 新增 `[102, 'swarm-orchestration', '多子代理编排模式（/swarm）']`。

> 设计参考：Claude Code 的 fleet / swarm 模式（主代理作为编排者，多子代理并行运行，各自独立会话）以及主代理通过
> MCP 风格工具给子代理发消息的思路。本工程不接入真实 Claude Code 或外部 MCP server，而是在本地引擎内实现同形态的
> 一组工具与事件桥接。

## 1. 用户可见流程

1. 用户在输入框输入 `/swarm [数字] [--name 名称] 任务`（例如 `/swarm 3 分析这些文件`、`/swarm --name 调研 重构计划`），
   或 `/swarm-stop` 停止当前编排。
2. `MessageComposer` 识别 `/swarm` / `/swarm-stop` 后不发送普通消息，而是调用 `onSwarmCommand(parseSwarmCommand(text))`：
   `frontend/src/features/swarm/slashSwarm.ts` 的 `parseSwarmCommand` 返回
   `{ command: '/swarm' | '/swarm-stop' | null, prompt, name?, count? }`；首个 token 为数字时作为建议子代理数量。
   注意：`count` 当前仅作为建议值解析并透传到 `startSwarm(..., { count })`，后端 `commands/swarm.ts` 的 `startHandler`
   与 `SwarmManager.startSwarm` 均未消费它（`shared` 的 `SwarmStartParams.maxAgents` 同样未生效），因此
   `/swarm 3 任务` 与 `/swarm 任务` 行为相同——不会预建 3 个子代理，子代理数量仍由主代理调用 `spawn_subagent` 决定。
3. `ChatDetailPage` 把命令交给 `swarmStore.startSwarm(sessionId, prompt, { name, count })`：
   前端 `features/swarm/api.ts` 调用 `swarm_start`，后端 `SwarmManager.startSwarm` 创建 `SwarmRecord` 与主代理
   agent（`parentAgentId: null`），并在主会话启动一次运行（root session）。返回 `{ swarm, agents, sessionId }`。
4. 主代理的 LLM 请求自动带上 swarm 工具定义（`spawn_subagent` / `send_agent_message` / `list_agents` /
   `wait_agent` / `cancel_agent`），由 `backend/src/engine/swarmTools.ts` 的 `createSwarmToolExecutor` 分发到
   `SwarmManager`。主代理可以连续调用 `spawn_subagent` 疯狂派生多个子代理，用 `send_agent_message` 给指定子代理或
   `'all'` 广播下发消息，用 `list_agents` / `wait_agent` 查询与等待，用 `cancel_agent` 取消。
5. 每个子代理运行在各自的会话（`SwarmAgentRecord.sessionId`，与普通会话同构，带 `swarmId` / `swarmAgentId` /
   `parentSessionId` 关联）；引擎事件（assistant 消息、工具调用、错误、结束）由 `backend/src/swarm/bridge.ts` 实时
   转成 `swarm_messages` 记录并以 `swarm_updated` / `swarm_agent_event` / `swarm_message` 广播到前端。
6. 前端 `swarmStore` 合并事件；swarm 会话（带 `swarmId` 的会话）在 `ChatDetailPage` 中改为工作台布局
   `SwarmWorkbench`（顶部导航栏 `swarm-navbar` 切 Chat / Flow graph；左侧概览 `swarm-overview-sidebar` 含 agent
   列表、状态计数与 Stop swarm；右侧为对话/选中 agent 结果视图），不再渲染独立的 `SwarmDrawer` 抽屉。`SwarmPanel`
   保留为概览信息与状态计数，不再有 Broadcast 控件；`SwarmGraph`（SVG + `swarmLayout.ts` 分层布局）在 Flow graph
   页签全宽展示；点击 Done 子 agent 可在 `SwarmArtifactPreview` 中预览它写入的 `.html` 产物；agent 列表项显示
   `swarm-agent-error` 错误原因。侧栏 `SessionWorkspaceTree` 仍把子代理会话以嵌套项显示；主会话时间线里的 swarm
   工具卡片（`SwarmTools.tsx`）可点击“查看子代理”打开该子代理 chat。详见第 9 节。
7. `/swarm-stop` 或概览中的「Stop swarm」调用 `swarm_abort`，`SwarmManager.abortSwarm` 对所有 agent 的会话执行
   `engine.cancelRun` 并把 swarm / agent 状态置为 `aborted`。
8. 后端引擎的工具轮次耗尽（`MAX_TOOL_ROUNDS`）后不再直接报错，而是追加一次不带 tools 的最终汇总调用，让主/子代理
   输出收尾汇报；仍失败时才以 `too_many_rounds` 结束。agent 失败时 bridge/manager 把可读错误
   （`change.error` / `data.message`）写入 `agent.lastMessage`，前端 agent 列表/结果视图可见原因。详见第 10 节。

## 2. 分层设计

| 层 | 文件 | 职责 |
|---|---|---|
| 共享契约 | `shared/src/domain/swarm.ts`、`shared/src/index.ts`、`shared/src/domain/sessions.ts` | `SWARM_COMMANDS`、`SWARM_EVENTS`、`SWARM_TOOL_NAMES`、`SWARM_AGENT_STATUSES`；`SwarmRecord` / `SwarmAgentRecord` / `SwarmMessage` / `SwarmGraph`；`buildSwarmGraph` / `deriveSwarmStatus` / `normalizeSwarmAgent`；`SessionRecord` 可选 `swarmAgentId` / `swarmId` / `parentSessionId` |
| 后端存储 | `backend/src/swarm/store.ts` | SQLite 集合 `swarms` / `swarm_agents` / `swarm_messages` 的 CRUD：`createSwarm`、`getSwarm`、`listSwarms`、`updateSwarm`、`upsertAgent`、`getAgent`、`listAgents`、`deleteAgent`、`appendMessage`、`listMessages` |
| 后端编排器 | `backend/src/swarm/manager.ts`、`backend/src/swarm/index.ts` | `SwarmManager` / `createSwarmManager({ db, broadcast, engine })`：`startSwarm`、`spawnAgent`（创建子会话并 `engine.startRun`）、`sendMessage`（记录消息并投递给目标 agent，`'all'` 广播）、`listAgents`、`getGraph`、`getStatus`、`abortSwarm`、`cancelAgent`、`deleteAgent` |
| 后端工具 | `backend/src/engine/swarmTools.ts`、`backend/src/engine/toolsFallback.ts`、`backend/src/agent/tools.ts`、`backend/src/engine/index.ts` | 5 个工具定义（OpenAI / Anthropic 兼容 schema）与执行器 `createSwarmToolExecutor(managerLike)`，返回 `ToolResult { ok, content }`；`engine/index.ts` 通过 `setSwarmToolHandler` 注入并在 `executeTool` 优先分发 |
| 后端命令 | `backend/src/commands/swarm.ts` | 注册 `swarm_start`、`swarm_spawn`、`swarm_send`、`swarm_list`、`swarm_get`、`swarm_status`、`swarm_abort`、`swarm_graph`、`swarm_delete_agent`，广播 `swarm_updated` / `swarm_agent_event` |
| 事件桥接 | `backend/src/swarm/bridge.ts`、`backend/src/commands/sessions.ts` | `createSwarmBridge({ db, broadcast, manager })` 监听 engine 会话事件，把属于 swarm agent 的会话事件转为 `swarm_messages` 与 `SWARM_EVENTS.agentEvent`，更新 agent 状态（`running` / `done` / `error` / `aborted`），结束后向父代理投递系统消息 |
| 前端斜杠命令 | `frontend/src/features/composer/slashCommands.ts`、`MessageComposer.tsx`、`frontend/src/features/swarm/slashSwarm.ts` | `/swarm`（Start swarm）/ `/swarm-stop` 目录项、`parseSwarmCommand`、`isSwarmCommand`、`onSwarmCommand` 回调 |
| 前端状态 | `frontend/src/stores/swarmStore.ts`、`frontend/src/features/swarm/api.ts` | `useSwarmStore` / `swarmActions` / 选择器：`loadSwarms`、`startSwarm`（乐观插入、失败回滚）、`spawnAgent`、`sendMessage`、`selectAgent`、`refreshSwarm`、`abortSwarm`、`handleServerEvent` |
| 前端工作台 | `frontend/src/features/swarm/SwarmWorkbench.tsx` | swarm 会话主界面：顶部导航 `swarm-navbar`（`swarm-nav-chat` / `swarm-nav-graph`）、左侧概览 `swarm-overview-sidebar`（agent 列表、状态计数、Stop swarm）、右侧对话/选中 agent 结果视图；不再有 Broadcast 输入与独立抽屉 |
| 产物预览 | `frontend/src/features/swarm/SwarmArtifactPreview.tsx` | 从子代理会话的工具消息里找出写入的 `.html` 文件，`swarm-artifact-preview` / `swarm-artifact-frame`（iframe `srcDoc`）/ `swarm-artifact-empty` / `swarm-artifact-reload` |
| 前端界面 | `frontend/src/features/swarm/SwarmPanel.tsx`、`SwarmAgentList.tsx`、`SwarmAgentChat.tsx`、`SwarmGraph.tsx`、`swarmLayout.ts`、`SwarmDrawer.tsx` | 概览与状态计数（无 broadcast 控件）、子代理列表（嵌套缩进、状态徽标、`swarm-agent-error` 错误原因）、子代理 chat（消息 + 输入框）、关系图 SVG、布局纯函数、右侧面板 `SwarmTab` 与兼容导出 |
| 前端接线 | `frontend/src/pages/ChatDetailPage.tsx`、`frontend/src/features/rightPanel/RightPanel.tsx`、`RightPanelToggle.tsx` | `onSwarmCommand` → `startSwarm` / `abortSwarm`；swarm 会话改为 Workbench 布局（保留唯一 `MessageComposer` 对主会话说话，不再渲染 `SwarmDrawer` 抽屉）；右侧面板 `swarm` 页签；Swarm 入口按钮 |
| 工具卡片 | `frontend/src/features/conversation/SwarmTools.tsx`、`toolRegistry.tsx`、`toolTitles.ts` | `spawn_subagent` / `send_agent_message` / `list_agents` / `wait_agent` / `cancel_agent` 的工具卡片（`swarm-tool-card`、`swarm-open-agent` 打开子代理 chat） |
| 侧栏 | `frontend/src/shell/SessionWorkspaceTree.tsx`、`frontend/src/features/chats/SessionRow.tsx`、`SessionContextMenu.tsx` | 子代理会话在父会话下嵌套显示（role 徽标 / 状态点 / `subagent` prop），右键 “View in swarm” |
| i18n | `frontend/src/i18n/catalog.ts`、`locales/en.ts`、`locales/zh-CN.ts` | `swarm` 分组：`Start swarm`、`Start orchestration mode with multiple sub-agents. Accepts a message after the command.`、`Swarm`、`agents`、`Sub-agents`、`Spawn agent`、`Send message to agent`、`Broadcast to all agents`、`Stop swarm`、`Agent graph`、`No swarm yet`、`Idle/Running/Done/Error/Aborted` 等 |
| 测试与 QA | `tests/s02-…s19-swarm-*.test.ts`、`tests/s14-swarm-docs.test.ts`、`tests/sw4-workbench.test.ts`、`tests/sw4-artifact.test.ts`、`tests/sw4-swarm-errors.test.ts`、`docs/qa/round19/` | 单元、集成、回归、Workbench/产物预览/错误展示、视觉采集与评审 |

## 3. RPC 命令（`SWARM_COMMANDS`）

| 命令 | 参数 | 返回 | 说明 |
|---|---|---|---|
| `swarm_start` | `session_id` / `sessionId`、`prompt` / `text`、`name?`、`options?`（含建议 `count`） | `{ swarm, agents, sessionId }` | 创建 swarm 与主代理（root agent），在主会话启动运行 |
| `swarm_spawn` | `swarm_id`、`parent_agent_id`、`name`、`role?`、`prompt`、`model_id?` | `SwarmAgentRecord` | 创建子代理及其会话并启动运行 |
| `swarm_send` | `swarm_id`、`from_agent_id?`、`to_agent_id`（agent id / `'all'` / `null` 为主代理）、`content` | `SwarmMessage` | 记录消息并投递给目标 agent（运行中则排队，`'all'` 广播） |
| `swarm_list` | 无 | `{ swarms, agents? }` | 列出 swarm |
| `swarm_get` | `swarm_id` | `{ swarm, agents, messages }` | 读取单个 swarm 全量状态 |
| `swarm_status` | `swarm_id` | `{ status, agents }` | 汇总状态（`deriveSwarmStatus`） |
| `swarm_graph` | `swarm_id` | `SwarmGraphResponse`（`nodes` / `edges`） | 由 `buildSwarmGraph(swarm, agents)` 生成 |
| `swarm_abort` | `swarm_id`（可选 `agent_id`） | `{ swarm, agents }` | 中止全部（或单个）agent 的会话运行，状态置 `aborted` |
| `swarm_delete_agent` | `swarm_id`、`agent_id` | `{ swarm, agents }` | 中止并删除子代理及其会话关联 |

广播事件（`SWARM_EVENTS`）：`swarm_updated`（`{ swarm, agents }`）、`swarm_agent_event`（`{ swarm_id, agent, event }`）、
`swarm_message`（`{ message }`）。

## 4. 工具协议（主代理可调用）

`SWARM_TOOL_NAMES = ['spawn_subagent', 'send_agent_message', 'list_agents', 'wait_agent', 'cancel_agent']`。

| 工具 | 参数（JSON） | 返回文本（`ToolResult.content`） |
|---|---|---|
| `spawn_subagent` | `{ name, role?, prompt, model_id? }` | `Spawned agent <name> (<id>) session=<sessionId>` |
| `send_agent_message` | `{ agent_id, message }` | 投递确认或排队提示；`agent_id` 为 `all` 时广播 |
| `list_agents` | `{}` | 每个 agent 的 `name` / `role` / `status` / `sessionId` 行 |
| `wait_agent` | `{ agent_id, timeout_ms? }` | 等待 agent 结束并返回其状态与最后消息（超时返回进度） |
| `cancel_agent` | `{ agent_id }` | 取消确认（`engine.cancelRun`，状态 `aborted`） |

参数校验失败返回 `{ ok: false, content: <错误说明> }`；未注入 swarm 执行器时返回明确错误，不影响普通会话。

## 5. 关键类型

- `SwarmAgentStatus = 'idle' | 'running' | 'done' | 'error' | 'aborted'`。
- `SwarmAgentRecord { id, swarmId, parentAgentId: string | null, sessionId, name, role, title, prompt, status, modelId?, createdAt, updatedAt, lastMessage?, depth }`。
- `SwarmRecord { id, rootSessionId, title, prompt, createdAt, updatedAt, status, agentIds }`。
- `SwarmMessage { id, swarmId, fromAgentId, toAgentId | null, kind: 'user' | 'assistant' | 'system' | 'tool' | 'broadcast', content, createdAt, sessionId? }`。
- `SwarmGraph { nodes: [{ id, name, role, status, depth, parentAgentId }], edges: [{ from, to }] }`。

## 6. 验证命令

```bash
npx vitest run tests/s02-swarm-store.test.ts tests/s03-swarm-commands.test.ts tests/s04-swarm-tools.test.ts \
  tests/s05-swarm-bridge.test.ts tests/s06-swarm-slash.test.ts tests/s07-swarm-store.test.ts \
  tests/s08-swarm-panel.test.ts tests/s09-swarm-graph.test.ts tests/s10-swarm-wire.test.ts \
  tests/s11-swarm-i18n.test.ts tests/s12-swarm-toolcards.test.ts tests/s13-swarm-sidebar.test.ts \
  tests/s14-swarm-docs.test.ts tests/s15-swarm-integration.test.ts tests/s17-swarm-e2e.test.ts \
  tests/s18-swarm-mcp-docs.test.ts tests/s19-swarm-regression.test.ts
npx vitest run tests/s14-swarm-docs.test.ts tests/r7-conventions.test.ts tests/r8-conventions.test.ts \
  tests/round10-conventions.test.ts tests/round18-conventions.test.ts
npx tsc --noEmit -p frontend/tsconfig.json
npm run typecheck -w backend && npm run typecheck -w shared
node tools/audit-coverage.mjs --write --write-index
```

## 7. 合并状态与待核对项（如实）

- S01–S20 已于 2027-01-01 全部合入 master（PR #574–#610，含 #606/#608/#610 后续修复）；上表文件路径与签名已按合并结果核对。
- 遗留规格缺口（未实现）：`/swarm N` 的 `count` 未在后端强制（`startHandler` 未消费）；子代理数量上限与消息大小上限未实现；`SWARM_MAX_DEPTH` 常量已定义但 `spawnAgent` 未在超限时拒绝。详见 `docs/research/103-swarm-tools-mcp.md` 第 7 节。
- 真实 LLM 端到端（真实模型发出 `spawn_subagent` 调用）未在文档任务内执行；后端 e2e（S17）使用假 LLM / 假 engine。
- 相关工具协议与 MCP 形态对照见 `docs/research/103-swarm-tools-mcp.md`（S18）；人工验收步骤见 `docs/qa/round19/README.md`（S15）。
- S16 评审观察（非阻断，如实记录）：
  - `/swarm N` 的 `count` 仅作为建议值解析透传，后端未消费（见第 1 节说明）；子代理数量上限 `SWARM_MAX_AGENTS`、消息大小上限
    `SWARM_MAX_MESSAGE_CHARS` 未实现；递归深度 `SWARM_MAX_DEPTH = 4` 只在 `normalizeSwarmAgent` 夹取 `depth`，
    `SwarmManager.spawnAgent` 尚未在超限时拒绝（详见 `docs/research/103-swarm-tools-mcp.md` 安全边界表）。
  - 子代理完成汇报（`deliverParentReport` 写入的 `kind='system'`、`fromAgentId=child`、`toAgentId=parent` 消息）：S07
    （`feat/s07-swarm-store` 17dc15b）已在 `swarmStore.ts` 的 `applyAgentEvent` 与 `refreshSwarm` 中按 `messageOwnerKey(msg, fallback)`
    在 `kind==='system' && fromAgentId && toAgentId && fromAgentId!==toAgentId` 时归档到 `toAgentId`（父代理），子代理 chat
    不再出现自己的完成汇报；实时事件与 `refreshSwarm` 回填一致。

## 8. Swarm 系统提示词（SW2）

- 常量与位置：`shared/src/domain/prompts.ts` 的 `SWARM_MAIN_PROMPT`、`SWARM_SUBAGENT_PROMPT`（英文，风格与现有 mode prompt 一致）。
- `BuildSystemPromptOptions` 新增 `swarm?: { role: SwarmPromptRole }`，`SWARM_PROMPTS` 映射到对应常量；
  `buildSystemPrompt` 顺序为 `BASE_SYSTEM_PROMPT` → mode prompt → swarm prompt → `## Environment`。未传 `swarm` 时输出不含 SWARM 文本。
- 角色判定：`SwarmManager.startSwarm` 创建的主 agent 记录 `parentAgentId: null`，其 root session 经 `findAgentBySession`
  命中；`backend/src/commands/sessions.ts` 与 `backend/src/commands/swarm.ts` 的 `swarmScope` 回调额外返回
  `swarmRole: agent.parentAgentId === null ? 'main' : 'subagent'`；`backend/src/engine/index.ts` 在 `executeRun` 中用
  `swarmScope.swarmRole`（缺省按 `parentAgentId === null` 推导）传 `swarm: { role: swarmRole }` 给 `buildSystemPrompt`。
- `SwarmToolScope`（`backend/src/engine/toolsFallback.ts`）新增可选 `swarmRole?: 'main' | 'subagent'`。
- 测试：`tests/sw2-swarm-prompt.test.ts`（常量内容、buildSystemPrompt 无/有 swarm 选项、engine 与两处 swarmScope 源码接线、文档）。
- 提示词精简（SW4）：`SWARM_MAIN_PROMPT` / `SWARM_SUBAGENT_PROMPT` 收紧为默认派生 1–3 个子代理、按独立部分拆分、
  不重复委派出去的工作，去掉冗长示例；提示词与生成代码/注释中禁止装饰性横幅注释（如 `<!-- ===== 标题 ===== -->`、
  `// ===== 标题 =====`），只用简短标题或必要说明。

## 9. 主界面重构（SW4 工作台）

- **布局切换**：swarm 会话在 `ChatDetailPage` 中由原来的「主对话 + `SwarmAgentStrip` 上方横条 + 侧边 `SwarmDrawer` 抽屉」
  改为 `SwarmWorkbench` 工作台布局，不再渲染 `SwarmDrawer` 抽屉；`ChatDetailPage` 保留唯一一个 `MessageComposer`
  对主会话说话（不再对被选中的子代理显示第二个 composer）。
- **顶部导航栏**（`swarm-navbar`）：两个页签 `swarm-nav-chat`（Chat）与 `swarm-nav-graph`（Flow graph）。
  Flow graph 页签全宽显示 `SwarmGraph`（外层 `swarm-graph-view`）；Chat 页签回到左侧概览 + 右侧对话/结果视图。
- **左侧概览**（`swarm-overview-sidebar`）：`SwarmPanel` 的标题、状态徽标、agent 数量、状态计数
  （`swarm-panel-summary`）、Stop swarm 与 `SwarmAgentList`（`swarm-agent-item-<id>`，`data-agent-depth` 嵌套深度）。
  全局广播控件已移除：`SwarmPanel` 不再渲染 `swarm-broadcast-input` / `swarm-broadcast-send`，也不再接受
  `onBroadcast` 的表单；主代理仍可用 `send_agent_message`（`'all'`）向全部子代理广播。
- **右侧视图**：默认显示主会话对话；选中子代理后显示该子代理的结果视图（`SwarmAgentChat` 或产物预览），可用
  `swarm-agent-chat-back-to-main` 或 `swarm-nav-chat` 返回主对话。
- **HTML 产物预览**（`SwarmArtifactPreview.tsx`）：当选中的子代理状态为 Done 且其子会话的工具消息中存在写入
  （Write/Edit/Create 类）的 `.html` 文件时，右侧显示 `swarm-artifact-preview`，内嵌 iframe
  `swarm-artifact-frame`（`srcDoc` 渲染文件内容）；无 `<html>`/内容或未找到写入文件时显示 `swarm-artifact-empty`；
  `swarm-artifact-reload` 重新加载预览。多个 `.html` 时选最后一个写入的产物。
- **错误原因可见**：agent 列表项在 `status === 'error'` 且 `agent.lastMessage` 非空时渲染 `swarm-agent-error`
  （`data-testid` 随 agent 项），主/子代理结果视图同样显示错误文案，不再只有红色状态点。
- **保留的 testid**：`swarm-graph`、`swarm-graph-node-<id>`、`swarm-graph-edge-<from>-<to>`、`swarm-agent-chat`、
  `swarm-agent-input`、`swarm-agent-send`、`swarm-agent-back`、`swarm-panel`、`swarm-agent-item-<id>`；新增
  `swarm-navbar`、`swarm-nav-chat`、`swarm-nav-graph`、`swarm-overview-sidebar`、`swarm-graph-view`、
  `swarm-artifact-preview`、`swarm-artifact-frame`、`swarm-artifact-empty`、`swarm-artifact-reload`、
  `swarm-agent-error`（新增 testid 以 `tests/sw4-workbench.test.ts` / `tests/sw4-artifact.test.ts` 为准）。
- **测试**：`tests/sw4-workbench.test.ts`（工作台结构、导航页签、无 broadcast、无抽屉、 composer 唯一性）、
  `tests/sw4-artifact.test.ts`（从工具消息提取 `.html` 产物与预览视图）、`tests/sw4-swarm-errors.test.ts`
  （agent failed 时错误写入 `lastMessage` 并在 UI 展示）。QA 采集脚本 `docs/qa/round19/capture-swarm.mjs`
  新增 `checks.workbench` 并适配新布局。

## 10. 引擎轮次耗尽汇总与错误写入

- **轮次耗尽汇总**：`backend/src/engine/index.ts` 的 `executeRun` 在工具循环走完 `MAX_TOOL_ROUNDS`（12）轮后，
  不再直接 `failRun(..., 'too_many_rounds')`，而是追加一次不带 tools 的最终 LLM 调用（仅传对话上下文，不传
  `tools`），把模型返回的文本作为收尾回复写入会话并正常结束运行；只有这次汇总调用本身失败/无可用输出时才以
  `too_many_rounds` 失败。该行为对普通会话与 swarm 主/子代理同时生效，子代理轮次耗尽也能给出可读总结而不是空错误。
- **失败原因写入 `lastMessage`**：`backend/src/swarm/bridge.ts` 与 `backend/src/swarm/manager.ts` 在监听 agent
  会话失败事件（`status`/`error` 变化）时，从 `change.error` 或事件 `data.message` 提取可读文本，写入
  `SwarmAgentRecord.lastMessage` 并通过 `swarm_updated` / `swarm_agent_event` 广播；前端 agent 列表与结果视图
  据此显示错误原因（`swarm-agent-error`）。`lastMessage` 为空时回退到通用失败文案。
- **提示词约定**：见第 8 节（精简 + 禁止装饰性横幅注释）。

## 11. 验证命令（SW4 文档/采集）

```bash
npx vitest run tests/s14-swarm-docs.test.ts tests/s18-swarm-mcp-docs.test.ts \
  tests/r7-conventions.test.ts tests/r8-conventions.test.ts --pool=forks --poolOptions.forks.singleFork
node --check docs/qa/round19/capture-swarm.mjs
```
