# R03 原版设计系统调研（CSS / 字体 / 图标 / 主题）

来源切片：`github-app-no-soure/files/github-exe-extracted/assets/*.css`（22 个）、`first-paint-theme.js|css`、
`firstPaintTheme-DCN5lDeJ.js`、`firstPaintThemeSync-B4gq1ivk.js`、`useColorMode-DnWLmBiW.js`、`themeColorResolver-BoguscR3.js`、
`ThemeColorSwatches-Cp6p3Leq.js`、`ThemeModeControl-BrayM4wY.js`、`featureFlagStore-Bfx7NE1N.js`（`data-visual-refresh`）、
`icons-BkU4bVZY.js`、`index.html`，以及 `assets/` 下字体/图片/图标目录。所有结论来自扫描脚本与无头 Edge CDP 实测，未改写任何原版样式值。

## 1. 原版 CSS 清单与加载顺序

22 个 CSS 共 1,114,529 字节（不含 `index.css` 入口）。当前 `frontend/src/styles/original/` 为逐字副本，30 个文件已全部
按领域重命名（T02，无内容改动；旧哈希名仅作对照列在此表与 `frontend/src/styles/README.md`、`docs/CSS-REWRITE.md` 中）；
`frontend/src/styles/original/index.css` 的 `@import` 顺序与原始构建一致：

- 原始入口 `index-B8EZvXZE.js` 的 `__vite__mapDeps` 中 `App-qt0aIhk0.css`（现 `app-base.part1..8.css`）在
  `main-DsiH8pLb.css`（现 `github-theme.part1..2.css`）之前；
- 桌面端 DOM 实测 `<link rel="stylesheet">` 顺序：`App-qt0aIhk0.css` → `main-DsiH8pLb.css` → `button-group` → `katex` →
  `run` → `useWorkspaceRemoteHostPresentation` → `composer-extras` → `composer` → `voiceIntroScript` → `YearInReviewSnow` →
  `comments-plugin` → `App-DVxaXLQC` → `DiffViewer` → `StartupPermissionPrompt` → `ActivityTicker` → `sidebar-section` →
  `MarkdownFileEditor` → `DiffSurfaceV4` → `useConversationTaskOpener`（其余 3 个懒加载表 `vendor-terminal`、`UniverWorkbookCanvas`、
  `launch` 放在其后）。

