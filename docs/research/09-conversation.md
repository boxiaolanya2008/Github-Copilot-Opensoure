# R09 调研 — 会话详情与对话时间线（Conversation）

源切片目录：`github-app-no-soure/files/github-exe-extracted/assets/`（只读数据）。
本文件记录原版会话详情/对话时间线的 DOM 结构、class 名、逐字文案、状态流与重建映射决策。

## 1. 来源切片

| 源文件 | 大小 | 内容与结论 |
|---|---:|---|
| `Conversation-DTjFx5aJ.js` | 269,263 B | 会话视图主 chunk：滚动容器、虚拟化时间线、`[data-conversation-row-layout]` 网格、`conversation-message-row` 行、`tool-call-group` / `tool-call-list-item` / `tool-call-list-show-earlier` 工具调用列表、`assistant-reasoning-progress` 思考行、空态/加载态、`conversation-transcript` 选择边界 |
| `useConversationTaskOpener-Bff7rtj7.js` | 1,664,933 B | 消息气泡组件 `vO`/`yO`（用户气泡 `rounded-large bg-muted px-3 py-2.5`）、`bO` 消息布局、`Hhe` 用户消息操作行（`user-message-actions`、`Sent` 时间戳、`Copy user message`）、`CO` 折叠容器、`tt/Thought` 文案上下文、排队消息分隔行 |
| `useWebSocketTransport-B_zITPWP.js` | 3,996,615 B | `session_event` 信封与内层事件归约、`Model changed ...` 文案生成 `tCe`/`sCe`/`cCe`、`data-testid="conversation-body"` 选择器、`turn-segment`/tool call 数据结构 |
| `ConversationLoadingRow-DKNSjd_p.js` | 53,430 B | 加载/工作行：`Resuming session`、`Resuming project`、`Starting a session`、`Starting session${…}`、`Thinking`、`Working`、`Idle`、`Loading`、`Waiting`；`Thought for ${…}s` 格式化函数 |
| `ConversationLoadingIndicator-DrloV1An.js` | 44,491 B | 加载动画 worker（`loader.worker-*`）与持续时间格式 `${n}m ${r}s` |
| `chatFacts-DSDVVmI0.js` | 663 B | 会话事实查询导出（`chatFacts`、`hasActiveWork`、`turnWorking`、`settled` 等），仅转发态选择器 |
| `reasoningVisibilityStore-B0G3N629.js` / `-CdvfuiZ8.js` | 778 B / 小 | 偏好键 `reasoning-visibility`（version 4）与设置联动 `conversation.reasoning.collapsed`：展开过思考后保留展开能力 |
| `AgentDescriptionTooltip-DXLUsCfr.js` | 104,211 B | 模型/代理描述 tooltip 文案（`Agent description`、`Default model`、`Context` 等），不参与时间线渲染 |
| `composerMarkdownEscapes-jtlU8eLA.js` | 88 B | 反斜杠转义 `\([*_`~])` → `$1`，供输入/渲染转义复用 |
| `ui-ws-chat.png` / `ui-ws-conversation.png` / `ui-ws-conversation2.png` | 截图 | 空会话（GitHub 标志 + composer）、`Resuming session` 加载态、真实会话的工具调用与 `Thought for Ns` 行布局 |

## 2. 原版 DOM 结构与 class（从压缩产物提取）

### 2.1 时间线布局

`Conversation-DTjFx5aJ.js` 中会话主体：

```text
div[data-conversation-session-id]
  div.peer.relative.min-h-0.flex-1.overflow-y-auto[data-testid="conversation-body"]
    div.w-full.pt-[10px].pb-6[data-selection-boundary="conversation-transcript"][data-transcript-session-id]
      div[data-conversation-leading-transcript]
        div.pr-6.pb-4.pl-5[data-conversation-row-layout]
          div.flex.min-w-0.flex-col ...
