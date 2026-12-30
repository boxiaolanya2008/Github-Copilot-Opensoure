# 56 — 会话审批卡片原版核对（R6-04）

本文记录 `frontend/src/features/conversation/ToolApprovalCard.tsx` 对照原版 bundle 的收敛结果。
原版素材目录：`github-app-no-soure/files/github-exe-extracted/assets/`（只读）。

## 1. 原版文件清单与依据

| 文件 | 关键符号 / 文案 | 用途 |
|---|---|---|
| `StartupPermissionPrompt-B3VSX06M.js` | `hi`（允许标题与拒绝文案）、`fi`、`gi`（详情标题）、`oi`（参数详情：`fn` 代码块 + 可选 `otherArguments`）、`ui`/`di`（`permission-prompt-details` / `permission-prompt-title`）、`Ki`（`tool-result-confirmation-prompt`） | 审批标题、命令/文件详情、拒绝文案 |
| `useConversationTaskOpener-Bff7rtj7.js` | `MT`/`un`（折叠行）、`Qk`/`gse`（状态行）、`nZ`（错误体） | 卡片行与详情面板结构 token |
| `Conversation-DTjFx5aJ.js` | `pendingDecisionItem` 内联待决卡片宿主 | 时间线内联呈现 |
| `useWebSocketTransport-B_zITPWP.js` | `confirm_tool_call`、`result_confirmation`、`permission-*` 响应 | 审批响应协议 |
| `cloudProjectInbox-JCAY9VLq.js` | 状态标签 `Approval needed` | 待审批状态文字 |
| `styles/original/startup-permission-prompt.css` | 权限提示布局与滚动容器类 | 卡片样式 |
| `styles/original/app-base.part*.css` | `button-primary-*`、`button-default-*`、`text-body-ui`、`text-body-small`、`text-danger`、`rounded-large`、`border-default` 等 | 按钮与卡片 token |

## 2. 原版逐字文案

`fi(allow, verbPhrase, noun, subject)` 生成 `don’t ${verbPhrase}`：

| 工具种类 | 标题 | 拒绝文案 |
|---|---|---|
| 命令类 | `Run this command` | `Don’t run this command` |
| 写文件 | `Write this file` | `Don’t write this file` |
| 读文件 | `Read this file` | `Don’t read this file` |
| MCP 工具 | `Use this MCP tool` | `Don’t use this MCP tool` |
| 其他 / 搜索 | `Run this tool` | `Don’t run this tool` |

- 状态标签：`Approval needed` / `Approved` / `Denied`。
- 响应中：`Sending your response…`；`Approve` / `Deny` 操作按钮。

## 3. R6-04 重建实现与清理

- 只保留原版交互与文案：
  - 标题与图标按 `actionCopyFor()` 归类（bash / write / read / search / mcp / generic）；
  - 状态标签 `tool-approval-status`（`Approval needed` / `Approved` / `Denied`）；
  - 详情区仅在存在命令、文件或纯文本摘要时渲染：命令块 `tool-approval-command`（`$ command`）、文件摘要
    `tool-approval-file`（`File change` / `File read` + 文件名）、纯文本摘要 `tool-approval-summary`；
  - 待审批按钮 `tool-approval-approve`（`Approve`）/ `tool-approval-deny`（`Deny`），提交中禁用 + spinner +
    `tool-approval-response-pending`（`Sending your response…`）；完成后 `tool-approval-result`。
- **移除**：
  - 参数 JSON 代码块 `tool-approval-arguments`（原 `JSON.stringify(args, null, 2)`）；
  - 工具原始名称/描述元数据行（可见的裸 `message.toolName` 与 `description`）；
  - 当 `message.content` 为 JSON 文本时不再作为摘要输出（`isJsonText()` 过滤）。
- 保留根 `tool-approval-row` / `tool-approval-card`（`role="group"`、`aria-label`、`data-approval-status`、`data-tool-name`）
  与回调契约 `onApprove` / `onDeny`。

## 4. 与原版的差异

1. 原版权限卡片 `ea` 有多种权限类型与 `Always allow … for this session/location`、自动安全评估、沙箱绕过等分支；
   重建按任务契约收敛为工具审批内联卡片 `ToolApprovalCard`，仅保留五类标题与拒绝文案。
2. 原版通过 socket 响应更新状态；重建额外支持本地决策态（无回调时也能切换 `Approved` / `Denied`）便于独立渲染。
3. 原版命令行详情支持 `otherArguments` JSON 与语法高亮；按 R6-04 要求移除参数 JSON，命令仍以 `$ ` 前缀等宽文本展示。
4. `mcpServerName` 字段仅用于判定 MCP 文案，不在界面展示。

## 5. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`：0 退出码。
- `npx vitest run tests/conversation-tools.test.ts`：18 passed / 15 skipped。
