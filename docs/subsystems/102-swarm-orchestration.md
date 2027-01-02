# S102 子系统 — Swarm 多子代理编排模式（/swarm）

调研记录：`docs/research/102-swarm-orchestration.md`。登记 slug：`swarm-orchestration`。范围：汇总 `/swarm`
编排模式的组件、模块、数据流与所有权；不改 `frontend/`、`backend/`、`shared/`、`desktop/` 源码。

## 1. 职责

- 用户通过 `/swarm [数字] [--name 名称] 任务` 启动编排模式，`/swarm-stop` 停止；不触发普通消息发送。
- 后端创建 swarm 与主代理（root agent），主代理的 LLM 工具集自动包含 5 个 swarm 工具，可无限派生并调度子代理。
- 每个子代理运行在独立会话中，其引擎事件实时桥接到 swarm 消息并广播给前端。
- 前端 swarm 会话使用工作台布局 `SwarmWorkbench`：顶部导航栏 `swarm-navbar` 切 Chat / Flow graph，左侧概览
  `swarm-overview-sidebar`（`SwarmPanel` 状态计数、agent 列表、Stop swarm，无 Broadcast 输入），右侧为对话/选中
  agent 结果视图；关系图 `SwarmGraph` 在 Flow graph 页签全宽展示；Done 子代理可在 `SwarmArtifactPreview` 预览其
  写入的 `.html` 产物；不再渲染独立 `SwarmDrawer` 抽屉。仍保留侧栏嵌套子代理会话与主时间线工具卡片。
- 后端引擎工具轮次耗尽后追加一次不带 tools 的最终汇总调用；agent 失败时把可读错误写入 `agent.lastMessage`。

## 2. 模块与所有权

