# 子系统 34 — 办公文档画布（Office / Gist / Invertocat）

成员：redo-34（R34）  
归属目录：`frontend/src/features/office/**`、`frontend/src/features/gists/**`、`frontend/src/features/invertocat/**`  
原版对应：`OfficeCanvas-*`、`UniverWorkbookCanvas-*`（js/css）、`PptxSlideCanvas-*`、`DocxEditableCanvas-*`、`WordEditor-*`、`GistsCanvas-*`、`gistsCanvasState-*`、`office-*`、`officeCanvasTelemetry-*`、`InvertocatCanvas-*`  
调研文档：[`docs/research/34-office-canvases.md`](../research/34-office-canvases.md)

## 模块清单

### `frontend/src/features/office/`

| 文件 | 职责 |
|---|---|
| `index.tsx` | 统一导出：`OfficeCanvasHost`/`OfficeCanvas`、`SpreadsheetCanvas`、`PptxSlideCanvas`、`DocxEditableCanvas`/`DocxEditor`、`WordEditor`、`OfficeButton`、`createBlankArtifact`、本地存储函数、公式引擎与文档模型工具、全部类型。 |
| `types.ts` | 领域类型：`OfficeKind`、`OfficeArtifact`（`ExcelArtifact`/`WordArtifact`/`PowerPointArtifact`）、`Workbook`/`WorkbookSheet`、`WordDocument`/`DocumentBlock`/`DocumentParagraph`/`DocumentTable`/`DocumentRun`、`PptxDeck`/`PptxSlide`/`PptxShape`、`OfficeCanvasHostProps`、`CanvasLoadingProps`。 |
| `blankArtifact.ts` | `createBlankArtifact(type)`：空白工作簿（单张空 Sheet1，60×16）、空白文档（一个空段落）、空白演示文稿（一页空白幻灯片 960×540）。不再包含演示数据。 |
| `officeDocumentStorage.ts` | `loadOfficeDocument(kind, id)` / `saveOfficeDocument(kind, id, value)`：编辑内容保存在 localStorage（键 `copilot-rebuild.office.<kind>.<id>`），重新打开同一文档时恢复。 |
| `spreadsheetModel.ts` | 公式引擎：`WorkbookEvaluator`（`display(row,col)`、`raw(row,col)`）、`columnLabel`、`parseA1`、`cellKey`、`isFormulaInput`。支持数字/字符串/单元格引用/范围/函数 `SUM`、`AVERAGE`、`MIN`、`MAX`、`COUNT`、`COUNTA`、`ABS`、`ROUND`、`+ - * / ^`、括号、一元负号；错误码 `#CYCLE!`、`#DIV/0!`、`#VALUE!`、`#NAME?`、`#REF!`、`#ERROR!`。 |
| `documentModel.ts` | 文档模型工具：`PARAGRAPH_STYLES`、`FONT_FAMILIES`、`FONT_SIZES`、`cloneDocument`、`createParagraph`/`createTable`/`createBlockId`、`paragraphText`、`setParagraphText`、`markState`/`setRunMark`/`toggleParagraphMark`、`paragraphStyle`、`paragraphInlineStyle`、`runStyle`、`insertBlockAfter`、`removeBlock`、`updateTable`、`plainDocumentText`、`DOCX_PAGE_STYLE`。 |
| `OfficeEditableText.tsx` | 受控单向同步的 `contentEditable` 文本组件（仅在 DOM 文本与 state 不同时写入，避免光标跳动）。 |
| `OfficeButtons.tsx` | 原版风格按钮 `OfficeButton`（`small|medium`，`default|primary|invisible`）与工具栏类名常量 `TOOLBAR_BUTTON_CLASS`、`TOOLBAR_SELECT_CLASS`。 |
| `SpreadsheetCanvas.tsx` | 电子表格画布：状态栏（`All changes saved` / `Unsaved changes` / `Saving…` / `Save`）、名称框 + 公式栏、`role=grid` 网格（列 A…、行号、范围选区、活动单元格焦点框、公式高亮、错误红字、数字右对齐 tabular-nums）、内联编辑（Enter/Tab/Esc/方向键/Shift 扩展选区/Delete/F2/直接键入）、工作表标签与新增工作表、`readOnly` 隐藏状态栏/公式栏/标签、加载与错误遮罩。Props：`{ artifact?, artifactVersion?, readOnly?, suppressLoadingIndicator?, onLoadingChange?, onWorkbookChange? }`。 |
| `PptxSlideCanvas.tsx` | 演示文稿画布：`nav[aria-label=Slides]` 缩略图（SVG 预览、`data-slide-index`、上移/下移、`aria-current`）、工具栏（添加文本框/矩形/圆角矩形/椭圆、B/I/U、Bring to front / Send to back / Delete）、编辑舞台（`data-testid=pptx-slide` 按 `aspectRatio` 布局、DOM 形状拖动、8 向缩放手柄、双击文本编辑、原版 `Shape text editor`）、演讲者备注（只读 `<p>` / 编辑 `<textarea>`）、页脚（`Slide N of M`、`Saving…`、Undo/Redo）、键盘（方向键微调/翻页、Delete、Esc、Ctrl/Cmd+Z/Y/Shift+Z）。Props：`{ artifact?, artifactVersion?, contentBase64?, readOnly?, suppressLoadingIndicator?, onLoadingChange?, onDeckChange? }`。 |
| `DocxEditableCanvas.tsx` | 轻量 DOCX 预览/编辑器（别名导出 `DocxEditor`）：工具栏（段落样式、粗/斜/下划线/删除线、对齐、项目符号/编号列表、插入表格、页眉页脚面板含 `Header`/`Footer`/`Apply`/`Close header and footer`）、`.docx-preview-surface` + `.docx` 页面、表格单元格可编辑、Enter 新建段落、空段落 Backspace 删除、只读渲染 runs 样式与页眉页脚。Props：`{ artifact?, file?, readOnly?, suppressLoadingIndicator?, onLoadingChange?, onDocumentChange? }`。 |
| `WordEditor.tsx` | 完整字处理编辑器：原版 `data-testid=word-editor-root` / `word-editor-scroll`、只读 `Document preview text` textarea、保存错误条、工具栏（`Paragraph style`、`Font family`、字号 −/+ 步进、粗斜下划线删除线、对齐、列表、缩进 −/+、字体颜色选择、行距 `Single/1.15/1.5/Double`、`Clear formatting`、`Insert table`、`Saving…/Saved` 状态）。Props 同 `DocxEditableCanvasProps`。 |
| `OfficeCanvasHost.tsx` | 宿主：`OFFICE_KIND_META`（Word/DOCX、Excel/XLSX、PowerPoint/PPTX + `/canvas-icons/{word,excel,powerpoint}.svg` 图标）、原版头部（图标、`text-title-small` 标题、只读/工作副本/原生编辑器副标题、`Open in default app`）、按 `type` 分发到 `SpreadsheetCanvas`/`WordEditor`/`PptxSlideCanvas`，PowerPoint 使用 `div` 根与 `div` 主体、其它使用 `section[aria-labelledby]`/`main[data-selectable]`。未传 `artifact` 时按 `type` 使用 `createBlankArtifact(type)` 空白文档；编辑器编辑后写入 localStorage 并在重开时恢复。 |
| `README.md` | 模块说明。 |

