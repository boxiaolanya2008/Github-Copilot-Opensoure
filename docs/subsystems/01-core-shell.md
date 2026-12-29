# 子系统 01 — 核心入口与壳层（Core Shell）

## 职责

把原版 `App-CadoFbyw.js` 的根壳层忠实还原为 React 组件：应用根网格、左侧侧栏（头部折叠/搜索/后退前进、
快捷导航、Projects 区、Sessions 区、用户页脚）、内容区主容器与工作区会话顶栏，以及启动加载器的移除。

## 文件

| 文件 | 说明 |
|---|---|
| `frontend/src/App.tsx` | 入口：`<AppShell><AppRoutes /><NavigationHost /></AppShell>`，路由内容渲染在 `[data-app-shell-main]` 内；`NavigationHost`（`@/features/navigation`）与路由同级，提供 Mod+K 命令面板与全局快捷键 |
| `frontend/src/shell/AppShell.tsx` | 根布局：`app-layout-shell` 网格、侧栏列与 `[data-app-shell-main]`、`/onboarding` 全屏分支、`#startup-loader` 移除、`Ctrl/Cmd+B` 折叠侧栏、`/workspaces/:id` 顶栏 |
| `frontend/src/shell/Sidebar.tsx` | 侧栏 `<section>`：头部栏 + 浮动表面（宽度、折叠滑出、调整宽度分隔条）+ 滚动区（`--sidebar-scroll-fade-bg: var(--background-color-default)`，滚动视口 `data-sidebar-scroll-mask` / `data-fade-top` / `data-fade-bottom`，上下渐隐）+ 页脚 |
| `frontend/src/shell/SidebarHeaderBar.tsx` | `sidebar-header-bar`：折叠（`aria-label="Toggle sidebar, Ctrl + B"`）、Search（`Ctrl + K`）、Back/Forward（基于路由访问栈） |
| `frontend/src/shell/SidebarNav.tsx` | `Quick links` 导航：项定义来自 `router/navConfig.ts`（原版 `Qie`：New（渲染覆盖）/ My Copilot / Pull requests / Issues / Security / Dashboards / Automations / Customize），`data-command` 取配置的 `commandId`（与命令面板一致），选中态由 `activeSidebarNavItemId(pathname)` 判定；More 菜单含隐藏导航项与 `Edit sidebar...` 显隐开关；末尾固定 `Get started` 入口（`data-testid="sidebar-get-started"`，`aria-current="page"` 按 `/get-started` 判定）跳转 `/get-started` |
| `frontend/src/shell/SidebarProjects.tsx` | `Projects` 区：折叠标题（展开状态持久化）+ `New project` 按钮（跳转 `/workspaces`）+ 空态 `No projects yet` 或真实项目行（来自 `list_workspaces`，按仓库/目录去重，点击进入 `/workspaces/:id`） |
| `frontend/src/shell/SidebarSessions.tsx` | `Sessions` 区：`Configure sessions`（Group by / Sort by，读写 `@/stores/sessionStore` 的 `viewMode`/`sortMode`）与 `New session`（`/new`）、仓库分组树（`projectSessions` 分组，分组名经 `list_repositories` / `list_workspaces` 解析为仓库名）、`@/features/chats` 的 `SessionRow` 行（点击 `sessionActions.openSession` + 跳转 `/chats/:id`，带重命名/右键菜单/归档/删除）、`No sessions yet` 空态；区标题展开状态持久化 |
| `frontend/src/shell/SidebarFooter.tsx` | 账户页脚：真实默认/首个 GitHub 账户（头像、显示名或登录名）；用户行 `aria-label` 为 `${displayName}, open user menu`（未登录 `Sign in to GitHub`）；未登录显示 `Sign in` 并跳转 `/onboarding` 登录流程，已登录点击打开 `/settings`；`Share feedback`、`Settings`（`data-command="app.settings.open"`，打开 `/settings` 弹窗） |
| `frontend/src/shell/WorkspaceHeader.tsx` | 内容区会话顶栏 `workspace-header`：`Session: <title>`、标题按钮、`Run` 按钮 |
| `frontend/src/shell/sidebarStore.ts` | 壳层 store（基于 `@/lib/store`）：`collapsed` / `width` / `resizing` / `hoverRevealed` / `hiddenNavItems`（默认 `['issues','spaces']`，同原版 `V2t`） / `expandedGroups` / `projectsExpanded` / `sessionsExpanded`，全部持久化到 `localStorage`（`sidebarCollapsed`、`sidebarWidth`、`sidebarHiddenNavItems`、`sidebarExpandedGroups`、`sidebarSectionExpanded`） |
| `frontend/src/shell/useSidebarData.ts` | 侧栏数据钩子：真实 `list_workspaces`（`projects` / `groups` / `workspaceTitles`）、`list_accounts`（`user`）、`list_repositories`（仓库 id→name 映射），并在工作区/账户服务端事件后防抖刷新 |
| `frontend/src/shell/classes.ts` | 原版 Tailwind 类名常量（逐字来自原版 DOM：幽灵图标按钮、默认小号按钮、侧栏行、区块标题、仓库分组行、workspace 行等） |
| `frontend/src/shell/icons.tsx` | 原版内联 SVG 图标（lucide 路径与侧栏折叠自绘图标） |
| `frontend/src/shell/index.ts` | 壳层导出 |

