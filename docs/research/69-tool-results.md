# R69 调研 — 工具结果合并与去除多余结果行（R7-05）

源切片目录（只读数据）：`github-app-no-soure/files/github-exe-extracted/assets/`。
本文件记录第七轮 R7-05 的原版依据：原版把工具结果作为工具调用记录的一部分，按 `toolCallId` 合并进工具卡片，
不存在独立的 `tool_result` 行/块；重建版据此在时间线合并结果消息，并停用通用工具卡片下方的空结果行。

## 1. 来源切片

| 源文件 | 关键位置 | 内容与结论 |
|---|---:|---|
| `Conversation-DTjFx5aJ.js` | 约 15.3KB–15.8KB（`turnSegmentsById` / `toolCallsById`） | 时间线行由 `rowsById` / `rowOrder` / `turnSegmentsById.toolCallIds` 驱动；每个工具只有一个 `toolCallId` 行，结果字段挂在 `toolCallsById.get(id)` 的工具调用记录上。全文件不含 `tool_result` 字面量（grep 计数 0），原版没有独立的工具结果消息类型或行 |
| `useWebSocketTransport-B_zITPWP.js` | 约 261.2KB | 会话事件集合包含 `tool.execution_start`、`tool.execution_complete`，事件按 `toolCallId` 归并到同一条工具调用记录（不是新增一行） |
| `conversationIngest-FjyAWpRC.js` | 全文（580B） | 仅导出会话事件入口 `CONVERSATION_INGEST`（`processSessionEvent`、`rebuildSessionFromEvents` 等），归一化由会话 store 完成，再次说明结果并入会话/工具调用状态而非独立行 |
| `useConversationTaskOpener-Bff7rtj7.js` | 约 61.9KB（`oO`，bash 卡片） | bash 卡片输出区条件渲染：`!s \|\| m \|\| v !== aO`，其中 `s = quietWhenEmpty`、`m = hasOutput`、`v = emptyOutputMessage`、`aO = 'No output'`；无输出且静默时完全不渲染输出块 |
| `useConversationTaskOpener-Bff7rtj7.js` | 约 367.8KB（`jz`，通用工具详情） | 通用卡片输出内容取 `failed ? error : derivedDisplayResult ?? result ?? ''`；传给外壳 `_T` 的参数包含 `hideOutput: !showOutput`，`content` 为空时不生成任何结果内容 |
| `StartupPermissionPrompt-B3VSX06M.js` | 约 14.9KB–17.5KB（`mn`，导出 `_T`） | 卡片外壳输出区 `z = S ? null : <div data-testid="tool-call-output">…`（`S = hideOutput`）；`hideOutput` 为真时整个输出区不渲染；详情头部仅在 `details` 非空时渲染 |
| `Conversation-DTjFx5aJ.js` | 约 54.6KB | 工具列表容器 `data-testid="tool-call-list-item"`，每项对应一条工具调用，点击 `[data-disclosure-row-button]` 展开卡片；结果在卡片内部展示 |
| `frontend/src/features/conversation/conversationApi.ts` | 第 891–940 行（只读） | 实时事件 `tool.execution_complete` / `tool_result` 已通过 `updateToolMessage` 按 `toolCallId` 合并进 `tool:<id>` 调用记录；仅在三无匹配时生成 `kind: 'tool_result'` 的兜底消息 |
| `backend/src/commands/sessions.ts` | 第 183–223 行 | 会话历史按 `id` 去重；工具调用消息（`role: 'tool'`、`kind: 'tool_call'`）在完成后把结果写入同一条记录的 `result` 字段，历史中不存在成对的结果消息 |

## 2. 旧版问题

1. `ConversationTimeline` 把 `role === 'tool'` / `kind === 'tool_result'` 全部当作工具行渲染：
   - 历史或兜底路径产生的 `kind: 'tool_result'` 消息会以第二张工具卡片（“Tool call”空标题 + 结果）出现在对应工具下方；
   - `tool_result` 与 `tool_call` 的 `id` 不同时也会被渲染成两条工具行，造成“工具下面多一条返回结果行”。
2. 通用 `ToolCallRow` 展开后**始终**渲染 `data-testid="tool-call-result"` 区块：无输出时还会补一行
   `Running...` / `No output` / `No content` / `No error details`，导致所有工具下方都出现一条结果行。
3. 无命令、无输出、无目录列表的通用工具展开时仍渲染空卡片体（仅有元信息）。

## 3. 新版改动

| 文件 | 改动 |
|---|---|
| `frontend/src/features/conversation/ConversationTimeline.tsx` | 新增 `mergeToolResultRows`：按 `toolCallId`（兼容 `tool:<id>` 前缀与裸 id）把 `kind: 'tool_result'` 消息的 `result/output/status/success/error/exitCode/durationMs/startedAt/completedAt/toolName` 合并进对应工具调用消息；所有 `tool_result` 消息自身不再进入时间线，孤立（无匹配调用）的结果也直接丢弃；`isToolMessage` 不再包含 `tool_result`；空态/加载/错误判断与 `lastMessage` 均基于合并后的消息；`ToolCallMessage` 在没有 `result` 时回退展示 `output` |
| `frontend/src/features/conversation/ToolCallRow.tsx` | 删除 `emptyResultText` 占位（`Running...` / `No output` / `No content` / `No error details` / `(empty directory)`）；仅当存在错误、输出或目录列表时渲染 `data-testid="tool-call-result"`；无命令且无任何结果内容时向 `ToolCardShell` 传空 children，展开后不再出现空卡片体或元信息独立行；bash 命令块与结果块之间的 `border-t` 仍按原版保留 |
| `frontend/src/features/conversation/ToolCardShell.tsx` | 无需改动：`hasBody` 已按 `expandable && open && children != null` 判断，空内容时自然不渲染卡片体；头部 `errorPreview` 与 `data-disclosure-row-button` 契约保持不变 |
| `frontend/src/features/conversation/MessageBubble.tsx` | 无需改动：`role === 'tool'` 已返回 `null`，工具行统一由时间线工具列表渲染 |

### 与原版的取舍

- 原版通用卡片在 `showOutput` 为真且无内容时仍会显示 `emptyMessage`（`No output`）；R7-05 按用户要求进一步收敛为
  “无内容的工具不显示空结果行”，即完成态且无输出/错误/目录列表的工具不渲染结果区（原版 `hideOutput` + `quietWhenEmpty` 的静默分支）。
- 有输出、错误或目录列表时，展示位置与结构不变（工具卡片内部 `tool-call-result` / `tool-call-error` / `directory-listing`）。
- `renderRegisteredTool` 优先分派与全部既有 testid（`tool-call-row`、`tool-call-list-item`、`tool-call-result`、`tool-call-error`、
  `tool-call-meta`、`directory-listing`、`tool-call-raw-output` 等）保持不变。

## 4. 验收

- `tool_result` 消息不会在时间线中单独成行；匹配到调用时结果合并到对应工具卡片，孤立结果被忽略。
- 无输出/错误的已完成工具展开后没有 `No output` / `No content` 占位行，也没有空卡片体。
- `npx tsc --noEmit -p frontend/tsconfig.json` 通过。
- `npx vitest run tests/conversation-tools.test.ts tests/conversation-components.test.ts tests/r6-tool-cards-clean.test.ts` 全部通过。
