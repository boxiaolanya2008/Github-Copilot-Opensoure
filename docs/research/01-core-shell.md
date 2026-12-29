# 01 — 核心入口与壳层（调研）

## 来源切片

| 原版文件（`github-app-no-soure/files/github-exe-extracted/assets/`） | 用途 |
|---|---|
| `App-CadoFbyw.js` | 根壳层：`app-layout-shell`、侧栏浮动表面/头部栏/页脚、快捷导航、Projects/Sessions 区、入口加载移除 |
| `CloudComputerThumbnail-PfdR9gap.js` | `app-layout-shell` 类名常量（`grid h-full grid-rows-[minmax(0,1fr)] bg-default text-default`） |
| `action-list-CgTfXmlt.js` | 侧栏行基础组件（`<li>` + `<button data-selected>` + `data-leading-visual` / `data-trailing-visual`） |
| `sidebarStore-B3Txerv4.js` | 侧栏 store（折叠/宽度/筛选视图模式/排序） |
| `App-qt0aIhk0.css` / `App-DVxaXLQC.css` / `main-DsiH8pLb.css` | Tailwind 产物与 `app-layout-shell` 网格列变量、`data-sidebar-collapsed` 规则 |
| `index.html` + `frontendStartup-BcPdVRp8.js` | 启动加载器 `#startup-loader`，挂载后移除 |
| `ChatSessionShell-DQaf0MOT.js`、`WorkspaceView-Chy-k-E3.js`、`view-header-BmMCcn4L.js` | 内容区顶栏（`workspace-header`：标题按钮 + Run 按钮） |
| `SecondaryWindowChrome-8ZCdwuAa.js`、`windowsCustomTitlebar-C7J2bo3x.js` | 窗口 chrome 内容容器 `[data-window-chrome-content]` 与标题栏预留（`data-window-caption-spacer`） |
| `breadcrumbs-DNRtwLbh.js` | 面包屑（由内容区页面使用，不在壳层内） |

## 原版 DOM 结构（经 `node scripts/serve-original.mjs` + `scripts/screenshot.mjs` 抓取真实 DOM 核对）

根容器：

```
#root
└─ div.h-screen.min-h-0
   └─ div.h-full.min-h-0[data-window-chrome-content]
      └─ div.contents
         └─ div.h-full
            └─ div.app-layout-shell.grid.h-full.grid-rows-[minmax(0,1fr)].bg-default.text-default
               ├─ div[data-testid=app-sidebar-reveal][data-app-sidebar-reveal].col-start-1.row-start-1.h-full.min-w-0
               │  └─ section[aria-labelledby=sidebar-heading].relative.z-10.h-full.min-w-0.overflow-visible
               │     ├─ h2#sidebar-heading.sr-only "Sidebar"
               │     ├─ div[data-testid=sidebar-header-bar].absolute.top-0.left-0.z-50.flex.h-11...
               │     │  ├─ div[data-testid=sidebar-toggle-wrapper].ml-1 → 折叠按钮 (navigation.sidebar.toggle)
               │     │  ├─ div.flex-1[data-tauri-drag-region]
               │     │  └─ div[data-testid=sidebar-header-actions] → Search / Back / Forward
               │     └─ div.h-full.overflow-visible
               │        └─ div[data-testid=sidebar-floating-surface][data-sidebar-root].h-full.bg-muted
               │           └─ div.group/sidebar.relative.isolate.flex.h-full.flex-col.border-r.border-muted.bg-muted.pt-2.select-none
               │              ├─ div.home-glass-sidebar[aria-hidden]
               │              ├─ div[role=separator][aria-label="Resize sidebar"]
               │              ├─ div.h-11.shrink-0[data-tauri-drag-region]
               │              ├─ div.relative.isolate.flex-1.overflow-hidden.min-h-0
               │              │  ├─ 顶部滚动渐隐层
               │              │  ├─ div[data-testid=sidebar-scroll-viewport].relative.z-base.h-full.overflow-x-hidden.overflow-y-auto...
               │              │  │  └─ div.pt-0.5.pb-4 → SidebarNav + SidebarProjects + SidebarSessions
               │              │  └─ 底部滚动渐隐层
               │              └─ nav[data-sidebar-footer][aria-label="User profile and settings"]
               └─ main[data-app-shell-main].col-start-2.row-start-1.z-0.flex.min-h-0.min-w-0.flex-1.flex-col.overflow-hidden
                  ├─ div.contents[data-app-shell-banner]
                  └─ div.min-h-0.flex-1 → 路由内容
```

## 关键还原细节

- 布局变量由 `.app-layout-shell` 消费：`--sidebar-expanded-width` / `--sidebar-settled-width`（由壳层根 style 提供），
  折叠时在根元素加 `data-sidebar-collapsed`，CSS 将轨道宽度置 `0px`；拖拽时加 `data-sidebar-resizing`。
