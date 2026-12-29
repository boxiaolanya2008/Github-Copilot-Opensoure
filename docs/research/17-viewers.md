# 17 — 文件查看器 / 编辑器（viewers）调研

来源：`github-app-no-soure/files/github-exe-extracted/assets/` 中的以下 chunk 与样式。

| 源文件 | 角色 |
|---|---|
| `CodeFileEditor-Dg7dY8OR.js` | 懒加载包装，导出 `CodeFileEditor`（加载 `CodeFileEditorImpl`） |
| `CodeFileEditorImpl-BLSMsHGR.js` | 代码编辑器主体：CodeMirror 6 实例、语言按需加载、搜索高亮、右键菜单、文件冲突 banner、底部 Apply/Discard 操作条 |
| `MarkdownFileEditor-BYt-9y52.js` | Markdown 编辑器主体：富文本/源码双模式、Yjs 协同、分块渐进预览、评论插件、工具栏、写作区滚动锚点 |
| `markdown-file-editor.css` | 写作区/居中/段落节奏/任务拖拽样式（已复制到 `frontend/src/styles/original/`） |
| `markdown-toolbar-Tv4Yxegi.js` | Markdown 工具栏：模式切换（`Editor mode`）、格式化槽位、复制 markdown、分享 secret gist、溢出折叠 |
| `markdown-toolbar-plugin-DqnpqR-c.js` | 格式化动作与文案（Add heading/bold/italic/quote/code/code block/link/bullet list/numbered list/task list/table） |
| `FileViewBanner-DSb2kYBi.js` | 通用文件视图提示条（tone info/warning、message、action/secondaryAction） |
| `TruncatedPath-BhD-i0ve.js` | 路径显示：目录 muted、文件名截断、中间省略 `…/`、宽度测量 |
| `file-label-hGDPfmcF.js` | 文件名标签：`dir/name` 基线对齐，dir muted，name truncate |
| `DirectoryPickerTree-BA7qbKns.js` | 目录/文件选择树：搜索框、虚拟列表、过滤结果、右键菜单、内联新建/重命名/删除 |
| `tree-view-W1s7oWzl.js` / `tree-view-Cst7Gr8z.js` | 通用树视图 DOM 与 class（treeitem、chevron、缩进、选中态） |
| `button-KaFvIeLA.js` / `button-group-C7CH_e9N.js` / `icons-BkU4bVZY.js` | 按钮、按钮组、图标组件原版 class 生成规则 |

## 1. 原版 `CodeFileEditorImpl` 结构与文案

外层 JSX（chunk 尾部）：

```jsx
<div className="relative flex h-full min-h-0 flex-col bg-default">
  {conflictBanner}
  <div className="min-h-0 flex-1" data-testid="code-file-editor" onContextMenu={...}>
    {/* CodeMirror 6: .cm-editor > .cm-scroller > .cm-gutters(.cm-lineNumbers > .cm-gutterElement) + .cm-content > .cm-line */}
  </div>
  <div className="absolute right-3 bottom-3 z-raised flex items-center gap-1 rounded-medium border border-default surface-overlay p-1 shadow-floating-small" data-testid="code-file-editor-actions">
    <Button aria-label={`Discard changes, ${path}`} size="small">Discard changes</Button>
    <Button variant="primary" aria-label={`${applying ? 'Applying...' : 'Apply changes'}, ${path}`} size="small">Apply changes</Button>
  </div>
</div>
```