### `frontend/src/features/gists/`

| 文件 | 职责 |
|---|---|
| `index.tsx` | 导出 `GistsCanvas`、gists API 封装、状态持久化函数、模型函数与类型。 |
| `types.ts` | `GistFile`、`GistSummary`、`GistSortOrder`、`GistsCanvasState`、`GistDraftFile`、`GistsCanvasProps`、`GistTreeNode`。 |
| `gistsCanvasState.ts` | localStorage key `gists-canvas-state`；`normalizeGistsCanvasState`、`loadGistsCanvasState`、`saveGistsCanvasState`、`DEFAULT_GISTS_CANVAS_STATE`（`explorerOpen:true`、`sortOrder:'updated'`）。 |
| `gistsModel.ts` | `gistTitle`、`gistFileCountLabel`、`sortGists`、`buildGistTree`（按 `/` 建目录树）、`filesInFolder`、`toDraftFiles`/`toGistFiles`、`validateGistDraft`（空列表/空文件名/重名/空内容）、`hasUnsavedGistChanges`、`draftFilesChanged`、`isMarkdownFilename`、`gistWebUrl`、删除确认文案生成器。 |
| `gistsApi.ts` | 通过 `wsInvoke` 调用后端 `gists_list`/`gists_get`/`gists_create`/`gists_update`/`gists_delete`（`backend/src/commands/gists.ts` 走 GitHub REST `/gists`），错误码 `github_unauthorized` 识别与错误消息提取。 |
| `GistsCanvas.tsx` | 画布组件：侧栏（New gist、排序、gist 列表含展开文件、复制链接/删除）、加载/未登录（`Sign in to GitHub to continue`）/错误三态、空态、创建/编辑模式（描述、可见性、文件名、内容、新建/重命名/删除文件与文件夹、复制内容、Attach to prompt 回调、Open on GitHub、Delete gist）、资源浏览器树、`Contents of …` textarea（Tab 插入两空格）、1200ms 防抖自动保存到 GitHub Gists API（PATCH 仅发送变更/重命名/删除文件）、状态 `Edited/Saving.../Saved/Not saved`、错误条 `Retry save`、`Creating...`。状态恢复自 `gists-canvas-state`。 |
| `README.md` | 模块说明。 |

