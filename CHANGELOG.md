# Changelog

All notable changes to the reconstruction workspace are recorded here.

## [2.1.0] - 2026-12-29 — 设置弹窗化 + 原版 CSS 可读性重写

### Changed
- 设置改为模态弹窗（fix-settings）：覆盖在当前页面之上的居中 dialog + 半透明遮罩，底层页面保持渲染；左列账户/搜索/分区/仓库，右列标题 + 关闭 X + 滚动内容；齿轮按钮/命令面板/Ctrl+, / 直接访问 `/settings` 均可打开，X/Esc/点击遮罩关闭并回到原页面；滚轮悬停弹窗任意区域（含左列与遮罩）都能滚动内容区，支持 PageUp/PageDown/方向键。
- 原版 CSS 可读性重写（css-01..css-20）：22 个原版压缩单行 CSS 整理为多行可读格式（2 空格缩进、每条声明一行、`prop: value` 单空格、规则间空行、嵌套 at-rule 递归缩进）；只改排版，选择器/类名/属性/值/颜色/变量/url/注释一律不变。
- 最大的 `App-qt0aIhk0.css`（828KB）拆为 8 个自平衡的 `@layer utilities { ... }` 分片、`main-DsiH8pLb.css`（95KB）拆为 2 个分片，由 `frontend/src/styles/original/index.css` 按原顺序导入；同名 @layer 块按 CSS 规范追加到同一层，语义等价。

### Added
- `tools/css-verify.mjs`（CSS 语义校验：与 git HEAD 原版对比 token 流，支持分片 @layer 合并归一化；`--list` / `--json`），当前 23/23 PASS。
- `docs/CSS-REWRITE.md`、`frontend/src/styles/README.md`、`docs/subsystems/03-css-formatting.md`（拆分规则、格式化规范、校验方法与文件清单）。

## [2.0.0] - 2026-12-29 — v2 推翻重建（忠实还原）

### Changed
- 推翻 v1 自创界面/主题/侧栏/英文新文案：清空 v1 的 `shared/ backend/ frontend/ tests/ scripts/ tools/` 源码与全部 v1 文档，仅保留工作区约定文件、原版素材与最小基线。
- v2 保真基线：原版 22 个 CSS 复制到 `frontend/src/styles/original/`，原版静态素材（app-icons、canvas-icons、connector-icons、featured-assets、icons、images、mcp-icons、model-icons、universe-connectors、favicon、first-paint-theme.*、assets/ 字体与图片）复制到 `frontend/public/`；线协议恢复为原版 flat envelope（`{type, request_id, ...params}` / `{request_id, data}` / `{request_id, error, error_code, data:null}`）。
- `docs/PLAN.md`、`docs/SPEC.md` 升级为 v2：视觉/结构/文案以 `github-app-no-soure/files/github-exe-extracted` 原版为唯一来源，仅对代码标识符做领域化重命名。
- 40 个成员 `redo-01..redo-40` 按 R01–R40 领域切片并行还原（边读原版 bundle 分块边写代码与文档），产出 `docs/research/NN-*.md` 与 `docs/subsystems/NN-*.md`。

### Added
- 2026-12-29: `tools/audit-coverage.mjs`（Node 纯 ESM，零依赖）：读取 `_report.json`（1854 条），按 R01–R40 归类资产，支持 `--json`、`--markdown`、`--write`、`--write-index`。
- 2026-12-29: 资产归类结果：1854 条 = 1852 条归类到 R01–R40 + 2 条非代码元数据（`.build-fingerprint`、`license-notices.json`）+ 0 条未归类；类别分布 `js-view` 798、`syntax` 332、`js-state` 169、`icon` 136、`locale` 78、`font` 77、`theme` 66、`vendor` 57、`hash-chunk` 56、`media` 47、`css` 23、`worker` 11、`html` 2、`metadata` 2。
- 2026-12-29: 56 个纯哈希命名 chunk（`/assets/[A-Z0-9]{8}-*.js`）通过相对导入关系迭代不动点投票全部解析到 R26（Mermaid 实现及共享运行时），未解析 0。
- 2026-12-29: `docs/COVERAGE.md`（覆盖矩阵，由 `--write` 生成）与 `docs/INDEX.md` 重写为 v2 登记表（S00 资产清单、S90–S94 跨领域文档、S01–S40 领域行：成员 redo-NN | 状态 | research 链接 | subsystem 链接，状态按磁盘实际文件判定，由 `--write-index` 生成）。
- 2026-12-29: `docs/research/39-docs-audit.md` 与 `docs/subsystems/39-docs-audit.md` 记录审计方法、分类规则、统计结果与维护约定。

## [Unreleased] — v1（已推翻）

### Added
- 2026-12-29: Workspace scaffolding (`LICENSE`, `README.md`, `README-ZH.md`, `AGENTS.md`, `CLAUDE.md`, `docs/INDEX.md`).
- 2026-12-29: Generated `docs/research/ASSET-INVENTORY.md` (1854 asset entries from `_report.json`).
- 2026-12-29: Phase 1 research — 30 read-only planner members surveying the extracted bundle.
- 2026-12-29: Workspace baseline for the TypeScript monorepo (`shared/`, `backend/`, `frontend/`, root `package.json`, `tsconfig.base.json`, `.gitignore`).
- 2026-12-29: Parallel reconstruction by 40 orchestrated members (T01–T40): shared protocol/domain/mock packages, Node.js WebSocket + SQLite backend commands, React/Vite frontend pages, features, stores and styles; identifiers renamed to domain semantics.
- 2026-12-29: Asset coverage audit tool `tools/audit-coverage.mjs` (Node ESM, no dependencies; supports `--json` and `--markdown`).
- 2026-12-29: `docs/COVERAGE.md` coverage matrix: 1854 extracted assets → 1852 assigned to 40 domains (incl. 56 pure-hash Mermaid chunks), 2 non-code metadata, 0 unclassified.
- 2026-12-29: `docs/research/39-docs-audit.md` and `docs/subsystems/39-docs-audit.md` documenting audit method, classification rules and conclusions.
- 2026-12-29: `docs/INDEX.md` expanded to the full 01–40 subsystem registry with member, status and research/subsystem document links.
- 2026-12-29: Pure-hash chunk audit — all 56 `/assets/[A-Z0-9]{8}-*.js` chunks resolved by import/export graph to domain 26, 0 uncovered.
- 2026-12-29: Re-export shim classification fixed — final totals 1852 assigned + 2 non-code metadata + 0 unclassified = 1854, 40/40 subsystem docs complete.