```

原版 CSS（`App-qt0aIhk0.css`）对 `[data-conversation-row-layout]` 定义了内容网格：

- `--conversation-row-content-width: 45.25rem`、`--conversation-row-breakout-width: 69.25rem`
- 列：`full-start | breakout-start | content-start | content-end | breakout-end | full-end`
- 直接子元素 `grid-column: content-start / content-end; min-width: 0`，因此时间线行无需自造宽度，交给原版 grid 即可得到截图中的居中内容列。

末行与空态：

- 空态容器：`div.flex.min-h-full.flex-1.items-center.justify-center.py-6.pr-6.pl-5[data-conversation-empty-state]`
- 底部占位：`div[data-testid="conversation-bottom-spacer"]`
- 焦点框：`div[data-testid="conversation-focus-frame"].pointer-events-none.absolute.inset-0.z-20...`
- 滚动到底部按钮 `aria-label="Scroll to bottom"`（原文案）。
- 会话选择边界 `[data-conversation-session-id]`、`[data-testid="conversation-body"]` 决定视口是否在底部：`data-viewport-at-bottom`。

### 2.2 消息行

每行统一属性：

```text
data-testid="conversation-message-row"
data-role="user" | "assistant" | "system"
data-status="streaming" | "complete" | ...
data-entities="row"
```

助手行：

```text
div.group/message.flex.w-full.justify-start
  div.group/reasoning-activity.relative.min-w-0.flex-1.flex.flex-col.gap-2
    div.py-2[data-assistant-message-id][data-entities="text"][data-markdown-compact][data-markdown-breakout][data-selectable="true"]
      div.prose.min-w-0.wrap-anywhere.!text-body-medium.!leading-[1.5][&>*]:my-0 ...
```

- 助手文本外层 class 常量来自 `DiffViewer-DRsaPty8.js` 导出：`py-2`（`ue`）与
  `min-w-0 wrap-anywhere !text-body-medium !leading-[1.5] [&>*]:my-0 [&_li]:my-0 [&_ol]:my-0 [&_p]:my-0 [&_pre]:my-0 [&_ul]:my-0`（`pe`）。
- 原版 markdown 区域带 `.prose` 类（CSS 有 `[data-role=assistant] [data-assistant-message-id] .prose` 规则）。

用户消息气泡（`vO` 默认变体，`useConversationTaskOpener`）：

```text
div.w-fit.min-w-0.max-w-full
  div.w-fit.max-w-full.text-body-medium.font-normal.rounded-large.ml-auto.bg-muted.text-default
      .[--inline-code-background:var(--background-color-neutral-muted)].px-3.py-2.5
      [data-user-message-bubble][data-markdown-compact][data-selectable="true"]
    div.prose... [data-markdown-root]
```

- 变体：`pending` → `border-overlay border-overlay-dashed bg-default`，非窄屏再加 `opacity-75`；`special` → `border border-muted bg-default`。
- 行容器为 `group/message flex w-full justify-end my-2`（用户）与 `justify-start`（助手）。
- 操作行（`Hhe`）：`data-testid="user-message-actions"`，
  `mt-1 flex items-center justify-end gap-1`；时间戳 `<time>` 文案 `Sent` 上下文、`text-body-small text-muted tabular-nums rounded-tiny`；复制按钮 aria-label `Copy user message` / `Copy assistant message`，`Copied` 为复制后提示。

### 2.3 思考行（Thought）

`Gl` 组件（`Conversation-DTjFx5aJ.js`，约 23.5KB 偏移）：

```text
div[data-standalone-reasoning][data-entities="reasoning"]
  div[data-testid="assistant-reasoning-progress"][data-a11y-chat-announcement="reasoning"][data-streaming]
    button[data-testid="assistant-reasoning-toggle"][aria-expanded]
      span.shrink-0.text-muted  (thought_balloon 图标，size 12)
      span.min-w-0.truncate     ("Thinking" 或 "Thought for Ns")
      (可选) " · " + 折叠摘要
    div.pb-1.5[data-testid="assistant-reasoning-body"][data-selectable="true"]
      div.ml-[6.5px].border-l.border-muted.pl-4
        推理正文
