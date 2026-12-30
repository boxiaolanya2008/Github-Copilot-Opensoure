# S89 子系统 — 流式生成状态 UI（Streaming state UI）

实现目录：`frontend/src/features/conversation/`。调研记录：`docs/research/89-streaming-ui.md`。

## 1. 职责

- 在流式生成期间展示与行为对齐原版的轻量状态指示：shimmer 文本（`data-text-shimmer`）、呼吸圆点（`animate-pulse`）、流式方块光标（`data-streaming-cursor`）。
- `ConversationStatusBar` 在 busy 状态显示 Working/Thinking/Generating 指示与可用的 Stop 按钮（单次触发、禁用到状态切换），在 idle/终态显示原有标签、模型与耗时。

仅前端；不新增 CSS 文件，复用 `[data-text-shimmer]` 与现有 Tailwind 动画 class。

## 2. 文件与导出

| 文件 | 导出 | 说明 |
|---|---|---|
| `StreamingIndicator.tsx` | `StreamingIndicator`, `StreamingIndicatorProps`, `StreamingIndicatorStatus` | `status: 'thinking' \| 'generating' \| 'tool' \| 'idle'`、`label?`、`className?`；`idle` 返回 `null` |
| `ConversationStatusBar.tsx` | `ConversationStatusBar`, `ConversationStatusBarProps`, `ConversationStatus`, `formatElapsedMs` | 状态栏；保持原 props 与 `data-testid` 兼容 |

`index.ts` 的重新导出由会话目录 owner 维护，本子系统未改动该文件。

## 3. 行为约定

- **StreamingIndicator**
  - `thinking`：呼吸圆点 + shimmer 文本，默认 `Thinking`。
  - `generating`：方块光标（`data-streaming-cursor`）+ shimmer 文本，默认 `Generating`。
  - `tool`：呼吸圆点 + shimmer 文本，默认 `Working`（原版默认 `aria-label='Working'`）。
  - `idle`：渲染 `null`。
  - 根节点固定输出 `data-testid="streaming-indicator"`、`data-status`、`data-streaming="true"`。
  - shimmer 参数沿用原版：`--text-shimmer-duration: 1s`、`--text-shimmer-time-scale: .65`、`--text-shimmer-spread: max(24, len*2)px`。
- **ConversationStatusBar**
  - 保持 `role="status"`、`aria-live="polite"`，新增 `aria-busy`（busy 时为 `true`）。
  - busy 状态：指示器替代旋转图标；`conversation-status-label` 保留为 `sr-only` 文本（`streaming` 文案为 `Working…`），避免读屏重复；模型与耗时照常显示。
  - Stop：`onStop` 存在时显示；`stopping` 或已点击后禁用，`status` 变化后复位；按钮带 `aria-busy`。
  - 可重试终态：保持原 Retry 按钮行为。
  - idle/终态：不渲染指示器，标签可见。

## 4. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`
- `npx vitest run tests/conversation-components.test.ts`

## 5. 与原版差异

详见 `docs/research/89-streaming-ui.md` 第 3 节：未移植全局动画时钟同步与不可见暂停，四态由调用方显式传入。
