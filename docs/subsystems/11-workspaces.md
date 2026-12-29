# 11 — 工作区（Workspaces）

工作区从一个真实本地目录（Git 仓库或普通文件夹）建立，记录保存在 SQLite `records` 集合 `workspaces`。
所有文件、变更、分支、提交操作都直接作用于磁盘与 `git` CLI；没有任何演示工作区，首次启动列表为空。
未打开任何目录时页面显示真实空态并提供「Open folder / Open GitHub repository」入口。

## 文件

| 文件 | 职责 |
|---|---|
| `shared/src/domain/workspaces.ts` | 类型（`WorkspaceSummary`（含 `path`/`isGit`/`remoteUrl`/`lastOpenedAt`）、`WorkspaceChangesSnapshot`、`WorkspacePickDirectoryResult`、`WorkspaceReadFileResult` 等）、`WORKSPACE_COMMANDS`（`workspaces.*` 新命令 + 兼容旧 snake_case 名）、`WORKSPACE_EVENTS`、标签与工具函数 |
| `shared/src/domain/files.ts` | `FILE_COMMANDS`（`list_dir`/`read_file`/`write_file`/`delete_file`/`rename_file`/`search_files`）及 `LocalDirEntry`/`LocalFileContent`/`LocalFileSearchMatch`；语言检测与路径工具 |
| `backend/src/workspace/fs.ts` | 路径沙箱 `resolveInside(root, rel)`（拒绝绝对路径、`..` 越界、符号链接逃逸 → `path_outside_workspace`）、目录列举、文本读写、删除、mkdir、rename、递归搜索、目录大小遍历、目录选择器 `pickDirectory` |
| `backend/src/workspace/git.ts` | `git` CLI（`execFile`，无 shell）：仓库检测、当前分支、remote、porcelain `status -z` + `--numstat -z`、未跟踪文件 diff 合成、`git diff`、分支列举/切换/创建/重命名、提交、丢弃、带 token 的 `git clone`（token 通过 `GIT_CONFIG_*` 环境变量传递）、`owner/name` 解析 |
| `backend/src/commands/workspaces.ts` | 工作区全部命令（真实目录/git 操作），`registry.has` 守卫防重名 |
| `backend/src/commands/files.ts` | files-viewer 通用本地文件命令（`workspaceId` + 相对 `path`，越界拒绝） |
| `frontend/src/stores/workspaceStore.ts` | 状态层：工作区映射/顺序、当前工作区、每工作区标签与布局持久化（`save_workspace_layout`/`get_workspace_layout`）、changes/isGit 缓存、全部命令封装（open/pickDirectory/文件读写/git）与事件订阅 |
| `frontend/src/features/workspaces/WorkspaceView.tsx` | `/workspaces/:id` 主视图：`WorkspaceHeader`、标签栏（Files / Changes / Terminal / PR）、分支下拉（切换/创建分支，`title="show branch"`）、路径、`Session actions` 菜单（Rename/Refresh/Archive/Restore/Delete）、`workspace-split-grid` 网格、右侧详情抽屉（`Workspace`）与 PR 抽屉 |
| `frontend/src/features/workspaces/WorkspaceHeader.tsx` | 标题（重命名）、PR 徽章、打开 changes/terminal、切换详情抽屉 |
| `frontend/src/features/workspaces/WorkspaceFilesPane.tsx` | Files 标签：真实目录树（`workspaces.list_files`）、面包屑/Up、过滤、递归搜索（`workspaces.search_files`）、新建文件/文件夹、删除文件、`CodeFileViewer` 读取/编辑/保存（`workspaces.read_file`/`write_file`） |
| `frontend/src/features/workspaces/WorkspaceChangesPane.tsx` | Changes 标签：真实 `git status` 变更列表、基准分支、逐文件 unified diff（`workspaces.file_diff`）、提交框（`workspaces.commit`）、单文件丢弃（`workspaces.discard_file`）；非 git 目录显示说明 |
| `frontend/src/features/workspaces/WorkspaceDiffViewMenu.tsx` | 变更文件 tree/flat 列表与过滤输入 |
| `frontend/src/features/workspaces/WorkspaceOpenDialogs.tsx` | `OpenFolderDialog`（路径输入 + `workspaces.pickDirectory` 目录浏览，Windows 盘符根）与 `OpenGithubRepoDialog`（`owner/name` + 可选分支，克隆到 `~/.copilot-rebuild/workspaces/<owner>__<repo>`） |
| `frontend/src/features/workspaces/WorkspacePrOverviewContent.tsx` | PR 标签/抽屉内容（当前工作区没有关联 PR 时显示空态） |
| `frontend/src/features/workspaces/WorkspaceRightDrawer.tsx` | 右侧抽屉（基于 `@/components/ui/Dialog`，`position="right"`） |
| `frontend/src/features/workspaces/WorkspaceHoverPreviewCard.tsx` / `WorkspaceAgentConversationTab.tsx` | 会话悬停预览卡（`data-testid="workspace-hover-preview-card"`、`w-[300px] max-w-full cursor-default px-3 py-2`、`Session: `/`Pull request: `/`Agent state: `、`N file(s) changed`、`Resume` 按钮 `aria-label="Resume session"` + `data-testid="workspace-hover-preview-resume"`）、嵌入视图切换器（`Agent views` / Chat / Changes / `Go to file`） |
| `frontend/src/features/workspaces/WorkspaceIcon.tsx` | 16px 内联图标 |
| `frontend/src/pages/WorkspacesPage.tsx` | `/workspaces` 列表页：真实工作区表格（`Sessions table`，列 Name/Repository/Branch/Status/Path）、`Search sessions`（placeholder `Search…`）、`Status` 筛选、Pin/Archive/Restore/Delete、空态 `No sessions yet` / `Sessions you open will appear here.`、筛选空态 `No sessions found` / `Try a different search or adjust your filters.` / `Show all sessions` 与两个打开弹窗 |
| `frontend/src/pages/WorkspaceDetailPage.tsx` | `/workspaces/:workspaceId`，渲染 `WorkspaceView` |

