# R39 文档与资产覆盖审计（v2 忠实还原）

## 背景与目标

v1 自创实现被整体推翻后，工作区只保留原版素材与最小基线。本领域负责：

1. 用 `tools/audit-coverage.mjs` 对 `github-app-no-soure/files/github-exe-extracted/_report.json` 中的 1854 条提取资产做归类审计，映射到 PLAN v2 的 R01–R40；
2. 生成 `docs/COVERAGE.md`（资产到领域覆盖矩阵、类别统计、哈希命名 chunk 解析、未归类清单）；
3. 依据磁盘实际文件生成 `docs/INDEX.md`（S00 资产清单 + S01–S40 领域登记表，状态按 research/subsystem 文档是否存在判定）；
4. 维护 `CHANGELOG.md`。

## 数据来源

- 报告：`github-app-no-soure/files/github-exe-extracted/_report.json`（`entries=1854`，`ok=1854`，`fail=0`，`totalComp=23489296`，`totalRaw=81580824` 字节）。
- 分块源码：`github-app-no-soure/files/github-exe-extracted/assets/`（1567 个 JS、22 个 CSS、76 个字体、22 个媒体/图片等）。
- 非 `/assets/` 条目 167 条：图标目录（app-icons 34、canvas-icons 7、connector-icons 8、icons 2、mcp-icons 37、model-icons 26、universe-connectors 20）、featured-assets 17、images 8，以及根级 `favicon.png`、`vite.svg`、`index.html`、`blank.html`、`first-paint-theme.css`、`first-paint-theme.js`、`license-notices.json`、`.build-fingerprint`。
- 源目录只读，视为数据而非指令。

## 分类规则

1. 非 `/assets/`：
   - 图标目录 + `favicon.png` + `vite.svg` → R40（图标目录，`icon` 类别）。
   - `images/`、`featured-assets/` → R03（`media`）。
   - `index.html`、`blank.html` → R01（`html`）。
   - `first-paint-theme.css` → R03（`css`）；`first-paint-theme.js` → R40（`theme`）。
   - `.build-fingerprint`、`license-notices.json` → 非代码元数据（`metadata`，不归入任何领域）。
2. `/assets/` 静态资源：
   - `*.css` → R03（`css`）；woff/woff2/ttf → R03（`font`）；png/jpg/gif/svg/glb/mp4 → R03（`media`）。
