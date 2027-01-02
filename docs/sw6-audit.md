# SW6 审计报告 — 删除编排模式/流程图，保留子代理自动调用与通话

> 编写：W19（w19-cleanup，只读审计）。基线：`master@3d62824`；已合入的 worker 分支快照：`master@1f4ac62`（W1/W2/W3/W6/W7/W8/W9/W10/W11/W12/W13/W14 已合入；W4/W5/W15/W16/W17/W18/W20 未合入）。
> 本文件记录逐项状态、残留位置与 W20 最终验证命令。所有「已修」均以对应分支 commit 与合并后 master 文件内容核对为准。

## 1. 扫描命令与基线

基线扫描（master@3d62824）：

```bash
rg -n "/swarm|SwarmWorkbench|SwarmGraph|SwarmDrawer|SwarmPanel|SwarmAgentChat|SwarmArtifactPreview|Flow graph|Stop swarm|Start swarm|right-panel-swarm-tab|View in swarm|chat-swarm-toggle|onSwarmCommand" \
  frontend/src backend/src shared/src tests docs README* CHANGELOG.md \
  --glob '!docs/qa/**' --glob '!docs/research/**' --glob '!docs/subsystems/**'
```

基线命中：369 行 / 40 文件（前端 20 文件、测试 22 文件、文档 4 文件、后端/共享 6 文件）。二次扫描（`master@1f4ac62`，仅源码与测试目录）见 §2。

## 2. 逐项状态

### 2.1 前端源码（用户可见编排/流程图/工作台入口）

| 位置（基线 master） | 问题 | 负责 | 状态 |
|---|---|---|---|
| `frontend/src/features/swarm/SwarmWorkbench.tsx`、`SwarmGraph.tsx`、`SwarmDrawer.tsx`、`SwarmPanel.tsx`、`SwarmAgentChat.tsx`、`SwarmAgentList.tsx`、`SwarmAgentStrip.tsx`、`SwarmArtifactPreview.tsx`、`swarmLayout.ts` | 编排工作台 / Flow graph / 抽屉 / 产物预览整套 UI | W13 | **已修**（44a363a，PR #651；master 仅剩 `README.md`、`api.ts`、`slashSwarm.ts`） |
| `frontend/src/pages/ChatDetailPage.tsx:20/150/323/559-575/736/771-772` | 挂载 `SwarmWorkbench`、`chat-swarm-toggle` 顶部按钮切 Chat/Flow graph、`onSwarmCommand` | W8 | **已修**（d529292 + 8ccf30e；现为普通会话页，监听 `copilot:open-agent`/`copilot:swarm-open` 后 `navigate('/chats/<childSessionId>')` 直达子代理） |
| `frontend/src/features/rightPanel/RightPanel.tsx:24/269` | 右侧面板 `SwarmTab` 与 `data-testid="right-panel-swarm-tab"`（Agent graph 全宽流程图） | W9 | **已修**（a94e33b / 10f19bd） |
| `frontend/src/features/chats/SessionContextMenu.tsx:643` | `View in swarm` 菜单项 | W9 | **已修**：改为 `Open sub-agent`（`session-menu-open-subagent`），点击直达子代理会话或派发 `copilot:open-agent` |
| `frontend/src/shell/SessionWorkspaceTree.tsx:404-406` | 点击子代理会话行调用 `swarmActions.selectAgent` 打开工作台 | W9 | **已修**：直接 `navigate('/chats/<sessionId>')`；子代理嵌套按 `parentSessionId` 兜底 |
| `frontend/src/features/composer/slashCommands.ts:64-65` | `/swarm`、`/swarm-stop` 斜杠命令项（Start/Stop swarm） | W12 | **已修**（02b6377；71 条命令，`/fleet` 后直接 `/init`） |
| `frontend/src/features/composer/MessageComposer.tsx:284/332/472-478` | `onSwarmCommand` 回调和手动编排提交分支 | W12 | **已修**（02b6377） |
| `frontend/src/features/conversation/SwarmTools.tsx`、`toolTitles.ts` | 工具卡片可见文案 `Swarm ...` / `/swarm` 提示 | W10 | **已修**（34c2fe8）：Spawn sub-agent / Send message to sub-agent / List sub-agents / Wait for sub-agent / Cancel sub-agent；点击 `View sub-agent` 派发 `copilot:open-agent` 带 `{agentId, sessionId?}` |
| `frontend/src/i18n/catalog.ts:1642-1693`（及 en/zh-CN overlay） | `swarm` 分组 30 个编排/工作台/流程图/画布文案 | W14 | **已修**（8ef59a7，PR #655）：仅保留 21 个子代理 key；`catalogSources.swarm` 改为 `["features/swarm/**", "features/conversation/**"]` |
| `frontend/src/features/swarm/api.ts` `SWARM_COMMANDS.graph` / `getSwarmGraph` / `SwarmGraph*` | 前端流程图 RPC 与类型 | W11 | **部分残留**：`getSwarmGraph` 与 `SwarmGraph*` 类型已删；但 `SWARM_COMMANDS.graph: 'swarm_graph'` 键仍在 `api.ts:11`（RPC 名称兼容），无调用方 |
| `frontend/src/stores/swarmStore.ts:22-45/186/290` | `SwarmGraphNode/Edge/SwarmGraph` 类型、`graphBySwarm` 状态与 `buildGraphFromAgents`/`rebuildGraphs`（由 agents 派生，无 UI 消费；仅 `tests/s13-swarm-sidebar.test.ts` 作为 state 夹具使用） | W11 | **部分残留（内部死代码）**：不再调用 `swarm_graph`，但类型/字段/派生函数仍在。风险低（无用户可见），建议 W11 或 W20 清理后同步 `tests/s13-swarm-sidebar.test.ts` 的 `graphBySwarm: {}` 夹具 |
| `frontend/src/features/swarm/slashSwarm.ts` | `/swarm`、`/swarm-stop` 解析器 | W11 | **已退役但仍保留文件**：`parseSwarmCommand` 恒返回 `{command:null}`、`isSwarmCommand` 恒 `false`；`SwarmCommandName` 类型仍含 `'/swarm' \| '/swarm-stop'`。无源码消费者，仅 4 个测试与 README 引用；可删（删除时同步 tests/s06、s14、s15、s19） |
| `frontend/src/features/swarm/README.md` | 文档 | W13/W16 | **已重写但过期**：仍写 `api.ts` 含 `SwarmGraph` 类型与 `graph` 调用、`slashSwarm.ts`「/swarm、/swarm-stop 命令解析」。与 W11 结果不一致，需 W16 或 W20 同步 |

