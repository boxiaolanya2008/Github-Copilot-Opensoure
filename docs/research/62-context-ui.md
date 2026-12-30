# 62 — 上下文/用量查看 UI（R6-12）

还原原版输入栏底栏的上下文/用量指示按钮与向上弹出的 Usage 弹层（token 明细、上下文百分比、分项占用条、Compact conversation），替代此前无法查看上下文、或把用量摘要放在侧栏的做法。上下文 UI 只在输入栏底栏 + 弹层中出现，不进入侧栏。

## 原版依据

只读 bundle 位置：`github-app-no-soure/files/github-exe-extracted/assets/`。

- `composer-DIv7Hazy.js`
  - `Kh` / `Gh`：输入栏底栏的 usage 指示与弹层宿主。触发按钮为 `size-7` 圆形按钮，类 `inline-flex size-7 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default data-popup-open:bg-control-transparent-hover`，内含 16px 圆形进度表（`dr`，`value` 0–100），tooltip 为 `AI usage`（无限额度时 `AI usage: no plan limit`），无额度且无用量时回退 `Session usage and context`。
  - 弹层：`side="top"`，`sideOffset=8`，有上下文数据时宽 `336px`（`!w-[336px] !max-w-[calc(100vw-2rem)]`），无数据时 `!w-48`，`max-h-[calc(100vh-2rem)] overflow-y-auto !gap-0 !p-0`，内部 `mx-2 flex flex-col divide-y divide-subtle`，sr-only 标题 `Usage`；打开时聚焦面板内第一个按钮，关闭后焦点回到触发按钮。
  - 弹层内容顺序：额度 `<dl>`（Plan / Session / Additional usage，或 `session` / `premium_interactions` 配额行；本文不重建额度部分）→ `Fh` 上下文与 token 区块 → 底部操作区（`Rh` Compact conversation 行 + `View usage and plan…` 行）。
  - 无数据文案：无有效 session 且无用量时显示 `Context usage is available once you start a conversation.`；有 session 但暂无数据时为 `Context usage not available yet.`；敏感信息隐藏时为 `Usage hidden`。
  - `Bh(e)` 仪表配色：`>90` → `var(--text-color-danger)`，`>75` → `var(--text-color-attention)`，否则 `var(--text-color-success)`；零值/默认状态 `zh` 为 `var(--text-color-muted)`；悬停/聚焦时图标使用 `var(--text-color-default)` / `var(--text-color-icon-muted)`。
  - `Ch(e)` 百分比：`0 < e < 1` → `<1%`，否则 `Math.round(e)%`。`Pl(e)` token 紧凑格式：`>=999950000` → `B`，`>=999500` → `M`，`>=1e3` → `K`，否则整数。`ft`（context 上限）格式与本仓库既有 `formatContextLimit` 一致（950000–999999 → `1M`，`>=1e6` → 整数或一位小数 M，`>=1e3` → `N K`，否则整数）。
  - `Fh({ tokenUsage, contextWindow, contextTokenLimit, containerClassName, ... })`：容器默认 `flex flex-col gap-y-2 border-t border-muted px-4 py-2`；弹层内覆盖为 `!gap-y-0 divide-y divide-subtle [&>div]:px-1 [&>div]:py-2 [&_.text-body-ui]:text-body-small`。无 token 且无 context 上限时返回 `null`。
    - `Tokens` 行（`$c` label=`Tokens`，multiline）：`jh` → `Ah` 两行，方向 `input`/`output`；`input` 行 sr-only `Sent to model`（tooltip 同名），`output` 行 `Received from model`；总数用 `Pl` 格式化；有缓存/推理时追加 `(X cached)` / `(X reasoning)`；每行带 12px 图标（`Li`/`Ri`）。行容器 `flex flex-col gap-y-0.5`，单行 `inline-flex min-w-0 flex-wrap items-center gap-x-1`。
    - `Context` 行：`Oh` → `wh`。整体 `flex flex-col @min-[20rem]:grid @min-[20rem]:grid-cols-[6.5rem_1fr] @min-[20rem]:items-start @min-[20rem]:gap-x-3`；`dt` 为 `Context`（`flex min-h-6 items-center pb-0.5 whitespace-nowrap text-body-ui text-muted`）；`dd` 为 `flex min-w-0 flex-col`。有分段时渲染切换按钮：`-mx-1 flex w-[calc(100%+0.5rem)] flex-col rounded-medium px-1 pb-0.5 text-left transition-colors hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default`，`aria-expanded`，`aria-label="${percent} of ${total} context used. Toggle breakdown"`，展开时追加 ` Use Down arrow to explore the breakdown.`（`data-a11y-announcement="control-hint"`）。按钮内含进度条（`flex h-6 w-full items-center` 外层，`flex h-1.5 w-full items-stretch rounded-full bg-neutral-muted` 轨道，段 `relative flex border-r border-[color:var(--background-color-default)] transition-[width] duration-200 ease-out first:rounded-l-full last:rounded-r-full last:border-r-0`，`width: percent%`，`>0` 时 `min-w-0.5`）与摘要行（`flex items-center justify-between gap-x-2 text-body-ui text-default`，左百分比 `tabular-nums`，右上限 `shrink-0 tabular-nums text-muted`）。
    - 展开分项：`role="group"`、`aria-label="Context usage breakdown"`，容器 `-mx-1 mt-1.5 flex flex-col -my-[3px]`；每行 `role="group"`、`aria-label="${label}, ${percent}, ${valueLabel} (${i+1} of ${n})"`，类 `flex min-h-6 min-w-0 items-center gap-x-1 rounded-small px-1 py-[3px] text-caption outline-none data-[roving-focused=true]:outline-solid data-[roving-focused=true]:outline-2 data-[roving-focused=true]:-outline-offset-1 data-[roving-focused=true]:outline-focus-default`，悬停/聚焦高亮行 `bg-control-transparent-hover text-default`、其余 `text-muted`；内容：`size-2` 圆点、截断标签、`shrink-0 pr-3 tabular-nums` 百分比、`ml-auto shrink-0 tabular-nums` token 数。悬停对应段高亮 `highlightColorClassName`，其余段 `opacity-30`；指针/键盘来源分开记忆。键盘：展开后从切换按钮按 ArrowDown 进入首行，行内 ArrowUp/ArrowDown/Home/End 移动，roving tabindex。
    - 无分段但存在上限时显示 `Used N% of <total>`。
  - `Nh` 分段定义（顺序与颜色）：`system` System prompt `bg-accent-emphasis`；`system-tools` System tools `bg-done-emphasis`，值为 `toolDefinitionsTokens - mcpToolsTokens`（无 `toolDefinitionsTokens` 则无）；`mcp-tools` MCP tools `bg-sponsors-emphasis`；`messages` Messages `bg-success-emphasis`；`free-space` Free space `bg-neutral-muted`（高亮 `bg-neutral-emphasis`），值为 `bufferTokens == null ? undefined : max(limit - currentTokens - buffer, 0)`；`buffer` Buffer `bg-neutral-muted`（高亮 `bg-neutral-emphasis`），值为 `bufferTokens + max(limit - (inputTokenLimit ?? tokenLimit), 0)`。`Ph` 过滤 `<=0` 或空值，百分比 `tokens/limit*100`。
  - `Rh` Compact conversation：命令 `session.compact`（`run` 不可用则禁用），按钮文案 `Compact conversation`；行类 `Lh` = `-mx-1 flex min-h-8 w-[calc(100%+0.5rem)] items-center rounded-medium px-2 py-1.5 text-left text-body-small text-default transition-colors hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default disabled:cursor-default disabled:text-muted disabled:hover:bg-transparent`。
  - `xh`：展开上下文时向会话发送 `get_session_context_info`（`prompt_token_limit` / `output_token_limit`，由 `zl` 从 `contextWindow`、模型配置与 `availableModels` 计算）。
