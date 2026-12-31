# 子系统 30 · 后端命令面与事件协议（`backend/src/commands/**`）

> 调研文档：[../research/30-command-surface.md](../research/30-command-surface.md)（原版 bundle 抽取的 546 个 WS 命令、119 个服务端事件与 `session_event` 语义）。

## 1. 职责

后端命令面由 `backend/src/commands/*.ts` 按领域拆分，`backend/src/index.ts` 启动时按文件名顺序动态 `import` 每个模块并调用
`registerCommands(registry, deps)`。本子系统（T28）负责：

- 传输/应用核心命令：`commands/core.ts`、`commands/app.ts`、`commands/files.ts`；
- 无其他任务归属的公共命令模块；
- 维护原版命令清单与事件语义的对照文档，并核对所有模块实际注册的命令集合。

有独立归属的领域模块（不归本任务修改）：`sessions.ts`（T12）、`accounts.ts`（T11）、`settings.ts`（T10）、
`workspaces.ts`（T15）、`terminal.ts`（T16）、`git.ts`（T17）、`pullRequests.ts`（T18）、`workItems.ts`/`inbox.ts`（T19）、
`repositories.ts`（T20）、`canvases.ts`/`workflows.ts`（T22）、`extensions.ts`（T23）、`voice.ts`/`notifications.ts`（T24）、
`search.ts`/`diagnostics.ts`（T25）、`browser.ts`（T26）、`flags.ts`/`providers.ts`（T27）、`spaces.ts`/`gists.ts`/`insights.ts`（T29）。

## 2. 注册契约

- `registry.register(type, (params, ctx) => data | Promise<data>)`；重复注册由 `CommandRegistry` 抛错，多数模块用
  `if (registry.has(type)) return` / 本地 `register` 包装做别名幂等。
- 成功响应由 `server.ts` 统一发 `{ request_id, data }`；处理器抛错（`Error` 带 `code` 字段）→ `{ request_id, error, error_code, data: null }`。
- 原版 fire-and-forget + 事件回包命令（如 `list_models`、`get_session_read_states`）在重建中优先通过 `ctx.broadcast` 补发同名事件，
  前端既可用 `wsInvoke` 的 `data` 也可监听事件。当前实际覆盖情况见第 5 节。

## 3. 已注册命令统计（运行时核对）

启动时 26 个命令模块共注册 **474** 条唯一命令（去重后）：

| 模块 | 命令数 | 模块 | 命令数 |
|---|---:|---|---:|
| `workspaces.ts` | 55 | `git.ts` | 30 |
| `extensions.ts` | 46 | `workItems.ts` | 21 |
| `pullRequests.ts` | 44 | `accounts.ts` | 21 |
| `workflows.ts` | 44 | `terminal.ts` | 13 |
| `repositories.ts` | 34 | `providers.ts` | 10 |
| `sessions.ts` | 33 | `spaces.ts` | 9 |
| `voice.ts` | 33 | `canvases.ts` | 8 |
| `diagnostics.ts` | 23 | `files.ts` | 8 |
| `inbox.ts` | 6 | `settings.ts` | 6 |
| `app.ts` | 5 | `browser.ts` | 5 |
| `flags.ts` | 5 | `gists.ts` | 5 |
| `core.ts` | 4 | `insights.ts` | 4 |
| `notifications.ts` | 4 | `search.ts` | 1 |

跨模块重复名 3 条（后加载模块自动跳过，不报错）：`get_inline_review_comments`（`git.ts` 与 `pullRequests.ts`）、
`create_issue_comment`（`pullRequests.ts` 与 `workItems.ts`）、`commit_workspace_files`（`git.ts` 与 `workspaces.ts`）。

与原版清单（`shared/src/commands.ts` 733 个常量，其中原版 546 个、重建别名 187 个）对比：

- `shared/src/commands.ts` 常量中已注册 195 个；未注册 538 个（多为桌面宿主/云/本地模型/画布租约/自动化等重建范围外命令，
  按领域归类见 `docs/research/30-command-surface.md` 第 10 节）。
