# docs/qa/round19 — 第十九轮 / `/swarm` 多子代理编排模式验收清单

本清单对应任务 S15（worker `sw-integration`，分支 `feat/s15-swarm-integration`），覆盖 `/swarm` 编排模式的所有跨模块契约与逐项人工验收步骤。
自动化契约测试位于 `tests/s15-swarm-integration.test.ts`；本文件给出人工验收口径、UI 入口、观察指标与验证命令。

相关产物：`docs/qa/round19/regression.md`（S19 回归基线）、`docs/qa/round19/review.md`（S16 评审，未落盘时忽略）、`docs/qa/round19/capture-swarm.mjs` + `report.json` + `screens/**`（S20 视觉采集，未落盘时忽略）。

## 1. 自动化契约覆盖（tests/s15-swarm-integration.test.ts）

每组用 `describe.skipIf` 探测实现文件是否已合入本分支；未合入时整组跳过，并在「S15 coverage probe」用例的 `stdout` 打印缺失切片。
`✔` 表示已在对应 worker 的已推送分支上验证通过。

| 需求 | 分组 | 实现归属 | 断言要点 | 生效条件 |
|---|---|---|---|---|
| ① `/swarm` 斜杠命令与解析 | `S15 ① /swarm slash command` | `sw-slash` / S06（`feat/s06-swarm-slash`） | `SLASH_COMMANDS` 含 `/swarm`（label `Start swarm`、description 含 `sub-agents`、surfaces 含 `workspace`/`chat`/`home`/`draft`）与 `/swarm-stop`（`Stop swarm`）；`filterSlashCommands('swarm')[0]` 为 `/swarm`、`swarm-stop` 排序第一；`parseSwarmCommand` 覆盖纯提示词、`--name`、`--name=`、首位数字 `count`、空提示词、`/swarm-stop`、非 swarm 文本；`isSwarmCommand` 只匹配 `/swarm` 与 `/swarm-stop`；`MessageComposer.tsx` 含 `onSwarmCommand`、`parseSwarmCommand`、`submitSwarmCommand()` | `frontend/src/features/swarm/slashSwarm.ts` 存在且 `slashCommands.ts` 含 `'/swarm'` |
| ② shared 契约 | `S15 ② shared SWARM_COMMANDS contract` | `sw-shared` / S01（`feat/s01-swarm-shared`） | `SWARM_COMMANDS` 九个键逐字对齐（`swarm_start` / `swarm_spawn` / `swarm_send` / `swarm_list` / `swarm_get` / `swarm_status` / `swarm_abort` / `swarm_graph` / `swarm_delete_agent`）；`SWARM_EVENTS.updated='swarm_updated'`、`agentEvent='swarm_agent_event'`；`SWARM_TOOL_NAMES` 五工具；`shared/src/commands.ts` 登记全部命令值、`shared/src/index.ts` 导出 `domain/swarm`；`buildSwarmGraph` 节点顺序与父子边、`deriveSwarmStatus` running/done | `shared/src/domain/swarm.ts` 存在 |
| ③ 后端 swarm 工具定义与执行 | `S15 ③ backend swarm tools` | `sw-backend-tools` / S04（`feat/s04-swarm-tools`） | `TOOL_DEFINITIONS`、`ANTHROPIC_TOOL_DEFINITIONS`、`FALLBACK_TOOL_DEFINITIONS` 均含 `spawn_subagent` / `send_agent_message` / `list_agents` / `wait_agent` / `cancel_agent`；`spawn_subagent` 必填 `name`+`prompt`、`send_agent_message` 必填 `agent_id`+`message`；`backend/src/engine/swarmTools.ts` 导出 `createSwarmToolExecutor` 与五工具常量 | `swarmTools.ts` 存在且 `agent/tools.ts`、`engine/toolsFallback.ts` 含 `spawn_subagent` |
| ④ 前端状态存储 | `S15 ④ frontend swarmStore and api` | `sw-frontend-store` / S07（`feat/s07-swarm-store`） | `swarmStore.ts` 导出 `useSwarmStore`、`swarmActions`（`startSwarm`/`spawnAgent`/`sendMessage`/`handleServerEvent`/`abortSwarm`/`selectAgent`/`refreshSwarm`/`loadSwarms`）、`selectSwarmAgents`、`selectAgentMessages`；`api.ts` 含九个命令字符串；实际调用 `handleServerEvent({ type:'swarm_updated' })` 合并 swarm/agent 并设 `activeSwarmId`，再调 `swarm_agent_event` 把 agent 置 `done` 并把 assistant 消息追加到 `messagesByAgent.a1` | `frontend/src/stores/swarmStore.ts` 存在 |
| ⑤ 子代理面板与关系图 | `S15 ⑤ SwarmPanel…` / `S15 ⑤ SwarmGraph…` | `sw-frontend-panel` / S08、`sw-frontend-graph` / S09 | `swarm-panel`、`swarm-agent-list`、`swarm-agent-item-<id>`、`swarm-agent-chat`、`swarm-agent-input`、`swarm-agent-send`、`swarm-agent-message`；SSR 渲染空态含 `No swarm yet` 与 `/swarm`；带两个 agent（含 depth=1）与消息时渲染 `data-agent-depth="1"` 与消息文本；`SwarmGraph` 渲染 `swarm-graph`、`swarm-graph-node-<id>`、`swarm-graph-edge-a1-a2` 与节点名；`layoutSwarmGraph` 分层布局节点两两不重叠 | `SwarmPanel.tsx`+`SwarmAgentList.tsx`+`SwarmAgentChat.tsx` 存在 / `SwarmGraph.tsx`+`swarmLayout.ts` 存在 |
| ⑤ 抽屉与页面接线 | `S15 ⑤ SwarmDrawer…` / `S15 ⑤ ChatDetailPage and RightPanel wiring` | `sw-frontend-wire` / S10（`feat/s10-swarm-wire`） | `SwarmDrawer.tsx` 导出 `SwarmDrawer`、含 `swarm-drawer`、`SwarmPanel`、`SwarmGraph`、`Escape`；`ChatDetailPage.tsx` 含 `onSwarmCommand`、`startSwarm`、`abortSwarm`、`SwarmDrawer`；`RightPanel.tsx` 含 `'swarm'` 页签、`SwarmTab`、`right-panel-swarm-tab` | `ChatDetailPage.tsx` 含 `onSwarmCommand` 且含 `SwarmDrawer` |
| ⑤ 侧栏子代理嵌套 | `S15 ⑤ sidebar nested sub-agent sessions` | `sw-sidebar` / S13（`feat/s13-swarm-sidebar`） | `SessionRow.tsx` 有 `subagent` 可选 prop；`SessionWorkspaceTree.tsx` 读取 swarm 数据（`swarmAgents`/`swarmStore`/`swarmAgentId`）并把子代理会话以 `subagent` 渲染在父会话下 | `SessionRow.tsx` 含 `subagent` 且 `SessionWorkspaceTree.tsx` 含 `subagent`/`sub-agent` |
| ⑤ 工具卡片 | `S15 ⑤ swarm tool cards` | `sw-toolcards` / S12（`feat/s12-swarm-toolcards`） | `SwarmTools.tsx` 含 `swarm-tool-card`、`swarm-open-agent`、`swarm-tool-agent-name`；`toolRegistry.tsx` 映射五个工具名；`toolTitles.ts` 含 `Spawn agent` / `Send message to agent` / `List agents` / `Wait for agent` / `Cancel agent`；`catalog.ts` 含 `Start swarm` | `SwarmTools.tsx` 存在且 `toolRegistry.tsx` 含 `spawn_subagent` |
| ⑥ 文档 102 登记 | `S15 ⑥ docs 102 registration` | `sw-docs` / S14（`feat/s14-swarm-docs`） | `docs/research/102-swarm-orchestration.md` 含 `SWARM_COMMANDS`、`spawn_subagent`、`SwarmPanel`、`SwarmGraph`、`/swarm`；`docs/subsystems/102-swarm-orchestration.md` 含 `swarm`、`SWARM_COMMANDS`、`SwarmPanel`；`tests/s14-swarm-docs.test.ts` 存在；`tools/audit-coverage.mjs` DOMAINS 含 `[102, 'swarm-orchestration'`；`docs/INDEX.md` 有 `S102` 行；`CHANGELOG.md` 含 `3.13.0`；`README.md`/`README-ZH.md` 含 swarm | `docs/research/102-swarm-orchestration.md` 与 `docs/subsystems/102-swarm-orchestration.md` 均存在 |

