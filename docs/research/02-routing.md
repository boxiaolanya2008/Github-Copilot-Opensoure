# 02 路由与导航 — 原版调研

来源目录：`github-app-no-soure/files/github-exe-extracted/assets/`（只读数据）。

## 1. 原版路由切片

主文件：`router-CRF5z5Cx.js`（209,729 bytes，react-router data router `createBrowserRouter` 配置 + 路由级 lazy 加载）。

### 1.1 路由树（提取结果）

根路由 `bo[]`：

- 顶层 `{ element: <qn/>, errorElement: <$a/>, HydrateFallback }`
- 独立窗口壳层：`l.slice(1)`、`c.slice(1)`、`Xt.slice(1)`（`Xt`/`Yt`/`Zt` 来自 `appCanvasPaths-Dz5gpmJ8.js`：`/canvas-window/:instanceId`、`/app-canvases/:instanceId`、`/app-canvases/builtin/:instanceId`），各自内嵌 `AppLayout` + index lazy 视图（`ProjectWindowView`、`SessionWindowView`、`AppCanvasWindowView`）。
- 主壳层 `{ element: <Qa/>, children: [...] }`，`Qa` 在 `/onboarding` 渲染引导视图，其余渲染 `Ke`（主壳层）。

主壳层子路由（path → lazy 视图）：

| 原版 path | 视图 / 说明 |
|---|---|
| `onboarding` | 引导（`Qa` 特判） |
| index | `HomeView` |
| `new` | `HomeView` |
| `spaces/:spaceId?` | `SpaceView`，loader `co`（无 `spaceId` 时跳转 `lastSpaceId`） |
| `security` | `SecurityView` |
| `takeoff/:projectId?` | loader 重定向 `ve(url, ee(pathname, search) ?? '/')` |
| `cloud-projects/:repo?/:agent?` | `CloudProjectView` |
| `se.slice(1)`（`/my-copilot`，`Rzt`） | `MyCopilotRoute`（`ChatSessionShell variant="home"` + `ChatsView`；无访问权限时 `GuardedNavigate to="/"`） |
| `grid` | `SessionGridView` |
| `health` | `HealthCheckView` |
| `Zt.slice(1)`（`app-canvases/builtin/:instanceId`） | `AppBuiltinCanvasView` |
| `Yt.slice(1)`（`app-canvases/:instanceId`） | `AppCanvasView`（loader 加载模块并记录实例 visit） |
| `ze/Xe/We.slice(1)` | 诊断视图：`ProcessDiagnosticsView`、`WebViewDiagnosticsView`、`PlatformDataDiagnosticsView` |
| `Yn`（无 path，容器） | `ChatSessionShell`，children：`chats`、`chats/:chatId` → `ChatsView` |
| `Xn` | `projects/:projectId` → `ProjectShell` |
| `issues` | `MyWorkSectionRoute itemType="issue"`，child `:owner/:repo/:number` → `MyWorkSectionDetailRoute` |
| `pulls` | `MyWorkSectionRoute itemType="pr"`，child `:owner/:repo/:number/*` → `MyWorkSectionDetailRoute` |
| `mywork/*`、`inbox/*` | `LegacyMyWorkRedirect` |
| `workflows` | `WorkflowsView`，children：index（`WorkflowGalleryRoute`）、`new`、`dreaming/:accountId/:scope/:runId`（`DreamRunRoute`）、`cloud/:workflowId/:runId`（`CloudWorkflowRoute`）、`cloud/:workflowId`（`CloudAutomationDetailRoute`）、`groups/:owner/:repo/:groupId`（`AutomationGroupRoute`）、`:taskId/:runId`（`WorkflowRunRoute`）、`:taskId`（`LocalAutomationDetailRoute`）、`templates`（`WorkflowTemplatesRoute`） |
| `recent` | `RecentWorkspacesView` |
| `software-factories` / `.../factories` / `.../new` / `.../drafts/:draftId` / `.../:automationId/*` | 软件工厂路由，带 loader 重定向 |
| `extensions` | `ExtensionsView` |
| `Qt`（`owners/github/:accountId/:owner`，`ownerPaths-*`） | `OwnerPage` |
| `oo`（`repositories/github/:accountId/:owner/:repo`）、`so`（`repositories/:projectId`） | `RemoteRepositoryLayout` / `RepositoryLayout`，children 由 `ao()` 生成 |
| `te`（`repositories/:projectId/provider-pulls`） | `ProviderRepositoryPage` |
| `activity` | loader 重定向 `/` |
| `workspaces` | `<GuardedNavigate to="/" replace />` |
| `workspaces/:workspaceId` | `element: null`（由项目/会话解析后导航） |

