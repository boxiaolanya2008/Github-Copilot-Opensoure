# S104 子系统 — Swarm 工作台现代化重构（SW5）

调研与设计规范：`docs/research/104-swarm-redesign.md`。登记 slug：`swarm-orchestration`（沿用
`docs/subsystems/102-swarm-orchestration.md`，本文件描述 SW5 工作台重构的模块归属与契约变更）。
范围：只记录模块、契约与验收；不改 `frontend/`、`backend/`、`shared/`、`desktop/` 源码。

## 1. 职责

- 将 SW4 的 `SwarmWorkbench` 从「顶部页签 + 左侧重复概览侧栏 + 右侧内容」重构为「顶部两页签 + 一行紧凑概览条 + 全宽内容」，
  去除重复侧栏与多余 Swarm 入口，全应用只保留一个流程图界面。
- 工作台视觉改为非卡片现代化：细边框/分隔线、淡渐变、状态色点，颜色来自既有 CSS tokens；不新增任意值 Tailwind 类。
- 子代理模型输出改为复用主智能体的 `ConversationTimeline` / `MessageBubble` / `MarkdownLite` / `ToolCallRow` 体系。
- 由 4 个成员协作完成（design 规范与截图评审 + layout / output / ux 三名代码成员），跳过独立的 QA 与计划环节。

## 2. 模块与所有权

| 模块 | 位置 | SW5 变更 |
|---|---|---|
| 设计规范 | `docs/research/104-swarm-redesign.md` | 布局层级、视觉基调、输出组件映射、交互规范、验收清单、截图评审记录（`design` 维护） |
| 工作台布局 | `frontend/src/features/swarm/SwarmWorkbench.tsx`（`layout`） | 删除 `swarm-overview-sidebar`；概览改为页签下紧凑状态条（保留全部 `swarm-*` testid）；`swarm-navbar` 仅 `Chat`/`Flow graph`；`Flow graph` 全宽 `SwarmGraph`；点击 Main 显示 `mainChat`，点击子代理显示 `swarm-agent-result`（`SwarmArtifactPreview` + `SwarmAgentChat`）；不再向 `SwarmPanel` 传 `graph` |
| 输出组件 | `frontend/src/features/swarm/SwarmAgentChat.tsx`（`output`） | 将 `SwarmChatMessage[]` 映射为 `ConversationMessage[]`（user/broadcast→user，assistant→assistant，system→system/error，tool→tool_call），用 `ConversationTimeline` 渲染；保留 `swarm-agent-chat`、header、`swarm-agent-error`、输入栏（`swarm-agent-input`/`swarm-agent-send`/`swarm-agent-back`）与 `streaming = agent.status === 'running'` |
| 列表与面板样式 | `SwarmAgentList.tsx`、`SwarmAgentStrip.tsx`、`SwarmPanel.tsx`、`SwarmArtifactPreview.tsx`、`SwarmGraph.tsx`（`output`） | 去卡片化：扁平行 + 细线分隔 + 状态色点 + 淡渐变；`buildSwarmAgentTree` / `data-agent-depth` / 既有 testid 不变；`SwarmGraph` 节点/连线柔和化（无重阴影） |
| 重复入口清理 | `frontend/src/features/rightPanel/RightPanel.tsx`、`frontend/src/features/swarm/SwarmDrawer.tsx`、`frontend/src/features/swarm/SwarmPanel.tsx` 调用方（`layout`） | `RightPanel` 删除 `SwarmTab` import、`swarmView` 状态、`right-panel-swarm-tab` 按钮与渲染分支；`SwarmTab` 仅保留兼容导出、不再被渲染；`RightPanelToggle` 保留 |
| 页面入口与交互 | `frontend/src/pages/ChatDetailPage.tsx`（`ux`） | 删除文字按钮 `chat-swarm-toggle` 与相关 `rightPanelStore` 关闭调用；头部只留 `Run` 图标按钮（`DEFAULT_SMALL_BUTTON_CLASS`）与 `RightPanelToggle`（面板图标）；`/swarm` 命令、会话 `swarmId`、`copilot:swarm-open`、`OPEN_SWARM_AGENT_EVENT` 仍自动打开工作台；Esc 返回主对话、页签/列表键盘可达、切回保持滚动与焦点 |
| 主对话组件 | `frontend/src/features/conversation/ConversationTimeline.tsx`、`MessageBubble.tsx`、`MarkdownLite.tsx`、`ToolCallRow.tsx`、`types.ts` | 仅被复用，不修改其对外契约；`ConversationMessage` 类型字段是映射目标 |
| 模块说明 | `frontend/src/features/swarm/README.md`（`design`） | 标注 SW5 新布局与旧组件/旧导出状态，与 102/104 文档保持一致 |
| 测试 | `tests/sw4-workbench.test.ts`、`tests/sw4-artifact.test.ts`、`tests/sw4-swarm-errors.test.ts`、`tests/sw3-swarm-panel-graph.test.ts`、`tests/s10-swarm-wire.test.ts`、`tests/s08-swarm-panel.test.ts`、`tests/s15-swarm-integration.test.ts`、`tests/s19-swarm-regression.test.ts`、`tests/s11-swarm-i18n.test.ts`、`tests/sw5-ux.test.ts`（新增） | 断言按「无 `swarm-overview-sidebar`、右侧无 Swarm 页签、无 `chat-swarm-toggle`、顶部两页签、子代理消息走主时间线组件」更新 |

