# Round 19 回归测试核对（S19）

基线：`feat/s19-swarm-regression` 指向 master `e6f4126`（2027-01-01），运行时间 2027-01-01 18:09 +0800。
本文件只记录 master 当前状态的 typecheck/测试结果与 `/swarm` 编排模式（S01–S20）的合并缺口，不改产品源码。

## 1. 环境说明

- 本 worktree 新建时没有 `node_modules`；以 junction 挂接主工作树 `D:/31702/github-copilot-opensoure/node_modules` 后运行，与源码无关。
- 未改动任何 `frontend/`、`backend/`、`shared/` 产品文件。

## 2. 命令与结果

| 命令 | 结果 |
|---|---|
| `npm run typecheck`（shared → backend → frontend） | 三包均 exit 0 |
| `npx vitest run tests/conversation-*.test.ts tests/slash-menu.test.ts tests/composer-menu*.test.ts tests/login-gate-flow.test.ts tests/round18-*.test.ts` | **24 files passed，367 tests passed，19 skipped**，exit 0 |
| `tests/s*.test.ts`（通配） | master 上尚无 `s*.test.ts`（只有 `slash-commands.test.ts`、`slash-menu.test.ts`、`sse-dev-proxy.test.ts`，不属本轮 S 系列）；S 系列测试均未合并 |
| `npx vitest run tests/s19-swarm-regression.test.ts` | 见 §4 |

## 3. `/swarm` 编排模式（S01–S20）在 master 的状态

初核时（18:09）master = `e6f4126`，20 个本地分支 `feat/s*-swarm-*` 全部指向 `e6f4126`、ahead=0。18:12 / 18:15 / 18:18 / 18:22 / 18:25 / 18:26 复核 `git ls-remote origin` 后，以下 15 个分支已 commit 并 push（均尚未合并进 master，master 上契约仍缺失）：

| 分支 | commit | 在 origin 上核对的契约 |
|---|---|---|
| feat/s01-swarm-shared | 4f6aaa8 | S01-commands（`SWARM_COMMANDS`、`SWARM_EVENTS`、`SWARM_TOOL_NAMES`、`buildSwarmGraph`）与 S01-export（`domain/swarm`）满足 |
| feat/s02-swarm-store | aeea785 | S02-store（`createSwarm`、`listSwarms`、`listAgents`、`appendMessage`、`listMessages`）与 S02-manager（`SwarmManager`、`startSwarm`、`spawnAgent`、`sendMessage`、`abortSwarm`）满足 |
| feat/s03-swarm-commands | a1ac43b | S03-commands（`backend/src/commands/swarm.ts` 含 `SWARM_COMMANDS`、`registerCommands`）满足；ahead=5，含 s01/s02 合并提交 |
| feat/s05-swarm-bridge | b08c40c | S05-bridge（`backend/src/swarm/bridge.ts` 含 `createSwarmBridge`、`attachToEngine`）满足 |
| feat/s06-swarm-slash | b33d5c5 | S06-slash-command（`/swarm`、`/swarm-stop`）、S06-parser（`parseSwarmCommand`、`isSwarmCommand`）、S06-composer-wire（`onSwarmCommand`）满足 |
| feat/s04-swarm-tools | 1d37d84 | S04-tool-names / S04-tool-specs / S04-tool-fallback：5 个工具名在 `swarmTools.ts`、`agent/tools.ts`、`toolsFallback.ts` 均存在 |
| feat/s07-swarm-store | 66410d1 | S07-store（`useSwarmStore`、`swarmActions`、`startSwarm`、`spawnAgent`、`handleServerEvent`）与 S07-api 满足 |
| feat/s08-swarm-panel | 900b5a0 | S08-panel（`SwarmPanel`、`swarm-panel`）、S08-agent-list（`swarm-agent-list`）、S08-agent-chat（`swarm-agent-chat`、`swarm-agent-input`、`swarm-agent-send`）满足 |
| feat/s09-swarm-graph | cd7bc15 | S09-graph（`SwarmGraph`、`swarm-graph`）与 S09-layout（`layoutSwarmGraph`）满足 |
| feat/s10-swarm-wire | 98e6b01 | S10-chat-wire（`ChatDetailPage.tsx` 含 `onSwarmCommand`、`SwarmDrawer`）、S10-drawer（`SwarmDrawer.tsx`）、S10-right-panel（`RightPanel.tsx` 含 `swarm`）满足 |
| feat/s11-swarm-i18n | 148c0f9 | S11-i18n（`Start swarm`、`Stop swarm`）满足 |
| feat/s12-swarm-toolcards | 0fed4f7 | S12-tool-cards（`SwarmTools.tsx` 含 `SwarmSpawnToolCard`、`swarm-tool-card`、`swarm-open-agent`）、S12-registry（`toolRegistry.tsx` 映射 `spawn_subagent`/`send_agent_message`/`list_agents`/`wait_agent`/`cancel_agent`）满足 |
| feat/s14-swarm-docs | 67d399d | S14-research-102 / S14-subsystem-102 / S14-domains-102 / S14-changelog 满足 |
| feat/s20-swarm-visual | 38ea504 | 无 S19 契约（仅新增 `docs/qa/round19/capture-swarm.mjs`、`report.json`、`screens/`） |
| feat/s18-swarm-mcp | dcac48f | S18-research-103（`docs/research/103-swarm-tools-mcp.md` 含 `spawn_subagent` 8 处、`tools/call` 2 处）与 S18-subsystem-103（`docs/subsystems/103-swarm-tools-mcp.md`）满足；仅新增文档与测试，未改产品源码 |