- 底部操作条仅在 `showActions && isDirty` 时渲染；两个按钮均为 `size="small"`：`Discard changes`（variant `default`）与 `Apply changes`（variant `primary`，应用中文案变为 `Applying...`），`aria-label` 分别为 `Discard changes, ${path}` 与 `${applying ? 'Applying...' : 'Apply changes'}, ${path}`。
- 编辑器内容 `aria-label`：`Edit file, ${path}`；属性 `data-file-keyboard-surface`、`data-selectable="true"`、`spellcheck="false"`。
- 只读时 `contentAttributes` 为 `{ tabindex: '0', 'aria-readonly': 'true' }`。
- CodeMirror 主题（`Gr`）：根字号 `12px`、行高 `20px`；`.cm-content` `padding: 0 0 48px`、`min-width: max-content`、`caret-color: var(--text-color-accent)`；`.cm-line` `padding-left: 8px; padding-right: 16px`；`.cm-gutters` `min-width: 48px`、`background-color: var(--background-color-diffBlob-normalNum)`、`border-right: 0`；`.cm-lineNumbers .cm-gutterElement` `min-width: 48px; padding: 0 8px`；`.cm-activeLine/.cm-activeLineGutter` `background-color: var(--background-color-neutral-muted)`；选区 `background-color: var(--text-selection-background)`。
- 右键菜单文案：`Attach to prompt`、`Copy`（只读选区）、`Paste`、`Paste as text`、`Markdown source`（Markdown 文件切换）。
- 冲突/警告 banner 文案：`Reload file`、`Keep local changes`、`Couldn't copy the selected text.`。
- 代码行号专用 class 名称（CodeMirror 装饰）：`cm-codeFileLineNumbers`、`cm-codeFileLineNumberButton`、`cm-codeFileLineNumberIndicator`、`cm-codeFileLineNumberHandle`、`cm-codeFileLineNumber-handleOwner`、`cm-codeFileLineNumber-selected`、`cm-codeFileRevealedLine`、`cm-codeFileSelectedLine`、`cm-codeFileSearchMatch`、`cm-codeFileSearchMatch-active`、`cm-activeLine`、`cm-activeLineGutter`、`cm-selectionBackground`、`cm-cursor`。
- 行号跳转/搜索播报：`Revealed line ${n} in ${file}` / `Revealed lines ${a} to ${b} in ${file}`。
- 编辑器文案：`Applying changes`、`Applying...`、`Failed to load CodeMirror language support for ${path}`。

## 2. 原版 `FileViewBanner` 结构与文案

```jsx
<div role={warning ? 'alert' : 'status'} className={`flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2 ${toneClass}`}>
  <span className={`shrink-0${warning ? ' text-attention' : ''}`} aria-hidden="true">{icon}</span>
  <div className="min-w-0 flex-1">
    <p className="text-body-ui">{message}</p>
  </div>
  {actionLabel && onAction ? <Button size="small" variant="default" onClick={onAction}>{actionLabel}</Button> : null}
  {secondaryActionLabel && onSecondaryAction ? <Button size="small" variant="default" onClick={onSecondaryAction}>{secondaryActionLabel}</Button> : null}
</div>
```

- warning tone：`border-attention-muted bg-attention-muted text-default`，图标 alert，role `alert`。
- info tone：`border-muted bg-muted text-default`，图标 status，role `status`。

## 3. 原版 `TruncatedPath` / `file-label`

- `TruncatedPath`：外层 `flex min-w-0 items-center` + `grow`/自定义 containerClass；内部 `group/truncated-path inline-flex min-w-0 max-w-full items-center gap-1`；
  路径 span `block min-w-0 truncate ${className}`，带 `data-full-path` 与 `title`；目录部分 `span.font-normal.text-muted`（含尾部 `/`）；children 容器 `flex shrink-0 items-center`。
- 中间省略算法：`dirs.slice(0, keep).join('/') + '/…/' + fileName`，最后兜底 `…/fileName`，单段路径不省略。
- `file-label`：`span.flex.min-w-0.max-w-full.items-baseline`，`title` 为 `dir/name`；`dir` 为 `span.min-w-0.truncate.text-muted`，分隔符 `span.shrink-0.text-muted` 内容 `/`，文件名为 `span.max-w-full.shrink-0.truncate`。

## 4. 原版 `MarkdownFileEditor` 结构与文案

外层与写作区：

