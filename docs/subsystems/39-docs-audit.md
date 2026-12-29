# 39 文档与资产覆盖审计（子系统）

## 职责

维护 `tools/audit-coverage.mjs` 与 `docs/COVERAGE.md`，把 `github-app-no-soure/` 中的每个来源资产映射到
40 个还原领域或静态素材/非代码类别，对纯哈希命名 chunk 做导入/导出反查归属，检查每个领域的 research 与
subsystem 文档是否就绪，并输出未覆盖/待补清单。

## 成员

- worker-39（owner）：`tools/audit-coverage.mjs`、`docs/COVERAGE.md`、`docs/research/39-docs-audit.md`、
  `docs/subsystems/39-docs-audit.md`、`docs/INDEX.md`、`CHANGELOG.md`。

## 入口与用法

`tools/audit-coverage.mjs` 是零依赖 Node ESM 脚本，从仓库根解析 `github-app-no-soure/files/github-exe-extracted/_report.json`：

```bash
node tools/audit-coverage.mjs             # 文本摘要：类目计数、领域表、56 个 hash chunk 归属、辅助文件分组
node tools/audit-coverage.mjs --json      # 完整 JSON（extracted / hashChunks / uncoveredHashChunks / domains / auxiliary）
node tools/audit-coverage.mjs --markdown  # 覆盖矩阵 + 纯哈希 chunk 表 Markdown
```

退出码为 0；任何领域文档缺失只体现在输出的 `docStatus`（`complete` / `partial` / `missing`）与
`docStatusCounts` 中，不中断执行。

## 分类模型

- **类目**：`js-component`、`js-state`、`js-syntax`、`js-legacy-syntax`、`js-theme`、`js-locale`、`js-vendor`、
  `js-worker`、`js-mermaid`、`js-hash-chunk`、`js-unclassified`、`css`、`icon`、`font`、`media`、`html`、`build-meta`、`data-legal`。
- **领域规则**：`DOMAINS`（40 条元数据：id、slug、标题、成员）与 `DOMAIN_RULES`（有序正则表，大小写不敏感匹配）。
  规则顺序即优先级，修改规则时需保持具体规则在宽泛规则之前。
- **内容签名**：`detectSyntaxChunk` 通过内容识别语言包、主题、Shiki 语法与 CodeMirror legacy 模式；
  `parseReexportShim` 识别 re-export shim，仅当目标 chunk 是语法块时归 40，否则继续走文件名规则。
- **纯哈希命名 chunk**：`HASH_CHUNK_KEY_RE = /^\/assets\/[A-Z0-9]{8}-[A-Za-z0-9_-]+\.js$/` 命中的文件先跳过规则分类，
  在 `buildImporterIndex` 扫描所有 JS 的导入/预加载引用后，按迭代不动点用导入方领域多数归属；无导入方或并列记为未覆盖。
  每个 chunk 输出 `path`、`assignedDomain`、`status`、`importerCount`、`importerDomains`、`unassignedImporters`、
  `importerSamples`、`exports`、`role`。归属成功的计入对应领域（类别 `js-hash-chunk`），失败进入 `unclassified`。
- **静态目录规则**：`classifyDirectoryAsset` 处理图标/素材目录、根级 HTML/CSS/JSON 与元数据文件。
- **未归类/非代码**：`license-notices.json` 与 `.build-fingerprint` 带 `nonCode: true` 单独列在 `extracted.nonCode`。
- **辅助文件**：`auditAuxiliary` 扫描 `github-app-no-soure/` 中提取目录以外的文件，按 `probe-script`、`probe-screenshot`、
  `audit-index`、`runtime-artifact` 分组；`files/node_modules` 只计数不逐文件展开。

## 文档联动

- `docs/COVERAGE.md`：覆盖矩阵、56 个纯哈希 chunk 明细表与「未覆盖/待补」一节，数据由 `--markdown` / `--json` 生成后写入。
- `docs/INDEX.md`：01–40 子系统登记表，文档状态与覆盖矩阵保持一致。
- `docs/research/39-docs-audit.md`：审计方法与结论的研究记录。

## 验证

```bash
node tools/audit-coverage.mjs --json | node -e "let s='';process.stdin.on('data',c=>s+=c).on('end',()=>{const r=JSON.parse(s);console.log(r.extracted.reportEntries, r.domains.length, r.extracted.hashChunkCount, r.extracted.uncoveredHashChunks.length, r.extracted.unclassifiedCount)})"
```

预期输出 `1854 40 56 0 0`，且 `assignedCount + unclassifiedCount + nonCode.length` 等于 1854（当前 1852 + 0 + 2）。
