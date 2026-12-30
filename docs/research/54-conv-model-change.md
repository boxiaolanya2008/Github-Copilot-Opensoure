# 54 — 模型变更行与系统错误行原版对照（R4-12）

## 1. 原版来源

只读数据目录：`github-app-no-soure/files/github-exe-extracted/assets`。

| 文件 | 相关内容 |
|---|---|
| `useConversationTaskOpener-Bff7rtj7.js` | `f5`（模型变更行组件，调用 `tr`/`cne`/`Uu`/`el`/`Wee`）、`l5`（`model-change-notice` 行渲染，`flex items-start gap-2 text-body-ui leading-body-ui text-muted`、`h-(--leading-body-ui) w-3.5`、`div.min-w-0[data-selectable=true]`、`data-a11y-chat-announcement`）、`n_e`（`system-error-row`）、`p_e`（selectionReason 中模型名高亮）、`dge`（`pending-compaction-notice`，`Will compact conversation`）。 |
| `useWebSocketTransport-B_zITPWP.js` | `tCe`（模型变更前缀）、`sCe` / `cCe`（完整文案与标签）、`aCe` / `rCe`（selectionReason）、`rc`（`From` 前模型）、`eCe`（effort/auto tier 变化）、`tc` / `QSe` / `Zs` / `KSe` / `Xs` / `ec` / `Qs`（显示名与标签）、`HLn` / `qLn` / `KLn`（错误摘要解析）、`gRn` / `mRn` / `AMt` / `DMt`（session error/warning 与限流摘要）、错误文案常量（`QLn`、`$Ln`、`eRn`、`tRn`、`nRn`、`rRn`、`iRn`、`aRn`、`oRn`、`sRn`、`cRn`、`xMt`）。 |

## 2. 原版关键代码摘录

```js
// tCe：模型变更前缀
function tCe(e,t,n){let r=t?`from ${t} `:``;return e.cause===`rate_limit_auto_switch`?`Limit reached. Model changed ${r}to `:e.cause===`refusal_fallback`?`Content policy refusal. Model changed ${r}to `:e.observedUnderAuto?`${n.autoModelLabel??`Auto`} switched ${r}to `:e.isUnconfirmed&&!e.isPending&&!e.isQueued?`Changing model ${r}to `:e.isPending||e.isUnconfirmed?`${e.isQueued?`Queued: `:``}Model will change ${r}to `:`Model changed ${r}to `}
```

```js
// cCe：完整模型变更文案与标签
function cCe(e,t=[],n={}){
  let r=oCe(e,n), i=e.previousModel?nc(e.previousModel,t):void 0, a=nc(e.newModel,t);
  if(i&&i.modelId===a.modelId){
    let t=eCe(i,a,e.isPending===!0||e.isUnconfirmed===!0,r);
    if(t.length>0)return{text:`${e.isQueued?`Queued: `:``}${t.join(`. `)}`,contextLabel:null,reasoningEffortLabel:null,autoTierLabel:null,providerLabel:null}
  }
  let{base:o}=tc(a,t,r), s=tCe(e,rc(e,t,r),r), c=B(a.modelId),
    l=!c&&a.reasoningEffort?Qs(a.reasoningEffort):null,
    u=c&&a.autoTier?ec(a.autoTier,r.autoTierCatalog,r.staticAutoTiers,r.managedAutoTier):null,
    d=!c&&a.contextTier===`long_context`?XSe(a.modelId,t)??`Long context`:null,
    f=!(r.sensitiveDetailsHidden&&iCe(a.modelId,t,r))&&r.providerNameById?ESe(a.modelId,r.providerNameById):null;
  return{text:e.observedUnderAuto?`${s}${o} to match task complexity.`:`${s}${o}`,contextLabel:d,reasoningEffortLabel:l,autoTierLabel:u,providerLabel:f}
}
```

```js
// f5 渲染顺序：selectionReason 优先，否则 text + provider + context + autoTier + reasoning effort
P = N ? [N, j ? ` · From ${j}` : null] : [C, D ? ` · ${D}` : null, w ? ` · ${w}` : null, E ? <span className="text-disabled">{` · ${E}`}</span> : null, T ? <> <span className="ms-1 text-disabled">{T}</span></> : null]
```

```js
// eCe：推理强度 / Auto effort 变化
function eCe(e,t,n,r){let i=[];for(let a of $Se){let{value:o,key:s,targetOnly:c}=a,l=a.label(r),u=o(t,r),d=o(e,r);!u||(s?s(t)===s(e):u===d)||i.push(n?c?`${l} will change to ${u}`:d?`${l} will change from ${d} to ${u}`:`${l} will be set to ${u}`:c?`${l} changed to ${u}`:d?`${l} changed from ${d} to ${u}`:`${l} set to ${u}`)}return i}
```

