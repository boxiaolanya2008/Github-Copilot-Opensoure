# 03 — CSS 可读性重写与格式化（css-formatting）

成员：css-01 … css-18（逐文件 pretty-print 重写）、css-19（语义校验工具与重写审计文档）、css-20（本子系统文档与
`frontend/src/styles/README.md`、可读性抽查）。归属文件：`frontend/src/styles/original/*.css`（30 个样式表文件）、
`tools/css-verify.mjs`、`docs/CSS-REWRITE.md`、`frontend/src/styles/README.md`、`docs/subsystems/03-css-formatting.md`。

## 职责

把 `github-app-no-soure` 原版 bundle 中压缩为单行的 22 个 CSS 整理成可读的多行格式，**语义 100% 不变**：只改
排版（换行/缩进/规则间空行/声明冒号后的一个空格），不改任何选择器、值、颜色/变量、`url()`、转义序列、`!important`、
注释或 `@layer`/`@media`/`@supports`/`@font-face`/`@keyframes` 内容；不重命名 class、不增删规则。同时提供确定性的语义
等价校验工具，保证视觉还原依赖的样式值与 `git HEAD` 中的原始副本逐 token 相同。

样式体系本身（22 个原版样式表、主题属性、令牌解析链、字体/图标素材）仍归 `03-design-system.md` 描述；本文件只登记
可读化重写这件事的约定、文件状态与抽查结果。

## 文件清单

`frontend/src/styles/original/` 下 30 个样式表 + 1 个入口 `index.css`（T02 已将文件重命名为领域名，下表第一列即现行文件名；
字节/行数为 2026-12-29 21:09 快照，与
`tools/css-verify.mjs --list` 输出一致；行按换行符计数，文件以换行结尾）：

| 文件 | 成员 | 来源 / 作用 | 字节 | 行 |
|---|---|---|---:|---:|
| `app-base.part1.css` | css-01 | 原 `App-qt0aIhk0.css` 第 1 片：Tailwind v4 头注释 + 完整的 `@layer properties`/`theme`/`base`/`components` + 第 1 个自包含 `@layer utilities { ... }` | 133540 | 6028 |
| `app-base.part2.css` | css-02 | 第 2 片：自包含 `@layer utilities { ... }`（`.\!h-*` 起） | 82108 | 5089 |
| `app-base.part3.css` | css-03 | 第 3 片：自包含 `@layer utilities { ... }`（`bg-neutral-emphasis*` 起） | 81944 | 3819 |
| `app-base.part4.css` | css-04 | 第 4 片：自包含 `@layer utilities { ... }`（`group-focus-within/*` 起） | 90221 | 3031 |
| `app-base.part5.css` | css-05 | 第 5 片：自包含 `@layer utilities { ... }`（`focus-visible:after:*` 起） | 73864 | 2759 |
| `app-base.part6.css` | css-06 | 第 6 片：自包含 `@layer utilities { ... }`（含 `@container` 等响应式工具类） | 82058 | 2818 |
| `app-base.part7.css` | css-07 | 第 7 片：自包含 `@layer utilities { ... }`（工具类尾段） | 81879 | 3536 |
| `app-base.part8.css` | css-08 | 第 8 片：自包含 `@layer utilities { ... }` + 顶层 11 条 `@font-face` + `@layer primer-css { ... }`（6 套 Primer 主题，含 `dark_dimmed_high_contrast`）+ 顶层 `:root`/99 条 `@property`/54 条 `@keyframes` 等后缀块 | 308112 | 9089 |
| `github-theme.part1.css` | css-09 | 原 `main-DsiH8pLb.css` 第 1 片：`[data-visual-refresh][data-theme-source=github][...]` 覆盖块 | 60442 | 1033 |
| `github-theme.part2.css` | css-10 | 第 2 片：`[data-theme-source=github]` 463 条语义令牌映射、`:root`/tone 覆盖、high-contrast 覆盖、prose 覆盖 | 41526 | 761 |
| `univer-workbook-canvas.css` | css-11 | Univer 表格画布 | 95159 | 4520 |
| `katex.css` | css-12 | KaTeX 排版与 20 条 `@font-face`（含 `KaTeX_Size3` data URI） | 32490 | 1186 |
| `composer-extras.css` | css-13 | Composer 渲染 markdown / source line 模块 | 19217 | 552 |
| `composer.css` | css-13 | Composer 外框模块 | 1254 | 53 |
| `diff-surface.css` | css-14 | Diff 面板 v4 | 16384 | 626 |
| `diff-viewer.css` | css-14 | Diff 查看器壳 | 1167 | 24 |
| `voice-intro.css` | css-15 | 语音引导玻璃/标注 | 9262 | 359 |
| `year-in-review-snow.css` | css-15 | 年度回顾雪花动画 | 1168 | 57 |
| `activity-ticker.css` | css-15 | 活动 ticker 行 / 卡片 | 1676 | 74 |
| `startup-permission-prompt.css` | css-15 | 启动权限提示排版 | 699 | 11 |
| `app-sidebar.css` | css-16 | 壳层属性选择器样式（`[data-sidebar-row]` 等） | 7958 | 150 |
| `launch.css` | css-16 | Launch / onboarding 消息块 | 7406 | 401 |
| `run.css` | css-16 | 工作流运行指示器 | 7261 | 426 |
| `vendor-terminal.css` | css-17 | xterm.js 第三方样式 | 5313 | 264 |
| `markdown-file-editor.css` | css-17 | Markdown 编辑器布局 | 1423 | 38 |
| `sidebar-section.css` | css-17 | 侧栏 section 富文本微调 | 114 | 3 |
| `button-group.css` | css-17 | ButtonGroup 模块 | 1112 | 40 |
| `conversation-task-opener.css` | css-18 | 对话任务打开条 | 1685 | 79 |
| `workspace-remote-host.css` | css-18 | 远端主机状态点 | 724 | 39 |
| `comments-plugin.css` | css-18 | 评论编辑器插件 | 631 | 19 |

