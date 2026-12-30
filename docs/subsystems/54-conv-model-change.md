# 54 — 会话模型变更行与系统错误行（R4-12）

子模块：`frontend/src/features/conversation/ModelChangeRow.tsx`

## 目的

对照原版 bundle 还原会话时间线中的系统行：

- 模型变更通知 `data-testid="model-change-notice"`（原版 `f5` / `l5`，文案生成 `cCe`、`sCe`、`tCe`、`aCe`、`eCe`、`rc`、`ec`、`tc`、`Qs`）。
- 系统错误行 `data-testid="system-error-row"`（原版 `n_e`，错误文本解析 `HLn`、限流摘要 `AMt` / `DMt`）。
- 其它系统通知 `data-testid="system-notice-row"`（保留既有出口）。

## 导出与 props 兼容

- 仍导出 `ModelChangeRow`（named + default）与 `ModelChangeRowProps`。
- 原有 `text`、`modelName`、`previousModelName`、`createdAt`、`kind` 语义不变：`text` 非空时优先显示；`kind="model_change"` → `model-change-notice`；`kind="error"` → `system-error-row`；其余 → `system-notice-row`。
- 新增可选结构化 props（`modelId`、`previousModelId`、`selectionReason`、`cause`、`observedUnderAuto`、`isPending`、`isQueued`、`isUnconfirmed`、`autoModelLabel`、`autoTier`、`previousAutoTier`、`staticAutoTiers`、`reasoningEffort`、`previousReasoningEffort`、`contextTier`、`contextSizeLabel`、`providerName`、`sensitiveDetailsHidden`、`hiddenModel`、`modelNameById`、`errorType`、`errorCode`、`warning`、`requestId`、`details`），调用方不传时走 `text` 兼容路径。
- 当前 `ConversationTimeline.tsx` 未在本任务 `files_owned` 内，仍只传 `text` / `kind` / `createdAt`；结构化 props 供后续接线与单测使用。

## DOM / 样式

模型变更行沿用原版 `l5` 结构并保留本仓库的外层行容器：

- 外层：`conversation-message-row`、`data-role="system"`、`data-entities="row"`。
- 内层：`data-testid="model-change-notice"`、`data-a11y-chat-announcement="model-change"`、`flex items-start gap-2 text-body-ui leading-body-ui text-muted`。
- 图标容器：`relative flex h-(--leading-body-ui) w-3.5 shrink-0 items-center justify-center`，使用现有 `ModelIcon`（size 14）。
- 正文：`div.min-w-0[data-selectable="true"]`；provider / context / autoTier / reasoningEffort 后缀布局与顺序同原版：` · provider`、` · context`、`text-disabled` 的 ` · autoTier`、空格 + `ms-1 text-disabled` 的 reasoning effort。
- 时间戳 `time` 为本仓库既有附加项（原版该行组件无时间戳）。

系统错误行：

- `data-testid="system-error-row"`、可选的 `data-policy-helper-severity`（warning 时）。
- 图标容器 `mt-[3px] flex size-3.5 shrink-0 items-center justify-center`，错误图标 `text-muted`，warning 图标 `text-attention`。
- 正文 `div.min-w-0[role="alert"]`，文本 `span.break-words[data-selectable="true"]`；`Warning: ` 前缀仅在 `warning` 时出现；`Request ID: ...` 为 `span[data-coordinator-event-ancillary]`、`mt-0.5 block text-caption text-disabled`。
- `details` 非空且与摘要不同时渲染可折叠 `details/summary`，`summary` 的 `aria-label` 为 `Plugin preparation warning details`（warning）或 `Expand error details`。

## 文案分支（逐字，来自原版）

模型变更前缀（`tCe`）：

| 条件 | 文案前缀 |
|---|---|
| `cause === 'rate_limit_auto_switch'` | `Limit reached. Model changed ${from}to ` |
| `cause === 'refusal_fallback'` | `Content policy refusal. Model changed ${from}to ` |
| `observedUnderAuto` | `${autoModelLabel ?? 'Auto'} switched ${from}to ` |
| `isUnconfirmed && !isPending && !isQueued` | `Changing model ${from}to ` |
| `isPending \|\| isUnconfirmed` | `${isQueued ? 'Queued: ' : ''}Model will change ${from}to ` |
| 默认 | `Model changed ${from}to ` |

其中 `from` 仅在上一模型存在、非 Auto、且与新模型 id/显示名不同时为 `from ${previousDisplay} `；否则为空。`observedUnderAuto` 且非 `selectionReason` 时，尾部追加 ` to match task complexity.`。

