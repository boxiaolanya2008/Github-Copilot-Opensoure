# S54 子系统 — 会话文件类工具卡片（R4-07）

实现目录：`frontend/src/features/conversation/`。调研记录：`docs/research/54-conv-tool-files.md`。
原版依据：`assets/useConversationTaskOpener-Bff7rtj7.js`（`view-tool-call`、`edit-tool-call` 卡片与 `h$`/`ZD`/`JD` 等辅助函数）与
`assets/useWebSocketTransport-B_zITPWP.js`（`kfe` 别名表、`Yme` 标题、`u5e`/`d5e` 播报类别、`Uve`/`Bve` 增删行统计）。

## 1. 职责

- 还原对话时间线中四类文件操作工具卡片的折叠/展开渲染：读取文件、写入/创建文件、编辑文件、删除文件。
- 解析工具参数与结果（兼容 JSON 字符串与对象），展示动作标题、文件名（basename + 完整路径 tooltip）、增删行统计、
  运行/成功/失败状态、错误、diff 摘要（编辑/创建/删除/补丁）、输出与元信息（`Started`/`Duration`/`Lines`/`Output`）。
- 纯展示组件：不依赖 `sessionStore`、不依赖其它 worker 新增文件；仅使用现有 `./icons`、`./format` 与 `./types` 中的 `ToolCardProps`。

## 2. 文件与导出

| 文件 | 导出 | 说明 |
|---|---|---|
| `ReadFileTool.tsx` | `ReadFileTool`（具名 + 默认）, `READ_FILE_TOOLS` | 读取文件卡片：`data-testid="view-tool-call"`, `data-a11y-chat-announcement="file-read"` |
| `WriteFileTool.tsx` | `WriteFileTool`（具名 + 默认）, `WRITE_FILE_TOOLS` | 写入/创建文件卡片：`data-testid="edit-tool-call"`, `data-a11y-chat-announcement="file-create"` |
| `EditFileTool.tsx` | `EditFileTool`（具名 + 默认）, `EDIT_FILE_TOOLS` | 编辑/补丁卡片：`data-testid="edit-tool-call"`, `data-a11y-chat-announcement="file-edit"` |
| `DeleteFileTool.tsx` | `DeleteFileTool`（具名 + 默认）, `DELETE_FILE_TOOLS` | 删除文件卡片（原版无独立卡片，扩展）：`data-testid="delete-tool-call"`, `data-a11y-chat-announcement="file-delete"` |

## 3. 组件契约

```ts
import type { ToolCardProps } from './types'; // { message: ConversationMessage; className?: string }

export function ReadFileTool({ message, className }: ToolCardProps): JSX.Element;
export function WriteFileTool({ message, className }: ToolCardProps): JSX.Element;
export function EditFileTool({ message, className }: ToolCardProps): JSX.Element;
export function DeleteFileTool({ message, className }: ToolCardProps): JSX.Element;
```

`ToolCardProps` 由 `w4-conv-types` 在 `frontend/src/features/conversation/types.ts` 定义；本子系统不修改 `types.ts`、`index.ts`、
`ToolCallRow.tsx`。分发方（`ToolCallRow` / 时间线集成）可按工具名集合选择组件：

| 组件 | 工具名集合（小写、`-` 归一为 `_` 后匹配） |
|---|---|
| `ReadFileTool` | `view`, `read`, `read_file`, `readfile`, `view_file`, `open_file`, `cat`, `inspect` |
| `WriteFileTool` | `write`, `write_file`, `writefile`, `create`, `create_file`, `createfile` |
| `EditFileTool` | `edit`, `edit_file`, `editfile`, `str_replace_editor`, `str_replace`, `replace`, `replace_in_file`, `apply_patch`, `patch` |
| `DeleteFileTool` | `delete`, `delete_file`, `deletefile`, `remove`, `remove_file`, `removefile`, `rm`, `unlink` |

## 4. 行为说明

- 折叠行头：`button[data-disclosure-row-button][aria-expanded]`，包含图标（失败红色错误图标，否则文件图标）、
  标题（`View <basename>` / `Create <basename>` / `Edit <basename>` / `Delete <basename>`，`title` 给出完整路径）、
  增删行统计（`+N` / `-N`，成功且非运行中且有内容时显示）、运行中 `…`、右端箭头。
- 展开体：`div.rounded-medium.border.border-muted.bg-default`，顶部为完整路径/文件名 + 范围/增删统计；
  错误显示于 `pre[data-testid="tool-call-error"]`（红色）；编辑/创建/删除/补丁显示 `+`/`-` 着色行或文本内容；
  读取/编辑/创建/删除显示 `Output` 结果区（`data-testid="tool-call-result"`）；
  底部 `dl[data-testid="tool-call-meta"]` 输出 `Started` / `Duration` / `Lines` / `Output`。
- 状态：`status === 'running' | 'streaming'` 视为运行中，空态 `Loading…`，标题后 `…`；`status === 'failed' | 'error'` 或
  `success === false` 视为失败，自动展开并显示错误（缺失时 `No error details`）；其余为完成，空态按组件显示
  `No content`（读取/编辑/创建）或 `Deleted file`（删除）。根节点输出 `data-status`（`running` / `failed` / `completed`）。
- 参数解析：`message.arguments` 支持对象或 JSON 字符串；仅当 `arguments === undefined` 时回退 `message.content`。
  路径键：`file_path`/`filePath`/`path`/`file`/`filename`（删除额外 `target`）；缺失时为 `unknown file`。
- 编辑：`old_string`/`old_str`/`oldString`/`oldText` 与 `new_string`/`new_str`/`newString`/`newText` 做行级 LCS diff 统计增删行；
  `apply_patch`/`patch` 从 `patch`/`input`/`diff` 字段或字符串/内容中读取补丁，按 `*** Add|Update|Delete File:` 解析文件与增删行；
  单文件标题按变更类型显示 `Create`/`Edit`/`Delete <basename>`，多文件显示 `Edit N files`。
- 结果解析：字符串直接作为输出（失败时为错误）；对象优先 `error` 与 `content`/`output`/`text`（或嵌套 `result`），否则 JSON 字符串化。
- 打开文件：在读取卡片展开体点击文件名时派发自定义事件 `conversation:file-open`，`detail` 为 `{ path, messageId }`；
  组件不直接调用工作区接口。
- 与原版差异：轻量行级 diff 替代完整代码 diff 查看器；图片读取预览与截断提示未实现；`autoApproval`/`Sandbox` 徽标因
  `ConversationMessage` 无字段未渲染；删除文件卡片为原版缺失功能的扩展。详见 `docs/research/54-conv-tool-files.md` §5。

## 5. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`（依赖 `w4-conv-types` 在 `./types` 中导出 `ToolCardProps`；
  该声明尚未合并时临时补上声明实测退出码 0，随后还原 `types.ts`）。
- 本 worktree 无独立单测；组件为纯函数式渲染，可在集成方（R4-07 分发/时间线）中按上述 testid 与文案断言。