来源：`git HEAD:frontend/src/styles/original/<原版哈希文件名>`（22 个原版文件，由 redo-03 从
`github-exe-extracted/assets/*.css` 逐字复制）。原文件 `App-qt0aIhk0.css`（828,309 B）与 `main-DsiH8pLb.css`（95,522 B）
已被拆分文件取代（从 `frontend/src/styles/original/` 删除）；未拆分的原版副本仍保留在 `frontend/public/assets/*.css`
（静态文件，不被应用加载）。

## 重命名（T02，T07 同步文档）

30 个样式表文件已从 Vite 哈希文件名重命名为可读领域名（内容零改动，`R100`）；`index.css` 的 30 条 `@import` 同步改用新名，
顺序不变。旧名 → 新名对照：`App-qt0aIhk0.partN` → `app-base.partN`，`main-DsiH8pLb.partN` → `github-theme.partN`，
`button-group-DiUIKMiU` → `button-group`，`katex-B-Q3nfDX` → `katex`，`run-CoxA8VCs` → `run`，
`useWorkspaceRemoteHostPresentation-BkcnZlNn` → `workspace-remote-host`，`composer-extras-C8inzfFZ` → `composer-extras`，
`composer-CoBxeWEg` → `composer`，`voiceIntroScript-QKHT4vGL` → `voice-intro`，`YearInReviewSnow-Cp-6J0zf` → `year-in-review-snow`，
`comments-plugin-yirAY_9P` → `comments-plugin`，`App-DVxaXLQC` → `app-sidebar`，`DiffViewer-B4azO_hV` → `diff-viewer`，
`StartupPermissionPrompt-t9wv_ozH` → `startup-permission-prompt`，`ActivityTicker-DW8PNh-p` → `activity-ticker`，
`sidebar-section-C-jXQqG8` → `sidebar-section`，`MarkdownFileEditor-BzVRpXFy` → `markdown-file-editor`，
`DiffSurfaceV4-BGsAOV3i` → `diff-surface`，`useConversationTaskOpener-Fs_o9AXK` → `conversation-task-opener`，
`vendor-terminal-DkTCHfhq` → `vendor-terminal`，`UniverWorkbookCanvas-CloOBRRW` → `univer-workbook-canvas`，
`launch-DhkZbs-q` → `launch`。完整对照表见 `frontend/src/styles/README.md`；`frontend/public/assets/*.css` 的旧名静态副本未动。

## 拆分规则与导入顺序

- `App-qt0aIhk0.css` → `app-base.part1..8.css`（8 片），`main-DsiH8pLb.css` → `github-theme.part1..2.css`（2 片）。
- **每个分片都是独立合法、花括号自平衡的 CSS**（30 个文件全部净深度 0、最小深度 0）。这点是硬要求：Vite 的
  `postcss-import` 会逐个 `@import` 文件单独解析，任何一个文件不平衡都会导致 `part.css:1547: Unclosed block` 让整站
  白屏。
