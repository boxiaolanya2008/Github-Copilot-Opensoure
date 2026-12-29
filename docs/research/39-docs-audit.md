# 39 文档与资产覆盖审计 — 调研报告

## 目标与范围

审计 `github-app-no-soure/` 下的全部来源资产，确认每个文件归属到 40 个还原领域（worker-01..40）之一，
或明确标记为「非代码元数据 / 运行时产物」，并检查每个领域的 `docs/research/<id>-<slug>.md` 与
`docs/subsystems/<id>-<slug>.md` 是否存在。

数据来源：

- `files/github-exe-extracted/_report.json`：1854 条解压资产记录（含原始/压缩字节数）。
- `files/github-exe-extracted/` 实际目录：1855 个文件（1854 条记录 + `_report.json` 本身），包含
  `assets/` 1687 个文件、9 个图标/素材目录与根级 HTML/CSS/JSON。
- `files/` 与 `github-app-no-soure/` 根目录：探测脚本、截图、`assets_list.json`、`edge-profile*`、
  `session.db`、`events.jsonl`、`checkpoints/`、`inuse.*` 等辅助文件（共 2968 个，含 `files/node_modules` 20 个）。

## 审计方法

审计脚本 `tools/audit-coverage.mjs`（Node 纯 ESM，无第三方依赖）按以下顺序分类：

1. **内容签名**（仅 JS，用于语法/主题/语言包与静态库的精确识别）：
   - 语言包（CLDR/Intl 数据）：`var e=[` 后接数字串，或等价 re-export shim；另识别 `Object.defineProperty` 包裹的 `EnUs` 变体。
   - 主题：包含 `"tokenColors"` 或 `"colors":{"activityBar"` 的 JSON 主题对象。
   - Shiki 语法：包含 `"displayName"` 且出现 `"patterns"` / `"scopeName"` / `"fileTypes"`，或 `foldingStartMarker` + `patterns` 语法结构。
   - CodeMirror legacy 模式：`startState` / `copyState` / `skipToEnd` / `simple-mode` 导入。
   - re-export shim：解析 `import{...}from"./TARGET.js";export{... as NAME}`，仅当目标 chunk 本身是语法块时归 40
     （如 `javascript-BRzqD9BA.js` → jsonld）；否则交回文件名规则（Mermaid 图种 shim 归 26、katex 归 26 等）。
   - Web Worker：文件名含 `.worker-<hash>.js`，按名称映射到所属领域。
   - WASM 二进制内嵌模块（`Uint8Array.from(atob(...))`）与字体子集模块归入静态库。
2. **纯哈希命名 chunk 专项**：路径匹配 `/assets/[A-Z0-9]{8}-*.js` 的 56 个文件单列，不参与文件名规则。
   先扫描全部 `/assets/*.js` 的静态导入、动态 `import()` 与 `assets/*.js` 预加载引用，构建「被导入 chunk → 导入方列表」
   反向索引；再用迭代不动点把导入方所属领域（含其他哈希 chunk）按多数投票归属，并列/无导入方记为未覆盖。
   同时从 `export{...}` 提取导出符号，区分「图种实现」与「共享运行时工具」。
3. **目录规则**：图标目录（`app-icons`、`canvas-icons`、`connector-icons`、`icons`、`mcp-icons`、`model-icons`、
   `universe-connectors`）、`featured-assets`、`images`、`favicon.png`、`vite.svg` 归 worker-40 静态素材目录；
   `index.html` / `blank.html` 归 01；`first-paint-theme.*` 归 03；`license-notices.json` 与
   `.build-fingerprint` 标记为非代码元数据。
4. **文件名规则**：`DOMAIN_RULES` 有序正则表，按 40 个领域的来源切片匹配组件/模块/stores/hooks；
   规则按「具体优先于宽泛」排序（例如 `terminal-*` 先于 `session*`，`composer*` 先于 `markdown*`）。
5. **兜底**：纯哈希命名的 JS 块若导入 `vendor-mermaid` 归 26、导入 `dist-*`/`vendor-*` 归 40 静态库；其余保持未归类。

辅助文件单独审计：`files/` 下的探测/服务/解包脚本与截图归 worker-37 验证基建；`assets_list.json` 归 worker-39；
`edge-profile*`、`files/node_modules`、`transcript-images`、`workspace.yaml`、`events.jsonl`、`session.db`、
`checkpoints/`、`inuse.*` 归运行时产物（非应用代码）。

## 统计结果

