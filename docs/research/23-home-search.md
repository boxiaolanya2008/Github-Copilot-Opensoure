# 23 — 首页 / 最近 / 全局搜索（调研）

来源只读目录：`github-app-no-soure/files/github-exe-extracted/assets/`。

## 源切片

| 源 chunk | 导出 | 作用 |
|---|---|---|
| `HomeView-ChwOEFyF.js` (89 KB) | `HomeView` | 首页根视图：`data-home-view` 容器、Invertocat 场景、`[data-home-prompt-container]`、composer 插槽、横幅插槽、页脚 `GitHub Copilot uses AI. Check for mistakes.` |
| `HomeComposer`（通过 `NewSessionComposer-1icX4weC.js` + `composer-DIv7Hazy.js` 引用） | — | 首页输入框 `data-prompt-composer-v2`、`data-invertocat-anchor` 占位符文本 |
| `HomeSectionHeader-G6GCFODO.js` | `t` | 区块标题（label / description / action / count / wrapActions） |
| `HomeOnboardingChecklist`（位于 HomeView 内） | — | “Get started” 清单：7 个步骤、进度、Completed 折叠、Dismiss |
| `HomePrereleaseNudgeBanner-CsrA6BTx.js` (20 KB) | `n` 模型促销、`r` Slack MCP 推荐、`t` Prerelease 提示 | 首页 `[data-home-banner]` 横幅 |
| `HomeLayoutPreview-fKvjvEul.js` | `default` Leva 预览、`HomeLayoutPreviewBanner` | 开发用布局预览；含默认促销常量 GPT-5.5 50% |
| `homeBannerFocus-DvwSnbBe.js` | store + focus 恢复 | 横幅 dismiss 冷却 4h / 7d，焦点回到 composer |
| `homePromptAnchor-Cqnfwp48.js` | 锚点测量 | 用 ResizeObserver + MutationObserver 计算 Invertocat 相对 composer 的定位 |
| `useHomeBackgroundSource-CbMMx4TY.js` | `HomeBackgroundStore` / hook | 壁纸选择（`appearance.wallpaper.*`）、`matchTheme`、`store_home_background` |
| `useHomeDirectoryCwd-BUZtdXY6.js` | `s` | 首页 cwd 默认值（Tauri 下取 home dir，否则 `/`） |
| `RecentWorkspacesView-uTwt-1A8.js` (84 KB) | `RecentWorkspacesView` 及 4 个单元格组件 | `/recent` 的 “Sessions” 表视图 |
| `recentItemsStore-Bsp4cucf.js` | `RecentItemsStore` | 最近访问条目（`recent-items`，version 1，上限 50，`kind:key` 键） |
| `SearchResultsAnnouncer-C31XW7W4.js` | `SearchResultsAnnouncer` | 搜索结果 aria-live 播报（300ms debounce，首次交互后播报） |
| `quickOpenConnectedRepos-JLRgLE9f.js` | hook | 从已连接仓库派生 `owner/repo` 索引 |
| `filterMatchHighlight-nfC_-7YE.js` | `filterMatchHighlight` | 单次匹配 `<mark className="rounded-small bg-accent-muted text-accent">` |
| `command-palette-Bl707qiR.js` / `menu-search-field-CgWpwXKT.js` | 快捷搜索对话框 | 搜索框结构、分组标题、空态与 `Search or paste a URL…` 文案 |
| `table-v2-BxQKtnvJ.js` | 表格原语 + 过滤胶囊 | 表头/行/单元格 class、`inline-flex min-w-0 max-w-full ...` 过滤胶囊 |

## 原版首页 DOM 结构（逐字取自 HomeView）

