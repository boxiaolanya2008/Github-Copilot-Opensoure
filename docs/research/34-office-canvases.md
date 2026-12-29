# 调研 34 — 办公文档画布（Office / Gist / Invertocat）

成员：redo-34（R34）
数据来源：`github-app-no-soure/files/github-exe-extracted/assets/`（只读）

## 1. 源文件清单

| 文件 | 大小 | 角色 |
|---|---:|---|
| `OfficeCanvas-CHt6TaWy.js` | 15.4 KB | 办公画布宿主 `t`（导出为 `OfficeCanvas`），带懒加载映射表 `__vite__mapDeps` |
| `OfficeCanvas-Cqb7g2Cs.js` | 73 B | 再导出 `OfficeCanvas` |
| `UniverWorkbookCanvas-DQB7yStm.js` | 6.19 MB | 导出 `UniverWorkbookCanvas`；内含 Univer 电子表格运行时，仅尾部约 12 KB 为画布包装组件 |
| `UniverWorkbookCanvas-CloOBRRW.css` | 85.2 KB | Univer 样式（已由 `styles/original/index.css` 导入，含 `univer-*` 类与设计变量） |
| `PptxSlideCanvas-kTeb16Tl.js` | 94.6 KB | 导出 `PptxSlideCanvas`：PPTX 解析/渲染辅助 + 幻灯片舞台/缩略图/工具栏 |
| `DocxEditableCanvas-BKGg0Orb.js` | 202 KB | 导出 `DocxEditableCanvas`（内含 JSZip / docx-preview）；工具栏 + `.docx-preview-surface` |
| `WordEditor-pfw46tUT.js` | 77.5 KB | 导出 `WordEditor`：自绘 canvas 字处理编辑器（工具栏 + 文本排版引擎） |
| `GistsCanvas-C2b2z92J.js` | 56.3 KB | 导出 Gists 画布主组件：侧栏列表 + 资源浏览器 + 文件编辑/自动保存 |
| `gistsCanvasState-B0J765qU.js` | 842 B | localStorage `gists-canvas-state` 持久化与校验 |
| `officeCanvasTelemetry-BY7xb4GD.js` | 190 B | office canvas 编辑遥测（`canvasType`/`canvasId`/`actionName:'edit'`/`opCount`/`sessionId`/`workspaceId`） |
| `office-BZWoX-Rc.js` | — | 共享模型：`office_excel_read/write`、`office_word_read/validate_preview/write` RPC 与单元格/样式映射 |
| `InvertocatCanvas-DwQJ3rZ9.js` | 128 KB | 默认导出吉祥物画布：Three.js/GLB（`invertocat-DxRBW3af.glb`、`invertocat-wave-DMKmGklN.glb`）3D 引擎 + 小游戏/调试面板 |
| `invertocat-DxRBW3af.glb`、`invertocat-wave-DMKmGklN.glb` | — | 模型资源（不复制，改用 SVG 轻量还原） |

## 2. OfficeCanvas 宿主（`OfficeCanvas-CHt6TaWy.js`）

分类元数据原文：

```js
word: { label: `Word`, extension: `DOCX`, icon }
excel: { label: `Excel`, extension: `XLSX`, icon }
powerpoint: { label: `PowerPoint`, extension: `PPTX`, icon }
```

懒加载文案：`Loading workbook editor…`、`Loading document…`、`Loading presentation…`。
错误/说明文案：
- `Could not open ${label} file` / `Check that the file still exists on disk.`
- `The updated preview could not be loaded. The previous preview is still displayed.`
- `Sorry, this file is too large to display.`
- `The ${label} artifact couldn't be loaded. Details: ${error}`
- `Working copy stored at ${path}. Edits are saved to this copy in the app's session storage; your original file (for example in OneDrive) is not modified.`
- 预览副标题 `Read-only preview. Ask the agent to edit or refresh.`
- 编辑器副标题 `${label} • native editor` / `${label} • working copy · ${path}`
- 按钮 `Open in default app`、`Open in Google`；读屏后缀 `, ${label} ${preview|editor}`
- 无产物：`No artifact loaded.`

DOM 结构与 class（逐字取自 chunk）：