```

- 标签逻辑：进行中 `Thinking`；结束后 `Thought for ${e===null||t===null||t<=e?1:Math.max(1,Math.floor((t-e)/1e3))}s`
  （`ConversationLoadingRow-DKNSjd_p.js` 的 `hi`/`ot` 函数逐字保留）。
- 折叠默认值来自设置 `conversation.reasoning.collapsed`（`reasoningVisibilityStore` + `subscribeSetting`）。
- 触发按钮 class：`flex w-full cursor-pointer items-center gap-2 text-left text-body-ui leading-body-ui text-muted hover:text-default`。

### 2.4 工具调用行与工具调用列表

工具调用列表容器（`Bu`，`Conversation-DTjFx5aJ.js` 约 52.6KB）：

- 默认最多展示 50 条，超出时顶部显示按钮：
  `data-testid="tool-call-list-show-earlier"`，class
  `group mb-2 flex w-full cursor-pointer items-center gap-2 rounded-small text-left text-body-ui leading-body-ui text-muted transition-colors hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default`，
  文案 `Show ${V} earlier tool calls`。
- 点击后屏幕阅读器公告 `Showing ${e} earlier tool calls`。
- 列表项：`div[data-testid="tool-call-list-item"][data-tool-call-list-item-key]`，间距 `marginBottom: 8`（末项 0）。
- 触发/展开结构由 `CO`（`useConversationTaskOpener`）实现：折叠面板 `data-testid="tool-call-group"`，
  触发按钮带 `data-disclosure-row-button`，默认触发 class
  `flex w-full cursor-pointer items-center gap-2 text-left text-body-ui leading-body-ui text-muted hover:text-default`。
- 工具调用输出面板（`useConversationTaskOpener`）：`div[data-testid="tool-call-output"].border-t.border-muted`，
  头部 `flex items-center justify-between gap-3 border-b border-muted px-3 py-1.5`，输出
  `select-text px-3 py-2` + `pre.min-w-0.whitespace-pre-wrap.break-all.font-mono.text-code-block.leading-code-block`，失败 `text-danger`。
- 工具组摘要文案（`su`）：
  - bash 有描述：`pu(description)`（首字母大写）或 `Ran ${mu(command)}`（首行截断 60 字符加 `…`）
  - 多条：`${t} and ${i} other tool call${i===1?'':'s'}`
  - 无 bash：`Used ${e} ${e===1?'tool':'tools'}` / `${i.map(lu).join(', ')}${', and N other tools'}`
  - 运行中带 `Session idle`、通知数 `(N notification(s))` 等。
- `view-group` 容器：`mt-1 w-full overflow-hidden rounded-medium border border-muted bg-default`。

### 2.5 模型变更 / 系统行

`useWebSocketTransport-B_zITPWP.js` 中模型变更文案生成函数：

- `tCe`: `Model changed ${from} to ` / `Model will change ...` / `Changing model ...` /
  `Queued: Model will change ...` / `Limit reached. Model changed ...` / `Content policy refusal. Model changed ...` /
  `${autoModelLabel ?? 'Auto'} switched ...`
- `rc`: `From ${previous}`；`sCe`: 组合 `previousModel` 与新模型（含 `reasoningEffort`、`contextTier`、`autoTier`）。
- `observedUnderAuto` 追加 ` to match task complexity.`。
- 原版 `Agent changed to Default.` / `Agent changed to ${name}.` 属于代理切换系统消息。
- 重建中统一渲染为 `ModelChangeRow`：`data-testid="conversation-message-row" data-role="system"`、
  内层 `data-testid="model-change-row"` 使用 `text-body-ui leading-body-ui text-muted` 与 `Model changed to ...` 文案。

## 3. 原版文案清单（逐字）

- 加载：`Resuming session`、`Resuming project`、`Starting a session`、`Starting session`、`Loading`、`Thinking`、`Working`、`Idle`、`Waiting`
- 思考：`Thinking`、`Thought for ${n}s`
- 工具调用：`Show ${n} earlier tool calls`、`Showing ${n} earlier tool calls`、`Ran ${command}`、`Used ${n} tool(s)`、`Session idle`、`(${n} notification(s))`
- 消息操作：`Copy user message`、`Copy assistant message`、`Copy`、`Copied`、`Sent`、`Retry`、`Pending`
- 模型变更：`Model changed to ${name}`、`Model changed from ${prev} to ${next}`、`Limit reached. Model changed from ${prev} to ${next}`、`Content policy refusal. Model changed from ${prev} to ${next}`、`Auto switched from ${prev} to ${next}`、`Model will change to ${name}`、`Changing model to ${name}`、`Queued: Model will change to ${name}`
- 错误/空态/滚动：`Couldn't load earlier messages.`、`Earlier messages could not be loaded. Scroll up to try again.`、`Earlier messages loaded.`、`Scroll to bottom`、`Tool calls and agent activity will appear here once the session starts working.`、`No activity yet`

## 4. 状态与数据流观察

1. 服务端事件信封为 `{ type: 'session_event', session_id, event: { id, type, timestamp, kind, data } }`
   （`useWebSocketTransport` 中 `case 'event'` / `case 'batch'` 展开；`docs/research/31-agent-engine.md` 记录了重建引擎的同一形状）。