前端源码中已无 `SwarmWorkbench|SwarmGraph|SwarmDrawer|SwarmPanel|SwarmAgentChat|SwarmArtifactPreview|Flow graph|Stop swarm|Start swarm|right-panel-swarm-tab|View in swarm|chat-swarm-toggle|onSwarmCommand|/swarm` 用户可见引用（`master@1f4ac62` 复核，除上表内部残留）。

### 2.2 后端 / 共享契约

| 位置 | 问题 | 负责 | 状态 |
|---|---|---|---|
| `backend/src/engine/swarmTools.ts:204-240/251-272`（基线） | `spawn_subagent` 无 swarmId 时报「start one with /swarm first」；`send_agent_message` 无 swarmId 报「Cannot resolve which swarm agent」 | W2 | **已修**（853be88，PR #663，已合入 master@e4eb177）：无 swarmScope 时由 `context.sessionId` 解析父会话作用域；`spawn_subagent`/`send_agent_message`/`list_agents`/`wait_agent`/`cancel_agent` 在普通会话可用；错误文案改为 `needs an active session context: call it from a conversation session.` |
| `backend/src/commands/sessions.ts:570-590`（基线） | `swarmScope` 仅按 `findAgentBySession` 返回，普通会话返回 `undefined` → engine 不注入主代理提示词 | W2 | **已修**（853be88）：普通无 `parentSessionId` 会话返回 `{ swarmId: sessionId, parentAgentId: null, swarmRole: 'main' }`；子代理会话返回 `subagent` 角色 |
| `backend/src/swarm/bridge.ts` | 子代理完成报告进入父会话并唤醒 | W2（依赖 W1） | **已修**（853be88 + 774b258）：completed/failed/aborted 标记状态并广播；`Agent <name> finished: <summary>` 经 manager `sendMessage(..., {kind:'system'})` 投递父会话，父空闲 `startRun` 唤醒、运行中排队；子会话补 `parentSessionId/subagentName/subagentRole` |
| `backend/src/swarm/manager.ts`（基线第 89-140/465-468 行 `buildSwarmGraph`/`graph`） | SwarmRecord 强依赖、编排器语义 | W1 | **已修**（774b258，PR #667，已合入 master@1f4ac62）：普通会话 id 作分组键、`ensureRootAgent`；`sendMessage` 支持 id/name/sessionId/`main`/`root`/`all`/`null`；`graph()` / `buildSwarmGraph` 保留为兼容导出（UI 不调用） |
| `shared/src/domain/swarm.ts:88-104/190-195/313-334` | `SwarmGraph*` 类型、`buildSwarmGraph` | W1 | **保留兼容**（774b258 明确保留 `SWARM_COMMANDS` 9 键、`buildSwarmGraph`、`SWARM_TOOL_NAMES` 5 工具名）。非用户可见 |
| `backend/src/commands/swarm.ts:4/7/366-368/428` | `swarm_graph` RPC 与 `graphHandler` | W2/W1 | **保留兼容**（W1 保留 9 键，W2 的 `swarm_spawn`/`swarm_send` 支持 `session_id` 分组，`swarm_start` 仅内部兼容）；UI 不调用 |
| `shared/src/domain/prompts.ts`（基线第 227-252 行） | 旧「Swarm Orchestration」提示词，要求先 `/swarm` | W3 | **已修**（93b3a1e，PR #643）：`SWARM_MAIN_PROMPT`/`SWARM_SUBAGENT_PROMPT` 改为子代理自动委派（默认 1-3 个、仅独立任务、详细 prompt：目标/约束/期望输出/文件路径/注意点；`send_agent_message` 支持 id/name/`main`/`root`/`all` 双向互发） |
| `backend/src/agent/tools.ts:188/723`、`backend/src/engine/swarmTools.ts:207/505` | 残留英文 `Swarm tool failed`、`no swarm manager` 字串（仅内部错误文本，LLM/日志可见，非 UI） | W2/W3 | **低风险残留**，可选统一为 "Sub-agent ..."；不影响验收 |

