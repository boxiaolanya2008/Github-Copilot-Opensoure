# R4-03 调研 — 对话时间线主容器（ConversationTimeline / 加载行 / 加载指示）

源切片目录：`github-app-no-soure/files/github-exe-extracted/assets/`（只读数据）。
本文件记录第四轮 R4-03 对时间线主容器相关原版 chunk 的逐项对照与重建决策。

## 1. 来源切片

| 源文件 | 大小 | 与 R4-03 的关系 |
|---|---:|---|
| `Conversation-DTjFx5aJ.js` | 269 KB | 时间线渲染总装：`data-testid="conversation-body"` 滚动区、`w-full pt-[10px] pb-6[data-selection-boundary="conversation-transcript"][data-transcript-session-id]`、`[data-conversation-row-layout]`、`[data-conversation-recent-activity]`、工具调用列表 `Bu`、底部进度行 `Vd`、加载指示 `Rd`/`Ir`、空态容器与 `Vd` 加载面 |
| `ConversationLoadingRow-DKNSjd_p.js` | 53 KB | 加载行 `Ir`（memo）：`Ar` 选择文案、`Dr` 兜底、`at` 文案归一化、`xr` 通用文案过滤、`Q`/`G` 两套展示、`ot` 时长文案 |
| `ConversationLoadingIndicator-DrloV1An.js` | 44 KB | 加载指示 `At`（`G` 导出）：`flex items-center text-body-ui leading-body-ui text-muted`、spinner/标签/计时器、`layout: inline|centered`、`timerPosition: leading|trailing`、`·` 分隔、`Ot` 计时格式；另有 canvas agent loader（3D 点阵，重建未引入） |
| `streamingMarkdownBlocks-CjjtlgRy.js` | 11 KB | 流式 Markdown 块解析辅助：HTML 注释区间完整性 `c/l`、清理已闭合注释 `f`、解析入口 `r`、流式块切分 `a/S`（未闭合代码围栏、表格/列表边界保持） |
| `ChatSessionShell-DQaf0MOT.js` | 小 | 空态组件 `oe`：`flex flex-col items-center` + Copilot mark（48，`text-muted opacity-15`，`animate-onboarding-word-reveal`）+ `absolute mt-16 max-w-xl px-4` + `session-hint-text`；10 条基础提示 `N`；`hintIndex` 来自工具函数 `Hi(sessionId)`（字符码求和），不是定时轮播 |
| `renderOpenInMenuPopupSection-DJfA759E.js` | 大 | `Gi` 提示段落（`prose text-body-ui text-muted text-center opacity-0 animate-onboarding-word-reveal [&_code]:rounded-small [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5`，`animationDelay: 80ms`，`onAnimationEnd` 固化样式 `Ui`）、`Hi` 会话提示下标、`Ji` 附加提示 |
| `sessionDisclosure-CTf4nkfc.js` | 1.2 KB | 嵌套会话披露按钮（`Expand nested sessions` / `Collapse nested sessions`，`action-list` 图标按钮，仅工作区侧栏使用，不属于时间线；时间线不引入） |
| `ChatSessionShell-CjiH0B3U.js` / `ChatSessionSlot-Btw60JUV.js` | 81 B / 202 B | 壳层转发与上下文 `ChatSessionSlotContext`（`{ conversation, chat }`），空态内容通过 context 注入 `ChatPanel` |

## 2. 原版行为逐项对照

### 2.1 时间线外层与行顺序

- 外层：`div.w-full.pt-[10px].pb-6[data-selection-boundary="conversation-transcript"][data-transcript-session-id]`
  - 行布局容器：`div.pr-6.pl-5[data-conversation-row-layout]`
  - 活动列：`div.flex.min-w-0.flex-col.gap-2[data-conversation-recent-activity][data-testid="conversation-recent-activity"][data-streaming-recent]`
- 行种类：`session-notification`、`reasoning`（`Gl` → `ThoughtRow`）、`view-group` / `image-group` / `image-generation-group` / `office-file-group` / `tool-group` / `single`（`Bu` 工具调用列表 → `ToolCallRow`）、工具列表之外的用户/助手/系统行。
- 重建顺序：连续的工具消息合并为一个 `data-testid="tool-call-list"` 的 `div.flex.flex-col`；其余按消息顺序依次渲染 `ThoughtRow`、`ModelChangeRow`、`MessageBubble`。