## 后端命令

新命令使用 `workspaces.*` 命名，同时注册旧 snake_case 名作为兼容别名（相同处理器，`registry.has` 守卫）。

| 命令 | 参数 | data / 说明 |
|---|---|---|
| `workspaces.open`（别名 `open_workspace`、`create_workspace`） | `{ path, name? }` 或 `{ repoFullName, branch? }` | 本地路径必须是已存在目录，记录 `{ id, name, path, isGit, branch, baseBranch, remoteUrl, repositoryFullName, lastOpenedAt, createdAt, ... }`；同一路径重新打开复用原 id 并取消归档。仓库模式用 active 账号 token `git clone` 到 `~/.copilot-rebuild/workspaces/<owner>__<repo>`。广播 `workspace_created`/`workspace_changed`。 |
| `workspaces.list`（`list_workspaces`、`list_workspaces_and_chats`、`list_managed_workspaces`） | `include_archived?` | `{ workspaces }`，按 pinned、lastOpenedAt 排序；仅返回带真实 `path` 的记录 |
| `workspaces.get`（`get_workspace`） | `id`/`workspace_id` | `{ workspace, session: null }` |
| `workspaces.close` | `id` | 移除记录（不删目录），广播 `workspace_deleted`；`{ workspace_id, closed: true }` |
| `workspaces.delete`（`delete_workspace`） | `id` | 仅移除记录，不删除磁盘目录；广播 `workspace_deleted` |
| `workspaces.archive` / `archive_workspace` / `restore_workspace` | `id`, `archived?` | 设置/清除 `archivedAt`，广播 `workspace_archived` + `workspace_changed` |
| `workspaces.pickDirectory`（`pick_workspace_directory`） | `path?` | `{ path, parent, roots, directories: [{ name, path }] }`；无 `path` 时返回用户主目录与盘符/根列表 |
| `workspaces.list_files`（`list_workspace_files`、`list_workspace_directory`） | `id`, `path?` | `{ path, entries: [{ name, path, kind, size? }] }`，跳过 `.git`、`node_modules` |
| `workspaces.read_file`（`read_workspace_file`、`read_workspace_text_file`） | `id`, `path` | `{ path, content, size, binary, truncated, language }`；二进制返回 `binary:true`；>2MB 截断；越界 → `path_outside_workspace` |
| `workspaces.write_file`（`write_workspace_file`、`write_workspace_text_file`、`create_workspace_file`） | `id`, `path`, `content` | 自动创建父目录，`{ path, size }` |
| `workspaces.delete_file`（`delete_workspace_file`） | `id`, `path` | 文件或目录（递归）删除，`{ path, kind, deleted: true }` |
| `workspaces.mkdir`（`create_workspace_directory`） | `id`, `path` | `{ path, created: true }` |
| `workspaces.search_files`（`search_workspace_files`） | `id`, `query`, `maxResults?` | `{ query, matches: [{ path, name, kind }] }`，跳过构建产物目录与 `.git`/`node_modules` |
| `workspaces.get_changes`（`get_workspace_changes`） | `id` | `{ changes: WorkspaceChangesSnapshot, isGit }`：真实 `git status --porcelain=v1 -z` + `--numstat`，untracked 计行数；非 git 目录返回空变更 + `isGit:false` |
| `workspaces.file_diff` | `id`, `path`, `status?` | `{ path, diff }`，untracked 合成 unified diff，否则 `git diff HEAD -- path` |
| `workspaces.list_branches` | `id` | `{ branches: [{ name, current }], current }` |
| `workspaces.checkout_branch` | `id`, `branch` | `git checkout <branch>`，更新记录 branch，广播 `workspace_changed` |
| `workspaces.create_branch` | `id`, `name` | `git checkout -b <name>`，更新记录 branch，广播 `workspace_changed` |
| `workspaces.commit`（`commit_workspace_files`） | `id`, `message`, `paths?` | 带 `paths` 时 `git add -- <paths>`，否则 `git add -A`；`git commit -m`；返回 `{ hash, message, output }`；无变更 → `nothing_to_commit` |
| `workspaces.discard_file`（`discard_workspace_file_changes` 批量） | `id`, `path` | untracked 删除文件；已跟踪 `git checkout HEAD -- <path>` |
| `save_workspace_layout` / `get_workspace_layout` | `workspace_id`, `layout` | 保存/读取每工作区标签布局（tabs、activeTabId、splitRatio、isRightPanelOpen）到记录 |
| `rename_workspace` / `rename_workspace_branch` / `set_workspace_comparison_base` / `set_workspace_pinned` | 旧参数 | 重命名记录名、真实 `git branch -m`、更新 baseBranch、置顶 |
| `retry_workspace_init` / `run_workspace_setup` / `get_workspace_disk_usage` / `list_workspace_file_paths` / `subscribe_workspace_changes` / `unsubscribe_workspace_changes` | 旧参数 | 重新探测目录与 git 元数据、空输出、真实目录字节数、递归文件路径、订阅占位 |
| `list_managed_chat_sessions` | — | `{ chats: [] }`（本重建无托管托管聊天会话） |
| `read_workspace_file_by_path` | `id`/`workspace_id`, `path` | 与 `read_workspace_file` 相同（`readFile`） |
| `repair_workspace_diff` | `id` | 刷新记录时间戳、重算真实变更并广播 `workspace_changed`，返回 `{ workspace_id, changes, isGit }` |
| `download_workspace_entry` | — | 本重建无原生保存对话框，抛 `not_supported`（`Downloads are not available in this build.`） |
| `cancel_workspace_download` | — | `{ cancelled: false }` |