| 模块 | 位置 | 数据流 / 职责 |
|---|---|---|
| 前端模块 README | `frontend/src/features/swarm/README.md` | S14 统一维护的 `features/swarm` 模块说明（逐文件列出 slashSwarm / api / SwarmPanel / SwarmAgentList / SwarmAgentChat / SwarmGraph / swarmLayout / SwarmDrawer 与相关模块、测试命令）；S06/S09 分支曾各自新增，合并 s06/s09/s10/s12/s13 时以此文件为准 |
| 契约 | `shared/src/domain/swarm.ts` | 命令名 `SWARM_COMMANDS`、事件名 `SWARM_EVENTS`、工具名 `SWARM_TOOL_NAMES`、状态常量、记录类型、`buildSwarmGraph` |
| 存储 | `backend/src/swarm/store.ts` | SQLite 集合 `swarms` / `swarm_agents` / `swarm_messages` 的持久化 |
| 编排器 | `backend/src/swarm/manager.ts` | 生命周期：`startSwarm` → 主代理；`spawnAgent` → 子会话 + `engine.startRun`；`sendMessage` → 投递；`abortSwarm` / `cancelAgent` → `engine.cancelRun`；`getGraph` / `getStatus` |
| 工具执行器 | `backend/src/engine/swarmTools.ts` | 把 `spawn_subagent` / `send_agent_message` / `list_agents` / `wait_agent` / `cancel_agent` 映射到经理鸭子类型方法，返回 `ToolResult` |
| 引擎接线 | `backend/src/engine/index.ts`、`toolsFallback.ts`、`backend/src/agent/tools.ts` | 工具定义进入 LLM 请求；`setSwarmToolHandler` 注入执行器；`executeTool` 优先分发 swarm 工具 |
| RPC | `backend/src/commands/swarm.ts` | 注册 9 个 `swarm_*` 命令并广播 `swarm_updated` / `swarm_agent_event` |
| 事件桥 | `backend/src/swarm/bridge.ts`、`backend/src/commands/sessions.ts` | 监听会话事件：属于 swarm agent 会话的事件 → `swarm_messages` 记录 + `swarm_agent_event` 广播；agent 结束更新状态并通知父代理；非 swarm 会话不受影响 |
| 斜杠解析 | `frontend/src/features/swarm/slashSwarm.ts`、`slashCommands.ts`、`MessageComposer.tsx` | `/swarm` 条目 + `parseSwarmCommand` 纯函数 + `onSwarmCommand` 回调 |
| 状态 | `frontend/src/stores/swarmStore.ts`、`frontend/src/features/swarm/api.ts` | `swarms` / `agents` / `messagesByAgent` / `graphBySwarm` / `activeSwarmId` / `activeAgentId`；乐观 `startSwarm`；`handleServerEvent` 合并事件；`selectSwarmAgents` / `selectAgentMessages` |
| 面板 | `frontend/src/features/swarm/SwarmPanel.tsx`、`SwarmAgentList.tsx`、`SwarmAgentChat.tsx` | 概览与状态计数（`swarm-panel-summary`、Stop swarm，无 broadcast 控件）；子代理列表（嵌套缩进、状态徽标、`swarm-agent-list` / `swarm-agent-item-<id>`，失败时 `swarm-agent-error` 显示错误原因）与子代理 chat（`swarm-agent-chat`、`swarm-agent-message`、`swarm-agent-input`、`swarm-agent-send`） |
| 工作台 | `frontend/src/features/swarm/SwarmWorkbench.tsx` | swarm 会话主界面：顶部导航 `swarm-navbar`（`swarm-nav-chat` / `swarm-nav-graph`）、左侧概览 `swarm-overview-sidebar`、右侧对话/选中 agent 结果视图；Flow graph 页签全宽 `SwarmGraph`（`swarm-graph-view`）；无 Broadcast、无独立抽屉 |
| 产物预览 | `frontend/src/features/swarm/SwarmArtifactPreview.tsx` | 从子代理会话的工具消息提取写入的 `.html`，`swarm-artifact-preview` / `swarm-artifact-frame`（iframe `srcDoc`）/ `swarm-artifact-empty` / `swarm-artifact-reload` |
| 关系图 | `frontend/src/features/swarm/SwarmGraph.tsx`、`swarmLayout.ts` | `layoutSwarmGraph(graph, {width,height})` 分层布局；SVG 节点（状态色）与 parent→child 箭头连线，点击选中 agent，`swarm-graph` / `swarm-graph-node-<id>` / `swarm-graph-edge-<from>-<to>` |
| 抽屉与接线 | `frontend/src/features/swarm/SwarmDrawer.tsx`、`frontend/src/pages/ChatDetailPage.tsx`、`frontend/src/features/rightPanel/RightPanel.tsx` | `onSwarmCommand` → `startSwarm` / `abortSwarm`；swarm 会话改为 Workbench 布局，不再渲染 `SwarmDrawer` 抽屉（`SwarmDrawer.tsx` 仅保留 `SwarmTab`/`SwarmPanelHost` 等兼容导出）；右栏 `swarm` 页签显示 `SwarmPanel` + `SwarmGraph`；入口按钮 |
| 工具卡片 | `frontend/src/features/conversation/SwarmTools.tsx`、`toolRegistry.tsx`、`toolTitles.ts` | 5 个工具名映射到 `SwarmSpawnToolCard` / `SwarmMessageToolCard` / `SwarmListToolCard`；`swarm-tool-card`、`swarm-tool-agent-name`、`swarm-open-agent` 点击 `onOpenAgent(agentId)` |
| 侧栏 | `frontend/src/shell/SessionWorkspaceTree.tsx`、`frontend/src/features/chats/SessionRow.tsx`、`SessionContextMenu.tsx` | 子代理会话按父会话嵌套（缩进 + role 徽标 + 状态点），点击导航 `/chats/:sessionId` 并选中 agent；右键 “View in swarm” |
| 文案 | `frontend/src/i18n/catalog.ts` 及 locales | `swarm` 分组逐字登记可见/aria 文案 |

## 3. 数据流

```
/swarm 任务 ──► MessageComposer.onSwarmCommand(parsed)
   ──► swarmStore.startSwarm ──► wsInvoke('swarm_start') ──► SwarmManager.startSwarm
        ├─ store.createSwarm + upsertAgent(root) ──► swarms / swarm_agents
        └─ engine.startRun(rootSessionId, prompt, tools + swarm tools)
             ├─ LLM 发出 spawn_subagent ──► swarmTools executor ──► manager.spawnAgent
             │     ├─ 新建子会话（swarmId/swarmAgentId/parentSessionId） ──► sessions
             │     └─ engine.startRun(childSessionId, prompt)
             │            └─ 会话事件 ──► bridge.onSessionEvent ──► appendMessage(swarm_messages)
             │                  ──► broadcast 'swarm_agent_event' / 'swarm_updated'
             ├─ LLM 发出 send_agent_message ──► manager.sendMessage ──► 目标 agent 会话追加用户消息 / 排队
             └─ 子代理结束 ──► agent.status = done|error ──► 父代理收到 system 消息
前端 swarmStore.handleServerEvent ◄── broadcast ──► agents / messagesByAgent / graphBySwarm 更新
   ──► SwarmWorkbench（顶部导航 Chat/Flow graph + 左侧概览 + 右侧对话/结果视图，
       Done 子代理 → SwarmArtifactPreview 预览写入的 .html，失败 agent → swarm-agent-error）
       / SwarmGraph / 侧栏嵌套 / 工具卡片跳转
/swarm-stop 或 Stop swarm ──► swarm_abort ──► manager.abortSwarm ──► engine.cancelRun × agents

引擎流程：executeRun 工具循环走完 MAX_TOOL_ROUNDS 轮后，追加一次无 tools 的最终汇总调用（正常收尾）；
         仍失败才 too_many_rounds。bridge/manager 在 agent 会话失败时将 change.error/data.message 写入
         SwarmAgentRecord.lastMessage 并广播 swarm_updated / swarm_agent_event。
```