### `frontend/src/features/invertocat/`

| 文件 | 职责 |
|---|---|
| `index.tsx` | 导出 `InvertocatCanvas`（命名与默认）。 |
| `InvertocatCanvas.tsx` | SVG 吉祥物动画：props `{ celebrating?, overImage?, foregroundColor?, hoverForegroundColor?, darkMode?, className? }`；根 `div.relative.h-full.w-full[data-testid=invertocat-canvas]`；状态 `idle/typing/happy`：呼吸浮动、身体挤压、触手/尾巴/耳朵/眨眼、指针悬停瞳孔跟随、全局输入框按键触发打字动画、点击或 `celebrating` 触发跳跃挥手与星光；`@media (prefers-reduced-motion: reduce)` 禁用动画；颜色使用原版 CSS 变量。 |
| `README.md` | 模块说明。 |

## 接口与集成

- 画布宿主可直接以 `OfficeCanvasHost` 挂载：`<OfficeCanvasHost type="excel" />`，不传 `artifact` 时使用空白工作簿；编辑内容自动保存到 localStorage 并在重新打开时恢复。
- `GistsCanvas` 可独立使用：`<GistsCanvas onAttach={(gist, file) => ...} />`；未传 `initialGists` 时从 GitHub 拉取当前账户 gists，无 token 显示登录引导。
- `InvertocatCanvas` 可独立使用：`<InvertocatCanvas celebrating={false} />`（装饰性吉祥物）。
- `OfficeCanvasHost` 的 `onOpenInDefaultApp(artifact)`、`SpreadsheetCanvas.onWorkbookChange`、`PptxSlideCanvas.onDeckChange`、`WordEditor/DocxEditableCanvas.onDocumentChange`、`GistsCanvas.onAttach/onGistChange/onGistDeleted` 作为外部回调钩子。Gists 直接经后端命令 `gists_list/gists_get/gists_create/gists_update/gists_delete` 访问 GitHub REST `/gists`（`backend/src/commands/gists.ts`）。

## 保真要点

- class 名全部逐字取自原版 chunk（如 `data-testid=excel-canvas`、`excel-canvas-grid`、`excel-canvas-status`、`pptx-canvas`、`pptx-slide`、`docx-preview-surface`、`docx`、`word-editor-root`、`word-editor-scroll`、`gist-file-editor`、`invertocat-canvas`）。
- 文案为原版英文（`Unsaved changes`、`All changes saved`、`Saving…`、`Speaker notes`、`Slide N of M`、`Open in default app`、`Read-only preview. Ask the agent to edit or refresh.`、`Loading workbook` 等）。
- 原版 `UniverWorkbookCanvas-CloOBRRW.css` 已通过 `frontend/src/styles/original/index.css` 全局导入；未新增 CSS 文件、未引入第三方库。
- 原版 3D Invertocat 的 GLB 模型与 Three.js 未复制，按任务要求改为 SVG 吉祥物动画。

## 验证

- `npx tsc --noEmit -p frontend`：本目录（`features/office/**`、`features/gists/**`、`features/invertocat/**`）零错误。
- 公式引擎与 gist 模型冒烟（tsx 脚本）：`DEMO_WORKBOOK` 的 `SUM`/`AVERAGE`/`MAX`/`MIN` 结果分别为 `170/197/234`、`445/156/601`、`148.3333333333`、`171/42`；运算符优先级、嵌套函数、循环引用（`#CYCLE!`）、除零（`#DIV/0!`）、未知函数（`#NAME?`）均符合预期；gist 目录树、空内容校验与排序输出正确。