- 根：`<div className="relative h-full" data-home-view data-home-background?>`，内含 `<h1 className="sr-only">New</h1>`。
- 静态 Invertocat：`absolute inset-0 z-0 flex justify-center transition-opacity duration-300 ease-out motion-reduce:transition-none`，图标 `size=64 className="relative text-muted"`，`top = anchorTop - rootTop - 80 - 32`。
- 滚动容器：`relative flex h-full flex-col overflow-y-auto` + `data-home-scroll-container`。
- 顶栏：`pointer-events-auto sticky top-0 z-20`，view-header 为 `flex h-11 shrink-0 items-center gap-2 pr-[var(--view-header-trailing-inset,12px)] pl-[var(--content-leading-inset)]`（`border: false`）。
- 内容：`flex-1 flex flex-col px-8`；提示区：
  `mx-auto flex w-full max-w-4xl flex-col items-center @container pt-[calc(50vh-4.75rem)] has-[[data-home-banner]]:pt-[calc(50vh-6.25rem)]` + `data-home-prompt-container`。
- 内部 `<section className="relative mx-auto w-full max-w-[766px]">`：composer（复用 R10 `MessageComposer surface="home"`，外壳 `relative in-data-[home-background]:home-glass-composer` + `absolute inset-0 rounded-large bg-muted` 灰条，footer 位于灰条上、输入盒白底压于其上）→ 横幅（`relative z-raised mt-8` + `data-home-banner`）→ 清单（`mt-12 rounded-large border border-default p-4 in-data-[home-background]:home-glass-surface`）。
- 页脚：`mt-auto pt-8` + `text-center text-body-small text-muted pb-8` + `home-glass-footer-line` / `home-glass-footer-pill`，文案 `GitHub Copilot uses AI. Check for mistakes.`。

## 首页文案（逐字）

- 输入框 placeholder（单仓库 home 上下文）：`Ask anything or paste a URL. Use / for commands, & sessions, # issues…`
- 模型/模式行：`Computer`、`Chat`、`Default`、`Interactive`
- 页脚：`GitHub Copilot uses AI. Check for mistakes.`
- 清单：`Get started`、`Getting started progress`、`{n} of {total} complete`、`Dismiss getting started checklist`、`Suggested next`、`Completed · {n}`、`Completed. ` / `Not completed. `
- 清单项：
  - `Add a project` — `Connect a GitHub repository or folder`
  - `Start a session` — `Ask Copilot to build, fix, or explain something`
  - `Open a terminal or browser` — `Run commands or preview your app`
  - `Create a pull request` — `Ship a session's changes for review`
  - `Turn on agent merge` — `Let Copilot get a pull request ready to merge`
  - `Create your own canvas` — `Build a custom canvas with /create-canvas`
  - `Customize the app` — `Connect your tools and add skills`
- Prerelease 横幅：`Get new features first`、`Switched to Prerelease builds`、`You're on Prerelease`、`Couldn't switch to Prerelease`、`As GitHub staff, you can help test upcoming features before they ship by switching to Prerelease builds.`、`Thanks for helping us test. Your next update will be a Prerelease build.`、`Try again, or choose a channel in Settings.`、`Update channel`、`Stable` / `Polished releases, updated less often`、`Prerelease` / `Newest features first, with some rough edges`、`Channel: Stable`、`Close`、`Dismiss Prerelease builds suggestion`、`Wait for the channel switch to finish.`
- Slack MCP 推荐：`Connect to {appName}`、`Search messages, manage channels, and share updates right from your chats.`、`Install`、`Slack MCP` / `Connect Slack to your chats`、`GitHub app for Slack` / `Connect GitHub to your Slack chats`。

## 最近视图（RecentWorkspacesView）

