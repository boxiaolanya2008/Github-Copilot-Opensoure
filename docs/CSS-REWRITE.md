# CSS 可读化重写规范与校验

原版压缩 CSS 位于 `frontend/src/styles/original/`，来源是
`github-app-no-soure/files/github-exe-extracted/assets/*.css`（22 个样式表）。重写的唯一目标是**可读性**：
格式化后每个文件的**语义 token 序列必须与 git `css-baseline`（等价于原版复制提交）中 `frontend/src/styles/original/`
的原版完全一致**，不修改任何选择器、属性名、属性值、URL、引号、转义、大小写或尾分号；只允许增删空白与注释。

## 0. 文件重命名（哈希名 → 可读领域名）

T02 将 30 个哈希 CSS 文件重命名为可读领域名，并同步 `index.css` 与全部引用。重命名只改文件名，不改任何 CSS 内容；
校验脚本 `tools/css-verify.mjs` 内置旧名→新名映射表 `CSS_RENAME_MAP`，在比对前把 `index.css` 的导入路径和逻辑样式表名
统一规范化为新名，因此重命名前后（当前工作区仍是旧名、或已改为新名、或基线来自旧名提交）都能得到相同结果。

| 旧名（原版 bundle / 基线） | 新名（工作区） |
|---|---|
| `App-qt0aIhk0.css`（含 `part1`…`part8`） | `app-base.css`（含 `app-base.part1.css` … `app-base.part8.css`） |
| `App-DVxaXLQC.css` | `app-sidebar.css` |
| `main-DsiH8pLb.css`（含 `part1`…`part2`） | `github-theme.css`（含 `github-theme.part1.css`、`github-theme.part2.css`） |
| `button-group-DiUIKMiU.css` | `button-group.css` |
| `katex-B-Q3nfDX.css` | `katex.css` |
| `run-CoxA8VCs.css` | `run.css` |
| `useWorkspaceRemoteHostPresentation-BkcnZlNn.css` | `workspace-remote-host.css` |
| `composer-extras-C8inzfFZ.css` | `composer-extras.css` |
| `composer-CoBxeWEg.css` | `composer.css` |
| `voiceIntroScript-QKHT4vGL.css` | `voice-intro.css` |
| `YearInReviewSnow-Cp-6J0zf.css` | `year-in-review-snow.css` |
| `comments-plugin-yirAY_9P.css` | `comments-plugin.css` |
| `DiffViewer-B4azO_hV.css` | `diff-viewer.css` |
| `StartupPermissionPrompt-t9wv_ozH.css` | `startup-permission-prompt.css` |
| `ActivityTicker-DW8PNh-p.css` | `activity-ticker.css` |
| `sidebar-section-C-jXQqG8.css` | `sidebar-section.css` |
| `MarkdownFileEditor-BzVRpXFy.css` | `markdown-file-editor.css` |
| `DiffSurfaceV4-BGsAOV3i.css` | `diff-surface.css` |
| `useConversationTaskOpener-Fs_o9AXK.css` | `conversation-task-opener.css` |
| `vendor-terminal-DkTCHfhq.css` | `vendor-terminal.css` |
| `UniverWorkbookCanvas-CloOBRRW.css` | `univer-workbook-canvas.css` |
| `launch-DhkZbs-q.css` | `launch.css` |

规范化规则（`canonicalStylesheetName`）：先去掉前导 `./`，若为 `<逻辑名>.part<N>.css` 则拆出逻辑名并保留 `.partN` 后缀，
再把逻辑名按映射表替换；已经是新名的保持不变（幂等）。反向函数 `legacyStylesheetName` 从新名还原旧名，
用于定位基线提交中的实际文件路径（基线 `index.css` 里记录的导入文件名优先，其次回退到旧名）。

## 1. 拆分规则

两个最大的样式表拆分成有序分片，避免单文件过大导致无法并行处理。**每个分片自身都必须是花括号平衡、可被
postcss-import 独立解析的完整 CSS 文件**（Vite 会逐个解析 `@import` 文件，跨文件未闭合的 `{` 会导致解析失败）：

