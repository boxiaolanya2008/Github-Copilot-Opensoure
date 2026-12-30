# R54 调研 — 消息气泡（用户 / 助手）与悬停操作行（R4-04）

原版依据（只读数据）：`github-app-no-soure/files/github-exe-extracted/assets/` 下
`Conversation-DTjFx5aJ.js`、`useConversationTaskOpener-Bff7rtj7.js`、
`userMessagePresentation-C6gSRpXG.js`、`sessionDisclosure-CTf4nkfc.js`、
`composer-extras-D4rKYh1Y.js`（复制按钮 `mo`）。本文件记录逐字文案、DOM/class/data-* 与重建差异。

## 1. 用户消息

### 1.1 气泡（`useConversationTaskOpener-Bff7rtj7.js` `vO` / `bO`，偏移约 79.9KB / 81.3KB）

```text
div.w-fit.max-w-full.text-body-medium.font-normal
    .rounded-large.ml-auto.px-3.py-2.5
    .bg-muted.text-default.[--inline-code-background:var(--background-color-neutral-muted)]
    [data-testid="user-message-bubble"][data-user-message-bubble][data-markdown-compact][data-selectable="true"]
  div[data-markdown-root]
```

- `vO` 基础 class：`w-fit max-w-full text-body-medium font-normal` + `rounded-large`（`gO`）+ `px-3 py-2.5`；
  `ml-auto` 仅 `variant !== "special"`；默认变体追加
  `bg-muted text-default [--inline-code-background:var(--background-color-neutral-muted)]`；
  `pending` 变体为 `border-overlay border-overlay-dashed bg-default text-default` 且非高对比模式加 `opacity-75`；
  `special` 变体为 `border border-muted bg-default text-default`。
- `bO` 渲染气泡元素并附加 `data-user-message-bubble`、`data-markdown-compact`、`data-selectable="true"`，
  内层 `<div data-markdown-root="">` 包裹 markdown。
- 普通用户行（特殊转发消息 `z2`，偏移约 87.3KB）：
  `div.group/message.my-2.flex.w-full.justify-end` > `div.w-fit.min-w-0.max-w-full` > 气泡；无折叠/截断，
  长文本直接按 `wrap-anywhere` 换行，代码块由 markdown 区域渲染（`data-component="code-block"`）。
- 附件占位（偏移约 132.6KB）：`div.flex.flex-wrap.justify-end.gap-2`，每个附件为
  `div/button.flex.items-center.gap-1.rounded-medium.border.border-muted.bg-default.px-2.py-1.text-body-small.text-default`，
  内含图标（14px）+ 文件名 `span.max-w-[240px].truncate`；可点击项 `aria-label="Open attachment ${displayName}"`。
  该结构属于富内容（`richDisplayContent`）分支，重建数据模型暂不携带附件。

### 1.2 操作行（`Hhe`，偏移约 1,174.8KB）

```text
div[data-testid="user-message-actions"]
    .mt-1.flex.items-center.transition-opacity.duration-150
    .pointer-events-none.opacity-0
    .group-hover/message:pointer-events-auto.group-hover/message:opacity-100
    .group-focus-within/message:pointer-events-auto.group-focus-within/message:opacity-100
    .justify-end
  span.relative.inline-flex.items-center.gap-1
    span.absolute.top-0.bottom-0.flex.items-center.whitespace-nowrap.right-full.mr-2
      → 等待中 text-body-small text-muted 文本 "Pending"
      → 否则（有 createdAt）时间戳 span（labelContext "Sent"）
    CopyButton aria-label="Copy user message"，description="Copy"
    （原版另有）Remove queued message / Edit message（aria-label "Edit message"，description "Edit"）
```

- 文案逐字：`Pending`、`Copy user message`、`Copy`、`Copied`（复制后 tooltip 1500ms）。
- 行根：`group/message my-2 flex w-full justify-end`，
  `data-testid="conversation-message-row" data-role="user" data-status="..." data-entities="row"`。

## 2. 助手消息

### 2.1 行与正文（`Conversation-DTjFx5aJ.js`，偏移约 85.8KB–97KB）

```text
div.group/message.flex.w-full.justify-start
    [data-testid="conversation-message-row"][data-role="assistant"][data-status][data-entities="row"]
  div.group/reasoning-activity.relative.min-w-0.flex-1.flex.flex-col.gap-2
    div.py-2 [data-assistant-message-id][data-entities="text"][data-markdown-compact]
            [data-markdown-breakout][data-selectable="true"]
            [data-a11y-chat-announcement="conversation"]
            [data-a11y-announcement-id="${sessionId}::${rowId}"]
      markdown 根：min-w-0 wrap-anywhere !text-body-medium !leading-[1.5]
                   [&>*]:my-0 [&_li]:my-0 [&_ol]:my-0 [&_p]:my-0 [&_pre]:my-0 [&_ul]:my-0
```

### 2.2 不完整响应（`Conversation-DTjFx5aJ.js` 偏移约 92.4KB）

```text
p.text-body-small.text-muted
  [data-a11y-chat-announcement="conversation"]
  [data-a11y-announcement-id="${sessionId}::incomplete:${rowId}"]
  文案："Incomplete response"
```