- 重建自定义/兼容别名 279 个（如 `sessions.*`、`workspaces.*`、`pulls_*`、`repos_*`、`mywork_list` 等），供前端与
  `docs/RUNTIME-SPEC.md` 的命令名使用。

## 4. 本任务拥有的模块与命令

### `commands/core.ts`

| 命令 | 请求参数 | 返回 `data` | 说明 |
|---|---|---|---|
| `ping` | — | `{ pong: true, ts, instance_id }` | 重建诊断扩展（非原版命令） |
| `version` | — | `{ name, version, protocol_version, node, started_at }` | 重建诊断扩展 |
| `get_server_info` | — | `{ instance_id, name, version, protocol_version, started_at, methods[] }` | 重建诊断扩展；`methods` 为当前注册命令全集 |
| `get_websocket_info` | — | `{ port, token, renderer_token }` | 原版命令（`useWebSocketTransport-B_zITPWP.js` 中 `const t=await mt(\`get_websocket_info\`)` 读取 `t.port`/`t.token`/`t.renderer_token`）；端口与 token 由 `index.ts` 通过 `CommandDeps` 注入 |

`kv['core:instance_id']` 首次访问时生成 UUID 并持久化。

### `commands/app.ts`

`bootstrap_app_state`、`get_app_state`、`set_app_state_value`、`set_app_state_value_merged`、`set_app_state_value_if_unchanged`
（形状与 bundle 实测一致，详见 `docs/subsystems/29-backend-core.md`）。裸 `set_app_state_value` 与 `bootstrap_app_state`
不在 `shared/src/commands.ts` 的 733 条常量中（bundle 通过包装函数发送），属于原版实测命令名。

### `commands/files.ts`

`list_dir`、`read_file`、`write_file`、`delete_file`、`rename_file`、`search_files`、`create_dir`、`resolve_file`。
参数 `workspaceId`（或 `workspace_id`/`id`）定位 `records.workspaces` 记录中的 `path`，路径越界由 `workspace/fs.ts` 拒绝。

## 5. 事件协议核对（bundle 实测）

### 5.1 `session_event` 信封

原版 `useWebSocketTransport-B_zITPWP.js` 分发逻辑：

```text
case `event`: { type: 'session_event', session_id, runtime_generation?, runtime_binding_id?, event }
case `batch`: for each n.events -> { type: 'session_event', session_id, ... }
```

- 实时事件判定：`e.type === 'session_event' && e.history_request_id === void 0`；带 `history_request_id` 的是历史分片回放。
- `event` 字段：`id`、`type`（点分名）、`timestamp`、`data`，可选 `ephemeral`、`parentId`、`commitId`、`fusionId`、`agentId`。
- `ephemeral` 事件集合：`assistant.message_start`、`assistant.message_delta`、`assistant.reasoning_delta`、`assistant.tool_call_delta`
  （可带 `ephemeral: true`，不进入持久历史）。
- 原版事件数据字段：`user.message`（`content`, `transformedContent?`, `displayContent?`, `source?`, `messageId`, `attachments?`,
  `isAutopilotContinuation?`）；`assistant.message_delta`（`messageId`, `deltaContent`）；`assistant.message`（`messageId`, `content`,
  `reasoningText?`）；`tool.execution_start`（`toolCallId`, `toolName`, `arguments`, `turnId`）；`tool.execution_complete`
  （`toolCallId`, `toolName`, `success`, `result.content`, `exitCode?`）；`session.error`（`errorType`, `message`, `errorCode?`,
  `turnEnded?`）；`session.task_complete`（`outcome`, `success`, `headline`, `blockedActions`）。

重建引擎（S31）在 `event.type`（RUNTIME-SPEC 别名）+ `event.source_type`（原版点分名）双写，详见 `docs/subsystems/31-agent-engine.md`。

### 5.2 原版服务端推送事件（119 个，来自 transport 分发 `switch(e.type)`）

