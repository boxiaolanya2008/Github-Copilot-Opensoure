# 17 — 文件查看器 / 编辑器子系统

本子系统提供代码文件查看/编辑、Markdown 编辑与预览、文件树、目录选择器、文件视图提示条与路径截断组件，以及对应的共享文件类型、路径与语言工具。组件支持两种模式：

- 可控模式（props 驱动）：调用方传入 `content` / `value` / `nodes`，通过 `onChange` 等回调接收变更，不发起 RPC。
- 工作区真实模式（workspaceId 驱动）：组件内部用 `wsInvoke` 调用后端工作区文件命令读取、列举、保存真实本地文件。

## 文件

| 文件 | 说明 |
|---|---|
| `shared/src/domain/files.ts` | （feat-10 拥有）文件树类型、语言定义/检测、文件视图类型判断、路径工具、`buildFileTree` / `sortFileTree` 等共享工具 |
| `frontend/src/features/viewers/index.tsx` | 统一导出：`CodeFileViewer`、`MarkdownFileEditor`、`FileTree`、`FileViewBanner`、`DirectoryPicker`、`TruncatedPath`、`tokenizeLines`、`renderMarkdownToHtml`、工作区文件助手与 `useWorkspaceFile`；引入 `viewers.css` |
| `frontend/src/features/viewers/workspaceFiles.ts` | 后端文件命令适配层：`listWorkspaceFiles` / `readWorkspaceFile` / `writeWorkspaceFile` / `pickWorkspaceDirectory` / `openWorkspaceFolder`，含旧命令名回退与响应归一化 |
| `frontend/src/features/viewers/useWorkspaceFile.ts` | React hook：按 `workspaceId + path` 加载文件、保存文件、维护 `loading/loadError/saving/saveStatus/saveError` |
| `frontend/src/features/viewers/CodeFileViewer.tsx` | 代码查看/编辑器：行号、等宽、轻量语法高亮、复制路径、未保存横幅、加载/错误/二进制/大文件保护、保存成功/失败提示、Discard/Save |
| `frontend/src/features/viewers/highlight.ts` | 轻量逐行词法高亮（注释/字符串/数字/关键字/类型/标签/属性/函数/运算符/标点），跨行块注释状态 |
| `frontend/src/features/viewers/MarkdownFileEditor.tsx` | Markdown 编辑器：加载/错误/二进制/大文件保护、编辑/分栏/预览模式、格式化工具栏、保存快捷键、dirty 与保存状态提示 |
| `frontend/src/features/viewers/renderMarkdown.ts` | Markdown → HTML（先转义并限制 URL 协议） |
| `frontend/src/features/viewers/FileTree.tsx` | 文件树：可控 `nodes` 模式 + `workspaceId` 真实后端按需加载（展开目录时调用 `list_workspace_files`）、键盘操作、自动展开并加载选中路径祖先 |
| `frontend/src/features/viewers/DirectoryPicker.tsx` | 目录选择器：真实后端目录列表（`workspaces.pickDirectory`）+ 路径输入 + Go / Up / 根目录 / Open folder；`nodes` 仍可注入为可控树模式 |
| `frontend/src/features/viewers/FileViewBanner.tsx` | 文件视图提示条：路径、dirty/saving/saved/error/notice/read-only 状态、可选保存按钮 |
| `frontend/src/features/viewers/TruncatedPath.tsx` | 原版 TruncatedPath DOM：目录 muted、文件名 truncate、`data-full-path` / `title` |
| `frontend/src/features/viewers/buttons.tsx` | `ViewerButton`：复用原版 button 工具类（default/primary、small/medium） |
| `frontend/src/features/viewers/icons.tsx` | 内联 SVG 图标：status/alert/chevron/folder/file/search/copy |
| `frontend/src/features/viewers/viewers.css` | CodeMirror 风格 DOM（`.cm-*`）布局、语法 token 颜色、Markdown 源码输入框、目录搜索框与路径输入框样式 |
| `frontend/src/features/viewers/README.md` | 子模块说明 |
| `docs/research/17-viewers.md` | 原版 chunk 调研与 DOM/class/文案记录 |

