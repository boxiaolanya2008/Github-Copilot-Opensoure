# shell

原版 Copilot 桌面端壳层的忠实还原（侧栏 + 主内容容器 + 工作区会话顶栏），DOM 结构、`data-*` 属性与 Tailwind 类名
逐字取自 `github-app-no-soure/files/github-exe-extracted/assets/App-CadoFbyw.js` 与原版 CSS 产物。

- [AppShell.tsx](./AppShell.tsx)：`app-layout-shell` 网格、侧栏列、`[data-app-shell-main]`、`#startup-loader` 移除、`/workspaces/:id` 顶栏。
- [Sidebar.tsx](./Sidebar.tsx)：侧栏表面、折叠滑出、宽度调整、滚动渐隐、页脚挂载。
- [SidebarHeaderBar.tsx](./SidebarHeaderBar.tsx)：折叠/搜索/后退/前进。
- [SidebarNav.tsx](./SidebarNav.tsx)：`New`、`Pull requests`、`Automations`、`Customize`、`More`。
- [SidebarProjects.tsx](./SidebarProjects.tsx)：`Projects` 区与 `No projects yet` 空态。
- [SidebarSessions.tsx](./SidebarSessions.tsx)：`Sessions` 区、仓库分组树、workspace 行。
- [SidebarFooter.tsx](./SidebarFooter.tsx)：用户行、反馈、设置按钮。
- [WorkspaceHeader.tsx](./WorkspaceHeader.tsx)：会话顶栏（标题 + Run）。
- [sidebarStore.ts](./sidebarStore.ts)：壳层状态（折叠、宽度、分组展开、排序/分组模式、隐藏导航项）。
- [useSidebarData.ts](./useSidebarData.ts)：`list_workspaces` / `list_projects` / `list_accounts` 与服务端事件刷新。
- [classes.ts](./classes.ts)：原版按钮/行/区块类名常量。
- [icons.tsx](./icons.tsx)：原版内联 SVG 图标。
- [index.ts](./index.ts)：导出入口。

详见 [docs/subsystems/01-core-shell.md](../../../docs/subsystems/01-core-shell.md)。