| # | 现行文件 | 原版哈希名 | 大小 | 作用 |
|---:|---|---|---:|---|
| 1 | `app-base.part1..8.css` | `App-qt0aIhk0.css` | 828,309 B | Tailwind v4 工具类全集（1653 个类选择器）、`@layer theme` 应用令牌（1124 个自定义属性名）、`@layer primer-css` 6 套 Primer 主题、`@font-face`（Monaspace Neon / Mona Sans / KaTeX）、动画关键帧 |
| 2 | `github-theme.part1..2.css` | `main-DsiH8pLb.css` | 95,522 B | 无 `@layer` 的 `[data-theme-source=github]` 语义令牌映射（463 条），`[data-visual-refresh][data-color-mode=…]` 基础灰阶/阴影覆盖，markdown/prose 覆盖 |
| 3 | `button-group.css` | `button-group-DiUIKMiU.css` | 1,030 B | ButtonGroup CSS Module（`_track_corq5_1` 等） |
| 4 | `katex.css` | `katex-B-Q3nfDX.css` | 29,736 B | KaTeX 排版与 `@font-face`（20 条） |
| 5 | `run.css` | `run-CoxA8VCs.css` | 5,848 B | 工作流运行指示器 CSS Module |
| 6 | `workspace-remote-host.css` | `useWorkspaceRemoteHostPresentation-BkcnZlNn.css` | 601 B | 远端主机状态点模块 |
| 7 | `composer-extras.css` | `composer-extras-C8inzfFZ.css` | 17,872 B | Composer markdown / source-line 模块 |
| 8 | `composer.css` | `composer-CoBxeWEg.css` | 1,135 B | Composer 外框模块 |
| 9 | `voice-intro.css` | `voiceIntroScript-QKHT4vGL.css` | 8,193 B | 语音引导玻璃/标注样式 |
| 10 | `year-in-review-snow.css` | `YearInReviewSnow-Cp-6J0zf.css` | 996 B | 年度回顾雪花动画 |
| 11 | `comments-plugin.css` | `comments-plugin-yirAY_9P.css` | 585 B | 评论编辑器插件 |
| 12 | `app-sidebar.css` | `App-DVxaXLQC.css` | 7,596 B | 壳层属性选择器样式（`[data-sidebar-row]`、批量选择、窗口 Chrome） |
| 13 | `diff-viewer.css` | `DiffViewer-B4azO_hV.css` | 1,109 B | Diff 查看器壳 |
| 14 | `startup-permission-prompt.css` | `StartupPermissionPrompt-t9wv_ozH.css` | 677 B | 启动权限提示 / coordinator 事件排版 |
| 15 | `activity-ticker.css` | `ActivityTicker-DW8PNh-p.css` | 1,506 B | 活动 ticker 行 / 卡片模块 |
| 16 | `sidebar-section.css` | `sidebar-section-C-jXQqG8.css` | 108 B | 侧栏 section 富文本微调 |
| 17 | `markdown-file-editor.css` | `MarkdownFileEditor-BzVRpXFy.css` | 1,341 B | Markdown 编辑器布局模块 |
| 18 | `diff-surface.css` | `DiffSurfaceV4-BGsAOV3i.css` | 14,747 B | Diff 面板 v4 |
| 19 | `conversation-task-opener.css` | `useConversationTaskOpener-Fs_o9AXK.css` | 1,461 B | 对话任务打开条模块 |
| 20 | `vendor-terminal.css` | `vendor-terminal-DkTCHfhq.css` | 4,623 B | xterm.js 第三方样式（`.xterm*`） |
| 21 | `univer-workbook-canvas.css` | `UniverWorkbookCanvas-CloOBRRW.css` | 85,189 B | Univer 表格画布 |
| 22 | `launch.css` | `launch-DhkZbs-q.css` | 6,345 B | Launch / onboarding 消息块模块 |

注：`frontend/public/assets/*.css` 仍是原版未拆分的静态副本（保留旧哈希文件名，不被应用加载）。

## 2. `url(...)` 资源审计

扫描脚本对 22 个 CSS 中全部 `url(...)` 去重（忽略 `data:`），得到 **80 个不同 URL**：

| 类型 | 数量 | 说明 |
|---|---:|---|
| `.woff2` | 30 | Monaspace Neon latin/full、Mona Sans、KaTeX |
| `.woff` | 26 | 同上备用格式 |
| `.ttf` | 20 | KaTeX |
| `.svg` | 4 | `/canvas-icons/excel.svg`、`powerpoint.svg`、`word.svg`、`/assets/corner-down-left-CYSq4_Gy.svg` |

逐项核对 `frontend/public/` 后：**缺失 0 个**（T07 复扫 30 个样式表文件仍为 80/80，0 缺失）。
`frontend/public/assets/` 共 117 个文件 = 22 CSS + 76 字体（`ls | grep -E 'woff2?|ttf|otf'`；与源 `assets/` 差集为空）+ 19 图片/SVG
（`128x128-*.png`、`agent-*.svg`、`cloud*.svg`、`codespaces-*.svg`、`corner-down-left-*.svg`、`custom-sidebar-sections-*.png`、
`invitation-*.jpg`、`mona-cooking.*`、`overview-artwork-*.png`）。CSS 中字体 URL 全部为绝对路径 `/assets/<原文件名>`，
与 `public/assets` 一致；3 个 canvas 图标 URL 为 `/canvas-icons/*.svg`。重命名 CSS 不改 `url(...)` 文本，故上述审计在改名后不变。

T07 追加审计（2026-12-29）：

