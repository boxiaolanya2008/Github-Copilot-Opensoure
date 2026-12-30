# R4-23 研究：对话错误行与重试状态（ConversationErrorRow）

原版依据只读 bundle（`github-app-no-soure/files/github-exe-extracted/assets/`）：

- `useConversationTaskOpener-Bff7rtj7.js`
  - `b_e(message)`：按 `zC(message)`（错误分类）分发：`quota` 渲染 `Mge`（`data-testid="quota-error-row"`），`error` 渲染 `n_e`（`data-testid="system-error-row"`，外层包 `[data-agent-system-error]`）。
  - `Mge({ summary, rawError, open, onOpenChange })`：警告三角图标 `Th`（`text-attention`，size 12）；`summary` 文本；`jge(rawError)` 从 `/reset in ([^.]+?)(?:\s+or\s|\.|$)/i` 提取并显示 `Resets in <x>`（`text-disabled`），展开后隐藏；折叠头 `MT`（`expanded` + `onToggle` + `icon`），详情 `W8`（`open` 时渲染 `U8`）。
  - `n_e({ rawError, summary, action, sessionId, warning, policyHelperFailure, open, onOpenChange })`：
    - 先 `hl(rawError)` 解析 `{ summary, requestId }`，`summary ?? parsed.summary`。
    - 图标：warning 用 `Th`（`text-attention`），error 用 `Zm`（`text-danger`），无失败对象用 `Zm`（`text-muted`）；尺寸 12，容器 `size-3.5`、`mt-[3px]`。
    - 摘要与原始错误不同时（`J = !H && T !== V`）整行可点击切换，图标是按钮：`aria-label` 为 `Expand error details` / `Collapse error details`，`aria-expanded`，展开时 `data-panel-open=""`；点击行内 `a, button` 不触发。
    - 摘要 `span.break-words`，角色在 `announceOnMount` 默认真时为 `role="alert"`。
    - `Request ID: <id>` 附注：`data-coordinator-event-ancillary=""`、`mt-0.5 block text-caption text-disabled`。
    - 详情面板 `W8` + `U8`：外层 `group/error-panel mb-2 overflow-hidden rounded-medium border border-muted bg-muted`；头部 `Error details`（`text-body-small text-muted`）+ 复制按钮（`aria-label="Copy error details"`，hover/focus 显现，无 hover 设备常显）；正文 `max-h-96 overflow-auto p-4 pt-2`、`data-selectable="true"`、`pre.m-0 whitespace-pre-wrap break-all font-mono text-code-block leading-code-block text-default`。
  - `U8` 中复制按钮为 `tb`，`ariaLabel: "Copy error details"`、`description: "Copy error details"`。
  - 重试：`Couldn't retry this response. Try again.`（失败时 `role="alert"`、`text-body-small text-danger`）；重试按钮 `aria-label="Retry"`、`description="Retry with a different model"`、底部主按钮 `Retry response`；速率限制自动恢复横幅 `VCe`：标题 `Rate limit cleared — resuming session...` / `Couldn't resume automatically — retry manually` / `Rate limit reached — resuming in <t>`，按钮 `Cancel`（`data-testid="cancel-rate-limit-resume-button"`）、`Retry now`（`data-testid="retry-rate-limit-now-button"`，`aria-disabled` 进行中）、`Attempt N of 3.`。