| 类目 | 数量 |
|---|---:|
| js-component（视图/组件/模块） | 892 |
| js-syntax（Shiki 语法与语法 re-export） | 235 |
| icon（图标目录） | 136 |
| js-legacy-syntax（CodeMirror 语法模式） | 99 |
| js-locale（语言包/CLDR 数据） | 79 |
| font（woff/woff2/ttf） | 76 |
| js-vendor（vendor-*/dist-*/第三方） | 70 |
| js-theme（主题） | 65 |
| js-state（store/schema/状态辅助） | 56 |
| js-hash-chunk（纯哈希命名 chunk） | 56 |
| media（图片/模型/视频） | 47 |
| css | 23 |
| js-worker（Web Worker） | 11 |
| js-mermaid（Mermaid 图块包装） | 5 |
| html | 2 |
| build-meta（`.build-fingerprint`） | 1 |
| data-legal（`license-notices.json`） | 1 |
| **合计** | **1854** |

- 归属到 40 个领域的资产：1852；非代码元数据：2；未归类/未覆盖：0。
- 源资产最大的领域：40 图标/字体/主题/语法目录 791、26 Markdown/图表 178（含 56 个 Mermaid 哈希 chunk）、
  36 原生仿真层 94、03 设计系统 86、19 工作流/软件工厂 74。
- 37/38/39 在 `github-exe-extracted` 中无独占资产（37 对应 `files/` 探测脚本，38 复用 shared mock 与图标/连接器目录，
  39 对应 `_report.json` 与 `assets_list.json`）。
- 辅助文件 2968 个：运行时产物 2934（`edge-profile*` 2922、`transcript-images` 5、其余运行态文件 7）、探测脚本/配置 8、
  探测截图 5、审计索引 1（`assets_list.json`）。

## 纯哈希命名 chunk 结论（56）

- 56 个 chunk 全部被至少 1 个其他 chunk 导入，按导入方领域多数归属后全部收敛到 **26 Markdown 渲染与图表**：
  - 33 个图种实现：`railroad`、`block`、`xychart`、`info`、`state`、`cynefin`、`er`、`sankey`、`wardley`、`radar`、
    `agentflow`、`timeline`、`eventmodeling`、`treemap`、`swimlane`、`mindmap`、`venn`、`sequence`、`journey`、`packet`、
    `flowchart`、`gitGraph`、`usecase`、`architecture`、`requirement`、`classDiagram`、`kanban`、`ishikawa`、`treeView`、
    `pie`、`gantt`、`c4`、`quadrantChart`。
  - 23 个共享运行时工具（单字母导出，被多个图块复用），其中 `RZSVICHU`（42 个导入方）、`ND66TM4A`（38）、
    `DKTLEL5E`（30）、`GUJTEFZK`（23）、`HWDLEDTA`（19）、`VMV7XPHP`（14）为高复用核心。
- 3 个共享工具（`EJ5KOXYD`、`GUJTEFZK`、`ND66TM4A`）同时被 `useCommentImageUpload-*.js`（22 通知/评论图片上传）导入，
  但主引用方均为 26（5:1、22:1、37:1），不构成无主文件。
- 未覆盖（无导入方）0 个；歧义 0 个。建议 worker-26 在实现说明中显式认领这 56 个 chunk 为 Mermaid 渲染范畴。

## 结论

1. 1854 条提取资产中 1852 条落入明确的领域或静态目录，2 条元数据，未覆盖 0 条。
2. 多领域重叠的源文件按「主导导入方 / 任务书主责领域」单一归属，避免重复计数；例如 `skill-mentions` 归 09 输入框、
   `useIssueResourceSubscription` 归 14 PR、`vendor-mermaid` 及 56 个哈希 chunk 归 26、`vendor-react` 归 01 壳层。
3. 每个领域文档是否就绪由脚本实时检查 `docs/research/<id>-<slug>.md` 与 `docs/subsystems/<id>-<slug>.md`，
   结果写入 `docs/COVERAGE.md` 与 `docs/INDEX.md`；当前 40/40 全部 complete。

## 复现

```bash
node tools/audit-coverage.mjs            # 人类可读摘要（含 56 个 hash chunk 逐条归属）
node tools/audit-coverage.mjs --markdown # 生成 docs/COVERAGE.md 用覆盖矩阵与 hash chunk 表
node tools/audit-coverage.mjs --json     # 机器可读 JSON（extracted.hashChunks / uncoveredHashChunks）
```
