# Round 19 `/swarm` 编排模式评审报告（S16）

评审人：`sw-review`（分支 `feat/s16-swarm-review`，只读产品源码；未修改 `frontend/`、`backend/`、`shared/` 任何文件）
评审时间：2027-01-01（18:05–19:00 +0800）
评审对象：S01–S20（`/swarm` 多子代理编排模式）已合并到 `origin/master` 的实现（master `b9b4691` 及其后各分支最新修复提交；本评审分支已合并 master 与 s02 ac5a836 / s03 ea25cad / s04 8ca18e5 / s05 1740416 / s07 ed90dee / s12 b1017d8 / s13 87707a2）。

## 1. 用户需求与验收口径

用户需求：通过 `/swarm`（游戏目录，即斜杠命令）+ 后面的用户消息启动编排模式，主代理通过工具/MCP 风格调用与给每个子代理发消息，用户可查看每个子代理 chat 界面和关系图等（参考 Claude Code fleet/swarm 模式）。

> 注：需求中的「游戏目录」按 `/swarm` 斜杠命令目录（slash command directory）理解，S06 实现了 `SLASH_COMMANDS` 中的 `/swarm`（Start swarm）与 `/swarm-stop`（Stop swarm），与用户补充说明「通过 `/swarm` 游戏目录+后面的用户消息启动编排模式」一致。

## 2. 评审方法

1. 源码审查：逐个核对 S01–S20 分支/合并结果（shared 契约、后端 store/manager/bridge/commands/swarmTools、前端 store/api/SwarmPanel/SwarmAgentList/SwarmAgentChat/SwarmGraph/SwarmDrawer/SwarmTools/侧栏/Composer/i18n/docs），发现的问题逐条用 `board_post @对应worker @指挥官` 发出并跟踪复验（共发出 12 条评审意见：#627、#646、#658、#673、#680、#699、#720、#725、#748、#769、#816、#843）。
2. 合并树验证：在临时 worktree 依次合并各 `feat/s*-swarm-*` 分支，`tsc --noEmit` 三包 + `vitest run tests/s*.test.ts`，确认冲突与跨模块契约（最终 review 分支上 `tests/s*.test.ts` 17 文件 275 passed / 1 skipped；shared/backend/frontend tsc exit 0）。
3. 真实链路实测（headless Edge CDP + 本地假 OpenAI 兼容 SSE 服务 + 真实 `tsx backend/src/index.ts` + Vite dev server）：脚本与产物在本目录：
   - `docs/qa/round19/review/live-probe.mjs`：启动临时 SQLite（account/workspace/provider/session）、假 LLM（主代理首轮返回 2 个 `spawn_subagent`，次轮返回 `list_agents` + `send_agent_message`，子代理返回固定文本）、真实后端与 Vite、headless Edge，输入 `/swarm 2 Coordinate the research` 并按 Enter，观察 UI；可重复运行：`node docs/qa/round19/review/live-probe.mjs`。
   - `docs/qa/round19/review/live-probe-report.json`：实测结果（steps / agent 列表 / graph 节点边 / 子代理 chat 消息 / 侧栏行几何 / 停止后状态 / console errors）。
   - `docs/qa/round19/review/probe-1..5-*.png`：实测截图（swarm 启动、完成后面板+图、子代理 chat、停止后、工具卡片 View sub-agent 跳转）。
4. 交叉核对：S15 集成契约（`tests/s15-swarm-integration.test.ts` 23 passed）、S17 端到端（`tests/s17-swarm-e2e.test.ts` 3 passed / 1 skipped）、S19 回归（`docs/qa/round19/regression.md`）、S20 视觉采集（`docs/qa/round19/capture-swarm.mjs` / `report.json`）。

## 3. 实测结果（最终合并树，2027-01-01 18:59 探针）

### 3.1 通过项（真实链路）

