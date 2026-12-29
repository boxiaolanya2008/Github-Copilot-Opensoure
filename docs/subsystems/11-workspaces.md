# 11 — 工作区（Workspaces）

工作区（会话）视图、右侧面板标签壳、Changes/Files/PR 标签内容、悬停预览与会话列表。
视觉与文案逐字来自 `WorkspaceView-*`、`WorkspaceViewHost-*`、`WorkspaceRightDrawer-*`、`WorkspaceDiffViewMenu-*`、
`WorkspaceHoverPreviewCard-*`、`WorkspacePrOverviewContent-*`、`WorkspaceAgentConversationTab-*`、`RecentWorkspacesView-*` 分块与原版 CSS。

## 文件

| 文件 | 职责 |
|---|---|
| `shared/src/domain/workspaces.ts` | 类型（`WorkspaceSummary`、`WorkspaceTab`、`WorkspaceChangesSnapshot` 等）、`WORKSPACE_COMMANDS`、`WORKSPACE_EVENTS`、`WORKSPACE_ADD_TO_PANEL_ITEMS`、`WORKSPACE_TAB_LABELS`、共享标签与工具函数 |
| `backend/src/commands/workspaces.ts` | SQLite `records` 集合 `workspaces` 的真实读写、种子数据、全部工作区命令与广播 |
| `frontend/src/stores/workspaceStore.ts` | `createStore/useStore` 状态层：工作区映射与顺序、每个工作区的右侧面板标签、抽屉开关、分割比例、changes/文件/磁盘用量缓存、事件订阅 |
| `frontend/src/features/workspaces/WorkspaceView.tsx` | 主视图：头部、分支工具栏、`workspace-split-grid`、左栏对话槽位、右栏面板、归档横幅、会话菜单、PR 抽屉 |
| `frontend/src/features/workspaces/WorkspaceHeader.tsx` | 原版 `workspace-header`（标题触发、PR 徽章、头部动作） |
| `frontend/src/features/workspaces/WorkspaceRightPanel.tsx` | 原版右侧面板标签壳（`Workspace tabs`、`tab-shell-*`、`Add to panel`）与标签内容路由 |
| `frontend/src/features/workspaces/WorkspacePanelAddMenu.tsx` | 原版 `Add to panel` 菜单（Built-in 搜索、`Add to panel…`、`Discover more`） |
| `frontend/src/features/workspaces/WorkspaceChangesPane.tsx` | Changes 标签：范围切换、基准分支编辑、文件列表与 diff 占位 |
| `frontend/src/features/workspaces/WorkspaceDiffViewMenu.tsx` | 变更文件 tree/flat 列表与过滤输入（`Filter files...`） |
| `frontend/src/features/workspaces/WorkspaceFilesPane.tsx` | Files 标签：Repository/Artifacts 切换与会话文件树 |
| `frontend/src/features/workspaces/WorkspacePrOverviewContent.tsx` | PR 标签/抽屉内容（PR 概览、检查、变更统计） |
| `frontend/src/features/workspaces/WorkspaceHoverPreviewCard.tsx` | 会话悬停预览卡（`Resume session`、`Agent state:` 等） |
| `frontend/src/features/workspaces/WorkspaceRightDrawer.tsx` | 右侧抽屉（Dialog `position="right"`、`width="xlarge"`、`padding="none"`） |
| `frontend/src/features/workspaces/WorkspaceAgentConversationTab.tsx` | 嵌入视图的 `Chat` / `Changes` / `PR #n` 切换（`Agent views`） |
| `frontend/src/features/workspaces/WorkspaceIcon.tsx` | 16px 内联图标（与 ICON 组件同形） |
| `frontend/src/pages/WorkspacesPage.tsx` | `/workspaces` 列表页（RecentWorkspacesView 表格式列表、搜索、生命周期筛选、磁盘用量、归档/恢复/删除） |
| `frontend/src/pages/WorkspaceDetailPage.tsx` | `/workspaces/:workspaceId`，渲染 `WorkspaceView` |

## 后端命令（snake_case，原版命令名）