- 侧栏宽度：默认 280，最小 220，最大 480，持久化到 `localStorage['sidebarWidth']`（对应原版 appState `sidebarWidth`）。
- 折叠后仅保留顶部 44px 宽的折叠按钮；鼠标移入侧栏区域时浮动表面滑出（`-translate-x-1 opacity-0` ↔ `translate-x-0 opacity-100 shadow-small`）。
- 快捷导航（原版 `Qie` 数组）：`home` 显示为 `New`（加号图标）、`pulls` → `Pull requests`、
  `workflows` → `Automations`、`extensions` → `Customize`；其余（`issues`、`security`、`spaces`/`Dashboards`、`my-copilot`）
  收进 `More` 弹出菜单，菜单底部有分隔线和 `Edit sidebar...`（切换各项显隐的 switch 面板）。
- 导航行类名：`relative grid min-w-0 flex-1 rounded-medium px-2 ... data-[selected=true]:bg-control-transparent-selected ... !rounded-[6px] group/nav-item`；
  `data-sidebar-nav-item=<id>` 与 `aria-current="page"` 标记当前路由。
- Projects 区：`section.mt-4.px-2[aria-labelledby=sidebar-agents-heading]` + `div[data-sidebar-section-header]`（`Projects` 折叠按钮 + `+` 按钮
  `aria-label="New project, Ctrl + Alt + Shift + N"`）；空态 `ul#sidebar-agents-list[role=tree]` 内
  `li[role=treeitem][aria-disabled=true][data-roving-key="__sidebar-tree-empty:agents__"]` 文案 `No projects yet`。
- Sessions 区：`div[data-sidebar-session-list]`，右上方悬浮 `h3.sr-only "Sessions"` + `Configure sessions`（`list-filter` 图标，
  `data-sidebar-session-configuration`，菜单含 `Group by`/`Sort by`）与 `New session`（`+`，`data-testid=sidebar-new-session`）；
  内容为 `Sessions` 区块标题（`h4` + 折叠按钮 + `w-14` 占位）和 `ul[role=tree]`；每个仓库分组是
  `li[role=treeitem][aria-level=1][aria-expanded]`，内含 `div[data-testid=repository-group-row][data-repository]`
  （文件夹图标 ↔ hover 时换 chevron、标签、hover 操作 `+` 按钮 `New session in <name>`），展开后子 `ul[role=group]` 中每行
  `li[role=treeitem][aria-level=2][data-testid=sidebar-workspace-row-<id>]`，行内容 `div[data-sidebar-row][data-selected]`
  含状态点 `span[data-badge-status]`、`sidebar-label-marquee-viewport` 文本；无数据时显示 `No sessions yet`。
  原版分组默认折叠，仅包含当前路由 workspace 的分组自动展开。
- 页脚：`nav[data-sidebar-footer]`，用户按钮（头像 `data-component=Avatar`、`--avatar-size: 20px`、名称 `truncate`），
  右侧 `Share feedback`（`message-circle-heart`）与 `Settings, Ctrl + Comma`（`settings`，`data-command=app.settings.open`）。
- 内容区顶栏（会话视图 `workspace-header`）：`header.flex.h-11.shrink-0.items-center[aria-label=Utility][data-testid=workspace-header]`，
  左侧 `h1.sr-only "Session: <title>"` + 标题按钮 `data-session-information-trigger`（`workspace-title-trigger` + chevron-down），
  右侧 `data-testid=workspace-header-actions` 中 `Run` 按钮（默认小号按钮样式 + `lucide-play` 图标）。
- 启动时移除 `#startup-loader`（原版 `fM()`：`document.getElementById('startup-loader')?.remove()`）。
- 主题选择器：原版由 bootstrap 给 `<html>` 设置 `data-visual-refresh data-theme-source=github data-color-mode data-light-theme data-theme-tone data-platform data-windows-custom-titlebar`；
  壳层仅在缺失 `data-color-mode` 时写入浅色 GitHub 默认值，避免与样式层的主题管理冲突。

## 数据与协议

壳层通过现有 flat WS 协议与会话 store 读取侧栏数据（失败时静默降级为空列表）：

- `list_workspaces`（`{ include_archived: false }`）→ `{ workspaces: WorkspaceSummary[] }`，按 `repositoryId` 聚合，用于 `/workspaces/:id` 顶栏标题回退。
- `list_repositories` → `{ repositories: RepositorySummary[] }`，建立 `id → name` 映射，用于侧栏 Sessions 区把 `session.repositoryId`（如 `repo_octocat_copilot-desktop`）解析为仓库名（如 `copilot-desktop`）。
- `list_projects` → `{ projects: [...] }`（后端未实现时显示空态 `No projects yet`）。
- `list_accounts` → `{ accounts, defaultAccountId }`，页脚显示默认账户的 `name || login` 与 `avatarUrl`。
- 侧栏 `Sessions` 区的会话行来自 `@/stores/sessionStore`（`list_sessions` 由 redo-08 的 `sessionActions.loadSessions()` 拉取），经 `@/features/chats/sessionPresentation` 的 `projectSessions()` 按 `viewMode`/`sortMode`/筛选器投影，行组件复用 `@/features/chats/SessionRow`；`Pinned` 分组默认展开，其余分组默认折叠，包含当前会话的分组自动展开；点击行执行 `sessionActions.openSession(id)` 并导航 `/chats/:id`。
- 订阅 `onServerEvent`：`workspace_list` / `workspace_created` / `workspace_changed` / `workspace_deleted` / `workspace_archived`
  / `workspace_ready` / `workspace_failed` / `accounts_changed` / `account_list` 时 120ms 防抖刷新。
