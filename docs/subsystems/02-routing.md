# 子系统 02 — 路由与导航（Router & Navigation）

成员：redo-02（R02）  
归属目录：`frontend/src/router/**`、`frontend/src/features/navigation/**`  
原版对应：`router-CRF5z5Cx.js`、`GuardedNavigate-*`、`breadcrumbs-*`、`command-palette-*`、`commandMenuItems-*`、`paletteItems-*`、`keybindingsStore-*`、`useCommandShortcuts-*`、`f6Nav-*`、`workflowNavigation-*`、`quickOpenConnectedRepos-*`、`App-CadoFbyw.js`（侧栏 `Qie`/调色板分组）、`store-BUnuLOjE.js`（导航命令定义）

## 模块清单

### `frontend/src/router/`

| 文件 | 职责 |
|---|---|
| `routes.tsx` | 导出 `AppRoutes`（默认导出 + 命名导出）。全部 SPEC v2 第 3 节路由静态导入 `../pages/*Page` 默认导出；`:owner/:repo` 为嵌套布局（`RepoLayoutPage` + Outlet）；`*` → `features/navigation/NotFoundPage`。保留原版 `/my-copilot` → `ChatsPage`。 |
| `paths.ts` | 领域化路径常量与构造函数（`PATHS`），以及原版路径模式（`APP_CANVAS_PATH_PATTERNS`、`OWNER_PATH_PATTERN`、`REPOSITORY_PATH_PATTERNS`）。 |
| `navConfig.ts` | 原版侧栏导航项 `SIDEBAR_NAV_ITEMS`（Qie 原文）与 `SIDEBAR_NAV_COMMAND_BY_ID`（z8 映射）。 |
| `index.ts` | 重导出 `AppRoutes`/`paths`/`navConfig`。 |

### `frontend/src/features/navigation/`