- `frontend/index.html` 只引用 `/favicon.png`、`/first-paint-theme.js`、`/first-paint-theme.css`、`/src/main.tsx`，全部存在；
  原版构建的 `<link rel="modulepreload" href="/assets/*.js">` 与 `meta copilot-router-preload` 已被清除，不再产生 404 预加载。
- `frontend/public/first-paint-theme.js|css` 与 bundle 原文件规范化行尾（LF）后 `cmp` 完全一致（此前仅 CRLF 差异，已统一为 LF）。
- `frontend/src/assets/publicAssets.ts` 引用的 162 个 URL（9 个图标目录 + favicon + 首屏主题资源）经 Node 实际导入执行校验：
  0 缺失。
- `frontend/src` 中手写的 `/assets/...` 引用复核出 3 处 404 来源（均不在 S03 文件所有权内，已在看板告知对应成员）：
  `features/office/OfficeCanvasHost.tsx` 的 `word/excel/powerpoint.svg` 应为 `/canvas-icons/*.svg`；
  `features/onboarding/HolographicMona.tsx` 的 `/assets/mona.png` 在 bundle 与 `frontend/public/` 均不存在；
  `features/onboarding/OnboardingWaveCanvas.tsx` 的 `/assets/invertocat-wave-DMKmGklN.glb` 原先缺失，已从 bundle 复制到
  `frontend/public/assets/` 补齐（801,476 B）。

## 3. 字体清单

CSS 中共 31 条 `@font-face`：

| 字体族 | 规则数 | 文件 |
|---|---:|---|
| `Monaspace Neon`（latin 子集） | 5 | `monaspace-neon-latin-{400-normal,400-italic,500-normal,600-normal,700-normal}-*.woff2/.woff` |
| `Monaspace Neon`（完整） | 5 | `MonaspaceNeon-{Regular,Italic,Medium,SemiBold,Bold}-*.woff2` |
| `Mona Sans` | 1 | `mona-sans-latin-500-normal-*.woff2/.woff`（真正被 `--font-sans-display` 使用；注意 `--font-sans` 本身是系统字体栈） |
| `KaTeX_*`（AMS/Caligraphic/Fraktur/Main/Math/SansSerif/Script/Size1-4/Typewriter） | 20 | 19 条引用 `/assets/KaTeX_*-*.{woff2,woff,ttf}`；`KaTeX_Size3` 为内嵌 data URI |

CSS 变量（两文件一致）：`--font-sans`（系统 UI 栈）、`--font-sans-display`（`"Mona Sans"` 开头）、`--font-mono`
（`"Monaspace Neon"` 开头）、`--font-system`（同 `--font-sans`）。

## 4. 主题机制（属性 → 令牌）

### 4.1 首屏主题

- `frontend/index.html` 同步加载 `/first-paint-theme.js`（parser-blocking）与 `/first-paint-theme.css`。
- `first-paint-theme.js` 读取 `localStorage["copilot.first-paint-theme.v2"]` 快照（校验 `themeName`、`mode`、`appearance.source`、
  `backgrounds`），在首帧前设置 `html.style.colorScheme`、`html[data-theme-tone]`，若快照 `backgrounds[tone]` 为 `#rrggbb` 则设置
  `--first-paint-background`。
- `first-paint-theme.css` 让 `html`/`body`/`#root` 撑满 100%，背景使用 `var(--first-paint-background, Canvas)`，并定义
  `.startup-loader`（全屏居中、`--background-color-default` 背景）、`.startup-loader-mark` 呼吸动画（reduced-motion 关闭）。
- 模块启动后 `firstPaintTheme-*.js` 的 `d()` / `firstPaintThemeSync-*.js` 用解析后的实际背景色回写快照
  （`applyToneAttributes(tone, variant)` 设置 `data-theme-source=github`、`data-high-contrast`、`data-color-mode`、
  `data-{tone}-theme`、删除另一侧 theme 属性、`data-theme-tone`、移除 `data-visual-mode`、`style.colorScheme`）。