- 条件：响应被中断（原版 `yt`）且存在正文或思考（`jr || Rn`）；无 `data-testid`。

### 2.3 Working / 流式（`Conversation-DTjFx5aJ.js` 偏移约 110.9KB）

- 进行中默认标签 `Working`（`Ld(e)`：有 `activity` 用 activity，否则最后活动项 label，再否则 `Working`）；
  完成后摘要标签 `Worked`（`r.summary.work || "Worked"`）。原版由工具活动行 `zd` 承载，伴随 shimmer 与展开折叠。
- 助手 markdown 根带 `.prose`，原版流式时由 markdown 渲染器追加流式光标。

### 2.4 助手操作行（`useConversationTaskOpener-Bff7rtj7.js` 偏移约 1,115KB–1,119.5KB）

```text
div.-mt-1.flex.items-center.gap-2
  div.flex.min-w-0.items-center.gap-1
    （原版）书签按钮 aria-label "Bookmark to timeline"/"Remove bookmark from timeline"，description 同文案
    div.flex.items-center.gap-1.transition-opacity.duration-150.pointer-events-none.opacity-0
        .group-hover/message:pointer-events-auto.group-hover/message:opacity-100
        .group-focus-within/message:pointer-events-auto.group-focus-within/message:opacity-100
        .has-[[aria-expanded=true]]:pointer-events-auto.has-[[aria-expanded=true]]:opacity-100
        .has-[[aria-pressed=true]]:pointer-events-auto.has-[[aria-pressed=true]]:opacity-100
      CopyButton aria-label="Copy assistant message"，description="Copy response"
      （原版）More response actions 菜单：Share as secret gist / Fork chat from response / Fork session from response
      （原版）restore / take-edit / 费用与上下文用量等工具项
      span.ml-1.flex.min-w-0.items-center.pl-1
        时间戳 time.max-w-72.shrink.truncate.rounded-tiny!.text-body-small.text-muted（labelContext "Response sent"，可带 "· 时长"）
```

- 只要助手正文存在或时间戳存在，操作行就渲染（不要求同时有 `createdAt`）。

## 3. 复制按钮（`composer-extras-D4rKYh1Y.js` `mo`，偏移约 5KB）

- 图标按钮（icon-button `variant="invisible"`，`size="xsmall"`），`aria-label` 为 `Copy user message` /
  `Copy assistant message`，`description` 为 `Copy` / `Copy response`。
- 复制成功：图标换为对勾，tooltip 文案变 `Copied`，1500ms 后恢复；复制失败：toast 标题 `Couldn't copy`，
  说明 `Try selecting it and copying manually.`。

## 4. 重建实现与差异

| 项 | 原版 | 重建（`frontend/src/features/conversation/MessageBubble.tsx`） | 状态 |
|---|---|---|---|
| 用户气泡 class | `rounded-large` + 默认 `bg-muted` / pending 虚线 | 默认与 pending 两套 class 逐字对齐 | 已还原 |
| 用户气泡属性 | `data-testid="user-message-bubble"` + `data-user-message-bubble` 等 | 已补齐 | 已还原 |
| 用户操作行 | `Hhe` 悬停淡入、`Pending`/时间戳绝对定位在右侧 | 结构/class/文案逐字 | 已还原 |
| 助手操作行 | `-mt-1 ... gap-2` 双层容器 + Copy 在前 + 时间戳包裹 `ml-1 pl-1` | 已对齐；`data-testid="assistant-message-actions"` 为重建测试钩子保留 | 已还原（子集） |
| Incomplete response | `p.text-body-small.text-muted[data-a11y-chat-announcement][data-a11y-announcement-id="...::incomplete:..."]` | 已对齐（用 `messageId::incomplete` 代替 `sessionId::rowId`） | 已还原 |
| Working | 活动行 shimmer 标签 | 流式且正文为空时在消息内显示 `p[data-testid="assistant-message-pending"]` = `Working` | 简化 |
| 复制按钮 | 图标换成对勾 + tooltip `Copied` + 失败 toast | 本地内联对勾图标 + `title` 切换；失败静默 | 简化 |
| 时间戳 | 相对时间（`time-until`）+ tooltip 全量本地时间 + 上下文 `Sent`/`Response sent` | 复用 `format.ts` 的时钟格式与全量 title（`format.ts` 归他人维护） | 差异保留 |
| 附件占位 | 富内容附件 chips | props 无附件字段，调用方未提供 | 未还原 |
| 更多操作菜单 | Bookmark / Share as secret gist / Fork chat from response / Fork session from response / 费用与用量 | 无对应回调与功能 | 未还原 |
| 编辑/移除排队消息 | `Edit message`、`Remove queued message` | 无排队消息模型 | 未还原 |

## 5. 未还原项（明确记录）

1. 富内容附件与媒体（`richDisplayContent` 分支、附件 chips、点击打开）。
2. 助手操作菜单与书签、gist 分享、fork、费用/时长/上下文缓存显示、restore / take-edit。
3. 用户排队消息的编辑与移除按钮、转发/跨会话收执行（`Sent from ...`）。
4. 相对时间与 tooltip 组件系统。
5. 原版基于富 markdown（KaTeX、mermaid、代码高亮与代码块复制工具栏）的渲染，由 `MarkdownLite` 的简化实现替代。