`ao()`（仓库嵌套路由）：index → `<GuardedNavigate to="code" replace />`；`code/*` → `RepositoryCodeRoute`；`commits` → `RepositoryCommitsRoute`；`commits/:sha` → `RepositoryCommitRoute`；`pulse`、`dashboards/:dashboardTabId` 各带 `ro()` 子路由（index → `RepositoryPulseRoute`、`issues/:number`、`pulls/:number/*`）；`...io().filter(!index)` 追加 `issues`（child `:number`）、`pulls`（child `:number/*`）。

全局导出：`prefetchRouteModules`（对路由树收集 lazy 后 `requestIdleCallback` 逐个预取）、`preloadInitialWorkspaceView`、`router`。`lo(e)` 在路由变化时处理窗口标题/页面视图，绑定 `Se(bo); j(lo)`。

### 1.2 与 SPEC 的映射约定

SPEC 第 3 节采用重建后的扁平页面表（`frontend/src/pages/*Page.tsx`，默认导出），由 redo-02 在
`frontend/src/router/routes.tsx` 全部接入；原版路径常量在 `frontend/src/router/paths.ts` 中保留（含
`app-canvases/:instanceId`、`canvas-window/:instanceId`、`owners/github/:accountId/:owner` 等模式）。
原版 `/my-copilot` 保留并映射到 `ChatsPage`（与 `MyCopilotRoute` 渲染 `ChatsView` 等价）。

## 2. GuardedNavigate

`GuardedNavigate-RGupWIV9.js`：

- Props 透传 react-router `Navigate`（`to`、`replace`、`relative` 等）。
- 用 `useResolvedPath(to, {relative})` 计算目标 URL，与 `useLocation()` 当前 URL 比较；相同（自跳转）时渲染错误态：
  - 拖拽条 `<div data-tauri-drag-region className="h-[44px] w-full shrink-0" />`
  - 容器 `flex h-full flex-col bg-default text-default`
  - `ErrorState` 文案：`Something went wrong` / `This page tried to redirect to itself. Go home to continue.` / 按钮 `Go home` → `navigate('/', {replace:true})`。
- 否则渲染 `<Navigate {...props} />`。

重建实现另增加 `requireOnboarding` 选项：读取 `localStorage['copilot-rebuild.onboarded']`（或 `copilot-rebuild.settings` / `copilot:settings` 中的 `onboardingComplete|hasCompletedOnboarding|onboarding_completed|onboarded`），未完成且目标非 `/onboarding` 时重定向到 `/onboarding`。默认不启用，避免阻塞各页面截图与开发。

## 3. Breadcrumbs

`breadcrumbs-DNRtwLbh.js`：

- `Breadcrumbs`：`<nav aria-label="Breadcrumb">`，基础类
  `flex items-center gap-2 whitespace-nowrap [&>:last-child]:font-semibold`；
  `variant="view-header"` 追加 `min-h-7 pl-2 text-body-ui [--breadcrumb-font-size:var(--text-body-ui)]`，默认 `text-body-medium`。
- `BreadcrumbItem`：`span`，类 `cursor-default text-[length:var(--breadcrumb-font-size,var(--text-body-medium))]`；
  传入 `trailingIcon` 时外层包裹 `inline-flex items-center font-semibold`，图标类 `ml-1 size-4 text-muted`。
- `BreadcrumbSeparator`：`span` 类 `text-muted`，`aria-hidden="true"`，默认文本 `/`。

`RepositoryBreadcrumbNavigation-D___0dWj.js`（redo-16 使用）：复用上述原语，下拉切换仓库，触发
`create_github_repository_identity` 命令、错误 toast `Repository couldn't be opened` / `Reconnect to GitHub and try again.`。

## 4. ErrorState / NotFound

`error-state-C1TrJJCN.js`：

```
<div role="alert" class="flex flex-1 flex-col items-center overflow-y-auto w-full">
  <div class="flex flex-1 flex-col items-center justify-center px-8 text-center w-full min-w-0">
    <div class="flex max-w-2xl w-full min-w-0 flex-col items-center overflow-x-hidden">
      <h2 class="font-semibold text-default text-title-small">{title}</h2>
      <p class="mt-1.5 text-body-ui text-muted break-words">{description}</p>
      {children && <div class="mt-4 w-full min-w-0">…</div>}
      <div class="mt-4 flex gap-2"><Button onClick={onAction}>{actionLabel}</Button></div>
```