| 文件 | 职责 |
|---|---|
| `commands.ts` | 导航类命令定义（原版 id/label/description/keywords/键盘策略逐字）。新增真实命令：`navigation.new-session`（/new）、`navigation.search`（/search）、`navigation.workspaces`（/workspaces）、`app.workspace.open-folder`（→ /new）、`navigation.right-panel.toggle`（`rightPanelStore.toggleRightPanel`）。导出 `PALETTE_ACTION_COMMAND_IDS`、`PALETTE_VIEW_COMMAND_IDS`、`PALETTE_NAVIGATION_COMMAND_IDS`、`SESSION_NAVIGATION_COMMAND_IDS`。 |
| `keybindingsStore.ts` | 绑定覆盖 store（`keybindingsStore`，localStorage `copilot-rebuild.keybindings`）、默认/有效绑定查询、`set/steal/clear/reset/resetAll/replaceAll`、Mac/非 Mac 提示格式化（`⌘K` / `Ctrl+K`）、`getActiveKeybindings`、hooks `useKeybindingOverrides`/`useCommandKeybindings`/`useCommandKeybindingHint`。 |
| `useCommandShortcuts.ts` | 快捷键注册：`useCommandShortcuts(handlers, {enabled, contexts})`、`useCommandShortcut`、`isEditableTarget`、`matchKeybinding`、`formatKeyboardEventForBinding`。支持 `inFormFields`、`repeats`、`keyArg`、capture/bubble 语义。匹配后 `preventDefault` + `stopImmediatePropagation`（防止壳层 AppShell 对 Mod+B 的重复处理导致侧栏切换两次）。 |
| `CommandPalette.tsx` | 原版 class/文案的命令面板（`surface-floating bg-muted`、`pixel-center z-dialog`、`No results found`、`Search or jump to...`、`Command palette`）。分组过滤、键盘高亮/选择、子页面栈（返回按钮、Backspace 退页、Enter 提交）、自定义 body 页。`PaletteItem`/`PaletteGroup`/`PalettePage` 类型。 |
| `paletteItems.ts` | 调色板分组全部基于真实数据：`buildPaletteActionGroup`（Actions：New session / Open folder… / Open workspace / Search… / Toggle sidebar / Toggle right panel）、`buildPaletteAccountGroup`（未登录 Sign in to GitHub…；已登录 Switch to @账号 / Manage accounts… / Sign out）、`buildPaletteSessionsGroup`（sessionStore 非归档会话，最多 8 条，空则无组）、`buildPaletteRepositoriesGroup`（repositoryStore 真实仓库，仅已登录，最多 8 条，空则无组）、`buildPaletteNavigationGroup`（Go to 各路由 + Open settings）、`buildNavigationPaletteGroups`。选项类型 `PaletteNavigationOptions`，无任何硬编码示例项。 |
| `commandMenuItems.tsx` | 命令菜单动作属性（`getCommandMenuActionProps` → `{disabled, onClick, 'data-command'}`）、`CommandMenuItem`/`CommandMenuButton`、动态命令子页构建 `buildCommandChoicePage`/`buildDynamicCommandPage`。 |
| `navigationStore.ts` | `navigationUiStore`（`commandPaletteOpen`），`openCommandPalette/closeCommandPalette/toggleCommandPalette/useCommandPaletteOpen`；窗口事件常量 `NAVIGATION_EVENTS`（侧栏切换、会话前后跳转、按编号跳转、未读跳转、快捷键帮助）。 |
| `NavigationHost.tsx` | 全局挂载点：快捷键处理器（Mod+K / Mod+Shift+P 打开面板、Mod+, 设置、Mod+[ / ] 后退前进、Mod+B 侧栏、Mod+Shift+[ / ] 会话前后、Mod+1..9 编号跳转、Mod+U 未读、Shift+? 帮助）+ 命令面板 + F6 监听。订阅真实 accountStore / sessionStore / repositoryStore：挂载时 `bindAccountEvents` + `requestAccountsList`；登录后 `loadRepositories`；面板打开时 `sessionActions.loadSessions()`。Sign in/Manage accounts 通过 `openSettingsTab('github'|'account')` 打开 Settings 弹窗对应 tab；Sign out 调 `logout_github` 并 `accountStore.reset()`；Switch account 调 `set_default_github_account` 并应用返回的账户列表；会话/仓库项 navigate 到 `/chats/:id`、`/:owner/:repo`。`executeNavigationCommand(commandId, ctx)` 为统一执行入口（ctx 增加 `toggleRightPanel`、`openFolder`）。 |
| `Breadcrumbs.tsx` | `Breadcrumbs`（`nav aria-label="Breadcrumb"`，`variant="default"|"view-header"`）、`BreadcrumbItem`（可带 `trailingIcon`）、`BreadcrumbSeparator`（默认 `/`）。 |
| `GuardedNavigate.tsx` | 自跳转保护（渲染 `Something went wrong` 错误态与 `Go home`）；`requireOnboarding` 门禁读取 localStorage `copilot-rebuild.onboarded` / 设置项；导出 `isOnboardingComplete`、`markOnboardingComplete`、`ONBOARDING_STORAGE_KEY`。 |
| `ErrorState.tsx` | 原版 error-state DOM/类名（`role="alert"`、`h2`、`p`、按钮）。 |
| `NotFoundPage.tsx` | 默认导出；`Page not found` / `The page you're looking for doesn't exist.` / `Go home`，`h-screen` + 44px 拖拽条。 |
| `f6Nav.ts` | F6 区域导航原语：属性常量、`getF6NavProps`、`getF6NavElements`、`focusNextF6NavRegion`、`showF6NavFocusRing`/`clearF6NavFocusRing`、`installF6NavKeyboardHandler`。 |
| `workflowNavigation.ts` | 运行目标解析与不可用原因文案（原文逐字）、`resolveRunPanelTarget`、`resolveTakenOverRunPath`、`resolveWorkflowRunPath`、`findLatestRunForTarget`、`resolveWorkspaceOrWorkflowPath`、会话期望/历史替换辅助。 |
| `quickOpenConnectedRepos.ts` | 已连接仓库归并 `summarizeConnectedRepos` 与安装键规则 `buildRepositoryKey`/`registerInstalledRepository`。 |
| `index.ts` | 统一导出。 |

## 路由表（`routes.tsx`）

