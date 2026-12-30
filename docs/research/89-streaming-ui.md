# R89 调研 — 流式生成状态 UI（Streaming state UI）

源切片目录：`github-app-no-soure/files/github-exe-extracted/assets/`（只读数据）。
本文件记录原版在流式生成期间的指示器、Working/Generating/Thinking/Stop 文案、shimmer 与光标实现依据，以及重建差异。

## 1. 来源切片

| 源文件 | 大小 | 与流式状态 UI 相关的结论 |
|---|---:|---|
| `useWebSocketTransport-B_zITPWP.js` | 3,996,615 B | shimmer 文本组件 `Tot`（导出别名 `zs`）：`<span data-text-shimmer>` + `.text-shimmer-overlay > .text-shimmer-overlay-text[data-text]`；默认 `duration=1`（`--text-shimmer-duration: ${m}s`）、固定 `--text-shimmer-time-scale: .65`、`--text-shimmer-spread: ${max(24, round(len*2))}px`；在 `data-animation-clock` 下按全局时钟同步偏移 `--text-shimmer-offset`；不可见窗口时加 `data-text-shimmer-paused` |
| `Conversation-DTjFx5aJ.js` | 269,263 B | 工作组头 `zd`（偏移 ~110954–114200）：`f = r.state === 'live'`；live 时 `{text: waitingLabel ?? Ld(r), shimmer: active && waitingLabel === null, placeholder: waitingLabel === null && (activity === null \|\| lastStep.kind === 'thinking' && status === 'running')}`；`Ld(e)` 返回 `activity ?? 最后一个可读步骤 label ?? 'Working'`；非 live 时 `{text: summary.work \|\| 'Worked', shimmer: false}`；展开时标题固定为 `Working`；`aria-label` 是 `['Working', text]` 去重后用 `, ` 拼接；完成前 `startedAt` 走计时组件 `No`，完成后显示 `summary.duration`。运行中的工具/思考条目输出 `data-streaming="true"`（`status === 'running'`），最近活动容器输出 `data-streaming-recent` |
| `ConversationLoadingRow-DKNSjd_p.js` | 53,430 B | 加载行默认 `aria-label='Working'`；标题文案有 `Working` / `Thinking` / `Loading` / `Starting a session` / `Resuming session` / `Resuming project`；工具动词被归一化为 `Running` / `Generating` / `Thinking` / `Stopping` 等 -ing 形式（`nn` 映射表）；注释 composer 停止按钮带 `disabled` 与 `aria-label`，思考/生成行以 spinner + 计时器 trailing 展示 |
| `composer-DIv7Hazy.js` | 270,600 B | 发送区流式态由 `showStopButton` / `stopButtonDisabled` / `onAbort` / `stopsOnEscape` / `focusStopOnMount` 控制；pending 按钮使用 `aria-busy`；停止按钮在请求发出后禁用，不会重复触发 |
| `sessionStatusModel-B2IFbxg5.js` | 8,500 B | 侧边栏状态优先级：`answer-required(0) > failed(1) > interrupted(2) > paused(3) > working(4) > loading(5) > completed(6) > merge-ready(7) > agent-merge-updates(8) > idle(9)`；`loading` 归一化为 `working`；`merge-ready` 仅在未读时显示为 `completed`。与对话内流式指示器相互独立 |
| `useConversationPaneController-B2rbSLZY.js` | 2,832 B | 会话面板控制器薄封装，不含独立流式 UI 逻辑 |
| `App-qt0aIhk0.css` | — | `[data-text-shimmer]` 基础色 `--text-color-disabled`（color-mix 85%）、高亮 `--text-color-default`；`.text-shimmer-overlay` 使用 `mask-image: linear-gradient(90deg, transparent calc(50% - spread), black 50%, transparent calc(50% + spread))` 与 `text-shimmer-forward/reverse` 关键帧；`[data-text-shimmer-paused]` 与 `@media (prefers-reduced-motion: reduce)` 退化为 `--text-color-muted` 并隐藏 overlay；工作状态圆点使用 `animate-pulse`（重建库中 `ComposerFooter` 同源 `size-[7px] shrink-0 rounded-full`） |

## 2. 原版行为契约

- **shimmer 文本**：仅在 `live && active && waitingLabel === null` 时启用；固定 `.65` 时间缩放与 `max(24, len*2)px` 扩散宽度，时长 1s。
- **占位与活动**：无 activity 或最后一步是运行中的 thinking 时为占位态（`Thinking` / 默认 `Working`）；有 activity 时直接显示活动标签（如 `Reading file`）；运行中的工具条目带 `data-streaming="true"`。
- **Working 标题**：工作组展开时标题固定 `Working`，收起时显示最近活动；完成后显示 `Worked` 或 `summary.work`。
- **Stop 按钮**：流式进行中显示，点击后进入禁用（`stopButtonDisabled` / `aria-busy`），不重复调用 `onAbort`。
- **光标的等价实现**：原版流式正文通过 `ma`（text, `streaming`）渲染；重建版 `MarkdownLite` 已用 `data-streaming-cursor` 的 `animate-pulse` 方块光标承接。

## 3. 重建映射与差异

| 原版 | 重建 | 差异 |
|---|---|---|
| `Tot` shimmer（全局 `data-animation-clock` 同步 + IntersectionObserver 暂停） | `StreamingIndicator.tsx` 内部 `ShimmerText` | 保留 `data-text-shimmer` 与 `.text-shimmer-overlay/.text-shimmer-overlay-text[data-text]` 结构及 1s / .65 / `max(24, len*2)px` 参数；未移植全局时钟同步与不可见暂停（`app-base.part8.css` 已有 `data-text-shimmer-paused` 与 reduced-motion 回退） |
| 工作组头 `zd` 的 `Working` + 活动文案 | `StreamingIndicator` 的 `status: 'thinking' \| 'generating' \| 'tool' \| 'idle'` | 简化为显式四态，由调用方传入 `label`；`idle` 返回 `null` |
| 运行中标记 `data-streaming="true"` | `StreamingIndicator` 根节点同样输出 `data-streaming="true"`、`data-status` | 一致 |
| 工作状态圆点 `animate-pulse` | `StreamingIndicator` 圆点 `size-[7px] animate-pulse rounded-full` | 一致 |
| 正文流式光标 `ma` | `data-streaming-cursor` `animate-pulse` 方块光标 | 重建 `MarkdownLite` 已有；`StreamingIndicator` 在 `generating` 态复用同一标记 |
| 头部 `Working`/活动 + Stop | `ConversationStatusBar`：busy 时使用 `StreamingIndicator`（`streaming → generating`、`thinking → thinking`、其余 busy → `tool`），`conversation-status-label` 降为 `sr-only` 供读屏，`aria-live="polite"`、`aria-busy`；Stop 点击后本地置位禁用直到 `status` 变化 | 状态栏仍保持原有 props 与 testid；`streaming` 文案由 `Generating…` 改为原版口径 `Working…` |
| 侧边栏 `sessionStatusModel` 优先级 | 未纳入本组件 | 属于会话列表子系统，不在本任务范围 |

## 4. 集成点（不在本工作树文件内）

- `ConversationTimeline` / `MessageBubble`：可在流式助手消息前或空内容处渲染 `<StreamingIndicator status="generating" />`；`ConversationTimeline` 已有 `data-streaming-recent`。
- `Composer`：发送/停止按钮流式态可复用 `ConversationStatusBar` 的 Stop 防重入语义（`onStop` 只触发一次）。