## 后端命令契约（`workspaceFiles.ts`）

通过 `wsInvoke`（`@/protocol/client`）调用，参数同时携带 `workspaceId` 与 `workspace_id`，主命令未知（`unknown_command`）时自动回退旧命令名：

| 助手 | 主命令 | 兼容回退 | 参数 | 响应 |
|---|---|---|---|---|
| `listWorkspaceFiles(workspaceId, path)` | `workspaces.list_files` | `list_workspace_files` → `list_dir` | `{ workspaceId, workspace_id, path }` | `{ path, entries: WorkspaceFileEntry[] }` |
| `readWorkspaceFile(workspaceId, path)` | `workspaces.read_file` | `read_workspace_file` → `read_file` | `{ workspaceId, workspace_id, path }` | `{ path, content, size, binary, truncated, language }` |
| `writeWorkspaceFile(workspaceId, path, content)` | `workspaces.write_file` | `write_workspace_file` → `write_file` | `{ workspaceId, workspace_id, path, content }` | `{ path, size }` |
| `pickWorkspaceDirectory(path?)` | `workspaces.pickDirectory` | `pick_workspace_directory` | `{ path? }` | `{ path, parent, roots, directories }` |
| `openWorkspaceFolder(path)` | `workspaces.open` | `open_workspace` | `{ path }` | `{ workspace?, ... }` |

- 目录项 `kind` 归一化为 `'file' | 'directory'`（兼容 `folder`/`dir`/`type`）。
- 读取结果的 `language` 缺失时按路径用 `detectFileLanguage` 推断。
- 错误统一经 `workspaceFileErrorMessage(error)` 提取可读文案。

### `useWorkspaceFile({ workspaceId, path, enabled })`

- `enabled` 为真且提供 `workspaceId`+`path` 时加载文件（路径/工作区变化自动重载，旧请求结果丢弃）；否则清空为 `null`。
- `save(content)`：调用 `write_workspace_file`，成功更新内部文件内容并把状态置为 `saved`（2.5 秒后回到 `idle`），失败置为 `error` 并保留 `saveError`；返回 `Promise<boolean>`。
- 返回 `{ file, loading, loadError, reload, saving, saveStatus, saveError, save, resetSaveStatus }`。

## 组件 API

### `CodeFileViewer`

```ts
interface CodeFileViewerProps {
  path: string;
  content?: string;
  language?: FileLanguageId;
  dirty?: boolean;
  onChange?: (content: string) => void;
  readOnly?: boolean;
  workspaceId?: string | null;
  onSave?: (content: string) => void | Promise<void>;
  onSaved?: (content: string) => void;
  onDirtyChange?: (dirty: boolean) => void;
}
```