### 通用本地文件命令（`backend/src/commands/files.ts`）

| 命令 | 参数 | 说明 |
|---|---|---|
| `list_dir` | `workspaceId`, `path?` | `{ path, entries }` |
| `read_file` | `workspaceId`, `path` | `LocalFileContent` |
| `write_file` | `workspaceId`, `path`, `content` | `{ path, size }` |
| `delete_file` | `workspaceId`, `path` | `{ path, kind, deleted: true }` |
| `rename_file` | `workspaceId`, `path`, `newPath` | `{ path, oldPath, newPath }` |
| `search_files` | `workspaceId`, `query`, `maxResults?` | `{ query, matches }` |

参数 `workspaceId` 亦可写作 `workspace_id` 或 `id`；所有路径相对工作区根目录，越界一律 `path_outside_workspace`。

### 事件

`workspace_created` / `workspace_reused` / `workspace_changed` 携带 `{ workspace }`；`workspace_deleted` / `workspace_archived` / `workspace_ready` 携带 `{ workspace_id }`。
同一路径再次 `workspaces.open` 时复用原 id 并广播 `workspace_reused`（新建时仍广播 `workspace_created`）。
`workspaceStore.applyWorkspaceEvent` 与 `subscribeWorkspaceEvents()` 消费这些事件；`WORKSPACE_EVENTS.worktreeMissing`（`workspace_worktree_missing`）已登记供未来宿主广播。

### SQLite 存储

表 `records`，集合 `workspaces`，`id` 为工作区 id，`data` 为：