### 4.2 运行时属性

| 属性 | 值 | 来源 |
|---|---|---|
| `data-theme-source` | `github` \| `external` | `useColorMode-*.js` `C()`、`firstPaintTheme` |
| `data-theme-tone` | `light` \| `dark` | `first-paint-theme.js`、`useColorMode` |
| `data-color-mode` | `light` \| `dark` | `useColorMode`（仅 github 源） |
| `data-light-theme` / `data-dark-theme` | 仅当前 tone 一侧存在：`light`、`dark`、`dark_dimmed`、`light_high_contrast`、`dark_high_contrast`、`dark_dimmed_high_contrast` | `useColorMode` |
| `data-high-contrast` | 布尔属性 | `useColorMode`（variant 以 `_high_contrast` 结尾） |
| `data-color-vision-profile` | `protanopia`/`deuteranopia`/`tritanopia`/`legacy` | `useColorMode` |
| `data-visual-refresh` | 布尔属性，GitHub 源且为 `light`/`dark`/`dark_dimmed` 时存在 | `featureFlagStore-*.js`（`data-light-theme=light` / `data-dark-theme=dark|dark_dimmed` 才 toggle） |
| `data-visual-mode` | 仅 external 源、非 default 时设置 | `useColorMode` |

### 4.3 令牌解析链（关键发现）

1. `App-qt0aIhk0.css` 的 6 套 `@layer primer-css` 主题块定义 Primer 令牌：
   `[data-color-mode=light][data-light-theme=light]`、`[data-color-mode=dark][data-dark-theme=dark]`、
   `[data-color-mode=dark][data-dark-theme=dark_dimmed]`、`light/light_high_contrast`、`dark/dark_high_contrast`、
   `dark/dark_dimmed_high_contrast`。它们定义 `--base-color-*`、`--base-display-color-*`、`--bgColor-*`、`--fgColor-*`、
   `--borderColor-*`、`--control-*`、`--button-*`、`--label-*`、`--data-*`、`--diffBlob-*`、`--prettylights-syntax-*`、
   `--shadow-*`、`--overlay-backdrop-bgColor` 等。
2. `main-DsiH8pLb.css` 的无 `@layer` 块 `[data-visual-refresh][data-color-mode=light|dark][data-light|dark-theme=light|dark]`
   覆盖视觉刷新灰阶与阴影（如 light `--base-color-black:#222324`、`--base-color-neutral-1:#f7f8f8`；dark
   `--base-color-black:#030405`、`--base-color-neutral-1:#101112`、`--base-color-neutral-12:#f4f5f7`）。
3. `main-DsiH8pLb.css` 无 layer 的 `[data-theme-source=github]` 一次性把 **463 个应用语义令牌**映射到 Primer 令牌
   （`--text-color-default: var(--fgColor-default)`、`--background-color-default: var(--bgColor-default)`、
   `--border-color-default: color-mix(in srgb, var(--borderColor-default) 60%, transparent)` 等）。
4. `App-qt0aIhk0.css` `@layer theme` 里的 `:root,:host { --background-color-default: var(--n-0); --text-color-default: var(--n-11); … }`
   属于 external/visual-refresh 新令牌体系；其中 `--n-*`、`--b-11-*`、`--r-11-*`、`--true-*`、`--nt-*` 原始值**在整个提取产物中不存在**
   （全量 grep CSS+JS 仅见引用，不见定义；`useColorMode` 的 probe 样式只引用它们）。因为 `@layer theme` 优先级低于无 layer 规则，
   当 `html[data-theme-source=github]` 存在时由第 3 步的映射接管解析，原版桌面端即依赖此路径。

### 4.4 实测验证（无头 Edge CDP）

用原始资源 `http://127.0.0.1:8766/assets/*.css` 构造同属性页面，与桌面端原版页面计算值对比：

