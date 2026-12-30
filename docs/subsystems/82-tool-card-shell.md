# S82 工具卡片外壳（ToolCardShell）

归属：`frontend/src/features/conversation/ToolCardShell.tsx`（唯一 owner：w8-tool-shell / R8-11）。
研究依据见 [`docs/research/82-tool-card-shell.md`](../research/82-tool-card-shell.md)。

## 职责

所有通用工具调用行共享的折叠外壳：disclosure 头行、200ms 折叠面板、白底圆角卡片、复制输出按钮、
底部 meta 页脚（`Started` / `Duration` / `Output`）以及头部的增删统计与流式指示。
`ToolCallRow` 在 `renderRegisteredTool` 未命中时渲染该外壳；`ToolStatusChip` 同时供其他工具卡片复用。

## 导出契约

- `ToolCardShell`（named + default）
- `ToolStatusChip`、`ToolStatusKind`
- `TOOL_DISCLOSURE_TRIGGER_CLASS`、`TOOL_CARD_BODY_CLASS`
- 纯格式化函数：`formatStartedValue(startedAt)`、`formatDurationValue(ms)`、`formatOutputBytes(bytes)`

## Props（向后兼容，均为可选新增）

| Prop | 说明 |
| --- | --- |
| `startedAt` / `createdAt` | `Started` 项来源；优先 `startedAt`，格式 `Dec 30, 2026 · 7:11 PM`（en-US） |
| `durationMs` | 计算 `Duration`（`781ms` / `1.2s` / `1m 5s`）；缺省回退到 `durationLabel` |
| `outputBytes` / `outputText` | 显示 `Output` 大小（`117 B` / `1.0 KB`）；未给字节时由 `outputText` UTF-8 长度计算 |
| `showMeta` | 默认 `true`；为 `false` 时不渲染底部 meta 行 |
| `added` / `removed` | 头行 `+N`（`text-success`）/ `-N`（`text-danger`）增删统计 |
| `streaming` | 头行 `Streaming` 脉冲指示 |
| `copyText` | 复制按钮内容；缺省取 `outputText`；空串不显示按钮 |
| `copyAriaLabel` | 默认 `Copy raw output`；复制成功后变为 `Copied` |
| `showCopyButton` | 默认 `true` |

既有 props（`title`、`icon`、`statusLabel`、`statusKind`、`durationLabel`、`defaultExpanded`、`expanded`、
`onExpandedChange`、`errorPreview`、`expandable`、`cardTestId`、`cardClassName`、`announcement`、
`announcementId`、`listItemKey`、`toolName`、`toolStatus`、`rowTestId`、`listItemTestId`、`className`、
`headerExtra`、`children`）语义保持不变。

## 行为与测试点

- 折叠：`grid-template-rows` 0fr↔1fr，200ms，`cubic-bezier(0.32, 0.72, 0, 1)`；首次展开后保持挂载，
  收起时 `aria-hidden` + `data-collapsible-panel-clip-state="closed"`，不暴露 `tool-call-card`。
- 错误状态自动展开：`statusKind === 'error'` 时内部展开并回调 `onExpandedChange(true)`。
- 复制按钮覆盖在卡片右上角（`absolute top-2 right-3 z-10`），复用 `useClipboard`（1500ms 后恢复）。
- 卡片外层 `TOOL_CARD_BODY_CLASS` 保持原版 `w-full overflow-hidden rounded-medium border border-muted bg-default`。
- 验证命令：`npx tsc --noEmit -p frontend/tsconfig.json`；
  `npx vitest run tests/conversation-tools.test.ts tests/conversation-components.test.ts tests/r6-tool-cards-clean.test.ts`。