- `useWebSocketTransport-B_zITPWP.js`（错误分类与解析，即 `hl`/`zC` 的实现来源）
  - `HLn(raw)`：去前缀 `Error: `；剥离末尾 `(Request ID: xxx)` 得 `requestId`；`KLn` 命中时返回重试耗尽摘要；否则去掉 `^\d{3}\s+` 状态码前缀，尝试 `qLn` 从 `{...}` 中取 `error.message` 或 `message` 作为 `summary`。
  - `KLn`（`ULn = /Failed to get response from the AI model; retried \d+ times/i`）：取 `Last error:` 之后文本，若命中 `WLn = /ETIMEDOUT|ECONNREFUSED|ECONNRESET|ENOTFOUND|EAI_AGAIN|ENETUNREACH|timed out|error sending request|connection (?:error|closed|refused|reset)|client error \(Connect\)/i` 则摘要 `Failed to connect to GitHub Copilot. Check your network connection and try again.`，否则 `GitHub Copilot didn't respond after several attempts. Try again in a moment.`。
  - `gRn`（`session.error` / `assistant.error`）：`message ?? error ?? "Unknown error"`；`AMt(errorType, errorCode, message)`（`errorType === "rate_limit"`、`EL(code)` 或 `/\b(?:no quota|quota.*exhaust)/i`）判定为 `kind: "rate-limit"`，摘要 `DMt(code)`，否则 `user_session_rate_limited`/`user_weekly_rate_limited` → `Usage limits reached`，其余 `Limit reached`。
  - `xMt` 错误码文案：`quota_exceeded: "Monthly AI credits exhausted"`、`session_quota_exceeded: "Session spending cap reached"`、`billing_not_configured: "Billing setup required"`、`additional_spend_limit_reached: "Additional usage limit reached"`。
  - 供应商侧文案：`oRn = "Your model provider rate limited this request."`、`sRn = "Limit reached"`、`cRn = "Your model provider didn't respond after several attempts. Try again in a moment."`。
  - 模型/内容类摘要（`session.warning` / content filter / truncation）：`$Ln`（上下文过多，`Run /context to review context usage and disable anything you don't need.`）、`nRn`（`Copilot couldn't respond because the response was blocked by content filtering. Try rephrasing your request and sending it again.`）、`iRn`（`Copilot's response was cut off because the model reached its output token limit. Ask Copilot to continue, or narrow your request.`）、`eRn`（`A hook blocked your message before it reached Copilot`）。
  - 失败工具文案（`Conversation-DTjFx5aJ.js` / `Cu`）：状态 `Failed`（`text-danger`）、`No error details`、`Raw error output`。
  - 兜底文案：`Unknown error`（`gRn`）、`No error details are available.`（`No error details` 相关空态）、`No error details`（工具输出）。
  - 其他逐字：`Failed to send message`、`Retry response`、`Try again`、`Check your connection and try again.`、`Provider connection is unavailable.`、`Session appears to have been interrupted.`、`Paused: GitHub API quota`、`AI credit limit reached`、`You've used 100% of your monthly AI credits allowance.`。
- `Conversation-DTjFx5aJ.js`：`Te?.kind === "message" && X ? mi(X) : null`（`mi` 即错误分类），`dn = un === "quota"`、`pn = un === "error"`；时间线侧边旧对话行用 `ModelChangeRow` 的 `system-error-row`，与 `n_e` 同 testid。

## 与需求的对应与差异

- 需求中提到的标题 `Unable to complete response` 在原版 bundle 中**不存在**（全量 grep `Conversation-*` / `useConversationTaskOpener` 无该字符串），因此未采用；原版实际使用的等价标题逐字取自上述 `KLn` / `cRn` / `xMt` / `Limit reached` / `Usage limits reached` / `Failed`，未知错误回退为解析出的原始消息或 `No error details are available.`。
- 原版 `ConversationErrorRow` 没有独立的 `onDismiss` 关闭按钮；本实现按 R4-23 契约补齐 `aria-label="Dismiss"` 的关闭图标按钮，原版 `Retry now` / `Retry response` 的重试语义合并为单按钮 `Try again`（`aria-label` 沿用原版 `Retry` 语义）。
- 原版重试进行中通过 `aria-disabled` + `aria-busy` 表达，本实现用原生 `disabled` + `aria-busy`，在 `onRetry` 返回 Promise 时保持禁用直到 settle；同步返回时立即复位；抛错时展示原版逐字 `Couldn't retry this response. Try again.`。
- 原版计费/上下文/内容过滤类警告来自事件流（`session.warning` / finish reason），本行只接收消息文本，故未伪造这些事件，只按文本内容做错误码 / 关键词 / JSON 解析分类；模型类消息若不命中任何规则则显示解析后的原始消息作为摘要（可读兜底）。
- 复制行为原版由 `tb` 剪贴板组件完成并显示复制提示；本实现直接调用 `navigator.clipboard.writeText`，成功后图标临时切换为对勾，`aria-label` 保持 `Copy error details`。
- 图标在原版为 `icons-BkU4bVZY.js` 的 `Zm`（错误）/`Th`（警告），本文件内联同尺寸 12、同色 `text-danger` / `text-attention` 的 SVG，未改动共享 `icons.tsx`。

## 验证

- `npx tsc --noEmit -p frontend/tsconfig.json` 通过。
