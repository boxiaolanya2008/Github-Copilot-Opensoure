# S104 子系统 — 子代理入口与输出顺序设计（SW6）

调研记录：`docs/research/104-swarm-redesign.md`。登记 slug：`swarm-redesign`。
范围：记录子代理入口直达、主题一致性与工具调用输出顺序的模块归属与验收；不描述 SW5 的旧工作台/流程图组件
（`SwarmWorkbench`、`SwarmGraph`、`SwarmDrawer`、`SwarmPanel`、`SwarmAgentChat`、`SwarmAgentStrip`、
`SwarmArtifactPreview`、`swarmLayout` 已删除）。功能与工具契约见 `docs/subsystems/102-swarm-orchestration.md`、
`docs/subsystems/103-swarm-tools-mcp.md`。

## 1. 职责

- 子代理入口统一为「点击直达对应子代理会话」：主时间线工具卡片、侧栏嵌套会话行、会话右键菜单都通过
  `copilot:open-agent` 事件或 `onOpenAgent` 回调导航到 `/chats/<childSessionId>`。
- 界面沿用现有主题：只用既有 CSS tokens / `frontend/src/styles/original/**` 已有类，不新增任意值 Tailwind class，
  不引入卡片化堆叠，不改该样式目录。
- 输出顺序：工具调用排在文本回复之前——后端引擎分段持久化、前端事件归并拆段、`ConversationTimeline` 保持顺序，
  实时与重载一致。

## 2. 模块与所有权

| 模块 | 位置 | 设计约定 |
|---|---|---|
| 入口事件源 | `frontend/src/features/conversation/SwarmTools.tsx`、`toolRegistry.tsx`、`toolTitles.ts` | 子代理语义标题；`requestOpenSwarmAgent` 优先 `onOpenAgent`，否则派发 `copilot:open-agent`（`{ agentId, sessionId? }`）；保留 `swarm-tool-card` / `swarm-open-agent` testid；沿用 `ToolCardShell` 样式 |
| 页面导航 | `frontend/src/pages/ChatDetailPage.tsx` | 监听 `copilot:open-agent` / `copilot:swarm-open`；`resolveAgentSessionId(agentId, sessionId)` 优先 detail，其次 `swarmStore` 中 agent 的 `sessionId`（缺失先 `swarmActions.loadSwarms()`）；`navigate('/chats/<target>')`；页面始终是普通对话页，标题栏只留 Run 图标与 `RightPanelToggle` |
| 侧栏 | `frontend/src/shell/SessionWorkspaceTree.tsx`、`frontend/src/features/chats/SessionRow.tsx` | 子代理会话按 `parentSessionId` 嵌套（缩进 + `subagent` 徽标 + 状态点），点击行直接导航 |
| 会话菜单 | `frontend/src/features/chats/SessionContextMenu.tsx` | `resolveSubagentTargetForSession` 识别子代理会话；菜单项 `Open sub-agent`（`session-menu-open-subagent`，`OPEN_SUBAGENT_EVENT` = `copilot:open-agent`），图标沿用现有 16px 菜单图标 |
| 右侧栏 | `frontend/src/features/rightPanel/RightPanel.tsx` | 仅 Files / Changes / Terminal / Context 页签，无 Swarm 页签、无 Agent graph |
| 主题约束 | `frontend/src/styles/original/**`、`tests/conversation-css.test.ts` | 不修改样式目录；conversation 目录内的 class 必须在现有样式表中存在或使用内联 token |
| 事件归并 | `frontend/src/features/chats/chatEvents.ts`、`frontend/src/features/conversation/conversationApi.ts` | 同 id 续文在工具行后拆为 `<id>::seg:N`；`message_completed` 累积全文前缀锚定切分；重载恢复分段；`sortMessages` / `compareStoredOrder` 稳定排序 |
| 渲染 | `frontend/src/features/conversation/ConversationTimeline.tsx` | `mergeToolResultRows` / `groupTimelineMessages` 保持输入顺序；多工具折叠 `ToolCallGroup`；重复 key 去重；仅最后一段流式 |
| 引擎 | `backend/src/engine/index.ts` | 每轮工具调用前/后的助手文本分段写入并广播，持久化顺序与事件顺序一致 |
| 测试 | `tests/sw6-order-frontend.test.ts`、`tests/sw6-order-timeline.test.ts`、`tests/sw6-subagent-order-e2e.test.ts`、`tests/sw6-subagent-e2e.test.ts`、`tests/s10-swarm-wire.test.ts`、`tests/s12-swarm-toolcards.test.ts`、`tests/s13-swarm-sidebar.test.ts`、`tests/conversation-css.test.ts`、`tests/round11-turn-message.test.ts` | 入口跳转、主题约束、输出顺序 |

## 3. 数据流

```
SwarmTools 卡片 / 会话菜单 `Open sub-agent` / 侧栏会话行
   ─► requestOpenSwarmAgent / dispatchOpenSubagent (copilot:open-agent { agentId, sessionId? })
   ─► ChatDetailPage openAgent listener → resolveAgentSessionId → navigate('/chats/<childSessionId>')
   ─► 普通 ChatDetailPage 渲染该子代理会话的 ConversationTimeline（可查看/输入）

一轮带工具的回复：
   engine(index.ts): assistant 文本段1 → tool_call(s) → 工具结果 → assistant 文本段2
   chatEvents / conversationApi: 按到达顺序写入；同 id 续文 → <id>::seg:N
   ConversationTimeline: 输入顺序分组渲染 text → tool → text（仅最后一段流式）
```

## 4. 约束

- 不再有任何编排模式入口、工作台、流程图、右侧 Swarm 页签或 `View in swarm` 菜单项；用户可见文案为子代理语义。
- 入口点击只做导航，不打开面板或切换模式；不新增页面路由。
- `frontend/src/styles/original/**` 不改；conversation / swarm 相关组件只复用现有类或内联 token；`tests/conversation-css.test.ts` 保持通过。
- `MessageBubble.tsx` 样式不因输出顺序调整而修改。
- 输出顺序契约同时覆盖实时事件、持久化重载与前端归一化三条路径，三者顺序一致。

## 5. 验证命令

```bash
npx vitest run tests/sw6-order-frontend.test.ts tests/sw6-order-timeline.test.ts \
  tests/sw6-subagent-e2e.test.ts tests/sw6-subagent-order-e2e.test.ts \
  tests/s10-swarm-wire.test.ts tests/s12-swarm-toolcards.test.ts tests/s13-swarm-sidebar.test.ts \
  tests/conversation-css.test.ts tests/conversation-components.test.ts
npx tsc --noEmit -p frontend/tsconfig.json
node tools/audit-coverage.mjs --write-index
```
