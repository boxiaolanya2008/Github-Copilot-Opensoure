# S56 子系统 — 工具调用卡片统一外壳（ToolCardShell / ToolCallRow）

实现文件：`frontend/src/features/conversation/ToolCardShell.tsx`、`frontend/src/features/conversation/ToolCallRow.tsx`
调研记录：`docs/research/56-tool-card-shell.md`
关联文档：`docs/subsystems/54-conv-toolcall.md`、`docs/subsystems/54-conv-tool-bash.md`、`docs/subsystems/54-conv-tool-files.md`

## 1. 职责

- `ToolCardShell` 还原原版 `un`（disclosure 触发行）+ `mn`（单层卡片）结构，作为所有工具卡片的统一外壳：
  头部是无边框 disclosure 按钮（图标槽 + 标题 + 右侧状态/耗时/时间戳/chevron），展开体是唯一的
  `rounded-medium border border-muted bg-default` 卡片。
- `ToolCallRow` 保留既有 props 契约与 `renderRegisteredTool` 优先逻辑；专用卡片未命中时渲染通用工具行
  （bash / edit / search / view / generic），展开体内容放入 `ToolCardShell`。

## 2. ToolCardShell API

```ts
export type ToolStatusKind = 'running' | 'success' | 'error' | 'cancelled';

export interface ToolCardShellProps {
  title: ReactNode;
  titleAttr?: string;
  icon?: ReactNode;
  statusLabel?: string;
  statusKind?: ToolStatusKind;          // 默认 'success'；'error' 时自动展开
  durationLabel?: string;               // 右侧耗时文案，如 "52s" / "1m 2s"
  createdAt?: string;                   // 可选时间戳
  defaultExpanded?: boolean;            // 非受控初始展开
  expanded?: boolean;                   // 受控展开
  onExpandedChange?: (expanded: boolean) => void;
  errorPreview?: string;                // 折叠态错误预览（tool-call-error-preview）
  expandable?: boolean;                 // false 时禁用展开与卡片
  cardTestId?: string;                  // 变体 testid，如 bash-tool-call / generic-tool-call
  cardClassName?: string;               // 追加到外层 flex 容器的 class
  announcement?: string;                // data-a11y-chat-announcement
  announcementId?: string;              // data-a11y-announcement-id
  listItemKey?: string;                 // data-tool-call-list-item-key
  toolName?: string;                    // data-tool-name
  toolStatus?: string;                  // data-tool-status
  rowTestId?: string;                   // 默认 tool-call-row
  listItemTestId?: string;              // 默认 tool-call-list-item
  className?: string;
  headerExtra?: ReactNode;              // 头行额外节点（插在标题与右侧状态之间）
  children?: ReactNode;                 // 卡片内容（tool-call-card 内）
}
```

导出：`ToolCardShell`（default 与 named）、`ToolStatusChip`、`TOOL_DISCLOSURE_TRIGGER_CLASS`、
`TOOL_CARD_BODY_CLASS`、`ToolCardShellProps`、`ToolStatusKind`。

## 3. 卡片内容约定（供各工具卡片接入）

- 卡片内部 section 使用 `px-3 py-2`；首段不加边框，后续段加 `border-t border-muted`。
- 输出区使用 `data-testid="tool-call-result"` / `data-testid="tool-call-output"`（按原版）；错误文本 `text-danger`。
- 通用/查看类卡片只显示原版头行 + 原版内容：输出文本、目录项列表（`directory-listing`）或错误；不渲染参数 JSON 块、
  `Arguments` 字段名或对象结果的原始 JSON。折叠态参数摘要只保留原版 `key: value` 单行形式。
- 元信息 `dl`：`flex flex-wrap gap-x-4 gap-y-1 border-t border-muted px-3 py-2 text-body-small text-muted`，
  `data-testid="tool-call-meta"`、`data-agent-transcript-ancillary=""`。
- 头行按钮必须由 `ToolCardShell` 渲染（保留 `data-disclosure-row-button` 与 `aria-expanded`），不要再在卡片内部
  重复标题条或再套一层 `rounded-medium border`。

## 4. 兼容性

- `ToolCallRowProps` 字段与默认值不变。
- testid：`tool-call-row`、`tool-call-list-item`、`bash-tool-call`、`edit-tool-call`、`search-tool-call`、
  `view-tool-call`、`generic-tool-call`、`tool-call-status`、`tool-call-card`、`tool-call-result`、`tool-call-output`、
  `tool-call-error`、`tool-call-error-preview`、`tool-call-meta`、`tool-call-raw-output`、`directory-listing`、
  `tool-call-duration`。R6-02 起 `ToolCallRow` 不再输出 `tool-call-arguments`（参数 JSON 块已移除）。
- 耗时格式与原版 `lO` 对齐：`<60s` 为 `${s}s`，`<60m` 为 `${m}m ${s}s`（整分为 `${m}m`），否则 `${h}h ${m}m`。
- R6-02 原版对照与改动记录见 `docs/research/56-tool-card-shell.md` §5（读取 `useConversationTaskOpener-Bff7rtj7.js`、`StartupPermissionPrompt-B3VSX06M.js`、`Conversation-DTjFx5aJ.js`、`useWebSocketTransport-B_zITPWP.js`、`sessionDisclosure-CTf4nkfc.js` 与 `app-base.part*.css`）。
