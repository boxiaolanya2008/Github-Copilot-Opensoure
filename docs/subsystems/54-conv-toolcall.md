# S54 子系统 — 工具调用行分发器与工具注册表（Conversation ToolCallRow）

实现文件：`frontend/src/features/conversation/ToolCallRow.tsx`
调研记录：`docs/research/54-conv-toolcall.md`
关联文档：`docs/subsystems/09-conversation.md`（会话时间线与行路由）

## 1. 职责

- `ToolCallRow` 是会话时间线中所有工具调用消息的统一入口，保持既有 props 契约不变。
- 渲染前优先调用工具注册表 `renderRegisteredTool(message)`：命中专用卡片（ReadFile / WriteFile / EditFile /
  DeleteFile / Bash / Search / Web / MCP / Diff / FileChanges / Plan / ToolApproval / Question 等）则直接渲染，
  否则回退到原版通用工具行（`bash` / `edit` / `search` / `view` / `generic` 五个分派 testid）。
- 通用工具行保留原版逐字词汇、折叠/展开、状态图标、耗时、输出截断与参数摘要。

## 2. 注册表契约

```ts
// frontend/src/features/conversation/toolRegistry.tsx（由 w4-conv-index 提供）
export function renderRegisteredTool(message: ConversationMessage): ReactNode | null;

// frontend/src/features/conversation/types.ts（由 w4-conv-types 提供）
export interface ToolCardProps {
  message: ConversationMessage;
  className?: string;
}
```

各专用卡片文件（`ReadFileTool.tsx`、`WriteFileTool.tsx`、`EditFileTool.tsx`、`DeleteFileTool.tsx`、`BashTool.tsx`、
`SearchTools.tsx`、`WebTools.tsx`、`McpToolCard.tsx`、`DiffToolCard.tsx`、`FileChangesTool.tsx`、`PlanToolCard.tsx`、
`ToolApprovalCard.tsx`、`QuestionToolCard.tsx` 等）导出同名组件，props 为 `ToolCardProps`。

`ToolCallRow.tsx` 顶部 `import { renderRegisteredTool } from './toolRegistry';`，并把既有 props 组装为 `ConversationMessage`：

```ts
{
  id: id ?? toolName ?? 'tool-call',
  role: 'tool',
  kind: 'tool_call',
  content: content ?? '',
  toolName,
  toolCallId: id,
  arguments, result, success, status, createdAt, durationMs, startedAt, completedAt,
}
```

- 所有 hooks（`useState` 展开/原始输出状态、`useEffect` 失败自动展开）在调用 `renderRegisteredTool` 之前执行，
  保证命中专用卡片与回退通用行之间 hook 数量一致。
- 专用卡片返回值非空时渲染 `<>{specialized}</>`，不再渲染通用行。
- 在 `toolRegistry.tsx` 尚未合并的分支上，`npx tsc --noEmit -p frontend/tsconfig.json` 仅报告
  `TS2307: Cannot find module './toolRegistry'`；合并 w4-conv-index 后消失。

## 3. ToolCallRowProps

```ts
export interface ToolCallRowProps {
  id?: string;
  toolName?: string;
  content?: string;
  arguments?: unknown;
  result?: unknown;
  success?: boolean;
  status?: string;
  createdAt?: string;
  label?: string;
  defaultOpen?: boolean; // 默认 false
  durationMs?: number;   // R4-06 新增可选：直接提供耗时（毫秒）
  startedAt?: string;    // R4-06 新增可选：与 completedAt 计算耗时
  completedAt?: string;
}
```

原有字段全部保持兼容；`ConversationTimeline` 无需改动即可继续渲染（新增字段均为可选）。

## 4. 通用工具行行为

- 外层：`data-testid="tool-call-row"` → `tool-call-list-item`（`data-tool-call-list-item-key`、`data-tool-name`、
  `data-tool-status`、`data-a11y-announcement-id`）→ 按工具分派 `bash-tool-call` / `view-tool-call` / `edit-tool-call` /
  `search-tool-call` / `generic-tool-call`，带 `data-a11y-chat-announcement`（`cli-command`、`file-read`、
  `file-create`/`file-edit`、`code-search`/`tool-call`、`tool-call`）。
