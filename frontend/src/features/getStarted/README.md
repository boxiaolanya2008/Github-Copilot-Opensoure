# features/getStarted

独立的 `/get-started` 页面组件，文案与结构取自原版 `HomeView-ChwOEFyF.js` 中的 Get started 清单与 `OnboardingWaveCanvasImpl--wD22wFS.js` 的波浪画布。

- `GetStartedView.tsx`：页面骨架，含 `OnboardingWaveCanvas` 装饰、`Get started` 标题、`Back` / `Continue` 按钮。
- `GetStartedChecklist.tsx`：清单区（`Getting started progress` 进度条、`{n} of {total} complete`、`Suggested next`、`Completed · {n}` 折叠、`Completed. ` / `Not completed. ` 读屏文案）。
- `checklistConfig.tsx`：清单项到路由（`/new`、`/workspaces`、`/pulls`、`/spaces`、`/extensions`）与图标的映射。

页面由 `frontend/src/pages/GetStartedPage.tsx` 默认导出，路由 `/get-started` 注册在 `frontend/src/router/routes.tsx`，路径常量 `PATHS.getStarted` 位于 `frontend/src/router/paths.ts`。