| 场景 | `--background-color-default` | `--text-color-default` | `--border-color-default` |
|---|---|---|---|
| 原版页面（`data-theme-source=github`、light） | `#fff` | `#222324` | `#0000002e` |
| 仅加载 `App-qt0aIhk0.css`（缺少 main） | 空（无效） | 空 | 空 |
| 加载 `App-qt0aIhk0.css` + `main-DsiH8pLb.css`（当前顺序） | `#fff` | `#222324` | `#0000002e` |
| 同上，dark（`data-color-mode=dark`、`data-dark-theme=dark`、`data-theme-tone=dark`） | `#101112` | `#f4f5f7` | `#ffffff2e` |

结论：`html` 必须带 `data-theme-source=github`（以及 tone 对应属性）才能让原版 CSS 正确着色；token 解析不依赖两个 CSS 的先后顺序
（unlayered 胜过 `@layer theme`），但 `index.css` 已保持与原版一致的顺序。`appStore.ts` / `settingsStore.ts` 已实现属性写入，
`settingsStore` 会设置 `data-visual-refresh`；`appStore.applyThemeToDocument` 目前未设置 `data-visual-refresh`，首屏若只有
appStore 生效，需补该属性才能命中原版视觉刷新样式。

## 5. 设计令牌摘要（仅文档用途，值全部来自原版 CSS）

`[data-theme-source=github]` 映射块按前缀分组（共 463 条）：

| 分组前缀 | 条数 | 示例 |
|---|---:|---|
| `background-color-*` | 133 | `--background-color-default: var(--bgColor-default)`、`--background-color-muted: var(--bgColor-muted)`、`--background-color-emphasis: var(--bgColor-emphasis)`、`--background-color-success-emphasis: var(--bgColor-success-emphasis)`、`--background-color-overlay: var(--bgColor-default)` |
| `text-color-*` | 88 | `--text-color-default: var(--fgColor-default)`、`--text-color-muted: var(--fgColor-muted)`、`--text-color-link: var(--fgColor-link)`、`--text-color-danger: var(--fgColor-danger)`、`--text-color-success: var(--fgColor-success)`、`--text-color-icon-muted: color-mix(in lab, var(--text-color-muted) 75%, var(--background-color-default))` |
| `border-color-*` | 49 | `--border-color-default: color-mix(in srgb, var(--borderColor-default) 60%, transparent)`、`--border-color-muted: color-mix(in srgb, var(--borderColor-muted) 80%, transparent)` |
| `color-*` | 37 | `--color-white: #fff` |
| `featured-*` | 32 | 模型卡片边框/色调（openai/deepseek/moonshot/xai/neutral） |
| `true-*` | 24 | 真实语义色（red/orange/yellow/lime/green/teal/cyan/blue/violet/…，含 `-muted`） |
| `syntax-color-*` | 19 | `--syntax-color-comment`、`--syntax-color-keyword`、`--syntax-color-default`、`--syntax-color-fg/bg` |
| `shadow-*` | 16 | `--shadow-border-ring: 0 0 0 1px var(--shadow-border-ring-color)`、`--shadow-floating-*`、`--shadow-resting-*` |
| `leading-*` / `outline-*` / `z-*` / `mode-*` / `font-*` / `radius-*` / `breakpoint-*` / `voice-*` | 12 / 9 / 9 / 8 / 8 / 6 / 6 / 5 | `--z-index-raised: 20`、`--mode-interactive/plan/autopilot/shell`、`--radius-*`、`--breakpoint-*` |
| `keyboard-rail-color` / `underlineNav-borderColor-active` | 1 / 1 | 键盘导航轨道、导航下划线 |

Primer 主题内（`u` 即 `App-qt0aIhk0.css` 的 `@layer primer-css`）核心值样例：

