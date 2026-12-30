# shell

原版 Copilot 桌面端壳层的忠实还原（侧栏 + 主内容容器 + 工作区会话顶栏），DOM 结构、`data-*` 属性与 Tailwind 类名
逐字取自 `github-app-no-soure/files/github-exe-extracted/assets/App-CadoFbyw.js` 与原版 CSS 产物。

- [AppShell.tsx](./AppShell.tsx)：`app-layout-shell` 网格、侧栏列、`[data-app-shell-main]`、`#startup-loader` 移除、`/workspaces/:id` 顶栏（标题取真实 `list_workspaces` 记录）、`Ctrl/Cmd+B` 折叠侧栏。登录态门禁：
  `/sign-in`、`/onboarding` 与未登录（`!isAuthenticated`，含 `accountsLoaded` 加载期间）均走裸壳并渲染 `children`，由 `router/RequireAuth.tsx` 的 `RequireAuth` 负责加载态与 `Navigate → /sign-in`（replace，带 `state.from`），地址栏跳转后 `/sign-in` 渲染 `SignInPage`，登录后 `SignInGate` 依据 `state.from` 回跳；
  AppShell 不渲染任何 AccountGate 占位、不做加载态短路；未登录时不挂载 `AuthenticatedShell`/`useSidebarData`（不请求 `list_workspaces`/`list_repositories`）；`/settings` 浮层由 AppRoutes 在 `Routes` 之外渲染，未登录时 AppShell 直接 `Navigate → /sign-in` 避免挂载 `SettingsPage`；
  仅已登录才挂载 `AuthenticatedShell`（`useSidebarData`、会话列表、页面内容与工作区顶栏）。
- [Sidebar.tsx](./Sidebar.tsx)：侧栏表面、折叠滑出、宽度拖拽（分隔条 `role=separator`，持久化到 `localStorage['sidebarWidth']`）、滚动渐隐（`--sidebar-scroll-fade-bg: var(--background-color-default)`，滚动 mask `data-sidebar-scroll-mask` 与 `data-fade-top`/`data-fade-bottom`）、页脚挂载；已登录时 Sessions 区由 `SessionWorkspaceTree` 渲染，可传入可选 `onNewSessionInWorkspace(workspaceId)`（缺省跳转 `/new?workspace=<id>`）。
- [SidebarHeaderBar.tsx](./SidebarHeaderBar.tsx)：折叠/搜索/后退/前进（历史栈基于真实路由）。
- [Sidebar.tsx](./Sidebar.tsx) 的 `signedIn` 开关：未登录时不挂载 `SidebarProjects`/`SessionWorkspaceTree`（不发起会话请求、不显示 Projects/Sessions 列表），`SidebarNav` 只保留 `Sign in`，`SidebarFooter` 只保留 `Sign in` 行；已登录恢复完整导航与账户菜单。
- [SidebarNav.tsx](./SidebarNav.tsx)：`signedIn=false` 时仅渲染单个 `Sign in` 导航项（`data-testid="sidebar-nav-sign-in"` → `/sign-in`），不渲染快捷导航、`Get started`、`Onboarding` 与 `More` 菜单；已登录时快捷导航项来自 `router/navConfig.ts` 的 `SIDEBAR_NAV_ITEMS`，`data-command` 与命令面板一致（含 `navigation.dashboards`），选中态按真实 `pathname` 判定；`More` 菜单含隐藏项与 `Edit sidebar...` 显隐开关；末尾固定 `Get started` 入口进入 `/get-started`（`data-testid="sidebar-get-started"`）与 `Onboarding` 入口进入 `/onboarding`（`data-testid="sidebar-onboarding"`）。
- [SidebarProjects.tsx](./SidebarProjects.tsx)：`Projects` 区，行来自真实 `list_workspaces`（按仓库/目录去重，点击进入 `/workspaces/:id`），`+` 打开 `/workspaces`；空态 `No projects yet`。
- [SessionWorkspaceTree.tsx](./SessionWorkspaceTree.tsx)：`Sessions` 区（R6-07），按工作区文件夹分组：工作区行（`repository-group-row`，文件夹图标 + 名称如 `chinese-ghapp`，名称取 `session.workspaceName` / `workspaceNames` / `workspacePath` basename，R6-08 补全会话的 `workspaceName`/`workspacePath`）展开后缩进显示 `SessionRow`（状态圆点/当前会话高亮/标题截断）与原版连接线；组内 `+`（`repository-group-new-workspace-action`）通过 `onNewSessionInWorkspace(workspaceId)` 或 `/new?workspace=<id>` 在该工作区新建会话；`Configure sessions` 保留 Group by / Sort by，默认 `grouped` 为工作区分组；侧栏不显示任何上下文/usage 用量。详见 [docs/subsystems/60-sidebar.md](../../../docs/subsystems/60-sidebar.md)。
- [SidebarSessions.tsx](./SidebarSessions.tsx)：旧 `Sessions` 区实现（按仓库 `repositoryId` 分组，`+` 仅跳 `/new`），保留导出兼容，`Sidebar` 不再渲染。
- [SidebarFooter.tsx](./SidebarFooter.tsx)：已登录显示 `features/accountMenu` 的 `AccountMenu`（GitHub 账户菜单、云端状态、`Manage accounts`、`Sign out of GitHub`）与反馈/齿轮（`data-command="app.settings.open"`）按钮；未登录仅显示 `Sign in` 行（`data-testid="sidebar-sign-in"`，`data-signed-in="false"`，不放伪用户数据），点击进入独立登录页 `/sign-in`，不显示反馈/设置按钮。侧栏 footer 带 `data-signed-in` 标记当前登录态。
- [WorkspaceHeader.tsx](./WorkspaceHeader.tsx)：会话顶栏（标题 + Run）。
- [sidebarStore.ts](./sidebarStore.ts)：壳层状态（折叠、宽度、分组展开、Projects/Sessions 区展开、隐藏导航项），全部写入 `localStorage` 并启动时恢复。
- [useSidebarData.ts](./useSidebarData.ts)：真实 `list_workspaces` / `list_accounts` / `list_repositories` 聚合为 `projects`、`groups`、`user`、`repositoryNames`、`workspaceTitles`，并在工作区/账户服务端事件后自动刷新。
- [classes.ts](./classes.ts)：原版按钮/行/区块类名常量。
- [icons.tsx](./icons.tsx)：原版内联 SVG 图标。
- [index.ts](./index.ts)：导出入口。

详见 [docs/subsystems/01-core-shell.md](../../../docs/subsystems/01-core-shell.md)、[docs/subsystems/60-sidebar.md](../../../docs/subsystems/60-sidebar.md)，调研依据见 [docs/research/60-sidebar.md](../../../docs/research/60-sidebar.md)。