| 路径 | 页面组件（`frontend/src/pages/`） |
|---|---|
| `/`（index） | HomePage |
| `/onboarding` | OnboardingPage |
| `/new` | NewSessionPage |
| `/chats`、`/chats/:chatId`、`/my-copilot` | ChatsPage、ChatDetailPage |
| `/grid` | GridPage |
| `/workspaces`、`/workspaces/:workspaceId` | WorkspacesPage、WorkspaceDetailPage |
| `/spaces/:spaceId?` | SpacesPage |
| `/app-canvases/:instanceId`、`/app-canvases/builtin/:instanceId`、`/canvas-window/:instanceId` | `features/canvas` 的 `CanvasHost`（`mode="route"` / `mode="window"`，原版 `appCanvasPaths` 路由） |
| `/recent`、`/search` | RecentPage、SearchPage |
| `/pulls`、`/pulls/:number/*` | PullsPage、PullDetailPage |
| `/issues`、`/issues/:number` | IssuesPage、IssueDetailPage |
| `/mywork/*`、`/inbox/*` | MyWorkPage、InboxPage |
| `/commits`、`/commits/:sha`、`/code/*` | CommitsPage、CodePage |
| `/groups/:owner/:repo/:groupId`、`/preview-repositories/:name` | GroupPage、PreviewRepositoriesPage |
| `/:owner/:repo`（RepoLayoutPage）子路由：index、`code/*` → RepoCodePage；`commits` → RepoCommitsPage；`commits/:sha` → RepoCommitDetailPage；`pulls` → PullsPage；`pulls/:number/*` → PullDetailPage；`issues` → IssuesPage；`issues/:number` → IssueDetailPage；`security` → SecurityPage；`pulse` → PulsePage；`groups/:groupId` → GroupPage |
| `/extensions` | ExtensionsPage |
| `/activity`、`/pulse`、`/security` | ActivityPage、PulsePage、SecurityPage |
| `/health`、`/dashboard`、`/dashboards/:dashboardTabId` | HealthPage、DashboardPage |
| `/templates`、`/workflows`、`/cloud-projects/:repo?/:agent?`、`/cloud/:workflowId/:runId?`、`/software-factories/*`、`/projects/:projectId`、`/takeoff/:projectId?`、`/dreaming/:accountId/:scope/:runId` | TemplatesPage、WorkflowsPage、CloudProjectsPage、CloudWorkflowPage、SoftwareFactoriesPage、ProjectPage、TakeoffPage、DreamingPage |
| `/settings` | SettingsPage |
| `*` | `features/navigation/NotFoundPage` |

## 集成约定

- `App.tsx`（redo-01 拥有）在 `BrowserRouter` 内渲染 `<AppRoutes />` 与 `<NavigationHost />`（或等价挂载调色板/快捷键宿主）。未挂载 `NavigationHost` 时，`openCommandPalette()` 只修改 store，不显示面板，快捷键也不生效。
- 壳层若需响应侧栏切换/会话导航，监听 `window` 事件 `copilot:toggle-sidebar`、`copilot:navigate-session`（`detail.direction`）、`copilot:jump-session`（`detail.position`）、`copilot:jump-unread-session`、`copilot:open-keyboard-shortcuts`（常量见 `NAVIGATION_EVENTS`）。
- 壳层“搜索/命令面板”入口可直接调用 `openCommandPalette()`（`@/features/navigation`）。
- 其它领域向命令面板追加分组：给 `<CommandPalette groups={[...]} />` 传 `PaletteGroup[]`，或在 `NavigationHost` 上扩展 `groups` prop（后续统一接入）。

## 验证

```bash
npx tsc --noEmit -p frontend   # 仅关注 router/** 与 features/navigation/**
```

当前结果：`features/navigation/**` 0 错误；`router/routes.tsx` 仅剩其他成员尚未创建的 `frontend/src/pages/*Page.tsx` 的 TS2307（依约定保留导入）。

## 已知缺口

- 原版 `createBrowserRouter` 的 loader/errorElement/route-chunk 预取（`prefetchRouteModules`）未迁移。
- 命令面板已接入真实 Actions / Account / Sessions / Repositories / Navigation 分组；文件跳转页、仓库选择页、Debug 等原版子页尚未实现（不伪造项）。
- `app.shortcuts.help`（Shift+?）通过 `uiStore.setShowKeyboardShortcuts(true)` 置位，快捷键帮助弹层 UI 尚未实现。
- keybinding 覆盖未写回后端 `write` RPC，仅 localStorage。
- "Open folder…" 当前导航到 `/new`（由 feat-11 的工作区选择器打开文件夹）；"Open workspace" 导航到 `/workspaces`。
