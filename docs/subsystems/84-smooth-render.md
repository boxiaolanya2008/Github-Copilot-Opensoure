# 84 — 流式消息平滑渲染（R8-13）

Owned paths: `frontend/src/features/conversation/useSmoothStream.ts`,
`frontend/src/features/conversation/MessageBubble.tsx`, `docs/research/84-smooth-render.md`,
`docs/subsystems/84-smooth-render.md`。原版依据与差异见 `docs/research/84-smooth-render.md`。

## Purpose

助手消息在 `streaming` 期间按 `requestAnimationFrame` 逐帧推进可见文本，避免每个 token delta 触发整块
文本跳变和对应的 Markdown 重解析/重排；流式结束后立即显示完整文本。

## Exports

| Export | 位置 | 行为 |
|---|---|---|
| `useSmoothStream(content, streaming)` | `useSmoothStream.ts` | 返回按帧平滑推进后的显示文本；非流式、空文本、`prefers-reduced-motion`、无 rAF 环境直接返回完整 `content`。 |
| `advanceSmoothLength(current, target, elapsedMs)` | 同上 | 纯函数：指数追平下一帧可见长度，至少推进 1 字符，单帧 `elapsedMs` 上限 100ms。 |
| `safeBoundary(text, index)` | 同上 | 不切开 UTF-16 代理对，返回安全截断下标。 |
| `prefersReducedMotion()` | 同上 | 读取 `matchMedia('(prefers-reduced-motion: reduce)')`，无 `window` 时返回 false。 |

`default` 导出为 `useSmoothStream`。

## 行为

- 流式开始时（`streaming` 从 false 变 true）或首次挂载即带内容：可见长度 snap 到完整长度，不重放。
- 流式期间 `content` 增长：每帧最多一次 `setState`；新 delta 到达时若帧循环已在跑不重启，否则重新调度。
- `content` 变短或前缀不再匹配（新消息/重置）：snap 到完整长度并取消帧循环。
- `streaming` 变为 false：当次渲染即返回完整文本，effect 取消未完成的 rAF。
- 卸载时取消未完成的 rAF。
- `MessageBubble` 用 `role === 'assistant' && streaming` 作为动画开关，用户/系统消息不受影响；
  `content` 原样用于复制、`Working` 占位、`Incomplete response` 与 `data-status`。
- 组件 props、导出（`MessageBubble` / `MessageBubbleProps` / default）、`data-testid` 保持不变。

## 性能处理

- 每帧最多一次 React 状态更新，`MarkdownLite` 的 `useMemo(parseMarkdown)` 随之从每 delta 一次降为每帧一次。
- 指数追平：积压越大推进越快，尾部平滑收窄，追平时间约 O(log backlog) 帧。
- reduced motion / 无 rAF 环境零动画开销。

## 验证

```
npx tsc --noEmit -p frontend/tsconfig.json
npx vitest run tests/conversation-components.test.ts
```
