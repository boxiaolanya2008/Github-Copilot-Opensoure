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

## 5. 合并态复验（master@8b5c685，含 W1/W2/W3/W5/W6/W7/W8/W9/W10/W11/W12/W13/W14/W15/W16/W17/W19；W4/W18 未合入）

在临时分支（master@8b5c685 + node_modules junction）执行，执行后删除临时分支，W20 工作分支仍为 `feat/sw6-w20@1341c4a`。

### 5.1 通过
- `npm run typecheck`（shared / backend / frontend）：通过。
- `npm run build`（frontend vite 构建）：通过（产物 4.24s，仅既有 >500 kB chunk 警告）。
- 后端子代理套件（master@135e1b1）：`tests/s02-swarm-store.test.ts` 18、`tests/s03-swarm-commands.test.ts` 27、`tests/s05-swarm-bridge.test.ts` 10、`tests/s17-swarm-e2e.test.ts` 4(1 skipped)、`tests/sw2-swarm-live.test.ts` 9、`tests/sw3-swarm-runtime.test.ts` 6 全通过。
- 输出顺序：`tests/round11-turn-message.test.ts` 7、`backend/test/conversation-events.test.ts` 8、`backend/test/streaming-tool-args.test.ts` 6、`tests/sw6-order-frontend.test.ts` 10、`tests/sw6-order-timeline.test.ts` 7 全通过（工具调用在最终文本之前，事件/持久化/Timeline 渲染一致）。
- 生产适配器 probe（临时测试，已删）：普通会话 `sess_plain_1` 经 `createSwarmToolExecutor(createSwarmToolManagerAdapter(new SwarmManager(...)))`：`spawn_subagent` ok（子会话 `parentSessionId=sess_plain_1`、`startRun` 触发）；`send_agent_message` 到 agentId / `'Researcher'` / `'main'` / `'all'` 均 ok；`list_agents` 含 Main + Researcher。`backend/src/swarm/bridge.ts` 142/151/516 的 `.bind(manager)` 已在 master 生效。
- rg 验收扫描（master@8b5c685）：
  - `frontend/src/features/swarm/` 仅剩 `README.md`、`api.ts`、`slashSwarm.ts`；已删组件无 import；`frontend/src` 中仅 `stores/swarmStore.ts` 的类型名 `SwarmGraph*`/`graphBySwarm` 与 `features/swarm/README.md` 文字提及（无用户可见 UI）。
  - `frontend/src/features/composer/slashCommands.ts` 无 `/swarm`、`/swarm-stop`。
  - `frontend/src/pages/ChatDetailPage.tsx` 无 `SwarmWorkbench` / `chat-swarm-toggle` / `onSwarmCommand`。
  - `frontend/src/features/rightPanel/RightPanel.tsx` 无 `SwarmTab` / `right-panel-swarm-tab`。
- `node tools/audit-coverage.mjs --write-index`：执行成功，`docs/INDEX.md` 无内容变更（仅工作副本 CRLF 提示），`R102/R103/R104` 均 complete。
- `git diff master -- frontend/src/styles/original`：空（未修改原版 CSS）。

### 5.2 中间态失败项（均已在最终 master 修复）
- `tests/s04-swarm-tools.test.ts:322` 旧断言 `'active swarm'` → W4 已改为 `'active session context'`（master 含 W4 `7be7752`），通过。
- `tests/sw4-swarm-errors.test.ts:186-188` 首段 `assistantMessageId` 断言 → W4 已改为取最后一段 assistant text，通过。
- `tests/s15-swarm-integration.test.ts` S15⑤ 旧工具标题 / S15⑥ 旧 102 文档 marker → W8 `72ad01f` 已更新为 W10 标题与 W16 子代理文档标记，通过（panel/drawer/graph 旧用例 skip）。
- 生产路径 `spawn_subagent`/`send_agent_message` 经适配器抛 `Cannot read properties of undefined (reading 'isLegacySwarm')` → W2 `7b81b4f` `.bind(manager)` 修复，通过。
- 子代理完成报告未送达父会话/父会话不唤醒（e2e 复现）→ 根因 `bridge.ts` 创建时解构 `deps.manager` 常量，`sessions.ts` 的 `get manager()` 在赋值前为 null；W2 `5e26598` 改为 lazy manager 取值修复，`tests/sw6-subagent-e2e.test.ts` 2/2 通过。
- `backend/src/commands/swarm.ts` `sendHandler` 对 `to_agent_id 'main'/'root'` 抛 `Agent not found: main` → W2 `2cb80c2` 放行别名，通过（工具层本已支持）。

## 6. 最终验收（master@afeb035，含 W1–W19 全部合并及 W4 回归用例 `82bf338`）

执行环境：worktree `feat/sw6-w20` 基于 `master@afeb035` 运行后已还原（`node_modules`/`frontend/node_modules` 为指向主仓库的 junction，被 `.gitignore` 忽略，不提交）。`master@afeb035` 已包含 `5e26598`（bridge `currentManager` 惰性读取）、`2cb80c2`（`swarm_send` main/root 别名）、`872cbfe`（W18 两份 e2e）、`72ad01f`（W8 s15 修正）与 `82bf338`（W4 新增 `tests/s05-swarm-bridge.test.ts` lazy manager 2 用例）。

### 6.1 类型与构建
- `npm run typecheck`（shared / backend / frontend）：通过（exit 0）。
- `npm run build`（frontend vite 构建）：通过（4.29s，仅有既有的 >500 kB chunk 体积警告）。

