# S56 子系统 — 消息气泡与思考行视觉（MessageBubble / ThoughtRow / ReasoningBlock）

实现文件：`frontend/src/features/conversation/MessageBubble.tsx`、`frontend/src/features/conversation/ThoughtRow.tsx`、
`frontend/src/features/conversation/ReasoningBlock.tsx`
调研记录：`docs/research/56-message-polish.md`
关联文档：`docs/subsystems/09-conversation.md`（会话时间线与行路由）

## 1. 职责

- `MessageBubble` 渲染 system / user / assistant 三类消息行：用户气泡、助手 markdown 排版、悬停/聚焦操作行与时间戳。
- `ThoughtRow` / `ReasoningActivityRow` 渲染可折叠的思考过程行：活动态 "Thinking" 微光文字、完成态 "Thought for Ns"、
  活动摘要与 5s 后的展开快捷键提示、ThoughtBalloon/Chevron 切换图标、200ms grid-rows 折叠面板与斜体 markdown 容器。
- `ReasoningBlock` 把 `ConversationMessage`（`kind: thought | reasoning | thinking`）适配到 `ReasoningActivityRow`，
  并持久化折叠偏好（`conversation.reasoning.collapsed` 与 `ReasoningVisibilityStore`）。

## 2. 对外契约

```ts
export interface MessageBubbleProps {
  role: ConversationRole;
  content: string;
  messageId?: string;
  createdAt?: string;
  streaming?: boolean;
  status?: string;
  className?: string;
}

export interface ThoughtRowProps {
  content: string;
  isActive?: boolean;
  startedAt?: string;
  completedAt?: string;
  durationMs?: number;
  thoughtMs?: number;
  defaultCollapsed?: boolean;
  announcementId?: string;
  createdAt?: string;
  shortcutLabel?: string;
}

export interface ReasoningActivityRowProps {
  content: string;
  isActive?: boolean;
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  startedAt?: string;
  completedAt?: string;
  durationMs?: number;
  thoughtMs?: number;
  announcementId?: string;
  shortcutLabel?: string;
}

export interface ReasoningBlockProps {
  message: ConversationMessage;
  className?: string;
}
```

`ReasoningBlock.tsx` 重导出 `ReasoningActivityRow`、`normalizeReasoningMarkdown`、`reasoningSummary`，保持既有导入路径可用。

## 3. 关键行为

- 用户气泡：`group/message my-2 flex w-full justify-end` → 宽度容器 `max-w-full @[540px]:max-w-[80%]` →
  气泡 `w-fit max-w-full text-body-medium font-normal rounded-large px-3 py-2.5`，默认 `bg-muted`，pending 为虚线边框 + `opacity-75`。
  操作行仅在悬停/聚焦时显示，时间戳位于右侧 gutter（`right-full mr-2`），pending 显示 `Pending`。
- 助手消息：行容器 `py-2`，markdown 根类 `min-w-0 wrap-anywhere !text-body-medium !leading-[1.5]` 与紧凑边距归零；
  失败态 `text-danger`，空内容流式态显示 `Working`，中断且有内容时追加 `Incomplete response`；
  操作行 `-mt-1 flex items-center gap-2`，复制按钮 `aria-label="Copy assistant message"` / `description="Copy response"`。
- 思考行：折叠按钮带 `data-disclosure-row-button`、`data-panel-open`（展开时）、`aria-expanded`；
  活动态标签使用 `data-text-shimmer` 微光文字（2s），完成态使用 `Thought for Ns`（优先 `durationMs`/`thoughtMs`，否则由起止时间计算）；
  点击折叠按钮若处于折叠态会先记录 `markReasoningExpanded()`，快捷键提示 5s 后出现且只显示一次。
- 折叠面板：`grid-template-rows: 1fr/0fr` + `transition-duration: 200ms` + `ease-[cubic-bezier(0.32,0.72,0,1)]`，
  关闭 200ms 后卸载内容；正文 `pb-1.5` → `ml-[6.5px] border-l border-muted pl-4` → 斜体 muted markdown。

## 4. 测试

- `tests/conversation-components.test.ts`：`ThoughtRow / ReasoningBlock`、`MessageBubble`、格式化 helper 用例。
- 类型检查：`npx tsc --noEmit -p frontend/tsconfig.json`。
