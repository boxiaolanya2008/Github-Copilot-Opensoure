# S56 子系统 — 会话审批卡片（R6-04）

实现文件：`frontend/src/features/conversation/ToolApprovalCard.tsx`。
调研记录：`docs/research/56-conv-approvals.md`；前序记录：`docs/research/54-conv-approvals.md`。
原版依据：`StartupPermissionPrompt-B3VSX06M.js`（`hi`/`fi`/`gi`/`oi`/`ui`/`di`）、
`useConversationTaskOpener-Bff7rtj7.js`（`Qk`/`MT`/`nZ`）、`cloudProjectInbox-JCAY9VLq.js`、
`styles/original/startup-permission-prompt.css`、`app-base.part*.css`。

## 1. 职责

- 在会话时间线内渲染工具审批卡片：按工具名归类显示原版标题、状态标签、命令/文件详情与 `Approve` / `Deny` 操作。
- 不显示参数 JSON 与工具名等多余元数据。
- 纯展示组件，不修改 `types.ts` / `index.ts` / `toolRegistry.tsx`。

## 2. 导出与契约

```ts
export interface ToolApprovalCardProps {
  message: ConversationMessage;
  className?: string;
  onApprove?: () => void;
  onDeny?: () => void;
}
export function ToolApprovalCard(props: ToolApprovalCardProps): JSX.Element;
```

## 3. 文案归类（原版 `hi`）

| 工具名集合 | 标题 | 拒绝文案 | 图标 |
|---|---|---|---|
| `bash` / `shell` / `terminal` / `command` / `run_command` / `execute` / `powershell` / `cmd` | `Run this command` | `Don’t run this command` | `TerminalIcon` |
| `edit` / `write` / `write_file` / `create_file` / `apply_patch` / `str_replace_editor` / `create` | `Write this file` | `Don’t write this file` | `FileIcon` |
| `view` / `read` / `read_file` / `open_file` / `cat` / `inspect` / `list_dir` / `list_files` / `ls` / `list` | `Read this file` | `Don’t read this file` | `FileIcon` |
| `grep` / `search` / `search_files` / `find` / `glob` | `Run this tool` | `Don’t run this tool` | `SearchIcon` |
| `mcp__*` / `mcp.*` / `mcp_*` / `mcp` 或消息带 `mcpServerName` | `Use this MCP tool` | `Don’t use this MCP tool` | `McpIcon` |
| 其他 | `Run this tool` | `Don’t run this tool` | `ToolIcon` |

## 4. 行为

- 状态映射：`approve*` / `allow*` → `Approved`；`deny*` / `reject*` / `decline*` → `Denied`；其余 → `Approval needed`。
- 详情区：有命令时渲染 `tool-approval-command`（`$ command`）；有路径时渲染 `tool-approval-file`
  （`File change` / `File read` + 文件名）；无命令/路径且 `message.content` 为非 JSON 纯文本时渲染 `tool-approval-summary`。
- 参数 JSON（`tool-approval-arguments`）与工具名元数据行已移除。
- 待审批：`tool-approval-approve`（`Approve`，主按钮）/ `tool-approval-deny`（`Deny`，默认按钮）；回调执行期间禁用、
  显示 spinner 与 `tool-approval-response-pending`（`Sending your response…`）；resolve 后进入本地 `approved` / `denied`，
  reject 时恢复待审批可重试。完成后显示 `tool-approval-result`（`${title} approved.` 或 `${denyLabel}.`）。
- 根：`tool-approval-row` → `tool-approval-card[role="group"]`（`aria-label="${title}: ${ToolLabel}"`、`data-approval-status`、`data-tool-name`）。

## 5. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`：通过。
- `npx vitest run tests/conversation-tools.test.ts`：18 passed / 15 skipped。
