# Subsystem 54 — 会话工具审批与权限确认（ToolApprovalCard / PermissionPrompt）

会话内工具调用的审批状态卡片，以及通用的权限确认对话框。原版依据与逐字文案见 `docs/research/54-conv-approvals.md`。

## 文件

| 路径 | 作用 |
|---|---|
| `frontend/src/features/conversation/PermissionPrompt.tsx` | 模态权限确认对话框：`alertdialog` / `aria-modal`、允许/始终允许/拒绝、记忆复选框、Escape 关闭与焦点归还 |
| `frontend/src/features/conversation/ToolApprovalCard.tsx` | 工具审批卡片：待审批（`Approval needed`）、命令/文件/参数摘要、Approve/Deny（loading 禁用）、已批准/已拒绝状态 |
| `docs/research/54-conv-approvals.md` | 原版 bundle 依据、逐字文案与差异说明 |
| `docs/subsystems/54-conv-approvals.md` | 本文档 |

## 导出契约

```ts
export interface PermissionPromptProps {
  open: boolean;
  title: string;
  description?: string;
  detail?: ReactNode;
  rememberLabel?: string;          // 默认 "Don't ask again"
  onAllow?: (remember: boolean) => void;
  onDeny?: () => void;
  onClose?: () => void;
  className?: string;
}
export function PermissionPrompt(props: PermissionPromptProps): JSX.Element | null;
```

```ts
export interface ToolApprovalCardProps {
  message: ConversationMessage;
  className?: string;
  onApprove?: () => void;
  onDeny?: () => void;
}
export function ToolApprovalCard(props: ToolApprovalCardProps): JSX.Element;
```

## PermissionPrompt 行为

- `open === false` 时返回 `null`；`open === true` 时渲染固定遮罩 + `surface-overlay` 对话框面板。
- 无障碍属性：`role="alertdialog"`、`aria-modal="true"`、`aria-labelledby` 指向标题、`aria-describedby` 在有 `description` 时指向说明；详情区 `role="region" aria-label="Permission details"`。
- 交互：
  - 打开时聚焦标题（`tabIndex={-1}`）；Tab / Shift+Tab 在对话框内可聚焦元素间循环。
  - `Escape` 触发 `onClose`；右上角关闭按钮（仅提供 `onClose` 时渲染）同样触发 `onClose`。
  - 关闭或卸载时恢复打开前的焦点元素（`previous.focus({ preventScroll: true })`，要求元素仍连接在文档中）。
  - 每次打开重置记忆复选框为未勾选。
- 按钮：
  - 主按钮：未勾选记忆时显示 `Allow`，勾选后显示 `Always allow`；点击调用 `onAllow(remember)`。
  - 次按钮：`Deny`，点击调用 `onDeny()`。
  - `rememberLabel` 为空字符串时不渲染复选框；主按钮文案保持 `Allow`，`onAllow(false)`。

## ToolApprovalCard 行为

- 通过 `ConversationMessage` 的 `toolName`/`arguments`/`content`/`status` 渲染，不依赖后端额外字段。
- 工具归类与 `ToolCallRow` 相同（bash / write / read / search / generic），标题取原版权限文案：`Run this command`、`Write this file`、`Read this file`、`Run this tool`。
- 摘要区依次展示：工具名与 `description`/`title`、命令块（`$ ` 前缀）、文件摘要（`File change` 或 `File read` + 文件名，`title` 带完整路径）、参数 JSON（无命令/路径时）、`message.content` 兜底（无参数时）。
- 状态映射：
  - `message.status` 归一化为小写后匹配 `approve*`/`allow*` → `Approved`；`deny*`/`reject*`/`decline*`/`permission_denied` → `Denied`；空或 `pending`/`await*`/`required`/`requested`/`confirm*` 及其他 → 待审批 `Approval needed`。
  - 本地决策状态（回调完成后设置）优先于 `message.status`。
- 待审批时显示 `Approve`（主按钮）与 `Deny` 按钮；回调执行中两者禁用，按钮内显示 spinner，下方显示 `Sending your response…`；成功 resolve 后切到本地 `Approved`/`Denied`；reject 时清除 loading、保持待审批可重试。
- 非待审批时隐藏操作按钮，底部展示状态结果说明（已批准 `${title} approved.`，已拒绝原版拒绝文案 `Don’t ...`）。
- 测试锚点：`tool-approval-card`（`data-approval-status` = `pending | approved | denied`）、`tool-approval-status`、`tool-approval-command`、`tool-approval-file`、`tool-approval-arguments`、`tool-approval-summary`、`tool-approval-approve`、`tool-approval-deny`、`tool-approval-response-pending`、`tool-approval-result`。

## 接入说明

- 本子系统未修改 `frontend/src/features/conversation/index.ts`（归其他任务），当前需要直接按路径导入：`@/features/conversation/ToolApprovalCard`、`@/features/conversation/PermissionPrompt`。
- 会话时间线的渲染分派（哪些 `kind`/`status` 的 `ConversationMessage` 使用 `ToolApprovalCard`）留给会话时间线宿主接入；两者均不依赖 `types.ts`、`icons.tsx` 的改动。

## 验证

```bash
npx tsc --noEmit -p frontend/tsconfig.json
```
