# R60 调研：侧栏 / 会话数据层（按工作区分组、工作区内新建会话、工作区切换数据）

范围：会话记录与工作区关联字段、按工作区分组的会话树、在工作区内创建并切换会话、`list_workspaces` 会话摘要、
`create_session` / `start_session` 的 `workspace_id` 语义。任务 R6-08。

## 1. 原版依据（只读反编译数据）

原版目录：`github-app-no-soure/files/github-exe-extracted/assets`。

| 依据文件 | 观察 | 结论 |
|---|---|---|
| `sidebarStore-B3Txerv4.js` | 仅 125 字节，转出 `useSidebarStore`（来自 `useWebSocketTransport`）和 `CLI_SESSIONS_DAYS_OPTIONS` | 侧栏数据不是独立 store，而是由传输层的会话/工作区状态派生 |
| `App-CadoFbyw.js` | 侧栏投影同时暴露 `groupedWorkspaces`、`groupedSessionTreeProjection`、`allSessionGroups`、`resolvedRepositoryByWorkspaceId`、`workspaceGroupByWorkspaceId`；并存在 `session.workspaceId === workspace.id` 的归属判断（`for(let n of Rt.getState().sessions.values()) n.workspaceId===e.id&&t.add(n.id)`）与 `workspaceId` 匹配的会话查找（`n.workspaceId===t`） | 会话与工作区通过 `workspaceId` 关联；侧栏按工作区分组会话并派生会话树 |
| `ChatsView-D3Xu1TvN.js` / `ChatsView-Bxe0P3Z6.js` | ChatsView 复用同一会话列表投影（`SessionRow`、视图模式 grouped/flat/state/environment） | 重建端 `SidebarSessions` 复用 `sessionPresentation.projectSessions` 的方向正确；按工作区分组数据由 store 提供 |
| `useWebSocketTransport-B_zITPWP.js` | `create_session` 命令携带 `cwd`、`session_type`（`project` / `general_chat` / `side_chat` / `agent`）、`workspace_id`、`request_id` / `client_request_id`；在工作区侧栏新建时 `cwd: n.displayPath` 且传 `workspace_id: t` | `workspace_id` 是会话记录的一等字段；未显式传 `cwd` 时工作区路径即 `cwd` |
| `useWebSocketTransport-B_zITPWP.js` | 启动时 `startupRequests` 包含 `list_repositories`、`list_workspaces`、`list_models`、`list_general_chat_sessions`；`general_chat_sessions_changed` 到达后重新发送 `list_general_chat_sessions`，侧栏激活时发送 `list_managed_chat_sessions` | 工作区列表与会话列表联合驱动侧栏；会话变更事件触发重新拉取 |
| `useWebSocketTransport-B_zITPWP.js` | `list_workspaces` 请求参数含 `request_id`、`cli_max_age_days`、`prefer_hydrated`；`list_workspaces_and_chats` 返回工作区与聊天 | `list_workspaces` 需要同时返回会话摘要；`list_workspaces_and_chats` 的 `chats` 应与会话摘要一致 |
| `WorkspaceView-*.js` / `RecentWorkspacesView-uTwt-1A8.js` | 视图切换依赖 `activeWorkspaceId` 与会话的 `workspaceId` | 切换工作区需要同时维护当前工作区与当前会话 |

原版未出现独立的 `start_session` 命令（检索命中的均为 `restart_session`）；重建端为兼容旧调用保留
`start_session` 作为 `create_session` 的别名，并接受相同的 `workspace_id` 参数。

## 2. 数据契约

### 2.1 会话记录（`shared/src/domain/sessions.ts`）

- 新增 `workspaceName?: string`、`workspacePath?: string | null`（只读派生字段，写入时以 `workspaceId` 为准）。
- `normalizeSessionRecord` 同时接受 camelCase 与 snake_case：`workspaceId`/`workspace_id`、
  `workspaceName`/`workspace_name`、`workspacePath`/`workspace_path`。
- `SESSION_COMMANDS.startSession = 'start_session'`，后端与 `create_session` 注册同一处理器。

### 2.2 工作区列表响应（`shared/src/domain/workspaces.ts`）

```ts
interface WorkspaceSessionSummary {
  id: string; title?: string; workspaceId: string;
  workspaceName?: string; workspacePath?: string | null;
  cwd?: string; status?: string; isRunning?: boolean;
  hasUnread?: boolean; pinned?: boolean; archivedAt?: string | null;
  model?: string; createdAt: string; updatedAt: string;
}
interface WorkspaceListResult { workspaces: WorkspaceSummary[]; sessions?: WorkspaceSessionSummary[]; }
interface WorkspaceAndChatsResult extends WorkspaceListResult { chats: WorkspaceSessionSummary[]; }
interface WorkspaceGetResult { workspace: WorkspaceSummary; session: WorkspaceSessionSummary | null; }
```

`WorkspaceSummary` 增加 `sessionIds?: string[]`、`sessionCount?: number`、`latestSession?: WorkspaceSessionSummary | null`。

## 3. RPC 协议与行为

