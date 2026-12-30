# R8-11 工具卡片外壳与页脚（ToolCardShell）原版核对

依据原版 bundle（只读）：`github-app-no-soure/files/github-exe-extracted/assets`

- `useConversationTaskOpener-Bff7rtj7.js`
  - `sT`（折叠面板）：200ms `grid-template-rows` 0fr↔1fr 过渡，`ease-[cubic-bezier(0.32,0.72,0,1)]`，
    `data-collapsible-panel-clip-state="open|closed"`，关闭时 `aria-hidden` + `inert`。
  - `MT`（disclosure 行）：`group flex w-full cursor-pointer items-center gap-2 rounded-small text-left
    text-body-ui leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-2
    focus-visible:outline-focus-default`，按钮带 `data-disclosure-row-button`、`aria-expanded`、`data-panel-open`。
  - `oO`（bash 卡片外层）：`w-full overflow-hidden rounded-medium border border-muted bg-default`。
  - `qie` / `JD`（meta 项与页脚）：`Started`、`Duration`、`Output`、`Sandbox`；
    页脚 `<dl data-testid="tool-call-meta" data-agent-transcript-ancillary class="flex flex-wrap gap-x-4 gap-y-1
    border-t border-muted px-3 py-2 text-body-small text-muted">`，每项 `<dt class="shrink-0 text-muted">` +
    `<dd class="min-w-0 break-words text-default">`。
  - `lO`：摘要时长（`Ns` / `Nm Ns` / `Nh Nm`）。
  - `Mie` 来自 `ActivityTicker-gwpex6Wx.js` 的 `xt`（Duration 格式）：
    `Math.round(ms)` < 1000 → `${t}ms`；`ms < 60000` → `(Math.round(ms/100)/10).toFixed(1)` + `s`
    （≥600 时为 `1m 0s`）；否则取整秒 → `Nm Ns` / `Nh Nm`。截图中的 `781ms` / `818ms` / `1.2s` 均由此产生。
  - `US` 来自 `formatBytes-CoNO5eYi.js`：`<1024` → `${n} B`；否则按 1024 逐级除，`toFixed(1)` + `KB/MB/GB/TB`，
    即 `117 B`、`1.0 KB`。
  - `Ng` 来自 `time-ago-format-1OEl4uEw.js` 的 `h`：en-US `month:'short', day:'numeric', year:'numeric'`
    + `' · '` + `hour:'numeric', minute:'2-digit', hour12:true` → `Dec 30, 2026 · 7:11 PM`，
    `Started` 项由 `qie` 拼成 `Started <Ng(startedAt)>`。
- `StartupPermissionPrompt-B3VSX06M.js`
  - `mn`（通用工具卡片）：外层 `mb-2 w-full overflow-hidden rounded-medium border border-muted bg-default`；
    输出区域 `relative w-full`，复制按钮容器 `absolute top-2 right-3 z-10 flex items-center gap-1`；
    复制按钮属性 `aria-label="Copy raw output"`、`description="Copy"`（原版 `ct`/`pn` 复制组件，invisible 图标按钮，
    1500ms 内切换为复制成功图标），`stopPropagation`。
  - 输出正文 `pre` 为 `min-w-0 whitespace-pre-wrap break-all font-mono text-code-block leading-code-block`，
    错误态 `text-danger`，常规 `text-default`，可滚动时 `max-h-44` 且 `pr-24` 为复制按钮留位。
- `useWebSocketTransport-B_zITPWP.js`：`SessionEvent` / flat 事件字段（`startedAt`、`completedAt`、`durationMs`、`output`）。
- `Conversation-DTjFx5aJ.js`：会话级 `Started ...` 文案与工具调用计时字段来源。

CSS 依据（`frontend/src/styles/original/`）：
- `app-base.part2.css`：`.rounded-medium { border-radius: var(--radius-medium) }`、`.border-muted { border-color: var(--border-color-muted) }`。
- `app-base.part3.css`：`.bg-default { background-color: var(--background-color-default) }`、`.text-body-small`、`.text-caption`。
- `app-base.part4.css`：`.transition-\[grid-template-rows\]`、`.grid-rows-\[0fr\]` 折叠工具类。
- `startup-permission-prompt.css`、`diff-viewer.css`：卡片内边距、边框与分隔线规则。

## DOM / class 对照

| 原版 | 重建（`ToolCardShell.tsx`） |
| --- | --- |
| `sT` 折叠面板 200ms grid 过渡 | 外层 `div.grid.transition-[grid-template-rows]`，内联 `gridTemplateRows` / `transitionDuration: 200ms` / `cubic-bezier(0.32, 0.72, 0, 1)`，`data-collapsible-panel-clip-state`，关闭 `aria-hidden` |
| `MT` disclosure 行 | `button` 保持 `TOOL_DISCLOSURE_TRIGGER_CLASS` + `data-disclosure-row-button` + `aria-expanded` + 新增 `data-panel-open` |
| 卡片外层 `w-full overflow-hidden rounded-medium border border-muted bg-default` | `TOOL_CARD_BODY_CLASS` 保持同名 class，挂在内层气泡 `data-testid="tool-call-card"` |
| 复制按钮 `absolute top-2 right-3 z-10` + `aria-label="Copy raw output"` | `data-testid="tool-card-copy"` 图标按钮（`CopyIcon` / `CheckIcon`），`aria-label`/`title` 默认 `Copy raw output`，复制后 `Copied`，复用 `useClipboard` |
| `JD` meta 页脚 `dl` | `dl[data-testid="tool-card-meta"][data-agent-transcript-ancillary]`，`border-t border-muted px-3 py-2 text-body-small text-muted`，`dt` muted + `dd` default |
| `xt` / `formatBytes` / `h` 格式化 | `formatDurationValue` / `formatOutputBytes` / `formatStartedValue`（同名导出以便单测） |
| `qie` 输出字节 | 优先 `outputBytes`，否则 `TextEncoder` 计算 `outputText` UTF-8 字节数 |
| 增删统计 / 流式指示 | 头部 `data-testid="tool-card-diff-stat"`（`+N` `text-success` / `-N` `text-danger`）与 `data-testid="tool-card-streaming"`（`animate-pulse` 圆点 + `Streaming`） |

## 差异说明

- 原版 `Jt` 面板挂载后保留 DOM（`inert` 防止交互）；重建保持同样的“首次展开后挂载、收起时 0fr + aria-hidden”行为，
  避免收起态暴露 `tool-call-card` 测试节点。
- 原版 `mn` 头部位于卡片内部（`px-3 py-1.5/py-2` 的分区），重建沿用现有 `ToolCardShell` 结构：disclosure 行在卡片外、
  body 气泡在上（`tool-call-card`）承载内容、复制按钮与 meta 页脚；不破坏 `ToolCallRow` / `renderRegisteredTool` /
  `tool-call-meta` 既有节点和 `cardClassName` 覆盖。
- 原版 meta 还包含 `Sandbox` / `Stored output`；外层 `ToolCardShell` 只负责 `Started` / `Duration` / `Output`，
  其余由各具体卡片在 children 中自行提供。
- 原版 `Started` 格式化通过 UTC 构造再以 en-US 输出，结果等价于本地时间 en-US `Dec 30, 2026 · 7:11 PM`，重建直接使用本地 `Intl.DateTimeFormat('en-US', ...)`。
- 重建 `ToolCallRow` 仍保留自身页脚（`tool-call-meta`），本轮只扩展外壳的通用 meta 行与复制/增删/流式能力，
  不修改 `ToolCallRow`（不在本任务 files_owned 内）。