| 令牌 | light (light) | dark (dark) |
|---|---|---|
| `--bgColor-default` | `var(--base-color-neutral-0)` → `#fff` | `var(--base-color-neutral-1)` → `#0d1117` |
| `--fgColor-default` | `#1f2328` | `var(--base-color-neutral-12)` |
| `--fgColor-muted` | `var(--base-color-neutral-9)` | `var(--base-color-neutral-9)` |
| `--bgColor-accent-emphasis` | `var(--base-color-blue-5)`（`#0969da`） | `var(--base-color-blue-5)` |
| `--bgColor-success-emphasis` | `#1f883d` | `var(--base-color-green-5)` |
| 视觉刷新后解析值 | bg `#fff` / fg `#222324` / border `#0000002e` | bg `#101112` / fg `#f4f5f7` / border `#ffffff2e` |

Tailwind v4 主题变量（`App-qt0aIhk0.css` `@layer theme`）：`--spacing: .25rem`、`--container-*`、`--font-weight-*`、
`--radius-*`、`--blur-*`、`--ease-*`、`--text-body-*`/`--leading-*` 等；组件只消费语义令牌与这些间距/字号刻度。

`themeColorResolver-*.js`：通过 `document.getElementById('__invertocat_color_probe')` 探测 `--text-color-muted`、
`--text-color-default`、`--background-color-default` 并做 sRGB↔线性插值（用于 Invertocat/吉祥物颜色混合），兜底色 `#8b949e`。
`ThemeColorSwatches-*.js`：用 `--theme-preview-{bg,fg,contrast-fg,red,yellow,green,cyan,blue,magenta}` 渲染主题色卡。

## 6. 图标核对

- `icons-BkU4bVZY.js` 为 Lucide 运行时 + **308 个内联图标定义**（`{name, size:24, node}`，58 个带 `aliases`，元素形状：
  path 850、circle 90、rect 79、line 44、polyline 2、ellipse 1）。已逐字提取到
  `frontend/src/assets/iconNodes.ts`，并以忠实于原 Lucide 组件契约的 `frontend/src/assets/icons.tsx` 包装
  （`lucide lucide-<name>` 类名、别名类、24px 默认 viewBox、stroke 属性、`aria-hidden` 规则、`absoluteStrokeWidth`）。
- 同文件末尾另有少量自定义 JSX 图标（模型/快捷键品牌图形）；`CopilotMark` 图标路径取自原版 `index.html` 的
  `#startup-loader` SVG（`viewBox="0 0 16 16"`）。
- 静态图标目录核对（均已在 `frontend/public/`，数量与源一致）：
  `app-icons` 34（32 png + `vscode`/`vscode-insiders` 2 svg）、`canvas-icons` 7
  （browser/editor/gists/terminal png + excel/powerpoint/word svg）、`connector-icons` 8 svg、`mcp-icons` 37（35 png +
  foundry/power-bi svg）、`model-icons` 26（13 provider × light/dark svg）、`universe-connectors` 20（17 svg + canva/postman/sentry
  png）、`featured-assets` 17、`images/universe` 8、`icons` 托盘图标 2。路径构造器见 `frontend/src/assets/publicAssets.ts`。

## 7. class 命名约定

1. **Tailwind v4 编译工具类（主要约定，`app-base.part*.css`，原 `App-qt0aIhk0.css`）**：原 DOM 直接写编译后的工具类，如 `bg-default`、`text-muted`、
   `text-default`、`border-default`、`rounded-medium`、`text-body-medium`、`leading-body-medium`、`px-3`、`h-10`、`min-h-0`、
   `[&_*]:transition-[color,background-color,border-color,opacity]`、`data-[disabled]:cursor-not-allowed`、
   `button-muted-rest:bg-button-invisible-rest`、`button-enabled:aria-expanded:bg-button-invisible-active`。重建组件时应照抄原 chunk
   中相同语义的 class 字符串，让原 CSS 直接生效。