### 2.3 测试

| 文件 | 状态 |
|---|---|
| `tests/s02/s03/s04/s05/s17/sw2-swarm-live/sw3-swarm-runtime/sw4-swarm-errors` | W4 负责（未合入；s04 旧断言 `'active swarm'` 需 W4 更新为 `'needs an active session context'`，board #146） |
| `tests/s06-swarm-slash.test.ts`、`slash-commands.test.ts`、`slash-menu.test.ts` | **已修**（W12，02b6377），否定断言，无 `/swarm` |
| `tests/s07-swarm-store.test.ts`、`s08-swarm-panel.test.ts`、`s09-swarm-graph.test.ts`（删）、`sw2-swarm-prompt.test.ts`、`sw3-agent-switch`（删）、`sw3-swarm-graph`（删）、`sw4-artifact`（删）、`sw4-workbench`（删）、`s14/s18` | W15 负责（分支 feat/sw6-w15 提交 2f4c733，**未合入 master**）。注意：W15 分支基于旧 master，合入前需 rebase/合并，否则会误删 W8/W6/W7 新增的 `sw5-ux.test.ts`、`sw6-order-frontend.test.ts`、`sw6-order-timeline.test.ts` |
| `tests/s10-swarm-wire.test.ts`、`s15-swarm-integration.test.ts`、`s19-swarm-regression.test.ts`、`sw5-ux.test.ts` | **已修**（W8，d529292 + b4fdf26 + 8ccf30e；master 中为否定断言/直达断言，5 文件 4 已通过） |
| `tests/s11-swarm-i18n.test.ts` | **已修**（W14，8ef59a7；29 passed） |
| `tests/s12-swarm-toolcards.test.ts` | **已修**（W10，34c2fe8；21 passed） |
| `tests/s13-swarm-sidebar.test.ts`、`sw3-swarm-panel-graph.test.ts` | **已修**（W9，a94e33b；s13 仅 `graphBySwarm: {}` 状态夹具残留） |
| `tests/round11-turn-message.test.ts` | W5 负责（分段顺序断言，未合入） |
| `tests/sw6-subagent-e2e.test.ts`、`tests/sw6-subagent-order-e2e.test.ts` | W18 负责（未合入） |
| `tests/sw6-order-frontend.test.ts`、`tests/sw6-order-timeline.test.ts` | **已修**（W6 f562642 / W7 ef8b409，已合入） |

### 2.4 文档（W16，未合入）