- `Conversation-DTjFx5aJ.js` / `useConversationPaneController-B2rbSLZY.js` / `chatFacts-DSDVVmI0.js` / `sessionStatusModel-B2IFbxg5.js`：仅负责会话消息/状态投影，未包含上下文用量弹层结构；用量数据来自 session 记录的 `tokenUsage` 与 `contextWindow`（`shared/src/domain/sessions.ts` 中已有同名可选字段）。
- 原版 `styles/original` 中相关样式均为 Tailwind 工具类（`bg-neutral-muted`、`bg-accent-emphasis`、`bg-done-emphasis`、`bg-success-emphasis`、`bg-sponsors-emphasis`、`surface-floating`、`text-body-ui`、`text-caption` 等），无独立 `context`/`usage`/`meter` 类；`app-base.part1.css` 提供 `.surface-floating` 表面变量。

## 重建实现

### `frontend/src/features/composer/ComposerContextMenu.tsx`（新建）

- 常量 `CONTEXT_USAGE_COMMAND = 'get_session_usage'`；类型 `ContextTokenUsage`、`ContextUsageWindow`、`ContextUsageBreakdownLike`、`ContextUsageLike`。`ContextUsageLike` 接受 w6-context-usage（R6-11，`shared/src/domain/context.ts` `ContextUsageSnapshot`）的 `get_session_usage` 快照字段（`used`、`limit`、`inputTokenLimit`、`percentage`、`currentTokens`、`contextWindow`（数字）、`breakdown.{system,tools,messages,files,free,buffer}`、`bufferTokens`、`tokenUsage.total*`），也兼容原版会话记录的 `contextWindow` / `tokenUsage` 嵌套结构与扁平 `ConversationUsage` 字段；该共享模块合并后可直接传 props。
  - 映射：`contextTokens ← currentTokens ?? used`，`contextLimit ← limit ?? contextWindow.tokenLimit ?? contextWindow(数字)`，`inputTokenLimit ← inputTokenLimit`，`systemTokens ← breakdown.system`，`toolDefinitionsTokens ← breakdown.tools`，`conversationTokens ← breakdown.messages`，`bufferTokens ← breakdown.buffer ?? bufferTokens`，`percentage ← percentage`，`inputTokens/outputTokens/cachedTokens/reasoningTokens ← tokenUsage.total*`。`breakdown.free` 不单独使用（由 `free-space` 分段公式按 `limit - currentTokens - buffer` 计算）。