### 2.2 工具调用折叠与聚合

- 原版 `Bu`：`const [showAll, setShowAll] = useState(false)`；`ee = showAll ? Infinity : 50`；`Fo(toolCallIds, activityItems, ee, 20)` 返回 `{ hiddenCount, toolCallIds, activityItems }`。
- 超出时在列表顶部（列表容器内部）渲染：
  `button[type=button][data-testid="tool-call-list-show-earlier"]`，class
  `group mb-2 flex w-full cursor-pointer items-center gap-2 rounded-small text-left text-body-ui leading-body-ui text-muted transition-colors hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default`，
  内容 `ChevronRightIcon(12)` + `Show ${hiddenCount} earlier tool calls`。
- 点击：记录隐藏数量，展开全部；布局副作用（`useLayoutEffect`）查找列表内第一个可聚焦元素并聚焦；若没有可聚焦元素则通过 `aria-live="polite"` 播报 `Showing ${n} earlier tool calls`。
- 重建：每组独立计算 `hiddenCount = max(0, items.length - maxVisibleToolCalls)`（默认 50），点击后 `expandedToolLists[groupKey]=true`，`useEffect` 中聚焦第一项按钮，否则写入 `sr-only aria-live="polite"` 公告；与原文案、testid、class 一致。
- 单个工具行 `ToolCallRow` 仍由既有文件负责（`data-testid="tool-call-list-item"`、`data-tool-call-list-item-key`、`marginBottom: 8`）。

### 2.3 加载行 `ConversationLoadingRow`（原 `Ir` / `Q` / `Ar`）

- 文案选择（`Ar`）：
  - `deliveryUncertain` → `Delivery unconfirmed`
  - `pluginPreparation` → 原样
  - `isResuming` → `presentation === 'agent' ? 'Resuming project' : 'Resuming session'`
  - `compacting`（blocking）→ `Compacting conversation…`
  - 候选键顺序：session = `[status, doing, surface, idle]`；coordinator = `[status, surface, idle]`；agent = `[status, surface, doing, tool, idle]`
  - 兜底（`Dr`）：agent = coordinator ? `''` : `Working`；session = `showThinkingWhenNoIntent ? 'Thinking' : fallbackLabel`
- 通用文案过滤（`xr`）：`Working`、`Thinking`、`Idle`、`Starting…`、`Creating…` 以及 `/^(?:\d+ )?(?:agents?|sessions?) working$/i` 不作为进度文案。
- 归一化（`at`）：`create/creating/created session(s)…` → `Starting session…`；`create workspace…` → `Preparing session`。
- 渲染（`Ir` memo）：
  - session：`ConversationLoadingIndicator`，`ariaLabel = 'Working'`（uncertain 时为文案本身），`labelClassName="truncate text-muted"`，`layout="inline"`，`testId="conversation-loading-row"`，`timerPosition="trailing"`，`timerClassName="text-muted"`，`spinnerSlotClassName="size-3.5"`，`inlinePaddingClassName="py-0"`，`showTimer`，`showSpinner`。
  - agent：`as="span"`，`className="min-w-0"`，`labelClassName="max-w-[480px] truncate text-muted"`，`showTimer`，`showSpinner = deliveryUncertain || !hasRunningAgents`。
- 动画/视觉：spinner 槽 `flex shrink-0 items-center justify-center size-3.5`；spinner 使用 `animate-spin` + `motion-reduce:animate-none`；`text-muted`；标签 `truncate`；计时器 `tabular-nums`。
- 重建文件 `ConversationLoadingRow.tsx` 同时导出 `normalizeLoadingLabel`、`meaningfulLoadingLabel`、`deriveConversationLoadingLabel` 与组件 `ConversationLoadingRow`。

### 2.4 加载指示 `ConversationLoadingIndicator`（原 `At` / `G`）

- 根元素默认 `div`（`as` 可改为 `span`），class：
  - inline：`flex items-center text-body-ui leading-body-ui text-muted` + `py-1`（`inlinePaddingClassName` 默认）
  - centered：`flex items-center justify-center text-body-ui leading-body-ui text-muted` + `py-1`
  - `showTimer || label` 时追加 `gap-2`，再拼接传入 `className`。
