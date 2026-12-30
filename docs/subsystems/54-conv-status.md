# S54 子系统 — 对话状态栏与用量摘要（Conversation Status & Usage）

实现目录：`frontend/src/features/conversation/`。
调研记录：`docs/research/54-conv-status.md`。

## 1. 职责

- 展示会话进行中/失败/停止状态、当前模型与耗时，并提供停止与重试操作。
- 展示 token 与 context 用量摘要，支持紧凑展示、展开分段明细与超限配色警告。
- 仅前端纯展示组件；不读取全局 store，不发送 RPC，不修改共享类型。

## 2. 文件与导出

| 文件 | 导出 | 说明 |
|---|---|---|
| `ConversationStatusBar.tsx` | `ConversationStatusBar`, `ConversationStatusBarProps`, `ConversationStatus`, `formatElapsedMs` | 状态栏（状态文案、模型、耗时、Stop/Retry） |
| `UsageSummary.tsx` | `UsageSummary`, `UsageSummaryProps`, `ConversationUsage`, `formatTokenCount`, `formatContextLimit`, `formatUsagePercent`, `usagePercentToneClass` | token/context 用量摘要 |

## 3. 组件契约

### ConversationStatusBar

```ts
type ConversationStatus =
  | 'idle' | 'starting' | 'creating' | 'working' | 'running' | 'streaming'
  | 'thinking' | 'generating' | 'retrying' | 'stopping'
  | 'error' | 'failed' | 'stopped' | 'cancelled' | 'canceled' | 'interrupted'
  | 'completed' | 'done'
  | (string & {});

interface ConversationStatusBarProps {
  status: ConversationStatus;
  model?: string | null;
  elapsedMs?: number;
  onStop?: () => void;
  onRetry?: () => void;
  className?: string;
}
```

- 状态文案：进行中 `Working…` / `Generating…` / `Thinking…` / `Retrying…` / `Stopping…` / `Starting…` / `Creating…`；空闲 `Idle`；失败 `Failed`；停止 `Stopped`；中断 `Interrupted`；完成 `Done`。
- 进行中状态（`starting|creating|working|running|streaming|thinking|generating|retrying|stopping`）显示旋转指示器；`stopping` 时 Stop 按钮禁用。
- `onStop` 仅在上述进行中状态渲染 `Stop` 按钮（`data-testid="conversation-status-stop"`，`aria-label="Stop"`，`title="Stop (Esc)"`，方形图标）。
- `onRetry` 仅在 `error|failed|stopped|cancelled|canceled|interrupted` 渲染 `Retry` 按钮（`data-testid="conversation-status-retry"`，`aria-label="Retry"`）。
- 模型名经 `formatModelName` 归一，空值不渲染；耗时按 `formatElapsedMs`（`0s`/`Ns`/`Nm`/`Nh Nm`）显示，非法值不渲染。
- 根节点 `role="status"`、`aria-live="polite"`、`data-testid="conversation-status-bar"`、`data-status={status}`。

### UsageSummary

```ts
interface ConversationUsage {
  inputTokens?: number;
  outputTokens?: number;
  cachedTokens?: number;
  reasoningTokens?: number;
  contextTokens?: number;
  contextLimit?: number;
  contextWindow?: number;
  percentage?: number;
  systemTokens?: number;
  toolDefinitionsTokens?: number;
  systemToolsTokens?: number;
  mcpToolsTokens?: number;
  conversationTokens?: number;
  bufferTokens?: number;
  inputTokenLimit?: number;
}

interface UsageSummaryProps {
  usage: ConversationUsage;
  className?: string;
}
```

- 百分比：`percentage` 优先，否则 `contextTokens / (contextLimit ?? contextWindow) * 100`；格式化 `0%`、`<1%`（0–1 之间）或四舍五入整数百分比。
- 超限警告色：`>90` → `text-danger`，`>75` → `text-attention`，其余 → `text-success`。
- 紧凑触发按钮：`data-testid="usage-context-toggle"`，`aria-expanded`，`aria-controls`，`aria-label="${percent} of ${total} context used. Toggle breakdown"`，文案含 `Context`、`${percent} of context` 与可选上限 `(N)`。无上限但存在 token 明细时也可展开查看 Tokens。
- 展开面板（`data-testid="usage-context-breakdown"`）：Context 百分比与上限、分段进度条、`Context usage breakdown` 分组（`System prompt` / `System tools` / `MCP tools` / `Messages` / `Free space` / `Buffer`），以及 `Tokens` 两行（`Sent to model` 含 `(N cached)`，`Received from model` 含 `(N reasoning)`）。
- 无任何有效用量（无 token 明细且无 context 数值）时返回 `null`。
- Token 格式化沿用原版 `Pl` 规则（`K`/`M`/`B` 一位小数，`<1000` 原样）；context 上限沿用原版 `Js` 规则（`950000–999999` → `1M`，`>=1e6` 整数或一位小数 `M`，`>=1000` → 四舍五入 `K`）。

## 4. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json` 通过。

## 5. 已知差异

见 `docs/research/54-conv-status.md`「与原版的差异」：进行中文案统一带省略号；未还原套餐/信用点与 Compact conversation 入口；tooltip 使用原生 `title`，未实现键盘方向键遍历分段；组件尚未接入页面装配。
