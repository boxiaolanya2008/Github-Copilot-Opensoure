# 54 — 会话工具审批卡片与权限确认提示（R4-16）

本文件记录工具审批（`ToolApprovalCard`）与权限确认提示（`PermissionPrompt`）的原版 bundle 依据、逐字文案与重建差异。
对应子系统文档：`docs/subsystems/54-conv-approvals.md`。

## 1. 原版依据

只读素材来自 `github-app-no-soure/files/github-exe-extracted/assets/`：

| 文件 | 用途 |
|---|---|
| `StartupPermissionPrompt-B3VSX06M.js` | 权限提示主体：`ea`（权限卡片）、`Qi`（沙箱绕过确认）、`Gi`（分发 remoteResult / remoteOptions / sandbox bypass）、`Ki`（工具结果确认 `tool-result-confirmation-prompt`）、`Kr`（响应发送状态）、`hi`/`fi`/`gi`（标题与按钮文案）、`zi`（Won’t ask again 说明）、`Ai`/`Di`（自动安全评估标签） |
| `DontAskAgainCheckbox-QYwLbL_x.js` | 复选组件：`Checkbox` + `Label`（`mt-1`），外层 `mt-2 text-muted`，标签文字 `font-normal text-muted`；调用方文案形如 `Don't ask again when closing terminals` / `Don't ask again when deleting views` |
| `useDontAskAgain-iDz7n_4L.js` | 记忆复选框状态 hook：`useState(false)`，当目标 `e !== o` 时重置为 `e`，且 `e` 为真时取消勾选 |
| `permissionModeStore-COTkSL_y.js` | 仅导出 permission mode 相关键与 `sessionAsksForApproval`，本任务未直接引用 |
| `Conversation-DTjFx5aJ.js` | 会话时间线引用 `StartupPermissionPrompt-B3VSX06M.js`、`pendingDecisionItem-lY1Pcc3C.js`、`pendingDecisionNavigationStore-B8oxwSVg.js`；权限提示作为时间线内联待决卡片（`data-pending-decision-prompt-frame`）渲染，并非模态弹窗 |
| `pendingDecisionItem-lY1Pcc3C.js` | 待决卡片框架（`role="group"`、`data-pending-decision-prompt-frame`）与选项行样式 |
| `cloudProjectInbox-JCAY9VLq.js` | 待审批状态标签 `Approval needed` |

## 2. 原版逐字文案（提取结果）

权限标题与按钮由 `fi(allow, verbPhrase, noun, subject)` 生成：

| 权限类型 `kind` | 标题（`allow`） | 拒绝（`Don’t ${verbPhrase}`） | 始终允许（session） |
|---|---|---|---|
| `commands`（单个） | `Run this command` | `Don’t run this command` | `Always allow this command for this session` |
| `commands`（多个） | `Run these commands` | `Don’t run these commands` | `Always allow these commands for this session` |
| `write` | `Write this file` | `Don’t write this file` | `Always allow file writes for this session` |
| `read` | `Read this file` | `Don’t read this file` | `Always allow file reads for this session` |
| `path` | `${n} ${this path/these paths}`（`n` 来自 `_i(accessKind)`） | `Don’t ${n.toLowerCase()} …` | `Always allow ${t} for this session` |
| `mcp` | `Use this MCP tool` | `Don’t use this MCP tool` | `Always allow this MCP tool for this session` |
| `url` | `Access this URL` | `Don’t access this URL` | `Always allow ${hostname} for this session` |
| `memory` | `Store this memory` / `Vote on this memory` | `Don’t update memory` | `Always allow memory updates for this session` |
| `custom-tool` | `Run this tool` | `Don’t run this tool` | `Always allow this tool for this session` |
| `hook` | `Run this tool` | `Don’t run this tool` | `Always allow this tool for this session` |

位置级始终允许统一为 `Always allow ${n} for this location`。

权限卡片其余文案：

- 详情区：`role="region"`、`aria-label="Permission details"`、`data-testid="permission-prompt-details"`；标题区 `aria-label="Permission title"`、`data-testid="permission-prompt-title"`。
- 容器：`data-testid="permission-prompt"`，响应区 `permission-response-error` / `permission-response-pending`。
- 响应状态：`Sending your response…`、`Waiting for Copilot to continue…`、`Couldn't send your response. Check your connection and try again.`
- 发送失败提示：`Permission Denied`（令牌 `permissionDenied`）之外，状态标签使用 `Approved` / `Denied`（bundle 均存在）。
- 始终允许说明（`zi` 输出，前缀统一 `Won’t ask again for`）：
  - `Won’t ask again for this exact command <code>`
  - `Won’t ask again for <code1>, <code2>`
  - `Won’t ask again for <server>/<tool>`
  - `Won’t ask again for the <tool> tool`
  - `Won’t ask again to write files in this run`
  - `Won’t ask again for <hostname>`
  - `Won’t ask again for memory updates`
  - `Won’t ask again for workflow approval <key>`
- Hook 标识：`Hook approval`；上传型 hook 特判 `Upload a separate copy`。
- 键盘提示：`Esc` 关闭/拒绝，`⏎` 确认；选项序号由 `pendingDecisionItem` 渲染（`Option N of M`）。
- 自动安全评估（`Ai`）：
  - `Considered safe` — `This ${t} was considered safe to run.`
  - `Needs review` — `Automatic safety review did not approve this ${t}. Review it carefully before running.`
  - `Not auto-approved` — `This ${t} is not covered by automatic approval. Review it before running.`
  - `Not assessed` — `This ${t} could not be assessed automatically. Review it before running.`