| 位置 | 残留 | 状态 |
|---|---|---|
| `README.md:135/139-140`、`README-ZH.md:130-135` | 仍写 `/swarm` 启动编排与 `SwarmWorkbench`/`Flow graph`/`Stop swarm`；需改为 `## Sub-agents` / `## 子代理` | **待 W16** |
| `CHANGELOG.md:5-19`（3.13.0 及顶部） | 顶部未加 3.14.0；历史 3.13.0 记录保留（历史记录可接受），需新增 3.14.0 说明删除编排/流程图、自动子代理、互发、直达、工具调用在文本前 | **待 W16** |
| `docs/research/102-swarm-orchestration.md`（25 行命中）、`docs/subsystems/102-swarm-orchestration.md`（26 行） | 整篇描述工作台/流程图/`/swarm`/`SwarmPanel`/`SwarmDrawer` | **待 W16** |
| `docs/subsystems/103-swarm-tools-mcp.md:1`、`docs/research/103-swarm-tools-mcp.md:2` | 旧 UI/`/swarm` 要求 | **待 W16** |
| `docs/subsystems/56-slash-commands.md:9/11/31` | 仍写 73 条命令含 `/swarm`、`onSwarmCommand`、`slashSwarm.ts` 解析 | **待 W16**（W14 #132 已点名） |
| `docs/subsystems/104-swarm-redesign.md`、`docs/research/104-swarm-redesign.md` | master 不存在（未建）；W16 brief 提到若存在则改写，无需新增 | 无需处理 |
| `docs/ISSUES.md`、`docs/PR.md` | 历史记录中的旧 PR/issue 文本 | 历史记录可接受 |
| `docs/qa/round19/**` | 旧截图/报告含工作台和 `/swarm` 菜单 | 历史 QA 证据，不属清理范围（W8 建议同步 `docs/qa/round19/regression.md` S10 行，可选） |

## 3. 行为路径检查（对应用户验收）

| 验收点 | 代码路径（master@1f4ac62） | 结论 |
|---|---|---|
| 普通会话自动启用子代理工具，无需 `/swarm` | `backend/src/commands/sessions.ts` swarmScope 对普通无父会话返回 `main`；`setSwarmToolHandler(createSwarmToolExecutor(...))` 全局挂载；`backend/src/engine/swarmTools.ts` `resolveCaller`/`resolveGroupId` 用 `context.sessionId` 作组 | 已修（W2 853be88 + W1 774b258）；待 W4/W18 测试确认 |
| 普通消息自动派生子代理、主代理传详细指令 | `shared/src/domain/prompts.ts` `SWARM_MAIN_PROMPT`（默认 1-3 个、详细 prompt 必须含目标/约束/期望输出/文件路径/注意点）；`backend/src/agent/tools.ts` + `toolsFallback.ts` 描述同步 | 已修（W3 93b3a1e） |
| 代理间直接通话（主↔子、子↔兄弟、'all'） | `backend/src/swarm/manager.ts` `sendMessage` 支持 agentId/name/sessionId/`main`/`root`/`all`/`null`；`swarmTools.ts` `send_agent_message` 接受 `agent_id`/`agentId`/`to_agent_id`/`name`/`to`/`session_id`/`all` | 已修（W1 774b258 + W2 853be88）；W2 board #151 实测通过 |
| 子代理完成报告进入父会话 | `backend/src/swarm/bridge.ts` 投递 `Agent <name> finished: <summary>`，父空闲 `startRun` 唤醒、运行中排队 | 已修（W1/W2） |
| 子代理入口点击直达 | 工具卡片 `SwarmTools.tsx` `View sub-agent` → `copilot:open-agent` `{agentId, sessionId?}`；`ChatDetailPage.tsx` 解析 sessionId（store 回查 `swarmActions.loadSwarms()`）→ `navigate('/chats/<childSessionId>')`；侧栏树嵌套行直接 navigate；右键 `Open sub-agent` | 已修（W10 34c2fe8 + W8 d529292 + W9 a94e33b）；事件名 `copilot:open-agent` 三处一致 |
| 工具调用排在文本回复之前 | 后端 W5（未合入：`backend/src/engine/index.ts` 分段 `roundText`/`ASSISTANT_SEGMENT_SEPARATOR`）；前端 W6 已合入 `chatEvents.ts` `::seg:N` 分段与 `conversationApi.ts` 归一；W7 已合入 `ConversationTimeline.tsx` 稳定顺序、streaming 仅最后一段；W6/W7 测试 `tests/sw6-order-frontend.test.ts`/`tests/sw6-order-timeline.test.ts` 在 master 存在 | 前端已修；**后端 W5 未合入，master 上 `engine/index.ts` 仍是单条累积（`ASSISTANT_SEGMENT_SEPARATOR = '\n\n'` 仅为分段文本，不拆 messageId）**，需 W5 合入后复验 |
| 界面沿用现有主题，未改 `styles/original/**` | `git diff 3d62824..master -- frontend/src/styles/original` 空；W8/W9/W10/W12/W13/W14 分支 diff 该目录均为空；改动组件无新增硬编码颜色（仅已有布局 inline style） | 通过（W17 待合入后再核对 `ToolCardShell.tsx`） |

