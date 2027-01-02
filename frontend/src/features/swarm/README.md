# features/swarm

`/swarm` 多子代理编排模式的前端模块（工作台 / 子代理列表 / 子代理 chat / 关系图 / 产物预览 / 抽屉 / 解析 / API 与 store），
后端与登记见 `docs/research/102-swarm-orchestration.md` 与 `docs/subsystems/102-swarm-orchestration.md`。

## 文件

| 文件 | 说明 |
|---|---|
| `slashSwarm.ts` | 纯函数 `parseSwarmCommand(text)` → `{ command: '/swarm' \| '/swarm-stop' \| null, prompt, name?, count? }`（首个 token 为数字时作为建议子代理数量）；`isSwarmCommand(text)`。`MessageComposer` 对这类输入调用 `onSwarmCommand(parsed)`，否则回退 `onSubmitCommand` / `onSend`。测试：`tests/s06-swarm-slash.test.ts`。 |
| `api.ts` | 前端 RPC 封装（`wsInvoke`）：`SWARM_COMMANDS`、`SWARM_EVENTS`，以及 `Swarm` / `SwarmAgent` / `SwarmMessage` / `SwarmGraph` 类型与 start / spawn / send / list / get / graph / abort / deleteAgent 调用。后端命令名见 `shared/src/domain/swarm.ts`。测试：`tests/s07-swarm-store.test.ts`。 |
| `SwarmWorkbench.tsx` | swarm 会话主界面（SW4）：顶部导航栏 `swarm-navbar` 切 `swarm-nav-chat`（Chat）与 `swarm-nav-graph`（Flow graph）；左侧概览 `swarm-overview-sidebar`（`SwarmPanel` 状态计数 + `SwarmAgentList` + Stop swarm，无 Broadcast 输入）；右侧为对话/选中 agent 结果视图；Flow graph 页签全宽 `SwarmGraph`（`swarm-graph-view`）；页面只保留唯一 `MessageComposer` 对主会话说话，不再渲染独立 `SwarmDrawer` 抽屉。测试：`tests/sw4-workbench.test.ts`。 |
| `SwarmArtifactPreview.tsx` | 选中 Done 子代理的 HTML 产物预览：从子代理会话的工具消息里找出写入的 `.html` 文件，`swarm-artifact-preview` / `swarm-artifact-frame`（iframe `srcDoc`）/ `swarm-artifact-empty` / `swarm-artifact-reload`。测试：`tests/sw4-artifact.test.ts`。 |
| `SwarmAgentList.tsx` | 子代理列表：`buildSwarmAgentTree` 按 `parentAgentId` 生成嵌套树，状态徽标（`SWARM_STATUS_LABELS` / `SWARM_STATUS_TONES`），`swarm-agent-list`、`swarm-agent-item-<id>`，点击调 `onSelect(agentId)`；agent 失败且 `lastMessage` 非空时显示 `swarm-agent-error` 错误原因。测试：`tests/s08-swarm-panel.test.ts`、`tests/sw4-swarm-errors.test.ts`。 |
| `SwarmAgentStrip.tsx` | 横向 agent 条（`swarm-agent-strip`）：渲染在对话页 `conversation-composer-area` 内、`MessageComposer` 正上方；每项 `swarm-agent-item-<id>` 显示名字、状态色点（`swarm-agent-status-dot-<id>`）与状态文字，当前选中项 `aria-selected="true"` 高亮，横向可滚动；点击调用 `onSelect(agentId)`；`SwarmAgentStripHost` 从 `swarmStore` 读取所属 swarm 的 agents 并调用 `swarmActions.selectAgent`。旧布局保留，新工作台改由 `SwarmWorkbench` 左侧概览承载列表。测试：`tests/s08-swarm-panel.test.ts`。 |
| `SwarmAgentChat.tsx` | 选中子代理的聊天视图：标题（name · role · status、返回按钮 `swarm-agent-back` / `swarm-agent-chat-back-to-main`）、消息列表（`swarm-agent-messages`、`swarm-agent-message`）、底部输入框向该子代理发消息、失败时 `swarm-agent-error`；`swarm-agent-chat`。测试：`tests/s08-swarm-panel.test.ts`、`tests/sw4-swarm-errors.test.ts`。 |
| `SwarmPanel.tsx` | 只展示 swarm 概览与控制，不渲染 agent 聊天或列表：header（标题 / 状态 / 数量、`swarm-stop`）+ 状态计数 `swarm-panel-summary`（running / done / error / idle / aborted）+ 可选内嵌 `SwarmGraph`（仅当传入 `graph` prop 时渲染 `swarm-panel-graph`，点击节点调 `onSelectAgent`）；空态提示 `/swarm`。SW4 起移除 broadcast 控件（不再有 `swarm-broadcast-input` / `swarm-broadcast-send` 与 `onBroadcast` 表单）。测试：`tests/s08-swarm-panel.test.ts`、`tests/sw3-swarm-panel-graph.test.ts`。 |
| `swarmLayout.ts` | 纯函数 `layoutSwarmGraph(graph, { width, height })`：按 `parentAgentId` 推导深度分层，root 置顶居中，子代理逐层向下均分；输出 `nodes: [{ id, x, y, level }]` 与 `edges: [{ from, to, x1, y1, x2, y2 }]`，支持 1–30 节点，节点框 160×56 不重叠；`collectActiveSwarmPath` 回溯 active 代理到 root 的高亮路径。 |
| `SwarmGraph.tsx` | SVG 关系图：节点卡片（名字 / role / 状态色点与边框：running 蓝、done 绿、error 红、idle 灰、aborted 橙）与带箭头父→子连线，高亮 active 路径，wheel 缩放 / 指针拖动平移 / `+ − Reset` 按钮，点击节点 `onSelectAgent(id)`；`swarm-graph`、`swarm-graph-node-<id>`、`swarm-graph-edge-<from>-<to>`。输入契约与 `api.ts` 的 `SwarmGraph` 一致。测试：`tests/s09-swarm-graph.test.ts`。 |
| `SwarmDrawer.tsx` | 旧的右侧可关闭抽屉组件（`swarm-drawer`、`swarm-drawer-graph`、`swarm-drawer-hint`，Esc 关闭）与 `SwarmPanelHost`（概览 + 停止，无广播），以及导出 `SwarmTab`（右侧面板 `swarm` 页签，独立全宽流程图 `swarm-tab-graph` + 状态统计，点击节点 `swarmActions.selectAgent`）。SW4 起 `ChatDetailPage` 的 swarm 会话改为 `SwarmWorkbench` 布局，不再渲染 `SwarmDrawer` 抽屉，仅保留 `SwarmTab` 给右侧面板。测试：`tests/s10-swarm-wire.test.ts`、`tests/sw3-swarm-panel-graph.test.ts`。 |

