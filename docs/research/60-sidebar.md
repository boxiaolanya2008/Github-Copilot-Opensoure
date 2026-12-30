# 60 — 侧栏 Sessions 工作区分组（调研）

> 任务：R6-07。目标：按原版 bundle 还原侧栏 Sessions 按工作区/项目文件夹分组（工作区行 + 缩进的会话行 + 组内新建会话按钮），
> 并确认侧栏不展示上下文/usage 用量。只读依据：`github-app-no-soure/files/github-exe-extracted/assets/`。

## 原版文件清单与依据

| 原版文件 | 观察 |
|---|---|
| `App-CadoFbyw.js`（`SidebarRepositoryGroupItem` / 运行时变量 `$5`，约 1013442 字节偏移处） | 分组行组件。根 `div[data-testid="repository-group-row"][data-repository=<分组 id>]`；内容区 `role=treeitem`（或 `div`），`id=sidebar-group-<id>`，`aria-label=<分组名>`，`data-selected=<当前>`；图标 `span[data-testid="repository-group-icon"][data-icon-variant]` 内为文件夹/仓库图标（默认 `kE`，`size=16`），hover/聚焦时切换 `span[data-testid="repository-group-chevron"]`（`ChevronRight`，`size=16`，`rotate-90` 表示展开）；标签 `span.block.min-w-0.truncate`，hover 时加右侧遮罩 `[mask-image:linear-gradient(to_right,black_calc(100%_-_24px),transparent)]`；操作区 `div[data-testid="repository-group-actions"]`，`div.group/repo-row` 右侧 `w-0` → hover `w-6` 展开，内含 `+` 按钮（`data-testid` 默认 `repository-group-new-workspace-action`，`aria-label="New session in <分组名>"`，`icon=Kg`）；`onPointerDown/onClick` 均 `stopPropagation()`，避免点击按钮触发展开/选中 |
| `App-CadoFbyw.js`（`K5` 分组容器） | 子列表 `ul.relative.m-0.list-none.p-0[role="group"][data-testid="repository-group-children-<id>"]`，级联行容器 `childrenLineClassName` 存在时先渲染 `<li role="presentation" aria-hidden="true" data-testid="repository-group-children-line-<id>" class="pointer-events-none absolute bottom-0 left-4 top-0 w-px rounded-full opacity-80 ...">` 连接线；`data-sidebar-session-summary-hint-group=<id>`；默认折叠，包含当前路由会话的分组自动展开（`expanded = expandedRepositoryGroups[id] ?? containsActive`） |
| `App-CadoFbyw.js`（`Sessions` 配置按钮 / 菜单标签） | `data-testid="sidebar-session-configuration" data-sidebar-session-configuration=""` 与 `aria-label="Configure sessions"`（有筛选激活时为 `Configure sessions, filters active`），图标 `Lh`（list-filter）；`Group by` 标签映射 `e7 = { grouped: 'Repository', state: 'Status', flat: 'Last updated', environment: 'Environment' }`；`Sort by` 映射 `t7 = { activity: 'Last activity', creation: 'Created', status: 'Status', 'alphabetically-asc': 'Name (A-Z)', 'alphabetically-desc': 'Name (Z-A)' }`；同区域还有 `New session` `+` 按钮 |
| `App-CadoFbyw.js`（session 侧栏行数据） | 原版分组树中会话行带 `data-sidebar-row`（选中 `data-selected`）、`data-sidebar-session-summary-hint-row`、状态点 `span[data-badge-status]`、标题 `sidebar-label-marquee-viewport`；`data-testid="sidebar-workspace-row-<id>"`。本重建项目统一复用 `features/chats/SessionRow`（`data-sidebar-row`、`data-selected`、`StatusMark` 状态点、`min-w-0 truncate` 标题），不另起一套行组件 |
| `sidebarStore-B3Txerv4.js` | 仅 125 字节 re-export shim（`export{...}from"./store-BUnuLOjE.js"`）；分组展开状态实际在 stores-core。本重建对应 `frontend/src/shell/sidebarStore.ts` 的 `expandedGroups` / `sessionsExpanded`（`localStorage` 持久化） |
| `ChatsView-D3Xu1TvN.js` / `ChatsView-Bxe0P3Z6.js` / `Workspaces` 相关 chunk | 侧栏会话分组数据来自会话 store 的 viewMode/sortMode 投影；`ChatsView-Bxe0P3Z6.js` 仅 67 字节 re-export shim。当前重建对应 `frontend/src/features/chats/sessionPresentation.ts` 的 `projectSessions` |
| `frontend/src/styles/original/app-sidebar.css` | `[data-sidebar-row] { border-radius: 6px }`、批量选区圆角合并规则、`@property --sidebar-scroll-mask-top/bottom` 与 `[data-sidebar-scroll-mask]` mask/渐隐规则（侧栏滚动区） |
| `frontend/src/styles/original/sidebar-section.css` | 108 字节，仅 `.rawContent .rich-composer-paragraph` 规则，无侧栏分组样式（原版分组样式全部是 Tailwind 原子类，已逐字搬入 `shell/classes.ts`） |
| `frontend/src/styles/original/app-base.part1–8.css` | Tailwind 产物：`.app-layout-shell` 网格列、`bg-muted`、`text-muted`、`rounded-medium`、`min-h-8` 等原子类；`[role=treeitem] > div` 相关选择器 |
| 现有重建 `shell/SidebarSessions.tsx` / `SessionRow.tsx` | 历史实现已具备 `repository-group-row`、`repository-group-icon`、`repository-group-chevron`、`repository-group-actions`、`repository-group-new-workspace-action`、`SessionRow`（状态点/高亮/截断）；缺口为：按仓库 `repositoryId` 优先分组而非按工作区文件夹、分组 `+` 仅跳 `/new` 不指定工作区、展开后子列表无原版连接线与缩进 |

