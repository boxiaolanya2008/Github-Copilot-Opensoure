# 83 子系统 — 工具调用标题与参数摘要（R8-12）

实现目录：`frontend/src/features/conversation/`。调研记录：`docs/research/83-tool-titles.md`。
原版依据：`assets/useConversationTaskOpener-Bff7rtj7.js`（`Hj`、`Rj`、`zj`、`sO`、`Dj`、`Ml`/`Ol`）、
`assets/launch-CI2b2JVZ.js`（`Pg` 工具描述符表与 `words` 词汇）、`assets/Conversation-DTjFx5aJ.js`（标题行渲染）、
`assets/useWebSocketTransport-B_zITPWP.js`（工具别名）、`assets/ConversationLoadingRow-DKNSjd_p.js`（`ot` 思考耗时）。

## 1. 职责

- 为工具调用生成原版风格的头部标题（动作 + 路径/描述/命令）与折叠态单行参数摘要。
- 兼容 `message.arguments` 为对象、完整 JSON 字符串或流式 partial JSON 字符串。
- 保持 `ToolCallRow` 的 `renderRegisteredTool` 优先与全部既有 test id / 变体分组不变。
- 思考耗时 `Thought for Ns` 沿用 `format.ts` 的 `formatThoughtDuration` / `formatDurationMs`。

## 2. 文件与导出

| 文件 | 导出 | 说明 |
|---|---|---|
| `toolTitles.ts` | `describeToolCall`、`parseToolArguments`、`parsePartialArguments`、`readArgumentString`、`humanizeToolName`、`summarizeToolArguments`、`ToolTitleInfo` | 纯函数，无 React 依赖，可在 Node/vitest 中直接导入 |
| `ToolCallRow.tsx` | `ToolCallRow`（具名 + 默认）、`ToolCallRowProps` | 通用/变体分支改用 `describeToolCall` 生成标题与摘要；保留 `bash-tool-call` / `edit-tool-call` / `search-tool-call` / `view-tool-call` / `generic-tool-call` test id |

## 3. 契约

```ts
import { describeToolCall, parseToolArguments } from './toolTitles';

export interface ToolTitleInfo {
  label: string;      // 主标题：动作 + 路径/描述，如 "View src/a.ts"、"List dir: workspace root"
  summary: string;    // 折叠态单行摘要：如 "path: repos"、"$ npm test"
  command: string;    // 命令类工具的原始命令
  path: string;       // 解析出的路径参数
  titleAttr?: string; // 按钮 title 提示
}

export function parseToolArguments(args: unknown, content?: string): Record<string, unknown> | null;
export function describeToolCall(toolName: string | undefined, args: Record<string, unknown> | null): ToolTitleInfo;
```

标题模板要点：

- `list_dir` → `List dir` + 摘要 `path: <path>`（合并显示为 `List dir path: repos`）；带 `description` 时为 `List dir: workspace root`。
- `git_status` → `Git status: <description>`（如 `Git status: check branch and working tree`）。
- `view`/`read` → `View <path>`；`create`/`write` → `Create <path>`；`edit` → `Edit <path>`；`delete` → `Delete <path>`。
- `bash`/`powershell` → `capitalize(description)` 或 `Bash`/`PowerShell`，摘要 `$ <command>`。
- `grep`/`glob`/`search` → `Searched "<pattern>"`；`web_fetch` → `Fetched <host>`；`web_search` → `Searched the web for "<query>"`。
- `update_plan` → `Updated plan`；`apply_patch` → 单文件 `Edit <file>` / 多文件 `Apply patch`；`mcp__*` → `Mcp: <Server> · <Tool>`。
- 未知工具 → humanize 工具名 + `Hj` 参数摘要（`query`/`title`/`body` → `canvasId` → 首个标量 `key: value`）。

## 4. 边界与差异

- 已注册专用卡片（`ViewTool`、`WriteFileTool`、`EditFileTool`、`BashTool`、`SearchTool`、`WebTool`、`DiffToolCard`、
  `PlanToolCard`、`McpToolCard`、`DeleteFileTool` 等）由 `renderRegisteredTool` 优先渲染，不经过 `ToolCallRow` 标题。
- 原版 `launch` 描述符区分运行中/完成时态（`Reading`/`Read`），重建统一为稳定标签，运行/失败态由状态 chip 表达。
- partial JSON 解析仅回收已闭合的字符串/数字/布尔字段，不执行任何 JSON 求值。
- 文档登记与完整对照见 `docs/research/83-tool-titles.md`。

## 5. 验证

```bash
npx tsc --noEmit -p frontend/tsconfig.json
npx vitest run tests/conversation-tools.test.ts tests/conversation-components.test.ts tests/r6-tool-cards-clean.test.ts
```
