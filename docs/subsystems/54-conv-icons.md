# S54 子系统 — 对话区/工具区图标集（Conversation Icons）

实现文件：`frontend/src/features/conversation/icons.tsx`。
调研记录：`docs/research/54-conv-icons.md`。

## 1. 职责

- 为会话详情/对话时间线与工具调用行提供零外部依赖的内联 SVG 图标集，覆盖运行/成功/失败状态、
  折叠导航、thinking、terminal/bash、文件读写编辑新建删除、搜索/glob、web/mcp、plan/todo、
  审批/提问/附件、issue/PR/gist、复制/检查/错误/警告/停止/重试/时钟等场景。
- 图标全部为 `16x16` viewBox、`currentColor` 填充、`aria-hidden` 默认 `true`（可由调用方覆盖）、
  `focusable="false"`，风格与原版 bundle 的 Octicon 16px 图标一致。

## 2. 导出契约

```ts
interface ConversationIconProps extends Omit<SVGProps<SVGSVGElement>, 'width' | 'height'> {
  size?: number; // 默认 14；同时设置 width/height
  className?: string;
  // 其余 SVG 属性（aria-*, data-*, style 等）透传
}
```

- 每个图标均为 `(props: ConversationIconProps) => JSX.Element`。
- `SpinnerIcon` 额外默认附加 `animate-spin` 类，使用 `stroke="currentColor"` 双色圆环。
- 既有导出保持不变：`CopilotMarkIcon`、`ThoughtBalloonIcon`、`TerminalIcon`、`FileIcon`、
  `SearchIcon`、`ToolIcon`、`ChevronRightIcon`、`CopyIcon`、`ArrowDownIcon`、`ModelIcon`。

## 3. 图标分类

| 分类 | 导出 |
|---|---|
| 对话/思考 | `CopilotMarkIcon`, `ThoughtBalloonIcon`, `LightbulbIcon` |
| 运行与状态 | `SpinnerIcon`, `CheckIcon`, `CheckCircleIcon`/`SuccessIcon`, `XIcon`/`CloseIcon`, `XCircleIcon`/`ErrorIcon`/`FailureIcon`, `WarningIcon`/`AlertIcon`, `StopIcon`, `RetryIcon`/`RefreshIcon`, `ClockIcon` |
| 导航 | `ChevronRightIcon`, `ChevronDownIcon`, `ChevronUpIcon`, `ChevronLeftIcon` |
| 终端与文件 | `TerminalIcon`/`BashIcon`, `FileIcon`/`ReadFileIcon`, `WriteFileIcon`, `EditFileIcon`/`EditIcon`, `CreateFileIcon`/`FilePlusIcon`, `DeleteFileIcon`/`TrashIcon` |
| 搜索与网络 | `SearchIcon`, `GlobIcon`/`FileSearchIcon`, `GlobeIcon`/`WebIcon`, `McpIcon`/`PlugIcon` |
| 计划与协作 | `PlanIcon`, `TodoIcon`/`TasklistIcon`, `ApprovalIcon`/`ShieldCheckIcon`, `QuestionIcon`, `AttachmentIcon`/`PaperclipIcon`, `IssueIcon`/`IssueOpenedIcon`, `PullRequestIcon`/`GitPullRequestIcon`, `GistIcon`/`CodeIcon` |
| 其他 | `CopyIcon`, `ArrowDownIcon`, `ModelIcon`, `ToolIcon` |

## 4. 消费方

- `ToolCallRow.tsx` — `TerminalIcon`、`FileIcon`、`SearchIcon`、`ToolIcon`、`ChevronRightIcon`。
- `ThoughtRow.tsx` — `ThoughtBalloonIcon`。
- `MessageBubble.tsx` — `CopyIcon`。
- `ConversationTimeline.tsx` — `CopilotMarkIcon`、`ChevronRightIcon`。
- `ModelChangeRow.tsx` — `ModelIcon`。
- 其他 feature 可按需从 `./icons` 导入新增状态/工具图标。

## 5. 约束与验证

- 仅内联 SVG，不依赖外部图标包；不新增 npm 依赖。
- 不导出 `index.ts` 之外的额外 barrel（调用方直接从 `./icons` 导入）。
- 验证命令：`npx tsc --noEmit -p frontend/tsconfig.json`。