- 子元素顺序：spinner 槽 → 前置计时器（`timerPosition === 'leading'`）→ 标签 `span.min-w-0[labelClassName] > span.truncate|break-words` → 后置计时器（`timerPosition === 'trailing'`，有标签时先 `span[aria-hidden] ·` 再计时器）。
- 计时器：从 `workStartedAt ?? startedAt ?? 挂载时刻` 起每 1s 更新；格式 `Ot`：`<60s → ${n}s`；`<60m → ${m}m ${s}s`；否则 `${h}h ${m}m ${s}s`。
- `labelTooltip`（`detail`）：原版用 tooltip 展示；重建以 `title` 属性承载，保持可访问文本不变。
- 原版 `Dt` canvas 3D 点阵 agent loader（`loader.worker-*`）未重建，`ConversationLoadingRow` 以 spinner 路径代替；DOM 结构与 text/testid 保持一致。

### 2.5 空态与 10 条提示

- DOM：外层 `div.flex.min-h-full.flex-1.items-center.justify-center.py-6.pr-6.pl-5[data-conversation-empty-state]` → `div.flex.flex-col.items-center` → mark 容器 `div.opacity-0.animate-onboarding-word-reveal`（`CopilotMarkIcon size=48 class="text-muted opacity-15"`，`onAnimationEnd` 固化）→ `div.absolute.mt-16.max-w-xl.px-4` → `p[data-testid="session-hint-text"]`。
- `p` class：`prose text-body-ui text-muted text-center opacity-0 animate-onboarding-word-reveal [&_code]:rounded-small [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5`，`style={{ animationDelay: '80ms' }}`，`onAnimationEnd` 移除动画类并固化 `opacity:1`。
- 10 条逐字文案见 `DEFAULT_EMPTY_HINTS`（与 `ChatSessionShell-DQaf0MOT.js` 的 `N` 逐字一致；第 3/4 条含 `<code>/</code>`、`<code>@</code>`）。
- 提示下标：原版 `HintIndex = Hi(sessionId)`（字符码求和）取模，无定时器、无状态轮播；`isMyCopilot` 时使用单独文案 `I'm your chief-of-staff. I can help you stay organized.`（未纳入默认 10 条）。
- 更正：此前 `docs/research/09-conversation.md` 中“每 6 秒切换”的依据在原版 chunk 中不存在；R4-03 按原版改为按 `sessionId` 字符码求和确定性选条。
- `emptyMessage` 覆盖提示文本；`hints` 可替换提示列表。

### 2.6 流式 Markdown 块与流式视觉

- `streamingMarkdownBlocks-CjjtlgRy.js` 提供：
  - HTML 注释完整性扫描 `s/l/c`（未闭合 `<!--` 返回 `incomplete`）；
  - 清理仅含闭合注释的 html 节点 `u/f`；
  - 流式解析 `S`：以上一轮 `complete` 块 + `trailingOffset` 为基准只重新解析尾部，不完整的 html/表格/列表边界保持上一轮状态；未闭合代码围栏（`L`）与缩进容器（`U/trailingCode`）按行数兜底；
  - `i/x` 解析整段 markdown，`o/W` 判断临时闭合状态。
- 时间线重建中，`MessageBubble` 将 `streaming` 透传给 `MarkdownLite`，后者：
  - 未闭合代码围栏按 `code` 块渲染到文本末尾（对应原版未闭合围栏行为）；
  - 流式末尾渲染 `animate-pulse` 光标（原版流式末尾的脉冲提示视觉）；流式空内容显示 `Working`（`assistant-message-pending`）。
- `streamingMarkdownBlocks` 的深水块冻结（已提交块复用 React 节点）依赖原版 `Markdown` 渲染管线，重建的 `MarkdownLite` 为单遍解析；R4-03 未改动 `MessageBubble`/`MarkdownLite`（归其它成员），仅在时间线层保持 `streaming` 仅传给最后一条助手消息。

### 2.7 流式占位行