```text
div.relative.h-full.w-full.overflow-hidden.bg-default
  section|div.flex.h-full.min-h-0.flex-col.bg-default  (powerpoint 用 div，其它 section + aria-labelledby)
    header.flex.min-h-12.items-center.justify-between.gap-3.border-b.border-muted.px-4
      div.flex.min-w-0.items-center.gap-2
        img.size-5.shrink-0.object-contain
        div.min-w-0
          h2.truncate.text-title-small.font-semibold.text-default
          p.truncate.text-body-small.text-muted
      [Open in default app]
    p.border-b.border-muted.px-4.py-2.text-body-small.text-danger   (错误条)
    main|div.min-h-0.flex-1[data-selectable=true]
      SpreadsheetCanvas | WordEditor / DocxEditableCanvas | PptxSlideCanvas
```

Word 渲染选择：`officeWordLegacyEditor` 标志开且非只读走 `DocxEditableCanvas`，否则走 `WordEditor`；Excel 只读时隐藏 toolbar/formulaBar/header/footer。Google Workspace 预览有 10s 轮询 `google_workspace_refresh_preview`（本项目未接 Google OAuth，保留只读/工作副本分支）。

## 3. UniverWorkbookCanvas（尾部包装组件）

Props：`{ artifact, artifactVersion, readOnly, suppressLoadingIndicator, onLoadingChange }`。
根 DOM：

```text
div.flex.h-full.min-h-0.flex-col[data-testid=excel-canvas]
  [非只读] div.flex.min-h-10.items-center.justify-between.gap-3.border-b.border-muted.px-3.py-1.5
    div.min-w-0.text-body-small.text-muted[data-testid=excel-canvas-status]
      span.text-danger(bind error) | `Unsaved changes` | `All changes saved`
    div.flex.shrink-0.items-center.gap-2
      [Reload] [primary: Save | Saving… | disabled=!dirty]
  div.relative.min-h-0.flex-1
    div.absolute.inset-0[data-testid=excel-canvas-grid]
    div.absolute.inset-0.flex.items-center.justify-center.bg-default/80  (Loading workbook)
    div.absolute.inset-0.flex.items-center.justify-center.bg-default.p-6.text-center.text-muted (错误)
```

关键文案：`Unsaved changes`、`All changes saved`、`Saving…`、`Save`、`Reload`、`Loading workbook`、`The workbook couldn't be loaded. Details: …`、`The workbook couldn't be saved.`、`The chart couldn't be moved.`、`This file changed outside the editor. Reload to get the latest version before saving again.`、`These edits aren't supported yet and were not saved: …`、`Saved cell changes. …`、`Saved cell changes.`
只读时 `header/toolbar/formulaBar/contextMenu` 关闭、`footer.menus=false`。
Univer 行数上限 1,048,576、列上限 16,384、最少 26 行 100 行状态条。

## 4. PptxSlideCanvas

Props：`{ artifact, artifactVersion, contentBase64, readOnly, suppressLoadingIndicator, onLoadingChange }`。
根：

```text
section.flex.h-full.min-h-0.bg-default.outline-none.focus-visible:outline-2.focus-visible:-outline-offset-2.focus-visible:outline-focus-default
  [data-testid=pptx-canvas][aria-label=Slide preview|Slide editor]
  nav.flex.w-44.shrink-0.flex-col.gap-2.overflow-y-auto.border-r.border-muted.bg-muted.p-2[aria-label=Slides]
    button[data-slide-index][aria-current]
  div.flex.min-h-0.min-w-0.flex-1.flex-col
    [非只读] 工具栏 div.flex.min-h-10.flex-wrap.items-center.gap-1.border-b.border-muted.bg-default.px-3.py-1.5
    div.flex.min-h-0.flex-1.items-center.justify-center.overflow-auto.bg-muted.p-6
      div.relative.max-h-full.w-full.max-w-5xl.overflow-hidden.rounded-large.border.border-muted.bg-default.shadow-small[data-testid=pptx-slide][style.aspectRatio]
    [notes] div.max-h-40.shrink-0.overflow-y-auto.border-t.border-muted.bg-default.px-6.py-3
      h3.mb-1.text-body-small.font-semibold.text-muted `Speaker notes`
      p.whitespace-pre-wrap.text-body-small.text-default
    footer.flex.shrink-0.items-center.justify-between.gap-3.border-t.border-muted.px-4.py-2.text-body-small.text-muted
      span.tabular-nums `Slide N of M`
      Saving… / role=alert 错误 / Undo Redo
```