## 相关模块（不在本目录）

- `frontend/src/stores/swarmStore.ts`：`useSwarmStore`、`swarmStore`、`swarmActions`（`loadSwarms`、`startSwarm`、`spawnAgent`、`sendMessage`、`selectAgent`、`refreshSwarm`、`abortSwarm`）、`handleServerEvent`、`initSwarmStore`、选择器 `selectSwarmAgents` / `selectAgentMessages`。测试：`tests/s07-swarm-store.test.ts`。
- `frontend/src/features/conversation/SwarmTools.tsx`：主时间线里的 `spawn_subagent` / `send_agent_message` / `list_agents` / `wait_agent` / `cancel_agent` 工具卡片（`swarm-tool-card`、`swarm-tool-agent-name`、`swarm-open-agent` 点击打开子代理），经 `toolRegistry.tsx` 注册、`toolTitles.ts` 提供标题。测试：`tests/s12-swarm-toolcards.test.ts`。
- `frontend/src/shell/SessionWorkspaceTree.tsx`、`frontend/src/features/chats/SessionRow.tsx`（`subagent` 徽标 prop）、`SessionContextMenu.tsx`（`View in swarm`）：侧栏子代理会话嵌套显示并跳转 `/chats/:sessionId`。测试：`tests/s13-swarm-sidebar.test.ts`。
- `frontend/src/features/composer/slashCommands.ts` / `MessageComposer.tsx`：`/swarm`（Start swarm）与 `/swarm-stop` 斜杠目录项及 `onSwarmCommand` 回调。
- `frontend/src/features/rightPanel/RightPanel.tsx`、`frontend/src/pages/ChatDetailPage.tsx`：`swarm` 页签与 swarm 入口；swarm 会话在 `ChatDetailPage` 中使用 `SwarmWorkbench` 工作台布局（顶部导航 Chat / Flow graph、左侧概览、右侧对话/结果视图），不再渲染 `SwarmDrawer` 抽屉，页面保留唯一 `MessageComposer` 对主会话说话。

## 测试

```bash
npx vitest run tests/s06-swarm-slash.test.ts tests/s07-swarm-store.test.ts tests/s08-swarm-panel.test.ts \
  tests/s09-swarm-graph.test.ts tests/s10-swarm-wire.test.ts tests/s12-swarm-toolcards.test.ts tests/s13-swarm-sidebar.test.ts \
  tests/sw4-workbench.test.ts tests/sw4-artifact.test.ts tests/sw4-swarm-errors.test.ts
```