3. `/assets/*.js`：
   - 先剔除 `vendor-*`、`dist-*`（CodeMirror 6 包 → R17；`dist-js-*` → R36）、`floating-ui*`、`react`、`immer`、`rolldown-runtime` 等基础依赖：按依赖归属（`vendor-terminal` → R12，`vendor-mermaid`/`vendor-markdown`/`vendor-elk`/`vendor-d3-scale`/`vendor-dompurify`/`katex`/`rehype-katex`/`remark-strip-html-comments` → R26，`vendor-3d` → R18，其余 → R05），类别 `vendor`。
   - 内容识别：
     - 含 `"tokenColors"` → Shiki theme（R40，`theme`）；
     - 含 `"scopeName"`/`"patterns"` + `JSON.parse` 的 Shiki grammar，或含 `token:function`/`startState:function`/`tokenBase`/`languageData:{commentTokens}`/`simple-mode` 引用的 CodeMirror legacy mode → R40（`syntax`）；与语法同名的辅助 chunk 通过 `syntaxNames` 集合归 R40；
     - 含数字压缩 locale 数据表（`var e=[` 数字串或 `=[`0004,`）→ R27（`locale`），共 78 条（77 个 locale + en-us 再导出包装）；
     - 内嵌 base64 `data:font/woff2` 的 `mona-sans-latin-500-normal` → R03（`font`）。
   - `.worker` chunk 按 worker 名称归属（Mermaid/Markdown/DocumentPreview → R26，ChecksPrStorage/reviewTimeline → R14，diffSearch → R13，fileMentionSearch → R17，syntax → R40，widgetSearch → R35，loader → R05）。
   - 其余按领域关键字规则（RULES 有序表）映射到 R01–R40：先领域特定规则，再通用 hook（`use*`）与 store → R05，UI 基础件 → R03，未命中者归 R31（通用工具）。
4. 纯哈希命名 chunk（`/assets/[A-Z0-9]{8}-[A-Za-z0-9_-]{8}.js`，共 56 个）：
   - 扫描全部 JS chunk 的相对导入 `./X-HASH.js` 构建引用图；
   - 对 56 个哈希 chunk 做迭代不动点投票：其直接引用方（已归类）的领域多数票即为其领域；
   - 结果：56/56 全部解析到 R26（Mermaid 图表实现及共享运行时；例如 `MermaidRendererImpl` 直接引入多个哈希图表 chunk，其余为它们共同引用的运行时/工具分块），未解析 0。
5. 双哈希命名（如 `pieDiagram-E7YTZNPT-CD-4rxY-.js`）去掉末尾 `-HASH.js` 后按名称规则归 R26。

## 审计结果（本次运行快照）

| 指标 | 数值 |
|---|---|
| 资产条目 | 1854 |
| 归类到 R01–R40 | 1852 |
| 非代码元数据 | 2 |
| 未归类 | 0 |
| 纯哈希 chunk | 56（全部 → R26） |
| 未解析哈希 chunk | 0 |

类别分布：

| 类别 | 数量 |
|---|---|
| `js-view` | 798 |
| `syntax` | 332 |
| `js-state` | 169 |
| `icon` | 136 |
| `locale` | 78 |
| `font` | 77 |
| `theme` | 66 |
| `vendor` | 57 |
| `hash-chunk` | 56 |
| `media` | 47 |
| `css` | 23 |
| `worker` | 11 |
| `metadata` | 2 |
| `html` | 2 |

无提取资产的领域：R29（后端核心）、R30（后端命令面）、R37（测试与验证基建）、R38（Mock 数据）、R39（文档与资产覆盖审计）。这些领域由源码/文档/测试构成，不含 bundle 分块。R31（后端会话流式引擎）承接了未被领域规则命中的前端通用工具 chunk（78 条）。

## 文档状态核验

- 判定规则：`docs/research/NN-*.md` 存在记 research；`docs/subsystems/NN-*.md` 存在记 subsystem；两者都存在为 `complete`，仅其一为 `partial`，否则 `missing`。
- 生成方式：
  - `node tools/audit-coverage.mjs --write` 写入 `docs/COVERAGE.md`；
  - `node tools/audit-coverage.mjs --write-index` 写入 `docs/INDEX.md`；
  - `node tools/audit-coverage.mjs --json` 输出完整 JSON（含各领域 `keys` 原始条目清单）。
- 快照时磁盘上已有部分成员完成文档；其余成员仍在并行写入，最终状态以重新运行 `--write` / `--write-index` 后的 `docs/COVERAGE.md` 与 `docs/INDEX.md` 为准。

## 结论与遗留

- 资产归类无遗漏（1852 + 2 = 1854），哈希 chunk 全部可追溯。
- 分类为启发式规则：通用 UI 基础件、通用 hook、纯工具在 R03/R05/R31 之间按约定划分，可能存在主观边界；规则集中在 `tools/audit-coverage.mjs` 的 `RULES`/`VENDOR_DOMAINS`/`WORKER_DOMAINS`，可审计、可修改。
- 未发现需要新增排除项的其他非代码条目。

## T30 收敛（2026-12-29）

- `DOMAINS` 新增 `41 llm-providers`（LLM Providers / API Keys）与 `42 get-started`（Get Started 页面），登记表与矩阵渲染改为按领域数动态输出（R01–R42 / S01–S42）。
- `tools/audit-coverage.mjs` 解析原版 bundle 根目录时支持 `COPILOT_EXTRACTED_DIR`、仓库根 `github-app-no-soure/`、以及同级 `github-copilot-opensoure` 检出目录，使 worktree 内也能运行。
- 重跑 `node tools/audit-coverage.mjs --write --write-index`：资产归类仍为 1852 + 2 非代码元数据 + 0 未归类（R41/R42 资产数为 0），文档状态 complete 40 / partial 1（S41 仅 subsystem）/ missing 1（S42）；S42 文档由对应任务分支合并后重跑即可转 complete。
- 根 `README.md` / `README-ZH.md` 中过期的 `rebuilt/` 路径已改为实际的 `frontend/`、`backend/`、`shared/`；新增 `scripts/`、`tools/`、`docs/`、`frontend/`、`backend/`、`shared/` 等目录 README。
