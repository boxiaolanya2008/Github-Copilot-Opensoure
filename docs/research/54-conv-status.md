# 54 — 对话状态栏与用量摘要（R4-21）

还原原版对话进行中的状态指示、停止/重试操作、模型名与耗时显示，以及 token / context 用量摘要。实现为纯展示组件，不修改共享类型和既有格式化模块。

## 原版依据

只读bundle位置：`github-app-no-soure/files/github-exe-extracted/assets/`。

- `ConversationLoadingRow-DKNSjd_p.js`
  - `Dr(e,t,n,r)`：进行中默认标签为 `Working`，等待思考时为 `Thinking`。
  - 状态文案白名单：`Working`、`Thinking`、`Idle`、`Starting…`、`Creating…`；工具动词映射把 `stop` 归一化为 `Stopping`、`generate` 为 `Generating`、`retry` 为 `Retrying`。
  - 加载行 `Q(...)` 渲染 `ariaLabel="Working"`、标签文本、可选计时器（`showTimer`，timer 在 trailing 位置）。
- `Conversation-DTjFx5aJ.js`
  - `Ld(e)` 无活动时回退 `Working`；折叠标题 `Worked`。
  - 重试按钮文案 `Retry`。
- `CopilotRefStatusProvider-DFnc2lLY.js`
  - 停止按钮（`function ls`）：`action="stop"` 时 `aria-label` 与 tooltip 均为 `Stop`，默认 keybinding hint 为 `['escape']`，按钮内为方形停止图标（`size-2 rounded-[1.5px]`），`type` 为 `button`。
- `formatElapsed-u0ws5kiJ.js`
  - 耗时格式化：非法/负值回退 `0s`；`<60s` → `${s}s`；`<60m` → `${m}m`；否则 `${h}h ${m}m`。
- `composer-DIv7Hazy.js`（用量弹层 `Fh`/`Oh`/`wh`/`jh`/`Ah`/`Ph`）
  - `Pl(e)` token 紧凑格式化：`>=999950000` → `${(e/1e9).toFixed(1)}B`；`>=999500` → `${(e/1e6).toFixed(1)}M`；`>=1e3` → `${(e/1e3).toFixed(1)}K`；否则整数。
  - `Js(e)` context 上限格式化：`<0/<=0` → `null`；`950000..999999` → `1M`；`>=1e6` → 整数 M 或一位小数 M；`>=1e3` → `${Math.round(e/1e3).toLocaleString()}K`；否则整数。
  - `Ch(e)` 百分比：`0 < e < 1` → `<1%`，否则 `Math.round(e)%`。
  - `Bh(e)` 阈值配色：`>90` danger、`>75` attention、否则 success。
  - 用量行标签：`Tokens`、`Context`、`Sent to model`、`Received from model`、`(X cached)`、`(X reasoning)`；分段标签 `System prompt`、`System tools`、`MCP tools`、`Messages`、`Free space`、`Buffer`，颜色类 `bg-accent-emphasis`、`bg-done-emphasis`、`bg-sponsors-emphasis`、`bg-success-emphasis`、`bg-neutral-muted`/`bg-neutral-emphasis`。
  - 无分段时回退 `Used N% of <total>`；切换按钮 `aria-label` 为 `${percent} of ${total} context used. Toggle breakdown`，分组 `aria-label="Context usage breakdown"`。

## 重建实现

- `frontend/src/features/conversation/ConversationStatusBar.tsx`
  - 导出 `ConversationStatusBar`、`ConversationStatusBarProps`、`ConversationStatus`、`formatElapsedMs`。
  - 状态映射：`idle → Idle`、`starting → Starting…`、`creating → Creating…`、`working/running → Working…`、`thinking → Thinking…`、`generating/streaming → Generating…`、`retrying → Retrying…`、`stopping → Stopping…`、`error/failed → Failed`、`stopped/cancelled/canceled → Stopped`、`interrupted → Interrupted`、`completed/done → Done`；未知状态首字母大写。
  - 进行中显示旋转指示器与状态文案；`model` 经 `formatModelName` 归一后用 `title` 显示完整值并截断；`elapsedMs` 按原版规则格式化并带 `Elapsed X` tooltip。
  - 进行中且有 `onStop` 时渲染 `Stop` 按钮（`aria-label="Stop"`、`title="Stop (Esc)"`、方形停止图标，`stopping` 状态禁用）；失败/停止/中断且有 `onRetry` 时渲染 `Retry` 按钮（`aria-label="Retry"`）。
  - 纯组件，无外部状态或异步副作用。
- `frontend/src/features/conversation/UsageSummary.tsx`
  - 导出 `UsageSummary`、`UsageSummaryProps`、`ConversationUsage`、`formatTokenCount`、`formatContextLimit`、`formatUsagePercent`、`usagePercentToneClass`。
  - `ConversationUsage` 自包含，不依赖 `types.ts`：`inputTokens`、`outputTokens`、`cachedTokens`、`reasoningTokens`、`contextTokens`、`contextLimit`、`contextWindow`、`percentage`、`systemTokens`、`toolDefinitionsTokens`、`systemToolsTokens`、`mcpToolsTokens`、`conversationTokens`、`bufferTokens`、`inputTokenLimit`。
  - 紧凑态显示 `Context` 与 `${percent} of context`（可附 `(上限)`），百分比按原版阈值着色；按钮 `aria-label` 保持原版 `"<N%> of <total> context used. Toggle breakdown"`，点击展开/收起。
  - 展开面板包含 Context 分段条与分段列表（百分比、token 数与 `aria-label` 语义），以及 Tokens 两行（`Sent to model` / `Received from model`、缓存与推理子集）。
  - 无有效用量数据时返回 `null`。

## 与原版的差异

- 原版状态文案在加载行中是 `Working` / `Thinking`（不带省略号），本组件按任务要求统一展示带省略号的进行中形式 `Working…` / `Generating…` 等；`Starting…`、`Creating…` 保持原版逐字。
- 原版用量弹层还包含套餐额度、信用点消费、`Compact conversation` 命令入口；本组件只还原 token/context 摘要与可展开分段，未接入弹层宿主。
- 原版 tooltip 使用内部 tooltip 组件与键盘遍历（roving tabindex）；本组件使用原生 `title` 与可聚焦按钮实现同等可见语义，未实现方向键遍历分段。
- 本组件未改动 `types.ts`、`format.ts`、`index.ts` 或页面装配（由其他任务负责集成）。