- 原版在活动列之后通过 `Vd`（`data-conversation-row-layout[data-conversation-loading-surface][data-loading-active][data-compact-top-gap]`，内层 `grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none` + `min-h-0 overflow-hidden[data-conversation-row-layout]`）渲染 `Tt2`（`Di` = `Ir` 加载行）或设置步骤 `xt2`。
- 重建：当 `streaming` 且最后一条消息不是助手行（例如工具调用运行中/等待用户）时，在活动列末尾渲染 `data-conversation-loading-surface` 容器 + `ConversationLoadingRow`（`startedAt=lastMessage.createdAt`，`showTimer`，`showSpinner`），文案默认 `Working`。最后一条为助手行时由 `MessageBubble`/`ThoughtRow` 负责（避免重复 `Working`/`Thinking`）。

### 2.8 会话披露 `sessionDisclosure-CTf4nkfc.js`

- 原版 `sessionDisclosure` 导出 `n`（`leadingVisual`，有披露时用 `span.flex.items-center.justify-center.group-hover/ws:invisible ...` 包裹）与 `t`（`action-list` 图标按钮：`label = isCollapsed ? 'Expand nested sessions' : 'Collapse nested sessions'`，`expanded = !isCollapsed`，`left = disclosureLeftPx`，class 含 `pointer-events-none absolute bottom-0 top-0 z-raised my-auto size-5 opacity-0 group-hover/ws:pointer-events-auto ...`）。
- 该披露属于嵌套会话列表/workspace 行（`group/ws`），不是对话时间线消息行；时间线不包含嵌套会话披露 DOM。R4-03 记录其 DOM/文案以便后续会话列表领域对照，不修改 `ChatSession*`。

## 3. 重建映射

| 原版 | 重建文件 | 说明 |
|---|---|---|
| `Conversation` 时间线布局、`Bu` 工具调用列表、`Vd` 加载面、空态容器 | `frontend/src/features/conversation/ConversationTimeline.tsx` | 保留全部 `data-*`、class、10 条提示；工具按连续分组、组内隐藏超额并显示 `Show N earlier tool calls` |
| `Ir` / `Q` / `Ar` / `at` / `xr` / `Dr` | `frontend/src/features/conversation/ConversationLoadingRow.tsx`（新建） | 文案推导、归一化、通用文案过滤、session/agent 两种展示 |
| `At`（`G` 导出）/ `Ot` / `kt` | `frontend/src/features/conversation/ConversationLoadingIndicator.tsx`（新建） | spinner + 标签 + 计时器 + `·` 分隔 + `layout`/`timerPosition` |
| `ChatSessionShell` 的 `oe` + `renderOpenInMenuPopupSection` 的 `Gi`/`Hi` | `ConversationTimeline.tsx` `EmptyState` | mark + `session-hint-text` + `onAnimationEnd` 固化 + 按 `sessionId` 字符码和选条 |
| `streamingMarkdownBlocks` 的未闭合围栏/流式尾部 | `ConversationTimeline.tsx` 传入 `streaming`；`MarkdownLite` 渲染 | 不修改 `MarkdownLite`（归属他人） |
| `sessionDisclosure` | 未引入时间线 | 属于工作区嵌套会话列表，记录供后续对照 |

## 4. 已知差异

- 未重建 canvas 3D 点阵 agent loader（`Dt` / `loader.worker-*`），以 spinner 替代；`agentLoader` prop 未实现。
- 原版 `ConversationLoadingRow` 的 `currentIntent` / `pluginPreparation` / `runningCall` 来自会话 store 与工具分类（`an` 映射，如 `Running a command`、`Searching code`、`Using a tool`）；重建保留纯函数入参与文案推导，时间线只传入 `progressLabel`/`startedAt`，未接入 store。
- 原版工具调用分组（`tool-group`、`view-group`、`office-file-group`、`image-group` 等）与任务卡未还原；连续工具统一归入 `tool-call-list`。
- 原版 `Markdown` 渐进块冻结（`markdown-progressive-processing`）未迁移；`MarkdownLite` 每帧全量解析。
- 原版空态提示会追加 `Ji()` 动态提示（快捷键/模式提示），默认仅保留 10 条基础文案。
- 虚拟化、framer-motion 动画、滚动到底部按钮、bottom spacer、focus frame 不在 R4-03 文件范围。