响应形状为 JSON 对象，成功走 `{ request_id, data }`，失败走 `{ error, error_code, data: null }`。

| 命令 | 参数 | data |
|---|---|---|
| `list_workspaces` | `include_archived?` | `{ workspaces: WorkspaceSummary[] }` |
| `list_workspaces_and_chats` | `include_archived?` | `{ workspaces, chats: [] }` |
| `list_managed_workspaces` | — | `{ workspaces }` |
| `get_workspace` | `workspace_id` | `{ workspace, session: null }` |
| `create_workspace` | `name?`、`repository_id?`、`workspace_type?`、`base_branch?`、`parent_workspace_id?`、`existing_workspace_id?` | `{ workspace }`，广播 `workspace_created`、`workspace_changed` |
| `delete_workspace` | `workspace_id`、`force_remote_delete?` | `{ workspace_id, deleted: true, name }`，广播 `workspace_deleted` |
| `archive_workspace` | `workspace_id`、`delete_worktree?` | `{ workspace_id, workspace }`，广播 `workspace_archived`、`workspace_changed` |
| `restore_workspace` | `workspace_id` | `{ workspace_id, workspace }`，广播 `workspace_changed` |
| `rename_workspace` | `workspace_id`、`name` | `{ workspace_id, workspace }`，广播 `workspace_changed` |
| `rename_workspace_branch` | `workspace_id`、`name` | `{ workspace_id, branch, workspace }`，校验 40 字符内 `[A-Za-z0-9._/-]` |
| `set_workspace_comparison_base` | `workspace_id`、`base_branch` | `{ workspace_id, base_branch, workspace }` |
| `set_workspace_pinned` | `workspace_id`、`pinned` | `{ workspace_id, pinned }` |
| `retry_workspace_init` | `workspace_id` | 仅初始化失败可重试；广播 `workspace_ready`、`workspace_changed` |
| `run_workspace_setup` | `workspace_id` | `{ workspace_id, output: '' }` |
| `get_workspace_changes` | `workspace_id` | `{ changes: WorkspaceChangesSnapshot }` |
| `get_workspace_disk_usage` | `workspace_ids: string[]` | `{ usage: WorkspaceDiskUsage[] }` |
| `list_workspace_file_paths` | `workspace_id` | `{ paths: string[], directories: string[] }` |
| `list_workspace_directory` | `workspace_id`、`path?` | `{ path, entries: WorkspaceFileEntry[] }` |
| `create_workspace_file` | `workspace_id`、`path` | `{ workspace_id, path }`，同步 changes 与目录 |
| `create_workspace_directory` | `workspace_id`、`path` | `{ workspace_id, path }` |
| `discard_workspace_file_changes` | `workspace_id`、`paths?` | `{ workspace_id, discarded }` |
| `subscribe_workspace_changes` / `unsubscribe_workspace_changes` | `workspace_id` | `{ workspace_id, subscribed }` |

事件：`workspace_created` / `workspace_changed` 携带 `{ workspace }`；`workspace_deleted` / `workspace_archived` / `workspace_ready` 携带 `{ workspace_id }`。
`workspaceStore.applyWorkspaceEvent` 与 `subscribeWorkspaceEvents()` 消费这些事件。

### SQLite 存储

表 `records`，集合 `workspaces`，`id` 为工作区 id，`data` 为 `WorkspaceSummary` JSON 加内部字段
（`changes`、`filePaths`、`directories`、`diskUsage`，对外响应时剥离）。首次加载时若集合为空则写入 4 条种子工作区：
`ws-1t-code-overview`（worktree，2 个变更文件，pinned）、`ws-1t-code-tabs`（worktree，open PR #42）、
`ws-chinese-ghapp`（folder）、`ws-update-dependencies`（branch，archived，merged PR #31）。
所有写命令直接 `INSERT ... ON CONFLICT(collection,id) DO UPDATE` / `DELETE` 操作 `records`。

## 前端状态

