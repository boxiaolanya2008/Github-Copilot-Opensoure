# S03 设计系统与资源层（R03 / redo-03）

职责：让原版 22 个 CSS（30 个样式表文件，已按领域重命名）、字体、图标与静态素材在重建应用中按原路径、原顺序、原令牌体系生效；
为其它成员提供类型化的图标组件与静态资源路径常量。本子系统不新造设计令牌、不改写原版样式值。

## 模块结构

```
frontend/src/styles/
  README.md                     主题属性契约、令牌解析链、CSS 重命名对照表与导入顺序说明
  original/
    index.css                   唯一入口（@import 全部 30 个原版样式表，顺序 = 原版加载顺序）
    README.md                   22 个原版 CSS 的清单 / 大小 / 顺序 / 来源（现行域名文件名）
    app-base.part1..8.css       原 App-qt0aIhk0.css（8 片）
    github-theme.part1..2.css   原 main-DsiH8pLb.css（2 片）
    *.css                       其余 20 个领域命名样式表（button-group, katex, run, workspace-remote-host,
                                composer-extras, composer, voice-intro, year-in-review-snow, comments-plugin,
                                app-sidebar, diff-viewer, startup-permission-prompt, activity-ticker, sidebar-section,
                                markdown-file-editor, diff-surface, conversation-task-opener, vendor-terminal,
                                univer-workbook-canvas, launch）
frontend/src/assets/
  iconNodes.ts                  308 个原版 Lucide 图标定义 + 别名（从 icons-BkU4bVZY.js 逐字提取）
  icons.tsx                     Lucide 契约渲染器 + 308 个具名组件 + ICONS 映射 + CopilotMark
  publicAssets.ts               字体栈 + 各静态素材目录路径构造器 + 首屏主题常量
  index.ts                      barrel（@/assets）
  README.md                     使用说明
frontend/public/                原版静态素材（字体/图标/图片/CSS 静态副本/首屏主题/favicon/glb），路径与源一致
```

## CSS 重命名（T02 + T07 文档同步）

旧 Vite 哈希文件名 → 现行领域名的完整 22 行对照表在 `frontend/src/styles/README.md`（「CSS rename map」）与
`docs/research/03-design-system.md` §1。重命名只改文件名：选择器、CSS Modules 哈希类、自定义属性、`url(...)`、`@font-face`
与 `@layer` 名称全部保持原样。应用唯一入口 `styles/original/index.css` 已改用新文件名，导入顺序与原版 bundle 一致：
`app-base.part1..8` → `github-theme.part1..2` → `button-group` → `katex` → `run` → `workspace-remote-host` →
`composer-extras` → `composer` → `voice-intro` → `year-in-review-snow` → `comments-plugin` → `app-sidebar` → `diff-viewer` →
`startup-permission-prompt` → `activity-ticker` → `sidebar-section` → `markdown-file-editor` → `diff-surface` →
`conversation-task-opener` → `vendor-terminal` → `univer-workbook-canvas` → `launch`。`frontend/public/assets/*.css` 仍是
旧哈希名的未拆分静态副本，不被加载。

## 对外契约

- `import '@/styles/original/index.css'`（`frontend/src/main.tsx` 已引入）加载全部原版样式；新增样式不得放入
  `styles/original/`，也不得覆盖原版全局类。
- HTML 根元素必须同时具备主题属性：`data-theme-source="github"`、`data-theme-tone="light|dark"`、`data-color-mode`、
  激活侧的 `data-light-theme` 或 `data-dark-theme`，以及 GitHub 默认/dimmed 主题下的 `data-visual-refresh`。
  当前 `stores/appStore.ts` 与 `stores/settingsStore.ts` 写入这些属性；`index.html` 的 `/first-paint-theme.js` 负责首帧
  `data-theme-tone` 与 `--first-paint-background`。缺少 `data-theme-source=github` 时 `github-theme.part*.css` 的 463 条语义
  令牌映射不生效，页面颜色会退化为全空（实测见 research 文档 §4.4）。
