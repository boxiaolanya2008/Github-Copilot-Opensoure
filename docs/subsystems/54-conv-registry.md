# S54 子系统 — 对话工具卡片注册表与统一导出

归属：`frontend/src/features/conversation/`（R4-19 / `feat/r4-19-conv-index`）。
调研记录见 [docs/research/54-conv-registry.md](../research/54-conv-registry.md)。

## 1. 边界

- 输入：单条 `ConversationMessage`（`frontend/src/features/conversation/types.ts`）。
- 输出：对应工具卡片的 `<Card message={message} />`，无匹配返回 `null`。
- 不负责：时间线排序、事件归约（属 `ConversationTimeline` / `conversationApi`）、卡片内部渲染细节（各卡片文件）。

## 2. 路由映射表

| `toolName` 别名（小写） | 卡片 |
|---|---|
| `read`, `view`, `read_file`, `view_file`, `open_file`, `cat`, `inspect`, `list_dir`, `list_files`, `ls`, `list`, `get_file`, `read_file_content`, `get_file_contents` | `ReadFileTool` |
| `write`, `create`, `write_file`, `create_file`, `write_to_file`, `save_file`, `new_file` | `WriteFileTool` |
| `edit`, `replace`, `edit_file`, `replace_file`, `replace_string`, `replace_string_in_file`, `str_replace`, `str_replace_editor`, `insert_edit_into_file`, `update_file` | `EditFileTool` |
| `delete`, `delete_file`, `remove_file`, `remove`, `rm`, `unlink` | `DeleteFileTool` |
| `bash`, `shell`, `terminal`, `command`, `run_command`, `run_in_terminal`, `execute`, `execute_command`, `powershell`, `cmd`, `run_shell` | `BashTool` |
| `grep`, `glob`, `search`, `search_files`, `find`, `find_files`, `ripgrep`, `file_search`, `text_search`, `code_search`, `grep_search` | `SearchTool` |
| `web_fetch`, `web_search`, `fetch_url`, `fetch_webpage`, `web`, `search_web` | `WebTool` |
| `apply_patch`, `patch`, `view_diff`, `diff`, `git_diff`, `show_diff`, `file_diff` | `DiffToolCard` |
| `file_changes`, `list_changes`, `list_file_changes`, `get_changed_files`, `changed_files`, `changes` | `FileChangesTool` |
| `update_plan`, `plan`, `todo`, `todo_write`, `write_todos`, `update_todos`, `manage_todo_list`, `task_plan` | `PlanToolCard` |
| `approval`, `permission`, `request_approval`, `tool_approval`, `approve`, `confirm`, `ask_permission` | `ToolApprovalCard` |
| `ask_user`, `question`, `ask_question`, `user_input`, `request_user_input` | `QuestionToolCard` |
| `elicitation`, `mcp_elicitation`, `elicit` | `McpElicitationDialog` |
| `mcp`, `mcp_tool`, `mcp_call` 及未命中的 `mcp__*` | `McpToolCard` |
| 其它 | `null` |

### `kind` 路由（优先于 `toolName`）

| `kind` | 卡片 |
|---|---|
| `approval`, `tool_approval`, `permission`, `tool_permission`, `approval_request`, `permission_request` | `ToolApprovalCard` |
| `elicitation`, `mcp_elicitation`, `elicitation_request` | `McpElicitationDialog` |
| `question`, `ask_user`, `user_question`, `question_request` | `QuestionToolCard` |

归一化细节：`toolName` 去空白、小写、`-` 与空白转 `_`；`mcp__` 前缀先剥离查别名表，未命中回落 `McpToolCard`；
含 `__` 或 `.` 的名称取最后一段再查一次。

## 3. 导出面（`index.ts`）

- 既有：`ConversationTimeline` / `DEFAULT_EMPTY_HINTS`、`MessageBubble`、`ToolCallRow`、`ThoughtRow`、
  `ModelChangeRow`、`MarkdownLite`、`types`、`format`、`conversationApi` 导出。
- 新增：13 个工具卡片、11 个消息级组件、`renderRegisteredTool`、`resolveToolCard`。

## 4. 接口

- `import { renderRegisteredTool } from '@/features/conversation'` 或 `'./toolRegistry'`。
- 各卡片 props：`ToolCardProps { message: ConversationMessage; className?: string }`（`types.ts`）。
- `renderRegisteredTool` 内部 `try/catch` 包裹解析，解析异常或无匹配返回 `null`。

## 5. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`：本分支未合并并行卡片文件时仅报 TS2307 缺模块；
  合并全部 R4 会话分支后应通过。