## 分组语义

- 原版侧栏是“文件夹（仓库/工作区）→ 会话”两层树：文件夹行显示文件夹图标 + 名称，展开后会话行缩进显示，行内为状态圆点、当前会话高亮（`data-selected`）、标题截断。
- 截图 #14 中的 `chinese-ghapp`、`1t-code` 是本地工作区文件夹名。重建项目 `list_workspaces` 的 `WorkspaceSummary.name` 在 backend `normalizeRecord` 中默认取 `basename(path)`，因此 `workspace.id → workspace.name` 即文件夹名；`useSidebarData.workspaceTitles` 已通过 `Sidebar → SessionWorkspaceTree` 的 `workspaceNames` 传入。
- 会话记录 `SessionRecord`（`shared/src/domain/sessions.ts`）含 `workspaceId?`、`repositoryId?`、`cwd`；R6-08（PR #292，`feat/r6-08-sidebar-data`）追加 `workspaceName?` / `workspacePath?`，`list_general_chat_sessions`/`list_sessions` 已补全这两个字段并兼容历史 `workspace_id`。按 `workspaceId` 优先归组到工作区文件夹；名称按 `session.workspaceName` → `workspaceNames[workspaceId]` → `repositoryNames[repositoryId]` → `basename(session.workspacePath)` 回退（排除占位 `New session`）；无 `workspaceId` 时退回 `repositoryId` 分组（名称取 `repositoryNames`/`workspaceNames`）；再退回 `workspacePath`/`cwd` 的 basename；最后归入 `No repository`。侧栏未直接消费 `workspaceStore.sessionsByWorkspace`：该映射是 `WorkspaceSessionSummary` 摘要，缺少会话行的读状态/重命名/右键菜单所需的完整 `SessionRecordState`，继续以 `sessionStore.sessions`（含 `hasUnread`/`pinned`/`status` 等）为渲染数据源。

## 上下文/用量（context/usage）

- 用户明确要求：不要把上下文用量放在侧栏。检索 `frontend/src/shell/*` 与 `features/accountMenu/*`：当前侧栏各组件（`Sidebar`、`SidebarNav`、`SidebarProjects`、`SidebarSessions`、`SidebarFooter`、`AccountMenu`）均未渲染上下文/usage/令牌信息，无需移除。
- 原版用量展示也不在侧栏：重建项目中用量组件位于 `frontend/src/features/conversation/UsageSummary.tsx`（对话区），`tokenUsage`/`contextWindow` 字段只来自 `SessionRecord` 数据。新组件 `SessionWorkspaceTree` 不读取、不显示任何用量字段；后续如需展示只应放在对话区底栏。

## 与现实现的差异（如实记录）

1. 分组默认视图（`viewMode === 'grouped'`）改为按 **工作区文件夹**（`workspaceId` 优先）分组；`flat`/`state`/`environment` 视图仍走原有 `projectSessions` 投影，避免丢失已有 Group by/Sort by 能力。`SESSION_VIEW_MODE_LABELS.grouped` 仍沿用原版 `Repository` 文案。
2. 原版会话行 `data-testid="sidebar-workspace-row-<id>"` 与 `data-badge-status` 未复制，沿用重建项目的 `SessionRow`（`data-testid="quick-chat-session-row"` + `StatusMark`），以保持现有右键菜单/重命名/归档/删除行为。
3. 原版连接线颜色类由调用方传入（`childrenLineClassName`），bundle 中调用处被内联，重建使用 `bg-[var(--border-color-default)] opacity-80`，几何类逐字取自原版（`pointer-events-none absolute bottom-0 left-4 top-0 w-px rounded-full`）。
4. 组内 `+`：有 `workspaceId` 时优先调用 `onNewSessionInWorkspace(workspaceId)` 回调，未提供回调时跳转 `/new?workspace=<id>`；无 `workspaceId` 的分组（纯仓库/目录回退）跳 `/new`。`NewSessionPage` 对 `?workspace=` 的解析由 R6 的 `w6-new-session-workspace` 负责（本任务文件范围不含 `NewSessionPage.tsx`）。
5. `Pinned` 分组保留在列表顶部（重建项目已有行为，原版分组树之外），默认展开；工作区分组默认仅含当前会话的组展开，其余折叠并持久化到 `sidebarStore.expandedGroups`。
