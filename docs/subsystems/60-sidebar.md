# S60 子系统：侧栏 Sessions 工作区分组（R6-07）

> 文件：`frontend/src/shell/SessionWorkspaceTree.tsx`（新建）、`frontend/src/shell/Sidebar.tsx`、`frontend/src/shell/README.md`。
> 调研依据：[docs/research/60-sidebar.md](../research/60-sidebar.md)。相关原有文档：`docs/subsystems/01-core-shell.md`。

## 1. 职责

侧栏 `Sessions` 区按工作区/项目文件夹分组显示会话：

- 工作区行：原版 `repository-group-row` 结构（文件夹图标 + 名称 + hover 操作 `+`），`data-testid="repository-group-row"`、`data-repository`、`data-workspace-id`。
- 会话行：展开后缩进（`SessionRow depth=1`），带状态圆点（`StatusMark`）、当前会话高亮（`data-selected`）、标题截断（`truncate`）。
- 组内 `+`（`data-testid="repository-group-new-workspace-action"`、`aria-label="New session in <name>"`）：在该工作区新建会话。
- 组间连接线：`repository-group-children-line-<id>`（原版几何类 + `bg-[var(--border-color-default)] opacity-80`）。
- 侧栏不显示上下文/usage 用量；用量组件位于对话区 `features/conversation/UsageSummary.tsx`，本组件不读取 `tokenUsage`/`contextWindow`。

## 2. 组件接口

```ts
export interface SessionWorkspaceTreeProps {
  repositoryNames: Record<string, string>;
  workspaceNames: Record<string, string>;
  onNewSessionInWorkspace?: (workspaceId: string) => void;
}
```

`Sidebar` 新增可选 prop `onNewSessionInWorkspace?: (workspaceId: string) => void`（`SidebarProps` 原有字段不变，`AppShell` 调用兼容）：

- 提供 `onNewSessionInWorkspace` 时，组内 `+` 直接调用它并传入该组的 `workspaceId`；
- 未提供时默认 `navigate('/new?workspace=' + encodeURIComponent(workspaceId))`；
- 分组没有 `workspaceId`（纯 `repositoryId` / `cwd` 回退组）时跳 `/new`。

## 3. 数据形状与分组规则

输入为 `sessionStore.sessions`（`SessionRecordState` = `SessionRecord` + 未读/加载态）与 `projectSessions` 投影：

1. `viewMode === 'grouped'`（默认）：先用 `projectSessions(..., 'flat', sortMode, filters)` 做可见性过滤与排序，得到 `pinned` 与自动列表；`pinned` 成为顶部 `Pinned` 组；自动列表按以下优先级归组：
   - `session.workspaceId` → 组 id `workspace:<workspaceId>`，名称 `session.workspaceName`（R6-08 补全）→ `workspaceNames[workspaceId]` → `repositoryNames[repositoryId]` → `basename(session.workspacePath)` → `workspaceId`（排除占位标题 `New session`）；
   - `session.repositoryId` → 组 id `repository:<repositoryId>`，名称 `workspaceNames[...]` / `repositoryNames[...]`；
   - `session.workspacePath` / `session.cwd` → 组 id `folder:<path>`，名称 `basename(path)`；
   - 否则组 id `none`，名称 `No repository`。
2. 其他 `viewMode`（`flat`/`state`/`environment`）：沿用 `projectSessions` 的既有分段与标签解析（`groupLabelFor`），不改变原有 Group by/Sort by 行为。
3. 展开状态使用 `sidebarStore.expandedGroups[folder.id]` 并持久化；未记录时 `Pinned` 默认展开，其余分组仅当包含当前路由/活动会话时展开。
4. 数据来自既有 `sessionActions.loadSessions()`（挂载时触发，`list_general_chat_sessions` + `list_repositories` + `list_workspaces`），不新增 RPC。

## 4. DOM 与类名（原版一致）

根 `div[data-sidebar-session-list][data-testid="session-workspace-tree"]` → 右上 `Configure sessions`（`sidebar-session-configuration`）与 `New session`（`sidebar-new-session`）→ `Sessions` 区标题（`sidebar-sessions-section-heading`）→ `ul[role=tree]` → 每组 `li[role=treeitem][aria-level=1][aria-expanded]`：

- `div[data-testid=repository-group-row]`（`REPOSITORY_GROUP_ROW_CLASS`）
  - `div[data-testid=repository-group-icon]`（`FolderIcon`）↔ `div[data-testid=repository-group-chevron]`（hover/聚焦切换，`rotate-90` 为展开）
  - 标签 `REPOSITORY_GROUP_LABEL_MASK_CLASS`（hover 右侧渐隐遮罩）
  - `div[data-testid=repository-group-actions]` → `button[data-testid=repository-group-new-workspace-action]`
- 展开后 `ul[role=group][data-testid=repository-group-children-<id>]`：连接线 `li[data-testid=repository-group-children-line-<id>]` + `SessionRow`（`treeLevel=2`、`depth=1`）。

## 5. 验收与差异

- 验收：`npx tsc --noEmit -p frontend/tsconfig.json` 通过。
- 与调研记录的差异（会话行 testid 复用 `SessionRow`、连接线颜色变量、`?workspace=` 由 `w6-new-session-workspace` 在 `NewSessionPage` 消费、`Pinned` 置顶保留）见 [docs/research/60-sidebar.md](../research/60-sidebar.md) 末尾“与现实现的差异”。
- 旧组件 `SidebarSessions.tsx` 仍在 `shell/index.ts` 导出以保持导出兼容，但 `Sidebar` 已改为渲染 `SessionWorkspaceTree`。