2. 时间线行由会话归约结果（`rowsById`、`turnSegmentsById`、`toolCallsById`、`messagesById`、`turnsById`）驱动；
   原版虚拟化器按可见行渲染，最近活动行保留实时。
3. `session.model_change` 同时更新会话模型配置并可能在时间线产生系统通知（`suppressModelChangeNotice` / `suppressModelChangeProjection` 标记）。
4. 思考可见性持久化在 `reasoning-visibility`（localStorage，version 4），`hasExpandedReasoning` 为 true 时新思考默认展开。
5. `composerMarkdownEscapes` 的反斜杠规则用于输入侧转义，避免 `* _ \` ~` 被误解析。

## 5. 重建映射

| 原版符号 | 重建文件 | 说明 |
|---|---|---|
| `Conversation` 时间线布局、`Bu` 工具列表、`Gl` 思考行 | `frontend/src/features/conversation/ConversationTimeline.tsx`、`ThoughtRow.tsx`、`ToolCallRow.tsx` | 保留 `data-*` 属性、class 与文案；最多 50 条工具调用 + `Show N earlier tool calls` 折叠 |
| `vO`/`yO`/`bO` 消息气泡、`Hhe` 操作行 | `MessageBubble.tsx` | 用户右对齐 `rounded-large bg-muted px-3 py-2.5` 气泡、助手 `py-2` markdown 行、右对齐小字时间戳与复制按钮 |
| `tCe`/`sCe` 模型变更文案 | `ModelChangeRow.tsx`、`conversationApi.ts` | 系统行展示 `Model changed ...` |
| `Conversation` 行归约与 `useWebSocketTransport` 事件 | `conversationApi.ts` | `loadSessionDetail` 容错 RPC + `applySessionEvent` 增量归约 |
| `ConversationLoadingRow` 的 `Thought for` 格式 | `format.ts` | 逐字规则：缺失或结束 ≤ 开始 → 1s，否则 `max(1, floor((end-start)/1000))` |
| `composerMarkdownEscapes`、markdown 区域 | `MarkdownLite.tsx` | 安全渲染段落/标题/列表/引用/代码块/行内代码/粗斜体/安全链接 |
| 会话 composer 区（`$de`：`conversation-composer-area`、`conversation-status-area`、`Steer this session…`、`Background N` 胶囊） | `ChatDetailPage.tsx` + `features/composer/MessageComposer` | 覆盖式底部 composer、运行中 Background 胶囊、状态行 `${sessionId}/${model}` + 模式 + 状态圆点 |
| 会话标题栏（标题 + `Run` 播放 / `Toggle panel`） | `ChatDetailPage.tsx` + `shell/classes`、`shell/icons` | 复用原版按钮 class 与图标，面板开关读写 `uiStore.rightPanel` |

## 6. 已知差异与限制

- 原版使用虚拟化列表（按可见行挂载）与 framer-motion 动画；重建使用普通列表渲染，数据量大时无虚拟化。
- 原版工具调用分组（`tool-group`、`office-file-group`、`view-group`、`image-group`）与任务卡未完全还原，重建按单条工具消息渲染折叠行。
- 原版时间戳仅在悬停操作行中淡入；重建按需求常驻右对齐小字显示。
- 原版 `Conversation` 含侧聊天、队列分隔、fork 原历史、任务时间线等复杂特性，重建聚焦会话详情核心时间线。

## 7. v3 真实流式与工具卡片（feat-09）

- 工具卡片对应原版 `tool-call-list-item` / `data-disclosure-row-button` 交互，新增真实工具名、参数 JSON、运行状态（Running/Completed/Failed/Cancelled）、结果与错误文本展示；`Data` 形状对齐 `backend/src/agent/tools.ts` 的 `executeTool` 返回值（`{ ok, output, error?, metadata? }`）。
- 事件归约同时兼容原版 `assistant.message_delta` / `tool.execution_start` / `tool.execution_complete` 与 RUNTIME-SPEC 第 4 节的 `message_delta` / `message_completed` / `tool_call` / `tool_result` / `status` / `error`，负载可平铺或放在 `data` 中。
- 空态与错误态：新会话欢迎 + 建议（可点击回填）、错误横幅/行内重试按钮；所见数据全部来自后端与 `session_event`，无演示消息。
