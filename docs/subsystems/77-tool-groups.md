# 77 — Tool Call Groups（工具调用分组）

R8-06 子系统：把会话时间线中连续的 tool 消息归并为可折叠的组头，组头显示首个工具标题摘要、
其余调用计数与增删行统计。对应原版 `Conversation-DTjFx5aJ.js` 的 `Eu` / `su`、`CO`（面板）、
`DiffStat-CjerlshW.js` 与 `L2`（展开状态机）。调研依据见 `docs/research/77-tool-groups.md`。

## 文件

- `frontend/src/features/conversation/ToolCallGroup.tsx`（新建）
  - 导出：`ToolCallGroup`（默认导出同名组件）、`ToolCallGroupProps`、`summarizeToolGroup`、
    `summarizeToolGroupDiff`、`toolCallDiffStats`。
  - `ConversationTimeline.tsx` — 连续 tool 消息 >= 2 时渲染 `ToolCallGroup`；单工具直接渲染；
    保留 `Show {hiddenCount} earlier tool calls`（`data-testid="tool-call-list-show-earlier"`）。
- `docs/research/77-tool-groups.md` — 原版依据与差异记录。

## 行为

- 分组：`ConversationTimeline` 中 `mergeToolResultRows` 合并 `tool_result` 后，按连续的
  `role === 'tool' || kind === 'tool_call'` 消息切片；>= 2 条进入 `ToolCallGroup`，1 条直接渲染。
- 组头：左侧 chevron（`ChevronRightIcon`，展开时 `rotate-90`，`data-testid="tool-call-group-status-icon"`），
  文案 `summarizeToolGroup`（`<首个工具标题> and <N> other tool call(s)`，单成员或 `N===0` 时省略），
  右侧 `DiffStat`（`+insertions` `text-success` / `-deletions` `text-danger`，均为 0 时不渲染）。
- 展开/折叠：点击组头按钮切换（`aria-expanded`），状态存于模块级 `Map`（key `${sessionId}:${groupId}`），
  运行中的组（任一成员 running/streaming/toolPhase=running，或 streaming 且为最后一组）在挂载/开始时自动展开。
- 组面板：`ml-[6.5px] border-l border-muted pt-2 pl-4` 树状缩进与左侧连接线，内层 `flex flex-col gap-2`；
  面板内渲染原始 `ToolCallRow` / 专用工具卡片及“更早工具调用”按钮。
- 兼容：`ConversationTimelineProps` 未变；`data-testid="tool-call-list"` 保留；`data-testid="tool-call-group"`、
  `data-testid="tool-call-group-header"`、`data-testid="tool-call-group-panel"` 为新增测试锚点。

## 验证

```bash
npx tsc --noEmit -p frontend/tsconfig.json
npx vitest run tests/conversation-components.test.ts tests/conversation-tools.test.ts tests/r6-tool-cards-clean.test.ts
```