| 检查项 | 结果 | 证据 |
|---|---|---|
| `/swarm` 斜杠命令出现在输入框 slash 菜单，含 `/swarm`（Start orchestration mode with multiple sub-agents…）与 `/swarm-stop`（Stop and abort…），过滤 `swarm` 首位为 `/swarm` | 通过 | `tests/s06-swarm-slash.test.ts` 15 passed；S20 `slashSwarm=found` |
| 输入 `/swarm 2 Coordinate the research` 按 Enter：不当作普通消息发送，走 `onSwarmCommand` → `swarmActions.startSwarm` → 后端 `swarm_start` | 通过 | live-probe `steps: swarm-command-sent notice=true` |
| 启动后右侧 SwarmDrawer 自动打开（`Swarm · 3 agents`），SwarmPanel 左右两列（agent 列表 + 子代理 chat）、广播输入框、Stop swarm | 通过 | live-probe `afterStart.drawerPresent=true`、`probe-1/2` |
| 主代理 LLM 请求的 tools 列表包含 5 个 swarm 工具：`spawn_subagent` / `send_agent_message` / `list_agents` / `wait_agent` / `cancel_agent` | 通过 | live-probe `providerLog[].tools` |
| 假 LLM 返回 `spawn_subagent` ×2、`list_agents`、`send_agent_message` 被真实 `SwarmManager` 执行：创建 researcher / analyst 两个子代理（独立 child session，`parentAgentId=主代理`，`parentSessionId=root session`），状态 idle→running→done | 通过 | live-probe `afterWait.agentItems`；`tests/s04/s03/s02`；`tests/s17-swarm-e2e.test.ts` 3 passed |
| SwarmPanel 子代理列表：3 项（Main coordinator / researcher / analyst），状态徽标 Done、Main agent / Sub-agent 标签；点击子代理切换 chat 并显示其消息 | 通过 | live-probe `steps.select-child`；`childChat` |
| SwarmGraph 关系图：3 节点（Main 顶层居中，researcher/analyst 第 2 层）+ 2 条 parent→child 边，节点按状态着色、图例计数正确、缩放/平移/Reset | 通过 | live-probe `afterWait.graphNodes=3, graphEdges=2`；`tests/s09-swarm-graph.test.ts` 11 passed |
| SwarmPanel header 状态徽标：最终显示 `Done`，与面板 agent 列表/图例 Done(3) 一致（修复前为 Running，见 §4） | 通过 | live-probe `afterWait.panelStatus="Done"` |
| 子代理完成后父代理收到系统汇报并继续回合（`Agent researcher finished: …` / `Agent analyst finished: …` 进入 root session 作为 user 轮次，root 调用 LLM 得到后续回复） | 通过 | live-probe `chatText` 含 3 条汇报与 "Noted the sub-agent report."；`tests/s05-swarm-bridge.test.ts` 11 passed |
| 侧栏子代理会话嵌套：子行有 researcher/analyst 徽标与状态点，整体缩进（父行 rectLeft=8 / paddingLeft=28 / aria-level=2；子行 rectLeft=24 / paddingLeft=48 / aria-level=3，`data-subagent-nested="true"`、`data-agent-depth="1"`） | 通过 | live-probe `sidebar` 数组 |
| 主会话 `spawn_subagent` 工具卡片：显示 agent 名/role/Session/Prompt，`View sub-agent` 按钮（`swarm-open-agent`）出现，点击后打开抽屉并选中对应子代理 chat | 通过 | live-probe `steps.open-agent-from-toolcard` + `toolCard`；`tests/s12-swarm-toolcards.test.ts` 15 passed |
| `/swarm-stop` / Stop swarm 按钮：命令层 `swarm_abort` 取消所有 agent 运行并置 aborted；UI 点击停止后 3 个 agent 显示 Aborted | 通过 | live-probe `afterStop.items`；`tests/s03-swarm-commands.test.ts` 27 passed |
| 后端队列 flush：父代理运行中收到的多个完成汇报排队，完成后投递（root 收到全部 3 条） | 通过 | live-probe `chatText`；S05 `onAgentIdle` + S03 `flushQueue` |
| 跨模块类型与契约：`shared` `SWARM_COMMANDS` 9 命令、`SWARM_EVENTS`、`SWARM_TOOL_NAMES`；前端 `swarmStore`/`api`；`SwarmDrawer`/`SwarmTab`/`RightPanel swarm 页签` | 通过 | `tests/s15-swarm-integration.test.ts` 23 passed；`tests/s10-swarm-wire.test.ts` 6 passed |
| i18n catalog：`catalog.swarm` 与 S06/S08/S09/S10 源码逐字对齐（64 断言） | 通过 | `tests/s11-swarm-i18n.test.ts` 64 passed |
| console errors / 页面异常 | 0 | live-probe `consoleErrors: []` |

### 3.2 测试与类型检查汇总（review 分支，已合 master + 各分支最新修复）

