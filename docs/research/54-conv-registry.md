# R54 调研 — 对话工具卡片注册表与统一导出（Conv Registry）

关联任务：R4-19（`feat/r4-19-conv-index`）。本文件记录第四轮会话卡片拆分后的工具卡片路由契约与统一导出边界。

## 1. 背景

第三轮会话时间线仅用通用 `ToolCallRow` 渲染所有工具调用（`bash-tool-call` / `view-tool-call` /
`edit-tool-call` / `search-tool-call` / `generic-tool-call`）。第四轮按工具类型拆出专用卡片，
并由注册表按 `message.toolName` 或 `message.kind` 分派；统一入口 `index.ts` 暴露全部组件，供
`ConversationTimeline` / `ChatDetailPage` 或测试直接引用。

## 2. 组件契约

所有新卡片共享 `ToolCardProps`（定义于 `frontend/src/features/conversation/types.ts`）：

```ts
interface ToolCardProps {
  message: ConversationMessage;
  className?: string;
}
```

各文件具名导出：

| 文件 | 导出 | 职责 |
|---|---|---|
| `ReadFileTool.tsx` | `ReadFileTool` | 读取/查看文件 |
| `WriteFileTool.tsx` | `WriteFileTool` | 写入/创建文件 |
| `EditFileTool.tsx` | `EditFileTool` | 编辑/替换文件内容 |
| `DeleteFileTool.tsx` | `DeleteFileTool` | 删除文件 |
| `BashTool.tsx` | `BashTool` | shell / 终端命令 |
| `SearchTools.tsx` | `SearchTool` | grep / glob / 文件搜索 |
| `WebTools.tsx` | `WebTool` | web_fetch / web_search |
| `McpToolCard.tsx` | `McpToolCard` | MCP 工具调用 |
| `DiffToolCard.tsx` | `DiffToolCard` | patch / diff |
| `FileChangesTool.tsx` | `FileChangesTool` | 变更文件列表 |
| `PlanToolCard.tsx` | `PlanToolCard` | todo / plan |
| `ToolApprovalCard.tsx` | `ToolApprovalCard` | 工具审批 / 权限 |
| `QuestionToolCard.tsx` | `QuestionToolCard` | ask_user / 问题卡片 |
| `ReasoningBlock.tsx` | `ReasoningBlock` | 推理内容块 |
| `Attachments.tsx` | `MessageAttachments` | 消息附件 |
| `ResourceChips.tsx` | `ResourceChips` | 资源引用 chip |
| `MessageActions.tsx` | `MessageActions` | 消息操作行 |
| `ConversationFilePreview.tsx` | `ConversationFilePreview` | 会话内文件预览 |
| `ConversationStatusBar.tsx` | `ConversationStatusBar` | 会话状态栏 |
| `UsageSummary.tsx` | `UsageSummary` | 用量摘要 |
| `ConversationErrorRow.tsx` | `ConversationErrorRow` | 错误/重试行 |
| `ConversationEmptyState.tsx` | `ConversationEmptyState` | 空态 |
| `McpElicitationDialog.tsx` | `McpElicitationDialog` | MCP elicitation 对话框 |
| `PermissionPrompt.tsx` | `PermissionPrompt` | 权限提示 |

## 3. 注册表规则

`toolRegistry.tsx`：

- `resolveToolCard(message): ComponentType<ToolCardProps> | null` — 纯映射解析。
- `renderRegisteredTool(message): ReactNode | null` — 解析成功返回 `<Card message={message} />`，否则 `null`。

归一化：`toolName` 转小写、空白与 `-` 归一为 `_`；若以 `mcp__` 开头则去掉前缀后再查别名表；
若仍无命中或原名带 `mcp__` 前缀则回落到 `McpToolCard`。`__` 或 `.` 分隔的名称取尾段再查一次。

`kind` 优先：`approval` / `tool_approval` / `permission` / `tool_permission` / `approval_request` /
`permission_request` → `ToolApprovalCard`；`elicitation` / `mcp_elicitation` / `elicitation_request` →
`McpElicitationDialog`；`question` / `ask_user` / `user_question` / `question_request` → `QuestionToolCard`。

## 4. 验证与限制

- 本分支单独 `npx tsc --noEmit -p frontend/tsconfig.json` 时因并行成员的模块尚未合入出现 TS2307 缺模块错误，属预期；
  合并后应 0 错误。
- 无匹配工具名返回 `null`，调用方决定是否回退到通用 `ToolCallRow`。
