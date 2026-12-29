# features/navigation

原版路由与导航行为的领域实现：命令面板（Mod+K）、快捷键注册与绑定覆盖、面包屑、GuardedNavigate、NotFound/ErrorState、F6 区域导航、工作流运行导航解析、已连接仓库归并。

- 挂载点：`<NavigationHost />`（需渲染在 `BrowserRouter` 内，与 `<AppRoutes />` 同级，App.tsx 已挂载）。
- 常用入口：`openCommandPalette()`、`useCommandShortcuts()`、`GuardedNavigate`、`Breadcrumbs`。
- 命令面板分组全部来自真实状态，无静态示例项：
  - Actions：New session、Open folder…、Open workspace、Search…、Toggle sidebar、Toggle right panel。
  - Account：未登录显示 Sign in to GitHub…（导航到 `/sign-in` 独立登录页）；已登录显示 Switch to @账号（`set_default_github_account`）、Manage accounts…（Settings → Account）、Sign out（`logout_github`）。
  - Sessions：来自 `sessionStore` 的真实会话（非归档，按更新时间倒序，最多 8 条），空则不显示。
  - Repositories：来自 `repositoryStore` / `list_repositories` 的真实仓库（仅已登录，空则不显示）。
  - Navigation：Go to 各路由命令（含 `Sign in` → `/sign-in`、`Onboarding` → `/onboarding?reset=1`、`Get started` → `/get-started`）与 Open settings。
- 执行命令统一走 `NavigationHost` 的 `runCommand` → `executeNavigationCommand`（navigate / dispatch 窗口事件 / `rightPanelStore.toggleRightPanel` / Settings 弹窗 tab）。
- 快捷键（`useCommandShortcuts`）分 capture（document）与 bubble（window）两阶段，策略 `phase` 默认 `bubble`（F6 区域命令为 `capture`）；在输入框外与输入框内（`inFormFields`）均可用；匹配后 `preventDefault` + `stopImmediatePropagation`，避免与壳层自身按键处理（如 Ctrl+B）重复触发。
- 命令定义含原版 `navigation.landmark.previous` / `navigation.landmark.next`（F6/Shift+F6，capture）；F6 实际焦点移动由 `f6Nav.installF6NavKeyboardHandler` 执行。
- `Sign in` / `Onboarding`（`/onboarding?reset=1` 强制重进完整引导）/ `Get started` 命令面板项分别指向 `routes.tsx` 已注册的 `/sign-in`、`/onboarding`、`/get-started` 路由；路由路径统一来自 `router/paths.ts` 的 `PATHS`。
- 原版文案、class 名与默认键位来自 `router-*`、`command-palette-*`、`keybindingsStore-*`、`useCommandShortcuts-*`、`breadcrumbs-*`、`f6Nav-*`、`workflowNavigation-*`、`quickOpenConnectedRepos-*`。

详细调研与接口见 `docs/research/02-routing.md`、`docs/subsystems/02-routing.md`。