## 3.1 主界面重构与错误可见（SW4）

- `ChatDetailPage.tsx`：带 `swarmId` 的会话渲染 `SwarmWorkbench` 工作台布局（顶部导航栏 `swarm-navbar`：
  `swarm-nav-chat` / `swarm-nav-graph`；左侧 `swarm-overview-sidebar`；右侧对话/选中 agent 结果视图），不再渲染
  `SwarmDrawer` 抽屉；页面只保留唯一 `MessageComposer` 对主会话说话。
- `SwarmPanel.tsx`：移除 `swarm-broadcast-input` / `swarm-broadcast-send` 与 `onBroadcast` 表单，保留标题、状态、
  agent 数量、`swarm-stop`、`swarm-panel-summary` 与可选内嵌 `SwarmGraph`。
- `SwarmArtifactPreview.tsx`：从子代理会话工具消息找写入的 `.html`，iframe `srcDoc` 预览（`swarm-artifact-preview`
  / `swarm-artifact-frame` / `swarm-artifact-empty` / `swarm-artifact-reload`）。
- `SwarmAgentList.tsx` / `SwarmAgentChat.tsx`：agent 失败且 `lastMessage` 非空时显示 `swarm-agent-error`；保留原
  testid（`swarm-agent-chat`、`swarm-agent-input`、`swarm-agent-send`、`swarm-agent-back`）并新增
  `swarm-agent-chat-back-to-main`。
- 后端：`backend/src/engine/index.ts` 轮次耗尽汇总；`backend/src/swarm/bridge.ts` / `manager.ts` 失败原因写入
  `agent.lastMessage`；`shared/src/domain/prompts.ts` 的 `SWARM_MAIN_PROMPT` / `SWARM_SUBAGENT_PROMPT` 精简，
  默认 1–3 个子代理，禁止装饰性横幅注释（`<!-- ===== 标题 ===== -->` / `// ===== 标题 =====`）。
- 测试：`tests/sw4-workbench.test.ts`、`tests/sw4-artifact.test.ts`、`tests/sw4-swarm-errors.test.ts`；QA 采集
  `docs/qa/round19/capture-swarm.mjs` 新增 `checks.workbench` 并适配工作台布局。

## 4. 关键约束

- 非 swarm 会话不注入或调用 swarm 工具执行器；`commands/sessions.ts` 的接线对 swarm 模块缺失保持兼容（懒加载 + try/catch）。
- 事件桥接只转换 `sessionId` 属于某个 swarm agent 的会话事件，普通会话事件原样广播不写入 `swarm_messages`。
- 子代理嵌套通过 `parentAgentId`（可为另一 agent）与 `depth` 表达；`buildSwarmGraph` 按 parent 关系生成 edges。
- `SwarmGraph` / `SwarmPanel` 使用内联 style 或已有 class，不新增任意值 Tailwind 类，不改 `frontend/src/styles/original/**`。
- `tests/conversation-css.test.ts`、`tests/r7/r8/round10/round18-conventions.test.ts` 保持通过。
- 已知未生效规格（S16 评审观察）：`/swarm N` 的 `count` 仅由 `parseSwarmCommand` 解析并透传，后端 `startHandler` /
  `SwarmManager.startSwarm` 未消费（不会预建 N 个子代理）；`SWARM_MAX_AGENTS` / `SWARM_MAX_MESSAGE_CHARS` 未实现；
  `SWARM_MAX_DEPTH = 4` 只在 `normalizeSwarmAgent` 夹取，`spawnAgent` 未在超限时拒绝。