- `npx tsc --noEmit -p shared/tsconfig.json` → exit 0；`backend` → exit 0；`frontend` → exit 0
- `npx vitest run tests/s0*.test.ts tests/s1*.test.ts tests/s2*.test.ts` → 17 files / **275 passed / 1 skipped**（skipped 为 S17 未合并占位组）
- 单独复跑：`tests/s02-swarm-store.test.ts`（18）+ `s03`（27）+ `s04`（16）+ `s05`（11）+ `s07`（22）等均通过
- `tests/s17-swarm-e2e.test.ts` → 3 passed / 1 skipped（真实假 LLM → 工具 → 真实 manager/bridge 端到端）

## 4. 评审中发现并跟踪修复的问题（均已在合并树复验）

| # | 严重度 | 问题 | 发现→提出 | 修复与复验 |
|---|---|---|---|---|
| 1 | 阻断 | 主代理拿不到 swarm 工具执行器（`spawn_subagent` 返回 "no swarm manager is registered"）：S03 `commands/swarm.ts` 建 manager 后未 `setSwarmToolHandler` / 未传 `swarmHandler`/`swarmScope` | #627 / #699：实测 `spawn_subagent` → `ok:false`，`swarm.ts` 无接线 | S03 55917b7 + 后续：接 `setSwarmToolHandler`、`swarmScope`（`parentAgentId` 传调用方 agent 自身 id）、全局 handler 按 `context.sessionId` 派生 scope；复验 ok:true，真实链路 2 个子代理生成 |
| 2 | 阻断 | S04 执行器 ↔ S02 manager 签名不匹配（对象参数 vs 位置参数）：`spawn_subagent`/`send_agent_message` 报 `Swarm not found: [object Object]`；`cancel_agent` 静默报成功但什么也没取消 | #699 探针实测；S17 #675 同时发现 | S02 43336e6 + S04 d0a8f17/f441c56：`createSwarmToolExecutor` 按 `manager.spawnAgent.length>=2` 识别位置形态；S02 兼容对象/位置两种；`cancel_agent` 未知 agent 返回 ok:false；复验 ok:true |
| 3 | 阻断 | S03 自建 engine 与 S05 bridge/sessions.ts engine 双实例：子代理事件不写 `swarm_messages`、不广播 `swarm_agent_event`、状态不 done、父代理收不到汇报 | #627 | S03 将 bridge 接入自建 runtime（broadcast 先 `handlePayload`，`onRunStateChange` 走 bridge），S05 `createSwarmBridge({manager})` 走真实 manager；复验子代理消息、状态、父代理汇报全部生效 |
| 4 | 中 | `/swarm-stop` 在 busy（主代理运行中）时被 `submit()`/`handleSendOrStop` 的 busy 拦截吃掉，无法触发 | #646 | S06 在 Enter 分支优先 `submitSwarmCommand()`；S10 `handleSwarmCommand` 处理 `/swarm-stop`→`abortSwarm`，并在无运行时给出 notice；复验 `/swarm-stop` 与 Stop swarm 可用 |
| 5 | 阻断 | S10 未监听 S12 `copilot:open-agent` 与 S13 `copilot:swarm-open`：点击「View sub-agent」/右键「View in swarm」无反应 | #658 | S10 d636a9c 在 ChatDetailPage 监听两事件，反查 swarm 并 `selectAgent`+打开抽屉；复验点击 View sub-agent 打开对应 chat |
| 6 | 阻断 | S10 广播 `toAgentId: null` 发给主代理而不是所有子代理（S02 `resolveTargets(null)`→root，`'all'`→子代理） | #658 | S10 改为 `toAgentId:'all'`；S07 43d9020 `kind: 'broadcast'` 判定修正为 `toAgentId === 'all'`；已合入并通过 |
| 7 | 中 | S11 i18n 测试对齐断言对 `Start a swarm with /swarm`、`Swarm · {count} agents`、裸 `agents` 误报 | #680：合并树 1 failed | S11 1769fe9/c767e50 改为按组件逐字断言；后续 S10 文案调整时 #720 再次失配（删除 `unavailable`、新增 `Stopping swarm…`、动态 `Could not start the swarm: ${msg}`），S10 c17715c/3ffd111 与 S11 2774a78 对齐为 guard 恢复 + `couldNotStart`/`couldNotStartWithReason` 两条；复验 `tests/s11-swarm-i18n.test.ts` 64 passed |
| 8 | 中 | S17 E2E 用例自身 2 处 bug（sent 查找到 spawn 的 user 消息；block 模式每轮都 spawn×2 致无限 spawn） | #725 | S17 2aa74be 修正（精确过滤 + `toolMessages.length>0` 时挂起）；复验 3 passed |
| 9 | 中 | 队列永不 flush：`SwarmManager.handleSessionEvent`/`flushQueue` 无调用点，子代理几乎同时完成时第二个完成汇报丢失（root 只收到 1 条） | #725 / #748 | S05 9ed7529/1740416 `finishAgent` 调 `manager.onAgentIdle`（+ S02 watcher），S03 579f959/7dba7f0 `flushQueue`；复验 root 收到全部 3 条系统汇报 |
| 10 | 中 | abort 后父代理被 "Agent X finished: aborted" 报告重新拉起（`swarm_abort` 不能中止全部） | #627 / #699 / S17 #703 | S05 `finishAgent` 对 aborted 不 `deliverParentReport`；S02 `isAbortReport`；复验停止后 3 agents 保持 Aborted、无重启 |
| 11 | 中 | 顶部 SwarmPanel 状态徽标停在 `Running`，而 agents 全部 Done（S02 `promoteSwarmStatus` 只在 manager 方法内调用；bridge `saveAgent` 直写库不更新 swarm；S05 广播单 agent `swarm_updated` 不带 swarm → S07 store 不改 swarm.status；S03 runtime bridge manager 只含 `sendMessage`） | #748 / #816：实测 `panelStatus:"Running"` | S02 ac5a836 `syncSwarmStatus`/`onAgentIdle` promote 后广播完整 `swarm_updated {swarm, agents}`；S05 1740416 `broadcastAgentUpdated` 自行推广并广播完整 swarm；S07 ed90dee 前端兜底（全部已知 agent done 时置 done）；复验 `panelStatus:"Done"` |
| 12 | 中 | 真实链路 `spawn_subagent` 工具卡片不显示 `View sub-agent`：引擎 resultPayload 丢 `metadata`，S12 只认结构化字段，而持久化 result 是 `{content:"Spawned agent <name> (<id>) session=<sid>"}`；`list_agents` 同理（文本行） | #769：`toolCard.openBtn=null` | S12 b1017d8 增加 `parseSpawnedAgentText`（正则 `Spawned agent <name> (<id>) [session=<sid>]`）与 `parseAgentLines`（`name (id) [role=] status= [session=]`），兼容 `{content}`、`{content,metadata}`、纯字符串；S04 8ca18e5 resultPayload 保留 metadata；复验 `openBtn:"View sub-agent"` 并可点击跳转 |
| 13 | 低 | 侧栏子代理行无缩进（子行与父行同 rectLeft=8 / paddingLeft=28 / aria-level=2；根代理直系子会话 `nestDepth` 为 0） | #748 / #816：S20 也报 `sidebarNesting=not-found` / `found-no-indent` | S13 1a02014 + 87707a2：`flattenRowNodes` 对任意 children 深度 +1；`SessionRow` 子代理行 `marginLeft=(depth-1)*8px`、`paddingLeft=8+depth*20`、`data-subagent-nested`/`data-agent-depth`；复验子行 rectLeft=24 / paddingLeft=48 / aria-level=3 |
| 14 | 低 | `frontend/src/features/swarm/README.md` 被 S06/S09/S08/S13 各写一份导致 add/add 冲突；内容含乱码字符 | #673 | S14 出统一版（eaea0ad）+ S09 单独分支 3a769ae（PR #606）；S06 删除其 README；合并顺序解决；复验最终 README 覆盖全部模块、无 U+FFFD |
| 15 | 低 | 合并冲突：`backend/src/swarm/manager.ts` flushQueue 返回类型（S02 boolean vs S03 void）、`bridge.ts` `SwarmManagerLike` 新增字段（S03 `flushQueue?` vs S05 `handleRunStateChange?/onAgentIdle?/createSwarmToolManagerAdapter`） | #725 / #733 / #773 | S02 c3b07a0 + S03 3aabbce/ea25cad + S05 d089546/1740416 解决；合并顺序 S02→S03→S05；review 分支合并时仅 bridge.ts 一处小冲突（保留两侧字段）后通过 |
| 16 | 低 | 引擎持久化的 `tool_result` 丢弃 `metadata`，导致 S12 结构化路径拿不到 agentId/sessionId | #769 | S04 8ca18e5 保留（去 exitCode 后的）metadata；S12 同时保留文本解析兜底（持久化只存 content 文本） |

