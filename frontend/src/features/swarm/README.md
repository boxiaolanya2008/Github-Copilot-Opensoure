# features/swarm

子代理（sub-agent）功能的前端数据层：RPC 封装、命令解析兼容层与模块说明。
子代理由主代理在普通会话中自动调用（无需手动开启编排模式），不再有编排工作台、流程图、抽屉或右侧 Swarm 页签等界面。
后端与登记见 `docs/research/102-swarm-orchestration.md` 与 `docs/subsystems/102-swarm-orchestration.md`。

## 文件

| 文件 | 说明 |
|---|---|
| `api.ts` | 前端 RPC 封装（`wsInvoke`）：`SWARM_COMMANDS`、`SWARM_EVENTS`，以及 `Swarm` / `SwarmAgent` / `SwarmAgentRecord` / `SwarmMessage` 类型与 `startSwarm` / `spawnAgent` / `sendAgentMessage` / `listSwarms` / `getSwarm` / `abortSwarm` / `deleteAgent` 调用；已去除 `SwarmGraph` 与 `getSwarmGraph`，`startSwarm` 仅作内部兼容、UI 不调用。后端命令名见 `shared/src/domain/swarm.ts`。测试：`tests/s07-swarm-store.test.ts`。 |
| `slashSwarm.ts` | 已退役的 `/swarm`、`/swarm-stop` 解析兼容导出：`parseSwarmCommand(text)` 恒返回 `{ command: null, prompt: text.trim() }`，`isSwarmCommand(text)` 恒 `false`；输入框不接入手动编排命令，普通消息自动触发子代理。测试：`tests/s06-swarm-slash.test.ts`。 |

## 已删除的编排 UI（SW6）

本目录原有的编排工作台、流程图、抽屉、状态面板、子代理聊天/列表/横条、HTML 产物预览与流程图布局文件已全部删除：
不再有编排工作台、流程图、抽屉、右侧 Swarm 页签或产物预览。`/swarm`、`/swarm-stop` 斜杠命令与
`onSwarmCommand` 同期移除。

## 相关模块（不在本目录）

- `frontend/src/stores/swarmStore.ts`：`useSwarmStore`、`swarmStore`、`swarmActions`（`loadSwarms`、`startSwarm`、`spawnAgent`、`sendMessage`、`selectAgent`、`refreshSwarm`、`abortSwarm`）、`handleServerEvent`、`initSwarmStore`、选择器 `selectSwarmAgents` / `selectAgentMessages`；语义为子代理状态，事件归并 `swarm_updated` / `swarm_agent_event` / `swarm_message` / `swarm_agent_message`。测试：`tests/s07-swarm-store.test.ts`。
- `frontend/src/features/conversation/SwarmTools.tsx`：主时间线里的 `spawn_subagent` / `send_agent_message` / `list_agents` / `wait_agent` / `cancel_agent` 子代理工具卡片（`swarm-tool-card`、`swarm-tool-agent-name`、`swarm-open-agent`），点击 `View sub-agent` 或目标名派发 `copilot:open-agent`（`{ agentId, sessionId? }`）直达对应子代理会话；经 `toolRegistry.tsx` 注册、`toolTitles.ts` 提供标题（`Spawn sub-agent`、`Send message to sub-agent`、`List sub-agents`、`Wait for sub-agent`、`Cancel sub-agent`）。测试：`tests/s12-swarm-toolcards.test.ts`。
- `frontend/src/shell/SessionWorkspaceTree.tsx`、`frontend/src/features/chats/SessionRow.tsx`（`subagent` 徽标 prop）、`SessionContextMenu.tsx`（`Open sub-agent`，`session-menu-open-subagent`）：侧栏子代理会话嵌套显示并跳转 `/chats/:sessionId`。测试：`tests/s13-swarm-sidebar.test.ts`。
- `frontend/src/pages/ChatDetailPage.tsx`：监听 `copilot:open-agent` 与 `copilot:swarm-open`，解析子代理 `sessionId` 后 `navigate('/chats/<sessionId>')` 打开普通聊天页；页面始终为普通对话页，标题栏只留 Run 图标与 `RightPanelToggle`。

## 测试

```bash
npx vitest run tests/s06-swarm-slash.test.ts tests/s07-swarm-store.test.ts tests/s10-swarm-wire.test.ts \
  tests/s12-swarm-toolcards.test.ts tests/s13-swarm-sidebar.test.ts
```
