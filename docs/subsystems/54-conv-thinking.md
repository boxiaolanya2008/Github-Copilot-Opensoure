# Subsystem 54 — 思考过程 / 推理块（Thought / Reasoning）

Owner: w4-conv-thinking (R4-05)
调研记录：`docs/research/54-conv-thinking.md`

## 1. 职责

完整还原原版会话时间线中的思考/推理行（`Conversation-DTjFx5aJ.js` 的 `Gl`）：

- 进行中（streaming）显示 `Thinking`；完成后显示 `Thought for Ns`（缺失时间或 `end <= start` 记 1s）。
- 折叠态进行中时显示 `· ` + 语义摘要（从最后一段取首句，跳过标题/加粗/列表/代码块，≤80 字符）。
- 披露按钮 `data-disclosure-row-button` + `data-testid="assistant-reasoning-toggle"`，展开时带 `data-panel-open` 与 `aria-expanded="true"`。
- 展开后渲染归一化后的推理 Markdown（斜体 muted，`ml-[6.5px] border-l border-muted pl-4` 左侧竖线，`data-testid="assistant-reasoning-body"`、`data-selectable="true"`）。
- 进行中折叠且从未展开过时，5 秒后显示 `· <快捷键> to expand`；展开动作写入 `hasExpandedReasoning`。
- 默认折叠值来自设置 `conversation.reasoning.collapsed`（默认 `true`），可在行内临时覆盖。

## 2. 文件与导出

| 文件 | 导出 | 说明 |
|---|---|---|
| `frontend/src/features/conversation/ThoughtRow.tsx` | `ThoughtRow`, `ThoughtRowProps`（默认+具名） | 保持原有 props 兼容；新增可选 `shortcutLabel`；`defaultCollapsed` 缺省时取设置值 |
| `frontend/src/features/conversation/ReasoningBlock.tsx` | `ReasoningBlock`, `ReasoningBlockProps`（默认+具名）、`ReasoningActivityRow`, `ReasoningActivityRowProps`、`normalizeReasoningMarkdown`、`reasoningSummary` | 以 `ConversationMessage` 为输入的思考块：`kind` 为 `thought`/`reasoning`/`thinking` 时渲染，`status` 为 `streaming`/`running` 视为进行中，其余按完成态；非思考消息返回 `null` |
| `frontend/src/features/conversation/reasoningVisibility.ts` | `REASONING_VISIBILITY_STORAGE_KEY`, `REASONING_VISIBILITY_VERSION`, `REASONING_COLLAPSED_SETTING_KEY`, `ReasoningVisibilityState`, `ReasoningVisibilityStorage`, `DEFAULT_REASONING_VISIBILITY`, `normalizeReasoningVisibility`, `readReasoningVisibility`, `writeReasoningVisibility`, `hasExpandedReasoning`, `markReasoningExpanded`, `subscribeReasoningExpansion`, `isReasoningCollapsedByDefault`, `installReasoningExpandedTracking` | localStorage `reasoning-visibility`（version 4）读写与设置联动纯函数 |

未修改 `types.ts`、`format.ts`、`icons.tsx`、`ConversationTimeline.tsx`、`index.ts`。

## 3. 契约

```ts
// ReasoningBlock.tsx
interface ReasoningBlockProps {
  message: ConversationMessage;
  className?: string;
}

interface ReasoningActivityRowProps {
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

// ThoughtRow.tsx（兼容原调用方 ConversationTimeline.tsx）
interface ThoughtRowProps {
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
```

`ConversationTimeline.tsx` 现有调用（`content/isActive/startedAt/completedAt/durationMs/thoughtMs/createdAt/announcementId`）无需改动即可工作。

## 4. 状态与持久化

- 折叠默认值：`conversation.reasoning.collapsed`（`shared/src/domain/settings.ts`，默认 `true`），通过 `useSetting` 订阅；行内点击后本地覆盖，与原版 `Y = 覆盖值 ?? 设置值` 一致。
- 点击展开时调用 `markReasoningExpanded()`：读 `localStorage['reasoning-visibility']`，若 `state.hasExpandedReasoning` 非 `true` 则写回 `{"state":{"isVisible":true,"hasExpandedReasoning":true},"version":4}`，并通知订阅者（`useSyncExternalStore`）隐藏快捷键提示。
- `installReasoningExpandedTracking()`：订阅 `settingsStore`，当 `conversation.reasoning.collapsed` 从 `true` 变为 `false` 时调用 `markReasoningExpanded()`（对应原版应用启动 hydrate 时安装）。
- 读取容错：缺失、非法 JSON、非对象一律回退 `{isVisible:true, hasExpandedReasoning:false}`；无 `localStorage` 环境（SSR/Node 测试）安全降级。

## 5. 逐字文案与属性

- `Thinking`（进行中，替换旧实现中已完成时的 `Thought for Ns` 格式保持不变）。
- `Thought for ${seconds}s`（完成态；`seconds = end===null||start===null||end<=start ? 1 : max(1, floor((end-start)/1000))`；`durationMs`/`thoughtMs` 优先）。
- `·`（`text-disabled` 分隔符，摘要与快捷键提示各一个）。
- `${shortcut} to expand`（5 秒后出现；默认 `Ctrl+Alt+R`，Mac 平台 `Ctrl+T`，可由 `shortcutLabel` 覆盖）。
- 根节点：`data-testid="assistant-reasoning-progress"`、`data-a11y-chat-announcement="reasoning"`、`data-a11y-announcement-id`、`data-a11y-chat-announcement-copy`、`data-streaming`（进行中时为 `""`）。
- 外层：`data-testid="conversation-message-row"`、`data-role="assistant"`（`ReasoningBlock` 取 `message.role ?? 'assistant'`）、`data-entities="reasoning"`、`data-standalone-reasoning`、`group-has-[[data-grouped-leading-reasoning]]/reasoning-activity:hidden`。

## 6. 与旧实现的差异（行为变化）

- 空内容：旧 `ThoughtRow` 在 `isActive` 且无内容时仍渲染 `Thinking` 行；新实现按原版 `Gl` 返回 `null`。
- 完成态不再在折叠行右侧显示 `formatTimestamp` 时间（原版行内无时间，仅 `Thought for Ns`）。
- 进行中折叠摘要不再取“首行截 120 字符”，改为原版 `u3` 算法（最后一段首句、句末标点、≤80 字符按词截断）。
- 展开正文改为原版斜体 muted markdown（`pt-1.5 ... italic ...`），并传入 `streaming` 光标。
- 折叠默认值改读设置 `conversation.reasoning.collapsed`（未显式传 `defaultCollapsed` 时）。

## 7. 验证

```bash
npx tsc --noEmit -p frontend/tsconfig.json
```

已通过（无错误）。另用 esbuild 打包 `ReasoningBlock.tsx` 对 `reasoningSummary`、`normalizeReasoningMarkdown` 做了样例检查（标题/加粗拆行、代码块保护、列表与引用跳过、长句按词截断、空输入返回 `null`）。