### 当前合并状态（如实记录）

本任务分支 `feat/s15-swarm-integration` 基于 `e6f4126`（master）。编写时各实现分支均未合入 master，因此本测试文件在裸分支上 22 组跳过、1 组（coverage probe）通过。
为确认断言的正确性，在一个临时 worktree 中合并了已推送的兄弟分支后运行本测试，结果如下（临时 worktree 与临时分支已删除）：

| 临时合并的远端分支 | 运行 `npx vitest run tests/s15-swarm-integration.test.ts` | 说明 |
|---|---|---|
| `origin/feat/s01-swarm-shared`、`s02-swarm-store`、`s03-swarm-commands`、`s04-swarm-tools`、`s05-swarm-bridge`、`s06-swarm-slash`、`s07-swarm-store`、`s09-swarm-graph`、`s11-swarm-i18n`、`s14-swarm-docs` | 19 passed / 4 skipped（drawer、wire、sidebar、toolCards 未合） | ①–④、⑤面板/图、⑥全部通过 |
| 再合并 `origin/feat/s08-swarm-panel`、`origin/feat/s10-swarm-wire`、S12 工作区未提交文件 | 22 passed / 1 skipped（sidebar） | ⑤ 抽屉/页面接线/工具卡片通过；`npx tsc --noEmit -p frontend/tsconfig.json` exit 0 |
| 合并全部已推送的 S01–S14（含 `origin/feat/s12-swarm-toolcards` 0fed4f7、`origin/feat/s13-swarm-sidebar` 21615c3） | **23 passed / 0 skipped / 0 failed**；frontend tsc exit 0 | 所有 11 组生效并通过（合并时 `frontend/src/features/swarm/README.md` 有一次 add/add 冲突，取 theirs 解决） |