其余 4 个分支（s13、s15、s16、s17）在 origin 上仍为 `e6f4126`、无提交；部分 worktree 里有未提交文件。下表为对 master 当前状态的核对结果，合并后由 `tests/s19-swarm-regression.test.ts` 自动复验。

| 项 | 契约 | 归属 | master 状态 | 目标文件 |
|---|---|---|---|---|
| S01-commands | `SWARM_COMMANDS`、`SWARM_EVENTS`、`buildSwarmGraph`、`SWARM_TOOL_NAMES` | sw-shared | 待合并（分支 4f6aaa8 已满足） | `shared/src/domain/swarm.ts`（不在 master；在 feat/s01-swarm-shared） |
| S01-export | `shared/src/index.ts` 导出 `domain/swarm` | sw-shared | 待合并（分支 4f6aaa8 已满足） | `shared/src/index.ts` 无 `domain/swarm` |
| S02-store | swarm SQLite 存储 CRUD | sw-backend-store | 待合并（分支 aeea785 已满足） | `backend/src/swarm/store.ts`（不存在） |
| S02-manager | `SwarmManager` 生命周期 | sw-backend-store | 待合并（分支 aeea785 已满足） | `backend/src/swarm/manager.ts`（不存在） |
| S03-commands | `swarm_*` RPC 注册 | sw-backend-cmd | 待合并（分支 a1ac43b 已满足） | `backend/src/commands/swarm.ts`（不存在） |
| S04-tool-names | 5 个 swarm 工具执行器 | sw-backend-tools | 待合并（分支 1d37d84 已满足） | `backend/src/engine/swarmTools.ts`（不存在） |
| S04-tool-specs | 工具进 `TOOL_DEFINITIONS` | sw-backend-tools | 待合并（分支 1d37d84 已满足） | `backend/src/agent/tools.ts` 无 `spawn_subagent` 等 |
| S04-tool-fallback | 工具进 `FALLBACK_TOOL_DEFINITIONS` | sw-backend-tools | 待合并（分支 1d37d84 已满足） | `backend/src/engine/toolsFallback.ts` 无 swarm 工具名 |
| S05-bridge | 会话事件桥接到 swarm 消息 | sw-backend-hooks | 待合并（分支 b08c40c 已满足） | `backend/src/swarm/bridge.ts`（不存在） |
| S06-slash-command | `SLASH_COMMANDS` 含 `/swarm`、`/swarm-stop` | sw-slash | 待合并（分支 b33d5c5 已满足） | `frontend/src/features/composer/slashCommands.ts` 无 `/swarm` |
| S06-parser | `parseSwarmCommand`、`isSwarmCommand` | sw-slash | 待合并（分支 b33d5c5 已满足） | `frontend/src/features/swarm/slashSwarm.ts`（不存在） |
| S06-composer-wire | `MessageComposer` `onSwarmCommand` | sw-slash | 待合并（分支 b33d5c5 已满足） | `frontend/src/features/composer/MessageComposer.tsx` 无 `onSwarmCommand` |
| S07-store | `swarmStore` 与 actions | sw-frontend-store | 待合并（分支 66410d1 已满足） | `frontend/src/stores/swarmStore.ts`（不存在） |
| S07-api | 前端 swarm RPC 封装 | sw-frontend-store | 待合并（分支 66410d1 已满足） | `frontend/src/features/swarm/api.ts`（不存在） |
| S08-panel | `SwarmPanel` 与子代理列表/聊天 | sw-frontend-panel | 待合并（分支 900b5a0 已满足） | `frontend/src/features/swarm/SwarmPanel.tsx`（不存在） |
| S08-agent-list | 子代理列表 | sw-frontend-panel | 待合并（分支 900b5a0 已满足） | `frontend/src/features/swarm/SwarmAgentList.tsx`（不存在） |
| S08-agent-chat | 子代理 chat 视图 | sw-frontend-panel | 待合并（分支 900b5a0 已满足） | `frontend/src/features/swarm/SwarmAgentChat.tsx`（不存在） |
| S09-graph | `SwarmGraph` 关系图 | sw-frontend-graph | 待合并（分支 cd7bc15 已满足） | `frontend/src/features/swarm/SwarmGraph.tsx`（不存在） |
| S09-layout | `layoutSwarmGraph` 布局纯函数 | sw-frontend-graph | 待合并（分支 cd7bc15 已满足） | `frontend/src/features/swarm/swarmLayout.ts`（不存在） |
| S10-chat-wire | ChatDetailPage 接线与 `SwarmDrawer` | sw-frontend-wire | 待合并（分支 98e6b01 已满足） | `frontend/src/pages/ChatDetailPage.tsx` 无 `onSwarmCommand`/`SwarmDrawer` |
| S10-drawer | 右侧抽屉 | sw-frontend-wire | 待合并（分支 98e6b01 已满足） | `frontend/src/features/swarm/SwarmDrawer.tsx`（不存在） |
| S10-right-panel | RightPanel `swarm` tab | sw-frontend-wire | 待合并（分支 98e6b01 已满足） | `frontend/src/features/rightPanel/RightPanel.tsx` 无 `swarm` |
| S11-i18n | swarm 文案登记（Start swarm / Stop swarm 等） | sw-i18n | 待合并（分支 148c0f9 已满足） | `frontend/src/i18n/catalog.ts` 无 `Start swarm`/`Stop swarm` |
| S12-tool-cards | `SwarmTools` 工具卡片（`SwarmSpawnToolCard`、`swarm-tool-card`、`swarm-open-agent`） | sw-toolcards | 待合并（分支 0fed4f7 已满足） | `frontend/src/features/conversation/SwarmTools.tsx`（不存在） |
| S12-registry | 工具名映射到 swarm 卡片 | sw-toolcards | 待合并（分支 0fed4f7 已满足） | `frontend/src/features/conversation/toolRegistry.tsx` 无 `spawn_subagent` |
| S13-sidebar | 侧栏嵌套子代理会话 | sw-sidebar | 待合并 | `frontend/src/shell/SessionWorkspaceTree.tsx` 无 `sub-agent` |
| S14-research-102 | docs 102 设计文档 | sw-docs | 待合并（分支 67d399d 已满足） | `docs/research/102-swarm-orchestration.md`（不存在） |
| S14-subsystem-102 | docs 102 子系统登记 | sw-docs | 待合并（分支 67d399d 已满足） | `docs/subsystems/102-swarm-orchestration.md`（不存在） |
| S14-domains-102 | `DOMAINS` 加 102 | sw-docs | 待合并（分支 67d399d 已满足） | `tools/audit-coverage.mjs` 无 102/swarm-orchestration |
| S14-changelog | CHANGELOG 3.13.0 | sw-docs | 待合并（分支 67d399d 已满足） | `CHANGELOG.md` 顶部仍为 3.12.0 |
| S15-integration | 集成契约测试 | sw-integration | 待合并 | `tests/s15-swarm-integration.test.ts`（不存在） |
| S17-e2e | 后端端到端测试 | sw-backend-e2e | 待合并 | `tests/s17-swarm-e2e.test.ts`（不存在） |
| S18-research-103 | docs 103 MCP 工具说明 | sw-mcp | 待合并（分支 dcac48f 已满足） | `docs/research/103-swarm-tools-mcp.md`（不存在） |
| S18-subsystem-103 | docs 103 子系统登记 | sw-mcp | 待合并（分支 dcac48f 已满足） | `docs/subsystems/103-swarm-tools-mcp.md`（不存在） |
| S19-baseline-slash | master 基线：slash 目录导出 | master | 已满足 | `frontend/src/features/composer/slashCommands.ts` 含 `SLASH_COMMANDS`、`filterSlashCommands` |
| S19-baseline-tools | master 基线：工具定义导出 | master | 已满足 | `backend/src/agent/tools.ts` 含 `TOOL_DEFINITIONS`、`TOOL_SPECS` |