- 顶栏标题 `Sessions`，右侧 `Automatic cleanup`、`Session actions`（`data-testid="recent-workspaces-actions-button"`）。
- 过滤栏：`id="manage-sessions-filter-panel" className="mx-3 mt-3 mb-1 rounded-medium border border-muted bg-muted px-2 py-2"`，搜索框 `aria-label="Search sessions"`、`placeholder="Search…"`、`data-session-search-input`。
- 过滤胶囊（`showIcons`、`supportsExclusion`）：`Type`（Repository session / Chat / Project）、`Status`（Active / Archived）、`State`（Open / Draft / Merged / Closed / No pull request）、`Repository`、`Environment`（Cloud / Local / Worktree）、`Pinned`（Yes / No），清除按钮 `Clear`。
- 表格：`aria-label="Sessions table"`，滚动区 `isolate h-full overflow-auto ...`；表头列顺序（默认裁剪后）：选择框、名称、`Disk usage`、`Changes`、`Approval`、`Branch or PR`、`Checks`、`Updated`、`Model`、`Repository`。
- 行：`group h-[48px] border-subtle border-b bg-default hover:bg-muted`，单元格 `px-4 align-middle text-body-ui text-default`。名称单元格 `data-session-name` + `data-session-selection-key`，`aria-label="Select {name}"`，状态 sr-only `Status: {label}, Pinned.`，归档行带 `data-archived-session-icon`。
- 空态/加载：`Loading sessions…`、`No sessions found` / `Try a different search or adjust your filters.` + `Show all sessions`、`No sessions yet` / `Sessions you open will appear here.`
- 分页：超过 50 行时 `Showing 50 of {total} ·` + `Show all`；行内时间 `Just now` / `{n}m ago` / `{n}h ago` / `{n}d ago` / locale date。
- 数据命令：`list_workspaces`、`list_general_chat_sessions`、`list_repositories`、`list_inbox_prs`、`list_inbox_issues`；原版为事件订阅 + 状态表，本还原通过 `wsInvoke` 容错读取，后端缺失时降级为空态。

## 全局搜索（`/search?q=`）

原版 bundle 没有独立 `/search` 页面，搜索能力由命令面板（`command-palette` / `menu-search-field`）与 `recent-items` 提供。本还原将其聚合成页面并沿用原版原件：

- 搜索框结构沿用 `menu-search-field`：`relative -mx-1 -mt-1 h-10 border-b border-muted`，输入 `text-body-ui`，清除按钮 `aria-label="Clear search"`；placeholder 取 App 顶栏原文 `Search or paste a URL…`。
- 分组标题沿用命令面板：`px-3 py-1.5 text-body-ui text-muted`；分组名 `Sessions`、`Repositories`、`Pull requests`、`Issues`、空查询时的 `Recent`。
- 高亮沿用 `filterMatchHighlight`：`<mark className="rounded-small bg-accent-muted text-accent">`（按字符边界映射大小写不敏感匹配）。
- 播报沿用 `SearchResultsAnnouncer` + `useAnnounceFilterCount`：`{n} results found for "{query}"`、`No results found for "{query}"`、`{n} recent items`。
- 空态：`No results found`、`No results loaded yet.`、`Loading sessions…`。

## 已核验的 CSS 类

所有新写组件的 className 均用脚本对照 `frontend/src/styles/original/*.css` 核对，除自创 footer 阴影外全部命中；footer 阴影改为原版存在的 `border border-default`。

## R2-08 首页职责收敛

- 首页不承担登录/引导流程，只保留原版 HomeView 内容：`[data-home-view]` 根、Invertocat、标题栏、composer、`HomeOnboardingChecklist`（“Get started” 清单，内容与可访问性不变）、横幅与页脚，以及真实数据区 `HomeWorkSections`。
- 新增 `HomeEntryLinks` 入口条（`data-home-entry-links`）：未完成引导（`onboardingStore.hasCompletedOnboarding === false`）时显示指向 `/onboarding` 的 `Get started` 链接；账号已加载且未连接 GitHub 时显示指向 `/sign-in` 的 `Sign in` 链接；两者都不需要时不渲染。
- Repositories 区块未登录态不再嵌入跳转设置的 `Connect your GitHub account` 按钮，改为单条 `Sign in` 入口卡片链接到独立登录页 `/sign-in`（文案逐字：`Sign in`、`Sign in to GitHub to see your repositories.`）。
- 登录页 `/sign-in`（R2-05）与引导页 `/onboarding`（R2-06）为独立路由页面，首页仅通过链接跳转。

## T25 对齐记录

- 首页清单 Dismiss 补齐原版 toast：`Checklist hidden` / `You can restore it anytime from settings.` + `Open settings`。
- 最近视图补齐原版 aria-live 播报：`Show all` 触发 `Showing all N sessions.`，`Clear` 触发 `Filters cleared.`。
- 新增 `features/home/README.md` 与 `features/search/README.md`（子模块 README 约定）。