- `S10` 的断言按实际实现修订：`RightPanel.tsx` 新增的是 `SwarmTab` 与 `right-panel-swarm-tab`（并非直接渲染 `SwarmPanel`/`SwarmGraph`），面板与关系图由 `SwarmDrawer.tsx` 懒加载渲染，故 `SwarmPanel`/`SwarmGraph` 改在 `SwarmDrawer.tsx` 上断言。
- `S13`（`feat/s13-swarm-sidebar` 21615c3）已推送并核对：`SessionRow` 的 `subagent` prop 与 `SessionWorkspaceTree` 的 `swarmAgents`/`useSwarmStore` 满足 S15 侧栏断言，侧栏嵌套分组无需修改即通过。

## 2. 手工验收前置条件

- 合并 S01–S14 后执行 `npm run typecheck`（shared/backend/frontend）与 `npx vitest run tests/s15-swarm-integration.test.ts`，要求全部通过且无跳过（coverage probe 除外）。
- 需要真实模型才能看到主代理工具调用；若只想验证界面，可用 OpenAI 兼容的本地 mock（`scripts/promo/mock-llm.mjs` 的 SSE + `tool_calls` 协议可作为参照）或设置里配置任意可用的模型供应商，并在模型上确认它支持函数/工具调用。
- 启动：`npm start`（Electron + 本地后端）或 `npm run dev`（浏览器 dev）。若用浏览器 dev，`/swarm` 的前端逻辑与后端命令相同。
- 验收前确认侧栏至少有一个可用工作区会话（`New session` 创建）。

## 3. 逐项人工验收步骤

### 3.1 输入 `/swarm` 任务

1. 在任意会话（或新建会话）的输入框（composer，`textarea` 位于 `data-testid="conversation-composer-area"` 内）中输入 `/sw`。
2. 期望：斜杠命令弹层出现 `/swarm`（标题 `Start swarm`，描述 `Start orchestration mode with multiple sub-agents. Accepts a message after the command.`）与 `/swarm-stop`（`Stop swarm`），`/swarm` 排在首位；按 Enter 选中后输入框保留 `/swarm ` 并可继续输入任务文本。
3. 输入完整命令并发送，例如 `/swarm 帮我重构 src/app.ts 并写测试`，或 ` /swarm 3 分析 src 下所有文件`（首位数字为建议子代理数量），或 `/swarm --name 调研 分析这些文件`。
4. 期望：该文本 **不会** 作为普通用户消息直接发给模型；前端调用 `swarm_start`（Network/WS 帧中可见 `method: "swarm_start"`），`swarmStore` 乐观插入并随后替换为服务端 swarm；对话页立即打开右侧 `SwarmDrawer`（`data-testid="swarm-drawer"`），标题为 `Swarm · N agents`。
5. 若后端返回错误：输入框下方出现错误提示（`composer-error` 或 swarm 相关提示），`swarmStore.error` 非空，界面不残留 `pending-swarm-*` 占位。

### 3.2 观察主代理调用 `spawn_subagent`