传输/会话：`session_read_states`、`session_read_state_set`、`session_message_sent`、`session_message_delivery_unknown`、
`session_mcp_readiness_waiting`、`session_title_updated`、`session_metadata_updated`、`session_rename_error`、`session_todos_result`、
`session_liveness_result`、`session_working_directory_changed`、`session_local_access_updated`、`session_remote_control_updated`、
`session_usage_updated`、`session_managed_model_options`、`session_state_result`、`session_remote_availability_changed`、
`session_mode_result`、`session_permission_mode_changed`、`session_permission_projection`、`session_sandbox_status_changed`、
`session_mode_changed`、`session_provider_swap_started`、`session_provider_swap_completed`、`session_extensibility_result`、
`session_extensibility_error`、`session_extensibility_refresh_failed`、`session_automation_mutation_result`、`project_identity_icon_assigned`、
`agent_merge_usage_updated`、`error`、`unauthorized`、`service_unavailable`。

仓库/工作区/账户：`repository_created`、`repository_create_failed`、`repository_create_progress`、`repository_clone_started`、
`repository_requires_init`、`repository_list`、`repository_deleted`、`repository_updated`、`repository_origin_restored`、
`repository_reusable_worktree_settings`、`repository_renamed`、`repository_detected_default_branch`、
`repository_code_search_index_status`、`workspace_list`、`workspace_created`、`workspace_changed`、`workspace_detail`、
`workspace_deleted`、`workspace_archived`、`workspace_restored`、`workspaces_changed`、`workspace_init_progress`、
`workspace_clone_progress`、`workspace_activity_updated`、`workspace_disk_usage`、`workspace_commits_list`、`storage_location`、
`accounts_list`、`accounts_changed`、`account_login_progress`、`account_login_succeeded`、`account_login_failed`、
`github_auth_success`、`github_auth_info_updated`、`github_auth_required`、`github_auth_error`、`github_logout_success` 等。

完整 119 条列表与每条用途见 `docs/research/30-command-surface.md` 第 9 节。

### 5.3 关键命令的事件回包形状（原版）

| 命令（send，带 `request_id`） | 回包事件 | 字段 |
|---|---|---|
| `get_session_read_states` | `session_read_states` | `{ type, request_id, states: [{ session_id, is_read, host_id?, updated_at? }] }` |
| `set_session_read_state` | `session_read_state_set` | `{ type, session_id, request_id, error? }`（先广播变更，再对请求方回执） |
| `list_models` | `models_list` | `{ type, request_id, models, copilot_models_unavailable, auto_tiers, provider_models_incomplete }` |
| `list_model_providers` | `model_providers_list` | `{ type, request_id, providers }` |
| `list_provider_models` | `provider_models_list` | `{ type, request_id, models }` |
| `resume_session` | `session_resumed` / `session_resume_failed` / `session_resume_cancelled` | `{ type, request_id, session_id, ... }` |
| `create_session` | `session_created` | `{ type, session_id, session, provisional?, request_id? }` |

重建实现与原版事件回包模式的差异已由 T12 在分支 `feat/t12-s08-chats`（commit `5e61cd3`，PR #36）修正，合入 master 后生效：

- `get_session_read_states`：带字符串 `request_id` 时经 `ctx.send` 回 `{ type: 'session_read_states', request_id, states }`，同时仍返回
  invoke 响应 `{ states }` 兼容 `wsInvoke`；
- `set_session_read_state`：广播不带 `request_id`，带 `request_id` 时向请求方 `ctx.send`
  `{ type: 'session_read_state_set', session_id, request_id, is_read }`；
- 新增/广播原版元数据事件 `session_title_updated`、`session_metadata_updated`、`session_working_directory_changed`；rename 失败向请求方发
  `session_rename_error`（前端 `sessionStore` listener 同步处理）。

`list_models` / `list_model_providers` / `list_provider_models` 的事件回包由 `commands/providers.ts`（T27）实现。

## 6. 验证与已知限制

- `npx tsc --noEmit -p shared/tsconfig.json && npx tsc --noEmit -p backend/tsconfig.json`：0 错误。
- 运行时核对：以 tsx 加载全部 26 个 `commands/*.ts`，`registry.list()` 共 474 条，无重复注册异常。
- 已知限制：原版 546 条命令中仅 195 条已注册，其余是桌面宿主、云工作流、本地 llama、画布 webview 租约、协作/SSH/远端主机等
  重建范围外能力；重建用 SQLite + 真实 GitHub REST + 真实 LLM API 实现其中核心子集。
