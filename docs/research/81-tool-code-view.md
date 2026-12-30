# R81 调研 — 可复用工具代码/差异视图（R8-10）

源切片目录（只读数据）：`github-app-no-soure/files/github-exe-extracted/assets/`。
本文件记录第八轮 R8-10 的原版依据：工具卡片中的代码块与差异行如何做语法高亮、行号、diff 配色、
复制按钮与滚动容器；重建版据此提供共享组件 `ToolCodeView` 与轻量高亮器 `toolHighlight`。

## 1. 来源切片

| 源文件 | 关键位置 | 内容与结论 |
|---|---:|---|
| `code-highlight-CFoHpn_e.js` | 全文（约 9KB，`C` = memo 组件，导出高亮代码元素） | 原版代码渲染组件：props 含 `code / language / size / className`；语言缺省为 `plaintext`；渲染 `<code data-syntax-highlight-pending=…>`，每行包 `<span data-code-line>`，行间以 `\n` 连接；token 由 worker 高亮返回 `{content, color, fontStyle, ...}`，颜色为主题色值（内联样式），不是 hljs 类名 |
| `shikiTheme-Cf4OJCvz.js` | `u`（高亮 hook）、`p`（`highlight_code` 请求）、`f`/`O`（`syntax.worker`） | 高亮走 `syntax.worker` 的 `highlight_code` 消息，token 颜色经 `ne()` 统一为字符串；主题由 `useColorMode` 决定（`palette-dark` / `palette-light`）；流式代码有 40ms 合并节流（`syntaxStreamCoalesce`） |
| `github-theme.part1.css` + `app-base.part1.css` | `--syntax-color-*`（约第 655–673 行 / 742–760 行） | 原版语法 token 的语义色变量：`--syntax-color-{comment,keyword,string,constant,entity,tag,variable,regexp,invalid,default,diff-hunk,diff-*}`，由 Primer prettylights 变量映射；深色/浅色主题随 `[data-theme-source=github]` 切换 |
| `diffRenderShared-CM_26_rf.js` | `d(e,t)`（导出 `s` = diff 样式映射） | 原版 diff 行的 class 契约：sign `+` → `text-diffBlob-addSign`，`-` → `text-diffBlob-delSign`，否则 `text-muted`；lineClass `+` → `bg-diffBlob-addLine`，`-` → `bg-diffBlob-delLine`，否则 `bg-default`；lineNumberClass `+` → `text-diffBlob-addSign`，`-` → `text-diffBlob-delSign`，否则 `text-diffBlob-lineNum`；accentBarClass `+` → `bg-diffBlob-additionNum`，`-` → `bg-diffBlob-deletionNum`；行文本容器 `h-full min-w-max flex-1 whitespace-pre text-default leading-[20px]`，行号列 `w-10`（40px 级）右对齐、sign 列 `w-4` 居中 |
| `diff-surface.css` | `.diff-row`、`.diff-cell-*`、`.diff-row-add/del/ctx/hunk` | 原版 diff 布局：`.diff-row` 为 grid，列 `var(--diff-gutter-old,48px) var(--diff-gutter-new,48px) var(--diff-gutter-sign,24px) minmax(0,1fr)`，`font-size: 12px; line-height: 20px; font-variant-numeric: tabular-nums; white-space: pre`；`.diff-cell-old/.diff-cell-new` 用 `--text-color-diffBlob-lineNum` 与 `--background-color-diffBlob-normalNum`；`.diff-row-add` 背景 `--background-color-diffBlob-addLine`、左侧 3px 条 `--background-color-diffBlob-additionNum`、sign/行号 `--text-color-diffBlob-addSign`；`.diff-row-del` 对称；`.diff-row-hunk` 背景 `--background-color-diffBlob-hunkLine`、文字 `--text-color-muted`、`.diff-cell-hunk` 跨全列 `padding: 0 8px` |
| `DiffViewer-DRsaPty8.js` / `DiffSurfaceV4-CsyEUOfd.js` | 渲染入口 | 差异表面直接消费上述 `.diff-row` 系列 class 与 `diffRenderShared` 的 class 映射，行高 20px、字号 12px，代码文本区可横向滚动 |
| `useConversationTaskOpener-Bff7rtj7.js` | 工具卡片区 | 工具卡片内联代码/差异沿用同样 token：`bg-diffBlob-addLine` / `bg-diffBlob-delLine` / `text-diffBlob-addSign` / `text-diffBlob-delSign`，行容器 `flex ... font-mono text-[12px] leading-[20px]` |
| `InlineCopyable-CCvAShN7.js` | 全文（约 1.6KB） | 复制按钮契约：`<button type="button" aria-label={label}>`，复制成功时右侧切换勾选图标并 `text-success`，失败 toast `Copy failed`；按钮 class 含 `focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default` |
| `frontend/src/styles/original/app-base.part2/3/4/8.css` | 滚动条与工具类 | 原版滚动条工具类：`[scrollbar-width:thin]`、`[scrollbar-color:var(--app-scrollbar-thumb-color)_transparent]`、`[&::-webkit-scrollbar]:w-1.5/h-1.5`、thumb `rounded-full` + `bg-[var(--app-scrollbar-thumb-color)]` + hover `var(--app-scrollbar-thumb-hover-color)`；`app-base.part8.css` 另有全局 `html:not([data-platform=macos]) ::-webkit-scrollbar` 兜底 |
| `frontend/src/features/viewers/viewers.css` | 第 110–150 行（重建版已有约定） | 重建版查看器已用 `tok-{plain,punctuation,comment,string,number,keyword,type,function,tag,property,operator}` 类映射到 `--syntax-color-*`；本组件复用同一 token 命名并补充内联颜色变量以便在未加载 `viewers.css` 的对话区也生效 |