1. 在 3.1 启动后，主会话（root session）继续显示，主代理的 LLM 请求 tools 列表应包含 `spawn_subagent`、`send_agent_message`、`list_agents`、`wait_agent`、`cancel_agent`（后端日志或抓包可见；`tests/s04-swarm-tools.test.ts` 已用假模型断言）。
2. 观察主会话时间线：主代理回复中出现 swarm 工具卡片（`data-testid="swarm-tool-card"`，含 `data-swarm-variant="spawn"`、`swarm-tool-agent-name`、`swarm-tool-session-id`、`swarm-open-agent` 按钮）。标题显示 `Spawn agent` 并带子代理名。
3. 期望：每出现一次 `spawn_subagent`，右侧抽屉的 `swarm-agent-list` 就多一个 `swarm-agent-item-<agentId>` 项（`data-agent-depth` 按层级为 0/1/2…），状态徽标 `swarm-agent-status-<id>` 从 `Running` 变为 `Done`（或 `Error`）。
4. 侧栏 `session-workspace-tree` 中，子代理会话以嵌套行出现在父会话下方（`data-testid="quick-chat-session-row"` 行为子代理样式，带 sub-agent 徽标/状态点；若 S13 尚未合并则此项缺失，如实记录）。
5. 若主代理不主动调用工具：这是模型行为而非前端问题。换用支持工具调用且被明确指示“使用 spawn_subagent 并行派生子代理”的提示词，例如：`/swarm 请用 spawn_subagent 派生 2 个子代理分别调研 shared 与 backend，再用 list_agents 汇总结果`。

### 3.3 打开右栏查看子代理 chat

1. 右侧抽屉 `SwarmDrawer` 默认显示 `SwarmPanel`（`data-testid="swarm-panel"`）：左列 `swarm-agent-list`，右列/下方 `swarm-agent-chat`（宽屏双列，窄屏点击 agent 进入 chat）。
2. 点击任一 `swarm-agent-item-<id>` 或关系图节点 `swarm-graph-node-<id>`，或主会话工具卡片上的 `swarm-open-agent` 按钮。
3. 期望：`swarm-agent-chat` 切换到该子代理，副标题显示 `name · role · status`（`data-testid="swarm-agent-chat-subtitle"`）；消息列表 `swarm-agent-messages` 中每条消息带 `data-testid="swarm-agent-message"`，按 user/assistant/tool/system 区分展示；工具调用可折叠；新消息出现时自动滚动到底部。
4. 在 `swarm-agent-input` 输入文本并点击 `swarm-agent-send`（或按 Enter）：子代理 chat 立即追加该用户消息，并触发 `swarm_send`（WS 帧可见），目标子代理收到消息并继续运行/回复。
5. 在抽屉顶部的广播输入 `swarm-broadcast-input` 输入文本并点击 `swarm-broadcast-send`（或 Enter）：消息被标记为 `broadcast`，所有子代理都会收到。
6. 点击抽屉关闭按钮 `swarm-drawer-close` 或按 `Esc`：抽屉关闭，主会话内容不被破坏；右栏 `right-panel` 页签栏有 `right-panel-swarm-tab`（`Swarm`），点击可切换到 `swarm-tab`（含 `swarm-tab-graph` 关系图与面板）。
7. 空态：在没有活动 swarm 时打开 swarm 页签/抽屉，显示 `No swarm yet` 与 `Start a swarm with /swarm followed by a task.`。

### 3.4 关系图（SwarmGraph）

1. 在抽屉头部点击关系图折叠按钮 `swarm-drawer-graph-toggle`（或右栏 `swarm-tab-graph-toggle`）展开 `swarm-graph`。
2. 期望：SVG 中出现节点 `swarm-graph-node-<id>`（主代理 depth 0 在顶层/居中，子代理逐层排开，节点不重叠），父子之间有带箭头连线 `swarm-graph-edge-<from>-<to>`；当前选中 agent 到根的路径高亮。
3. 状态颜色：`running` 蓝、`done` 绿、`error` 红、`idle` 灰、`aborted` 橙；顶部 `swarm-graph-total` 显示节点总数；图例显示各状态计数。
4. 交互：点击节点会选中对应 agent（切换到其 chat）；`swarm-graph-zoom-in` / `swarm-graph-zoom-out` / `swarm-graph-reset` 可缩放与复位；鼠标滚轮缩放、拖拽平移。
5. 期望：派生 2–3 个子代理后，图中 1 个根节点 + 2–3 个子节点与对应边均正确，无重叠、无越界。

### 3.5 给子代理发消息