## 4. 风险与建议

1. **W5 后端输出顺序尚未合入**：master 上仅前端 W6/W7 就位；W5 合入后需同时复跑 `tests/round11-turn-message.test.ts`、`tests/sw6-order-frontend.test.ts`、`tests/sw6-order-timeline.test.ts`、`backend/test/conversation-events.test.ts`、`backend/test/streaming-tool-args.test.ts`，并确认 W6 的分段协议（新 messageId 或同 id 累积全文前缀锚定）与 W5 实现一致（board #94 已约定）。
2. **W15 测试分支基于旧 master**：`feat/sw6-w15`（2f4c733）diff 会删除 `tests/sw5-ux.test.ts`、`tests/sw6-order-frontend.test.ts`、`tests/sw6-order-timeline.test.ts`；合并前必须 rebase 到最新 master 并保留这些文件，否则会回退已合入验证。
3. **W11 残留内部死代码**：`swarmStore.ts` 的 `SwarmGraph*`/`graphBySwarm`/`buildGraphFromAgents`/`rebuildGraphs`、`api.ts` 的 `SWARM_COMMANDS.graph` 键、`slashSwarm.ts` 的 `/swarm` 兼容类型；无用户可见影响，但属「死代码」。如果要严格「rg 清零」，需 W11（或 W20 授权后）删除并同步 `tests/s13-swarm-sidebar.test.ts` 夹具、`tests/s07-swarm-store.test.ts`（如需）、`features/swarm/README.md`（W16 同步）。
4. **文档尚未更新**（W16）：README/README-ZH/CHANGELOG/102/103/56 仍描述编排工作台；`docs/qa/round19` 为历史证据。
5. **内部错误文案**：`backend/src/agent/tools.ts:723` `'Swarm tool failed'`、`swarmTools.ts:207/505` `'no swarm manager'` —— 非用户界面，可选统一。
6. **gh 可用性**：本 worktree 中 `gh auth status` 正常；若后续 TLS 不可用按 AGENTS.md 记录本地 commit。
7. **阻断（W20 #168，W19 #175 复核确认）**：master@1d98ec7 的 `backend/src/swarm/bridge.ts:136/141` 仍为 `const spawn = manager.spawnAgent as unknown as (...)` / `const send = manager.sendMessage as unknown as (...)`，丢失 `this`；`deliverViaManager` 的 flexible 分支（约 516 行）同样丢 `this`。生产路径 `createSwarmToolExecutor(createSwarmToolManagerAdapter(swarmManager))` 下普通会话 `spawn_subagent` 报 `Cannot read properties of undefined (reading 'isLegacySwarm')`。W2 已在 `origin/feat/sw6-w2@7b81b4f` 用 `.bind(manager)` 修复（含 516 行）但未合入 master（`git merge-base --is-ancestor 7b81b4f master` 为假）。处置：合并 feat/sw6-w2（PR #663）或 hotfix 该 3 处 `.bind(manager)`；修后由 W20 用 adapter 路径 probe 复验，W4 在 s04/s05 补 adapter 回归用例。
8. **合并中间态（master@1d98ec7）核验**：W5（`e755f0b`，后端分段输出顺序）与 W18 的 `tests/sw6-subagent-e2e.test.ts`/`tests/sw6-subagent-order-e2e.test.ts` 尚未合入（W15 的 3 个新测试文件亦未在 master）；W4 未合入（`tests/s04-swarm-tools.test.ts:322` 旧断言 `'active swarm'` 待改为 `'active session context'`；`tests/sw4-swarm-errors.test.ts:186-188` 需按 W5 分段消息改断言，见 board #172）。全部合入后由 W20 按 §5 复跑。
9. **W2/W5 合入后复核（master@135e1b1，对应 W20 #180）**：`8b317eb`（W2 7b81b4f）已合入，`backend/src/swarm/bridge.ts:142/151/516` 三处 `.bind(manager)` 就位，adapter 路径阻断解除（W20 probe：普通会话 `spawn_subagent` ok、`send_agent_message 'all'` ok、`list_agents` 含 Main+子代理）；`a3e57eb`（W5 e755f0b）已合入，W20 验证顺序套件 round11 7 + backend conversation-events 8 + streaming-tool-args 6 + sw6-order-frontend 10 + sw6-order-timeline 7 全通过。仍待处理：(a) `backend/src/commands/swarm.ts:361-367` `sendHandler` 对 `to_agent_id: 'main'/'root'` 仍抛 `Agent not found: main`（`manager.sendMessage` 已支持别名，handler 需放行；board #174，W2 files_owned 或 hotfix）；(b) tests/s04-swarm-tools.test.ts:322 `'active swarm'` 与 tests/sw4-swarm-errors.test.ts:186-188 首段 `assistantMessageId` 断言（W4 更新）；(c) W16 分支与 W13 的 `features/swarm/README.md` 合并冲突（保留 api.ts/swarmStore.ts/SwarmTools.tsx）；(d) W4/W16/W18 尚未合入 master（origin/master 仍是 3d62824，本地 master@135e1b1）。
10. **W16 合入后复核（master@8b5c685，对应 W20 #184）**：W16（460cd4d）已合入，README `## Sub-agents` / README-ZH `## 子代理`、CHANGELOG 3.14.0、102/103/104 文档与 INDEX/COVERAGE 已更新，`features/swarm/README.md` 冲突已解；文档类残留（§2.4）关闭。仍待合入：W4（含 `tests/s04-swarm-tools.test.ts:322` `'active swarm'` → `'needs an active session context'`、`tests/sw4-swarm-errors.test.ts:186-188` 改为取最后一条 assistant text 段）、W18（`tests/sw6-subagent-e2e.test.ts`、`tests/sw6-subagent-order-e2e.test.ts` 未提交）；W2 的 `swarm_send` RPC 别名修复 `2cb80c2`（#174）不在 master，仅 RPC 兼容路径，不在用户验收路径（工具层 `'main'` 已验证通过），可择机合入。W20 生产适配器 probe 在 master@135e1b1 通过。
11. **W4 合入后复核（master@e7c801c，对应 W20 #190）**：W4 已合入，`tests/s04-swarm-tools.test.ts:322` 已改为 `'active session context'`，`tests/sw4-swarm-errors.test.ts:186-193` 已改为取最后一段 assistant text 断言 `'Final summary.'`（§4 第 9 条 b 关闭）。仍待：`tests/s15-swarm-integration.test.ts:386` S15⑤ 仍断言旧工具标题 `['Spawn agent','Send message to agent','List agents','Wait for agent','Cancel agent']`（W10 实际为 `Spawn sub-agent`/`Send message to sub-agent`/`List sub-agents`/`Wait for sub-agent`/`Cancel sub-agent`）；`tests/s15-swarm-integration.test.ts:396-400` S15⑥ 仍要求 102 文档含 `SwarmPanel`/`SwarmGraph`/`/swarm`（W16 已改写为子代理文档，需改断言为 5 工具名或去除旧 marker）。两项属 `tests/s15-swarm-integration.test.ts`（W8 files_owned），需 @w8-chat-page 或协调者 hotfix。W18 的 `tests/sw6-subagent-e2e.test.ts`/`tests/sw6-subagent-order-e2e.test.ts` 仍未提交；W2 `2cb80c2`（swarm_send RPC 别名）未入 master（非用户验收路径）。
12. **s15 断言修正已在 W8 分支（board #197 / 96d56b9）**：`tests/s15-swarm-integration.test.ts:386` 已改为 `['Spawn sub-agent','Send message to sub-agent','List sub-agents','Wait for sub-agent','Cancel sub-agent']`，:396-400 改为 research `['SWARM_COMMANDS','spawn_subagent','子代理']` / subsystem `['swarm','SWARM_COMMANDS','spawn_subagent']`；与 W10 `toolTitles.ts`、W16 102 文档均匹配。仅待协调者合并 `feat/sw6-w8@96d56b9`（PR #657），无需 hotfix；合入后 W18 的 `tests/sw6-subagent-*.test.ts` 为最后一项。