- 语言：`language ?? (工作区读取结果的语言) ?? detectFileLanguage(path)`。
- 外层 DOM 对齐原版 `CodeFileEditorImpl`：根 `relative flex h-full min-h-0 flex-col bg-default`，编辑器容器 `min-h-0 flex-1`，底部操作条 `absolute right-3 bottom-3 z-raised flex items-center gap-1 rounded-medium border border-default surface-overlay p-1 shadow-floating-small`。
- 可控模式：传 `content` 时按原行为渲染；`onChange` 且非只读时渲染 `<textarea class="cm-content cm-code-textarea">`，编辑即时回调 `onChange`；`Ctrl/Cmd+S` 与 `Apply changes` 调用 `onChange(draft)`（或 `onSave(draft)`）。
- 工作区模式：传 `workspaceId` 且不传 `content` 时，自动调用 `read_workspace_file` 加载；`Ctrl/Cmd+S` 或 `Apply changes` 按钮调用 `write_workspace_file` 保存（若同时传入 `onSave` 则由 `onSave` 接管保存）。
- 操作条仅在可编辑且 dirty（`dirty` 为真或草稿与基准内容不同）时渲染，两个 `size="small"` 按钮：`Discard changes`（default）与 `Apply changes`（primary；保存中显示 `Applying...`），`aria-label` 为 `Discard changes, ${path}` 与 `${applying ? 'Applying...' : 'Apply changes'}, ${path}`。无原版不存在的 Copy path 按钮。
- 保存反馈：保存失败显示 warning tone 的 `FileViewBanner`（`role="alert"`），继续编辑后清除反馈；`onSaved(content)` 在保存成功时触发，`onDirtyChange(dirty)` 在 dirty 变化时触发。
- 状态保护：`loading` 显示 `Loading file…`；加载失败显示错误与 `Retry`；`binary:true` 显示二进制提示（不可编辑）；`truncated:true`（>2MB）显示 info tone 的 `Large file — read-only` 横幅并强制只读；无内容且未选工作区显示 `Select a workspace to open a file.`。
- 编辑器内容属性：`aria-label="Edit file, ${path}"`、`data-file-keyboard-surface`、`data-selectable="true"`、`spellCheck={false}`；只读内容 `role="textbox"`、`tabIndex={0}`、`aria-readonly="true"`。
- DOM 锚点：`data-testid="code-file-viewer"`、`code-file-editor`、`code-file-editor-actions`、`code-file-viewer-loading`、`code-file-viewer-error`、`code-file-viewer-binary`、`code-file-viewer-empty`、`data-language`。

### `MarkdownFileEditor`

```ts
interface MarkdownFileEditorProps {
  value?: string;
  onChange?: (value: string) => void;
  readOnly?: boolean;
  onSave?: () => void | Promise<void>;
  onSaved?: (content: string) => void;
  workspaceId?: string | null;
  path?: string;
}
```

- 可控模式：`value` 驱动；内部草稿随 `value` 同步；输入变化调用 `onChange`；`onSave` 存在时 `Ctrl/Cmd+S` 与 `Save` 按钮调用它（Promise 拒绝时显示错误）。
- 工作区模式：传 `workspaceId`+`path` 且不传 `value` 时自动 `read_workspace_file` 加载，保存走 `write_workspace_file`；加载/错误/二进制/截断（只读）均有对应提示与 `Retry`。
- 外层 DOM 对齐原版：根 `flex h-full min-h-0 flex-col overflow-hidden bg-default`（可编辑时追加 `_writingSpace_1on8c_19`），`data-testid="canvas-markdown-editor-scroll-area"`；工具栏位于 `flex h-full min-h-0 flex-col bg-default` 分支容器内。
- 状态提示：工具栏 `data-testid="markdown-file-status"` 显示 `Unsaved changes` / `Saving…` / 错误文案（`role="alert"`）。
- 模式：`Rich text editing`（默认，`live`，渲染预览）/ `Raw`（`raw`，源码 textarea）；按钮组 `data-button-group="" role="group" aria-label="Editor mode"`，选项 `role="radio"` + `aria-checked`。
- 工具栏 `data-markdown-toolbar`（`flex min-h-[37px] w-full items-center gap-1 overflow-hidden border-b border-default bg-muted py-1 pr-2 pl-1`）：格式化动作按原版分组并用 `mx-1 h-4 border-l border-muted` 分隔：`Add heading`、`Add bold text`、`Add italic text`、`Add quote`、`Add code`、`Add code block`、`Add link`；`Add bullet list`、`Add numbered list`、`Add task list`、`Decrease indent`、`Increase indent`；`Add table`（不可编辑时隐藏）。
- 预览：`renderMarkdownToHtml(draft)` 注入 `.prose.prose-sm` 内容容器（`_sectionRhythm_1on8c_35 _centeredContent_1on8c_7 prose prose-sm max-w-none py-3 text-body-medium text-default`），滚动容器 `relative min-h-0 flex-1 overflow-auto overscroll-contain py-3 [contain:content] [overflow-anchor:none]`，复用原版类名与 `markdown-file-editor.css`。
- 源码模式：placeholder `Write notes`、`aria-label="Canvas Markdown editor"`，外层 `relative flex h-full min-h-0 flex-col bg-default` 与内容包裹 `relative min-h-0 flex-1 overflow-hidden bg-default`。
- DOM 锚点：`canvas-markdown-editor-scroll-area`、`markdown-file-loading`、`markdown-file-error`、`markdown-file-binary`、`markdown-file-truncated`、`markdown-file-status`、`data-markdown-toolbar`、`data-canvas-markdown-editor`、`data-canvas-markdown-preview-scroller`。