模型变更目标显示（`tc` / `Zs` / `QSe`）：

- `modelId === 'auto'` → `${autoModelLabel ?? 'Auto'}`；`autoTier` 作为独立 `autoTierLabel` 展示。
- 非 Auto → 模型显示名；长上下文 `contextTier === 'long_context'` 时 `contextLabel` 为 `<N> context` 或 `Long context`；`reasoningEffort` 为 `Extra High`（xhigh）或首字母大写（Low / Medium / High 等）；provider 标签为 ` · ${providerName}`。

属性变化同模型分支（`eCe`）：

- Auto 模型仅层级变化：`${autoModelLabel ?? 'Auto'} effort changed to ${tier}` / `will change to ${tier}`（targetOnly，不显示 from）。
- 非 Auto 仅推理强度变化：`Reasoning effort changed from ${prev} to ${next}` / `Reasoning effort will change from ${prev} to ${next}`；无旧值时 `Reasoning effort set to ${next}` / `Reasoning effort will be set to ${next}`。
- 多项以 `. ` 连接；排队时前缀 `Queued: `；`reasoningEffort === 'none'` 视为无变化。
- Auto 层级显示：`efficiency → Standard`、`balance → High`（`staticAutoTiers` 时 `Standard`）、`intelligence → Max`（`staticAutoTiers` 时 `High`）、其它 prettify。

`selectionReason` 分支（`aCe` / `rc`）：

- 将 reason 中出现的模型 id 替换为模型显示名（带边界规则，已出现显示名则不重复替换）。
- `sensitiveDetailsHidden` 且模型隐藏 / id 以 `-local` 结尾 → `${autoModelLabel ?? 'Auto'} selected Hidden Model.`。
- 有可用的前一模型标签时追加 ` · From ${previousLabel}`。

系统错误行文案（`n_e` / `HLn` / `gRn`）：

- 去掉前导 `Error: `；从末尾提取并移除 `(Request ID: ...)`，单独显示为 `Request ID: <id>`。
- 摘要优先取显式 `requestId` prop 或文本尾部 Request ID。
- 限流：`errorType === 'rate_limit'`、`errorCode` 命中配额集合或文本含 `no quota` / `quota.*exhaust`：`quota_exceeded → Monthly AI credits exhausted`、`session_quota_exceeded → Session spending cap reached`、`billing_not_configured → Billing setup required`、`additional_spend_limit_reached → Additional usage limit reached`、`user_session_rate_limited` / `user_weekly_rate_limited → Usage limits reached`，其余 `Limit reached`。
- `Failed to get response from the AI model; retried N times`：`Last error:` 命中网络错误模式 → `Failed to connect to GitHub Copilot. Check your network connection and try again.`，否则 `GitHub Copilot didn't respond after several attempts. Try again in a moment.`。
- 否则尝试解析文本中的 JSON 对象，取 `error.message` 或 `message`；再否则去掉前导三位状态码；否则显示原文。
- `warning` 时前缀 `Warning: `。

## 已知差异（相对原版）

- 原版模型图标 `wS` 为按 modelId 选择的模型专属图标并带 `forceGeneric`（隐藏模型）；本仓库 `icons.tsx` 只有通用 `ModelIcon`，且本任务不拥有 `icons.tsx`，故统一使用 `ModelIcon size={14}`。
- 原版模型显示名由完整模型目录 + provider 映射（`Zs` / `KSe` / `Gs`）计算，并支持 Auto 解析到具体模型（`Auto → <resolved>`）；本组件只接受调用方提供的 `modelNameById` / `modelName`，不内置模型目录；`Auto → resolved` 未接线。
- 原版隐藏模型替换用 `qs` 生成的 `Hidden Model N` 与敏感字段清理；本组件只处理 `Hidden Model` 字样与 `-local` 后缀。
- 原版 `ll` 错误正文用 `MarkdownLite` 渲染，且带 action 链接（`Review context usage`、`Compact conversation`、`Open MCP settings` 等）与 policy-helper 详情组件；本组件仅渲染纯文本、可选折叠详情与 Request ID，不触发 RPC 动作（这些原版字符串仍记录在 `docs/research/54-conv-model-change.md`）。
- 原版模型变更行无 createdAt 时间戳；本组件保留既有时间戳显示以兼容现有列表。
- 原版 `l5` 的 `data-a11y-chat-announcement` 通常由 `announce` 传入；本组件对 model_change 固定 `model-change`，与既有实现一致。

## 验证

```bash
npx tsc --noEmit -p frontend/tsconfig.json
```

通过（无类型错误）。

相关研究记录见 `docs/research/54-conv-model-change.md`。
