# S97 子系统 — 第九轮（R9）交付汇总与残余差异

调研记录：`docs/research/97-round9-summary.md`。范围：只汇总文档，不改动 `frontend/`、`backend/`、`shared/`、`desktop/` 源码。

## 1. 职责

- 记录第九轮 A（登录/设备码/模型提供商/设置侧栏/状态栏）、B（对话滚动/对话行/目录树/折叠动画/Library/@/输入栏/diff 卡片/i18n）、C（Pull requests 页签、桌面标题栏双击）、D（模型提供商核对、全局回归、文档收尾、视觉终验）四域任务的交付物、GitHub issue/PR 编号与状态。
- 如实列出截至收尾时的未合并分支、未覆盖项与仍存差异，供协调者合并后核对。

## 2. 交付边界

| 域 | 计划文档编号 | 主要落盘位置 |
|---|---|---|
| A 域 | S94（`docs/research|subsystems/94-*`） | `frontend/src/features/auth/**`、`frontend/src/pages/SignInPage.tsx`、`frontend/src/features/modelProviders/**`、`frontend/src/features/settings/**`、`frontend/src/features/conversation/ConversationStatusBar.tsx`、`backend/src/github/**`、`frontend/src/i18n/**` |
| B 域 | S95（`docs/research|subsystems/95-*`） | `frontend/src/features/conversation/**`、`frontend/src/features/composer/**`、`frontend/src/features/diff/**`、`frontend/src/pages/ChatDetailPage.tsx`、`frontend/src/features/chats/**`、`frontend/src/features/workspaces/**`、`frontend/src/i18n/**` |
| C 域 | S96（`docs/research|subsystems/96-*`） | `frontend/src/features/pullRequests/PullRequestListView.tsx`、`frontend/src/pages/PullsPage.tsx`、`desktop/main.cjs`、`desktop/preload.cjs`、`frontend/src/features/window/index.tsx`、`frontend/src/shell/**` |
| D 域 | S97（本文件与 research 97） | `README.md`、`README-ZH.md`、`docs/ISSUES.md`、`docs/PR.md`、`docs/research|subsystems/97-*`、`docs/qa/round9*` |

`tools/audit-coverage.mjs` 的 DOMAINS 登记（S94–S96）与 `docs/INDEX.md` / `docs/COVERAGE.md` 由 R9-A-11 独占；本任务不改这三个文件，合并后由协调者重跑 `node tools/audit-coverage.mjs --write --write-index` 将 94/95/96 文档标为 complete。

## 3. 验收与检查命令

```bash
npm run typecheck
npm run build
npm test
node tools/css-verify.mjs
node tools/audit-coverage.mjs --write --write-index
gh issue list --limit 100 --state all
gh pr list --limit 100 --state all
```

本任务只执行过 `gh` 只读查询与文档检查，未运行上述全量测试；全量回归结果以 R9-D-02（`docs/qa/round9/regression.md`）为准。

## 4. 残余差异

详见 `docs/research/97-round9-summary.md` 第 4 节；收尾时未完成或未合并的任务、文档 INDEX 中 94/95/96 的 missing 状态均在 research 文档中逐条列明。