## 对外契约

- `AppShell({ children })`：包裹任意路由内容。`/onboarding` 路径下不渲染侧栏；`/workspaces/:workspaceId` 路径在内容区顶部渲染
  `WorkspaceHeader`（标题来自 `list_workspaces` 中对应 workspace 的 `name`，未知时回退 `New session`），页面内容位于其下方的
  弹性容器中。点击 `Run` 派发 `window` 自定义事件 `copilot:workspace-run`（`detail: { workspaceId }`）。
- Search 按钮调用 `openCommandPalette()`（`@/features/navigation`）打开原版命令面板；壳层同时监听 `copilot:toggle-sidebar`（`NAVIGATION_EVENTS.toggleSidebar`）以响应命令面板/快捷键触发的侧栏折叠。
- `sidebarActions`：`toggleCollapsed` / `setCollapsed` / `setWidth` / `commitWidth` / `setResizing` / `setHoverRevealed` /
  `setNavItemVisible` / `setGroupExpanded` / `setProjectsExpanded` / `setSessionsExpanded`。
- `useSidebarData()`：返回 `{ groups, projects, user, repositoryNames, workspaceTitles, loaded, refresh }`。
  - `projects`：由 `list_workspaces`（含归档记录）中未归档 workspace 按 `repositoryFullName || repositoryId || path` 去重，每个项目取最新一条 workspace 的 `id` 作为导航目标（`/workspaces/:id`）；`+` 按钮跳转 `/workspaces`。无项目时显示 `No projects yet`。
  - `user`：`{ login, name, avatarUrl, signedIn }`，取 `list_accounts` 返回的默认账户（`defaultAccountId` / `isDefault`）或首个账户；无账户时 `signedIn:false` 且 `name:''`（页脚显示 `Sign in`）。不存在任何硬编码假账户。
  - `groups`：未归档 workspace 按仓库聚合（工作区标题/列表用）；`workspaceTitles` 为全部 workspace `id→name`，`AppShell` 的 `/workspaces/:id` 顶栏标题取自这里（未知时回退 `New session`）。
  - `repositoryNames`：`list_repositories` 的 id/fullName→name 映射，并用 workspace 的 `repositoryId/repositoryFullName → repositoryName` 补齐，用于 Sessions 区分组名解析。
  - 刷新事件：`workspace_list/created/changed/deleted/archived/ready/failed`、`accounts_list/changed`、`account_login_succeeded`、`github_account_auth_refreshed`、`github_logout_success`、`account_profile_updated`（120ms 防抖）。
