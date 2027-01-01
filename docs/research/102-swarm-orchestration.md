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
6. 前端 `swarmStore` 合并事件；`SwarmPanel`（左列 `SwarmAgentList` + 右列 `SwarmAgentChat`）查看每个子代理的聊天
   并可继续发消息；`SwarmGraph`（SVG + `swarmLayout.ts` 分层布局）展示主代理与子代理关系图；`SwarmDrawer` 挂在
   对话页右侧（也可从 RightPanel 的 swarm 页签打开）；侧栏 `SessionWorkspaceTree` 把子代理会话以嵌套项显示；
   主会话时间线里的 swarm 工具卡片（`SwarmTools.tsx`）可点击“查看子代理”打开该子代理 chat。
7. `/swarm-stop` 或面板「Stop swarm」调用 `swarm_abort`，`SwarmManager.abortSwarm` 对所有 agent 的会话执行
   `engine.cancelRun` 并把 swarm / agent 状态置为 `aborted`。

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
| 前端界面 | `frontend/src/features/swarm/SwarmPanel.tsx`、`SwarmAgentList.tsx`、`SwarmAgentChat.tsx`、`SwarmGraph.tsx`、`swarmLayout.ts`、`SwarmDrawer.tsx` | 子代理列表（嵌套缩进、状态徽标）、子代理 chat（消息 + 输入框）、关系图 SVG、布局纯函数、右侧抽屉 |
| 前端接线 | `frontend/src/pages/ChatDetailPage.tsx`、`frontend/src/features/rightPanel/RightPanel.tsx`、`RightPanelToggle.tsx` | `onSwarmCommand` → `startSwarm` / `abortSwarm`；渲染 `SwarmDrawer`；右侧面板 `swarm` 页签；Swarm 入口按钮 |
| 工具卡片 | `frontend/src/features/conversation/SwarmTools.tsx`、`toolRegistry.tsx`、`toolTitles.ts` | `spawn_subagent` / `send_agent_message` / `list_agents` / `wait_agent` / `cancel_agent` 的工具卡片（`swarm-tool-card`、`swarm-open-agent` 打开子代理 chat） |
| 侧栏 | `frontend/src/shell/SessionWorkspaceTree.tsx`、`frontend/src/features/chats/SessionRow.tsx`、`SessionContextMenu.tsx` | 子代理会话在父会话下嵌套显示（role 徽标 / 状态点 / `subagent` prop），右键 “View in swarm” |
| i18n | `frontend/src/i18n/catalog.ts`、`locales/en.ts`、`locales/zh-CN.ts` | `swarm` 分组：`Start swarm`、`Start orchestration mode with multiple sub-agents. Accepts a message after the command.`、`Swarm`、`agents`、`Sub-agents`、`Spawn agent`、`Send message to agent`、`Broadcast to all agents`、`Stop swarm`、`Agent graph`、`No swarm yet`、`Idle/Running/Done/Error/Aborted` 等 |
| 测试与 QA | `tests/s02-…s19-swarm-*.test.ts`、`tests/s14-swarm-docs.test.ts`、`docs/qa/round19/` | 单元、集成、回归、视觉采集与评审 |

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
