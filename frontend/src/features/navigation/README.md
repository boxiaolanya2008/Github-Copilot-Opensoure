# features/navigation

原版路由与导航行为的领域实现：命令面板（Mod+K）、快捷键注册与绑定覆盖、面包屑、GuardedNavigate、NotFound/ErrorState、F6 区域导航、工作流运行导航解析、已连接仓库归并。

- 挂载点：`<NavigationHost />`（需渲染在 `BrowserRouter` 内，与 `<AppRoutes />` 同级）。
- 常用入口：`openCommandPalette()`、`useCommandShortcuts()`、`GuardedNavigate`、`Breadcrumbs`。
- 原版文案、class 名与默认键位来自 `router-*`、`command-palette-*`、`keybindingsStore-*`、`useCommandShortcuts-*`、`breadcrumbs-*`、`f6Nav-*`、`workflowNavigation-*`、`quickOpenConnectedRepos-*`。

详细调研与接口见 `docs/research/02-routing.md`、`docs/subsystems/02-routing.md`。
