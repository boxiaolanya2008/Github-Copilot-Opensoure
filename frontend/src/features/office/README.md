# features/office

Office 文档画布模块，对应原版 bundle 中的 `OfficeCanvas-*`、`UniverWorkbookCanvas-*`、`PptxSlideCanvas-*`、`DocxEditableCanvas-*`、`WordEditor-*`。

## 导出

- `OfficeCanvasHost`（别名 `OfficeCanvas`）：`{ type: 'word' | 'excel' | 'powerpoint', title?, artifact?, readOnly?, onOpenInDefaultApp? }`，带原版头部（图标、标题、子标题、`Open in default app`）并分发到对应编辑器。
- `SpreadsheetCanvas`：可编辑电子表格，带公式栏、选区、工作表标签、状态栏（`All changes saved` / `Unsaved changes` / `Save`）。公式引擎支持 `SUM`/`AVERAGE`/`MIN`/`MAX`/`COUNT`/`COUNTA`/`ABS`/`ROUND`、单元格引用与范围、四则运算与括号、循环引用检测。
- `PptxSlideCanvas`：缩略图侧栏 + 编辑舞台 + 演讲者备注 + 页脚（`Slide N of M`、Undo/Redo），支持添加文本/矩形/圆角矩形/椭圆、拖拽移动、8 向缩放、双击编辑文本、层级调整、键盘微调与删除。
- `WordEditor`：完整字处理工具栏（段落样式、字体、字号、粗斜下划线删除线、对齐、列表、缩进、字体颜色、行距、清除格式、插入表格）。
- `DocxEditableCanvas`（别名 `DocxEditor`）：轻量 docx 预览/编辑表面（`.docx-preview-surface` + `.docx`），段落样式、列表、表格、页眉页脚。

## 数据

不包含演示数据。`blankArtifact.ts` 提供 `createBlankArtifact(type)`：未传 `artifact` 时生成空白工作簿 / 空白文档 / 空白演示文稿。编辑内容通过 `officeDocumentStorage.ts` 保存在本地 localStorage（键 `copilot-rebuild.office.<kind>.<id>`），重新打开同一文档时自动恢复。类型定义见 `types.ts`，文档模型工具见 `documentModel.ts`。

## 样式

所有 className 取自原版 chunk（Tailwind 语义类），直接由 `frontend/src/styles/original/` 的原版 CSS 生效；无自建 CSS 文件。自定义颜色使用原版 CSS 变量（`--bgColor-*`、`--fgColor-*`、`--borderColor-*`、`--outline-color-focus-default`）。
