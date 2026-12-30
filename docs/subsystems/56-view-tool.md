# 56 子系统 — 文件/目录查看工具卡片（R5-03）

实现目录：`frontend/src/features/conversation/`。调研记录：`docs/research/56-view-tool.md`。
原版依据：`assets/useConversationTaskOpener-Bff7rtj7.js`（`view-tool-call` 卡片 `Qce`、`D2`、`k2`、`Zce`、`JD`）、
`assets/useWebSocketTransport-B_zITPWP.js`（目录判定 `uhe`、行号前缀归一化 `Qme`、计数 `phe`、截断 `{maxChars:1200,maxLines:18}`、
`fhe`、标题 `Yme`、别名 `kfe`）、`assets/StartupPermissionPrompt-B3VSX06M.js`（头部 `nr`/`tr`/`er`、输出容器 `mn`）。

## 1. 职责

- 还原对话时间线中 `view` / `read` / `read_file` 及目录列表类工具（`list_dir` / `list_files` / `ls` / `list` 等）的折叠/展开渲染，
  替代原先直接裸露 `{ "path": "." }` JSON 与 `Output` 的通用渲染。
- 目录模式：`View <path>` 行头（`.` 显示为 `View .`）、展开后显示文件名+路径与目录项列表（每项目录/文件图标 + 名称、
  保持结果顺序）、空目录显示 `(empty directory)`、超过 18 行折叠 `Show more`。
- 文件模式：文件名（basename）+ 完整路径、可选 `:range` 行号范围、行号前缀归一化、等宽代码预览、
  18 行/1200 字符截断与 `Show more` / `Show less`、截断提示 `view-truncation-notice`、错误 `text-danger`、
  空态 `Loading…` / `No error details` / `No content`。
- 解析兼容：`arguments` 对象/JSON 字符串（`path`/`file_path`/`directory` 等）、结果字符串/对象/数组
  （`content`/`output`/`text`/`entries`/`files`/`items`/`children`/`error`/嵌套 `result`）。
- 纯展示组件：只依赖 `./icons`、`./format`、`./types` 中的 `ToolCardProps`。

## 2. 文件与导出

| 文件 | 导出 | 说明 |
|---|---|---|
| `ViewTool.tsx` | `ViewTool`（具名 + 默认）、`VIEW_TOOLS`、`LISTING_TOOLS` | 统一查看/列表卡片：`data-testid="view-tool-call"`, `data-a11y-chat-announcement="file-read"`；目录列表 `data-testid="directory-listing"` |
| `ReadFileTool.tsx` | `ReadFileTool`（`ViewTool` 别名）、`READ_FILE_TOOLS` | 兼容旧导入；`READ_FILE_TOOLS = VIEW_TOOLS ∪ LISTING_TOOLS` |
| `toolRegistry.tsx` | `resolveToolCard`、`renderRegisteredTool` | `view`/`read`/`read_file`/`view_file`/`open_file`/`cat`/`inspect`/`list_dir`/`list_files`/`ls`/`list` → `ViewTool`；其余路由不变 |

## 3. 组件契约

```ts
import type { ToolCardProps } from './types'; // { message: ConversationMessage; className?: string }

export function ViewTool({ message, className }: ToolCardProps): JSX.Element;
```

- 根节点属性：`data-testid="view-tool-call"`、`data-a11y-chat-announcement="file-read"`、`data-status`（`running`/`failed`/`completed`）。
- 行头按钮：`data-disclosure-row-button`、`aria-expanded`、`aria-label`（`View <displayPath>` / `View file`）、`title` 为完整路径。
- 展开体：头部（`filename` + `:range`，可点击派发 `conversation:file-open`）、截断提示、`tool-call-output`、`tool-call-meta`。
- 元信息：`Started`、`Duration`、`Files N`（目录）/`Lines N`（文件）、`Output`（字节）。

## 4. 依赖与边界

- 依赖：`./icons`（`ChevronRightIcon`/`ErrorIcon`/`FileIcon`/`ToolIcon`，目录图标为本地 SVG）、`./format`（`formatFullTimestamp`）、
  `./types`（`ToolCardProps`）。
- 不修改 `types.ts` / `index.ts` / `ToolCallRow.tsx` / `SearchTools.tsx` / `ToolApprovalCard.tsx`。
- `ToolCardShell` 当前工作树中尚未提供；行头与展开容器采用与 R4 文件卡片一致的本地结构，未创建 `ToolCardShell.tsx`。
- `list_dir` 非原版工具名，为兼容别名；`(empty directory)` 为任务指定的空目录文案（原版 bundle 无此字面量，原版空态为 `No content`），
  详见 `docs/research/56-view-tool.md`。

## 5. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json` → 退出码 0。