| 逻辑样式表 | 分片文件 | 分片数 | 拆分方式 |
|---|---|---:|---|
| `app-base.css`（原版 828,309 B） | `app-base.part1.css` … `app-base.part8.css` | 8 | 原版超长的 `@layer utilities { ... }` 块按规则边界切成 8 段，每段用独立的 `@layer utilities { ... }` 包裹，见下 |
| `github-theme.css`（原版 95,522 B） | `github-theme.part1.css`、`github-theme.part2.css` | 2 | 按顶层（深度 0）规则边界切分，两片本身平衡 |

`app-base` 分片结构（同名的多个 `@layer utilities` 块在 CSS 级联规范中按出现顺序追加到同一 layer，语义等价于原版
单个 `@layer utilities { ... }`）：

- `part1`：前缀顶层块（`@layer properties`、`@layer theme`、`@layer base`、`@layer components` 等）+ 第一个完整的
  `@layer utilities { ... }`；
- `part2` … `part7`：各自是一个完整的 `@layer utilities { ... }`，包裹原块中对应的一段规则；
- `part8`：一个完整的 `@layer utilities { ... }` + 后缀顶层块（`@font-face`、`@layer primer-css { ... }`、`:root` 等）。

约定：

- 分片文件命名固定为 `<基名>.part<N>.css`，`N` 从 1 开始连续递增，且必须按 `part1, part2, …` 的数值顺序在
  `index.css` 中连续导入；不得把分片与单片文件混用。
- 不得在规则或声明内部（未闭合的 `{` 处）跨分片切分；`app-base` 的超长 `@layer utilities` 采用“每片自带完整
  `@layer utilities { ... }` 包裹”的方式拆分，其余分片（含 `github-theme`）按顶层边界切分。
- 每个分片单独格式化后保持原有 token 顺序；分片拼接后合并连续的 `@layer utilities` 块应还原为原版 token 序列。
- 逻辑顺序由 `frontend/src/styles/original/index.css` 的 `@import` 顺序唯一决定：拼接所有 `app-base.part*.css`
  还原为 `app-base.css`，拼接所有 `github-theme.part*.css` 还原为 `github-theme.css`。
  `github-theme` 的分片紧跟在 `app-base` 的分片之后，其余 20 个样式表保持原顺序不变。
- 原单片文件不再存在于工作区（基线保存在 git `css-baseline`，校验脚本通过 `git show <ref>:...` 只读获取）；
  其余 20 个样式表不拆分，仅重命名为可读领域名并原样格式化。

## 2. 格式化规范

所有 CSS 文件（分片与原样保留的 20 个样式表）统一按以下规则格式化：

1. **每条声明一行**：`property: value;`，选择器列表与 at-rule 头各自成行（极短的单行场景可保持一行，但不得改变 token 序列）。
2. **2 空格缩进**：每一层嵌套增加 2 个空格；顶层规则不缩进。
3. **规则之间空一行**：顶层规则 / at-rule 之间保留一个空行，便于阅读与 diff。
4. **嵌套 at-rule 递归缩进**：`@media`、`@supports`、`@layer`、`@container`、`@keyframes` 等内部的规则与声明按嵌套层级
   递归缩进，例如：

```css
@layer theme {
  :root {
    --spacing: 0.25rem;
  }

  @media (prefers-color-scheme: dark) {
    :root {
      --spacing: 0.25rem;
    }
  }
}
```

5. **只动空白与注释**：字符串内容（含字符串内空格、换行）、转义序列（如 `\31`、`.\!h-4`、`content: "\f101"`）、
   `url(...)`、选择器与属性值必须逐字符保留；不得补删尾分号（如 `x:1}` 不能改成 `x:1;}`，反之亦然），不得改引号
   风格或颜色/单位大小写，不得把 `0.5` 写成 `.5` 等。
6. **注释**：语义校验忽略注释，但建议保留顶部许可证注释（如 `/*! tailwindcss v4.3.3 | MIT License | ... */`）；
   其余压缩注释可保留或多行展开，移除不影响校验。
7. 不得更改 `index.css` 的导入顺序，只允许因拆分而把两行单片导入替换为对应分片导入，以及因重命名把旧文件名替换为
   新文件名。

## 3. 校验方法