## 5. 剩余观察（非阻断，如实记录）

1. ~~**子代理 chat 中显示自己的完成汇报 system 消息**~~ → **已修复并复验**（S07 `feat/s07-swarm-store` 17dc15b 已合入 master `6c149b6`：`swarmStore.ts` 的 `applyAgentEvent`、`refreshSwarm` 与 `loadSwarms` 均按 `messageOwnerKey`，`kind==='system' && fromAgentId && toAgentId && fromAgentId!==toAgentId` 时归档到 `toAgentId`（父代理）；S07 单测 22 passed）。复验：live-probe 的 researcher childChat 只剩 `["researcher Child findings for Research topic A", "researcher Child findings for Please include a source link."]`，不再出现 `System Agent researcher finished: …`；主代理(Main) chat 的汇报不变。docs 102 已同步为已落地表述。
2. **`/swarm N` 的 `count` 与 `SWARM_MAX_DEPTH=4` 未在后端强制**：S06 `parseSwarmCommand` 解析 `count`，S07 `startSwarm` 透传，ChatDetailPage 传给 `startSwarm`→`swarm_start`，但后端 `commands/swarm.ts` 的 `startHandler` / `manager.startSwarm` 未消费 `count`（shared `SwarmStartParams.maxAgents` 亦未用）；`manager.spawnAgent` 未阻止 depth>4 嵌套（`normalizeSwarmAgent` 只夹取）；docs 102/103 已注明「count 仅解析透传、后端未消费；数量/消息上限未实现」。即 `/swarm 3 任务` 与 `/swarm 任务` 行为相同。属于规格未落地，非阻断。
3. **SwarmGraph header 在 520px 抽屉内图例换行**（3 agents / Running(0) / Done(3) … Aborted(0) 第二行），可用但略挤；S09 组件，可后续调整 `flex-wrap` 或字号。
4. **S10 SwarmDrawer 默认宽度 520px**，在 1600px 视口下与右侧面板/对话区并存良好；窄屏（`(max-width:900px)`）时 SwarmPanel 切换单列（列表/chat），S08 已实现，未在本次探针中覆盖窄屏。
5. ~~**S07 的 `loadSwarms()` 仅拉 `swarm_list`（无 agents）**~~ → **已修复**（协调者 master `d84061a`：`loadSwarms()` 对每个 swarm 并发 `swarm_get` + `swarm_graph`，回填 agents / graph / messages；S20 视觉采集 `sidebarNesting` 与 `swarmPanel.agentItems` 在预置已持久化 swarm 的页面上均为 found）。

