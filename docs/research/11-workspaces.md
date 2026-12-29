# R11 工作区（Workspaces）调研

来源：`github-app-no-soure/files/github-exe-extracted/assets/` 中工作区相关分块（只读数据）。

## 源分块清单

| 分块 | 大小 | 内容 |
|---|---|---|
| `WorkspaceView-Chy-k-E3.js` | 839 KB | 主视图：`workspace-header`、`workspace-agent-tab-toolbar`、`workspace-split-grid`、右侧面板标签壳（`tab-shell-*`）、"Add to panel" 菜单、Changes/Files/PR/Library 等内容块、头部动作（Run / Open changes / Open terminal / Toggle panel） |
| `WorkspaceView-DTA2p95I.js` | 75 B | 仅 re-export `WorkspaceView` |
| `WorkspaceViewHost-n-qf4GE6.js` | 6 KB | `data-workspace-view-slot` 槽位、`isSecondaryWindow`、后台终端隐藏宿主 `pointer-events-none fixed left-[-10000px]` |
| `WorkspaceRightDrawer-BJmf-12z.js` | 10 KB | 右侧抽屉（Dialog `position:right, width:xlarge, padding:none`）、issue status 编辑与 checks 图标（`Issue #${n} updated.` / `Check in progress` / `Cancelled` / `Skipped`） |
| `WorkspaceDiffViewMenu-BXafEPsf.js` | 32 KB | 变更文件列表：tree/flat 切换、`Filter files...`、`Search and filter files`、`Switch to flat view`/`Switch to tree view`、`Expand all files`/`Collapse all files`、`No files found`、`No files match “…”`、`Changed files`、`View options`（`Unified view`/`Split view`/`Hide whitespace`/`Wrap lines`/`Show image previews`/`File tree position`） |
| `WorkspaceHoverPreviewCard-BkwXivgO.js` | 13 KB | 会话悬停预览：`Resume session`、`PR`、`Agent state:`、`Session: `、`Pull request: `、`… changed`、`Missing worktree`、`Online`/`Offline` |
| `WorkspacePrOverviewContent-BR9j1Nmo.js` | 8.8 KB | PR 概览内容与分支更新错误文案 |
| `WorkspaceAgentConversationTab-BrgHzi-z.js` | 42 KB | 嵌入会话标签页中的 `Chat` / `Changes` / `PR #n` 视图切换、`Agent views`、`Go to file...` |
| `RecentWorkspacesView-uTwt-1A8.js` | 84 KB | 会话/工作区列表表格：`Sessions`、`Search sessions`、`Search…`、`Sessions table`、`Loading sessions…`、`No sessions found`、`No sessions yet`、`Sessions you open will appear here.`、`Show all sessions`、列 `Name/Repository/Branch/Status/Pinned/Environment/Path/Files (Disk)/Chat (Disk)`、`Disk usage`、`Calculating...`、`Disk usage is only tracked for worktree sessions` |
| `workspace-DSZiS3dp.js` | 45 KB | 工作区动作与错误/提示文案：`Preparing session…`、`Workspace initialization has not failed.`、`Couldn't retry workspace`、`Changing the base branch requires a single-repository session.` 等 |
| `useWorkspaceSessionActions-CkcKhc1-.js`、`pendingWorkspaceSessionRequest-BAO1LAO5.js`、`workspaceDraftCommand-jUIG0s9Y.js`、`workspaceFilePath-BPEYPv2X.js`、`normalize-workspace-type-B3pZQB2H.js`、`useActiveAgentWorkspaces-*`、`useAgentOwnedPrWorkspaceIds-*`、`useWorkspaceContextMenuConfig-*`、`useWorkspaceHoverPreviewDiffStats-*`、`useWorkspacePrRepositoryPath-*`、`useWorkspaceRemoteHostPresentation-*`、`FindInWorkspaceDialog-*` | — | 辅助 hooks / 工具函数 |
| `frontend/src/styles/original/App-qt0aIhk0.css` | 828 KB | `.workspace-split-grid`、`[data-right-pane-shell]`、`[data-left-pane-content]`、`--workspace-split-left`、`--split-open-right`、`--split-left-target` 等原版规则 |

## 原版 RPC 命令（snake_case，grep 自 bundle）

