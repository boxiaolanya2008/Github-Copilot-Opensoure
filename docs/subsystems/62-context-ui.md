# S62 子系统 — 上下文/用量 UI（Context Usage UI）

实现目录：`frontend/src/features/composer/`、`frontend/src/features/conversation/`。
调研记录：`docs/research/62-context-ui.md`。

## 1. 职责

- 在输入栏底栏提供上下文用量圆形指示按钮，点击向上弹出 Usage 弹层。
- 展示 token 明细（输入/输出/缓存/推理）、上下文百分比与上限、分项占用条（System prompt / System tools / MCP tools / Messages / Free space / Buffer）、剩余空间与 `Compact conversation` 入口。
- 上下文 UI 不进入侧栏。

## 2. 文件与导出

| 文件 | 导出 | 说明 |
|---|---|---|
| `frontend/src/features/composer/ComposerContextMenu.tsx` | `ComposerContextMenu`（默认/具名）、`ComposerContextMenuProps`、`ContextUsageLike`、`ContextTokenUsage`、`ContextUsageWindow`、`ContextUsageBreakdownLike`、`CONTEXT_USAGE_COMMAND`、`fetchContextUsage`、`useContextUsage` | 底栏触发按钮 + Usage 弹层 + `get_session_usage` 数据钩子 |
| `frontend/src/features/conversation/UsageSummary.tsx` | `UsageSummary`（默认/具名）、`UsageSummaryProps`、`ConversationUsage`、`USAGE_ACTION_ROW_CLASS`、`formatTokenCount`、`formatContextLimit`、`formatUsagePercent`、`usagePercentToneClass` | 原版 `Fh` 结构：Tokens 行 + Context 折叠计量与分项 |

## 3. 组件契约

### ComposerContextMenu

```ts
interface ComposerContextMenuProps {
  usage?: ContextUsageLike | null;   // 传入即受控；null 表示无数据
  loading?: boolean;
  error?: string | null;
  onRefresh?: () => void;            // 传入后不再自行拉取；弹层打开时调用
  onCompact?: () => void;            // 提供后 Compact conversation 可用
  compacting?: boolean;
  sessionId?: string | null;         // 默认取 sessionStore.activeSessionId
  className?: string;
}

interface ContextUsageLike {
  // get_session_usage 快照（shared/src/domain/context.ts ContextUsageSnapshot）
  used?: number; limit?: number; inputTokenLimit?: number; percentage?: number;
  currentTokens?: number; contextWindow?: number | { tokenLimit?: number; inputTokenLimit?: number; currentTokens?: number; ... };
  breakdown?: { system?: number; tools?: number; messages?: number; files?: number; free?: number; buffer?: number };
  bufferTokens?: number; tokenUsage?: { totalInputTokens?: number; totalOutputTokens?: number; totalCachedTokens?: number; totalReasoningTokens?: number } | null;
  // 也接受原版会话记录（contextWindow/tokenUsage）与扁平 ConversationUsage 别名
}
```

- 数据来源：`usage === undefined && onRefresh === undefined` 时自管理，按 `sessionId ?? activeSessionId` 调用 `get_session_usage`（`{ session_id }`）；否则完全使用 props。
- 可见性：有任意用量、有会话 id、加载中或有错误时渲染；否则返回 `null`。
- 触发按钮：`data-testid="composer-context-usage-trigger"`，16px 圆形进度 SVG；`aria-label` = `${percent}% of ${limitLabel} context used`（无数据 `Session usage and context`），`aria-haspopup="dialog"`、`aria-expanded`、`aria-controls`、`title`。
- 弹层：`data-testid="composer-context-usage-popover"`、`role="dialog"`、`aria-label="Usage"`；有数据宽 336px，无数据 `w-48`；打开聚焦面板，Escape / 点击外部关闭并在焦点位于面板内时归还触发按钮。
- 内容：有数据渲染 `UsageSummary`，容器类 `!gap-y-0 divide-y divide-subtle [&>div]:px-1 [&>div]:py-2 [&_.text-body-ui]:text-body-small`；无数据渲染 `Context usage not available yet.` 或 `Context usage is available once you start a conversation.`（`role="status"`）。
- 操作：`Compact conversation`（`data-testid="context-compact-button"`，`onCompact` 缺失或 `compacting` 时禁用），行样式复用 `USAGE_ACTION_ROW_CLASS`（原版 `Lh`）。
- 配色：进度色 `>90` `var(--text-color-danger)`、`>75` `var(--text-color-attention)`、`<=0` `var(--text-color-muted)`、否则 `var(--text-color-success)`。

### UsageSummary

```ts
interface ConversationUsage {
  inputTokens?: number; outputTokens?: number; cachedTokens?: number; reasoningTokens?: number;
  contextTokens?: number; contextLimit?: number; contextWindow?: number; percentage?: number;
  systemTokens?: number; toolDefinitionsTokens?: number; systemToolsTokens?: number;
  mcpToolsTokens?: number; conversationTokens?: number; bufferTokens?: number; inputTokenLimit?: number;
}

interface UsageSummaryProps {
  usage: ConversationUsage;
  className?: string; // 传入即替换默认容器类（原版 containerClassName 语义）
}
```

- 默认容器 `flex flex-col gap-y-2 border-t border-muted px-4 py-2`；无 token 且无 context 上限返回 `null`。
- Tokens 行（`data-testid="usage-tokens"`）：`Sent to model` 输入行（可选 `(N cached)`）与 `Received from model` 输出行（可选 `(N reasoning)`）。
- Context 行（`data-testid="usage-context-row"`）：切换按钮 `data-testid="usage-context-toggle"`，`aria-expanded`、`aria-controls`、`aria-label="${pct} of ${limit} context used. Toggle breakdown"`（展开时追加 ` Use Down arrow to explore the breakdown.`）；按钮内分段进度条 + 百分比 + 上限。展开后分项 `data-testid="usage-context-breakdown"`，`role="group"`、`aria-label="Context usage breakdown"`，行 `data-context-breakdown-row`（`role="group"`，`aria-label="${label}, ${pct}, ${tokens} (i of n)"`），悬停/聚焦联动高亮段并淡化其余段，方向键/Home/End 导航，roving tabindex。无分段时显示 `Used N% of LIMIT`。
- 分段（顺序）：System prompt `bg-accent-emphasis`、System tools `bg-done-emphasis`、MCP tools `bg-sponsors-emphasis`、Messages `bg-success-emphasis`、Free space / Buffer `bg-neutral-muted`（高亮 `bg-neutral-emphasis`）；空值或 `<=0` 过滤。

## 4. 验证

```bash
npx tsc --noEmit -p frontend/tsconfig.json
```