- 侧栏状态持久化：`collapsed`（Ctrl+B 或头部按钮切换）、`width`（分隔条拖拽/键盘调整提交时）、`hiddenNavItems`、`expandedGroups`、`projectsExpanded`、`sessionsExpanded` 写入 `localStorage`，启动时恢复；`sidebarStore` 在非浏览器环境回退默认值。
- 导航高亮：`router/navConfig.ts` 导出 `SIDEBAR_NAV_ITEMS`、`activeSidebarNavItemId(pathname)`、`isSidebarNavItemActive(id, pathname)`；`/` 与 `/new` 高亮 `home` 项（原版 `Qie` 定义 `Home`，渲染处 App-CadoFbyw.js:884610 覆盖为 `New` + plus 图标，`navConfig` 的 `New` 与渲染结果一致），`/dashboard*` 高亮 `Dashboards`，`/cloud*`、`/templates`、`/software-factories*` 高亮 `Automations`。
- Get started 入口：`SidebarNav` 末尾固定渲染 `Get started` 行（`data-testid="sidebar-get-started"`，`SIDEBAR_NAV_ITEM_CLASS`），点击导航 `/get-started`；当 `pathname === '/get-started'` 时 `data-selected="true"` 且 `aria-current="page"`。路由与页面由 T04 提供（`PATHS.getStarted`），壳层以常量 `GET_STARTED_PATH` 连接，避免在 T04 合并前产生跨分支类型依赖。
- 侧栏 Sessions 数据源为 `@/stores/sessionStore`（`sessions` Map / `loaded` / `viewMode` / `sortMode` / 筛选器），经 `projectSessions` 投影；`Pinned` 分组默认展开，其余分组默认折叠、包含当前会话（路由 `/chats/:id` 或 `activeSessionId`）的分组自动展开；点击会话行执行 `sessionActions.openSession(id)` 并导航到 `/chats/:id`。
- Sessions 分组标题解析（`repository:<key>` 段）：优先 `workspaceNames[key]`（`useSidebarData().workspaceTitles`，来自 `list_workspaces` 的 `workspace.id → workspace.name`，经 `AppShell → Sidebar → SidebarSessions` 传入），其次 `repositoryNames[key]`（GitHub 仓库），都没有时才回退原始 key；因此以 workspace 为键的分组显示工作区名而非 `ws-...` id。

## 样式

不新增 CSS：全部使用 `frontend/src/styles/original/*.css` 中已编译的原版 Tailwind 类与 `data-*` 属性选择器
（`data-sidebar-row`、`data-sidebar-section-header`、`data-sidebar-collapsed`、`data-sidebar-resizing`、`app-layout-shell`、
`home-glass-sidebar` 等）。壳层根节点注入 `--sidebar-expanded-width` / `--sidebar-settled-width`，CSS 据此计算侧栏轨道宽度。

## 验收

- `npx tsc --noEmit -p frontend` 中 `src/shell/**` 与 `src/App.tsx` 无错误。
- 截图对照 `github-app-no-soure/files/ui-ws-chat.png` 与 `ui-ws-conversation2.png`：侧栏宽度 280px、灰底 `bg-muted`、右侧边框、
  顶部折叠/搜索/前进后退按钮位置、导航选中行圆角高亮、Projects 空态、Sessions 悬浮筛选/新建按钮与仓库分组、页脚用户行均一致。
- 启动后 `#startup-loader` 被移除；折叠后仅留 44px 折叠按钮，悬停滑出侧栏；拖拽分隔条可调整宽度并持久化。
- 侧栏 Quick links 中可见 `Get started` 行，点击进入 `/get-started` 且该行高亮。

## 本次核对与修复记录（T05）

对照原版 `App-CadoFbyw.js` 等 chunk 的差异与修复（详见 `docs/research/01-core-shell.md` 表格）：

- `Sidebar.tsx`：滚动渐隐背景变量改为原版 `var(--background-color-default)`；滚动视口补 `data-sidebar-scroll-mask` / `data-fade-top` / `data-fade-bottom`，`scroll-pt` 仅展开时启用；`SidebarNav` 新增 `Get started` 入口。
- `sidebarStore.ts`：默认隐藏导航项改为原版 `['issues','spaces']`（`V2t`）。
- `SidebarFooter.tsx`：用户行 `aria-label` 改为原版 `${displayName}, open user menu`。
- 文档中旧 CSS 哈希名统一为 `app-base.css` / `app-sidebar.css` / `github-theme.css`。
