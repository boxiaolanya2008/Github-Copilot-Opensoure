# 17 — 文件查看器 / 编辑器子系统

本子系统提供代码文件查看/编辑、Markdown 编辑与预览、文件树、目录选择器、文件视图提示条与路径截断组件，以及对应的共享文件类型、路径与语言工具。全部为前端纯组件，不依赖额外第三方库，不发起 RPC。

## 文件

| 文件 | 说明 |
|---|---|
| `shared/src/domain/files.ts` | 文件树类型、语言定义/检测、文件视图类型判断、路径拆分/规范化/拼接、大小与行数格式化、路径中间省略、`buildFileTree` / `sortFileTree` / `findFileTreeNode` / `collectFolderPaths` |
| `frontend/src/features/viewers/index.tsx` | 统一导出：`CodeFileViewer`、`MarkdownFileEditor`、`FileTree`、`FileViewBanner`、`DirectoryPicker`、`TruncatedPath`、`tokenizeLines`、`renderMarkdownToHtml` 及 props 类型；引入 `viewers.css` |
| `frontend/src/features/viewers/CodeFileViewer.tsx` | 代码查看/编辑器：行号、等宽、轻量语法高亮、复制路径、未保存横幅、Discard/Apply 操作条 |
| `frontend/src/features/viewers/highlight.ts` | 轻量逐行词法高亮（注释/字符串/数字/关键字/类型/标签/属性/函数/运算符/标点），跨行块注释状态 |
| `frontend/src/features/viewers/MarkdownFileEditor.tsx` | Markdown 编辑器：编辑/分栏/预览模式、格式化工具栏、保存快捷键、只读支持 |
| `frontend/src/features/viewers/renderMarkdown.ts` | Markdown → HTML（标题、段落、围栏代码、行内代码、强调、删除线、链接/图片、引用、有序/无序/任务列表、表格、分隔线），输入先转义并限制 URL 协议 |
| `frontend/src/features/viewers/FileTree.tsx` | 文件树：展开/折叠/选中、`aria-level`/`aria-expanded`/`aria-selected`、键盘 Enter/Space/Arrow 操作、自动展开选中路径祖先目录 |
| `frontend/src/features/viewers/DirectoryPicker.tsx` | 目录选择器：搜索过滤（`Filter files...`）、树选择、`DirectoryPickerProps.nodes` 可注入，默认内置示例树 |
| `frontend/src/features/viewers/FileViewBanner.tsx` | 文件视图提示条：路径、dirty/read-only 状态、可选保存按钮，warning/info 两种 tone |
| `frontend/src/features/viewers/TruncatedPath.tsx` | 原版 TruncatedPath DOM：目录 muted、文件名 truncate、`data-full-path` / `title` |
| `frontend/src/features/viewers/buttons.tsx` | `ViewerButton`：复用原版 button 工具类（default/primary、small/medium） |
| `frontend/src/features/viewers/icons.tsx` | 内联 SVG 图标：status/alert/chevron/folder/file/search/copy |
| `frontend/src/features/viewers/viewers.css` | CodeMirror 风格 DOM（`.cm-*`）布局、语法 token 颜色（映射 `--syntax-color-*`）、Markdown 源码输入框、目录搜索框样式 |
| `docs/research/17-viewers.md` | 原版 chunk 调研与 DOM/class/文案记录 |

## 组件 API

### `CodeFileViewer`

```ts
interface CodeFileViewerProps {
  path: string;
  content: string;
  language?: FileLanguageId;
  dirty?: boolean;
  onChange?: (content: string) => void;
  readOnly?: boolean;
}
```