## 3. 数据流（SW5 后）

```
/swarm 任务 ─► MessageComposer.onSwarmCommand ─► swarmStore.startSwarm ─► swarm_start
会话带 swarmId / copilot:swarm-open / OPEN_SWARM_AGENT_EVENT ─► ChatDetailPage 自动 setSwarmOpen(true)
   ─► SwarmWorkbench
        ├─ swarm-navbar: Chat | Flow graph        （唯一页签，唯一流程图入口）
        ├─ overview strip: 标题/状态/计数/Stop + swarm-agent-strip 扁平 agent 行
        ├─ Chat + Main/未选 ─► swarm-main-pane ─► mainChat（唯一 MessageComposer）
        ├─ Chat + 子代理   ─► swarm-agent-result ─► SwarmArtifactPreview + SwarmAgentChat
        │                        SwarmAgentChat: SwarmChatMessage[] ─映射─► ConversationMessage[]
        │                                        ─► ConversationTimeline（主组件）
        └─ Flow graph       ─► swarm-graph-view ─► SwarmGraph（节点点击选中 agent）
右侧面板 RightPanel：无 Swarm 页签（仅 changes 等既有页签）
头部 actions：Run 图标按钮 + RightPanelToggle 图标按钮（无 Swarm 文字入口）
```

## 4. 契约与约束

- 保留的 `data-testid` 见 `docs/research/104-swarm-redesign.md` 第 2 节；`swarm-overview-sidebar` 与 `right-panel-swarm-tab`、
  `chat-swarm-toggle` 在 SW5 后不再出现在生产渲染中。
- 禁止新增任意值 Tailwind class（`tests/s08-swarm-panel.test.ts` 的 class hygiene 检查）；需要新样式用内联 `style`
  或已有类名；不改 `frontend/src/styles/original/**`。
- `SwarmPanel` 的 `graph` prop 与 `SwarmTab` 导出仅为旧测试兼容保留，生产布局不得渲染，避免出现第二个流程图界面。
- 唯一主 `MessageComposer`；子代理输入栏只存在于 `SwarmAgentChat`。
- 后端、共享契约（`shared/src/domain/swarm.ts`）、`swarmStore` 不变；仅前端视图层重构。
- 测试环境：Worktree 中运行 vitest 需要链接主仓库 `node_modules`（`mklink /J`，不提交链接）。

## 5. 验证命令

```bash
npx vitest run tests/sw4-workbench.test.ts tests/sw4-artifact.test.ts tests/sw4-swarm-errors.test.ts \
  tests/sw3-swarm-panel-graph.test.ts tests/s10-swarm-wire.test.ts tests/s08-swarm-panel.test.ts \
  tests/s15-swarm-integration.test.ts tests/s19-swarm-regression.test.ts tests/s11-swarm-i18n.test.ts \
  tests/conversation-components.test.ts tests/conversation-css.test.ts
npx tsc --noEmit -p frontend/tsconfig.json
node --check docs/qa/round19/capture-swarm.mjs
```

## 6. 评审闭环记录

每个代码成员（layout / output / ux）完成后将截图复制到主仓库 `docs/qa/round19/screens/sw5-<成员>-*.png`，在 board
`@design` 通知；`design` 实际读图后在 board 回复具体修改清单并汇总到 `docs/research/104-swarm-redesign.md` 第 6.1 节；
成员修改复截并经 `design` 复核通过后该成员才 `[done]`。