## 6. 未覆盖项（如实）

- **真实外部 LLM 端到端**：实测使用本地假 OpenAI 兼容 SSE 服务（按脚本返回工具调用），未接真实 OpenAI/Anthropic 等模型；因此主代理对 swarm 工具的真实调用决策（是否真的「疯狂调用」子代理、prompt 遵循度、长上下文表现）未验证，仅验证了「工具定义出现在请求 tools 列表 + 模型返回的 tool_calls 被真实执行」。
- **真实 GitHub/provider 场景**：临时库使用占位账号与本地 provider；未验证真实账号登录后的完整 UI 流程（与 /swarm 本身无关）。
- **Electron 桌面壳**：实测为 Vite dev server + headless Edge，不是 Electron 窗口；Electron 下 `npm start` 与 CDP 未在本次运行（S20 的 capture 脚本亦为 headless Edge）。
- **窄屏/移动布局、深色主题**：仅 1600×1000 浅色主题；S08 窄屏单列切换、S09 图的暗色对比未截图验证。
- **多级嵌套子代理（孙级、depth≥2）**：假 LLM 只 spawn 了 2 个一级子代理；`SwarmGraph`/侧栏/`SwarmAgentList` 的多层布局由 S09/S13 单测覆盖，未在 live 探针中生成孙级。
- **`/swarm-stop` 在运行中（busy）触发**：live 探针在子代理已完成后点 Stop（mock 子代理完成很快），未覆盖「主代理/子代理正在流式输出时点击 `/swarm-stop` 或输入 `/swarm-stop`」的完整时序（S06/S10 代码路径与单测已检查）。
- **S20 视觉报告**：`docs/qa/round19/report.json` 为 S20 worker 产出，本报告 §3 的实测截图为评审自己的 live-probe（S12/S13 最新修复已在其合并树复采，见 board #817）。