- 语言：`language ?? detectFileLanguage(path)`。
- 只读/未传 `onChange`：渲染高亮代码（`.cm-content > .cm-line > span.tok-*`）与行号列（`.cm-gutters > .cm-lineNumbers > .cm-gutterElement`）。
- 可编辑（`onChange` 且非 `readOnly`）：渲染等宽 `<textarea class="cm-content cm-code-textarea">`，行号随滚动同步，编辑即时回调 `onChange`；`Ctrl/Cmd+S` 触发 Apply（再次调用 `onChange(draft)`）。
- 复制路径：底部操作条 `Copy path` 按钮写入剪贴板（`navigator.clipboard.writeText`，带 `execCommand('copy')` 回退），1.5s 内显示 `Copied`。
- 未保存状态：`dirty` 为真或本地草稿与 `content` 不同时显示 `FileViewBanner`；可编辑时操作条显示 `Discard changes` 与 `Apply changes`，均带原版 `aria-label`（`Discard changes, ${path}` / `Apply changes, ${path}`）。
- DOM 锚点：`data-testid="code-file-viewer"`、`data-testid="code-file-editor"`、`data-testid="code-file-editor-actions"`、`data-language`；内容区 `aria-label="Edit file, ${path}"`、`aria-readonly="true"`（只读）。

### `MarkdownFileEditor`

```ts
interface MarkdownFileEditorProps {
  value: string;
  onChange?: (value: string) => void;
  readOnly?: boolean;
  onSave?: () => void;
}
```

- 内部草稿随 `value` 同步；输入变化调用 `onChange`。
- 模式：`Edit` / `Split`（默认）/ `Preview`，按钮组 `role="group" aria-label="Editor mode"`，`aria-pressed` 标识当前模式。
- 工具栏 `data-markdown-toolbar`：原版容器 class；格式化动作（仅编辑/分栏可见，只读时禁用）：`Add heading`、`Add bold text`、`Add italic text`、`Add quote`、`Add code`、`Add code block`、`Add link`、`Add bullet list`、`Add numbered list`、`Add task list`。
- 格式化在 textarea 选区上包裹/行前缀替换，并恢复选区焦点；`Ctrl/Cmd+S` 与 `Save` 按钮调用 `onSave`（只读时不触发）。
- 预览：`renderMarkdownToHtml(draft)` 注入 `.prose.prose-sm` 内容容器，带 `_writingSpace_1on8c_19`、`_sectionRhythm_1on8c_35`、`_centeredContent_1on8c_7` 与 `data-canvas-markdown-preview-scroller`，直接复用 `MarkdownFileEditor-BzVRpXFy.css`。
- 只读：textarea `readOnly`，格式化禁用，隐藏 `Save`。
- DOM 锚点：`data-testid="markdown-file-editor"`、`data-markdown-toolbar`、`data-canvas-markdown-editor`、`data-canvas-markdown-preview-scroller`；textarea `aria-label="Canvas Markdown editor"`、placeholder `Write notes`。

### `FileTree`

```ts
interface FileTreeProps {
  nodes: FileTreeNode[];
  selectedPath?: string;
  onSelect?: (node: FileTreeNode) => void;
}
```

- 根 `<ul role="tree" aria-label="Files" class="m-0 list-none px-0 py-px">`，子组 `<ul role="group">`。
- 行：`role="treeitem"`、`aria-level`、`aria-expanded`（文件夹）、`aria-selected`、`data-current="true"`、`data-file-path`、`style.paddingLeft` 按层级缩进。
- 点击行：文件夹切换展开/折叠并调用 `onSelect`；文件调用 `onSelect`。键盘：Enter/Space 激活，ArrowRight 展开文件夹，ArrowLeft 折叠文件夹。
- 选中路径变化时自动展开其祖先目录；空列表显示 `No results found`。

### `FileViewBanner`

```ts
interface FileViewBannerProps {
  path: string;
  dirty: boolean;
  readOnly?: boolean;
  onSave?: () => void;
}
```