路由 `$a`（错误边界）404 文案：`Page not found` / `The page you're looking for doesn't exist.` / `Go home` → `navigate('/')`，
外层 `flex h-screen flex-col bg-default text-default` + 44px 拖拽条。NotFound 由 redo-02 放在
`features/navigation/NotFoundPage.tsx` 并默认导出。

## 5. 命令面板（command palette）

来源：`command-palette-Bl707qiR.js`、`paletteItems-By0c6JeL.js`、`commandMenuItems-CBuoJ7TI.js`、`App-CadoFbyw.js` 中的调用方。

### 5.1 面板结构与类名

- 挂载到 `#portal-root`（dialog 模块 `Z()` 创建），`data-dialog-layer="floating"`。
- 遮罩：`fixed inset-0 z-dialog bg-[var(--background-color-overlay-backdrop)] transition-none`，`data-window-backdrop`，`instantEnter:true` 时不加起始透明度类。
- 面板：`fixed pixel-center z-dialog w-full rounded-large flex flex-col overflow-hidden origin-center` +
  `shadow-[var(--shadow-floating-border-small)]` + 过渡类
  `[transition:max-width_300ms_ease-out,height_300ms_ease-out,top_300ms_ease-out,background-color_300ms_ease-out] data-starting-style:transition-none data-ending-style:transition-none outline-none motion-reduce:transition-none` + `surface-floating bg-muted`。
- 默认尺寸：`maxWidth: min(640px, calc(100vw - 4rem))`、`height: min(400px, calc(100vh - 8rem))`；带聊天内容模式 720px/900px。
- 输入区：`relative flex`，有子页时左侧返回按钮 `IconButton variant="invisible" size="small" aria-label="Back"`（图标 `oe`），
  输入框类 `flex-1 min-w-0 py-3 text-body-ui text-default outline-0` + `pl-4|pl-2` + `pr-4|pr-2`，
  `aria-label`/`placeholder` 默认 `Search or jump to...`，`spellCheck=false`。
- 列表：`flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden border-t border-muted scroll-pt-9 scroll-pb-2 outline-0 px-2 pb-2 pt-3 transition-opacity duration-150 ease-out motion-reduce:transition-none`。
- 空态：`px-4 text-center text-body-ui text-disabled`，文案 `No results found`。
- 分组标题：`text-caption font-semibold text-muted px-3 py-1.5`。
- 普通行（`Ne`）：`group relative flex cursor-default items-center rounded-medium py-1.5 text-body-ui text-default font-normal outline-none data-highlighted:bg-control-transparent-active gap-3 pr-3 pl-3`；
  禁用行内容不透明度 `opacity-50`；右侧 `data-command-palette-trailing-content` 容器
  `flex min-w-0 shrink-0 items-center gap-3 pl-2 max-w-[50%]`，描述 `min-w-0 text-caption text-muted truncate`。
- 键盘：`ArrowUp/Down` 高亮、`Enter` 选中、`Escape` 有子页则返回上一页否则关闭、`Backspace` 空输入时返回上一页。
- `paletteItems` 构建行：`{ id: 'command-'+id, label, description, value: [label, keywords...].join(' '), icon, commandId, disabled, disabledDescription, unavailableReason }`；`choose` 类型命令生成子页 `placeholder: `${prompt}…``，选项 hint 为 `Active`。

### 5.2 调色板里的分组（App-CadoFbyw.js）

- `Actions`：`action-create-workspace`（`New session`）、`action-create-project`（`Add repository`）、`chat`（`Chat without a repository`）、`action-unlock-private-preview` 等。
- `Navigation`：`navigation.home`、`navigation.customize`、`navigation.issues`、`navigation.pulls`、`navigation.automations`、`app.settings.open`、`navigation.manage-sessions`（由命令注册表行生成）。
- 其它：`Projects`、`Chats`、`Recent`、`Sessions`、`Automations`、`Debug`（依赖各业务 store，不在 R02 范围内）。

## 6. 命令注册表与快捷键

来源：`store-BUnuLOjE.js` 中命令定义对象（789 条）与快捷键格式化函数；`keybindingsStore-CNX6V6q-.js`；
`useCommandShortcuts-CUJl6CaE.js`。

