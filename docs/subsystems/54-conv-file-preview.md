# S54 子系统 — 对话内文件预览与打开文件（Conversation File Preview）

实现目录：`frontend/src/features/conversation/ConversationFilePreview.tsx`、`frontend/src/features/conversation/useOpenFile.ts`。
调研记录：`docs/research/54-conv-file-preview.md`。
负责人：w4-conv-file-preview（R4-20）。

## 1. 职责

- 在对话时间线内展示 `view` / `read` 工具结果的只读文件预览卡片：文件路径面包屑、行号范围、语法高亮、行号、
  折叠/展开、复制、打开文件、加载/失败/缺失/空内容与大文件截断提示。
- 提供 `useOpenFile` hook：通知宿主打开指定文件（可选起始行与预览模式），并通过工作区读文件命令校验文件可读性，
  返回成功/失败状态而不抛异常。

仅前端；不修改后端命令与共享协议，不修改 `features/viewers/**`。

## 2. 文件与导出

| 文件 | 导出 | 说明 |
|---|---|---|
| `frontend/src/features/conversation/ConversationFilePreview.tsx` | `ConversationFilePreview`（具名 + 默认）、`ConversationFilePreviewProps` | 对话内文件预览卡片 |
| `frontend/src/features/conversation/useOpenFile.ts` | `useOpenFile`、`OPEN_FILE_EVENT`、`OpenFileOptions`、`OpenFileEventDetail`、`OpenFileResult`、`OpenFileStatus`、`UseOpenFileResult` | 打开文件 hook、事件名与类型 |
| `docs/research/54-conv-file-preview.md` | — | 原版依据、文案清单、差异 |
| `docs/subsystems/54-conv-file-preview.md` | — | 本文件 |

本次未改动 `frontend/src/features/conversation/index.ts`（不在 `files_owned` 内）；统一入口由后续任务按需追加再导出。

## 3. 组件契约

### `ConversationFilePreview`

```ts
interface ConversationFilePreviewProps {
  path: string;
  content?: string;                              // 缺省时经 useWorkspaceFile 读取活动工作区文件
  language?: FileLanguageId | (string & {});     // 非法/缺省时按 path 用 detectFileLanguage 推断
  startLine?: number;
  endLine?: number;
  maxHeight?: number | string;                   // 默认 '360px'
  className?: string;
  onOpen?: (path: string, options?: { line?: number }) => void;
}
```

- 根容器：`min-w-0 overflow-hidden rounded-medium border border-muted bg-default`，`data-testid="conversation-file-preview"`，
  `data-file-preview-path={path}`。
- 头部（`data-testid="conversation-file-preview-header"`）：
  - 折叠按钮 `conversation-file-preview-toggle`（`aria-expanded`，`Expand <name>` / `Collapse <name>`）。
  - 文件图标 + 面包屑：目录 `dir/` 为 `text-muted`，文件名为默认色，行号范围后缀 `:<range>` 为 `text-default`；`title={path}`。
    有 `onOpen` 时是按钮（`conversation-file-preview-file`，`aria-label="Open file in a new tab <path>"`）。
  - 右侧状态：加载中 `Loading…`（`conversation-file-preview-loading-label`），失败 `Failed`
    （`conversation-file-preview-failed-label`）。
  - 文件列表且被截断时显示 `Raw file output` / `Raw error output` 切换按钮（`conversation-file-preview-raw-toggle`）。
  - `Copy` 按钮（`conversation-file-preview-copy`）：复制原始文本；成功后文案 `Copied`、`title="Copied to clipboard"`，
    1500ms 复位；失败 `title="Copy failed"`。
  - `Open file` 按钮（`conversation-file-preview-open`）：有 `onOpen` 时渲染，点击回调 `onOpen(path, startLine ? { line: startLine } : undefined)`。