字符串：`Speaker notes`、`Slide preview`、`Slide editor`、`This presentation has no slides.`、`Rendering presentation`、`Saving edit`、`Saving…`、`Slide `、` of `、`Undo`、`Redo`、`Shape text editor`、`Slide N`。
编辑操作与快捷键：形状选择/多选、拖动、8 向缩放手柄（nw/n/ne/e/se/s/sw/w）、文字形状双击编辑（textarea 覆盖）、Delete/Backspace 删除、方向键微调（Shift 步长更大）、Ctrl/Cmd+Z/Shift+Z/Y 撤销重做、B/I/U 切换粗体/斜体/下划线、Ctrl+D 复制、Ctrl+C/X/V 复制粘贴、`Bring to front`、`Bring forward`、`Send backward`、`Send to back`、`Align shapes left/center/right`、分布对齐、旋转吸附（0.1° 阈值）、虚线/字体/字号下拉（Calibri Light、Arial、Aptos、Aptos Display、Helvetica、Times New Roman、Georgia、Cambria、Garamond、Verdana、Tahoma、Trebuchet MS、Courier New、Consolas、Franklin Gothic、Segoe UI；行距 1.15/1.5/2.5）。字号步进 `pt`、段落对齐/垂直锚点/项目符号/缩进/间距。

## 5. DocxEditableCanvas 与 WordEditor

`DocxEditableCanvas` 工具栏（逐字 class）：
- `flex min-h-10 items-center justify-between gap-3 border-b border-muted bg-default px-3 py-1.5`
- `flex items-center gap-2 border-b border-muted bg-default px-3 py-1.5`
- `flex items-start gap-3 border-b border-muted bg-default px-3 py-1.5`
- `flex items-end gap-3 border-b border-muted bg-default px-3 py-1.5`
- `flex items-center gap-1.5 border-b border-muted bg-default px-3 py-1.5`
- 错误条 `flex items-center justify-between gap-3 border-b border-danger-emphasis bg-danger-muted px-3 py-1.5 text-body-small text-danger` + `Dismiss`
- 文档区域 `relative min-h-0 flex-1 overflow-auto` > `article.docx-preview-surface.mx-auto.py-6.outline-none` > `div.docx`
- 加载遮罩 `absolute inset-0 flex items-center justify-center bg-default/60`（`Rendering Word document`）
- 错误 `absolute inset-0 flex items-center justify-center p-6 text-center text-danger`
- 按钮 `mt-5 shrink-0 rounded-medium border border-muted px-2 py-1 text-body-small text-default outline-none hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-default`
- 文字按钮 `show-underlines-target shrink-0 hover:underline outline-none ...`

文案：`Insert row above`、`Insert row below`、`Insert column left`、`Insert column right`、`Delete row`、`Delete column`、`Close table rows and columns`、`Table`、`Default header and footer`、`Header`、`Footer`、`Default header text`、`Default footer text`、`Read-only`、`Contains rich content — edit in Word.`、`Apply`、`Close header and footer`、`Paragraph hyperlink`、`Hyperlink URL`、`Remove`、`Close hyperlink editor`。

`WordEditor` Props：`{ file, artifact, readOnly, suppressLoadingIndicator, onLoadingChange }`。
根：`div.flex.h-full.w-full.min-w-0.flex-col[data-testid=word-editor-root]`；读屏 `p.sr-only`（只读 `Read-only document preview.`）；只读时 `textarea.sr-only[aria-label=Document preview text]`；错误 `sticky top-0 z-20 bg-danger-muted px-4 py-2 text-center text-danger text-body-small`；滚动容器 `min-h-0 min-w-0 flex-1 overflow-auto outline-none has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-focus-default[data-testid=word-editor-scroll]`；文档 `relative` 内含 canvas 与 `pointer-events-none absolute top-0 left-0[data-testid=word-editor-caret]`；工具栏 `flex min-h-10 flex-wrap items-center gap-1 border-b border-muted bg-default px-3 py-1.5`。