- `fetchContextUsage(sessionId)`：调用 `wsInvoke('get_session_usage', { session_id })`，响应即上述快照。
- `useContextUsage(sessionId, enabled)`：返回 `{ usage, loading, error, refresh }`，带请求序号防竞态。
- `ComposerContextMenu` props：`{ usage?, loading?, error?, onRefresh?, onCompact?, compacting?, sessionId?, className? }`。
  - 受控：传入 `usage`（含 `null`）或 `onRefresh` 时使用 props 数据；否则自行以 `sessionStore.activeSessionId` 或 `sessionId` 拉取。
  - 触发按钮：16px 圆形进度表（原始配色 `var(--text-color-icon-muted)` / `var(--text-color-default)`，进度色 `var(--text-color-success|attention|danger|muted)`，阈值 `>75`/`>90`），`aria-label` 为 `${percent}% of ${limit} context used`（无数据时 `Session usage and context`），`aria-haspopup="dialog"`、`aria-expanded`、`aria-controls`、`title`；无用量、无会话、非加载/错误时不渲染。
  - 弹层：`role="dialog"`、`aria-label="Usage"`、`tabIndex=-1`，`absolute bottom-full right-0 mb-2 z-overlay max-h-[calc(100vh-2rem)] overflow-y-auto rounded-large surface-floating !gap-0 !p-0 shadow-[var(--shadow-floating-border-medium)]`；有数据 `w-[21rem]`（336px），无数据 `w-48`。打开时聚焦面板、点击外部或 Escape 关闭，焦点在面板内时归还触发按钮；打开时调用 `refresh`。
  - 内容：有数据时渲染 `UsageSummary`（弹层容器覆盖类同原版 `!gap-y-0 divide-y divide-subtle [&>div]:px-1 [&>div]:py-2 [&_.text-body-ui]:text-body-small`）；无数据时显示 `Context usage not available yet.`（无会话时 `Context usage is available once you start a conversation.`），`role="status"`、`aria-busy`。底部（有会话或提供 `onCompact` 时）渲染 `Compact conversation` 行（类同原版 `Lh`，`onCompact` 缺失或 `compacting` 时禁用）。