## 7. 结论

`/swarm` 编排模式的核心用户路径在合并后代码上可走通：`/swarm` + 任务启动编排 → 主代理获得 5 个 swarm 工具 → `spawn_subagent` 等工具经真实 manager 创建/调度子代理 → 用户可在 SwarmPanel 查看每个子代理 chat、在 SwarmGraph 查看关系图、在侧栏看到嵌套子代理会话、在主会话工具卡片点击 `View sub-agent` 跳转、用 `/swarm-stop`/Stop swarm 中止。评审提出的 3 个阻断级集成缺陷（工具执行器未接线、签名不匹配、双引擎）与队列 flush / abort 重启 / 状态徽标 / 工具卡片 / 侧栏缩进 / i18n 对齐 / README 冲突等问题均已被对应 worker 修复并在合并树复验通过。

剩余观察（§5）均非阻断：其中第 1 项「子代理 chat 中 system 汇报归属」已由 S07 `17dc15b` 修复并复验，第 5 项「`loadSwarms` 刷新恢复 agents」已由协调者 master `d84061a` 修复；第 2 项「`count`/深度上限未落地」属规格未落地（docs 102/103 已如实标注）；第 3、4 项为视觉观察，留待后续轮次。真实 LLM 与 Electron 环境的端到端验证（§6）留待后续。

## 8. 协调者合并后复验（2027-01-01 19:05–19:30）

刷新恢复的根因补充（#859）：`swarm_start` 未把 `swarmId` / `swarmAgentId` 写回 root session 记录，刷新后 `readSessionSwarmId(session)` 为空、对话页无法自动打开抽屉。`backend/src/commands/swarm.ts` 的 `startHandler` 现已在创建 swarm 后把两者写回 root session 并广播 `session_updated`（master `12d4a86`），同时 `ChatDetailPage` 在挂载时若无 `sessionSwarmId` 会先 `loadSwarms()` 再按 `rootSessionId` 匹配打开（`59fa9d0`）；两条路径互为兜底。

master `15f11f5` / `d1eab23` 已合入 S01–S20 全部修复，并在其上补了三处修正：

- `backend/src/commands/swarm.ts`：`createSwarmRuntime` 的 bridge manager 补齐 `syncSwarmStatus` / `flushQueue` / `onAgentIdle` / `handleRunStateChange`；`SwarmManager.syncSwarmStatus` 在 promote 后广播 `swarm_updated {swarm, agents}`，SwarmPanel 顶部状态徽标随 agent 状态变为 `Done`。
- `frontend/src/stores/swarmStore.ts`：`loadSwarms()` 对每个 swarm 并发 `swarm_get` + `swarm_graph` 回填 agents/graph/messages（修复 §5.5 刷新恢复）；事件消息按 `toAgentId` 优先归档（修复 §5.1，父代理 system 汇报不再落到子代理 chat）。
- `frontend/src/shell/SessionWorkspaceTree.tsx`：`flattenRowNodes` 对任意有子节点的行 `nestDepth+1`，根代理直系子会话也能缩进。

复验证据：

- `npm test` → 137 files / 1886 passed / 22 skipped；`npm run build`、`npm run typecheck` 通过。
- `node docs/qa/round19/capture-swarm.mjs`（写入 `docs/qa/round19/report.json` 与 `screens/`）→ `summary` 七项全部 `found`（slashSwarm / swarmPanel / agentList / agentChat / swarmGraph / sidebarNesting / spawnToolCard），`notes: []`。
- `node docs/qa/round19/review/live-probe.mjs`（刷新 `live-probe-report.json` 与 `probe-*.png`）→ 3 agents Done、图 3 节点 2 边、`panelStatus: "Done"`、`toolCard.openBtn: "View sub-agent"`、0 console errors、root chat 收到全部 3 条子代理汇报；`childChat` 不再包含父代理的 system 汇报。

§5.2（`count` / 深度上限未落地）为既有规格缺口，已在 `docs/research/103-swarm-tools-mcp.md` 与 `docs/subsystems/103-swarm-tools-mcp.md` 明确标注「未实现」，本轮不实现。§5.3、§5.4 为非阻断视觉观察，留待后续轮次。