1. 选中一个正在 `Running` 的子代理，在 `swarm-agent-input` 输入补充指令并发送。
2. 期望：WS 发出 `swarm_send`，参数包含 `swarm_id`、`from_agent_id`（当前用户/父代理）、`to_agent_id`（目标子代理 id）、`content`；子代理 chat 立刻显示这条 user 消息；子代理事件回流后其回复作为 assistant 消息出现在同一 chat，且 `swarm-agent-status-<id>` 在运行与完成间正确切换。
3. 若目标子代理正在运行，消息应排队/注入而非丢弃；若目标已完成，应重新触发该子代理一次运行（以 S02 manager 行为为准，若实际不重启请如实记录）。
4. 广播消息：在 `swarm-broadcast-input` 发送，每个子代理 chat 都应出现该消息（或至少出现在目标列表）。
5. 用 `send_agent_message` 工具（主代理侧调用）给某子代理发消息时，主会话出现 `SwarmMessageToolCard`（`data-swarm-variant="message"`，含 from→to 路由与消息预览 `swarm-tool-message-preview`，`swarm-open-agent` 可跳转）。

### 3.6 `/swarm-stop` 停止

1. 在有运行中子代理的情况下，在 composer 输入 `/swarm-stop` 并发送（或在抽屉/面板点击 `Stop swarm` 按钮 `data-testid="swarm-stop"`，或右栏 swarm 页签的停止按钮）。
2. 期望：不发送普通消息；前端调用 `swarm_abort`（WS 帧可见），`swarm` 与所有 `running`/`idle` agent 状态变为 `aborted`；子代理会话的引擎运行被取消，不再产生新的 assistant 消息；`Stop swarm` 按钮变为禁用，状态徽标显示 `Aborted`。
3. 若当前没有活动 swarm 时输入 `/swarm-stop`：不报错、不发送消息，界面保持原状（或给出轻提示）。
4. 停止后再次输入新的 `/swarm …` 应能创建新的 swarm 并正常打开面板（旧 swarm 保留在 `swarm_list` 中，状态 `aborted`）。

### 3.7 失败与边界

- `/swarm` 后不带任务直接发送：输入框被清空或提示缺少任务，不创建空 swarm（以 S07 `startSwarm` 空 prompt reject 为准）。
- 后端不可用/命令失败：`swarmStore.error` 有值，乐观插入的 `pending-swarm-*` 被回滚，抽屉不显示幽灵 agent。
- 关闭抽屉后收到 `swarm_agent_event` 事件：侧栏/状态仍更新，重新打开抽屉可见最新消息。
- 多轮派生嵌套（父代理 → 子代理 → 孙代理）：`data-agent-depth` 递增，关系图正确连线，`buildSwarmGraph` 返回完整树。

## 4. 验证命令

```bash
# 跨模块集成契约（本任务）
npx vitest run tests/s15-swarm-integration.test.ts

# 前端类型检查
npx tsc --noEmit -p frontend/tsconfig.json

# 合并 S01–S14 后的补充验证
npx vitest run tests/s06-swarm-slash.test.ts tests/s07-swarm-store.test.ts tests/s08-swarm-panel.test.ts tests/s09-swarm-graph.test.ts tests/s10-swarm-wire.test.ts tests/s12-swarm-toolcards.test.ts tests/s13-swarm-sidebar.test.ts tests/s14-swarm-docs.test.ts tests/s04-swarm-tools.test.ts tests/s02-swarm-store.test.ts tests/s03-swarm-commands.test.ts tests/s05-swarm-bridge.test.ts tests/s17-swarm-e2e.test.ts tests/s19-swarm-regression.test.ts
```

## 5. 验收记录表（执行者填写）

| 项 | 操作 | 结果（通过/失败/未测） | 观察/截图 | 备注 |
|---|---|---|---|---|
| 3.1 `/swarm` 命令识别与启动 | | | | |
| 3.2 主代理调用 `spawn_subagent` 与子代理卡片 | | | | |
| 3.3 子代理 chat 展示与抽屉/右栏入口 | | | | |
| 3.4 关系图节点、连线、缩放与点击 | | | | |
| 3.5 给子代理发消息与广播 | | | | |
| 3.6 `/swarm-stop` 停止全部子代理 | | | | |
| 3.7 侧栏子代理嵌套与工具卡片跳转 | | | | |

未覆盖（如实）：本清单不包含自动化真实模型端到端（模型是否主动调用 `spawn_subagent` 取决于模型能力，`tests/s17-swarm-e2e.test.ts` 以假模型覆盖协议）；视觉截图由 S20 负责（`docs/qa/round19/capture-swarm.mjs`）。
