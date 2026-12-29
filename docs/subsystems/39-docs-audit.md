# 39 — 文档与资产覆盖审计（docs-audit）

成员：redo-39。归属文件：`tools/audit-coverage.mjs`、`docs/COVERAGE.md`、`docs/INDEX.md`、`docs/research/39-docs-audit.md`、`docs/subsystems/39-docs-audit.md`、`CHANGELOG.md`。

## 组成

### `tools/audit-coverage.mjs`

Node 纯 ESM（零依赖）脚本，读取 `github-app-no-soure/files/github-exe-extracted/_report.json` 并对 `/assets/` 分块内容与相对导入图做审计。

CLI：

| 参数 | 行为 |
|---|---|
| （无参数） | 输出文本摘要：总计、类别计数、各领域资产数与文档状态、哈希 chunk 统计、未归类清单 |
| `--json` | 输出完整 JSON 报告 |
| `--markdown` | 输出 `docs/COVERAGE.md` 内容到 stdout |
| `--write` | 写入 `docs/COVERAGE.md` |
| `--write-index` | 写入 `docs/INDEX.md`（按磁盘实际 research/subsystem 文件判定状态） |

JSON 字段：

| 字段 | 说明 |
|---|---|
| `totals` | `entries`/`ok`/`fail`/`assigned`/`metadata`/`unclassified`/`totalComp`/`totalRaw` |
| `categories` | 类别 → 数量（`js-view`/`js-state`/`vendor`/`worker`/`syntax`/`theme`/`locale`/`css`/`icon`/`font`/`media`/`hash-chunk`/`html`/`metadata`） |
| `domains[]` | 每个 R01–R40：`id`/`code`/`slug`/`title`/`member`/`assets`/`categories`/`status`/`research`/`subsystem`/`keys` |
| `unclassified[]` | 未归类的条目（当前为空） |
| `metadata[]` | 非代码元数据（`.build-fingerprint`、`license-notices.json`） |
| `hashChunks[]` | 56 个纯哈希 chunk：`key`/`domain`/`importers` |
| `uncoveredHashChunks[]` | 未解析哈希 chunk（当前为空） |
| `docs` | `research`/`subsystems` 编号文档映射 |

### `docs/COVERAGE.md`

由脚本生成，包含：总计、类别统计、R01–R40 领域矩阵（成员、文档链接/状态、资产数、类别分布）、56 个哈希 chunk 明细与解析领域、未归类清单（无）、非代码元数据、文档状态汇总、归类规则摘要。

### `docs/INDEX.md`

由 `--write-index` 生成（v2 登记表）：

- S00 `research/ASSET-INVENTORY.md`（原始资产清单）；
- S90 `COVERAGE.md`、S91 `ISSUES.md`、S92 `PR.md`、S93 `PLAN.md`、S94 `SPEC.md`；
- S01–S40 领域行：成员 `redo-NN`、领域名、状态（`complete`/`partial`/`missing`，按磁盘 `docs/research/NN-*.md` 与 `docs/subsystems/NN-*.md` 判定）、research 与 subsystem 链接。

## 数据流

```
_report.json ──┐
               ├─► classify（静态规则 + 内容特征 + 名称规则）──► domain/category/totals
assets/*.js  ──┘        │
                        ├─► 相对导入图 → 56 纯哈希 chunk 不动点投票 → R26
docs/research/NN-*.md ──┴─► 文档状态 → docs/INDEX.md
docs/subsystems/NN-*.md
```

## 维护约定

- 资产、领域文档或 `_report.json` 变化后重新运行：
  - `node tools/audit-coverage.mjs --write`
  - `node tools/audit-coverage.mjs --write-index`
- 新增/调整归类规则只改脚本内 `RULES`、`VENDOR_DOMAINS`、`WORKER_DOMAINS`、`classifyNonAssetEntry`、`detectSpecialContent`，保持未归类为 0 或明确列出未归类项。
- 本领域不修改任何业务代码、样式、`docs/research` 或 `docs/subsystems` 下其他成员的文档。
- T30（2026-12-29）：`DOMAINS` 已登记 S41 `llm-providers` 与 S42 `get-started`（资产数均为 0）；渲染标题/汇总按领域数动态生成；bundle 根目录支持 `COPILOT_EXTRACTED_DIR` 与同级主仓库回退，worktree 可直接运行。当前磁盘状态：complete 40 / partial 1（S41）/ missing 1（S42），S42 合并后重跑 `--write --write-index`。
