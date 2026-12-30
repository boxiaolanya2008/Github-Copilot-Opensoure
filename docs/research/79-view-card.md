# R79 调研 — View 文件卡片（R8-08）

源切片目录（只读数据）：`github-app-no-soure/files/github-exe-extracted/assets/`。
本文件记录第八轮 R8-08 的原版依据：原版 `view`/`read` 工具卡片的头行、文件路径头、行号与语法高亮代码区、
复制操作、18 行 / 1200 字符截断与 Show more、底部 Started / Duration / Output 元信息。

## 1. 来源切片

| 源文件 | 关键位置 | 内容与结论 |
|---|---:|---|
| `useWebSocketTransport-B_zITPWP.js` | 约 226.7KB（`Ive` / `Rve`） | `var Ive={maxChars:1200,maxLines:18}`；`Rve(e,t=Ive)` 先按 `\n` 截到 18 行，再截到 1200 字符，返回 `{text,isClamped}`，两处任一截断即 `isClamped=true` |
| `useConversationTaskOpener-Bff7rtj7.js` | 约 49KB–52KB（`qie` / `JD` / `UD`） | 底部元信息 `qie` 生成条目：`Started`（`Ng(startedAt)` 完整时间戳）、`Duration`（`Mie(completed-started)`）、`Output`（`US(new TextEncoder().encode(output).length)` 字节大小）；`UD` 渲染为 `dl[data-testid="tool-call-meta"]`，`flex flex-wrap gap-x-4 gap-y-1 border-t border-muted px-3 py-2 text-body-small text-muted`，条目为 `dt`（muted）+ `dd`（default） |
| `useConversationTaskOpener-Bff7rtj7.js` | 约 64KB–66KB（`k2` View 卡片体） | 结构：header `OT({filename, rangeLabel, onClick, isDir})` → 内容 `eC`（代码查看器，传 `maxLines: rangeLabel ? undefined : maxLines`、`fileStartLine`、`viewerMode:'file'`、`truncationStyle:'link'`）→ 截断提示 `x2`（`data-testid="view-truncation-notice"`，`border-t border-muted px-3 py-2 text-body-small text-muted`）→ footer `JD`；外壳 `_T` 传 `headerLayout:'inline'`、`renderContentActionsInHeader:true`、`showRawButton:false`，即复制操作在头部 |
| `useConversationTaskOpener-Bff7rtj7.js` | 约 850KB–854KB（`Qce` / `D2`） | `Qce` 为 View 卡片根：`data-testid="view-tool-call"`、`data-a11y-chat-announcement="file-read"`；头行头图标 `ZD`（`view` 为文件时用文件图标，目录用文件夹图标，失败用 `text-danger` 错误图标）；头行文案 `View ` + `Fz({title: fullPath, children: filename})`（显示文件名，tooltip 为全路径）；`D2` 计算 `rangeStart = view_range[0] ?? 1`、`rangeLabel = start-end`/`start-(start+n-1)`/`start`，`useCodeViewer = hasContent && !isError && !isDir`；空态文案 `Loading…` / `No error details` / `No content` |
| `useConversationTaskOpener-Bff7rtj7.js` | 约 853KB（`k2` 的 `y` 选择） | `y = useCodeViewer ? normalizedContent : content`；`useCodeViewer` 时内容渲染器为 `eC`，否则退回普通文本 |
| `code-highlight-CFoHpn_e.js` | 全文 | 代码高亮以 `<code>` 包裹行级 `<span data-code-line>`，每行拆为带 `style` 的 token（`color` / `backgroundColor` / `fontWeight` / `fontStyle`）；颜色取自 `shikiTheme-Cf4OJCvz.js` 的主题 token |
| `frontend/src/styles/original/app-base.part1.css` | 第 655–666 行 | 重建版沿用原版语法颜色变量：`--syntax-color-keyword`（红）、`--syntax-color-string`（青）、`--syntax-color-constant`（蓝）、`--syntax-color-entity`（紫）、`--syntax-color-tag`（绿）、`--syntax-color-variable`（黄）、`--syntax-color-comment`（灰） |
| `frontend/src/features/viewers/highlight.ts` / `viewers.css` | 全文 | 重建版既有轻量词法高亮器 `tokenizeLines(content, language)` 与 `.tok-*` 颜色类（映射到 `--syntax-color-*`），`detectFileLanguage(path)` 在 `@shared/domain/files` |
| `frontend/src/features/conversation/useClipboard.ts` | 全文 | 重建版既有剪贴板 hook：`navigator.clipboard.writeText` + `execCommand('copy')` 兜底，`copied` 1.5s 后复位 |

## 2. 旧版问题

1. 头行与卡片头只显示文件名（basename），文件路径未以等宽字体完整呈现，路径过长时只能靠 tooltip
   看到一部分（tooltip 为原始路径，但正文没有路径层级）。
2. 代码区只输出纯文本行，没有语法高亮（原版走 `code-highlight`，HTML/JSON/CSS 等有 token 颜色）。
3. 没有复制按钮（原版 `renderContentActionsInHeader:true` 在头部渲染内容操作）。
4. 底部元信息多了 `Lines` / `Files` 条目且采用两列 grid 布局，与原版 `qie`（仅 Started / Duration / Output）
   和 `UD`（`flex flex-wrap` 的 `dt`+`dd` 行内排布）不一致。