```jsx
<div className="flex h-full min-h-0 flex-col overflow-hidden bg-default _writingSpace_1on8c_19" data-testid="canvas-markdown-editor-scroll-area">
  {toolbar}
  <div className="flex min-h-0 flex-1">
    <div className="relative min-h-0 flex-1 overflow-auto overscroll-contain py-3 [contain:content] [overflow-anchor:none]" data-canvas-markdown-preview-scroller="">
      <div className="prose prose-sm ... py-3 text-body-medium text-default" data-selectable="true">{preview}</div>
    </div>
  </div>
</div>
```

- 工具栏（`markdown-toolbar-Tv4Yxegi.js`）：`div.flex.min-h-[37px].w-full.items-center.gap-1.border-b.border-default.py-1.pr-2.pl-1` + `bg-muted`（surface=muted）或 `bg-default`，带 `data-markdown-toolbar`；`collapseFormattingToOverflow` 时追加 `overflow-hidden`。默认模式为 `live`。
- 模式切换 `ButtonGroup`（`data-button-group="" role="group"`）`aria-label="Editor mode"`，选项文案 `Rich text editing` / `Raw`（图标 + 文案，图标按钮，`aria-label` 为选项文案）。
- 格式化按钮 `title`/`aria-label`（来自 `markdown-toolbar-plugin`，按组插入 `mx-1 h-4 border-l border-muted` 分隔符）：`Add heading`、`Add bold text`、`Add italic text`、`Add quote`、`Add code`、`Add code block`、`Add link`、`Add bullet list`、`Add numbered list`、`Add task list`、`Decrease indent`、`Increase indent`、`Add table`、`More formatting options`；表格弹层文案：`Insert table`、`Choose the table size to insert.`、`Rows`、`Columns`。
- 复制按钮：`Copy markdown contents`，描述 `Copy contents`，失败 toast `Couldn't copy` / `Try selecting it and copying manually.`。
- Gist：`Share ${kind} as secret gist`、`Share as secret gist`、`Shared!`。
- 源码模式（raw）：`font-mono`、placeholder `Write notes`、`aria-label="Canvas Markdown editor"`、`surfaceClassName="relative flex h-full min-h-0 flex-col bg-default"`、`contentWrapperClassName="relative min-h-0 flex-1 overflow-hidden bg-default"`。
- 预览挂载：`prose prose-sm ... max-w-none ... text-body-medium text-default`，写作区对齐类 `_writingSpace_1on8c_19`、`_centeredContent_1on8c_7`、`_centeredPlaceholder_1on8c_12`、`_sectionRhythm_1on8c_35`（定义在 `markdown-file-editor.css`：居中宽度 `max(1rem, 50% - 28.125rem)`、底部 16rem 写作留白、段落节奏 margin）。
- 加载/错误文案：`Loading Markdown`、`Could not load part of the Markdown document: ` + ` Open Raw mode to edit the complete source.`、`Could not search Markdown`、`Untitled`、`Read only preview`、`Saved`、`Save`、`Save changes`、`Unsaved changes`、`Read-only`。
- 评论/选区相关文案：`Comment`、`Edit section`、`Reply to this thread...`、`Couldn't attach comment`、`Couldn't attach selection`、`Couldn't send all comments`。

## 5. 原版 `DirectoryPickerTree` 结构

```jsx
<div className="flex h-full min-h-0 flex-col">
  <div className="shrink-0 px-1 pt-1 pb-1">
    <Input type="search" role="combobox" aria-label="Search and filter files" placeholder="Filter files..." className="bg-default" />
  </div>
  <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden" data-testid="directory-picker-scroll-container">
    {/* role=tree > role=treeitem 或 role=listbox > role=option */}
  </div>
</div>
```

