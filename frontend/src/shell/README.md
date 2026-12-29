# shell

原版 Copilot 桌面端壳层的忠实还原（侧栏 + 主内容容器 + 工作区会话顶栏），DOM 结构、`data-*` 属性与 Tailwind 类名
逐字取自 `github-app-no-soure/files/github-exe-extracted/assets/App-CadoFbyw.js` 与原版 CSS 产物。

- [AppShell.tsx](./AppShell.tsx)：`app-layout-shell` 网格、侧栏列、`[data-app-shell-main]`、`#startup-loader` 移除、`/workspaces/:id` 顶栏（标题取真实 `list_workspaces` 记录）、`Ctrl/Cmd+B` 折叠侧栏；根层挂载 `@/features/onboarding` 的 `OnboardingEntryRedirect`（未完成/被禁用/已完成未登录→`/onboarding`，`/onboarding` 且已登录已完成且无 `?reset=1`/`?force=1`/`?step=`→`/`）。
- [Sidebar.tsx](./Sidebar.tsx)：侧栏表面、折叠滑出、宽度拖拽（分隔条 `role=separator`，持久化到 `localStorage['sidebarWidth']`）、滚动渐隐（`--sidebar-scroll-fade-bg: var(--background-color-default)`，滚动 mask `data-sidebar-scroll-mask` 与 `data-fade-top`/`data-fade-bottom`）、页脚挂载。
- [SidebarHeaderBar.tsx](./SidebarHeaderBar.tsx)：折叠/搜索/后退/前进（历史栈基于真实路由）。
- [SidebarNav.tsx](./SidebarNav.tsx)：快捷导航项来自 `router/navConfig.ts` 的 `SIDEBAR_NAV_ITEMS`，`data-command` 与命令面板一致（含 `navigation.dashboards`），选中态按真实 `pathname` 判定；`More` 菜单含隐藏项与 `Edit sidebar...` 显隐开关；末尾固定 `Get started` 入口进入 `/get-started`（`data-testid="sidebar-get-started"`）与 `Onboarding` 手动重进入口进入 `/onboarding?reset=1`（`data-testid="sidebar-onboarding"`，`aria-current` 按 `/onboarding` 判定）。
- [SidebarProjects.tsx](./SidebarProjects.tsx)：`Projects` 区，行来自真实 `list_workspaces`（按仓库/目录去重，点击进入 `/workspaces/:id`），`+` 打开 `/workspaces`；空态 `No projects yet`。
- [SidebarSessions.tsx](./SidebarSessions.tsx)：`Sessions` 区，数据来自真实 `sessionStore`，`Configure sessions`（Group by / Sort by）与 `Pinned`/仓库分组，`SessionRow` 行点击打开 `/chats/:id`，`No sessions yet` / `No sessions match these filters` 空态；区标题展开状态持久化。
- [SidebarFooter.tsx](./SidebarFooter.tsx)：真实账户行（`list_accounts` 的默认/首个 GitHub 账户：头像、显示名或登录名）；未登录显示 `Sign in`（`data-testid="sidebar-sign-in"`），点击进入独立登录页 `/sign-in`；已登录点击打开 `/settings` 账户区；齿轮按钮 `data-command="app.settings.open"` 打开设置弹窗。
- [WorkspaceHeader.tsx](./WorkspaceHeader.tsx)：会话顶栏（标题 + Run）。
- [sidebarStore.ts](./sidebarStore.ts)：壳层状态（折叠、宽度、分组展开、Projects/Sessions 区展开、隐藏导航项），全部写入 `localStorage` 并启动时恢复。
- [useSidebarData.ts](./useSidebarData.ts)：真实 `list_workspaces` / `list_accounts` / `list_repositories` 聚合为 `projects`、`groups`、`user`、`repositoryNames`、`workspaceTitles`，并在工作区/账户服务端事件后自动刷新。
- [classes.ts](./classes.ts)：原版按钮/行/区块类名常量。
- [icons.tsx](./icons.tsx)：原版内联 SVG 图标。
- [index.ts](./index.ts)：导出入口。

详见 [docs/subsystems/01-core-shell.md](../../../docs/subsystems/01-core-shell.md)。