### 6.1 导航命令定义（原版原文）

| command id | label | description | keywords | keyboard |
|---|---|---|---|---|
| `navigation.home` | Go to Home | Show the home page. | go-to-home, home | — |
| `navigation.my-copilot` | Go to My Copilot | Open My Copilot. | — | — |
| `navigation.dashboards` | Go to Dashboards | Open Dashboards. | — | — |
| `navigation.issues` | Go to Issues | Show your issues. | go-to-issues, issues, my-work | — |
| `navigation.pulls` | Go to Pull requests | Show your pull requests. | go-to-pull-requests, pulls, prs, my-work | — |
| `navigation.security` | Go to Security | Open Security. | go-to-security, security, alerts | — |
| `navigation.automations` | Go to Automations | Show your automations. | go-to-automations, automations, tasks | — |
| `navigation.customize` | Customize | Manage extensions and integrations. | customize, extensions, plugins, skills, marketplace | — |
| `navigation.manage-sessions` | Manage sessions | Show recent and archived sessions and the disk they use. | recent, archived, storage, disk, cleanup, delete sessions | — |
| `app.settings.open` | Open settings | Open Settings. | go-to-settings, settings, preferences | General global, `mod+,`, inFormFields |
| `app.quick-open` | Command palette | Open the app-wide quick open dialog. | quick open, search, jump, palette | General global, `mod+k`、`mod+shift+p`, inFormFields |
| `app.shortcuts.help` | View keyboard shortcuts | Open the keyboard shortcuts help dialog. | keyboard shortcuts, hotkeys, keybindings, bindings, commands, keys, help | General global, `shift+?` |
| `navigation.history.back` | Go back | Navigate to the previous location. | back, history | Navigation global, `mod+[`, inFormFields, repeats |
| `navigation.history.forward` | Go forward | Navigate to the next location in history. | forward, history | Navigation global, `mod+]`, inFormFields, repeats |
| `navigation.session.previous` | Previous session | Navigate to the previous session in the sidebar. | previous session, navigate | Navigation global, `mod+shift+BracketLeft`（hint `mod shift [`）, useKeyCode, inFormFields, repeats |
| `navigation.session.next` | Next session | Navigate to the next session in the sidebar. | next session, navigate | Navigation global, `mod+shift+BracketRight`（hint `mod shift ]`）, useKeyCode, inFormFields, repeats |
| `navigation.sidebar.toggle` | Toggle sidebar | Show or hide the main sidebar. | sidebar, toggle | Navigation global, `mod+b`, inFormFields |
| `app.workspace.jump` | Go to session by number | Jump to a visible session by number. | switch workspace, go to session, jump | General global, `mod+1..mod+9`（hint `mod 1–9`）, keyArg `position`, remappable false, inFormFields |
| `app.workspace.next-unread` | Next unread session | Jump to the next unread session. | next unread, session | General global, `mod+u`, inFormFields |

### 6.2 Keybinding 存储与格式化

`keybindingsStore-CNX6V6q-.js`：覆盖映射 `commandId → keys[]`，写回设置 RPC `write('keybindings',{set,unset})`、
`resetAll` 写 `{replace:'application'}`；`steal` 抢占其他命令的绑定；hooks：`useCommandKeybinding`、
`useKeybindingsForCommand`、`useKeybindingOverrides`、`subscribeKeybindings`。
提示格式化（store 内 `Hf`/`Af`）：`mod` 在 Mac 显示 `⌘`、其他平台 `Ctrl`；Mac 连写（`⌘K`），其他平台 `+` 连接（`Ctrl+K`）；
修饰键顺序 `ctrl < meta/mod < alt < shift`。

### 6.3 useCommandShortcuts

`useCommandShortcuts-CUJl6CaE.js`：

- 监听 `document` capture 与 `window` bubble 两阶段，按命令策略的 `contexts` 过滤（`global`）。
- 可编辑元素判定：`INPUT`（除 button/checkbox/color/file/hidden/image/radio/range/reset/submit）、`TEXTAREA`、`SELECT`、
  `isContentEditable`、角色 `searchbox|slider|spinbutton|menuitem|menuitemcheckbox|menuitemradio|option|radio|textbox`。
- 非 `inFormFields` 的命令在表单内忽略；`repeats=false` 时拦截重复按键；命中则 `preventDefault()`（capture 阶段还 `stopPropagation()`），
  将 `keyArg` 放入 input，然后调用命令执行器。
