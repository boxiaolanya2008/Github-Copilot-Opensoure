# SW6 最终验收记录（W20）

范围：删除编排模式与流程图（Swarm 工作台/流程图/Swarm 专题界面、`/swarm` 手动命令），保留并强化子代理自动调用与代理间通话；子代理入口点击直达；输出顺序为工具调用在最终文本之前。验收在 W1–W19 合并进 `master` 之后执行，本文件逐轮追加结果。

## 1. 验证环境与基线（合并前，master @ 3d62824，worktree feat/sw6-w20）

- 依赖：worktree 无 `node_modules`，以目录 junction 指向主仓库 `node_modules` 与 `frontend/node_modules`（被 `.gitignore` 忽略，不提交）。
- 基线 `npm run typecheck`（shared / backend / frontend）：通过。
- 基线定向测试（合并前旧代码）：`tests/sw6-subagent-e2e.test.ts`、`tests/sw6-subagent-order-e2e.test.ts`、`tests/sw6-order-frontend.test.ts`、`tests/sw6-order-timeline.test.ts`、`tests/round11-turn-message.test.ts`、`tests/conversation-components.test.ts`、`tests/s12-swarm-toolcards.test.ts`、`tests/s06-swarm-slash.test.ts`、`tests/s15-swarm-integration.test.ts`、`tests/s19-swarm-regression.test.ts` —— 新增的 sw6 测试文件当时尚未合入（仅存在 6 个旧文件，79 passed / 2 skipped），属预期。
- 基线验收扫描（合并前旧代码，预期存在，合并后应全部清零）：
  - `frontend/src` 含 `SwarmWorkbench|SwarmGraph|SwarmDrawer|SwarmPanel|SwarmAgentChat|SwarmArtifactPreview` 的文件：`i18n/catalog.ts`、`pages/ChatDetailPage.tsx`、`stores/swarmStore.ts`、`features/rightPanel/RightPanel.tsx`、`features/swarm/{api.ts,SwarmAgentChat.tsx,SwarmArtifactPreview.tsx,SwarmDrawer.tsx,SwarmGraph.tsx,swarmLayout.ts,SwarmPanel.tsx,SwarmWorkbench.tsx}`。
  - `ChatDetailPage.tsx` 仍 import `SwarmWorkbench`、含 `chat-swarm-toggle`（L20、L559）。
  - `RightPanel.tsx` 仍 import `SwarmTab`、含 `right-panel-swarm-tab`（L24、L269）。
  - `slashCommands.ts` 基线不含 `/swarm` 字符串（旧实现由 `parseSwarmCommand` 处理，W12 已删除解析逻辑）。

## 2. 合并前只读审阅发现的 Worker 分支进展

- 已合并前已在各自分支提交：W3（93b3a1e，提示词/工具定义）、W6（事件归并分段）、W7（Timeline 渲染顺序）、W10（工具卡片直达）、W12（删除 `/swarm` 与 composer 接入）。
- 未提交：W1、W2、W4、W5、W8、W9、W11、W13–W19。W8/W9/W13/W11 未合并前，前端验收扫描项仍会命中旧代码。

## 3. 合并后待执行检查清单

### 3.1 类型与构建
- [ ] `npm run typecheck`（shared + backend + frontend）
- [ ] `npm run build`（frontend vite 构建）

### 3.2 测试
- [ ] 定向：`npx vitest run tests/sw6-subagent-e2e.test.ts tests/sw6-subagent-order-e2e.test.ts tests/sw6-order-frontend.test.ts tests/sw6-order-timeline.test.ts tests/round11-turn-message.test.ts tests/conversation-components.test.ts tests/s12-swarm-toolcards.test.ts tests/s06-swarm-slash.test.ts tests/s15-swarm-integration.test.ts tests/s19-swarm-regression.test.ts`
- [ ] 后端子代理套件：`npx vitest run tests/s02-swarm-store.test.ts tests/s03-swarm-commands.test.ts tests/s04-swarm-tools.test.ts tests/s05-swarm-bridge.test.ts tests/s17-swarm-e2e.test.ts tests/sw2-swarm-live.test.ts tests/sw3-swarm-runtime.test.ts tests/sw4-swarm-errors.test.ts tests/sw2-swarm-prompt.test.ts backend/test/system-prompt.test.ts`
- [ ] 其余相关：`tests/s07-swarm-store.test.ts`、`tests/s11-swarm-i18n.test.ts`、`tests/s13-swarm-sidebar.test.ts`、`tests/sw3-swarm-panel-graph.test.ts`、`tests/round17-session-menu.test.ts`、`tests/round18-session-menu-icons.test.ts`、`tests/r8-tool-stream-ingest.test.ts`、`tests/r9b-conversation-rows.test.ts`、`backend/test/conversation-events.test.ts`、`backend/test/streaming-tool-args.test.ts`
- [ ] 全量 `npm test`