### `FileTree`

```ts
interface FileTreeProps {
  nodes?: FileTreeNode[];
  selectedPath?: string;
  onSelect?: (node: FileTreeNode) => void;
  workspaceId?: string | null;
  emptyMessage?: string;
}
```

- 可控模式（传 `nodes`）：行为与原版一致——根 `<ul role="tree" aria-label="Files">`、子组 `role="group"`、行 `role="treeitem"`/`aria-level`/`aria-expanded`/`aria-selected`/`data-current`/`data-file-path`；点击文件夹切换展开并调用 `onSelect`；键盘 Enter/Space/ArrowRight/ArrowLeft；空列表显示 `No results found`。
- 工作区模式（传 `workspaceId` 且不传 `nodes`）：挂载时调用 `list_workspace_files` 加载根目录；展开文件夹时按需加载该目录；文件夹加载中显示 `Loading…`；根加载失败显示错误与 `Retry`，子目录失败在树顶部显示错误条与 `Retry`；空目录显示 `emptyMessage ?? 'No files found'`。
- 选中路径变化时自动展开祖先目录，工作区模式下逐个加载根与该路径祖先目录以显示选中项。
- 既无 `nodes` 也无 `workspaceId` 时显示 `Select a workspace to browse files.`。
- DOM 锚点：`file-tree-loading`、`file-tree-error`、`file-tree-empty`、`file-tree-folder-error`、`file-tree-loading-folder`。

### `DirectoryPicker`

```ts
interface DirectoryPickerProps {
  value?: string;
  onChange?: (path: string) => void;
  nodes?: FileTreeNode[];
  initialPath?: string;
  onOpenFolder?: (path: string) => void | Promise<void>;
}
```

- 默认（真实后端）模式：挂载时以 `initialPath ?? value` 调用 `workspaces.pickDirectory` 列出本机目录；不再内置任何虚拟目录树。
- 路径栏：`Parent folder` 按钮（进入 `parent`）、可编辑 `Folder path` 输入框（Enter 或 `Go` 加载输入路径）、`Open folder` 按钮（调用 `onOpenFolder(path)`，缺省时调用 `workspaces.open({ path })`，成功后 `onChange(path)`）。
- 根选择：后端返回的 `roots`（Windows 盘符等）以按钮列出，点击切换。
- 目录列表：当前目录的子目录列表（`role="listbox"` / `role="option"`），搜索框 `Filter files...` 按名称/路径过滤；点击目录行设置选中值（`onChange(dir.path)`）并进入该目录。
- 状态：加载显示 `Loading folders…`；加载/打开失败显示错误条与 `Retry`；无目录显示 `No folders found`，无匹配显示 `No results found`。
- 可控树模式（传 `nodes`）：保留原搜索过滤、展开/折叠、键盘与 `data-current` 行为。
- DOM 锚点：`data-testid="directory-picker"`、`directory-picker-scroll-container`、`directory-picker-roots`、`directory-picker-loading`、`directory-picker-empty`、`directory-picker-error`、`directory-picker-open-error`。

### `FileViewBanner`

```ts
interface FileViewBannerProps {
  message: string;
  className?: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  tone?: 'info' | 'warning';
}
```