- 导出：`ComposerContextMenu`（默认与具名）、`CONTEXT_USAGE_COMMAND`、`fetchContextUsage`、`useContextUsage`、`ComposerContextMenuProps`、`ContextUsageLike`、`ContextTokenUsage`、`ContextUsageWindow`。

### `frontend/src/features/conversation/UsageSummary.tsx`（更新）

- 对齐原版 `Fh` / `Oh` / `wh` / `Ah` / `jh` / `Nh` / `Ph`：
  - 根容器默认 `flex flex-col gap-y-2 border-t border-muted px-4 py-2`；传入 `className` 时整体替换（对应原版 `containerClassName === undefined` 分支）。无 token 且无 context 上限返回 `null`。
  - `Tokens` 行：`Sent to model`（输入 + `(X cached)`）与 `Received from model`（输出 + `(X reasoning)`），12px 方向图标、`sr-only` 标签与 `title`。
  - `Context` 行：响应式 `@min-[20rem]` 标签列网格；切换按钮包含分段进度条与左右摘要（百分比 / 上限）；展开后 `Context usage breakdown` 分组，行悬停/键盘联动高亮对应段并淡化其余段，roving tabindex + ArrowUp/ArrowDown/Home/End，行 `aria-label` 含序号；无分段时 `Used N% of LIMIT`。
  - 分段仅在原版 `toolDefinitionsTokens` 存在时计算 System tools（移除了此前 `systemToolsTokens` 的自创回退）；Free space / Buffer 采用原版 `Mh` 公式。
  - 保留导出 `ConversationUsage`、`UsageSummaryProps`、`formatTokenCount`、`formatContextLimit`、`formatUsagePercent`、`usagePercentToneClass`，并新增 `USAGE_ACTION_ROW_CLASS` 供弹层复用原版 `Lh` 行样式。
  - 原自创的 `Context · N% of context (LIMIT)` 触发文案和独立 trigger 按钮已移除。

### 侧栏

- 上下文 UI 仅由 `ComposerContextMenu` 在输入栏底栏渲染；`frontend/src/features/sidebar`（w6-sidebar-workspaces 清理）不再出现用量摘要。`UsageSummary` 仅被 `ComposerContextMenu` 消费。

## 与原版的差异

- 价格/额度与账号部分（Plan / Session / Additional usage、AI credits、`View usage and plan…` 跳转设置）未在本次范围中重建；弹层只包含 token/context 区块与 `Compact conversation`。
- 原版通过 `get_session_context_info` 在展开时把 `prompt_token_limit` / `output_token_limit` 写回；本仓库尚无该命令，改用 w6-context-usage 的 `get_session_usage` 拉取，命令缺失时回退占位文案。
- 原版分段悬停/键盘联动在每次 `wh` 内维护，当前实现把激活 key 提升到 `UsageSummary` 以便同一次渲染中同步进度条与分项高亮。
- 原版 token 行图标来自内部图标集（`Li`/`Ri`），这里用等价 12px 内联 SVG（向上/向下箭头）。
- 原版弹层由内部浮层组件定位并带进出场动画；当前为绝对定位面板（向上弹出）并做打开聚焦/关闭还焦点与 Escape/外部点击关闭，无动画。
- 原版触发按钮悬停 tooltip 使用内部 tooltip；当前用原生 `title`。