校验脚本为 `tools/css-verify.mjs`（Node 纯 ESM、零依赖）。它对当前文件与 git `css-baseline`（可用环境变量
`CSS_BASELINE_REF` 覆盖）中 `frontend/src/styles/original/` 的原版逐文件做**语义比较**：

1. **归一化函数**：对源文本做字符串感知扫描，删除 `/* ... */` 注释；引号字符串内的字符（包括空白与转义字符）原样保留；
   字符串外所有 CSS 空白（空格、`\t`、`\n`、`\r`、`\f`、`\v`）全部移除；反斜杠转义连同下一字符整体保留。
   得到归一化 token 串。
2. **重命名映射**：当前 `index.css` 与基线 `index.css` 的导入路径都先经 `canonicalStylesheetName` 规范化（旧哈希名 →
   新领域名，分片后缀保留），因此比较的是规范化后的逻辑样式表集合与顺序，重命名本身不会产生差异。基线文件内容按
   基线 `index.css` 记录的原始文件名（或旧名映射回退）用 `git show` 读取。
3. **拼接分片与 `@layer utilities` 合并**：解析当前 `index.css` 的 `@import`，把同一逻辑名下的 `.partN.css` 按
   `index.css` 出现顺序拼接（同样先归一化再拼接）。若该逻辑样式表由多个分片组成，在 token 比较前，在归一化 token 串
   中查找**顶层的、彼此紧邻的连续多个 `@layer utilities{...}` 块**并将其合并为一个：保留第一个块的
   `@layer utilities{` 与最后一个块的闭合 `}`，按顺序拼接各块内部内容，去掉后续块多余的 `@layer utilities{` 与前面块
   多余的 `}`（即还原为原版单个 `@layer utilities{...}` 的 token 形状）；非连续的 `@layer utilities` 块不合并，未拆分的
   单片文件不做该合并。随后与基线的 `app-base.css` / `github-theme.css` 归一化 token 串比较。差异定位会通过合并时保留的字符来源映射回原始分片文件的行:列。
   同时检查分片编号是否从 1 连续、是否连续导入，以及 `index.css` 展开后的逻辑导入序列是否与基线版本一致。
4. **额外文件检查**：目录中存在但未被 `index.css` 导入的 `.css` 文件、当前缺失的样式表或分片、当前多出的逻辑样式表
   均判定为 `FAIL`。
5. **差异定位**：若 token 串不同，给出归一化后的首个差异位置 `norm#N`，并分别定位到当前文件与基线原版文件的
   行:列、原始偏移与差异处片段（约 60 字符）。
6. **判定**：每个定义（22 个样式表 + `index.css` 清单）全部语义一致、无多余/缺失文件时为 `PASS`（退出码 0），
   否则 `FAIL`（退出码 1）；调用错误或 git 读取失败退出码 2。

注意：由于比较的是严格 token 串，任何“语义等价但改了 token”的格式化（新增/删除规则末尾分号、改写引号或转义、
增删 `!important` 空格等）都会被判为 `FAIL`。`PASS` 后仍可继续做只影响空白的调整。

## 4. 22 个原始文件来源与用途映射

来源目录均为 `github-app-no-soure/files/github-exe-extracted/assets/`；导入顺序与 `index.css` 一致（`app-base`
分片在前，`github-theme` 分片紧随其后）。「工作区文件」为当前可读名，旧名与来源对应见第 0 节映射表。