工具栏文案（逐字）：`Paragraph style`、`Style`、`Normal`、`Title`、`Heading 1/2/3`、`Quote`、字体列表（`Calibri`、`Calibri Light`、`Arial`、`Aptos`、`Cambria`、`Times New Roman`、`Georgia`、`Garamond`、`Verdana`、`Tahoma`、`Trebuchet MS`、`Courier New`）、`Bold`、`Italic`、`Underline`、`Strikethrough`、`Align left`、`Align center`、`Align right`、`Justify`、`Highlight color`、`No color`、`Yellow`、`Bright green`、`Turquoise`、`Pink`、`Blue`、`Red`、`Dark blue`、`Teal`、`Green`、`Violet`、`Dark red`、`Dark yellow`、`Gray 50%`、`Gray 25%`、`Black`、`Character spacing`、`Condensed (−1 pt)`、`Condensed (−0.5 pt)`、`Normal`、`Expanded (0.5 pt)`、`Expanded (1 pt)`、`Expanded (2 pt)`、`Font color`、行距 `0 pt`、`6 pt`、`12 pt`、`18 pt`、`24 pt`、字号步进。
字号下拉/步进数值格式 `${Math.round(e/20*100)/100} pt`，缩进 720 twips 步长，列表 bullet/number、vertAlign baseline/superscript/subscript。

## 6. GistsCanvas

`gistsCanvasState`：localStorage key `gists-canvas-state`，结构 `{ openGist: { id, filename? } | null, accountId, explorerOpen (默认 true), sortOrder: name-asc|name-desc|updated|created (默认 updated) }`，`version: 0`。

画布布局：

```text
div.flex.h-full.min-h-0.bg-default.text-default
  aside[aria-label=Gists list].flex.min-h-0.shrink-0.flex-col.border-r.border-muted  (hidden=!open)
    div.flex.h-10.shrink-0.items-center.gap-1.px-2  (New gist, Order gists 排序)
    div.min-h-0.flex-1.overflow-y-auto.overscroll-contain.px-2.pb-2
      Loading gists... | 内联错误 + Try again | gist 树列表
  div.flex.min-h-0.min-w-0.flex-1.flex-col
    [empty] 顶部工具条（Gists list 切换）+ `No gists yet` / `No gist open` 空态（New gist）
    [edit/create]
      div.flex.h-10.shrink-0.items-center.justify-between.gap-1.border-b.border-muted.px-2
      div.relative.flex.min-h-0.flex-1
        aside 资源浏览器（目录/文件树）
        div.flex.min-w-0.flex-1.flex-col
          div.flex.h-10.shrink-0.items-center.justify-between.gap-1.border-b.border-muted.px-2
          div.relative.min-h-0.flex-1  textarea
          div.flex.items-center.justify-between.gap-2.border-t.border-danger-muted.px-3.py-2.text-body-small.text-danger (保存错误 + Retry save)
```

排序选项：`Name (A-Z)`、`Name (Z-A)`、`Updated`、`Created`。
主要文案：`Gists list`、`Hide gists`、`Show gists`、`New gist`、`New file`、`Gist`、`Gist description`、`Public`、`Secret`、`Visibility: …`、`Untitled`、`untitled.txt`、`Filename including extension`、`Start writing...`、`Contents of ${filename}`、`Saving...`、`Not saved`、`Edited`、`Saved`、`Autosave paused`、`Couldn't copy`、`Copy to clipboard failed. Try again.`、`Copy contents`、`Copy gist link`、`Link copied`、`The gist link is on your clipboard.`、`Rename file`、`Attach to prompt`、`Attach gist to prompt`、`Edit description`、`File and gist actions`、`Open gist`、`Open on GitHub`、`Open gist on GitHub`、`Delete gist`、`Delete gist...`、`Delete file`、`Delete file...`、`Delete folder`、`Delete folder...`、`Retry save`、`Creating...`、`Gist deleted`、`Gist reloaded from GitHub.`、`Gist changed on GitHub`、`"${file}" changed while you were editing. Autosave is paused.`、`Reload`、`Keep mine`、`Last updated`、`Loading gist...`、`Gist not found`、`Gist unavailable`、`Try again`、`Close`、`This file is too large to edit here, so it's read-only.`、`Empty files can't be saved to GitHub. Add content or delete this file.`、`Empty files can't be saved to GitHub. Add content to save this gist.`、`A gist needs at least one file. Delete the gist instead.`、`This file is no longer in the gist.`、`No gists yet`、`Create a gist to share a snippet, note, or file.`、`No gist open`、`Choose a gist from the list, or start a new one.`、`Edits autosave to GitHub as new revisions of this ${public|secret} gist.`、` files in this gist`、`, showing ${filename}`。
删除确认原文：
- `Delete folder?` / `Delete file?` / `Delete gist?`（按钮 `Cancel` / `Delete folder` / `Delete file` / `Delete gist`）
- `Folder "${folderPath}" and all ${fileCount} files inside it, including subfolders, will be deleted from gist "${gistName}". The other files will be kept.`
- `"${filename}" will be deleted from gist "${gistName}". The other files will be kept.`
- `Gist "${gistName}"${fileCount > 1 ? ` and its ${fileCount} files` : ''} will be permanently deleted from GitHub.`
自动保存防抖 1200ms（`Pt = 1200`），文件树由 `/` 分隔构建（`At`），重命名冲突校验（`yt`/`xt`），Markdown 识别 `/\.(md|markdown|mdx)$/i`。
RPC：`gists_list`/`gists_get`/`gists_create`/`gists_update`/`gists_delete`（`shared/src/commands.ts` 已定义 snake_case 命令名）；本项目 `GistsCanvas` 在未接后端时本地运行演示数据。