- 触发按钮：`data-disclosure-row-button`、`aria-expanded`、`TRIGGER_CLASS`；图标（终端/文件/搜索/工具）+ 标题；
  运行中尾部 `…`；右侧 `StatusChip`（状态图标 + `Running`/`Completed`/`Failed`/`Cancelled`）、可选时间戳、chevron。
- 状态图标：`running` 旋转 spinner、`success` 绿色对勾、`error` 红色叉、`cancelled` 仅文案。
- 标题：
  - bash：`description` 首字母大写或 `Bash`，折叠时 `truncateCommand(command)` 等宽预览；
  - view：`View ${basename(path)}`；
  - edit/create：`Create`/`Edit` + `basename(path)`（`create`/`write`/`write_file`/`create_file` 为 Create）；
  - search：`Searched` + `pattern || query`（缺失 `pattern missing`）；
  - generic：人类可读工具名（`_`/`-` → 空格 + 首字母大写）或 `label` 覆盖；非运行态追加参数摘要
    （优先 `title/description/query/url/path/file_path/name/pattern/command/prompt/text/id/target`，否则首个标量值，
    `truncateCommand` 60 字符截断，`max-w-[250px] truncate text-disabled`）。
- 展开面板：`tool-call-output`（`mt-1 w-full overflow-hidden rounded-medium border border-muted bg-default`）：
  - 头部：工具名（等宽）+ 状态图标与状态文案；
  - bash 命令块：`$ ` + `command || '(no command provided)'`；
  - 参数块 `tool-call-arguments`：参数 JSON（bash 已有命令时不重复）；
  - 结果区 `tool-call-result`：标题 `Output`；错误 `tool-call-error`；输出 `pre`；空态逐字为
    `Running...` / `No error details`（失败）/ `No content`（view）/ `No output`；
  - 输出截断：按原版 1200 字符 / 18 行截断，截断时显示 `Raw output` 按钮（`tool-call-raw-output`，
    `aria-label="Raw <name> output"`，切换 `Raw output` / `Show less`）并给内容加 `max-h-44 overflow-auto`；
  - 元信息 `tool-call-meta`：`Duration`（原版 `Mie` 格式：`<1s` 为 `Nms`，`<60s` 为 `x.xs`，
    `>=60s` 为 `m m s`/`h m`）与 `Output`（原版 `formatBytes`：`N B` / `x.x KB/MB/GB/TB`）。
- 失败时自动展开，折叠态显示 `tool-call-error-preview`。
- 结果提取兼容字符串、数字/布尔、`{ output | content | text | result }`、`{ error }` 与 JSON 兜底。

## 5. 与其它子系统的接口

- `ConversationTimeline.tsx`：`role === 'tool'` 或 `kind` 为 `tool_call`/`tool_result` 的消息经 `<ToolCallRow ... />` 渲染；
  继续传入 `id/toolName/content/arguments/result/success/status/createdAt`。
- `toolRegistry.tsx`（w4-conv-index）：提供 `renderRegisteredTool`；专用卡片 props 为 `ToolCardProps`（w4-conv-types 定义）。
- `format.ts` / `icons.tsx` / `types.ts`：时间戳、命令截断、首字母大写、图标与 `ConversationMessage` 类型。

## 6. 验证

```bash
npx tsc --noEmit -p frontend/tsconfig.json
```

R4-06 分支上的唯一预期错误：`ToolCallRow.tsx(2,38): error TS2307: Cannot find module './toolRegistry'`
（等待 w4-conv-index 合并）。

## 7. 已知差异

- 未还原原版 `nle` 中的会话级前置分支（AHP fusion、office 文件卡、workflow 提案、kit）与任务卡；由注册表的专用卡片承接。
- 原版原始输出为居中弹窗 + `Copy raw output`；重建为行内 `Raw output` / `Show less` 切换。
- 元信息只输出 `Duration` 与 `Output` 字节数；原版的 `Started`、`Stored output`、`Sandbox` 需要的 sandbox/独立任务字段不在当前消息模型中。
- 原版 `tool-call-group` / `view-tool-call-group` 分组容器与虚拟化未还原，仍按单条工具行渲染。