- 使用原版 `FileViewBanner` 容器结构：`flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2`，dirty 为 warning tone（`border-attention-muted bg-attention-muted text-default`，role `alert`，alert 图标），否则 info tone（`border-muted bg-muted text-default`，role `status`，status 图标）。
- 显示 `TruncatedPath` 路径与状态文案：`Unsaved changes` / `Read-only` / `Saved`。
- `onSave` 存在且非只读时显示 `Save` 按钮，未 dirty 时禁用。

### `DirectoryPicker`

```ts
interface DirectoryPickerProps {
  value?: string;
  onChange?: (path: string) => void;
  nodes?: FileTreeNode[];
}
```

- 顶部搜索框：`role="combobox"`、`aria-label="Search and filter files"`、placeholder `Filter files...`，按名称/路径递归过滤并强制展开匹配分支。
- 主体：`flex h-full min-h-0 flex-col`，滚动容器 `min-h-0 flex-1 overflow-y-auto overflow-x-hidden`、`data-testid="directory-picker-scroll-container"`。
- 行结构与 FileTree 相同；点击文件夹切换展开并调用 `onChange(path)`，点击文件调用 `onChange(path)`；`value` 对应行 `data-current="true"`。
- 无匹配显示 `No results found`；空树显示 `No files found`。
- 未传 `nodes` 时使用内置的示例目录树（`src/`、`docs/`、`public/`、`package.json`、`README.md`、`tsconfig.json`）。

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
| `FILE_LANGUAGES` | 28 种语言定义（label、扩展名、`filenames`、行注释、块注释），覆盖 ts/tsx/js/jsx/json/markdown/css/scss/html/xml/python/rust/go/java/c/cpp/csharp/shell/yaml/toml/sql/ruby/php/swift/kotlin/dockerfile/diff/graphql/plaintext |
| `normalizeFilePath(path)` | 反斜杠转 `/`，去除 `.`、空段，折叠 `..` |
| `splitFilePath(path)` / `getFileName` / `getDirectoryPath` / `joinFilePaths` | 路径拆分与拼接 |
| `getFileExtension(path)` | 小写扩展名（点文件无扩展返回空串） |
| `detectFileLanguage(path, fileNameFallback?)` | 按文件名（`Dockerfile`、`Makefile`、dotfiles）与扩展名检测语言，兜底 `plaintext` |
| `getFileLanguageDefinition(id)` | 取语言定义（注释标记等） |
| `isMarkdownPath` / `isImagePath` / `isBinaryPath` / `getFileViewKind` | 视图类型判定：`markdown` / `code` / `text` / `image` / `binary` |
| `getAncestorFolderPaths(path)` | 返回所有祖先目录路径（从根到直接父目录） |
| `buildFileTree(paths)` / `sortFileTree(nodes)` | 由扁平路径构建树并排序（目录优先、名称不区分大小写、数字自然序） |
| `findFileTreeNode(nodes, path)` / `collectFolderPaths(nodes)` | 按路径查找节点 / 列出全部目录 |
| `formatFileSize(bytes)` / `countFileLines(content)` / `shortenFilePath(path, maxLength)` | 大小、行数、按目录段中间省略 |

## 样式与保真

- 组件直接使用原版 CSS 已编译的 Tailwind 工具类（见 `docs/research/17-viewers.md` §6），不新增颜色/间距令牌；`viewers.css` 仅补充原版 CodeMirror 运行时不导出的 `.cm-*` 布局与语法 token 映射，全部颜色引用现有 `--syntax-color-*` / `--text-color-*` / `--background-color-*` 变量。
- 代码区外层 class、底部操作条 class、工具栏 class、树行 class、TruncatedPath class 均与源 chunk 一致；测试可通过 `data-testid` 与 `data-*` 属性定位。

## 验证

- `npx tsc --noEmit -p frontend`（仅关注 `frontend/src/features/viewers/**`、`shared/src/domain/files.ts`，其它成员文件报错不在本子系统范围）。
- `npx tsc --noEmit -p shared`（同上）。
- 子模块调研文档：[docs/research/17-viewers.md](../research/17-viewers.md)。