```
{ id, name, path, isGit, branch, baseBranch, remoteUrl, repositoryFullName,
  lastOpenedAt, createdAt, updatedAt, archivedAt, pinned, layout }
```

不写入任何种子工作区；缺少 `path` 的旧记录在列表中被忽略。

## 前端状态

`workspaceStore` 字段：`workspacesById`、`workspaceOrder`、`activeWorkspaceId`、`hasLoaded`、`isLoading`、`error`、
`tabsByWorkspace`、`activeTabByWorkspace`、`isRightPanelOpen`、`splitRatio`、`changesByWorkspace`、`isGitByWorkspace`、
`hoverPreviewWorkspaceId`、`searchQuery`、`lifecycleFilter`、`agentViewByWorkspace`。
每个工作区默认标签：`Files`、`Changes`、`Terminal`（有 PR 时 `PR`）；`openTab`/`setActiveTab` 后调用 `save_workspace_layout` 持久化布局。

## 路由

- `/workspaces` → `WorkspacesPage`：真实列表、`Open folder` / `Open GitHub repo` 弹窗、空态引导。
- `/workspaces/:workspaceId` → `WorkspaceDetailPage`：渲染 `WorkspaceView`（Files/Changes/Terminal/PR 标签 + 右侧详情抽屉）。

## 与其他模块的协作

- `features/viewers/workspaceFiles.ts` 直接调用 `workspaces.read_file` / `write_file` / `list_files` / `pickDirectory` / `open`。
- `features/rightPanel/rightPanelApi.ts` 调用 `workspaces.list` / `get` / `list_files` / `read_file` / `get_changes` / `file_diff`。
- `features/workspacePicker/api.ts` 调用 `workspaces.open` 与 `workspaces.pickDirectory`。
- 终端（`features/terminal`）接收 `workspaceId` 与 `cwd = workspace.path`。
- 右侧边栏（`features/rightPanel`，见 `docs/subsystems/12-right-panel.md`）：`WorkspaceView` 在主内容 `.workspace-split-grid` 右侧挂载 `<RightPanel workspaceId={workspaceId} />`（Files/Changes/Terminal/Context 标签，宽度可拖拽并持久化），标题栏锚点挂 `<RightPanelToggle tab="changes" testId="workspace-right-panel-toggle" />`。

## 与旧版差异

- 删除了 4 条演示工作区种子（`seedWorkspaces`）、`WorkspaceRightPanel` / `WorkspacePanelAddMenu`（原版标签壳被新的主标签栏 + 详情抽屉取代）。
- T15 对齐：加载/失败态改为原版 `Preparing session…` / `Initialization failed` + `Retry`；工具栏恢复原版 `h-11 gap-3 px-3`；分支按钮 `data-testid="workspace-agent-tab-branch"` + `title="show branch"`；菜单 `aria-label` 为 `Session actions`，归档项文案 `Archive`、删除项文案 `Delete`（原 `Remove from list` 非 bundle 文案）；`workspace-split-grid` 网格补 `max-w-full grid-rows-[minmax(0,1fr)]` 与 `data-testid="workspace-split-grid"`；头部标题触发加 `select-none`、aria-label 带 `(Archived)` 后缀；详情抽屉标题 `Workspace`；PR 空态标题 `Pull request`；`WorkspaceHoverPreviewCard` 与 `WorkspaceAgentConversationTab` 文案/测试 id/className 按原 chunk 修正。
- `list_workspace_directory` / `create_workspace_file` / `create_workspace_directory` / `discard_workspace_file_changes` 等旧命令改为真实磁盘/git 操作并保留原名。
- `backend/src/seed.ts` 仍可能写入 `workspaces` 集合的旧演示记录，列表命令只接受带 `path` 的真实记录，因此不会显示。

## 验证

- `npx tsc --noEmit -p shared/tsconfig.json`、`-p backend/tsconfig.json`（`workspace`/`commands/workspaces`/`commands/files` 零错误）、`-p frontend/tsconfig.json`（本模块文件零错误）。
- 临时 git 仓库冒烟（`tsx` 脚本，内存 SQLite）：`workspaces.open`、list、list_files、read/write、越界拒绝（相对 `../` 与绝对路径）、mkdir、search_files、get_changes（untracked/modified）、file_diff、commit、discard_file、list/create/checkout branch、pickDirectory、files 命令组（list_dir/read/write/rename/delete/search/越界）、非 git 目录 `isGit:false`、delete/close 只删记录不删目录、archive/restore、layout 存取，全部通过。