```js
// n_e：system-error-row 摘要、Request ID、折叠与 aria
<div ref={re} data-testid="system-error-row" data-policy-helper-severity={X} className={ie}>
  <div className="flex w-full items-start gap-2 text-body-ui leading-body-ui text-muted ...">
    <span className="mt-[3px] flex size-3.5 shrink-0 items-center justify-center">{q}</span>
    <div className="min-w-0" role="alert">
      <span className="break-words" data-selectable="true">{h ? `Warning: ${T}` : T}</span>
      ...
      <span data-coordinator-event-ancillary="" className="mt-0.5 block text-caption text-disabled">{`Request ID: `}{w}</span>
    </div>
  </div>
</div>
```

## 3. 全部文案分支清单

### 3.1 模型变更前缀（`tCe`）

1. `Limit reached. Model changed ${from}to ${target}`（`cause === 'rate_limit_auto_switch'`）
2. `Content policy refusal. Model changed ${from}to ${target}`（`cause === 'refusal_fallback'`）
3. `${Auto} switched ${from}to ${target}`（`observedUnderAuto`）
4. `Changing model ${from}to ${target}`（`isUnconfirmed && !isPending && !isQueued`）
5. `Queued: Model will change ${from}to ${target}`（`isPending || isUnconfirmed` 且 `isQueued`）
6. `Model will change ${from}to ${target}`（`isPending || isUnconfirmed` 且非 queued）
7. `Model changed ${from}to ${target}`（默认）
8. `${observedUnderAuto 文案} to match task complexity.`（`observedUnderAuto` 后缀）

`from` = `from ${previousDisplay} `，仅当前模型存在、非 `auto`、id 与目标不同且显示名不同时出现。

### 3.2 同模型属性变化（`eCe`）

1. `${Auto} effort changed to ${tier}` / `${Auto} effort will change to ${tier}`（Auto 层级，targetOnly）
2. `Reasoning effort changed from ${prev} to ${next}`
3. `Reasoning effort will change from ${prev} to ${next}`
4. `Reasoning effort set to ${next}`
5. `Reasoning effort will be set to ${next}`
6. 多项以 `. ` 连接；`isQueued` 时前缀 `Queued: `。

推理强度显示（`Qs`）：`xhigh → Extra High`，其余首字母大写（`minimal → Minimal`、`low → Low`、`medium → Medium`、`high → High`、`max → Max`）。
Auto 层级显示（`ec`）：默认 `efficiency → Standard`、`balance → High`、`intelligence → Max`；`staticAutoTiers` 时 `efficiency → Standard`、`balance → Standard`、`intelligence → High`；其它 `JSe` 按 `-_\s` 分词首字母大写。

### 3.3 `selectionReason`（`aCe` / `rc`）

1. 文本中将模型 id 替换为显示名（`rCe` 正则边界规则）。
2. 敏感隐藏且 id 以 `-local` 结尾或无目录模型：`${Auto} selected Hidden Model.`。
3. 隐藏模型：`${Auto} selected ${hiddenLabel}.`，或把文本中出现的隐藏名称集合替换为隐藏标签。
4. 有 `rc` 前模型时：`${reason} · From ${previousDisplay}`。

### 3.4 标签拼接（`cCe` + `f5`）

- provider：` · ${providerName}`
- context（`long_context`）：` · ${N} context` 或 ` · Long context`（`Js` 规则：`>= 950000 && < 1000000 → 1M`，`>= 1000000 → M`，`>= 1000 → K`）
- autoTier：`text-disabled` 的 ` · ${tierLabel}`
- reasoningEffort：空格 + `ms-1 text-disabled` 的 `${effortLabel}`
- 模型解析前缀：`Auto → ${resolvedModelName}`（`tc` 中 `e.resolvedModelId`）

### 3.5 模型图标与无障碍

- `model-change-notice`：`data-a11y-chat-announcement="model-change"`；图标 `wS`（`size:14`、`forceGeneric` 隐藏模型）包裹在 `relative flex h-(--leading-body-ui) w-3.5 shrink-0 items-center justify-center`。
- `system-error-row`：错误图标 `Zm`（`text-muted`，policy 错误 `text-danger`），警告图标 `Th`（`text-attention`，`aria-hidden`）；折叠按钮 `aria-expanded`、`aria-label`：警告为 `${label ?? 'Plugin preparation warning details'}`，错误为 `Collapse error details` / `Expand error details`。
- `pending-compaction-notice`：`Will compact conversation`（`data-a11y-chat-announcement="compaction"`，图标 `tm size:12 text-muted`），本轮未在 `ModelChangeRow` 中新增该分支。

### 3.6 系统错误 / 警告（`n_e`、`HLn`、`gRn`、`mRn`、`AMt`、`DMt`）

错误摘要解析（`HLn`）：

- 去前导 `Error: `。
- 提取末尾 `(Request ID: xxx)`，正文移除该片段，Request ID 单独显示 `Request ID: ${id}`。
- `Failed to get response from the AI model; retried N times`：
  - `Last error:` 命中 `ETIMEDOUT|ECONNREFUSED|ECONNRESET|ENOTFOUND|EAI_AGAIN|ENETUNREACH|timed out|error sending request|connection (error|closed|refused|reset)|client error (Connect)` → `Failed to connect to GitHub Copilot. Check your network connection and try again.`
  - 否则 → `GitHub Copilot didn't respond after several attempts. Try again in a moment.`