- 原版 `App-qt0aIhk0.css`（现 `app-base.part*.css`）里有一个约 800KB 的单一顶层 `@layer utilities { ... }` 块，无法在不破坏平衡的前提下跨文件
  切开。因此拆分把它改成**连续 8 个同名 `@layer utilities { ... }` 块**（part1 末尾 + part2..7 各自整片 + part8 开头），
  每个块在各自文件内闭合；part1 前面保留顶层 `@layer properties/theme/base/components`，part8 的 `@layer utilities`
  之后是顶层 `@font-face`、完整的 `@layer primer-css { ... }`、`:root`/`@property`/`@keyframes` 等后缀块。按 CSS
  Cascade 5，同名 `@layer` 块按出现顺序追加到同一层，import 顺序不变即层内规则顺序不变，层叠结果与原版单个块一致。
  包装行由指挥官在 21:07 的修复中直接补入（`@layer utilities {` / 配对 `}`），内部规则文本未改。
- `main-DsiH8pLb.css`（现 `github-theme.part*.css`）的两片按顶层规则边界切分，各自自带平衡，无需包装。
- `index.css` 保持原导入顺序（T02 后使用新文件名）：`app-base.part1..8` → `github-theme.part1..2` → 其余 20 个原版样式表（顺序见
  `frontend/src/styles/README.md` 与 `docs/research/03-design-system.md` §1）。拆分没有改变任何样式的相对加载顺序。
- 语义校验必须做 **layer 感知归一化**：拼接分片后把「顶层连续多个 `@layer utilities{...}` 块」合并回一个
  `@layer utilities { ... }`（去掉后续块的 `@layer utilities{` 与配对 `}`），再与 HEAD 原版做 token 比较；
  `tools/css-verify.mjs` 已按此实现（见 `docs/CSS-REWRITE.md`）。

## 读法约定（格式化规范）

所有 30 个样式表按同一套规则输出（由各成员各自的确定性扫描脚本 pretty-print，结果一致）：

1. 每条规则前空一行；选择器文本原样保留，行尾 ` {`；`}` 独占一行并与规则起始对齐。
2. 每条声明独占一行，每层缩进 2 空格（无 tab，无奇数缩进）；嵌套 `@media`/`@supports`/`@layer`/`@container`/
   `@starting-style`/`@keyframes` 递归缩进；`@keyframes` 帧（`0%`、`to` 等）按规则同样处理。
3. 声明冒号后统一**一个空格**：`height: 70vh`、`--x: var(--y)`（21:03 统一前有 10 个文件为 `prop:value`，见下文
   抽查记录）。两个例外保持原样文本，不额外加/删空格：空值自定义属性 `--lightningcss-dark:;`、
   `--univer-tw-pan-x: ;`（源中带空格，必须原样保留才能通过语义校验）。
4. 选择器内部的空白、逗号列表、属性选择器（`[data-color-mode=dark]`）、`:not(...)`、`:where(...)` 一律不重排；
   长选择器/长值行不强制折行（如 KaTeX 的 `src:` data URI 单行 5000+ 字符），便于与原版逐字符对照。
5. 词法级内容逐字符保留：转义（`.\!h-4`、`.size-\[76px\]`、`.divide-current\/20`）、`!important` 无空格、
   `url(...)`、引号字符串、data URI、注释（含 `/*! tailwindcss v4.3.3 ... */`）、CSS Modules 哈希类
   （`_glass_17rp4_12`、`_track_corq5_*`）、`@property`/`@font-face`/`@layer` 名称。
6. 换行符统一 LF，文件以换行结尾。
7. 分片自平衡修复时补入的 `@layer utilities {` 与配对 `}` 包装行位于第 0 列，被包裹的规则保持原有缩进（未整体再
   右移 2 格）；part1 中 `@layer components` 的闭合 `}` 与 `@layer utilities {` 在同一行（`}@layer utilities {`）。
   这是包装行的既有形态，不影响可读性之外的任何东西，不要为了缩进再去改动包装行（会破坏与 HEAD 的 token 对应）。

语义校验方法：比较重写前后「去掉注释、字符串内空白保留、字符串外空白全部移除」的 token 流（拼接分片前先做 layer 感知
归一化：顶层连续多个 `@layer utilities` 合并为一个），必须逐字符相同。工具见 `tools/css-verify.mjs`
（`--list` / `--json`），规则与来源映射见 `docs/CSS-REWRITE.md`。

## 验证记录

- `node tools/css-verify.mjs --list`（css-19 工具，已含 layer 感知合并）：`PASS — 23/23 identical, 0 different`
  （`index.css` 导入清单 + `App-qt0aIhk0` 8 片拼接 + `main-DsiH8pLb` 2 片拼接 + 20 个单文件）。