- 过滤结果行：`mx-px flex h-7 min-w-0 cursor-default items-center gap-2 rounded-[6px] px-2 text-left text-body-medium`，hover `bg-control-transparent-hover`，cursor 选中 `bg-control-transparent-selected`，disabled `opacity-55`，带 `role="option"`、`aria-selected`、`data-file-path`。
- 内联新建/重命名输入框：`read-only:cursor-not-allowed read-only:bg-control-disabled read-only:text-control-disabled`，占位 `Folder name` / `File name`，`aria-label` 为 `New file` / `New folder` / `Rename file` / `Rename folder`。
- 空/错误状态：`px-3 py-4 text-muted`、`px-3 py-4 text-center text-muted`、`px-3 py-4 text-danger`；文案 `Searching files...`、`No results found`、`Failed to search all files.`。
- 树行（`tree-view-W1s7oWzl.js`）：列表 `m-0 list-none px-0 py-px`；行 `group relative flex w-full cursor-default items-center rounded-[6px] py-1 pr-2 text-left text-body-medium text-default hover:bg-control-transparent-hover data-[current=true]:bg-control-transparent-selected`；chevron `flex size-4 shrink-0 items-center justify-center text-muted`（`data-tree-chevron`）；内容 `flex min-w-0 flex-1 items-center gap-2`；`aria-level` / `aria-expanded` / `aria-selected` / `data-current`。
- 文件操作文案：`Untitled`、`Copy path`、`Copy relative path`、`Open in new tab`、`Open in browser`、`Download`、`Show in file manager`、`Copy contents`、`Share as secret gist`、`Rename file`、`Promote`、`New file`、`New folder`、`Rename folder`、`Delete file`、`Delete folder`、`Delete`、`Cancel`、`Copy failed`、`The path is unavailable.`、`Delete folder and all of its contents?` / `? This removes the file.`。

## 6. 主题变量与工具类

- 22 个原版 CSS 已由 `frontend/src/styles/original/App-qt0aIhk0.css` 编译输出大量 Tailwind 工具类（`flex`、`min-h-0`、`border-default`、`bg-control-transparent-hover`、`rounded-[6px]`、`data-[current=true]:...` 等），组件直接复用同名 class 即可命中。
- 语法高亮颜色变量在原版 CSS 中已存在：`--syntax-color-default`、`--syntax-color-comment`、`--syntax-color-string`、`--syntax-color-keyword`、`--syntax-color-constant`、`--syntax-color-entity`、`--syntax-color-tag`、`--syntax-color-variable`、`--syntax-color-regexp`、`--syntax-color-invalid`。
- 等宽字体：`--font-mono: "Monaspace Neon", ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace`；代码字号 `--text-code-block`。

## 7. 重建取舍

- 原版代码编辑器依赖 CodeMirror 6 + 动态语言包（30+ dist chunk）与 `tauri` 冲突检测；按项目约束不引入新依赖，重建为轻量只读高亮 + 可编辑 textarea 双形态，保留 `.cm-editor/.cm-scroller/.cm-gutters/.cm-lineNumbers/.cm-gutterElement/.cm-content/.cm-line` DOM 结构与原始外层 class（根 `relative flex h-full min-h-0 flex-col bg-default`、编辑器容器 `min-h-0 flex-1`、底部操作条 `absolute right-3 bottom-3 ...`）、`data-testid="code-file-editor"`、`aria-label`、底部操作条位置与文案（仅 dirty 时显示 `Discard changes` / `Apply changes`，无 Copy path）。
- 原版 Markdown 编辑器基于 Tiptap/Yjs 富文本协同；重建为 `Rich text editing`（渲染预览）/ `Raw`（源码 textarea）两模式纯文本 Markdown 编辑器，根节点 `data-testid="canvas-markdown-editor-scroll-area"` 并在可编辑时带 `_writingSpace_1on8c_19`，保留原版工具栏容器 class、`Editor mode` 按钮组、原版格式化按钮文案与分组分隔符、`data-markdown-toolbar`、`data-canvas-markdown-preview-scroller`、`prose` 预览与 `markdown-file-editor.css` 写作区 class。
- 语法高亮为本地轻量词法扫描（`highlight.ts`），不依赖外部库，按语言族区分类别/字符串/数字/注释/标签/属性/函数。
- Markdown 预览为本地渲染（`renderMarkdown.ts`），先转义 HTML 再做块级/行内解析，链接仅放行 `http(s):`、`mailto:`、`/`、`#`。