- 文本含首个完整 JSON 对象：取 `error.message` 或 `message`。
- 否则去掉前导三位状态码；否则原文。

限流 / 配额摘要（`gRn` / `DMt` / `lRn`）：

- `quota_exceeded` → `Monthly AI credits exhausted`
- `session_quota_exceeded` → `Session spending cap reached`
- `billing_not_configured` → `Billing setup required`
- `additional_spend_limit_reached` → `Additional usage limit reached`
- `user_session_rate_limited` / `user_weekly_rate_limited` → `Usage limits reached`
- 其它限流 → `Limit reached`
- provider 绑定错误：`Your model provider rate limited this request.`（detail），摘要 `Limit reached`；模型重试失败摘要 `Your model provider didn't respond after several attempts. Try again in a moment.`。

系统警告 / 错误文案常量（`session.warning` / `session.error` / `assistant.error`）：

- `Some plugins assigned by your Team could not be installed. Continuing without them.`
- `Plugins required by your organization could not be prepared. Continuing with the current setup. Contact your administrator if the problem persists.`
- `Copilot couldn't respond because MCP servers, tools, and instructions are using too much context. Run /context to review context usage and disable anything you don't need.`
- `A hook blocked your message before it reached Copilot` / `A hook blocked your message before it reached Copilot.` / `A hook blocked your message before it reached Copilot: ${detail}`
- `Copilot couldn't respond because the response was blocked by content filtering. Try rephrasing your request and sending it again.`
- `The model response was blocked by content filtering (finish reason: content_filter).`
- `Copilot's response was cut off because the model reached its output token limit. Ask Copilot to continue, or narrow your request.`
- `The model stopped writing at its output token limit (finish reason: length).`
- `Plugin "${name}" didn't load because its files are missing.`
- `Copilot couldn't respond because the response was blocked by content filtering...`（同上过滤文案）
- 系统错误动作链接文案：`Review context usage`（`session.context.show`）、`Compact conversation`（`session.compact`）、`Recheck policy`（`session.policy-helper.recheck`）、`Retry required plugins`、`Open MCP settings`、`Open MCP`、`Open connectors`。
- 默认错误文本：`Unknown error`。
- 策略助手失败：`Managed policy could not be refreshed. Continuing with the current setup.` / `Managed policy could not be determined.`，显示为 `Error` 或 `Warning` + 详情。

## 4. 本次还原实现（`ModelChangeRow.tsx`）

- 完整迁移 `tCe` / `cCe` / `aCe` / `eCe` / `rc` / 标签顺序到 `buildModelNotice`、`buildPrefix`、`buildAttributeChanges`、`buildSelectionReason`、`replaceModelReference`、`formatAutoTier`、`formatReasoningEffort`。
- 完整迁移 `HLn` / `DMt` / `gRn` 的核心错误文本规则到 `resolveErrorNotice`、`resolveRateLimitSummary`、`errorSummaryFromText`、`parseJsonErrorMessage`。
- 保留原有 `ModelChangeRow` 导出和 `ModelChangeRowProps` 字段；原 `text` 非空路径保持原样行为。

## 5. 与原版差异及未覆盖项

| 项 | 原版 | 本实现 | 原因 |
|---|---|---|---|
| 模型专属图标 | `wS` size 14 + `forceGeneric` | 通用 `ModelIcon` size 14 | `icons.tsx` 不在本任务 files_owned |
| 模型目录解析 | 完整模型目录、provider 映射、`Auto → resolved` | 仅 `modelName` / `modelNameById` / `autoModelLabel` | 组件无模型目录数据源 |
| 隐藏模型 | `qs` 生成 `Hidden Model N`、文本全量替换 | `Hidden Model` 与 `-local` 粗粒度处理 | 无敏感配置上下文 |
| 系统错误动作 | 可点击命令链接、policy helper 卡片、MarkdownLite | 纯文本 + 可选折叠详情 + Request ID | 不新增跨模块 RPC 依赖 |
| provider 限流 / info 变体 | `uRn` 改写 detail/summary | 仅实现 `rate_limit` / 配额 code 摘要 | `providerBound` 等状态不在 props 范围 |
| 时间戳 | 模型变更行无时间戳 | 保留既有 `time` | 兼容现有时间线测试/展示 |
| pending-compaction-notice | 独立 `dge` 行 | 未新增 | 本任务仅 ModelChangeRow 范围，非模型变更分支 |
| 调用方接线 | `f5` 接收完整 `modelChange` 对象 | `ConversationTimeline.tsx` 仍只传 `text`/`kind`/`createdAt` | `ConversationTimeline.tsx` 不在本任务 files_owned，留待后续集成 |

## 6. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`：通过。
- 未新增单元测试（本任务 files_owned 不含测试目录）；分支以类型检查与源码对照验证。