- `AltGraph` 过滤、composedPath 首元素。

### 6.4 重建实现

- 默认绑定与文案逐字保存在 `features/navigation/commands.ts`。
- 覆盖存 `localStorage['copilot-rebuild.keybindings']`（无后端设置命令依赖），API 保持 `getOverrides/set/steal/clear/reset/resetAll/replaceAll` 的语义（领域命名：`getKeybindingOverrides/setKeybinding/stealKeybinding/clearKeybinding/resetKeybinding/resetAllKeybindings/replaceAllKeybindings`）。
- `useCommandShortcuts` 以 `getActiveKeybindings` + `matchKeybinding` 实现同等匹配与可编辑元素策略。

## 7. F6 分区域导航（f6Nav）

`f6Nav-BKRDvvmM.js` 常量：`data-f6-nav`、`data-f6-nav-order`、`data-f6-focus-target`、`data-f6-nav-focused`、`data-f6-nav-ring`、
`Utility`；焦点陷阱选择器 `[data-f6-focus-trap][data-open], [role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]`。

- 可见性：排除 `data-f6-nav-hidden`、`[inert]`、`[aria-hidden='true']`、`:disabled`、非 fixed 且 `offsetParent===null`、宽高为 0。
- 排序：`data-f6-nav-order="before-parent"` 的元素移动到最近父导航元素之前。
- 焦点：`F6` 前进，`Shift+F6` 后退，循环；若元素 `tabindex="-1"` 则聚焦并显示 `data-f6-nav-ring` 浮层（跟随 rect/圆角）。
- 对话框打开或 `[role=menu]` 存在时不处理。

## 8. workflowNavigation 与 quickOpenConnectedRepos

- `workflowNavigation-B4XR69zL.js`：把运行/任务映射到可打开目标并给出不可用原因原文：
  `Preparing session`(session_pending)、`No session for this run`(session_missing)、`Loading session`(workspace_loading)、
  `Workspace used by a newer run`(workspace_reused)、`Session deleted`(session_deleted/workspace_deleted)、
  `Session files missing`(workspace_worktree_missing)、`Session archived`(session_archived/workspace_archived)。
  重建为 `features/navigation/workflowNavigation.ts`（`describeWorkflowRunUnavailableReason` 等）。
- `quickOpenConnectedRepos-JLRgLE9f.js`：把已连接仓库集合归并为
  `{ repos, repoSet, repoToProjectId, installedByRepoKey }`；安装键规则来自 `RepoPicker`：
  `buildRepositoryKey(owner,repo,host) = `${host==='github.com'?'':host+':'}${owner}/${repo}`.toLowerCase()`，
  有 `githubAccountId` 时 `accountId:key`，否则写 `legacy:`+hostedKey 与 hostedKey。重建于
  `features/navigation/quickOpenConnectedRepos.ts`。

## 9. 侧栏导航项（App-CadoFbyw.js `Qie`/`z8`）

| id | label | command |
|---|---|---|
| home | Home（侧栏显示为 New） | navigation.home |
| my-copilot | My Copilot | （无命令映射，走独立路由） |
| pulls | Pull requests | navigation.pulls |
| issues | Issues | navigation.issues |
| security | Security | navigation.security |
| spaces | Dashboards | （无命令映射） |
| workflows | Automations | navigation.automations |
| extensions | Customize | navigation.customize |

已登记在 `frontend/src/router/navConfig.ts`（供 redo-01 壳层复用）。

## 10. 偏差说明

1. SPEC 页面表与原版路径不同（如 `/repositories/:projectId`、`/owners/github/...` 改为 `/:owner/:repo` 嵌套与 `/groups/...`），`routes.tsx` 以 SPEC 为准，原版路径模式保留在 `paths.ts` 常量中供后续扩展。
2. 原版 router 使用 `createBrowserRouter` + route lazy + loader/errorElement；重建基线 `main.tsx` 使用 `BrowserRouter`，`App.tsx` 渲染 `AppRoutes`，故 `routes.tsx` 用 `<Routes>`，暂不迁移 data router（不改他人文件）。
3. `keybindingsStore` 原版经设置 RPC 持久化；重建仅写 localStorage，待设置域命令稳定后可替换。
4. 命令面板未接入业务数据分组（Projects/Chats/Recent/Sessions/Automations/Debug），只含 Actions 与 Navigation 两组（其余由各领域在后续接入 `groups` prop）。