`delete_workspace`（参数 `workspace_id`、`request_id`、`force_remote_delete`）、`archive_workspace`（`workspace_id`、`delete_worktree`、`automatic`、`terminal_pull_requests`）、`rename_workspace`、`rename_workspace_branch`（`workspace_id`、`name`）、`list_workspaces`、`list_workspaces_and_chats`、`list_managed_workspaces`、`list_managed_chat_sessions`、`get_workspace`、`create_workspace`、`get_workspace_changes`、`get_workspace_disk_usage`（`workspace_ids`）、`list_workspace_file_paths`（`list_workspace_file_paths` 由 WorkspaceView 调用）、`list_workspace_directory`、`read_workspace_file_by_path`、`create_workspace_file`、`create_workspace_directory`、`discard_workspace_file_changes`、`run_workspace_setup`、`retry_workspace_init`、`repair_workspace_diff`、`set_workspace_comparison_base`、`download_workspace_entry`、`cancel_workspace_download`、`subscribe_workspace_changes`、`unsubscribe_workspace_changes`。

服务端事件（`useWebSocketTransport` / `App` 分块的事件分发）：
`workspace_created`（`{ workspace }`）、`workspace_changed`（`{ workspace }`）、`workspace_deleted`（`{ workspace_id }`）、`workspace_archived`（`{ workspace_id }`）、`workspace_ready`、`workspace_failed`、`workspace_init_progress`、`workspace_file_drafts_saved`、`workspace_reused`、`workspace_worktree_missing`。

创建请求体（`useTargetSlashCommands` 分块 `create_workspace` payload 构造）：`kind: 'repository' | 'chat'`、`repository_id`、`workspace_type: 'worktree' | 'branch' | 'folder'`、`base_branch`、`existing_workspace_id`、`name`、`parent_workspace_id`、`remote_enabled`。

## 原版 DOM 结构与 class（逐字抽取）

- 头部：`<header class="flex h-11 shrink-0 items-center" data-testid="workspace-header" data-layout="full-height-right-panel">`，标题触发 `data-testid="workspace-title-trigger"`（`flex min-w-0 items-center gap-2 select-none`，内含 `min-w-0 truncate text-body-medium text-default` > `span.font-medium`），PR 徽章 `data-testid="workspace-pr-badge"`（aria-label `${name}, session actions` / `${badge} open pull request`），编辑态 `aria-label="Session name"`。
- 头部动作：`data-testid="workspace-header-actions"`，按钮 `Open changes`、`Open terminal`、`Toggle panel`、`Run`、`Run options`。
- 头部分离锚点：`data-testid="workspace-header-actions-anchor"`（`absolute top-0 right-0 z-40 flex h-11 items-center gap-1 pr-2`）。
- 分支工具栏：`data-testid="workspace-agent-tab-toolbar"`（`flex h-11 shrink-0 items-center gap-3 border-b border-muted px-3`），`data-testid="workspace-agent-tab-branch"`（`font-mono text-body-small text-muted`，title `show branch`）。嵌入模式为 `h-10`，含 `role="group" aria-label="Agent view"` 的 `Chat` / `Changes` 切换。
- 布局：外层 `data-window-header="split"`（`relative flex h-full min-h-0 flex-col`）；网格 `className="workspace-split-grid"`（`data-split-open`）；左栏 `flex h-full min-h-0 min-w-0 flex-col overflow-hidden` + `data-left-pane-content="true"`（`relative flex min-h-0 flex-1 overflow-hidden`）内含 `data-testid="conversation-timeline-column"`；右栏 `data-testid="workspace-right-panel"`（`relative isolate h-full min-h-0 min-w-0 overflow-hidden` + `border-l`），`data-right-pane-shell="true"`（`relative flex h-full flex-col @container`），内容 `data-testid="workspace-right-panel-content"`。
- 右侧标签壳：`data-testid="tab-shell-tab-bar"` / `data-tab-shell-header="true"`，`data-testid="tab-shell-tab-strip-scroll"`，`role="tablist" aria-label="Workspace tabs"`，`accessibleHeading: "Workspace"`，关闭按钮 `aria-label="Close ${label}"`；标签上下文菜单 `Keep open` / `Close tab` / `Close other tabs` / `Close tabs to the right` / `Split down` / `Split right`。
- "Add to panel" 菜单：`label: "Add to panel"`，`placeholder: "Add to panel…"`，搜索 value `add to panel tab terminal browser markdown file import canvas`；分组 `Built-in`、`Installed extensions`、`Discover more`、`Side chats`；内建项（label/value）：`Overview`、`Library`、`Automations`、`Changes`、`Terminal`、`Browser`、`Cloud Computer`、`Files`、`Side chat`、`Gists`、`Plan`、`My work`、`Insights`（禁用理由 `Insights require an active session`；Terminal 禁用 `Terminal limit reached`）；Discover more：`Create a canvas`、`Discover more canvases`。
- 变更视图：`All changes` / `Branch changes` / `Uncommitted changes`、`Changes: Last commit` / `Changes: Uncommitted`、`No changesets yet. The agent has not produced edits for this session.`、`Change base branch` 说明 `Choose the branch this session's changes are compared against. The checked-out branch, its files, and any pull request stay the same.`、`Base branch`、`Change base`、`Enter a branch name.`、`Open a file`、`Choose a file from the tree.`、`No file changes`、`Loading changes...`、`Couldn’t load changes`。
- 文件 / 会话：`Session files`、`Start prompting in this session to create the worktree`、`Start prompting in this session to browse the folder`、`Loading files…`、`No files found`、`Artifacts`。
- 归档：`This session is archived. Restore it to continue working on it.`、`Restore`、`Restore the session to view this conversation.`、`Archive`、`Delete`、`Rename`、`Session actions`、`Discard draft session`。
- 加载/失败：`Preparing session…`、`Initialization failed`、`Session unavailable`、`The session may still be opening or may have been removed. Try again shortly.`、`Retry`。
- 会话列表（RecentWorkspacesView）：`Sessions`、`Sessions table`、`Search sessions`、`Search…`、`Clear`、`Status`、`Active`/`Archived`、列表列 `Name`、`Repository`、`Branch`、`Status`、`Pinned`、`Environment`、`Path`、`Files (Disk)`、`Chat (Disk)`；空态 `No sessions yet` / `Sessions you open will appear here.`；筛选空态 `No sessions found` / `Try a different search or adjust your filters.` / `Show all sessions`；`Calculating...`。

