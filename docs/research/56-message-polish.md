# R56 调研 — 消息气泡与思考行视觉（MessageBubble / ThoughtRow / ReasoningBlock）

源切片目录（只读数据）：`github-app-no-soure/files/github-exe-extracted/assets/`。
本文件记录第五轮 R5-11 的原版依据：用户消息气泡、助手消息排版、悬停操作行、思考过程折叠行与
reasoning markdown 容器，以及重建实现的对应关系。

## 1. 来源切片

| 源文件 | 关键位置 | 内容与结论 |
|---|---:|---|
| `useConversationTaskOpener-Bff7rtj7.js` | 约 78.4KB（`vO` 用户气泡、`bO` 包装器）、约 1.13MB（助手操作行）、约 1.176MB（`Hhe` 用户消息操作行） | 用户气泡 `vO`、悬停操作行、`Copy response` / `Copy user message` / `Copy assistant message` |
| `Conversation-DTjFx5aJ.js` | 约 23.7KB（`Gl` 思考行）、约 90KB（助手文本容器） | 思考行 `Gl`、助手 markdown 容器 `ai`、`Incomplete response`、`data-disclosure-row-button` |
| `StartupPermissionPrompt-B3VSX06M.js` | 约 10.5KB–13.5KB（`un` 折叠行、`Jt` 可折叠面板） | `un` 导出为 `jc`（折叠触发按钮）、`Jt` 导出为 `kc`（grid-rows 折叠面板，200ms） |
| `accordion-BKLkmnUX.js` | 末尾（`J` 导出为 `xt`） | 折叠图标视觉：`ThoughtBalloonIcon` 默认层 + 悬停/展开切换的 Chevron 旋转层 |
| `ActivityTicker-gwpex6Wx.js` | `Tn`（导出为 `t`） | 思考摘要文字使用活动文字动画组件（`min-w-0 text-disabled`） |
| `useWebSocketTransport-B_zITPWP.js` | 约 1.265MB（`Tot`，导出为 `qV` 即 `Ht`） | "Thinking" 活动标签的文字微光：`data-text-shimmer` + `.text-shimmer-overlay` + `.text-shimmer-overlay-text[data-text]`，时长 2s |
| `ConversationLoadingRow-DKNSjd_p.js` | `ot`（导出为 `K` 即 `hi`） | `Thought for ${1 或 max(1, floor((end-start)/1000))}s` |
| `DiffViewer-DRsaPty8.js` | 顶部常量 `ue`/`pe`（导出为 `c`/`d` 即 `ii`/`ai`） | 助手行容器 `py-2`；markdown 根类 `min-w-0 wrap-anywhere !text-body-medium !leading-[1.5] [&>*]:my-0 [&_li]:my-0 [&_ol]:my-0 [&_p]:my-0 [&_pre]:my-0 [&_ul]:my-0` |
| `ReadOnlyTextSelectionContextMenu-DQDX0RyT.js` | `ad`（导出为 `y` 即 `np`） | 用户消息 markdown 根类：`prose w-full min-w-0 max-w-none [&_.katex-display]:overflow-x-auto [&_.katex-display]:overflow-y-hidden` + `prose-sm` + tone/className |
| `userMessagePresentation-C6gSRpXG.js` | 全文 | 用户消息展示模型（排队/撤销/PR 刷新通知过滤等），不改变气泡 DOM |
| `sessionDisclosure-CTf4nkfc.js` | 全文 | 会话列表的嵌套折叠按钮，与消息思考行无关 |
| `reasoningVisibilityStore-B0G3N629.js` | 全文 | `ReasoningVisibilityStore`：`hasExpandedReasoning` 跨会话记忆是否展开过思考过程；设置 `conversation.reasoning.collapsed` 打开时标记已展开 |
| `app-base.part*.css` | part7（`@container (width>=540px)`）、part8（`text-shimmer-*`）、part5（`group-data-panel-open:*`） | 用户气泡 540px 容器最大宽 80%、shimmer 与折叠图标工具类均来自原版 CSS |

## 2. 原版 DOM 与类名

### 2.1 用户消息（`z2` + `vO` + `bO`）

```text
div.group/message.my-2.flex.w-full.justify-end
  div.max-w-full.@[540px]:max-w-[80%]
    div[data-testid=user-message-bubble][data-user-message-bubble][data-a11y-chat-announcement=conversation][data-markdown-compact][data-selectable=true]
        .w-fit.max-w-full.text-body-medium.font-normal.rounded-large.px-3.py-2.5
        .ml-auto.bg-muted.text-default.[--inline-code-background:var(--background-color-neutral-muted)]      (default)
        .ml-auto.border-overlay.border-overlay-dashed.bg-default.text-default.opacity-75                     (pending)
        .border.border-muted.bg-default.text-default                                                          (special)
      div[data-markdown-root].prose.prose-sm.w-full.min-w-0.max-w-none.text-body-medium.text-default
```