- 消息归属：`deliverParentReport` 的 system 汇报（`fromAgentId=child`、`toAgentId=parent`）由 S07（`feat/s07-swarm-store` 17dc15b）
  在 `swarmStore.ts` 的 `applyAgentEvent` / `refreshSwarm` 中按 `messageOwnerKey(msg, fallback)` 归档到 `toAgentId`（父代理），
  子代理 chat 不再显示自己的完成汇报；实时事件与 `refreshSwarm` 回填一致。

## 5. 测试入口

- 后端：`tests/s02-swarm-store.test.ts`、`s03-swarm-commands`、`s04-swarm-tools`、`s05-swarm-bridge`、`s17-swarm-e2e`。
- 前端：`tests/s06-swarm-slash.test.ts`、`s07-swarm-store`、`s08-swarm-panel`、`s09-swarm-graph`、`s10-swarm-wire`、
  `s11-swarm-i18n`、`s12-swarm-toolcards`、`s13-swarm-sidebar`。
- 集成/回归/文档：`tests/s14-swarm-docs.test.ts`、`s15-swarm-integration`、`s18-swarm-mcp-docs`、`s19-swarm-regression`、
  `tests/sw4-workbench.test.ts`、`tests/sw4-artifact.test.ts`、`tests/sw4-swarm-errors.test.ts`、
  `docs/qa/round19/README.md`、`docs/qa/round19/review.md`、`docs/qa/round19/regression.md`、
  `docs/qa/round19/capture-swarm.mjs`。
- 索引：`docs/INDEX.md` 的 `S102 | redo-102 | 多子代理编排模式（/swarm）`，矩阵 `docs/COVERAGE.md` `R102`。

## 6. 独立系统提示词（主 agent / 子 agent）

- `shared/src/domain/prompts.ts` 导出两套常量：`SWARM_MAIN_PROMPT`（主 agent / orchestrator：拆解任务、
  `spawn_subagent` 派发带清晰 `name`/`role`/`prompt` 的子 agent、`send_agent_message` 追加指令或让子 agent 互相发消息、
  `list_agents` 查看状态、`wait_agent` 等待、`cancel_agent` 取消、汇总并向用户汇报，且子 agent 完成汇报格式为
  `Agent <name> finished: ...`）与 `SWARM_SUBAGENT_PROMPT`（子 agent / worker：专注 prompt 分配的任务，可用
  `send_agent_message` 找主 agent（`list_agents` 中 `parentAgentId` 为 null 的根 agent）或兄弟子 agent，最后给出可独立阅读的简洁结论）。
- `buildSystemPrompt(options)` 新增可选 `swarm?: { role: 'main' | 'subagent' }`（`SwarmPromptRole`）：提供时在
  `MODE_PROMPTS[mode]` 之后、`## Environment` 之前追加对应提示词；不提供时输出与之前完全一致（BASE 仍最前，Environment 仍最后）。
- `backend/src/engine/index.ts` 在 `executeRun` 里调用 `deps.swarmScope?.(run.sessionId)`，从 `SwarmToolScope.swarmRole`
  取角色（缺省时按 `parentAgentId === null ? 'main' : 'subagent'` 推导），再以 `swarm: { role: swarmRole }` 传入
  `buildSystemPrompt`；非 swarm 会话无 `swarmScope` 结果，不追加任何 SWARM 提示词。
- `SwarmToolScope`（`backend/src/engine/toolsFallback.ts`）新增可选 `swarmRole?: 'main' | 'subagent'`；
  `backend/src/commands/sessions.ts` 与 `backend/src/commands/swarm.ts` 的 `swarmScope` 回调按
  `agent.parentAgentId === null ? 'main' : 'subagent'` 传入（`parentAgentId` 字段仍为当前 agent 自身 id，供 swarm 工具定位）。
- 测试入口：`tests/sw2-swarm-prompt.test.ts`。
- SW4 精简：`SWARM_MAIN_PROMPT` 默认只派发 1-3 个必要子 agent（单文件等小任务自己做）、拿到足够结果即给最终汇总；`SWARM_SUBAGENT_PROMPT` 要求尽快返回简短结论、失败说明具体原因、禁止在生成代码/HTML 中写装饰性横幅分割注释。
- SW4 错误原因：bridge 与 manager 在 run `failed` 时把 `change.error`（缺省 `Agent run failed`）写入 `lastMessage`，abort 写 `Aborted`，error 事件带出 `errorType` + `message`；引擎用完 `MAX_TOOL_ROUNDS` 后改做一次无 tools 的最终汇总调用而非直接失败（见 31-agent-engine）。测试入口：`tests/sw4-swarm-errors.test.ts`。