- 分片自平衡复核（21:09）：30 个文件逐个扫描花括号净深度 0、最小深度 0；`App-qt0aIhk0.part1` 含完整
  `@layer properties/theme/base/components` + 第 1 个 `@layer utilities`，part2..7 各为一个完整 `@layer utilities { ... }`，
  part8 为 `@layer utilities` + 顶层 `@font-face`/`@layer primer-css`/`:root`/`@property`/`@keyframes`。指挥官在 #538
  记录 layer 感知规则序列 7316 条与 HEAD 一致、`npm run build` 通过（Vite 无 Unclosed block）。
- css-20 独立复核（21:05，拆分修复前的拼接 token 比较，自写脚本对比 `git show HEAD:...`）：22 个原始样式表全部
  PASS；`App-qt0aIhk0` 拼接 head=817207 / cur=817207、`main-DsiH8pLb` 拼接 head=93834 / cur=93834 完全一致。
- 抽查样式统计（30 个文件全量扫描）：tabs=0、奇数缩进=0、单行内联规则=0、`{` 行尾 / `}` 独占行全部符合；CRLF=0；
  全部文件以 LF 结尾；声明冒号空格统一为 `: `（例外仅为上述空值自定义属性与选择器伪类）。

## 可读性抽查记录（css-20）

- **冒号空格不一致（已修复）**：21:02 抽查发现唯一跨文件不一致：声明冒号后是否加空格。带空格组：
  css-05/06/08/10/15/16/17/18；无空格组：css-01/02/03/04/07/09/11/12/13/14。已在看板 #519 通知对应成员与指挥官；
  随后 10 个成员按建议统一为 `prop: value`（css-12、css-14 在 #521/#522 明确回复，css-11 在 #530 确认 Univer 的
  1445 条声明与 33 条 `--x: ;` / 1 条 `--univer-tw-contain-style: ` 原样保留，其余成员落盘后经复扫确认），21:05
  复扫所有文件已统一，21:07 复跑 `tools/css-verify.mjs` 23/23 PASS。
- **分片未平衡导致整站白屏（已修复，教训）**：21:06 `fix-settings` 在 #533 报告 `postcss-import` 报
  `part1.css:1547: Unclosed block`。css-20 在 #534 定位：原拆分把边界切在 `@layer utilities {` 与 `@layer primer-css {`
  内部，各分片单独花括号不平衡；`tools/css-verify.mjs` 当时只比对拼接后的 token 流，未检查逐文件平衡，因此没有拦住。
  指挥官在 #537/#538 修复为各分片自平衡的连续同名 `@layer utilities` 块，并让 css-19 在校验器中加入 layer 感知合并。
  结论：拆分样式表时「每个文件必须独立可解析（花括号平衡）」与「拼接后 token 等价」是两条独立必须满足的约束。
- 抽查过程中未发现任何成员改值、改选择器、删规则、改注释或改标识符（全部以 token 流/规则序列等价为准）。css-20
  未修改任何他人文件。

## 已知事项

- 21:07 分片修复的包装行使 part2..8 最外层 `@layer utilities {` 与被包裹规则同列（规则未额外缩进）、part1 出现
  `}@layer utilities {` 同行；纯排版瑕疵，语义与可读性不受影响，保留现状以免破坏与 HEAD 的 token 对应。
- 原版 `frontend/public/assets/*.css` 仍是未格式化的单行副本；它们只是静态备份，不被应用加载，未做格式化。
- 行号与字节数会随后续任何对 `original/*.css` 的合法重排而变化；以 `tools/css-verify.mjs --list` 的实时输出为准。
- `docs/INDEX.md` 新增本子系统行需要文档维护者（redo-39 / 指挥官）登记；本成员仅写入归属的两个文档文件。
- `docs/CSS-REWRITE.md` 已由 css-19 在 21:08 补充分片 `@layer utilities` 包裹与 layer 合并归一化说明，与
  `tools/css-verify.mjs` 实现一致。

## 参考文档

- `frontend/src/styles/README.md` — styles 目录说明、导入顺序、主题属性与令牌映射、新增样式规则、格式化规范摘要、
  字体与图标素材位置
- `frontend/src/styles/original/README.md` — 22 个原版样式表清单与加载顺序（拆分前的视图）
- `docs/CSS-REWRITE.md` — 重写规则、拆分说明、22 个原版文件来源/用途映射、校验方法与运行方式
- `docs/research/03-design-system.md` — 原版设计系统调研（令牌、主题属性、字体、icon、class 命名）
- `docs/subsystems/03-design-system.md` — 设计系统与资源层子系统登记（redo-03）
- `tools/css-verify.mjs` — 语义等价校验脚本