`workspaceStore` 字段：`workspacesById`、`workspaceOrder`、`activeWorkspaceId`、`hasLoaded`、`isLoading`、`error`、
`tabsByWorkspace`、`activeTabByWorkspace`、`isRightPanelOpen`（默认 true）、`splitRatio`（默认 0.38，
范围 0.2–0.75）、`changesByWorkspace`、`filePathsByWorkspace`、`directoriesByWorkspace`、`diskUsageByWorkspace`、
`hoverPreviewWorkspaceId`、`searchQuery`、`lifecycleFilter`（`all | active | archived`）、`agentViewByWorkspace`。

每个工作区默认右侧标签：`Changes`、`Terminal`、[有 PR 时 `PR`]、`Files`；`Changes`/`Terminal`/`PR` 固定不可关，
其余标签可通过关闭按钮移除；`Add to panel` 可追加 `Overview`/`Library`/`Automations`/`Browser`/`Cloud Computer`/
`Side chat`/`Gists`/`Plan`/`My work`/`Insights` 等原版内建项。`Terminal` 标签接入 `@/features/terminal` 的 `TerminalPane`。

## 路由

- `/workspaces` → `WorkspacesPage`（默认导出）：`Sessions` 标题、`New` 入口、`Search sessions` 搜索框、`Status` 筛选、
  表头 `Name / Repository / Branch / Status / Pinned / Environment / Path / Files (Disk) / Chat (Disk)`，行内打开、固定、归档、恢复、删除。
- `/workspaces/:workspaceId` → `WorkspaceDetailPage`（默认导出）：渲染 `WorkspaceView`，按 `workspaceId` 加载并订阅事件。

## 与原版的差异说明

- 原版左侧对话时间线、composer、diff 渲染分别由 R09/R10/R13 负责；本模块在 `conversation-timeline-column` / Changes 区域内保留原版 class 与文案的占位槽位
  （`Preparing session…`、`Delegate a task...`、`Restore the session to view this conversation.`、`Initialization failed`、`Open a file`），待对应模块存在后可直接替换内容组件。
- `WorkspaceRightDrawer` 的 issue status 编辑逻辑依赖 `get_issue_status_options` / `set_issue_status`（属于 workItems 领域），本模块只重建抽屉壳与 PR 概览内容。
- 原版 `WorkspaceView` 还包含 Library/Artifacts/Canvas/Plan/Insights/Cloud Computer、内联评审、脚本运行等大型子视图（由其他领域覆盖或在本次重建范围外），本模块保留其标签入口与 `Add to panel` 菜单项。
- 原版 `create_workspace` 由会话创建流程调用并返回工作区；本后端以 `create_workspace` 独立注册，接受原版 payload 字段并生成确定性结构。
- 与 R13（`git.ts`）共享 `get_workspace_changes` / `subscribe_workspace_changes` / `unsubscribe_workspace_changes` 三个命令名：本模块注册统一走 `registry.has(type)` 守卫，先加载者生效、后加载者跳过且不再抛错；`workspaceStore.loadWorkspaceChanges` 同时兼容本模块的 `{ changes: WorkspaceChangesSnapshot }` 与 git 域的 `{ changes: GitFileChange[], stats, result: { Ok } }` 两种响应形状。
- 后端启动时 `seed.ts`（v2/v3）先写入 `workspaces` 集合（3 条 `WorkspaceSummary` 种子），本模块 `seedWorkspaces` 仅在集合为空时补 4 条演示工作区，不会与 seed 重复。

## 验证

- `npx tsc --noEmit -p shared/tsconfig.json`、`-p backend/tsconfig.json`、`-p frontend/tsconfig.json` 中本模块文件零错误。
- 后端命令通过内存 SQLite 冒烟脚本验证：`list_workspaces`（4 条种子）、`create_workspace`、`rename_workspace`、
  `rename_workspace_branch`、`set_workspace_comparison_base`、`create_workspace_file`、`get_workspace_changes`、
  `list_workspace_directory`、`list_workspace_file_paths`、`get_workspace_disk_usage`、`archive_workspace`、
  `restore_workspace`、`get_workspace`、`delete_workspace` 与事件广播顺序全部通过。
