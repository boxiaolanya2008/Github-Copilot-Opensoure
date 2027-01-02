# features/swarm

子代理（sub-agent）功能的前端数据层：RPC 封装、命令解析兼容层与模块说明。
子代理由主代理在普通会话中自动调用（无需手动开启编排模式），不再有编排工作台、流程图、抽屉或右侧 Swarm 页签等界面。
后端与登记见 `docs/research/102-swarm-orchestration.md` 与 `docs/subsystems/102-swarm-orchestration.md`。

## 文件

| 文件 | 说明 |
|---|---|
| `api.ts` | 前端 RPC 封装（`wsInvoke`）：`SWARM_COMMANDS`、`SWARM_EVENTS`，以及 `Swarm` / `SwarmAgent` / `SwarmMessage` / `SwarmGraph` 类型与 start / spawn / send / list / get / graph / abort / deleteAgent 调用。后端命令名见 `shared/src/domain/swarm.ts`。测试：`tests/s07-swarm-store.test.ts`。 |
| `slashSwarm.ts` | `/swarm`、`/swarm-stop` 命令解析（`parseSwarmCommand` / `isSwarmCommand`）兼容层；输入框已不接入手动编排命令，普通消息自动触发子代理。测试：`tests/s06-swarm-slash.test.ts`。 |

## 相关模块（不在本目录）

- `frontend/src/stores/swarmStore.ts`：`useSwarmStore`、`swarmStore`、`swarmActions`（`loadSwarms`、`startSwarm`、`spawnAgent`、`sendMessage`、`selectAgent`、`refreshSwarm`、`abortSwarm`）、`handleServerEvent`、`initSwarmStore`、选择器 `selectSwarmAgents` / `selectAgentMessages`。测试：`tests/s07-swarm-store.test.ts`。
- `frontend/src/features/conversation/SwarmTools.tsx`：主时间线里的 `spawn_subagent` / `send_agent_message` / `list_agents` / `wait_agent` / `cancel_agent` 工具卡片，点击入口派发 `copilot:open-agent` 事件直达对应子代理会话；经 `toolRegistry.tsx` 注册、`toolTitles.ts` 提供标题。测试：`tests/s12-swarm-toolcards.test.ts`。
- `frontend/src/shell/SessionWorkspaceTree.tsx`、`frontend/src/features/chats/SessionRow.tsx`（`subagent` 徽标 prop）、`SessionContextMenu.tsx`（打开子代理）：侧栏子代理会话嵌套显示并跳转 `/chats/:sessionId`。测试：`tests/s13-swarm-sidebar.test.ts`。
- `frontend/src/pages/ChatDetailPage.tsx`：监听子代理入口事件，跳转到对应子代理会话的普通聊天页。

## 测试

```bash
npx vitest run tests/s06-swarm-slash.test.ts tests/s07-swarm-store.test.ts tests/s12-swarm-toolcards.test.ts tests/s13-swarm-sidebar.test.ts
```