### 6.2 测试
- 全量 `npx vitest run`：**148 files / 148 passed；1962 tests / 1930 passed / 32 skipped / 0 failed**。
- `tests/s05-swarm-bridge.test.ts`（含 W4 新增 lazy manager 2 用例）：15 passed。
- `tests/sw6-subagent-e2e.test.ts` 2 passed、`tests/sw6-subagent-order-e2e.test.ts` 1 passed（合并后共 3 passed）。
- 定向验收套件（12 files，前一版运行于 519eb8f）：`sw6-subagent-e2e` 2、`sw6-subagent-order-e2e` 1、`sw6-order-frontend` 10、`sw6-order-timeline` 7、`round11-turn-message` 7、`conversation-components` 17(2 skipped)、`s12-swarm-toolcards` 21、`s06-swarm-slash` 8、`s15-swarm-integration` 23(10 skipped)、`s19-swarm-regression` 5、`s10-swarm-wire` 5、`sw5-ux` 6 → **12 files / 100 passed / 12 skipped / 0 failed**。
- 后端/输出顺序/i18n 套件（13 files，前一版运行于 519eb8f）：`backend/test/conversation-events`、`backend/test/streaming-tool-args`、`s04-swarm-tools`、`sw4-swarm-errors`、`s02-swarm-store`、`s03-swarm-commands`、`s05-swarm-bridge`、`s17-swarm-e2e`、`sw2-swarm-live`、`sw3-swarm-runtime`、`sw2-swarm-prompt`、`backend/test/system-prompt`、`s11-swarm-i18n` → **13 files / 183 passed / 1 skipped / 0 failed**（82bf338 合入后 s05 为 15 passed，全量 1930 passed 已含）。

### 6.3 关键验收（最终 master 实测）
- `rg -n "SwarmWorkbench|SwarmGraph|SwarmDrawer|SwarmPanel|SwarmAgentChat|SwarmArtifactPreview" frontend/src`：无 UI 组件/import 命中；仅剩 `frontend/src/stores/swarmStore.ts` 中类型名 `SwarmGraph*`/`graphBySwarm` 与 `frontend/src/features/swarm/README.md` 的说明文字（无用户可见界面）。
- `frontend/src/features/swarm/` 仅含 `README.md`、`api.ts`、`slashSwarm.ts`（已删 9 个编排 UI 文件）。
- `frontend/src/features/composer/slashCommands.ts`：无 `/swarm`、`/swarm-stop`。
- `frontend/src/pages/ChatDetailPage.tsx`：无 `SwarmWorkbench`、`chat-swarm-toggle`、`onSwarmCommand`；监听 `copilot:open-agent` → `navigate(\`/chats/${target}\`)`（由 `s10-swarm-wire`/`s15`/`sw5-ux` 断言）。
- `frontend/src/features/rightPanel/RightPanel.tsx`：无 `SwarmTab`、`right-panel-swarm-tab`。
- 普通会话（无 swarmId）自动子代理、主/子/兄弟/`'all'` 互发消息、`Agent <name> finished:` 报告唤醒父会话：由 `tests/sw6-subagent-e2e.test.ts`（真实 engine + fake LLM + 内存 db，普通用户消息 → spawn researcher/analyst → analyst→sibling、researcher→sibling+main 互发 → 两条完成报告进入父会话并唤醒）实测通过；无需 `swarm_start`，registry 无该命令。
- 子代理入口直达：`sw6-subagent-e2e` 第 2 条验证 `SwarmTools` 卡片 `data-testid="swarm-open-agent"`、`data-session-id`、`View sub-agent`、`OPEN_SWARM_AGENT_EVENT='copilot:open-agent'`、`ChatDetailPage` 跳转 `/chats/${target}`。
- 输出顺序：`tests/sw6-subagent-order-e2e.test.ts` + `round11-turn-message` + `backend/test/conversation-events` + `streaming-tool-args` + `sw6-order-frontend` + `sw6-order-timeline` 实测「工具前文本 → tool_call → 最终文本」（事件、持久化、Timeline 渲染一致）。
- 子代理完成报告/队列：bridge 对 manager 的 lazy 取值（W2 `5e26598`）修复后 e2e 全过。
- `node tools/audit-coverage.mjs --write-index`：成功，R102/R103/R104 均 `complete`，`docs/INDEX.md` 无实质内容变化（仅工作副本 CRLF 提示，已还原）。
- `git diff master -- frontend/src/styles/original`：空（原版 CSS 未改）。
- 必需文件存在：`LICENSE`、`README.md`、`README-ZH.md`、`AGENTS.md`、`CHANGELOG.md`；`README.md` 有 `## Sub-agents`、`README-ZH.md` 有 `## 子代理`、`CHANGELOG.md` 顶部有 `[3.14.0]`，`docs/research|subsystems/{102,103,104}` 已更新，`frontend/src/features/swarm/README.md` 已改写。

### 6.4 残余（非阻断，无用户可见影响）
- `frontend/src/stores/swarmStore.ts` 与 `frontend/src/features/swarm/api.ts` 内部仍保留 `SwarmGraph*`/`graphBySwarm`/`SWARM_COMMANDS.graph` 兼容类型；`slashSwarm.ts` 保留退役的恒 `null` 解析兼容导出；`shared/src/domain/swarm.ts` 与后端 `swarm_*` RPC 作为内部兼容保留。
- `docs/qa/round19/regression.md` 等历史 QA 记录中的旧 S10 marker 描述未同步（历史归档，非子系统文档）。
- 验收结论：**通过**。