- 沙箱绕过确认（`Qi`）：标题 `Run outside the sandbox?`、说明 `This request would run without local sandbox protections.`、按钮 `Keep sandbox on` / `Disable sandbox and run` / `More options`、`Disabling sandbox...`。
- 工具结果确认（`Ki`，`tool-result-confirmation-prompt`）：标题 `Review result from ${toolName}`、说明 `The tool has run. Approve its result before Copilot continues.`、按钮 `Approve result` / `Deny result`（`confirm_tool_call` 帧，`result_confirmation: true`）。
- 待审批状态标签：`Approval needed`（`cloudProjectInbox` 的 `approval` 状态标签）；工具审批列表相关文案 `permission-option-${id}`、`permission-allow`、`permission-always-session`、`permission-always-location`、`permission-deny`、`permission-deny-with-feedback`。

## 3. 重建实现映射

### 3.1 `PermissionPrompt.tsx`

- 导出契约：`export function PermissionPrompt({ open, title, description, detail, rememberLabel, onAllow, onDeny, onClose, className }: PermissionPromptProps)`，`PermissionPromptProps` 一并导出。
- 默认 `rememberLabel = "Don't ask again"`（取自原版 `DontAskAgainCheckbox` 调用文案模式），`detail` 支持 `ReactNode` 或字符串（字符串按代码块渲染，对应原版 `ai` 的 `<pre>`/`code` 详情）。
- 按钮：`Allow`（主按钮，未勾选记忆时）/ `Always allow`（勾选 `rememberLabel` 后主按钮文案切换，调用 `onAllow(true)`）/ `Deny`；点击 `onAllow(remember)` 或 `onDeny()`。
- 无障碍与交互：`role="alertdialog"`、`aria-modal="true"`、`aria-labelledby`、`aria-describedby`、`role="group"` 操作区；打开时标题获得焦点；`Escape` 调用 `onClose`；Tab 在对话框内循环；关闭或卸载时把焦点还给打开前的元素；每次打开重置记忆复选框（对应原版 `useDontAskAgain` 的重置语义）。

### 3.2 `ToolApprovalCard.tsx`

- 导出契约：`export function ToolApprovalCard({ message, className, onApprove, onDeny }: { message: ConversationMessage; className?: string; onApprove?: () => void; onDeny?: () => void })`，`ToolApprovalCardProps` 一并导出。
- 按 `message.toolName` 归类（与 `ToolCallRow` 保持同一组工具名集合）选择原版 `hi()` 文案：`bash/shell/...` → `Run this command`、`edit/write/...` → `Write this file`、`view/read/...` → `Read this file`、搜索类 → `Run this tool`（搜索图标），其余 → `Run this tool`。
- 摘要内容：工具名、`arguments.description/title`、命令块（`$ command`，`data-testid="tool-approval-command"`）、文件摘要（`File change` / `File read` + 文件名，`data-testid="tool-approval-file"`）、无命令/路径时展示参数 JSON、最后兜底展示 `message.content`。
- 状态由 `message.status` 映射：`approved/allowed/allow-once/approve-for-session/...` → `Approved`；`denied/rejected/decline/...` → `Denied`；其余（含空、`pending`、`awaiting_approval`）→ `Approval needed`。
- 待审批：`Approve` / `Deny` 按钮（`data-testid="tool-approval-approve"` / `tool-approval-deny"`）；回调执行期间两按钮禁用并显示 spinner 与 `Sending your response…`（原版 `permission-response-pending` 文案）；回调 resolve 后本地进入 `Approved` / `Denied` 状态，reject 时回到待审批可重试。回调缺省时仍可切换本地状态。
- 已批准/已拒绝：不再渲染操作按钮，展示状态徽标与结果说明（`${title} approved.` 或原版拒绝文案 `Don’t ...`）。

## 4. 与原版的差异（有意为之）

1. **呈现形态**：原版权限提示是内联待决卡片（`data-pending-decision-prompt-frame`，`role="group"`，无 `aria-modal`），位于会话时间线内并支持数字键/Enter/Esc 快捷键与内联拒绝反馈输入框；本次按任务契约实现为可复用的模态对话框（`role="alertdialog"` + `aria-modal="true"`、Escape 关闭、焦点归还、Tab 循环），未实现内联拒绝反馈文本框与数字快捷键。
2. **选项布局**：原版为纵向四按钮（Allow / Always allow session / Always allow location / Deny）；本次收敛为 `Allow`（勾选记忆后变 `Always allow`）/ `Deny` 加 `Don't ask again` 复选框，`Always allow ... for this location` 文案未进入本组件。
3. **工具审批卡片**：原版没有独立命名的 `ToolApprovalCard` 组件（工具结果确认是 `Ki`，权限卡片是 `ea`）；本组件把 `hi()` 标题文案与 `Approval needed` 状态标签组合成会话内联审批卡，不包含自动安全评估区、hook 标签、沙箱绕过与 remote result/options 分支。
4. **已批准/已拒绝**：原版通过 socket 响应状态和解禁后移除提示；本组件增加本地决策状态，以便不接后端时也能展示 `Approved` / `Denied`。
5. **关闭行为**：原版 Esc 等价于拒绝（`I` 调用 `Hi(n,'reject')`）；本次 `Escape` 只调用 `onClose`（不自动拒绝），由宿主决定关闭语义。