- 逐字对齐原版 `FileViewBanner-DSb2kYBi.js`：容器 `flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2 ${toneClass} ${className}`，图标 `span.shrink-0`（warning 追加 `text-attention`）内 `size={14}` 图标，正文 `div.min-w-0.flex-1 > p.text-body-ui`，右侧可选 `size="small" variant="default"` 按钮。
- `tone="warning"` 为 `border-attention-muted bg-attention-muted text-default`、alert 图标、`role="alert"`；`tone="info"`（默认）为 `border-muted bg-muted text-default`、status 图标、`role="status"`。
- `actionLabel` 与 `onAction` 同时存在才渲染主按钮，`secondaryActionLabel` 与 `onSecondaryAction` 同时存在才渲染次按钮。

### `TruncatedPath`

```ts
interface TruncatedPathProps {
  path: string;
  className?: string;
  containerClassName?: string;
  grow?: boolean;
  showTitle?: boolean;
  children?: ReactNode;
}
```

原版 DOM：外层 `flex min-w-0 items-center`（默认 `grow`），内层 `group/truncated-path inline-flex min-w-0 max-w-full items-center gap-1`，路径 span `block min-w-0 truncate` 带 `data-full-path` 与 `title`，目录前缀 `font-normal text-muted`（含尾部 `/`），可选尾部 `children`。

## 共享工具（`@shared/domain/files`）

| 导出 | 说明 |
|---|---|
| `FileTreeNode`, `FileNodeType`, `FileViewKind`, `FileLanguageId`, `FileLanguageDefinition` | 文件树与语言/视图类型 |
| `FILE_LANGUAGES` | 28 种语言定义（label、扩展名、`filenames`、行注释、块注释） |
| `normalizeFilePath(path)` | 反斜杠转 `/`，去除 `.`、空段，折叠 `..` |
| `splitFilePath(path)` / `getFileName` / `getDirectoryPath` / `joinFilePaths` | 路径拆分与拼接 |
| `getFileExtension(path)` | 小写扩展名（点文件无扩展返回空串） |
| `detectFileLanguage(path, fileNameFallback?)` | 按文件名与扩展名检测语言，兜底 `plaintext` |
| `getFileLanguageDefinition(id)` | 取语言定义 |
| `isMarkdownPath` / `isImagePath` / `isBinaryPath` / `getFileViewKind` | 视图类型判定 |
| `getAncestorFolderPaths(path)` | 返回祖先目录路径（从根到直接父目录） |
| `buildFileTree(paths)` / `sortFileTree(nodes)` | 由扁平路径构建树并排序 |
| `findFileTreeNode(nodes, path)` / `collectFolderPaths(nodes)` | 按路径查找 / 列出全部目录 |
| `formatFileSize(bytes)` / `countFileLines(content)` / `shortenFilePath(path, maxLength)` | 大小、行数、中间省略 |
| `FILE_COMMANDS` / `LocalDirEntry` / `LocalFileContent` / `LocalFileSearchMatch` | 后端文件命令常量与响应类型 |

## 样式与保真

- 组件直接使用原版 CSS 已编译的 Tailwind 工具类，不新增颜色/间距令牌；`viewers.css` 仅补充原版 CodeMirror 运行时不导出的 `.cm-*` 主题（字号 12px、行高 20px、`.cm-gutters` 48px 宽且背景为 `--background-color-diffBlob-normalNum`、`.cm-content` padding `0 0 48px`、`.cm-line` padding `8px/16px`、activeLine 与选区背景变量）、语法 token 映射与目录选择器输入框样式，全部颜色引用现有 `--syntax-color-*` / `--text-color-*` / `--background-color-*` 变量。
- 已删除目录选择器内置的示例目录树；未选择工作区时的空态均为真实文案，无假数据。

## 验证

- `npx tsc --noEmit -p frontend`：`frontend/src/features/viewers/**`、`frontend/src/features/markdown/**` 0 错误。
- `npx tsc --noEmit -p shared`（共享文件工具，属 feat-10 范围）。
- 子模块调研文档：[docs/research/17-viewers.md](../research/17-viewers.md)。
