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

核对时 master = `e6f4126`。`git branch --list 'feat/s*-swarm-*'` 的 20 个分支全部指向 `e6f4126`（`git rev-list --count master..branch` 均为 0），没有提交；部分 worker 的 worktree 里有未提交的工作文件（s01/s02/s04/s05/s06/s07/s08/s09/s11/s14 有 untracked/modified 文件），但都还没有 commit/push，也没有合并到 master。因此 master 上 `/swarm` 相关契约全部缺失。

| 项 | 契约 | 归属 | master 状态 | 目标文件 |
|---|---|---|---|---|
| S01-commands | `SWARM_COMMANDS`、`SWARM_EVENTS`、`buildSwarmGraph`、`SWARM_TOOL_NAMES` | sw-shared | 待合并 | `shared/src/domain/swarm.ts`（不存在） |
| S01-export | `shared/src/index.ts` 导出 `domain/swarm` | sw-shared | 待合并 | `shared/src/index.ts` 无 `domain/swarm` |
| S02-store | swarm SQLite 存储 CRUD | sw-backend-store | 待合并 | `backend/src/swarm/store.ts`（不存在） |
| S02-manager | `SwarmManager` 生命周期 | sw-backend-store | 待合并 | `backend/src/swarm/manager.ts`（不存在） |
| S03-commands | `swarm_*` RPC 注册 | sw-backend-cmd | 待合并 | `backend/src/commands/swarm.ts`（不存在） |
| S04-tool-names | 5 个 swarm 工具执行器 | sw-backend-tools | 待合并 | `backend/src/engine/swarmTools.ts`（不存在） |
| S04-tool-specs | 工具进 `TOOL_DEFINITIONS` | sw-backend-tools | 待合并 | `backend/src/agent/tools.ts` 无 `spawn_subagent` 等 |
| S04-tool-fallback | 工具进 `FALLBACK_TOOL_DEFINITIONS` | sw-backend-tools | 待合并 | `backend/src/engine/toolsFallback.ts` 无 swarm 工具名 |
| S05-bridge | 会话事件桥接到 swarm 消息 | sw-backend-hooks | 待合并 | `backend/src/swarm/bridge.ts`（不存在） |
| S06-slash-command | `SLASH_COMMANDS` 含 `/swarm`、`/swarm-stop` | sw-slash | 待合并 | `frontend/src/features/composer/slashCommands.ts` 无 `/swarm` |
| S06-parser | `parseSwarmCommand`、`isSwarmCommand` | sw-slash | 待合并 | `frontend/src/features/swarm/slashSwarm.ts`（不存在） |
| S06-composer-wire | `MessageComposer` `onSwarmCommand` | sw-slash | 待合并 | `frontend/src/features/composer/MessageComposer.tsx` 无 `onSwarmCommand` |
| S07-store | `swarmStore` 与 actions | sw-frontend-store | 待合并 | `frontend/src/stores/swarmStore.ts`（不存在） |
| S07-api | 前端 swarm RPC 封装 | sw-frontend-store | 待合并 | `frontend/src/features/swarm/api.ts`（不存在） |
| S08-panel | `SwarmPanel` 与子代理列表/聊天 | sw-frontend-panel | 待合并 | `frontend/src/features/swarm/SwarmPanel.tsx`（不存在） |
| S08-agent-list | 子代理列表 | sw-frontend-panel | 待合并 | `frontend/src/features/swarm/SwarmAgentList.tsx`（不存在） |
| S08-agent-chat | 子代理 chat 视图 | sw-frontend-panel | 待合并 | `frontend/src/features/swarm/SwarmAgentChat.tsx`（不存在） |
| S09-graph | `SwarmGraph` 关系图 | sw-frontend-graph | 待合并 | `frontend/src/features/swarm/SwarmGraph.tsx`（不存在） |
| S09-layout | `layoutSwarmGraph` 布局纯函数 | sw-frontend-graph | 待合并 | `frontend/src/features/swarm/swarmLayout.ts`（不存在） |
| S10-chat-wire | ChatDetailPage 接线与 `SwarmDrawer` | sw-frontend-wire | 待合并 | `frontend/src/pages/ChatDetailPage.tsx` 无 `onSwarmCommand`/`SwarmDrawer` |
| S10-drawer | 右侧抽屉 | sw-frontend-wire | 待合并 | `frontend/src/features/swarm/SwarmDrawer.tsx`（不存在） |
| S10-right-panel | RightPanel `swarm` tab | sw-frontend-wire | 待合并 | `frontend/src/features/rightPanel/RightPanel.tsx` 无 `swarm` |
| S11-i18n | swarm 文案登记（Start swarm / Stop swarm 等） | sw-i18n | 待合并 | `frontend/src/i18n/catalog.ts` 无 `Start swarm`/`Stop swarm` |
| S12-tool-cards | `SwarmTools` 工具卡片 | sw-toolcards | 待合并 | `frontend/src/features/conversation/SwarmTools.tsx`（不存在） |
| S12-registry | 工具名映射到 swarm 卡片 | sw-toolcards | 待合并 | `frontend/src/features/conversation/toolRegistry.tsx` 无 `spawn_subagent` |
| S13-sidebar | 侧栏嵌套子代理会话 | sw-sidebar | 待合并 | `frontend/src/shell/SessionWorkspaceTree.tsx` 无 `sub-agent` |
| S14-research-102 | docs 102 设计文档 | sw-docs | 待合并 | `docs/research/102-swarm-orchestration.md`（不存在） |
| S14-subsystem-102 | docs 102 子系统登记 | sw-docs | 待合并 | `docs/subsystems/102-swarm-orchestration.md`（不存在） |
| S14-domains-102 | `DOMAINS` 加 102 | sw-docs | 待合并 | `tools/audit-coverage.mjs` 无 102/swarm-orchestration |
| S14-changelog | CHANGELOG 3.13.0 | sw-docs | 待合并 | `CHANGELOG.md` 顶部仍为 3.12.0 |
| S15-integration | 集成契约测试 | sw-integration | 待合并 | `tests/s15-swarm-integration.test.ts`（不存在） |
| S17-e2e | 后端端到端测试 | sw-backend-e2e | 待合并 | `tests/s17-swarm-e2e.test.ts`（不存在） |
| S18-research-103 | docs 103 MCP 工具说明 | sw-mcp | 待合并 | `docs/research/103-swarm-tools-mcp.md`（不存在） |
| S19-baseline-slash | master 基线：slash 目录导出 | master | 已满足 | `frontend/src/features/composer/slashCommands.ts` 含 `SLASH_COMMANDS`、`filterSlashCommands` |
| S19-baseline-tools | master 基线：工具定义导出 | master | 已满足 | `backend/src/agent/tools.ts` 含 `TOOL_DEFINITIONS`、`TOOL_SPECS` |

## 4. 新增 `tests/s19-swarm-regression.test.ts`

对 35 条契约逐项探测源码标记；未满足的契约要求 `docs/qa/round19/regression.md` 中存在 `| <id> |` 行且写明目标文件，已满足的契约（master 基线两条）直接验证标记存在。合并对应分支后，如果契约仍未满足而文档行缺失会失败；如果契约满足，则直接验证通过，无需改测试。

在文档写入后复跑：`npx vitest run tests/s19-swarm-regression.test.ts` → 5 passed（master 上 33 条 swarm 契约待合并，2 条基线契约满足）。

## 5. 结论与缺口

- 回归基线：master `e6f4126` 三包 typecheck 通过；24 个关键回归测试文件 / 367 条用例全绿，19 条 skipped（既有 skip，非本轮引入）。
- `/swarm` 编排模式 S01–S20 在 master 上**全部未合并**：20 个 `feat/s*-swarm-*` 分支都指向基线 `e6f4126`，没有任何提交；部分分支的 worktree 有未提交工作文件。合并任一分支后请复跑 `tests/s19-swarm-regression.test.ts` 与本文件 §2 的回归集合，并更新上表状态。