## 4. 新增 `tests/s19-swarm-regression.test.ts`

对 36 条契约逐项探测源码标记；未满足的契约要求 `docs/qa/round19/regression.md` 中存在 `| <id> |` 行且写明目标文件，已满足的契约（master 基线两条）直接验证标记存在。合并对应分支后，如果契约仍未满足而文档行缺失会失败；如果契约满足，则直接验证通过，无需改测试。

在文档写入后复跑：`npx vitest run tests/s19-swarm-regression.test.ts` → 5 passed（master 上 33 条 swarm 契约待合并，2 条基线契约满足）。

## 5. 结论与缺口

- 回归基线：master `e6f4126` 三包 typecheck 通过；24 个关键回归测试文件 / 367 条用例全绿，19 条 skipped（既有 skip，非本轮引入）。
- `/swarm` 编排模式 S01–S20 在 master 上**全部未合并**：初核时 20 个 `feat/s*-swarm-*` 分支都指向基线 `e6f4126`；18:12–18:26 复核 origin 已有 15 个分支 commit（s01 4f6aaa8、s02 aeea785、s03 a1ac43b、s04 1d37d84、s05 b08c40c、s06 b33d5c5、s07 66410d1、s08 900b5a0、s09 cd7bc15、s10 98e6b01、s11 148c0f9、s12 0fed4f7、s14 67d399d、s18 dcac48f、s20 38ea504），其余 s13/s15/s16/s17 仍无提交。合并任一分支后请复跑 `tests/s19-swarm-regression.test.ts` 与本文件 §2 的回归集合，并更新上表状态。