2. **CSS Modules 哈希类 `_local_hash_index`**：仅出现在 13 个小组件表里，CSS 文本含完整哈希类名，可直接按原样引用：
   `ActivityTicker`（`_listRow_cnftv_*`、`_boardCard_cnftv_43`…）、`button-group`（`_track_corq5_*`…）、`comments-plugin`
   （`_node_ao99r_2`）、`composer`（`_box_15krb_17`、`_fits_1v2cx_6`…）、`composer-extras`（`_renderedContent_1u6kn_8`…）、
   `launch`（`_block_11768_16`…）、`MarkdownFileEditor`（`_centeredContent_1on8c_7`…）、`run`（`_root_1us2e_1`…）、
   `sidebar-section`（`_rawContent_tihso_16`）、`useConversationTaskOpener`（`_icon_11zm4_16`…）、
   `useWorkspaceRemoteHostPresentation`（`_statusDot_1qu4w_8`…）、`voiceIntroScript`（`_glass_17rp4_12`、`_target_17rp4_222`…）、
   `YearInReviewSnow`（`_behind_a4omp_1`…）。
3. **稳定语义类**：`surface-floating`、`surface-overlay`、`surface-edge`、`home-glass-sidebar`、`home-glass-veil`、
   `home-glass-popup`、`home-glass-footer-*`、`home-glass-invertocat-backdrop`、`prose`、`sr-only`、`pixel-center`，
   终端 `xterm`/`xterm-viewport`/`xterm-screen`/`xterm-rows`（`vendor-terminal.css`），公式 `katex*`（`katex.css`）。
4. **data 属性选择器**：`app-sidebar.css`（原 `App-DVxaXLQC.css`）使用 `[data-sidebar-row]`、`[data-sidebar-bulk-selection-row][data-bulk-selected]`、
   `[data-sidebar-scroll-mask]`、`[data-fade-top]`、`[data-fade-bottom]`；组件库使用 `data-component="leadingVisual"`
   等属性驱动样式（如原版按钮 HTML 里的 `data-component="label"`、`data-kbd-chord`、`data-variant`、`data-size`）。
5. **主题/状态属性**：主题样式挂在 `html[data-theme-source][data-theme-tone][data-color-mode][data-light-theme|data-dark-theme]
   [data-high-contrast][data-color-vision-profile][data-visual-refresh]` 上；组件状态用 `aria-*`/`data-*` 变体类（见第 1 条）。
6. `frontend/src/styles/original/*` 只读；成员新增组件样式时仅允许在各自 features 目录写组件局部 CSS，并且只能使用原版语义令牌
   （`var(--background-color-*)` 等），禁止定义新令牌名或覆盖原版全局类。

## 8. 发现与缺口

- `frontend/index.html` 已清理原版构建生成的 12 条 `<link rel="modulepreload" href="/assets/*.js">` 与
  `meta copilot-router-preload`，只保留 `/favicon.png`、`/first-paint-theme.js|css`、`/src/main.tsx`（均已核实存在）。
- 跨模块 404 引用（不在 S03 files_owned，已通过看板转交）：`features/office/OfficeCanvasHost.tsx` 的
  `/assets/{word,excel,powerpoint}.svg` 应改用 `/canvas-icons/*.svg`（或 `@/assets` 的 `canvasIconUrl`）；
  `features/onboarding/HolographicMona.tsx` 的 `/assets/mona.png` 无对应素材，需改用 bundle 中真实存在的美术资源或内联 SVG。
- `appStore.applyThemeToDocument` 未设置 `data-visual-refresh`；`settingsStore.applyThemeToDocument` 设置了。建议统一由主题入口补齐
  （属性存在条件：GitHub 源且 light=light / dark=dark|dark_dimmed）。
- `:root,:host` 的 `--n-*` 外部主题令牌在提取产物中没有取值来源，external 主题分支（含 `ThemeColorSwatches` 预览）在原版离线
  产物中同样无法解析；本项目默认走 `data-theme-source=github`。
- 原版 `frontend/public/assets/*.css` 仍是未拆分的旧哈希名静态副本（不被应用加载）；应用加载的入口是
  `styles/original/index.css`，其导入目标全部为重命名后的域名文件。
- 未发现 CSS 资源缺失，未新增任何 `*fix.css` 覆盖文件。