## 原版截图

- `github-app-no-soure/files/ui-ws-chat.png` — 首页/新建会话（左侧壳层 sidebar 含 Projects/Sessions 列表）。
- `github-app-no-soure/files/ui-ws-conversation.png` — 会话/工作区视图运行时（标题 `1t-code Project Overview`，顶部右侧播放与分栏按钮）。
- `github-app-no-soure/files/ui-ws-conversation2.png`、`ui-ws-test.png`、`ui-browser-test.png`。

## 数据模型（从 bundle 归一化推导）

工作区记录字段（前端归一化后 camelCase）：`id`、`name`、`workspaceType`（`worktree|branch|folder|cloud`）、`lifecycleStatus`、`isInitialized`、`displayPath`、`repositoryId`、`repositoryOwner`、`repositoryName`、`repositoryFullName`、`baseBranch`、`branch`、`parentWorkspaceId`、`sessionId`、`projectId`、`hostId`、`executionLocation`、`createdAt`、`updatedAt`、`archivedAt`、`pinned`、`unread`、`needsInput`、`worktreeMissing`、`agentMergeEnabled`、`pullRequest`。

契约选择：本重建后端直接以 camelCase `WorkspaceSummary` 响应与广播（与前端原版归一化后的形状一致），请求参数保持原版 snake_case。详见 `docs/subsystems/11-workspaces.md`。

## T15 逐块核对补充（bundle 原文）

