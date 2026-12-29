# 42 — Get Started（调研）

来源只读目录：`github-app-no-soure/files/github-exe-extracted/assets/`。

## 源切片

| 源 chunk | 导出 / 符号 | 作用 |
|---|---|---|
| `HomeView-ChwOEFyF.js` | `Oi` 清单项定义、`Ai`（清单项）、`ji`（Get started 清单区）、`di` / `ui`（Invertocat 场景） | 首页内嵌的 Get started 清单：7 个步骤、进度条、Completed 折叠、Dismiss |
| `OnboardingWaveCanvasImpl--wD22wFS.js` | `default` | 引导页波浪 Invertocat 3D 场景（glb `invertocat-wave-DMKmGklN.glb`、Circle 模板、WebGL 上下文恢复） |
| `OnboardingWaveCanvas-D-3YZRg8.js` / `OnboardingWaveCanvas-DuNTnaZm.js` | 懒加载包装 | 场景懒加载与降级占位 |
| `onboardingStore-D0c5WrQK.js` / `onboardingStore-a7oojQu4.js` | `t` / `useOnboardingStore` | `copilot-onboarding` 持久化 store（`hasCompletedOnboarding`、version 2） |
| `settingsSections-BTvW3YLw.js` | `onboardingChecklist` | 设置项：`Getting started checklist` / `Show the getting started checklist on the home screen.` |
| `useWebSocketTransport-B_zITPWP.js` | `onboarding-checklist` store | 清单完成/隐藏状态持久化（`completed`、`dismissed`、`includeAddProject`、`eligible` 等） |
| `UnifiedProjectOnboarding-BTZKBKnw.js` | 共用向导步骤按钮 | `Back` / `Continue` / `Next` / `Skip` / `Done` 文案与 steps 导航控件 |

注：`CloudProjectsSettingsView-DKIUWqBb.js` 中的 `Get started` 属于设置页云项目引导卡片（`Set up your first project`），与本页无关。

## 原版 Get started 清单结构（逐字取自 HomeView）

- 区块：`<section aria-labelledby="home-onboarding-checklist-title" className="mt-12 rounded-large border border-default p-4 ...">`，`data-home-onboarding-checklist`。
- 标题：`<h2 id="home-onboarding-checklist-title" className="text-title-small font-semibold text-default">Get started</h2>`。
- 进度：`role="progressbar"`，`sr-only` 标签 `Getting started progress`，成功勾选图标 + 进度条 + `{d} of {f} complete`。
- 隐藏按钮：`aria-label="Dismiss getting started checklist"`，toast 文案 `Checklist hidden` / `You can restore it anytime from settings.`，动作 `Open settings`。
- 清单项按钮：`aria-label={title}`、`data-completed`，左侧状态图标（未完成 `text-muted` / 完成 `text-success`，完成时标题 `text-muted line-through`），中间标题与描述，右侧 `mt-0.5 flex shrink-0 text-muted` 项图标。
- 推荐标记：`Suggested next` + 内嵌 `sr-only` 的 `. `。
- 读屏状态：`Completed. ` / `Not completed. `。
- 完成折叠：`data-completed-toggle` 按钮，文案 `Completed · {n}`，点击展开已完成项列表。

## 清单项（逐字）

| id | title | description | 原版图标别名 | 重建路由 |
|---|---|---|---|---|
| `add-project` | `Add a project` | `Connect a GitHub repository or folder` | `cn` | `/new` |
| `start-session` | `Start a session` | `Ask Copilot to build, fix, or explain something` | `an` | `/new` |
| `open-canvas` | `Open a terminal or browser` | `Run commands or preview your app` | `mn` | `/workspaces` |
| `create-pr` | `Create a pull request` | `Ship a session's changes for review` | `K` | `/pulls` |
| `agent-merge` | `Turn on agent merge` | `Let Copilot get a pull request ready to merge` | `on` | `/pulls` |
| `create-canvas` | `Create your own canvas` | `Build a custom canvas with /create-canvas` | `G` | `/spaces` |
| `customize` | `Customize the app` | `Connect your tools and add skills` | `ln` | `/extensions` |

原版图标为 16px 线性图标；重建版映射到 `features/home/icons` 的对应图标（Repo / Chat / Terminal / PullRequest / Branch / Computer / Sliders）。

## 原版向导按钮（取自 UnifiedProjectOnboarding / OnboardingWaveCanvas）

- `Back`、`Continue`（`UnifiedProjectOnboarding-BTZKBKnw.js` 向导步骤按钮）。
- 波浪场景点击按钮：`aria-label="GitHub logo, play wave animation"`（`OnboardingWaveCanvasImpl--wD22wFS.js`）。

## 组件映射

| 原版 | 重建位置 |
|---|---|
| `ji`（Get started 清单区） | `frontend/src/features/getStarted/GetStartedChecklist.tsx` |
| `Oi`（清单项定义与图标） | `shared/src/domain/search.ts` `HOME_CHECKLIST_ITEMS` + `frontend/src/features/getStarted/checklistConfig.tsx` |
| `Ai`（清单项按钮） | `GetStartedChecklist.tsx` 内 `ChecklistItem` |
| `OnboardingWaveCanvasImpl` | `frontend/src/features/onboarding/OnboardingWaveCanvas.tsx`（装饰复用） |
| `onboardingStore` | `frontend/src/features/onboarding/onboardingStore.ts` |
| 独立页面（重建新增路由） | `frontend/src/features/getStarted/GetStartedView.tsx` → `frontend/src/pages/GetStartedPage.tsx`，路由 `/get-started` |