- `@/assets` 导出：
  - `Icon({ name, size?, className?, ...svgProps })`、`ICONS[name]`（含 58 个别名）、`iconNames`、
    `createLucideIcon(name, node?, aliases?)`、`IconContext`、`IconNode`/`LucideProps`/`LucideIcon` 类型；
  - 308 个具名组件 `<PascalName>Icon`（如 `ActivityIcon`、`GitPullRequestIcon`、`FolderOpenIcon`）；
  - `CopilotMark`、`COPILOT_MARK_PATH`；
  - `appIconUrl(id)`、`canvasIconUrl(name)`、`connectorIconUrl(name)`、`mcpIconUrl(name)`、`modelIconUrl(provider, tone)`、
    `universeConnectorIconUrl(name)`、`universeImageUrl(name)`、`featuredAssetUrl(file)`、`TRAY_ICONS`、`FAVICON_URL`、
    `FIRST_PAINT_THEME`、`FONT_SANS`/`FONT_SANS_DISPLAY`/`FONT_MONO`，以及对应目录的名称常量数组。
- 渲染契约与原版 Lucide 组件一致：默认 `width/height=24`、`viewBox="0 0 24 24"`、`fill="none"`、`stroke="currentColor"`、
  `stroke-width=2`、round cap/join，class 为 `lucide lucide-<name>` + 别名类 + 传入 `className`；传入 children 或
  `aria-*`/`role`/`title` 时不加 `aria-hidden="true"`；`absoluteStrokeWidth` 按 `24/size` 缩放描边。

## 数据流与依赖

```
index.html (first-paint-theme.js|css, /src/main.tsx)
   └─ main.tsx → styles/original/index.css → 30 个原版样式表（@font-face、工具类、主题块、模块样式）
   └─ stores/appStore.ts|settingsStore.ts → html[data-theme-*] → 原版 CSS 选择器解析令牌
   └─ features/** → @/assets（图标组件 + public 资源 URL） → frontend/public/**
```

## 验证记录

- CSS `url(...)` 审计（T07 复扫，重命名后）：30 个样式表 → 80 个非 data URI 去重 URL（30 woff2 + 26 woff + 20 ttf + 4 svg），
  对照 `frontend/public/` 全部存在（0 缺失）。
- 字体核对：源 `assets/` 与 `public/assets/` 的字体文件差集为空（76 个），31 条 `@font-face` 对应 30 个文件 + 1 个 data URI
  （`KaTeX_Size3`）。
- `publicAssets.ts` 全部路径构造器经 Node 实际导入执行校验：162 个 URL，`missing: 0`（`app-icons` 34、`canvas-icons` 7、
  `connector-icons` 8、`mcp-icons` 37、`model-icons` 26、`universe-connectors` 20、`images/universe` 8、`featured-assets` 17、
  托盘图标 2、favicon、first-paint-theme.js/css）。
- `frontend/index.html` 静态引用核对：仅 `/favicon.png`、`/first-paint-theme.js`、`/first-paint-theme.css`、`/src/main.tsx`，
  全部存在；原版 JS `modulepreload`/router-preload 标签已移除。
- `frontend/public/first-paint-theme.{js,css}` 与 bundle 原文件规范化行尾后 `cmp` 完全一致（CRLF 已统一为 LF）。
- 补齐缺失素材：`frontend/public/assets/invertocat-wave-DMKmGklN.glb`（801,476 B，来自 bundle assets，供 onboarding
  wave canvas 引用）。
- 无头 Edge CDP 实测令牌解析（原始 CSS 文件 + 原始属性 vs. 重建顺序）：light `#fff` / `#222324` / `#0000002e`，dark
  `#101112` / `#f4f5f7` / `#ffffff2e`，与桌面端原版页面一致。
- 类型检查：`npx tsc --noEmit -p frontend/tsconfig.json` 通过（T07 提交前）。

## 已知问题 / 待协调

1. 跨模块 404 引用（不在 S03 files_owned，已在看板通知指挥官转交）：
   `frontend/src/features/office/OfficeCanvasHost.tsx` 使用 `/assets/{word,excel,powerpoint}.svg`，应为 `/canvas-icons/*.svg`
   或 `canvasIconUrl(...)`；`frontend/src/features/onboarding/HolographicMona.tsx` 使用 `/assets/mona.png`，bundle 与
   `frontend/public/` 均无此文件。
2. `appStore.applyThemeToDocument` 未设置 `data-visual-refresh`（`settingsStore` 已设置）；建议统一由主题入口按原版
   `featureFlagStore` 条件（GitHub 源、`light`/`dark`/`dark_dimmed`）补齐。
3. `:root,:host` 的 `--n-*` 外部主题令牌在原版提取产物中没有取值来源，external 主题预览在原版离线产物中同样无法完整着色；
   默认路径固定为 `data-theme-source=github`。
4. 原版 chunk 中的少数自定义品牌 JSX 图标（模型/快捷键图形）未逐一提取到 `icons.tsx`，需要时可在对应业务组件内联原 SVG。