- **WorkspaceView**：外层 `data-window-header="split"`；头部 `flex h-11 shrink-0 items-center`，左 `min-w-0 flex-1`、右 `flex shrink-0 items-center pr-2`；标题触发 `data-testid="workspace-title-trigger"`（`flex min-w-0 items-center gap-2 select-none`，aria-label `${name}${archived? ' (Archived)':''}, session actions`）；工具栏两种形态：嵌入 `flex h-10 shrink-0 items-center gap-1.5 border-b border-muted px-2`（`aria-label="Agent view"` 的 Chat/Changes 切换），独立 `flex h-11 shrink-0 items-center gap-3 border-b border-muted px-3`（分支 `data-testid="workspace-agent-tab-branch"`，tooltip hint `show branch`）；网格 `workspace-split-grid relative grid min-h-0 min-w-0 max-w-full flex-1 grid-rows-[minmax(0,1fr)] overflow-hidden` + `data-testid="workspace-split-grid"` + `data-split-open`；左栏内 `data-left-pane-content="true"`（`relative flex min-h-0 flex-1 overflow-hidden`）；右栏 `data-testid="workspace-right-panel"`（`relative isolate h-full min-h-0 min-w-0 overflow-hidden border-l border-muted`）+ `data-right-pane-shell="true"`（`relative flex h-full flex-col @container`）+ `data-testid="workspace-right-panel-content"`；标题锚点 `data-testid="workspace-header-actions-anchor"`（`absolute top-0 right-0 z-40 flex h-11 items-center gap-1 pr-2`）；加载态 `Preparing session…`、失败态 `Initialization failed` + `Retry`。
- **会话操作菜单**（WorkspaceView chunk + `useWorkspaceContextMenuConfig`）：`Session actions`、`Rename`、`Archive`、`Restore`、`Delete`（draft 时 `Discard draft session`）、`Open in new window`、`Copy session ID`、`Share as secret gist…`；本重建保留 Rename/Refresh/Archive/Restore/Delete。
- **WorkspaceHoverPreviewCard**：根 `data-testid="workspace-hover-preview-card"` `w-[300px] max-w-full cursor-default px-3 py-2`；内容区 `flex flex-col gap-1.5 pt-1 pb-0.5`；状态前缀 `Session: ` / `Pull request: ` / `Agent state: `；状态值 `Missing worktree`、`Online`/`Offline`、`Shutting down`、`Unread result`、`merge-ready`、`State unavailable`、`Agent merge`；变更行 `${n} ${n===1?'file':'files'} changed`；底部 `pt-2` 按钮 `aria-label="Resume session"` + `data-testid="workspace-hover-preview-resume"`，可见文案 `Resume`。
- **WorkspaceAgentConversationTab**：`aria-label="Agent views"` 的横向标签条，项 `Chat`、`Changes`、`PR #${n}`、`Go to file`；空态文案 `Start prompting in this session to create the worktree`、`Archived sessions do not expose local workspace files`、`Cloud sessions do not expose local workspace files`、`Couldn’t load files`。
- **WorkspaceRightDrawer**：右侧抽屉本身为 `position:right, width:xlarge, padding:none` 的 Dialog；chunk 内主要承载 issue status 编辑（`get_issue_status_options` / `set_issue_status`，文案 `Issue #${n} updated.`、`Status set to ${name}`、`Could not set issue status`、`Check in progress`、`Cancelled`、`Skipped`、`Choose an available status and its duplicate issue, if required.`）。本重建的详情/PR 抽屉复用同一右侧 Dialog 壳。
- **RecentWorkspacesView**（`/workspaces` 列表对照）：`Sessions table` section、筛选面板 `mx-3 mt-3 mb-1 rounded-medium border border-muted bg-muted px-2 py-2`、搜索 `aria-label="Search sessions"` placeholder `Search…`、列 `Name`/`Repository`/`Branch`/`Status`/`Pinned`/`Environment`/`Path`/`Files (Disk)`/`Chat (Disk)`、加载 `Loading sessions…`、空态 `No sessions yet` + `Sessions you open will appear here.`、筛选空态 `No sessions found` + `Try a different search or adjust your filters.` + `Show all sessions`、归档提示 `<name> is archived. Restore it to continue working on it.`。
- **workspacePicker 相关**：`normalize-workspace-type`（`Workspace: ${label}`、`Where to work`、`New worktree`、`Current checkout`、`Checkout branch`、`Base branch`、`Keep current branch`、`Default comparison`、`Cloning...`、`Repository cloned to this computer.`）、`repository-picker`（`New session`、`New chat`、`Select repository`、`Search repositories`、`No matching repositories`、`Loading branches...`）、`StartupPermissionPrompt`（`Open folder`、`Select folder`、`Cancel`）。
- **RPC 补齐**：`list_managed_chat_sessions`、`read_workspace_file_by_path`、`repair_workspace_diff`、`download_workspace_entry`、`cancel_workspace_download` 已登记；事件补 `workspace_reused`、`workspace_worktree_missing`；同一目录重复打开广播 `workspace_reused`。