## 5. 给 W20 的最终验证命令清单

```bash
# 0) 在合并后的 master 仓库执行
git fetch origin && git status --short

# 1) 类型检查与构建
npm run typecheck
npm run build

# 2) 残留扫描（预期：仅剩兼容契约/内部死代码与历史文档；用户可见路径为空）
rg -n "/swarm|SwarmWorkbench|SwarmGraph|SwarmDrawer|SwarmPanel|SwarmAgentChat|SwarmArtifactPreview|Flow graph|Stop swarm|Start swarm|right-panel-swarm-tab|View in swarm|chat-swarm-toggle|onSwarmCommand" \
  frontend/src backend/src shared/src tests README* CHANGELOG.md docs/subsystems docs/research \
  --glob '!docs/qa/**'
rg -n "SwarmWorkbench|SwarmGraph|SwarmDrawer|SwarmPanel|SwarmAgentChat|SwarmArtifactPreview|swarmLayout" frontend/src
rg -n "'/swarm'|\"/swarm\"|/swarm-stop" frontend/src/features/composer frontend/src/pages frontend/src/features/chats
rg -n "chat-swarm-toggle|right-panel-swarm-tab|View in swarm|Flow graph|Stop swarm|Start swarm|onSwarmCommand|SwarmWorkbench" frontend/src
rg -n "SwarmWorkbench|SwarmGraph|SwarmDrawer|SwarmPanel|SwarmAgentChat|SwarmArtifactPreview" tests
rg -ni "swarm" README.md README-ZH.md CHANGELOG.md | head -40   # 历史 3.13.0 条目除外

# 3) 定向测试（前端与顺序）
npx vitest run tests/s06-swarm-slash.test.ts tests/s07-swarm-store.test.ts tests/s08-swarm-panel.test.ts \
  tests/s10-swarm-wire.test.ts tests/s11-swarm-i18n.test.ts tests/s12-swarm-toolcards.test.ts \
  tests/s13-swarm-sidebar.test.ts tests/s14-swarm-docs.test.ts tests/s15-swarm-integration.test.ts \
  tests/s18-swarm-mcp-docs.test.ts tests/s19-swarm-regression.test.ts tests/sw2-swarm-prompt.test.ts \
  tests/sw3-swarm-panel-graph.test.ts tests/sw5-ux.test.ts tests/slash-commands.test.ts tests/slash-menu.test.ts
npx vitest run tests/sw6-order-frontend.test.ts tests/sw6-order-timeline.test.ts tests/r8-tool-stream-ingest.test.ts \
  tests/conversation-components.test.ts tests/r9b-conversation-rows.test.ts tests/conversation-css.test.ts

# 4) 后端子代理套件 + 顺序
npx vitest run tests/s02-swarm-store.test.ts tests/s03-swarm-commands.test.ts tests/s04-swarm-tools.test.ts \
  tests/s05-swarm-bridge.test.ts tests/s17-swarm-e2e.test.ts tests/sw2-swarm-live.test.ts \
  tests/sw3-swarm-runtime.test.ts tests/sw4-swarm-errors.test.ts
npx vitest run tests/round11-turn-message.test.ts backend/test/conversation-events.test.ts \
  backend/test/streaming-tool-args.test.ts backend/test/system-prompt.test.ts

# 5) 端到端（W18）
npx vitest run tests/sw6-subagent-e2e.test.ts tests/sw6-subagent-order-e2e.test.ts

# 6) 全量
npm test

# 7) 文档与主题
node tools/audit-coverage.mjs --write-index && git diff --stat docs/INDEX.md docs/COVERAGE.md
git diff 3d62824..HEAD -- frontend/src/styles/original   # 预期为空

# 8) 行为核对点
# - 普通会话（无 parentSessionId，无 /swarm）发送消息 → 主模型可直接调用 spawn_subagent；无需 swarm_start
# - 子代理会话记录 parentSessionId/subagentName/subagentRole，并嵌套显示在父会话下
# - send_agent_message：主→子、子→主('main')、子→兄弟(name/id)、'all'
# - 子代理完成后父会话收到 system 消息 `Agent <name> finished: ...`
# - 点击工具卡片 View sub-agent / 侧栏子代理行 / 右键 Open sub-agent → 跳转 /chats/<childSessionId>
# - 同一轮「文本 → 工具调用 → 文本」：实时、重放、持久化与 ConversationTimeline 渲染顺序一致（工具在最终文本之前）
```
