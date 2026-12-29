# Subsystem 42 — Get Started

独立的 `/get-started` 路由页面，复用原版首页 Get started 清单的文案、结构、进度与 `OnboardingWaveCanvas` 装饰。

## 文件

| 路径 | 作用 |
|---|---|
| `frontend/src/features/getStarted/GetStartedView.tsx` | 页面骨架：`OnboardingWaveCanvas` 装饰、`Get started` 标题、`Getting started checklist` 副标题、`Back` / `Continue` 按钮 |
| `frontend/src/features/getStarted/GetStartedChecklist.tsx` | 清单区：进度条（`Getting started progress`、`{n} of {total} complete`）、未完成项（首项标 `Suggested next`）、`Completed · {n}` 折叠、读屏 `Completed. ` / `Not completed. ` |
| `frontend/src/features/getStarted/checklistConfig.tsx` | 清单项 id → 路由与图标映射 |
| `frontend/src/features/getStarted/index.ts` | barrel 导出 |
| `frontend/src/pages/GetStartedPage.tsx` | 页面默认导出，渲染 `GetStartedView` |
| `frontend/src/router/paths.ts` | `PATHS.getStarted = '/get-started'` |
| `frontend/src/router/routes.tsx` | 在 `*` 之前注册 `<Route path="get-started" element={<GetStartedPage />} />` |
| `docs/research/42-get-started.md` | 原版字符串、出处 chunk 与组件映射 |

## 路由与入口

- 路由：`/get-started`（`PATHS.getStarted`），页面组件 `GetStartedPage`。
- 壳层入口（由 S01 壳层 worker 加入）：侧栏 `Get started` 项指向 `/get-started`。
- 页面内按钮：
  - `Back`：历史栈可回退时 `navigate(-1)`，否则回 `/`。
  - `Continue`：跳转到第一个未完成清单项对应的路由；全部完成时回 `/`。
- 清单项点击跳转：`add-project` → `/new`，`start-session` → `/new`，`open-canvas` → `/workspaces`，`create-pr` → `/pulls`，`agent-merge` → `/pulls`，`create-canvas` → `/spaces`，`customize` → `/extensions`。

## 进度计算

与首页清单保持同一口径：`sessionStore.sessions.size > 0` 记 `start-session` 完成；`workspaceStore.workspaceOrder.length > 0` 或 `repositoryStore.repositories.length > 0` 记 `add-project` 完成。其余项保持未完成。数据来自 `shared/src/domain/search.ts` 的 `HOME_CHECKLIST_ITEMS`。

## 文案约束

页面所有英文文案逐字来自原版 bundle：`Get started`、`Getting started checklist`、`Getting started progress`、`{n} of {total} complete`、`Suggested next`、`Completed · {n}`、`Completed. ` / `Not completed. `、7 个清单项标题与描述、`Back`、`Continue`。未新增自创文案。

## 验收

1. `npx tsc --noEmit -p frontend/tsconfig.json` 通过。
2. `npm run build -w frontend` 通过（可报告环境限制）。
3. 访问 `/get-started` 渲染 `data-get-started-view` 容器、`OnboardingWaveCanvas`、`Get started` 标题、进度条（`aria-label="Getting started progress"`）与 `Back` / `Continue` 按钮。
4. 点击清单项跳转到对应路由；`Back` / `Continue` 行为符合上节。
5. `docs/research/42-get-started.md` 与 `docs/subsystems/42-get-started.md` 已登记（索引由文档 worker 加入 `docs/INDEX.md`）。