5. 代码区在未截断时不限高（`h-auto overflow-auto`），长文件会撑满时间线；原版内容区固定可视高度滚动。

## 3. 新版改动

只改 `frontend/src/features/conversation/ViewTool.tsx`（`ReadFileTool.tsx` 为别名再导出，保持不变）。

| 改动 | 说明 |
|---|---|
| 头行图标 | 文件卡片头行图标改为 `CodeFileIcon`（`<>` 轮廓）并着色 `text-attention`（黄色，对应原版文件图标高亮）；目录仍为 `FolderIcon`，失败为 `ErrorIcon text-danger`；`View {basename}` 文本与 `title={displayPath}` 保持不变 |
| 卡片头（路径头） | 头行按钮内改为等宽字体（`font-mono`）完整路径 + `:{range}`，`title` 为全路径；`HeaderIcon` 使用同款彩色 `<>` 图标；点击仍派发 `conversation:file-open` |
| 复制按钮 | 卡片头右侧新增 `data-testid="view-copy-button"`（`ml-auto`，`aria-label`/`title` 为 Copy file contents / Copied），复用 `useClipboard`；复制完整内容（文件为标准化全文、目录为条目列表），成功后切为 `CheckIcon` |
| 语法高亮 | 复用 `tokenizeLines` + `detectFileLanguage`，每行 token 渲染为 `<span className="tok-{type}">`，颜色走原版 `--syntax-color-*` 变量（`.tok-comment/string/keyword/number/type/function/tag/property/operator`）；引入 `../viewers/viewers.css`；无路径或无 token 时回退纯文本 |
| 行号列 | `data-line-number` 列改为按最大行号位数计算的 `ch` 宽度（`style={{width: gutterWidth}}`）+ `tabular-nums` + `shrink-0`，与 `font-mono` 代码列在等宽字体下对齐；起始行仍为 `view_range[0] ?? 1` |
| 可视高度 | 代码区固定 `max-h-80 overflow-auto`（滚动），保留 18 行 / 1200 字符截断与 `Show more` / `Show less`，高亮与行内容按同一 `displayedText` 计算避免截断错位 |
| 底部元信息 | 删除 `Lines` / `Files` 条目；保留 `Started` / `Duration` / `Output`（字节大小），布局对齐原版 `UD`：`dl[data-testid="tool-call-meta"]` 改为 `flex flex-wrap gap-x-4 gap-y-1 border-t border-muted px-3 py-2 text-body-small`，每条 `dt` muted + `dd` default |

### 未合并依赖的本地等效

- `features/conversation/ToolCodeView` 在当前分支不存在（并行成员尚未合入），按要求不创建它，高亮逻辑在本文件内以
  `CodeLine` 组件本地实现，数据来源为既有的 `viewers/highlight.ts`；后续 `ToolCodeView` 合入后可替换为对其导入。
- `ToolCardShell` 当前无 footer 插槽（仅有 children 卡片体），底部元信息仍按原版 `UD` 结构在卡片内本地渲染，
  样式与 `ToolCardShell` 的 `border-t border-muted` 卡片体一致；`ToolCardShell` 新增 footer API 后可迁入。

### 保留的测试契约

- `data-testid="view-tool-call"`、`data-a11y-chat-announcement="file-read"`、`data-status`、`data-disclosure-row-button`、
  `aria-expanded`、`data-testid="view-truncation-notice"`、`data-testid="tool-call-output"`、`data-testid="tool-call-error"`、
  `data-testid="directory-listing"`、`data-testid="tool-call-meta"`、`data-line-number` 全部保留。
- 不输出 `Show input` / `data-testid="tool-call-input"` / 原始 JSON 参数块（`tests/r6-tool-cards-clean.test.ts`）。
- `VIEW_TOOLS` / `LISTING_TOOLS` / `parseListingEntries` / `FolderIcon` 导出不变；`ReadFileTool.tsx` 仍再导出 `VIEW_TOOLS`、`LISTING_TOOLS`、`ViewTool as ReadFileTool`、`READ_FILE_TOOLS`。

### 与原版的取舍

- 原版高亮走 shiki（`shikiTheme` + `memo(64)` 缓存），重建版不引入 shiki 依赖，用已有轻量 tokenizer，token 类别到颜色映射
  对齐 `--syntax-color-*`，对 HTML/JS/TS/CSS/JSON 等常见语言提供同类颜色，但不是逐 token 的 shiki 主题。
- 原版 `US`/`Mie` 的精确格式（字节单位、时长小数）按重建版既有 `formatBytes` / 秒数格式实现，标签文案一致。
- 原版截断通过 `eC` 的 `truncationStyle:'link'` 渲染 Show more；重建版沿用当前按钮文案 `Show more` / `Show less`。

## 4. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`：通过。
- `npx vitest run tests/conversation-tools.test.ts tests/conversation-components.test.ts tests/r6-tool-cards-clean.test.ts`：3 文件、49 通过、17 跳过（跳过项为本分支尚未合入的模块守卫）。