| 命令 | 参数 | 返回 | 说明 |
|---|---|---|---|
| `create_session` / `sessions.create` / `start_session` | 既有参数 + `workspace_id`（或 `workspaceId`） | `{ session_id, session }` | 校验工作区存在（否则 `workspace_not_found`）；未传 `cwd` 时取工作区 `path`；持久化 `workspaceId`，广播 `session_created` 携带 `workspace_id`，并附带 `workspaceName/workspacePath` |
| `list_general_chat_sessions` / `list_sessions` / `sessions.list` | `include_archived?`、`session_type?`、`workspace_id?` | `{ sessions, states }` | 每条会话经 `enrichSessionWithWorkspace` 补全 `workspaceName/workspacePath`；支持按工作区过滤 |
| `get_session` / `set_session_pinned` / `update_session` | `session_id`（`update_session` 支持 `workspace_id`） | `{ session }` | 读取路径同样补全工作区信息 |
| `list_workspaces` / `workspaces.list` / `list_managed_workspaces` | `include_archived?` | `{ workspaces, sessions }` | `sessions` 为带 `workspaceId` 的会话摘要（按置顶 + `updatedAt` 排序）；每个工作区附 `sessionIds/sessionCount/latestSession` |
| `list_workspaces_and_chats` | 同上 | `{ workspaces, sessions, chats }` | `chats` 与 `sessions` 相同（兼容旧字段） |
| `list_managed_chat_sessions` | 无 | `{ chats }` | 所有已关联工作区的会话摘要 |
| `get_workspace` / `workspaces.get` | `id` / `workspace_id` | `{ workspace, session }` | `session` 为该工作区最新会话摘要（原为 `null`） |

读取工作区关联时直接查询 `workspaces` 集合，名称/路径以当前工作区记录为准（工作区重命名后会话自动反映新名称），
不依赖会话记录中可能过期的快照字段。

## 4. 前端数据层

### 4.1 `frontend/src/stores/sessionStore.ts`

- 状态新增 `workspaces: Record<string, SessionWorkspaceInfo>`（`{ id, name, path }`）与 `activeWorkspaceId: string | null`。
- `applyWorkspaceNames` 解析 `list_workspaces` 的完整工作区（`name`、`path`、`displayPath`），更新已有会话的
  `workspaceName/workspacePath/workspace`，保持 `workspaceNames` 旧字段兼容。
- `SessionRecordState.workspace` 提供 `{ id, name, path }`，`toSessionRecordState` 在会话缺少工作区名称/路径时从
  `state.workspaces` 补齐。
- 新增 action `createSessionInWorkspace(workspaceId, params?)`：发送 `create_session` + `workspace_id`，成功后
  `activeSessionId` 指向新会话、`activeWorkspaceId` 指向该工作区（创建并切换）。
- 新增 action `switchWorkspace(workspaceId | null)`：更新 `activeWorkspaceId` 并把 `activeSessionId` 切到该工作区
  最新未归档会话；`setActiveSession` / `openSession` 同步 `activeWorkspaceId`；新增 `setActiveWorkspace`。
- 派生选择器 `selectWorkspaceSessionGroups(state)` 返回按工作区分组的会话树（先按置顶再按 `updatedAt` 降序，
  工作区按最新会话时间排序，未绑定工作区的会话不归入工作区组）；`selectSessionsByWorkspace(state)` 返回
  `workspaceId -> 会话数组` 映射。

### 4.2 `frontend/src/stores/workspaceStore.ts`

- 状态新增 `sessionsByWorkspace: Record<string, WorkspaceSessionSummary[]>`；`loadWorkspaces` 消费
  `list_workspaces_and_chats` 的 `sessions` / `chats`，按 `workspaceId` 分组并在缺少会话列表时用 `latestSession`
  兜底；`removeWorkspace` 同步清理该工作区映射。
- 导出 `sessionsForWorkspace(workspaceId)`、`selectSessionsByWorkspace(state)` 供切换工作区时读取会话摘要。

### 4.3 `frontend/src/shell/useSidebarData.ts`

- 并行拉取 `list_workspaces`、`list_accounts`、`list_repositories`、`list_general_chat_sessions`；会话以
  会话列表为主，缺失时用 `list_workspaces` 返回的会话摘要补齐，并用工作区列表补全 `workspaceId/Name/Path`。
- `SidebarData` 新增 `workspaceGroups: SidebarWorkspaceSessionGroup[]` 与 `sessionsByWorkspace`，每个分组包含
  `workspaceId/workspaceName/workspacePath/sessions`；未关联工作区的会话进入 `__no_workspace__` 分组；
  已归档工作区不生成分组；分组按最新会话时间排序，会话按未读优先、`updatedAt` 降序。
- `REFRESH_EVENTS` 增加会话事件（`general_chat_sessions_list/changed`、`session_created/updated/deleted/renamed/archived/restored`），
  会话变化后侧栏数据自动刷新。

## 5. 验证

```bash
npx tsc --noEmit -p shared/tsconfig.json
npx tsc --noEmit -p backend/tsconfig.json
npx tsc --noEmit -p frontend/tsconfig.json
npx vitest run tests/protocol.test.ts backend/test/protocol.test.ts
```

全部通过（3 个 tsconfig 无错误；2 个测试文件 26 项测试通过）。