### 2.2 用户消息操作行（`Hhe`）

```text
div[data-testid=user-message-actions]
  .mt-1.flex.items-center.transition-opacity.duration-150.pointer-events-none.opacity-0
  .group-hover/message:pointer-events-auto.group-hover/message:opacity-100
  .group-focus-within/message:pointer-events-auto.group-focus-within/message:opacity-100
  .justify-end
  span.relative.inline-flex.items-center.gap-1
    span.absolute.top-0.bottom-0.flex.items-center.whitespace-nowrap.right-full.mr-2   (Pending / 时间戳)
    复制按钮（aria-label=Copy user message，description=Copy）
```

### 2.3 助手消息（行容器 `ii=py-2` + 文本容器 `ai` + 操作行）

```text
div.group/message.flex.w-full.justify-start
  div.group/reasoning-activity.relative.min-w-0.flex-1.flex.flex-col.gap-2
    div[data-assistant-message-id][data-entities=text][data-markdown-compact][data-markdown-breakout][data-selectable=true]
       [data-a11y-chat-announcement=conversation][data-a11y-announcement-id]
       .py-2(.text-danger 失败时)
      markdown 根：.min-w-0.wrap-anywhere.!text-body-medium.!leading-[1.5].[&>*]:my-0.[&_li]:my-0.[&_ol]:my-0.[&_p]:my-0.[&_pre]:my-0.[&_ul]:my-0
    div.-mt-1.flex.items-center.gap-2
      div.flex.min-w-0.items-center.gap-1
        div[data-testid=assistant-message-actions]
          .flex.items-center.gap-1.transition-opacity.duration-150.pointer-events-none.opacity-0
          .group-hover/message:pointer-events-auto.group-hover/message:opacity-100
          .group-focus-within/message:pointer-events-auto.group-focus-within/message:opacity-100
          .has-[[aria-expanded=true]]:pointer-events-auto.has-[[aria-expanded=true]]:opacity-100
          .has-[[aria-pressed=true]]:pointer-events-auto.has-[[aria-pressed=true]]:opacity-100
          复制按钮（aria-label=Copy assistant message，description=Copy response）
          span.ml-1.flex.min-w-0.items-center.pl-1 > time.max-w-72.shrink.truncate.rounded-tiny!.text-body-small.text-muted
```

失败/中断：`Incomplete response` 使用 `p.text-body-small.text-muted`，`data-a11y-announcement-id="${sessionId}::incomplete:${rowId}"`。
空内容流式态显示 `Working`（`text-body-ui leading-body-ui text-muted`）。

### 2.4 思考行（`Gl` = ReasoningActivityRow）

```text
div[data-testid=assistant-reasoning-progress]
   [data-a11y-chat-announcement=reasoning][data-a11y-announcement-id]
   [data-a11y-chat-announcement-copy=true][data-streaming=(active ? "true" : 无)]
  button[data-disclosure-row-button][data-testid=assistant-reasoning-toggle]
         [data-panel-open(展开时)][aria-expanded]
         .group.flex.w-full.cursor-pointer.items-center.gap-2.rounded-small.text-left
         .text-body-ui.leading-body-ui.text-muted.hover:text-default
         .focus-visible:outline-2.focus-visible:-outline-offset-2.focus-visible:outline-focus-default
    span.relative.flex.shrink-0.items-center.justify-center.size-3.5
      span[data-disclosure-visual=default]
           .absolute.inset-0.flex.items-center.justify-center
           .group-hover:opacity-0.group-focus-visible:opacity-0.group-data-panel-open:opacity-0
        ThoughtBalloonIcon(size=12, className="text-muted")
      span[data-disclosure-visual=chevron]
           .absolute.inset-0.flex.items-center.justify-center.text-muted.opacity-0
           .transition-[rotate].duration-150.ease-out.motion-reduce:transition-none
           .group-hover:opacity-100.group-focus-visible:opacity-100
           .group-data-panel-open:rotate-90.group-data-panel-open:opacity-100
        ChevronRightIcon(size=12)
    active:  span[data-text-shimmer][style=--text-shimmer-duration:2s;--text-shimmer-spread:max(24,len*2)px].shrink-0
               "Thinking"
               span.text-shimmer-overlay[aria-hidden] > span.text-shimmer-overlay-text[data-text="Thinking"]
    stable:  span.min-w-0.truncate > "Thought for Ns"
    active+collapsed+summary:
               span.shrink-0.text-disabled > "·"
               ActivityTicker(text=summary, className="min-w-0 text-disabled")
    shortcut hint (5s 后):
               span.shrink-0.text-disabled > "·"
               span.shrink-0.text-disabled > "${shortcut} to expand"
  折叠面板（原版 `kc=Jt`，padded=false）：
    div.grid.transition-[grid-template-rows].ease-[cubic-bezier(0.32,0.72,0,1)]
        style: grid-template-rows 1fr/0fr；transition-duration 200ms
      div.min-h-0.overflow-hidden[data-collapsible-panel-clip-state=open|closed][aria-hidden=关闭时 true]
        div.pb-1.5[data-testid=assistant-reasoning-body][data-selectable=true]
          div.ml-[6.5px].border-l.border-muted.pl-4
            markdown:
              .pt-1.5.text-body-ui.italic.leading-body-ui
              .[&_code]:not-italic.[&_pre]:not-italic.[&_em]:not-italic
              .[&_pre]:p-2.[&_pre]:max-h-48.[&_pre]:overflow-auto.[&_pre]:text-[0.85em].[&_pre_code]:text-inherit
              tone=muted, streaming=active
```

