# 68 — 删除侧栏 Projects 分区与 Project 入口（R7-03 调研）

> 任务：R7-03。用户要求（截图 #17）：删除侧栏 `Projects` 分区及 Project 相关代码与入口，只保留会话（Sessions，按工作区分组）与工作区选择（composer 内）。
> 只读依据：`github-app-no-soure/files/github-exe-extracted/assets/`。

## 1. 原版侧栏结构（只读）

| 原版 chunk | 观察 |
|---|---|
| `App-CadoFbyw.js`（`sidebar-agents-heading` 附近） | 原版侧栏有 `Projects` 区：`id="sidebar-agents-heading"` 折叠标题 + `New project` `+` 按钮（`aria-label="New project"`、`sidebar-projects-new-project`）+ `role="tree"` 的 `sidebar-agents-list`，空态文案 `No projects yet`，加载态 `Loading cloud projects…`；行分 `cloud`（云项目）/ `cloud-project` 等 kind |
| `App-CadoFbyw.js`（`No sessions` 附近） | 独立的 `Sessions` 区（`h3 sr-only` 文案 `Sessions`、`No sessions` 空态、Group by / Sort by 配置、`New session` `+`），与 Projects 区并列 |
| `App-CadoFbyw.js`（`New project` / `New session` 按钮文案） | `t.scope === 'agents' ? 'New project' : 'New session'`：Projects 与 Sessions 共用侧栏树实现，按 scope 区分 |
| `App-CadoFbyw.js`（`ProjectShell` 相关，`ProjectShell-Cz4Ek_qP.js`） | 原版项目壳层 `ProjectShellView` 对应 `/projects/:projectId` 路由 |

## 2. 重建项目现状与差异

- 重建项目 `frontend/src/shell/Sidebar.tsx` 在已登录时依次渲染 `<SidebarProjects projects={projects} />` 与 `<SessionWorkspaceTree ... />`；`SidebarProjects.tsx` 的 `Projects` 区行源于 `list_workspaces`（按仓库/目录去重），点击进入 `/workspaces/:id`，`+` 跳 `/workspaces`，空态 `No projects yet`；数据由 `useSidebarData.ts` 的 `buildProjects` 生成。
- 重建项目另有独立的 `/projects/:projectId` 路由（`ProjectPage.tsx` → `features/workflows/ProjectShellView.tsx`），复用云项目 store 渲染项目头部/Overview/Automations/Sessions 标签页；该路由与侧栏 Projects 区并不互相依赖。
- 云项目相关入口 `/cloud-projects`（`CloudProjectsPage.tsx`）与 `PATHS.cloudProjects` / `PATHS.cloudProject` 是另一套独立页面，不在本次删除范围。

## 3. 用户要求与范围

- **删除**：
  1. 侧栏 `Projects` 区块的渲染与入口（`Sidebar.tsx` 不再挂载 `SidebarProjects`，不再传 `projects`）；
  2. `ProjectPage.tsx` 与 `features/workflows/ProjectShellView.tsx`（`/projects/:projectId` 页面实现）；
  3. `routes.tsx` 中 `/projects/:projectId` 指向 `ProjectPage` 的引用（改为重定向到 `PATHS.home`，避免旧深链落空）。
- **保留**：
  1. `SessionWorkspaceTree`（Sessions 按工作区分组、组内 `+` 新建会话）与 `SidebarNav` 其余导航（New/My Copilot/Pull requests/Issues/Security/Dashboards/Automations/Customize/Get started/Onboarding）；
  2. composer 中的工作区选择（`features/composer` 的 workspace picker，未改动）；
  3. 云项目 `Cloud projects`（`/cloud-projects` 路由、`CloudProjectsPage`、`cloudStore`、后端 `cloud_projects` 命令）；
  4. `SidebarProjects.tsx` 与 `useSidebarData.ts` 的 `projects` 字段（不在本任务 files_owned 内，保留但已无渲染入口）。

## 4. 兼容处理（未改动非 owner 文件）

| 兼容点 | 处理 | 原因 |
|---|---|---|
| `AppShell.tsx` 向 `Sidebar` 传 `projects={sidebarData.projects}` | `SidebarProps` 保留可选 `projects?: SidebarProjectRow[]`，组件内不再解构/使用 | `AppShell.tsx` 不在本任务 files_owned，避免编译失败；后续清理 AppShell 时可一并删除该 prop 与 `buildProjects` |
| `tests/auth-pages.test.ts` 断言 `CLOUD_ROUTE_PATTERNS.project`、`PATHS.project` | `paths.ts` 保留 `CLOUD_ROUTE_PATTERNS.project` 与 `project(projectId)` helper；`routes.tsx` 保留该 pattern 的路由行但重定向到首页 | 该测试不在本任务 files_owned，保持测试通过；路由已不再渲染项目页面 |
| `frontend/src/i18n/catalog.ts` 扫描 `pages/ProjectPage.tsx` | 未改动（glob 字符串，文件缺失无影响） | 不在 files_owned |
| `frontend/src/shell/index.ts` 导出 `SidebarProjects` / `SidebarProjectRow` | 未改动 | 不在 files_owned；保留导出不影响编译 |

## 5. 验证

```
npx tsc --noEmit -p frontend/tsconfig.json
npx vitest run tests/r6-workspace-sidebar.test.ts tests/auth-pages.test.ts
```