### 3.3 关键验收（rg 扫描 + 行为测试）
- [ ] `rg -n "SwarmWorkbench|SwarmGraph|SwarmDrawer|SwarmPanel|SwarmAgentChat|SwarmArtifactPreview" frontend/src` 无结果（文件已删除且无 import 引用）
- [ ] `frontend/src/features/composer/slashCommands.ts` 无 `/swarm`、`/swarm-stop`
- [ ] `ChatDetailPage.tsx` 无 `SwarmWorkbench`、`chat-swarm-toggle`、`onSwarmCommand`
- [ ] `RightPanel.tsx` 无 `SwarmTab`、`right-panel-swarm-tab`
- [ ] 普通会话（无 swarmId）可直接 `spawn_subagent` 并自动运行（子会话带 `parentSessionId`）
- [ ] `send_agent_message` 主→子 / 子→主 / 子→兄弟 / `'all'` 可用
- [ ] 子代理入口点击跳转 `/chats/<childSessionId>`（工具卡片 `copilot:open-agent`、会话菜单 `copilot:swarm-open`、侧栏嵌套行）
- [ ] 输出顺序：engine 实时事件、持久化 `list_session_messages`、`ConversationTimeline` 渲染一致为「工具前文本 → tool_call → 最终文本」

### 3.4 文档一致性
- [ ] `node tools/audit-coverage.mjs --write-index` 后 `git diff` 仅含预期索引更新（或为空）
- [ ] `docs/subsystems/102-swarm-orchestration.md`、`103-swarm-tools-mcp.md`、`104-swarm-redesign.md` 与 `docs/INDEX.md`、`docs/COVERAGE.md` 描述与实际代码一致
- [ ] `README.md` / `README-ZH.md` / `CHANGELOG.md` 与 `frontend/src/features/swarm/README.md` 已更新
- [ ] 必需文件存在：`LICENSE`、`README.md`、`README-ZH.md`、`AGENTS.md`、`CHANGELOG.md`
- [ ] `frontend/src/styles/original/**` 未被修改（`git diff master --stat` 核对）

## 4. 合并中间态结果（W1/W2/W3/W6/W7/W8/W9/W10/W11/W12/W13/W14/W15/W17/W19 已合入，W4/W5/W16/W18 未合入）

### 4.1 已通过
- 后端子代理套件：`tests/s02-swarm-store.test.ts tests/s03-swarm-commands.test.ts tests/s04-swarm-tools.test.ts tests/s05-swarm-bridge.test.ts tests/s17-swarm-e2e.test.ts tests/sw2-swarm-live.test.ts tests/sw3-swarm-runtime.test.ts tests/sw4-swarm-errors.test.ts` → 8 files / 97 passed / 1 skipped（跳过项为 s17 内无浏览器用例）。注意这些用例均未经过 `createSwarmToolManagerAdapter` 生产路径。

### 4.2 阻断问题（待修，已报 board #168）
- **生产路径普通会话无法 `spawn_subagent`**：`backend/src/swarm/bridge.ts:136/141` 的 `const spawn = manager.spawnAgent as unknown as (...)` / `const send = manager.sendMessage as unknown as (...)` 丢失 `this`。用临时 probe 复现：`createSwarmToolExecutor(createSwarmToolManagerAdapter(swarmManager)).execute('spawn_subagent', { name: 'Researcher', prompt: '...' }, { sessionId: 'sess_plain_1' })` 返回 `{ ok: false, error: "Cannot read properties of undefined (reading 'isLegacySwarm')" }`，且子代理未启动（`started=[]`）。该适配器是 `backend/src/commands/sessions.ts:606` 挂载的全局子代理工具处理器的唯一生产路径，直接影响「普通用户消息自动派生子代理」。修复：`manager.spawnAgent.bind(manager)` / `manager.sendMessage.bind(manager)`（或直接 `manager.spawnAgent(...)`）。probe 文件已删除，修复后需在最终验收重跑同一用例；建议 W4 在 s04/s05 增加 adapter 路径回归用例。
- 待合入：W4（s04 旧断言 `'active swarm'` 已由 W2 改新文案，需 W4 同步测试）、W5（后端输出顺序，决定 round11 与 sw6-order 后端/前端端到端是否通过）、W16（README/README-ZH/CHANGELOG/102/103/56 与 audit-coverage DOMAINS 102）、W18（sw6-subagent-e2e / sw6-subagent-order-e2e 新测试）。

### 4.3 合并中间态遗留（W19 审计 §4）
- W11 内部死代码：`swarmStore.ts` 的 `SwarmGraph*/graphBySwarm/buildGraphFromAgents/rebuildGraphs`、`api.ts` 的 `SWARM_COMMANDS.graph`、`slashSwarm.ts` 类型仍含 `'/swarm'`（无用户可见）。
- 可选：内部错误文案 `'Swarm tool failed'` / `'no swarm manager'` 未统一为子代理语义。
