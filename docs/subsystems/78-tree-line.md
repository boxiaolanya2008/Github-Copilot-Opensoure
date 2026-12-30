# 78 — 时间线树状连接线（ConversationTreeLine）

## 1. 范围

- 连接线原语：`frontend/src/features/conversation/ConversationTreeLine.tsx`
- 思考行接入：`frontend/src/features/conversation/ThoughtRow.tsx`（`ReasoningActivityRow` / `ThoughtRow`）
- 推理块接入：`frontend/src/features/conversation/ReasoningBlock.tsx`
- 调研依据：[docs/research/78-tree-line.md](../research/78-tree-line.md)
- 相关子系统：[docs/subsystems/09-conversation.md](09-conversation.md)、[docs/subsystems/68-thinking.md](68-thinking.md)

## 2. 导出契约

```ts
export const CONVERSATION_TREE_LINE_CLASS: string;
// 'pointer-events-none absolute top-0 bottom-0 left-[6.5px] w-0 border-l border-muted'

export interface ConversationTreeLineProps {
  active?: boolean;
  className?: string;
}

export function ConversationTreeLine(props: ConversationTreeLineProps): JSX.Element;
```

DOM：

```html
<div
  aria-hidden="true"
  data-conversation-tree-line=""
  data-active=""            <!-- 仅 active=true 时存在 -->
  class="pointer-events-none absolute top-0 bottom-0 left-[6.5px] w-0 border-l border-muted [className]"
></div>
```

- 线宽 1px（`border-l` → `border-left-width: var(--edge-width,1px)`），颜色 `border-muted`，左偏移 `6.5px`，`top-0 bottom-0` 随父容器内容高度从顶部延伸到底部。
- `active` 只输出 `data-active`，不改颜色（原版 rail 线始终 `border-muted`）。
- `className` 追加在末尾，用于覆盖定位（如外层 wrapper 含 `pl-5` gutter 时传 `left-[26.5px]`）。

## 3. 对齐规则

- 竖线中心 = `6.5px + 1px / 2 = 7px`，与 14px（`size-3.5`）图标中心重合；与原版思考展开体 `ml-[6.5px] border-l border-muted pl-4`、rail 头 chevron `left-px size-3`（1..13px）同一中心线。
- 行内文案起点 = 图标 14px + `gap-2` 8px = 22px，等同原版 `pl-5.5`。
- 父容器必须是 `position: relative`，且其左缘应与行内容左缘（`pr-6 pl-5` 的 padding 之内）对齐。

## 4. 与 ConversationTimeline（R8-06）的接入方式

```tsx
<div className="relative" data-conversation-tree-group="">
  <ConversationTreeLine active={groupActive} />
  <div className="flex flex-col gap-2">
    <div className="pr-6 pl-5" data-conversation-row-layout="">
      <ThoughtRow ... />        {/* 或 treeLine 属性 */}
    </div>
    <div className="pr-6 pl-5" data-conversation-row-layout="">...</div>
  </div>
</div>
```

- 分组 wrapper 建议不放进 `pr-6 pl-5`，让相对定位原点等于内容左缘；或者 wrapper 保持全宽但在内部嵌一个 `relative` 内容列。
- 若只能把 `relative` 放在含 `pr-6 pl-5` 的整行 wrapper 上，使用 `<ConversationTreeLine className="left-[26.5px]" />`。
- 单行也可直接 `<ThoughtRow treeLine ... />` / `<ReasoningBlock treeLine ... />`，由组件自身在 `assistant-reasoning-progress`（已加 `relative`）内渲染竖线；`isActive` 自动同步为 `active`。
- 连续多行时推荐用分组 wrapper 的一条 `ConversationTreeLine`，避免行间 `gap-2` 造成竖线断开。

## 5. ThoughtRow / ReasoningBlock 增补

- `ReasoningActivityRowProps`、`ThoughtRowProps`、`ReasoningBlockProps` 新增可选字段：`treeLine?: boolean`（默认 `false`）、`treeLineClassName?: string`。
- 开启 `treeLine` 时在 `assistant-reasoning-toggle` 按钮之前渲染 `<ConversationTreeLine active={isActive} className={treeLineClassName} />`；按钮图标为 `relative`，层叠在线之上。
- 其它契约不变：`Thinking`（shimmer）/ `Thought for Ns`、`assistant-reasoning-progress`/`toggle`/`body`、`data-disclosure-row-button`、`data-standalone-reasoning`、`data-entities="reasoning"`、`data-a11y-chat-announcement="reasoning"`、`REASONING_COLLAPSED_SETTING_KEY`；展开体 `ml-[6.5px] border-l border-muted pl-4` + `MarkdownLite`；`reasoning_delta`/`reasoning`/`message_completed.reasoningText` 事件兼容（R7-04）保持。

## 6. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`
- `npx vitest run tests/conversation-components.test.ts`