## 2. 原版行为要点

1. **语法高亮**：原版不是 hljs/Prism class，而是 Shiki 风格 token 数组 + 主题色；语义色收敛在 `--syntax-color-*` 变量。
   重建版不新增依赖，使用轻量 tokenizer 输出 `{type, text}`，颜色引用同一组原版变量。
2. **行号**：原版 diff 使用双行号列（old/new，48px）+ sign 列（24px）+ 文本列；代码块行号在左侧、右对齐、不可选中、固定宽度。
3. **diff 行**：四类行 `add / del / context / hunk`；add/del 行有整行背景、左侧 3px 强调条、sign `+`/`-` 与对应前景色；hunk 行跨全列、背景 `--background-color-diffBlob-hunkLine`。
4. **流式追加**：原版流式代码按 40ms 合并后重排；重建版用逐行 key=index 渲染，新追加行做一次 opacity/translateY 过渡（尊重 `prefers-reduced-motion`）。
5. **复制**：按钮带 `aria-label`、成功态切换为 `Copied` 文案与勾选图标，约 1.5s 后复原。
6. **滚动**：代码/diff 区域有最大高度与横向滚动，滚动条走原版 `--app-scrollbar-thumb-color` 细滚动条样式。

## 3. 重建实现映射

| 需求 | 实现 |
|---|---|
| 语法高亮 | `frontend/src/features/conversation/toolHighlight.ts`：`tokenizeCode(code, language)` 输出 `Array<{type, text}>`；`tokenClassName` / `tokenColorVar` 映射到 `tok-*` class 与 `--syntax-color-*` 变量 |
| 渲染组件 | `frontend/src/features/conversation/ToolCodeView.tsx`：导出 `DiffLine`、`ToolCodeViewProps`、`ToolCodeView`（含默认导出） |
| 行号 | 代码模式 `showLineNumbers` + `startLine`，行号列复用 `.diff-cell-old`（背景 `normalNum`、`lineNum` 前景、`select-none`）并 sticky 固定左侧 |
| diff 行 | 直接使用 `diff-surface.css` 的 `.diff-row` / `.diff-row-add|del|ctx|hunk` / `.diff-cell-old|new|sign|text|hunk` 与 `text-diffBlob-addSign/delSign`，与原版 DOM 一致 |
| 复制按钮 | `useClipboard()` + `aria-label`/`title`（`Copy code` / `Copied`），可见文案 `Copy` / `Copied`，成功后调用 `onCopy` |
| 滚动 | `maxHeightClassName`（默认 `max-h-72`）+ 原版滚动条工具类 |
| 流式 | `streaming` 时新行 `opacity 0→1`、`translateY(2px)→none` 150ms 过渡；根节点输出 `data-streaming="true"` |

### 与原版的取舍

- 原版高亮在 Web Worker 里跑 Shiki 语法；重建版按“不新增依赖、轻量自实现”的约束改为同步 tokenizer，语言覆盖：
  `html/xml`、`powershell/ps1`、`bash/sh/shell`、`json`、`ts/tsx/js/jsx`、`css`、`markdown`、`diff/patch`，其余回退 `plaintext` 单 token。
- 原版 token 颜色来自 Shiki 主题并内联为 hex；重建版内联 `var(--syntax-color-*)`，主题切换时自动跟随，不写死颜色。
- 原版 diff 行号为双列固定 48px；重建版沿用同一 grid 变量与 class，行号缺省为空串。
- 原版复制按钮由 tooltip 包裹且 hover 才显示；重建版按钮常驻工具栏，便于键盘与移动端访问。
