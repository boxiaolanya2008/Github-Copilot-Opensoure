# S68 子系统：删除侧栏 Projects 分区与 Project 入口（R7-03）

> 调研依据：[docs/research/68-remove-projects.md](../research/68-remove-projects.md)。相关既有文档：`docs/subsystems/01-core-shell.md`、`docs/subsystems/60-sidebar.md`、`docs/subsystems/19-workflows.md`、`docs/subsystems/44-cloud-ui.md`。

## 1. 职责与结果

用户要求删除侧栏 `Projects` 分区及 Project 相关代码与入口，侧栏只保留会话（Sessions，按工作区分组）与工作区选择（composer 内）。

| 文件 | 变更 |
|---|---|
| `frontend/src/shell/Sidebar.tsx` | 移除 `SidebarProjects` 导入与渲染；不再解构/使用 `projects`；`SidebarProps.projects` 改为可选兼容字段 |
| `frontend/src/shell/SidebarNav.tsx` | 无 Project 入口，未改动 |
| `frontend/src/pages/ProjectPage.tsx` | 删除 |
| `frontend/src/features/workflows/ProjectShellView.tsx` | 删除 |
| `frontend/src/router/routes.tsx` | 移除 `ProjectPage` 导入；`CLOUD_ROUTE_PATTERNS.project` 路由改为 `<Navigate to={PATHS.home} replace />`（旧链接回到首页） |
| `frontend/src/router/paths.ts` | 未改动；保留 `project(projectId)` 与 `CLOUD_ROUTE_PATTERNS.project` 供测试与旧引用兼容 |

## 2. 行为约定

- 已登录侧栏：`SidebarNav`（New / My Copilot / Pull requests / Issues / Security / Dashboards / Automations / Customize / Get started / Onboarding）→ `SessionWorkspaceTree`（Sessions 按工作区分组，组内 `+` 新建会话）→ `SidebarFooter`。不再出现 `Projects` 标题、`+` 与 `No projects yet` / 项目行。
- 未登录侧栏：`SidebarNav` 仅显示 `Sign in`（既有行为不变）。
- `/projects/:projectId`：重定向到 `/`，不再加载项目数据。
- 不删除：`/cloud-projects` 云项目页面及 `CloudProjectsPage`、`cloudStore`、后端 `cloud_projects` 命令；composer 工作区选择；`/workspaces` 与 `/workspaces/:id` 页面。
- 暂留未渲染代码：`shell/SidebarProjects.tsx`、`useSidebarData.ts` 的 `projects`/`buildProjects`、`shell/index.ts` 导出、`AppShell.tsx` 的 `projects={sidebarData.projects}` 传参——均不在本任务 files_owned，待后续任务清理；`SidebarProps.projects` 可选兼容说明见调研文档第 4 节。

## 3. 验证

```
npx tsc --noEmit -p frontend/tsconfig.json
npx vitest run tests/r6-workspace-sidebar.test.ts tests/auth-pages.test.ts
```
