# S69 子系统 — 工具结果归并与时间线展示（R7-05）

实现文件：`frontend/src/features/conversation/ConversationTimeline.tsx`、`frontend/src/features/conversation/ToolCallRow.tsx`、
`frontend/src/features/conversation/ToolCardShell.tsx`、`frontend/src/features/conversation/MessageBubble.tsx`
调研记录：`docs/research/69-tool-results.md`
关联文档：`docs/research/56-tool-card-shell.md`、`docs/research/54-conv-toolcall.md`、`docs/subsystems/09-conversation.md`

## 1. 职责

- 保证工具调用结果只出现在对应工具卡片内部，不额外作为独立的结果行/块显示在时间线上。
- 对历史消息、兜底消息与实时事件三种来源统一做工具结果归并，避免同一次工具调用出现两条工具行。
- 通用工具卡片只在有真实内容（命令、输出、错误、目录列表）时渲染展开体，无内容的工具不显示空结果行或空卡片。

## 2. 数据契约

`ConversationMessage` 中与工具结果相关的字段（`types.ts`）：

- `kind: 'tool_call' | 'tool_result'`；`role: 'tool'`；`toolCallId?: string`；`toolName?: string`。
- `result?: unknown`、`output?: string`、`error?: string`、`success?: boolean`、`status?: string`、`durationMs?: number`、`startedAt/completedAt?: string`。

### ConversationTimeline 归并规则

1. `mergeToolResultRows(messages)` 先用所有工具调用消息（`role === 'tool'` 或 `kind === 'tool_call'`，且 `kind !== 'tool_result'`）
   建立 `toolCallId` 集合；键优先取 `toolCallId`，否则取 `id` 去掉 `tool:` 前缀。
2. 对每条 `kind === 'tool_result'` 消息：键取 `toolCallId`，其次 `id`（去掉 `tool:` 前缀），最后裸 `id`；
   命中集合时记录为该调用的结果来源，未命中（孤立结果）直接忽略。
3. 合并顺序输出：工具调用消息若找到匹配结果则补齐缺失字段（`result`/`output`/`success`/`status`/`error`/`exitCode`/
   `durationMs`/`startedAt`/`completedAt`/`toolName`），再进入工具列表分组；所有 `tool_result` 消息自身不进入输出。
4. 分组、空态判断、`lastMessage` 与错误横幅均基于归并后的 `timelineMessages`。
5. `ToolCallMessage` 在 `result` 缺失时回退传 `output` 给 `ToolCallRow`，确保流式输出也能展示。

### ToolCallRow 渲染规则

- `renderRegisteredTool` 优先分派保持不变；未命中时进入通用变体（bash / edit / search / view / generic）。
- 展开体 `hasBodyContent = hasCommand || hasResultContent`：
  - `hasResultContent = Boolean(displayError || displayOutput || hasListing)`；
  - 不再渲染 `Running...` / `No output` / `No content` / `No error details` / `(empty directory)` 空占位行；
  - 失败且无输出时 `errorText = 'No error details'` 仍属于错误内容，照常显示错误区；
  - `hasBodyContent` 为假时不向 `ToolCardShell` 传 children，`ToolCardShell` 的 `hasBody` 为假，不产生空卡片体。
- 保留 `data-testid="tool-call-result"` / `tool-call-error` / `directory-listing` / `tool-call-raw-output` / `tool-call-meta`
  仅在对应内容存在时出现；bash 命令块与结果块之间的 `border-t border-muted` 与原版一致。

### MessageBubble / ToolCardShell

- `MessageBubble` 对 `role === 'tool'` 返回 `null`（工具行由时间线统一走 `ToolCallRow`）。
- `ToolCardShell` 仅在 `expandable && open && children != null` 时渲染卡片体；头部 disclosure 按钮、
  `errorPreview` 与状态/耗时/时间戳/chevron 结构不变。

## 3. 边界情况

| 场景 | 行为 |
|---|---|
| 实时事件 `tool_result` / `tool.execution_complete` | `conversationApi` 已按 `toolCallId` 合并；若仍产生 `kind: 'tool_result'` 消息，时间线会再次匹配调用并合并，不重复成行 |
| 历史中 `tool_call` 与 `tool_result` 为两条消息且 `id` 不同 | 通过 `toolCallId` 匹配合并为一条工具卡片 |
| 孤立 `tool_result`（找不到调用） | 不渲染为工具行、也不作为普通消息输出 |
| 工具只有 `output` 没有 `result` | 时间线回退使用 `output` 作为结果，卡片内正常展示 |
| 工具完成但无输出、无错误、无命令 | 展开后无结果行/空卡片；头行仍显示状态、耗时与可点击 disclosure |
| 工具运行中尚无输出 | 不显示占位结果行；头行状态 chip 显示 Running |
| 工具失败且无详情 | 显示 `tool-call-error`（`No error details`），并自动展开 |
| 目录列表结果 | 展示 `directory-listing`，超过 18 行可按原逻辑 `Raw output` 展开 |
| `renderRegisteredTool` 命中 | 仍由注册的专用工具卡片渲染，本子系统不改其行为 |

## 4. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`
- `npx vitest run tests/conversation-tools.test.ts tests/conversation-components.test.ts tests/r6-tool-cards-clean.test.ts`