- 内容区（`conversation-file-preview-content`），折叠时整体不渲染：
  - 加载中 → `Loading…`（`conversation-file-preview-loading`）。
  - 二进制文件 → `This file is binary and cannot be shown in the text editor.`（`conversation-file-preview-binary`）。
  - 无内容 → `No content`；失败且无错误文本 → `No error details`（`conversation-file-preview-empty`）。
  - 文件列表（判定规则同原版 `uhe`）→ 等宽 `<pre>`（`conversation-file-preview-raw`）；失败为 `text-danger`。
  - 文件内容 → 代码视图（`conversation-file-preview-code`）：行号从 `startLine ?? 1` 开始，行内容用 `tokenizeLines`
    输出 `tok-*` 类；`maxHeight` 约束滚动高度。
- 截断与提示：
  - 行号范围：`startLine`/`endLine` 合法时用 `${start}-${end}`；仅 `startLine` 时文件内容按行数补全
    `${start}-${start+count-1}`，文件列表只显示 `${start}`。
  - 文件列表总是按 `18 行 / 1200 字符` 截断（`Show full file` 的等价入口为头部 `Raw file output` 切换）。
  - 文件内容且无行号范围时按 `18 行 / 1200 字符` 截断，底部显示 `Show full file`（`conversation-file-preview-show-full`）。
  - 内容末尾 `\n\n[Output truncated…]` 剥离后显示 `p[data-testid="view-truncation-notice"]`（原版类名与属性）。
  - 远端读取返回 `truncated` 时追加 `Large file — read-only` 提示。
- 文案逐字对齐原版，清单见 `docs/research/54-conv-file-preview.md` §1.5。

### `useOpenFile`

```ts
interface OpenFileOptions {
  line?: number;
  preview?: boolean;
}

interface OpenFileResult {
  ok: boolean;
  path: string;
  line?: number;
  preview: boolean;
  via: 'workspace-read' | 'event';
  error?: string;
}

function useOpenFile(): {
  openFile: (path: string, options?: OpenFileOptions) => Promise<OpenFileResult>;
  status: 'idle' | 'opening' | 'opened' | 'failed';
  error: string | null;
  lastResult: OpenFileResult | null;
};
```

- `openFile`：
  - 空路径 → `{ ok: false, via: 'event', error: 'No file path.' }`。
  - 派发 `window` 事件 `copilot:open-file`，`detail = { path, line?, preview }`（`OPEN_FILE_EVENT`）。
  - 依次尝试命令 `workspaces.read_file` → `read_workspace_file` → `read_file` → `read_workspace_file_by_path`；
    参数携带 `path`、`line`（若提供）以及 `workspaceId`/`workspace_id`/`id`（若 `workspaceStore.activeWorkspaceId` 存在）；
    仅 `unknown_command` / `command_not_found` 类错误继续回退，其余错误立即判失败。
  - 成功：`status='opened'`，`{ ok: true, via: 'workspace-read' }`；失败：`status='failed'`，`{ ok: false, via: 'event', error }`，
    不向调用方抛异常。
  - 并发调用以递增请求号忽略过期结果。

## 4. 与 viewer 子系统的集成

- 复用 `features/viewers/highlight.ts` 的 `tokenizeLines` 与 `features/viewers/viewers.css` 的 `.tok-*` 令牌。
- 复用 `features/viewers/useWorkspaceFile` 读取远端内容（`content` 未传入时），自动跟随 `workspaceStore.activeWorkspaceId`。
- `features/diff` 的 `DiffFileHeader` 负责 diff 卡片的 `Open file`；本卡片只负责对话内工具结果预览，不改动 `features/diff`。
- 宿主侧接入建议：监听 `window.addEventListener('copilot:open-file', ...)`，将 `detail.path` 与 `detail.line` 交给文件标签/右侧面板，
  `detail.preview === true` 时按预览方式打开。

## 5. 验收与验证

- 类型检查：`npx tsc --noEmit -p frontend/tsconfig.json` 通过。
- 无其它目录改动；`docs/ISSUES.md`、`docs/PR.md` 由协调者维护，本次未改。
- 未实现项：`view-tool-call-group` 分组折叠、`Raw file output` 大弹窗、虚拟滚动、右侧面板 store 直连；详见调研文档 §4。