## 7. InvertocatCanvas

原版默认导出 `rn`：Props `{ celebrating, overImage }`（另读 store `showMonaPanel`），根 `div.relative.h-full.w-full`；3D 场景由 `invertocat-DxRBW3af.glb` 与 `invertocat-wave-DMKmGklN.glb` 驱动，含 `Entrance`、`Idle`、`Standing`、`Walking`、`Released`、`Minigame` 等状态；监听全局输入框打字镜像（`mirror`/`marker`）、指针跟随、键盘（ArrowLeft/Right/Up/Down、Escape、Enter）、小游戏得分（`SCORE`、`BEST`、`New best!`、`Dismiss score card`，localStorage best score）与调试面板（`Head`、`Feet`、`Landing / Jump`、`Jump Particles`、`Minigame`、`Clouds`、`Copy all config values as JSON`）。
原版 HUD 类名：`pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between px-4 py-3`、`flex items-center gap-2 text-caption`、`text-body-small font-mono font-medium tabular-nums`、`text-body-small leading-body-small font-medium uppercase tracking-wider text-muted`、`text-body-small leading-body-small tabular-nums text-muted opacity-60`、`text-title-large font-semibold tabular-nums text-default`、`w-12 text-right font-mono tabular-nums`、`rounded-small bg-white/10 px-1.5 py-0.5`、`flex items-center gap-1.5`、`mt-1 flex flex-col gap-1`、`flex flex-col items-center gap-1.5 rounded-medium border border-muted bg-default px-6 py-4 shadow-small`、`w-28 shrink-0 truncate`、`mt-1 grid gap-x-3 gap-y-0 text-[10px] tabular-nums opacity-70`、`w-full rounded-medium bg-white/10 px-2 py-1 hover:bg-white/20`、`cursor-pointer font-semibold`、`flex shrink-0 border-t border-white/20 px-3 py-2`、`flex shrink-0 items-center justify-between border-b border-white/20 px-3 py-2`。
颜色来自主题解析：`--home-glass-invertocat-backdrop`、`foreground`、`hoverForeground`；暗色模式默认开启。

## 8. 还原决策

1. 不复制第三方库：Univer（6 MB）、JSZip/docx-preview、Three.js/GLB 全部替换为手写轻量实现。
2. 所有组件保持原版 className、DOM 层级、data-testid、aria-label 与英文文案；颜色通过原版 CSS 变量（`--bgColor-*`、`--fgColor-*`、`--borderColor-*`、`--outline-color-focus-default`）设置内联样式，不新增 CSS 文件。
3. 公式引擎手写递归下降解析器，支持 `SUM/AVERAGE/MIN/MAX/COUNT/COUNTA/ABS/ROUND`、A1 引用、`A1:B2` 范围、四则/乘方/括号与循环引用检测。
4. Pptx 使用 SVG 缩略图 + DOM 绝对定位舞台，支持选择/拖动/8 向缩放/文本编辑/层级/对齐/撤销重做。
5. Word 使用 `contentEditable` 段落（`OfficeEditableText` 受控同步避免光标跳动）+ 结构化块模型（段落/表格/页眉页脚）。
6. Invertocat 改为 SVG 吉祥物 + CSS 关键帧（打字、悬停瞳孔跟随、点击/`celebrating` 开心跳跃挥手），保留 `prefers-reduced-motion` 禁用动画。