折叠交互：点击按钮时若当前折叠则先调用 `markReasoningExpanded()`（写入 `ReasoningVisibilityStore`，之后不再显示快捷键提示），
再切换 `onCollapsedChange(!collapsed)`；折叠 200ms 后卸载面板内容。

### 2.5 独立思考行外层

```text
div.group/message.flex.w-full.justify-start[data-testid=conversation-message-row][data-role=assistant][data-entities=reasoning]
  div.group/reasoning-activity.relative.min-w-0.flex-1.flex.flex-col.gap-2
    div.group-has-[[data-grouped-leading-reasoning]]/reasoning-activity:hidden
       [data-standalone-reasoning][data-entities=reasoning]
      ReasoningActivityRow
```

## 3. 原版到重建的差异与处理

| 项目 | 原版 | 重建前 | 处理 |
|---|---|---|---|
| 用户气泡外层宽度 | `max-w-full @[540px]:max-w-[80%]` | `w-fit min-w-0 max-w-full` | 改为 `w-fit min-w-0 max-w-full @[540px]:max-w-[80%]`（类名已存在于 `App CSS part7`） |
| 用户气泡无障碍标注 | `data-a11y-chat-announcement="conversation"` | 缺失 | 补齐 |
| 用户/助手操作行 | 悬停与焦点显现、复制按钮文案 | 已一致 | 保留 |
| 助手 markdown 根类 | `pe`（`!leading-[1.5]` 等） | `MARKDOWN_ROOT_CLASS` 逐字一致 | 保留 |
| 思考行折叠图标 | 默认 ThoughtBalloon + hover/展开切换的 Chevron 旋转层 | 仅静态 ThoughtBalloon | 补齐 `data-disclosure-visual` 双层与 `group-data-panel-open:*` 工具类 |
| 活动态 "Thinking" | `data-text-shimmer` 微光文字（2s） | 普通 span | 新增 `ShimmerLabel`，样式变量与 class 完全对齐 |
| 折叠面板动画 | `grid-template-rows` 200ms + 延迟卸载 | 条件渲染无动画 | 新增 `CollapsiblePanel` 复刻 200ms 过渡与卸载 |
| 耗时文案 | `Thought for Ns`（`formatThoughtDuration`/`formatDurationMs`） | 已一致 | 保留；props `durationMs`/`thoughtMs` 兼容 |
| 思考摘要 | `ActivityTicker`（动画文字） | `span.min-w-0.truncate.text-disabled` | 保留文本与类名（重建无 ActivityTicker 实现，静态截断视觉一致） |
| 模块归属 | 思考行内联于 Conversation | 思考行在 `ReasoningBlock.tsx`，`ThoughtRow.tsx` 仅包装 | 将 `ReasoningActivityRow` 及 helper 移入 `ThoughtRow.tsx`，`ReasoningBlock.tsx` 重导出以保持导出兼容并满足源码约定测试 |

## 4. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`：本次改动文件无错误（仓库其余 `toolRegistry.tsx` 报错属其他 worker 范围）。
- `npx vitest run tests/conversation-components.test.ts`：`ThoughtRow / ReasoningBlock` 与 `MessageBubble` 用例通过；
  其余 `MarkdownLite` / `ConversationTimeline` / `ConversationEmptyState` 失败为其他文件既有问题，不在本任务 owned 范围。