| 顺序 | 工作区文件 | 原版大小 | 用途 |
|---:|---|---:|---|
| 1 | `app-base.part1.css` … `app-base.part8.css`（8 片） | 828,309 B | 主 Tailwind v4 工具类表 + `@layer theme` 应用令牌 + `@layer primer-css` Primer 主题（light/dark/dimmed/high-contrast）+ `@font-face`（Monaspace Neon、Mona Sans、KaTeX）+ keyframes |
| 2 | `github-theme.part1.css`、`github-theme.part2.css`（2 片） | 95,522 B | 无 `@layer` 的 `[data-theme-source=github]` 映射：把应用语义令牌映射到 Primer `--bgColor-*`/`--fgColor-*`（463 条声明）、visual-refresh 基础色覆盖、markdown/prose 覆盖 |
| 3 | `button-group.css` | 1,030 B | `ButtonGroup` 模块样式（`_track_corq5_*` 等） |
| 4 | `katex.css` | 29,736 B | KaTeX 排版与布局 |
| 5 | `run.css` | 5,848 B | 工作流运行 / 自动化指示器模块样式 |
| 6 | `workspace-remote-host.css` | 601 B | 远程主机状态点 / 已读点模块样式 |
| 7 | `composer-extras.css` | 17,872 B | Composer 渲染后 Markdown / 源码行模块样式 |
| 8 | `composer.css` | 1,135 B | Composer 输入框 / 行模块样式 |
| 9 | `voice-intro.css` | 8,193 B | 语音介绍玻璃态 / callout / target 样式 |
| 10 | `year-in-review-snow.css` | 996 B | 年度回顾雪花动画 |
| 11 | `comments-plugin.css` | 585 B | 评论编辑器插件样式 |
| 12 | `app-sidebar.css` | 7,596 B | 应用壳属性驱动样式（`[data-sidebar-row]`、标题栏、窗口 chrome） |
| 13 | `diff-viewer.css` | 1,109 B | Diff 查看器外壳 |
| 14 | `startup-permission-prompt.css` | 677 B | 启动权限提示 / 协调器事件排版 |
| 15 | `activity-ticker.css` | 1,506 B | 活动跑马灯行 / 看板卡片 |
| 16 | `sidebar-section.css` | 108 B | 侧栏分区富文本 Composer 微调 |
| 17 | `markdown-file-editor.css` | 1,341 B | Markdown 文件编辑器布局模块 |
| 18 | `diff-surface.css` | 14,747 B | Diff Surface v4（hunk、行号、token） |
| 19 | `conversation-task-opener.css` | 1,461 B | 会话任务开场条 / 扫过动画模块 |
| 20 | `vendor-terminal.css` | 4,623 B | xterm.js 第三方样式（`.xterm`、`.xterm-viewport`、`.xterm-screen`） |
| 21 | `univer-workbook-canvas.css` | 85,189 B | Univer 电子表格画布样式 |
| 22 | `launch.css` | 6,345 B | 启动 / 引导消息块 |

导入顺序来源：`github-exe-extracted/assets/index-B8EZvXZE.js` 的 `__vite__mapDeps`（`app-base.css` 在
`github-theme.css` 之前）以及原版 DOM dump 中运行时 `<link rel="stylesheet">` 顺序；其余懒加载样式表按引导路由观察到的
运行时顺序排列，仅作用于各自模块。`github-theme.css` 没有 `@layer`，而 `app-base.css` 的令牌默认值位于
`@layer theme` 内，因此无层规则优先，与导入位置无关，但顺序仍与原版 bundle 保持一致。

## 5. 运行校验

在仓库根目录执行（脚本内部通过 `git -C <root> show css-baseline:frontend/src/styles/original/...` 读取基线，需要本仓库的 git
历史可用；基线引用可用 `CSS_BASELINE_REF` 覆盖）：

```bash
# 默认输出：每个逻辑样式表的 PASS/FAIL 行 + 汇总（逻辑名统一显示为新名）
node tools/css-verify.mjs

# 明细表：当前字节数、行数、是否 identical、首个差异位置（分片文件逐行列出）
node tools/css-verify.mjs --list

# JSON 报告（含 entries[].firstDiff / parts / imports / reason / warnings）
node tools/css-verify.mjs --json
```

- 退出码：`0` 全部一致；`1` 存在差异、缺失或多出文件；`2` 参数错误或 git 基线读取失败。
- `--json` 优先于 `--list`，同时传入时只输出 JSON。
- 校验脚本只读，不修改任何 CSS 文件；校验结果为 `FAIL` 时由对应文件负责成员修复，其他成员不得改动他人文件。

分片包裹修正后（每个分片独立花括号平衡）的基线校验结果为 23/23 项一致（`index.css` 清单 + 22 个样式表）；实时状态
以脚本输出为准。重命名相关纯函数（`CSS_RENAME_MAP`、`canonicalStylesheetName`、`legacyStylesheetName`、
`normalizeCss`、`parseImports`、`mergeConsecutiveLayerUtilities`、`parseArgs`）由 `tests/css-verify.test.ts` 覆盖，
运行 `npx vitest run tests/css-verify.test.ts`。
