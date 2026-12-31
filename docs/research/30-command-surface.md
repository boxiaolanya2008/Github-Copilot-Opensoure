# 30 · 后端原版命令面（Original WebSocket Command Surface）

调研对象：`github-app-no-soure/files/github-exe-extracted/assets/*.js`（1567 个 JS 分块，只读数据）。
目标：从原版渲染端压缩产物中系统性抽取全部经 WebSocket 发送的命令名、调用方 chunk、请求字段与返回/事件形状，
为 `backend/src/commands/*.ts` 的还原实现以及 `shared/src/commands.ts` 的命令常量提供依据。

## 1. 抽取方法

原版传输核心位于 `assets/useWebSocketTransport-B_zITPWP.js`（4 MB）。该分块内部有三个函数：

| 内部符号 | 导出别名（可被其他 chunk import） | 语义 |
|---|---|---|
| `$` | `h` | 发送 fire-and-forget 帧：`{type, request_id, ...params}`，不等待 `{request_id, data}` 响应 |
| `T_` | `S2` | 请求/响应调用：生成 request_id、写入 pending 表、超时 30s、返回 promise；`wsInvoke(...)` 超时文案的来源 |
| `Q9` | `g` | `$` 的底层队列实现，断线时按 `queueIfDisconnected` 入队 |

抽取步骤（Node 脚本，未写入仓库）：

1. 解析 `useWebSocketTransport-B_zITPWP.js` 的 `export{...}` 列表，确认 `$ -> h`、`T_ -> S2`。
2. 扫描全部 `*.js` 分块：对每条 `import{...}from"./useWebSocketTransport-*.js"`，把导入的 `h` 映射为 send 别名、`S2` 映射为 invoke 别名（每个 chunk 的别名不同，例如 `App-CadoFbyw.js` 中 `h as bl`、`providerPrUi-*.js` 中 `S2 as f` / `h as v`）。
3. 用正则 `\{type\s*:\s*([`"'])([a-z][a-z0-9]*(?:_[a-z0-9]+)+)\1` 匹配对象字面量，并向前看 60 字符取得调用者标识符；仅当调用者属于 send/invoke 别名集合（或分块本身是 transport 且调用者为 `$`/`T_`/`Q9`）时计入命令。
4. 用括号深度扫描同一对象字面量的顶层键，得到请求字段（过滤压缩单字母变量名，仅保留有语义的字段）。
5. 服务端事件名从接收侧 `===` / `case` 比较以及 transport 分块的主分发逻辑（`models_list`、`session_event`、`session_history`、`workspace_list` 等 `switch`/比较分支）抽取。

结果：**546 个 WebSocket 命令**（193 个 request/response invoke，353 个 fire-and-forget send，2 个两者兼用）。
与旧版 worker 报告提到的“约 164+”相比，实际命令面大得多：原版把文件、工作区、画布、扩展、PR/Issue、诊断等都做成了 WS 命令，
并且大量功能使用“发送命令 + 以 request_id 关联的事件回包”模式，而不是 `{request_id, data}` 响应。

## 2. 调用方分布（按 chunk）

| 调用方 chunk | 涉及命令数 |
|---|---|
| `useWebSocketTransport-B_zITPWP` | 304 |
| `run-DkIZtJt9` | 42 |
| `App-CadoFbyw` | 31 |
| `WorkspaceView-Chy-k-E3` | 19 |
| `RepositorySettingsView--k1OdMnb` | 18 |
| `useConversationTaskOpener-Bff7rtj7` | 16 |
| `router-CRF5z5Cx` | 12 |
| `SessionsSettingsView-CXUZDQcI` | 11 |
| `SpaceView-BQC4dodj` | 10 |
| `OwnerPage-2ZCw1pyX` | 8 |
| `ProcessDiagnosticsPanel-CJXR5D9D` | 7 |
| `composer-DIv7Hazy` | 7 |

transport 分块本身声明了 304 个命令的包装函数，其余分散在各功能分块（工作区、仓库设置、PR 详情、设置、扩展等）。

## 3. 线协议约定（与 SPEC v2 第 2 节一致）

- 请求帧：`{type, request_id, ...params}`；send 类命令可不带 `request_id`，带 `request_id` 时服务端/客户端用同值事件关联回包。
- invoke 类命令：服务端回 `{request_id, data}` 或 `{request_id, error, error_code, data:null}`。
- 事件回包（fire-and-forget 命令）：例如 `list_models{request_id}` → 事件 `{type:'models_list', request_id, models, copilot_models_unavailable, auto_tiers, provider_models_incomplete}`；
  `list_model_providers{request_id}` → `model_providers_list{request_id, providers}`；`get_factory_automation_proposals{factory_id,request_id}` → `factory_automation_proposals`。
- 传输层错误事件：`error`、`error_with_policy_helper`、`github_api_error`，可带 `request_id`、`session_id`、`message`。

## 4. 启动与模型相关命令的响应/事件形状

下表来自 bundle 中事件消费者（`k6t`、`Pqt`、`accounts_list` 分支、`model_providers_list` 分支、`account_login_progress` 分支等）实际读取的字段。

| 命令 | 请求字段 | 响应/事件 | 字段 |
|---|---|---|---|
| `list_models` (send) | `repository_id?`, `request_id?` | 事件 `models_list` | `models[]`, `copilot_models_unavailable`, `request_id`, `auto_tiers`, `provider_models_incomplete` |
| `list_session_models` (send) | `session_id`, `request_id?` | 事件 `session_models_list` | `session_id`, `request_id`, `models[]`, `quota_snapshots`, `auto_tiers`, `auto_tiers_error` |
| `list_model_providers` (send) | `request_id?` | 事件 `model_providers_list` | `providers[]`, `request_id` |
| `list_provider_models` (send) | `provider_id`, `request_id?` | 事件 `provider_models_list` | `models[]`, `request_id` |
| `upsert_model_provider` (send) | `provider{id,name,kind,base_url?,enabled?}`, `secret?` | 事件 `model_provider_upserted` | `provider` |
| `delete_model_provider` (send) | `provider_id` | 事件 `model_provider_deleted` | `provider_id` |
| `upsert_provider_model` (send) | `model{id,provider_id,name,...}` | 事件 `provider_model_upserted` | `model` |
| `delete_provider_model` (send) | `model_id` | 事件 `provider_model_deleted` | `model_id` |
| `test_model_provider` (send) | `provider_id`, `request_id?` | 事件 `provider_test_result` | `request_id`, `ok`/`status`, `message` |
| `list_accounts` (send) | `request_id?` | 事件 `accounts_list` | `accounts[]`, `gist_sharing_unavailable_reason` |
| `account_start_login` (send) | `kind`, `host?` | 事件 `account_login_progress` → `account_login_succeeded` / `account_login_failed` | `user_code`, `verification_uri`, `expires_in`, `interval`；`account_id`, `kind`, `account`；`message` |
| `get_app_state` (invoke) | — | data | `values`, `userSettings`, `checksStorageBootstrap`, `graphicsCompatibilityMode` |
| `get_account_quota` (send) | `repository_id?`, `account_id?`, `request_id` | 事件/数据 | `account_id`, `quota_has_quota`, `can_upgrade_plan`, `quota_overage_entitlement`, `quota_overage_count` |
| `get_session_state` (send) | `session_id`, `request_id?` | 事件 `session_event` / `session_state` 类 | 会话运行态（`is_running`、`status`、`permission_mode` 等） |
| `session_history` / `history_page` (send) | `session_id`, `request_id`, `before?`, `pages?` | 事件 `session_history` | `session_id`, `request_id`, `events[]`, `older_cursor`, `epoch`, `prepend?`, `saved_snapshot?` |

`models_list.models[]` 在 bundle 中被模型选择器按 `id`/`name`/`vendor`/`capabilities`/`policy`/`billing` 读取；`capabilities.supports` 至少含 `tool_calls`、`vision`。

## 5. 服务端事件（页面/状态层消费的主要推送事件）

从 transport 主分发与各 store 的 `onServerEvent` 比较分支聚合：

- 连接与全局：`server_hello{instance_id}`、`accounts_changed`、`accounts_list`、`error`、`app_extension_pr_ui_changed{snapshot}`、`settings_updated`。
- 账户与认证：`account_login_progress`、`account_login_succeeded`、`account_login_failed`、`github_account_auth_refreshed`、`github_account_auth_error`、`github_logout_success`、`storage_location`、`accounts_changed`。
- 模型：`models_list`、`session_models_list`、`remote_host_models_list`、`remote_host_models_changed`、`model_providers_list`、`model_provider_upserted`、`model_provider_deleted`、`provider_models_list`、`provider_model_upserted`、`provider_model_deleted`、`provider_test_result`、`provider_catalog_result`、`llama_runner_status_result`、`local_model_download_progress`、`downloaded_models_result`、`organization_model_default_resolved`。
- 会话：`session_event{session_id,event,history_request_id?}`、`session_history`、`session_history_preview`、`session_history_overview`、`session_history_progress`、`session_history_deferred`、`session_history_backfill_complete`、`session_history_chunk`、`session_resumed`、`session_resume_failed`、`session_resume_cancelled`、`session_created`、`session_deleted`、`session_deletion_succeeded`、`session_deletion_rolled_back`、`session_sync_warning`、`session_message_sent`、`session_message_delivery_unknown`、`session_models_list`、`session_permission_projection`、`session_automation_updated`、`session_auto_tier_dropped`、`queued_session_message_failed`、`side_chat_sessions_list`、`side_chat_sessions_changed`、`general_chat_sessions_list`、`general_chat_sessions_changed`、`session_replaced`、`session_runtime_retired`。
- 工作区与文件：`workspace_list`、`workspace_changed`、`workspace_created`、`workspace_detail`、`workspace_session`、`workspace_init_progress`、`workspace_ready`、`workspace_failed`、`workspace_files_changed`、`workspace_file_paths_list`、`workspace_file_paths_error`、`workspace_file_content`、`workspace_file_content_by_path`、`workspace_file_too_large`、`workspace_file_drafts_saved`、`workspace_file_drafts_saved_externally`、`workspace_file_drafts_discarded`、`workspace_file_draft_save_partial`、`workspace_file_draft_resolution_completed`、`workspace_branch_commit_result`、`workspace_checkout_updated`、`workspace_pr_sync`、`git_status_result`、`workspace_changes`、`diff_document_rows`、`plan_content`、`plan_updated`。
- 仓库与代码：`repository_list`、`repository_created`、`repository_create_failed`、`repository_metadata`、`repository_code`、`repository_commits`、`repo_items_result`、`top_repos_result`、`github_search_result`。
- PR / Issue / Inbox：`pull_request_full`、`pull_request_files`、`pull_request_files_metadata`、`pull_request_commits`、`pull_request_review`、`pull_request_review_updated`、`pull_request_merged`、`pull_request_merge_failed`、`pull_request_closed`、`pull_request_reopened`、`pull_request_queued`、`pull_request_dequeued`、`auto_merge_enabled`、`auto_merge_failed`、`auto_merge_disabled`、`pr_marked_ready`、`pr_converted_to_draft`、`pr_checks_passed`、`pr_checks_failed`、`inline_review_comments`、`inline_review_comment_saved`、`review_thread_state_updated`、`issue_full`、`issue_created`、`issue_details`、`issue_status_changed`、`issue_comment_created`、`issue_comment_updated`、`issue_comment_deleted`、`sub_issues_list`、`sub_issue_added`、`sub_issue_removed`、`issue_dependencies`、`repo_assignees`、`repo_labels`、`repo_milestones`、`repo_issue_types`、`inbox_prs`、`inbox_issues`、`inbox_search_result`、`inbox_summary_poll`、`user_search_results`。
- 扩展 / MCP / 技能 / 插件：`mcp_config_servers`、`mcp_status_refresh_started`、`mcp_status_refresh_failed`、`mcp_config_server_added`、`mcp_config_server_updated`、`mcp_config_server_removed`、`mcp_oauth_login_url`、`mcp_oauth_login_queued`、`mcp_oauth_login_settled`、`mcp_oauth_login_failed`、`repository_mcp_trust_status`、`repository_mcp_servers`、`repository_mcp_server_status_changed`、`plugins_changed`、`plugins_list`、`plugin_installed`、`plugin_uninstalled`、`plugin_updated`、`plugin_marketplaces_list`、`plugin_marketplace_added`、`plugin_marketplace_removed`、`plugin_marketplace_browse_result`、`global_skills_list`、`personal_skills_changed`、`personal_skill_saved`、`personal_skill_deleted`、`agent_extensions_list`、`connector_plugins_list`、`catalogue_operation_updated`、`app_extension_packages_changed`。
- 画布：`canvas_catalog`、`open_session_canvas`、`close_session_canvas`、`session_canvas_*`、`app_extension_canvas_state`、`app_extension_canvases_changed`。
- 工作流 / 软件工厂 / 云项目：`workflow_list`、`workflow_created`、`workflow_updated`、`workflow_deleted`、`workflows_changed`、`workflow_run_list`、`workflow_run_batch_list`、`workflow_run_started`、`workflow_run_completed`、`workflow_run_deleted`、`cloud_workflow_list`、`cloud_workflow_detail`、`cloud_workflow_created`、`cloud_workflow_updated`、`cloud_workflow_deleted`、`cloud_workflow_run_list`、`software_factory_list`、`software_factory_created`、`software_factory_updated`、`software_factory_deleted`、`software_factory_approval`、`software_factory_decision_submitted`、`factory_automation_proposals`、`factory_automation_proposal_review`、`factory_automation_proposal_decision`。
- 诊断与遥测：`experiments_snapshot`、`platform_data_diagnostics`、`cli_process_debug`、`platform_store_changed`、`platform_mutations`、`resource_snapshot`、`resource_refresh_succeeded`、`resource_error`、`keep_awake_changed`。
- 终端与运行：`terminal_output`、`terminal_exit`、`workspace_run_config`、`fleet_started`。

（完整事件名以 `useWebSocketTransport-B_zITPWP.js` 各 `switch(event.type)` 与分块 `onServerEvent` 回调的比较分支为准；上表列出可确认的高频事件。）

## 6. 完整命令清单（546）

列说明：命令名（wire snake_case）｜调用方 chunk（取前 3 个，`+N` 表示还有 N 个）｜请求字段（对象字面量顶层命名键；压缩单字母变量名已过滤；部分命令使用 `...spread` 参数）｜调用方式（`invoke` = `T_`/`S2` 请求响应；`send` = `$`/`h` 单向发送，回包通常为同 request_id 事件）。

| # | 命令 | 调用方 chunk | 请求字段 | 方式 |
|---|---|---|---|---|
| 1 | `abort_session` | `useWebSocketTransport-B_zITPWP` | session_id | send |
| 2 | `account_start_login` | `AccountSettingsView-p_AG01Iw`, `AgencySettingsView-n2DIGXOo`, `App-CadoFbyw` +1 | kind, host | send |
| 3 | `acknowledge_elicitation_presented` | `useWebSocketTransport-B_zITPWP` | session_id | send |
| 4 | `acknowledge_renderer_crash_incident` | `App-CadoFbyw` | incident_id | invoke |
| 5 | `activate_workspace_file_edit` | `useWebSocketTransport-B_zITPWP` | workspace_id, path, document_id, ignore_whitespace, revision_token, mode, status_identity | send |
| 6 | `add_mcp_config_server` | `ExtensionsView-Bttbjh8Y`, `useMcpCatalogPolicy-D411cqo4` | name, config | send |
| 7 | `add_sub_issue` | `useWebSocketTransport-B_zITPWP` | owner, repo, number, account_id, sub_issue_id, replace_parent | send |
| 8 | `app_extension_acknowledge_canvas_attention` | `CanvasArtwork-DQNXuozj` | instance_id, generation, incarnation, token | invoke |
| 9 | `app_extension_cancel_pr_context` | `providerPrUi-jIZxcmaL` | — | send |
| 10 | `app_extension_cancel_workspace_pull_request` | `providerCreateFrom-DMOPEYkg`, `useWebSocketTransport-B_zITPWP` | operation_id | invoke |
| 11 | `app_extension_canvas_action` | `useWebSocketTransport-B_zITPWP` | instance_id, generation, incarnation, action_name, input | invoke |
| 12 | `app_extension_canvas_state` | `useWebSocketTransport-B_zITPWP` | — | invoke |
| 13 | `app_extension_close_canvas` | `useWebSocketTransport-B_zITPWP` | instance_id, generation, incarnation | invoke |
| 14 | `app_extension_close_transient_canvas` | `useWebSocketTransport-B_zITPWP` | instance_id, generation, incarnation | invoke |
| 15 | `app_extension_describe_provider` | `DevelopersSettingsView-CZ-7NERX` | target | invoke |
| 16 | `app_extension_inspect` | `DevelopersSettingsView-CZ-7NERX` | target | invoke |
| 17 | `app_extension_list_canvases` | `useWebSocketTransport-B_zITPWP` | package_id | invoke |
| 18 | `app_extension_load_runtime_canvases` | `useWebSocketTransport-B_zITPWP` | typeof | invoke |
| 19 | `app_extension_open_canvas` | `useWebSocketTransport-B_zITPWP` | target, input | invoke |
| 20 | `app_extension_open_pr_session` | `providerCreateFrom-DMOPEYkg` | repository_id, target, number, account_id | invoke |
| 21 | `app_extension_open_pr_url_session` | `run-DkIZtJt9` | url, account_id, allow_clone | invoke |
| 22 | `app_extension_open_transient_canvas` | `useWebSocketTransport-B_zITPWP` | instance_id, generation, incarnation | invoke |
| 23 | `app_extension_override_projection_polling` | `run-DkIZtJt9` | target, polling | invoke |
| 24 | `app_extension_pr_ui_action` | `providerPrUi-jIZxcmaL` | workspace_id, target, generation, action_name, input, selected_account_reference, prepare_creation | invoke |
| 25 | `app_extension_pull_request_url_requirement` | `useWebSocketTransport-B_zITPWP` | url | invoke |
| 26 | `app_extension_read_pr_ui` | `providerPrUi-jIZxcmaL`, `useConversationTaskOpener-Bff7rtj7` | workspace_id, merge_details | invoke |
| 27 | `app_extension_reauthorize_pr_ui_account` | `useWebSocketTransport-B_zITPWP` | workspace_id, target, generation, account_reference, auth_request_id | invoke |
| 28 | `app_extension_release_workspace_pull_request` | `useWebSocketTransport-B_zITPWP` | instance_id, generation, incarnation, release_token | invoke |
| 29 | `app_extension_reopen_canvas` | `useWebSocketTransport-B_zITPWP` | instance_id | invoke |
| 30 | `app_extension_repository_create_from` | `providerCreateFrom-DMOPEYkg` | repository_id | invoke |
| 31 | `app_extension_repository_pickers` | `useWebSocketTransport-B_zITPWP` | url | invoke |
| 32 | `app_extension_reserve_repository_picker` | `useWebSocketTransport-B_zITPWP` | target, local_checkout | invoke |
| 33 | `app_extension_reserve_transient_canvas` | `useWebSocketTransport-B_zITPWP` | target, input | invoke |
| 34 | `app_extension_resolve_pr_session_url` | `run-DkIZtJt9` | url | invoke |
| 35 | `app_extension_search_repositories` | `useWebSocketTransport-B_zITPWP` | target, query | invoke |
| 36 | `app_extension_update_pr_context` | `providerPrUi-jIZxcmaL` | workspace_id | invoke |
| 37 | `app_extension_workspace_pull_request_requirement` | `useWebSocketTransport-B_zITPWP` | workspace_id, slot | invoke |
| 38 | `app_interactive` | `App-CadoFbyw` | — | send |
| 39 | `approve_workflow_runs` | `useWebSocketTransport-B_zITPWP` | owner, repo, account_id, pull_request_number, run_ids | send |
| 40 | `archive_session` | `run-DkIZtJt9` | session_id | send |
| 41 | `archive_workspace` | `useWebSocketTransport-B_zITPWP` | workspace_id, delete_worktree | send |
| 42 | `arm_platform_checks_canary` | `PlatformDataDiagnosticsView-DHS5uxDg` | inspector | send |
| 43 | `artifact_create` | `useWebSocketTransport-B_zITPWP` | reference, content | invoke |
| 44 | `artifact_delete` | `useWebSocketTransport-B_zITPWP` | reference, recursive | invoke |
| 45 | `artifact_list` | `useWebSocketTransport-B_zITPWP` | request | invoke |
| 46 | `artifact_list_directory` | `useWebSocketTransport-B_zITPWP` | request | invoke |
| 47 | `artifact_mkdir` | `useWebSocketTransport-B_zITPWP` | reference | invoke |
| 48 | `artifact_office_preview` | `useWebSocketTransport-B_zITPWP` | reference | invoke |
| 49 | `artifact_promote` | `useWebSocketTransport-B_zITPWP` | request | invoke |
| 50 | `artifact_read` | `useWebSocketTransport-B_zITPWP` | reference | invoke |
| 51 | `artifact_read_binary` | `useWebSocketTransport-B_zITPWP` | reference | invoke |
| 52 | `artifact_read_image` | `useWebSocketTransport-B_zITPWP` | reference, relative_src | invoke |
| 53 | `artifact_read_preview` | `useWebSocketTransport-B_zITPWP` | reference, max_bytes | invoke |
| 54 | `artifact_reassign_workspace` | `useWebSocketTransport-B_zITPWP` | old_workspace_id, new_workspace_id | invoke |
| 55 | `artifact_rename` | `useWebSocketTransport-B_zITPWP` | request | invoke |
| 56 | `artifact_resolve_file` | `useWebSocketTransport-B_zITPWP` | reference | invoke |
| 57 | `artifact_resolve_path` | `useWebSocketTransport-B_zITPWP` | reference | invoke |
| 58 | `artifact_thumbnail` | `useWebSocketTransport-B_zITPWP` | reference | invoke |
| 59 | `artifact_write` | `useWebSocketTransport-B_zITPWP` | reference, content, create_if_missing, expected_version | invoke |
| 60 | `artifact_write_binary` | `useWebSocketTransport-B_zITPWP` | reference, content_base64, create_if_missing, expected_version | invoke |
| 61 | `attach_local_repository_checkout` | `useWebSocketTransport-B_zITPWP` | repository_id, url, github_account_id, open_session | send |
| 62 | `attach_project_repository_sources` | `useConversationTaskOpener-Bff7rtj7` | setup_id, repository_ids | invoke |
| 63 | `automation_grouping` | `automationGroups-U4ddk6UG` | command | invoke |
| 64 | `backfill_remote_history` | `run-DkIZtJt9`, `useWebSocketTransport-B_zITPWP` | session_id, fe_has_history | send |
| 65 | `begin_project_repository_setup` | `useConversationTaskOpener-Bff7rtj7` | session_id | invoke |
| 66 | `browse_local_model_catalog` | `useWebSocketTransport-B_zITPWP` | provider_id, query, sort | send |
| 67 | `browser_tool_result` | `useWebSocketTransport-B_zITPWP` | session_id | send |
| 68 | `build_remote_changeset_diff_document` | `useWebSocketTransport-B_zITPWP` | workspace_id, session_id, channel_uri, revision_token, ignore_whitespace, release, request_seq | send |
| 69 | `build_text_diff_document` | `FactoryPromptComparison-BWlmTJBO` | workspace_id, before, after, request_seq | send |
| 70 | `cancel_background_task` | `useWebSocketTransport-B_zITPWP` | session_id, task_id | send |
| 71 | `cancel_create_session` | `useWebSocketTransport-B_zITPWP` | — | send |
| 72 | `cancel_customize_catalog_search` | `customizeRegistryRuntimeProvider-C_h92oSr` | search_request_id | send |
| 73 | `cancel_github_auth` | `AccountAuthFlow-B_TBG7Vj`, `AccountSettingsView-p_AG01Iw`, `AddAccountDialog-DHVHpi3Y` +1 | — | send |
| 74 | `cancel_local_model_download` | `useWebSocketTransport-B_zITPWP` | provider_id, repo | send |
| 75 | `cancel_materialize_tool_output` | `useWebSocketTransport-B_zITPWP` | — | send |
| 76 | `cancel_pull_request_files` | `useWebSocketTransport-B_zITPWP` | owner, repo, number, generation_id | send |
| 77 | `cancel_resolve_azure_cli_account` | `useAzureCliAccountSetup-DRVgwqLw` | — | send |
| 78 | `cancel_session_canvas_open` | `useWebSocketTransport-B_zITPWP` | session_id | send |
| 79 | `cancel_session_history` | `useWebSocketTransport-B_zITPWP` | session_id | send |
| 80 | `cancel_workflow_run` | `useWebSocketTransport-B_zITPWP` | owner, repo, account_id, run_id | send |
| 81 | `cancel_workspace_download` | `WorkspaceView-Chy-k-E3` | — | send |
| 82 | `cancel_workspace_file_draft_resolution` | `useWebSocketTransport-B_zITPWP` | workspace_id, resolution_request_id | send |
| 83 | `catalogue_request` | `useWebSocketTransport-B_zITPWP` | command | invoke |
| 84 | `change_github_user_status` | `OwnerPage-2ZCw1pyX` | account_id, owner, status | invoke |
| 85 | `check_gh_cli` | `App-CadoFbyw` | — | invoke |
| 86 | `check_github_auth` | `App-CadoFbyw` | — | send |
| 87 | `check_github_repo` | `PullRequestDetailView-Bat20_JB`, `RepoPicker-CM_PD66F`, `RepositoryHeader-HvdQFXY4` | owner, repo, github_host, account_id | send |
| 88 | `check_mcp_reauth` | `mcpActions-JHeM3-7p` | name | invoke |
| 89 | `check_repository_access` | `renderOpenInMenuPopupSection-DJfA759E` | workspace_id | invoke |
| 90 | `check_workspace_safety` | `useWebSocketTransport-B_zITPWP` | workspace_id | send |
| 91 | `clear_github_network_debug` | `ProcessDiagnosticsPanel-CJXR5D9D` | — | send |
| 92 | `clear_interrupted` | `useWebSocketTransport-B_zITPWP` | session_id | send |
| 93 | `clear_platform_cache_debug` | `ProcessDiagnosticsPanel-CJXR5D9D` | — | send |
| 94 | `clear_repository_reusable_worktrees` | `RepositorySettingsView--k1OdMnb` | repository_id | send |
| 95 | `clear_session` | `run-DkIZtJt9` | session_id | send |
| 96 | `close_issue` | `useWebSocketTransport-B_zITPWP` | owner, repo, number, account_id, state_reason, duplicate_issue_id, entity_type | send |
| 97 | `close_session_canvas` | `useWebSocketTransport-B_zITPWP` | session_id, instance_id | send |
| 98 | `commit_github_owner_readme` | `OwnerPage-2ZCw1pyX` | account_id, owner, edit | invoke |
| 99 | `commit_workspace_branch` | `useWebSocketTransport-B_zITPWP` | workspace_id, message | send |
| 100 | `complete_remote_session_files` | `useWebSocketTransport-B_zITPWP` | session_id, query | send |
| 101 | `confirm_missing_local_runtime` | `App-CadoFbyw` | session_id, queued_message_ids | invoke |
| 102 | `connect_connector` | `mcpActions-JHeM3-7p` | connector_name, connector_account_id | invoke |
| 103 | `continue_in_cloud` | `run-DkIZtJt9` | workspace_id | invoke |
| 104 | `continue_in_project` | `run-DkIZtJt9` | source, nested | invoke |
| 105 | `create_branch_workspace` | `useWebSocketTransport-B_zITPWP` | repository_id, workspace_id, parent_workspace_id, branch, name, kickoff_prompt, kickoff_mode, kickoff_model, kickoff_provider_id, kickoff_reasoning_effort, kickoff_context_tier, kickoff_auto_tier, kickoff_attachments, kickoff_agent, kickoff_agent_scope, kickoff_remote, kickoff_remote_mode, kickoff_app_environment, kickoff_permission_mode, kickoff_permission_mode_inherited | send |
| 106 | `create_cloud_workflow` | `useWebSocketTransport-B_zITPWP` | — | send |
| 107 | `create_cloud_workspace` | `useWebSocketTransport-B_zITPWP` | repository_id, workspace_id, parent_workspace_id, branch, name, kickoff_prompt, kickoff_mode, kickoff_model, kickoff_provider_id, kickoff_reasoning_effort, kickoff_context_tier, kickoff_auto_tier, kickoff_attachments, kickoff_agent, kickoff_agent_scope, kickoff_remote, kickoff_remote_mode | send |
| 108 | `create_folder_workspace` | `useWebSocketTransport-B_zITPWP` | repository_id, workspace_id, parent_workspace_id, name, kickoff_prompt, kickoff_mode, kickoff_model, kickoff_provider_id, kickoff_reasoning_effort, kickoff_context_tier, kickoff_auto_tier, kickoff_attachments, kickoff_agent, kickoff_agent_scope, kickoff_remote, kickoff_remote_mode, kickoff_app_environment, kickoff_permission_mode, kickoff_permission_mode_inherited, kickoff_execution_loca | send |
| 109 | `create_github_repo` | `useWebSocketTransport-B_zITPWP` | name, description, private, auto_init, org, github_account_id | send |
| 110 | `create_github_repository_identity` | `RepositoryBreadcrumbNavigation-D___0dWj` | github_owner, github_repo, github_account_id, open_session | send |
| 111 | `create_issue` | `useWebSocketTransport-B_zITPWP` | owner, repo, account_id, title, body, assignees, labels, is_sub_issue | send |
| 112 | `create_issue_comment` | `useWebSocketTransport-B_zITPWP` | account_id, owner, repo, number, body, entity_type | send |
| 113 | `create_issue_workspace` | `useWebSocketTransport-B_zITPWP` | repo_full_name, issue_number, workspace_id, issue_title, target_repo, kickoff_prompt, kickoff_mode, model, reasoning_effort, context_tier, auto_tier, agent, agent_scope, creator_session_id, coordinate_with_creator, notify_on_idle, kickoff_execution_location, kickoff_permission_mode, tool_initiated | send |
| 114 | `create_pr_workspace` | `useWebSocketTransport-B_zITPWP` | repo_full_name, pr_number, workspace_id, pr_title, kickoff_prompt, kickoff_mode, model, reasoning_effort, context_tier, auto_tier, agent, agent_scope, creator_session_id, coordinate_with_creator, notify_on_idle, kickoff_execution_location, kickoff_permission_mode, tool_initiated | send |
| 115 | `create_project` | `useWebSocketTransport-B_zITPWP` | name, prompt | invoke |
| 116 | `create_pull_request_review_reply` | `useWebSocketTransport-B_zITPWP` | account_id, owner, repo, number, comment_id, body, thread_node_id, thread_resolved | send |
| 117 | `create_repo_config` | `useWebSocketTransport-B_zITPWP` | repository_id | invoke |
| 118 | `create_repository_from_clone` | `App-CadoFbyw`, `router-CRF5z5Cx`, `run-DkIZtJt9` +1 | url, github_owner, github_repo, github_account_id, onboarding_submission_id, open_session, repository_selection | send |
| 119 | `create_repository_from_folder` | `router-CRF5z5Cx`, `useWebSocketTransport-B_zITPWP` | path, onboarding_submission_id, open_session | send |
| 120 | `create_repository_from_path` | `router-CRF5z5Cx`, `useWebSocketTransport-B_zITPWP` | path, github_owner, github_repo, github_account_id, github_host, onboarding_submission_id, open_session | send |
| 121 | `create_session` | `useWebSocketTransport-B_zITPWP` | cwd, session_type, side_chat_parent_selection, model, provider_id, reasoning_effort, context_tier, remote_mode, auto_tier, client_request_id, onboarding_context, permission_mode, permission_mode_inherited, readable_working_directory, enabled_experiments, workspace_id, working_directory_name_hint, app_environment | send |
| 122 | `create_terminal` | `remote-ahp-transport-BV2kGXI8` | session_id, channel_uri, cwd, cols, rows, name | send |
| 123 | `create_workflow` | `useWebSocketTransport-B_zITPWP` | — | send |
| 124 | `create_workspace_directory` | `WorkspaceView-Chy-k-E3` | workspace_id, path | invoke |
| 125 | `create_workspace_file` | `WorkspaceView-Chy-k-E3` | workspace_id, path | invoke |
| 126 | `decide_factory_automation_proposal` | `FactoryProposalPanelProvider-DVWmCxpL` | input | send |
| 127 | `delete_cloud_workflow` | `useWebSocketTransport-B_zITPWP` | id, owner, repo | send |
| 128 | `delete_downloaded_model` | `useWebSocketTransport-B_zITPWP` | provider_id, repo | send |
| 129 | `delete_empty_workspaces` | `useWebSocketTransport-B_zITPWP` | repository_id | send |
| 130 | `delete_event_subscription` | `run-DkIZtJt9` | session_id, subscription_id | send |
| 131 | `delete_inline_review_comment` | `useWebSocketTransport-B_zITPWP` | comment_id, delete_thread | send |
| 132 | `delete_issue_comment` | `useWebSocketTransport-B_zITPWP` | owner, repo, number, account_id, comment_id, entity_type | send |
| 133 | `delete_model_provider` | `useWebSocketTransport-B_zITPWP` | provider_id | send |
| 134 | `delete_provider_model` | `useWebSocketTransport-B_zITPWP` | model_id | send |
| 135 | `delete_proxy_credential` | `NetworkSettingsView-BAj3hZVe` | — | invoke |
| 136 | `delete_pull_request_review_comment` | `useWebSocketTransport-B_zITPWP` | owner, repo, number, account_id, comment_id | send |
| 137 | `delete_repository` | `useWebSocketTransport-B_zITPWP` | repository_id | send |
| 138 | `delete_session` | `run-DkIZtJt9`, `useConversationTaskOpener-Bff7rtj7`, `useWebSocketTransport-B_zITPWP` | session_id | send |
| 139 | `delete_workflow` | `useWebSocketTransport-B_zITPWP` | id | send |
| 140 | `delete_workflow_run` | `useWebSocketTransport-B_zITPWP` | id | send |
| 141 | `delete_workspace` | `App-CadoFbyw`, `useWebSocketTransport-B_zITPWP` | workspace_id, force_remote_delete | send |
| 142 | `deselect_session_agent` | `composer-DIv7Hazy` | session_id | send |
| 143 | `detach_chat` | `run-DkIZtJt9` | session_id | invoke |
| 144 | `disable_repository_reusable_worktrees` | `RepositorySettingsView--k1OdMnb` | repository_id | send |
| 145 | `disable_session_mcp_server` | `useConversationTaskOpener-Bff7rtj7` | session_id, server_name | send |
| 146 | `discard_all_workspace_file_drafts` | `useWebSocketTransport-B_zITPWP` | workspace_id | send |
| 147 | `discard_platform_mutation` | `useWebSocketTransport-B_zITPWP` | mutation_id | send |
| 148 | `discard_workspace_file_changes` | `WorkspaceView-Chy-k-E3` | workspace_id, path, mode | send |
| 149 | `discard_workspace_file_draft` | `useWebSocketTransport-B_zITPWP` | workspace_id, path | send |
| 150 | `disconnect_connector` | `mcpActions-JHeM3-7p` | connector_name, connector_account_id | invoke |
| 151 | `discover_instructions` | `SessionsSettingsView-CXUZDQcI` | — | send |
| 152 | `discover_pull_request_tour` | `useWebSocketTransport-B_zITPWP` | include_previews | invoke |
| 153 | `dismiss_pull_request_review` | `useWebSocketTransport-B_zITPWP` | owner, repo, number, account_id, review_id, message | send |
| 154 | `dismiss_regular_project_onboarding` | `useWebSocketTransport-B_zITPWP` | session_id | invoke |
| 155 | `dismiss_renderer_crash_incident` | `App-CadoFbyw` | incident_id | invoke |
| 156 | `dismiss_user_input_request` | `useWebSocketTransport-B_zITPWP` | session_id | send |
| 157 | `dispose_terminal` | `WorkspaceViewHost-n-qf4GE6` | session_id, channel_uri | send |
| 158 | `download_local_model` | `useWebSocketTransport-B_zITPWP` | provider_id, repo | send |
| 159 | `download_workspace_entry` | `WorkspaceView-Chy-k-E3` | workspace_id, path, destination | invoke |
| 160 | `dynamic_workflow_cancel_run` | `useWebSocketTransport-B_zITPWP` | session_id, run_id | invoke |
| 161 | `dynamic_workflow_get_run_detail` | `useWebSocketTransport-B_zITPWP` | session_id, run_id | invoke |
| 162 | `dynamic_workflow_get_run_progress` | `useWebSocketTransport-B_zITPWP` | session_id, run_id, after_seq, before_seq, limit, phase_id | invoke |
| 163 | `dynamic_workflow_list_runs` | `useWebSocketTransport-B_zITPWP` | session_id | invoke |
| 164 | `dynamic_workflow_pause_run` | `useWebSocketTransport-B_zITPWP` | session_id, run_id | invoke |
| 165 | `dynamic_workflow_resume_run` | `useWebSocketTransport-B_zITPWP` | session_id, run_id, limits | invoke |
| 166 | `eager_load_diff_document_rows` | `useWebSocketTransport-B_zITPWP` | document_id, row_start, row_end, chunk_size | send |
| 167 | `enable_mcp_config_servers` | `ExtensionsView-Bttbjh8Y` | names | send |
| 168 | `enable_session_mcp_server` | `useConversationTaskOpener-Bff7rtj7` | session_id, server_name | send |
| 169 | `ensure_directory` | `HomeView-ChwOEFyF` | path | invoke |
| 170 | `ensure_session_warmup` | `useTargetSlashCommands-DXVSSa9v` | composer_id, generation_id, config | send |
| 171 | `execute_session_command` | `useWebSocketTransport-B_zITPWP` | session_id, args, requested_skill_name, display_text, command_name | send |
| 172 | `export_diagnostics_zip` | `healthCheckView-DdKQYo6V`, `router-CRF5z5Cx` | destination, diagnostics_text, pid | invoke |
| 173 | `fetch_github_reference_previews` | `ReadOnlyTextSelectionContextMenu-DQDX0RyT` | generation, references | send |
| 174 | `fetch_item_info` | `mode-anchor-AKxFoJr1` | repo_full_name, number, host | send |
| 175 | `fetch_project_info` | `mode-anchor-AKxFoJr1` | owner_type, owner, number | send |
| 176 | `filter_deleted_sessions` | `App-CadoFbyw` | session_ids | invoke |
| 177 | `fork_session` | `useWebSocketTransport-B_zITPWP` | session_id | send |
| 178 | `generate_from_template` | `router-CRF5z5Cx` | template_owner, template_repo, name, private, onboarding_submission_id, open_session | send |
| 179 | `generate_workspace_review` | `useWebSocketTransport-B_zITPWP` | — | invoke |
| 180 | `get_account_quota` | `useWebSocketTransport-B_zITPWP` | repository_id, account_id | send |
| 181 | `get_agency_info` | `useAgencyInfo-DPxed_1M` | — | invoke |
| 182 | `get_agent_inbox_source` | `run-DkIZtJt9` | session_id | invoke |
| 183 | `get_agent_merge_network_restriction` | `floatingConversationButtonStyles-bFVsNcmg` | workspace_id | invoke |
| 184 | `get_agent_merge_support` | `floatingConversationButtonStyles-bFVsNcmg` | workspace_id | invoke |
| 185 | `get_app_logs` | `healthCheckReport-CreENWfe`, `healthCheckView-DdKQYo6V`, `performance-report-dialog-Dfc24rLA` | lines, pid | invoke |
| 186 | `get_app_state` | `healthCheckReport-CreENWfe`, `healthCheckView-DdKQYo6V` | — | invoke |
| 187 | `get_assisted_approval_instructions` | `SessionsSettingsView-CXUZDQcI` | — | invoke |
| 188 | `get_autopilot_objective` | `useConversationTaskOpener-Bff7rtj7` | session_id | invoke |
| 189 | `get_background_task_progress` | `useWebSocketTransport-B_zITPWP` | session_id, task_id, tool_call_id, request_sequence | send |
| 190 | `get_branches` | `useWebSocketTransport-B_zITPWP` | repository_id, repo_path, query, limit, local, include_worktree_branches, include_remote_branches, explicit_refresh, refresh_request_id | send |
| 191 | `get_canvas_extension_policy` | `customizeFeeds-DHpGErLj` | account | invoke |
| 192 | `get_cli_process_debug` | `performance-report-dialog-Dfc24rLA` | include_attributed_processes | send |
| 193 | `get_cloud_workflow` | `useWebSocketTransport-B_zITPWP` | id, owner, repo, repository_id | send |
| 194 | `get_cloud_workflow_configuration` | `WorkflowDialog-07MPUlPM` | owner, repo, repository_id | invoke |
| 195 | `get_cloud_workflow_run_conversation` | `useWebSocketTransport-B_zITPWP` | workflow_id, task_id, owner, repo | send |
| 196 | `get_create_session_result` | `useWebSocketTransport-B_zITPWP` | — | send |
| 197 | `get_current_agent` | `useWebSocketTransport-B_zITPWP` | session_id | send |
| 198 | `get_customize_picks` | `customizeRegistryRuntimeProvider-C_h92oSr` | account | invoke |
| 199 | `get_database_version_debug` | `ProcessDiagnosticsPanel-CJXR5D9D` | — | send |
| 200 | `get_default_shell` | `TerminalPaneImpl-BbHotnC8` | — | invoke |
| 201 | `get_deletion_storage_estimate` | `useWebSocketTransport-B_zITPWP` | workspace_ids, session_ids, known_workspace_usage | send |
| 202 | `get_diff_document_manifest` | `useWebSocketTransport-B_zITPWP` | workspace_id, mode, request_seq | send |
| 203 | `get_diff_document_rows` | `useWebSocketTransport-B_zITPWP` | document_id, row_start, row_end | send |
| 204 | `get_disk_space_pressure` | `useWebSocketTransport-B_zITPWP` | include_healthy | send |
| 205 | `get_dream_memory_mutations` | `DreamRunRoute-Bms-nIL9` | account_id, repository_id, run_id | invoke |
| 206 | `get_expanded_diff_hunk` | `useWebSocketTransport-B_zITPWP` | workspace_id, document_id, file_path, hunk_row_index, direction, count, revealed_up, revealed_down | send |
| 207 | `get_experiments_snapshot` | `router-CRF5z5Cx`, `useWebSocketTransport-B_zITPWP` | — | send |
| 208 | `get_factory_automation_proposal` | `FactoryProposalPanelProvider-DVWmCxpL` | factory_id, automation_id, proposal_id | send |
| 209 | `get_factory_automation_proposals` | `FactoryProposalPanelProvider-DVWmCxpL` | factory_id | send |
| 210 | `get_git_status` | `useConversationTaskOpener-Bff7rtj7`, `useWebSocketTransport-B_zITPWP` | workspace_id | invoke |
| 211 | `get_github_account_auth_statuses` | `AccountSettingsView-p_AG01Iw` | — | invoke |
| 212 | `get_github_network_debug` | `ProcessDiagnosticsPanel-CJXR5D9D` | — | send |
| 213 | `get_github_notification_state` | `workspaceDraftCommand-jUIG0s9Y` | account_id | send |
| 214 | `get_github_owner` | `OwnerPage-2ZCw1pyX` | account_id, owner | invoke |
| 215 | `get_github_owner_people` | `OwnerPage-2ZCw1pyX` | account_id, owner, relationship | invoke |
| 216 | `get_github_owner_readme` | `OwnerPage-2ZCw1pyX` | account_id, owner, kind | invoke |
| 217 | `get_github_owner_repositories` | `OwnerPage-2ZCw1pyX` | account_id, owner, collection, query, sort, filters, page | invoke |
| 218 | `get_healthcheck` | `healthCheckReport-CreENWfe`, `healthCheckView-DdKQYo6V`, `router-CRF5z5Cx` | — | invoke |
| 219 | `get_inbox_custom_fields` | `SpaceView-BQC4dodj` | — | invoke |
| 220 | `get_inbox_projects` | `SpaceView-BQC4dodj` | query | invoke |
| 221 | `get_inline_review_comments` | `useWebSocketTransport-B_zITPWP` | workspace_id | send |
| 222 | `get_instructions` | `SessionsSettingsView-CXUZDQcI`, `useWebSocketTransport-B_zITPWP` | — | send |
| 223 | `get_issue` | `mode-anchor-AKxFoJr1`, `useWebSocketTransport-B_zITPWP` | owner, repo, number, account_id, include_dependencies | send |
| 224 | `get_local_remote_access_status` | `useWebSocketTransport-B_zITPWP` | — | send |
| 225 | `get_log_files` | `healthCheckView-DdKQYo6V` | — | invoke |
| 226 | `get_managed_policies` | `managedPoliciesStore-DvFQu_jh` | — | invoke |
| 227 | `get_office_account_state` | `AccountSettingsView-p_AG01Iw`, `ExtensionCanvas-ChWfhXU5`, `useWebSocketTransport-B_zITPWP` | — | send |
| 228 | `get_or_create_my_copilot_session` | `useWebSocketTransport-B_zITPWP` | enabled_experiments | invoke |
| 229 | `get_platform_data_item_availability` | `SpaceView-BQC4dodj` | items | send |
| 230 | `get_platform_mutations` | `useWebSocketTransport-B_zITPWP` | owner, repo, number, account_id, entity_type | send |
| 231 | `get_pr_file_content` | `useWebSocketTransport-B_zITPWP` | owner, repo, ref, path | send |
| 232 | `get_pr_sync_status` | `useWebSocketTransport-B_zITPWP` | workspace_id | send |
| 233 | `get_project_template_repositories` | `run-DkIZtJt9` | session_id | invoke |
| 234 | `get_proxy_credential` | `NetworkSettingsView-BAj3hZVe` | — | invoke |
| 235 | `get_pull_request_body` | `UnifiedProjectOnboarding-BTZKBKnw` | owner, repo, number | invoke |
| 236 | `get_pull_request_commits` | `useWebSocketTransport-B_zITPWP` | owner, repo, number | send |
| 237 | `get_pull_request_contribution` | `useWebSocketTransport-B_zITPWP` | owner, repo, number, account_id | invoke |
| 238 | `get_pull_request_files` | `useWebSocketTransport-B_zITPWP` | owner, repo, number, generation_id | send |
| 239 | `get_renderer_crash_incident` | `App-CadoFbyw` | — | invoke |
| 240 | `get_renderer_crash_investigation_prompt` | `App-CadoFbyw` | incident_id, internal_feedback_repo | invoke |
| 241 | `get_repo_assignees` | `useWebSocketTransport-B_zITPWP` | owner, repo, account_id, query | send |
| 242 | `get_repo_mentionables` | `useBodyMarkdown-OAGh7Pjs` | owner, repo | send |
| 243 | `get_repo_suggestions` | `useWebSocketTransport-B_zITPWP` | repos, kinds, query, primary_repo, account_generation, cache_read | send |
| 244 | `get_repository_code` | `DiffSurfaceV4-CsyEUOfd`, `useRepositoryCode-D_fan794` | github_owner, github_repo, github_account_id, path, commit_sha, include_last_commit, ref_name | invoke |
| 245 | `get_repository_code_search_index_status` | `useWebSocketTransport-B_zITPWP` | repository_id | invoke |
| 246 | `get_repository_commit` | `RepositoryCommitRoute-qpaTkBNb` | sha, workspace_id | invoke |
| 247 | `get_repository_commit_metadata` | `useRepositoryCode-D_fan794` | commit_sha, path, entry_paths, include_latest_commit | invoke |
| 248 | `get_repository_commits` | `RepositoryCommitsRoute-DEudHoHl` | reference, path, after | invoke |
| 249 | `get_repository_detected_default_branch` | `RepositorySettingsView--k1OdMnb` | repository_id | send |
| 250 | `get_repository_file_paths` | `App-CadoFbyw` | cp, ref_name | invoke |
| 251 | `get_repository_github_url` | `run-DkIZtJt9` | repository_id | invoke |
| 252 | `get_repository_metadata` | `RepositoryHeader-HvdQFXY4` | — | invoke |
| 253 | `get_repository_reusable_worktree_settings` | `RepositorySettingsView--k1OdMnb` | repository_id | send |
| 254 | `get_repository_visibility` | `useRepositoryVisibility-sRcqXgiu` | — | invoke |
| 255 | `get_resource_subscription_debug` | `ProcessDiagnosticsPanel-CJXR5D9D` | — | send |
| 256 | `get_sandbox_eligibility` | `useWebSocketTransport-B_zITPWP` | account_id, account_created_at, repository_id | invoke |
| 257 | `get_session_channel_debug` | `ProcessDiagnosticsPanel-CJXR5D9D` | — | send |
| 258 | `get_session_context_info` | `composer-DIv7Hazy` | session_id, prompt_token_limit, output_token_limit | send |
| 259 | `get_session_insights` | `WorkspaceView-Chy-k-E3` | session_id, archive_epoch | send |
| 260 | `get_session_managed_plugin_retry` | `useWebSocketTransport-B_zITPWP` | session_id | invoke |
| 261 | `get_session_message_checkpoint` | `useConversationTaskOpener-Bff7rtj7` | session_id, event_id | invoke |
| 262 | `get_session_policy_helper` | `useWebSocketTransport-B_zITPWP` | session_id | invoke |
| 263 | `get_session_preflight` | `run-DkIZtJt9` | — | invoke |
| 264 | `get_session_queue` | `useWebSocketTransport-B_zITPWP` | session_id, include_background_tasks | invoke |
| 265 | `get_session_read_states` | `useWebSocketTransport-B_zITPWP` | — | send |
| 266 | `get_session_sandbox_status` | `composer-DIv7Hazy`, `run-DkIZtJt9` | session_id | invoke |
| 267 | `get_session_state` | `useWebSocketTransport-B_zITPWP` | session_id | send |
| 268 | `get_session_todos` | `useWebSocketTransport-B_zITPWP` | session_id | send |
| 269 | `get_shell_environment` | `useShellEnvironment-BhwLAk6F` | — | invoke |
| 270 | `get_software_factory_loop` | `useWebSocketTransport-B_zITPWP` | factory_id | send |
| 271 | `get_space_activity` | `useWebSocketTransport-B_zITPWP` | account_id, github_host, query | invoke |
| 272 | `get_space_ci_activity` | `useWebSocketTransport-B_zITPWP` | account_id, github_host, query | invoke |
| 273 | `get_space_contribution_activity` | `OwnerPage-2ZCw1pyX`, `SpaceContributionsWidget-Be73pEqk` | account_id, login | invoke |
| 274 | `get_space_contributions` | `OwnerPage-2ZCw1pyX`, `SpaceContributionsWidget-Be73pEqk` | account_id, login | invoke |
| 275 | `get_space_deployments` | `deploymentsWidget-DfThP_d9` | owner, repo, account_id, github_host, after | invoke |
| 276 | `get_space_filter_suggestions` | `SpaceView-BQC4dodj` | owner, repo, account_id, github_host, source | invoke |
| 277 | `get_space_github_trending` | `SpaceView-BQC4dodj` | developers, filters | invoke |
| 278 | `get_space_merge_queue` | `SpaceView-BQC4dodj` | owner, repo, account_id, github_host, after | invoke |
| 279 | `get_space_repository_timeline` | `SpaceView-BQC4dodj` | owner, repo, account_id, github_host, after, query | invoke |
| 280 | `get_space_security_alerts` | `SpaceView-BQC4dodj` | owner, repo, account_id, github_host, after | invoke |
| 281 | `get_space_workflow_runs` | `SpaceView-BQC4dodj` | owner, repo, account_id, github_host, per_page, after, filters | invoke |
| 282 | `get_storage_location` | `App-CadoFbyw`, `router-CRF5z5Cx`, `SessionsSettingsView-CXUZDQcI` +1 | — | send |
| 283 | `get_sub_issues` | `useWebSocketTransport-B_zITPWP` | owner, repo, number, account_id | send |
| 284 | `get_workspace` | `mode-anchor-AKxFoJr1` | workspace_id | send |
| 285 | `get_workspace_branch_digest` | `useConversationTaskOpener-Bff7rtj7` | workspace_id | invoke |
| 286 | `get_workspace_changes` | `useWebSocketTransport-B_zITPWP`, `WorkspaceView-Chy-k-E3` | workspace_id, mode, commit_sha, require_fresh | send |
| 287 | `get_workspace_changes_debug` | `ProcessDiagnosticsPanel-CJXR5D9D` | — | send |
| 288 | `get_workspace_changes_summary` | `useWebSocketTransport-B_zITPWP` | workspace_id, mode, generation, retry_pending, candidate_paths | send |
| 289 | `get_workspace_comparison_branches` | `repository-picker-Jrrak9Kj` | workspace_id, query | invoke |
| 290 | `get_workspace_disk_usage` | `RecentWorkspacesView-uTwt-1A8` | workspace_ids | send |
| 291 | `get_workspace_file_diff` | `useWebSocketTransport-B_zITPWP` | workspace_id, path, status, old_path, include_contents, mode, commit_sha | send |
| 292 | `get_workspace_image_diff` | `DiffSurfaceV4-CsyEUOfd` | workspace_id, document_id, path, status, old_path, mode, commit_sha | invoke |
| 293 | `get_workspace_session` | `useWebSocketTransport-B_zITPWP` | workspace_id | send |
| 294 | `get_year_in_review` | `App-CadoFbyw` | — | invoke |
| 295 | `history_page` | `launch-CI2b2JVZ` | session_id, pages | send |
| 296 | `init_and_publish_repository` | `useWebSocketTransport-B_zITPWP` | path, name, description, private, org | send |
| 297 | `init_repository_from_path` | `useWebSocketTransport-B_zITPWP` | path | send |
| 298 | `install_agency` | `AgencySettingsView-n2DIGXOo` | — | invoke |
| 299 | `list_account_orgs` | `useRepositoryOwner-Czb6Vs_O` | account_id | invoke |
| 300 | `list_activity` | `useWebSocketTransport-B_zITPWP` | — | send |
| 301 | `list_agent_extensions` | `useWebSocketTransport-B_zITPWP` | — | send |
| 302 | `list_archived_workspaces` | `useWebSocketTransport-B_zITPWP` | — | send |
| 303 | `list_available_skills` | `useWebSocketTransport-B_zITPWP` | — | send |
| 304 | `list_canvas_catalog` | `useWebSocketTransport-B_zITPWP` | force_refresh, repository_id, host_id | send |
| 305 | `list_cloud_workflow_mcp_servers` | `WorkflowDialog-07MPUlPM` | owner, repo | invoke |
| 306 | `list_cloud_workflow_runs` | `useWebSocketTransport-B_zITPWP` | workflows | send |
| 307 | `list_cloud_workflows` | `useWebSocketTransport-B_zITPWP` | — | send |
| 308 | `list_connector_plugins` | `useWebSocketTransport-B_zITPWP` | connector_account_id | send |
| 309 | `list_downloaded_models` | `useWebSocketTransport-B_zITPWP` | provider_id | send |
| 310 | `list_dream_summaries` | `useDreamingView-CCc5lfBl` | — | invoke |
| 311 | `list_event_subscriptions` | `ProjectShell-Cz4Ek_qP` | session_id | send |
| 312 | `list_extension_capability_consents` | `SessionsSettingsView-CXUZDQcI` | — | invoke |
| 313 | `list_general_chat_sessions` | `useWebSocketTransport-B_zITPWP`, `workflowNavigation-B4XR69zL` | — | send |
| 314 | `list_global_agents` | `useWebSocketTransport-B_zITPWP` | project_path | send |
| 315 | `list_global_skills` | `useWebSocketTransport-B_zITPWP` | project_paths, rediscover | send |
| 316 | `list_inbox_issues` | `App-CadoFbyw`, `PullRequestDetailView-Bat20_JB` | repos, query, quick_open, store_refresh | send |
| 317 | `list_inbox_prs` | `App-CadoFbyw`, `PullRequestDetailView-Bat20_JB` | repos, query, quick_open, store_refresh | send |
| 318 | `list_inbox_search` | `useWebSocketTransport-B_zITPWP` | repos, page, per_page, after, query, filter, sort, order, heal, my_work, store_refresh, account_id, item_type | send |
| 319 | `list_installed_mcp_companion_apps` | `HomeView-ChwOEFyF` | — | invoke |
| 320 | `list_managed_chat_sessions` | `RecentWorkspacesView-uTwt-1A8`, `useWebSocketTransport-B_zITPWP` | — | send |
| 321 | `list_managed_workspaces` | `RecentWorkspacesView-uTwt-1A8`, `useWebSocketTransport-B_zITPWP` | — | send |
| 322 | `list_mcp_config_servers` | `useWebSocketTransport-B_zITPWP` | — | send |
| 323 | `list_model_providers` | `useWebSocketTransport-B_zITPWP` | — | send |
| 324 | `list_models` | `useWebSocketTransport-B_zITPWP` | repository_id | send |
| 325 | `list_owned_session_automations` | `useWebSocketTransport-B_zITPWP` | session_id | send |
| 326 | `list_projects` | `useWebSocketTransport-B_zITPWP` | — | send |
| 327 | `list_provider_catalog` | `useWebSocketTransport-B_zITPWP` | provider_id, strategy | send |
| 328 | `list_provider_models` | `useWebSocketTransport-B_zITPWP` | provider_id | send |
| 329 | `list_remote_host_environments` | `useWebSocketTransport-B_zITPWP` | — | invoke |
| 330 | `list_remote_host_models` | `useWebSocketTransport-B_zITPWP` | host_id | send |
| 331 | `list_remote_sessions` | `run-DkIZtJt9` | account_id | send |
| 332 | `list_repositories` | `App-CadoFbyw`, `RepositorySettingsView--k1OdMnb`, `router-CRF5z5Cx` +1 | prefer_hydrated | send |
| 333 | `list_session_extensions` | `useWebSocketTransport-B_zITPWP` | session_id | send |
| 334 | `list_session_mcp_servers` | `useConversationTaskOpener-Bff7rtj7`, `useWebSocketTransport-B_zITPWP` | session_id | send |
| 335 | `list_session_models` | `useWebSocketTransport-B_zITPWP` | session_id, skip_cache | send |
| 336 | `list_software_factories` | `useWebSocketTransport-B_zITPWP` | — | send |
| 337 | `list_system_sounds` | `App-CadoFbyw` | — | invoke |
| 338 | `list_user_orgs` | `App-CadoFbyw`, `useWebSocketTransport-B_zITPWP` | — | send |
| 339 | `list_workflow_runs` | `useWebSocketTransport-B_zITPWP` | task_id, limit, offset | send |
| 340 | `list_workflow_runs_batch` | `useWebSocketTransport-B_zITPWP` | task_ids, limit, offset | send |
| 341 | `list_workflows` | `useWebSocketTransport-B_zITPWP` | — | send |
| 342 | `list_workspace_commits` | `useWebSocketTransport-B_zITPWP` | workspace_id, max_count | send |
| 343 | `list_workspace_directory` | `WorkspaceView-Chy-k-E3` | workspace_id, path | send |
| 344 | `list_workspace_file_drafts` | `useWebSocketTransport-B_zITPWP` | workspace_id | send |
| 345 | `list_workspace_file_paths` | `useWebSocketTransport-B_zITPWP`, `WorkspaceView-Chy-k-E3` | workspace_id | send |
| 346 | `list_workspaces` | `useWebSocketTransport-B_zITPWP` | cli_max_age_days | send |
| 347 | `llama_runner_status` | `useWebSocketTransport-B_zITPWP` | provider_id | send |
| 348 | `load_llama_runner` | `useWebSocketTransport-B_zITPWP` | provider_id, repo, slots, gpu, ctx_size | send |
| 349 | `load_older_session_history` | `run-DkIZtJt9` | session_id, cursor | send |
| 350 | `logout_github` | `AccountSettingsView-p_AG01Iw`, `run-DkIZtJt9`, `useWebSocketTransport-B_zITPWP` | — | send |
| 351 | `manage_custom_connector` | `run-DkIZtJt9` | connector_account_id, action | invoke |
| 352 | `mark_github_item_read` | `workspaceDraftCommand-jUIG0s9Y` | account_id, repo_full_name, number, updated_at, read_at | send |
| 353 | `mark_workflow_run_taken_over` | `useWebSocketTransport-B_zITPWP` | id | send |
| 354 | `mark_workflow_session_taken_over` | `useWebSocketTransport-B_zITPWP` | — | send |
| 355 | `markdown_review` | `useWebSocketTransport-B_zITPWP` | owner, document_id, request | invoke |
| 356 | `materialize_tool_output` | `useWebSocketTransport-B_zITPWP` | session_id, output, field | invoke |
| 357 | `mcp_app_launch` | `useWebSocketTransport-B_zITPWP` | session_id, launch_id, server_name, tool_name, definition_digest | send |
| 358 | `mcp_app_launch_settle` | `useWebSocketTransport-B_zITPWP` | session_id, launch_request_id | send |
| 359 | `mcp_app_list_entry_points` | `useWebSocketTransport-B_zITPWP` | session_id | send |
| 360 | `open_session_canvas` | `CloudComputerThumbnail-PfdR9gap`, `ExtensionCanvas-ChWfhXU5`, `run-DkIZtJt9` +1 | session_id, canvas_id, extension_id, instance_id, input | send |
| 361 | `pause_all_sessions` | `App-CadoFbyw` | — | send |
| 362 | `peek_session` | `useWebSocketTransport-B_zITPWP` | session_id | send |
| 363 | `plan_catalogue_mcp` | `useMcpCatalogPolicy-D411cqo4` | account, card_ref | invoke |
| 364 | `plugin_request` | `ExtensionsView-Bttbjh8Y`, `useWebSocketTransport-B_zITPWP` | context_id, policy_account_id, request | send |
| 365 | `poll_inbox_summary` | `SpaceView-BQC4dodj` | repos, query, filter, sort, order, my_work, account_id, item_type, platform_trigger | send |
| 366 | `preview_experiment_reset` | `run-DkIZtJt9` | — | invoke |
| 367 | `preview_experiments` | `ExperimentalSettingsView-CxmQoCzG` | ring, platform | invoke |
| 368 | `probe_workspace_changes_presence` | `useWebSocketTransport-B_zITPWP` | workspace_id, mode, generation, revision, candidate_paths | send |
| 369 | `project_inline_review_anchors` | `PullRequestDetailView-Bat20_JB`, `WorkspaceView-Chy-k-E3` | target_workspace_id, target_mode, target_document_id, target_revision_token, request_seq, comments | send |
| 370 | `provision_github_repository_on_host` | `useWebSocketTransport-B_zITPWP` | host_id, github_owner, github_repo, github_account_id, default_branch, open_session | send |
| 371 | `publish_pull_request_tour` | `useWebSocketTransport-B_zITPWP` | — | invoke |
| 372 | `publish_repository_to_github` | `useWebSocketTransport-B_zITPWP` | repository_id, name, description, private, org | send |
| 373 | `pull_workspace_branch` | `useWebSocketTransport-B_zITPWP` | workspace_id | send |
| 374 | `push_workspace_branch` | `useWebSocketTransport-B_zITPWP` | workspace_id | send |
| 375 | `read_pasted_text` | `attachment-staging-BqTZ_d2V` | path | invoke |
| 376 | `read_plan` | `useWebSocketTransport-B_zITPWP`, `WorkspaceView-Chy-k-E3` | session_id | send |
| 377 | `read_remote_resource` | `useWebSocketTransport-B_zITPWP` | session_id, channel_uri, uri | send |
| 378 | `read_workspace_file` | `useWebSocketTransport-B_zITPWP` | session_id, path | send |
| 379 | `read_workspace_file_by_path` | `BrowserPanel-D_GV3D68`, `useWebSocketTransport-B_zITPWP` | workspace_id, path | send |
| 380 | `recheck_session_policy_helper` | `useWebSocketTransport-B_zITPWP` | session_id | invoke |
| 381 | `reconnect_local_repository_checkout` | `RepositorySettingsView--k1OdMnb` | repository_id, path | send |
| 382 | `recover_workspace_file_saves` | `useWebSocketTransport-B_zITPWP` | workspace_id | send |
| 383 | `refresh_github_account_auth` | `App-CadoFbyw` | account_id | send |
| 384 | `refresh_mcp_status` | `ExtensionsView-Bttbjh8Y`, `mcpActions-JHeM3-7p`, `useConnectorCatalogSync-CmYky5ka` +1 | — | send |
| 385 | `refresh_repository` | `App-CadoFbyw` | repository_id | send |
| 386 | `refresh_repository_default_branch` | `App-CadoFbyw` | repository_id, pr_number | invoke |
| 387 | `refresh_repository_mcp_status` | `projectPluginInventoryDemand-D3kc4Pt3`, `RepositorySettingsView--k1OdMnb`, `useWebSocketTransport-B_zITPWP` | repository_id | send |
| 388 | `refresh_resource` | `useWebSocketTransport-B_zITPWP` | resource_type, owner, repo, number, account_id, workspace_id | send |
| 389 | `release_repository_commit` | `RepositoryCommitRoute-qpaTkBNb` | workspace_id | send |
| 390 | `release_session_warmup` | `useTargetSlashCommands-DXVSSa9v` | composer_id | send |
| 391 | `release_text_diff_document` | `FactoryPromptComparison-BWlmTJBO` | workspace_id | send |
| 392 | `reload_session_extensions` | `CloudComputerThumbnail-PfdR9gap`, `useWebSocketTransport-B_zITPWP` | session_id | send |
| 393 | `reload_session_mcp_servers` | `run-DkIZtJt9` | session_id | send |
| 394 | `reload_session_skills` | `run-DkIZtJt9` | session_id | send |
| 395 | `remove_account` | `router-CRF5z5Cx`, `useDefaultAccountQuota-BPD_hK2A` | account_id | send |
| 396 | `remove_inbox_widget_items` | `useWebSocketTransport-B_zITPWP` | session_id, op_id, item_ids | send |
| 397 | `remove_mcp_config_server` | `ExtensionsView-Bttbjh8Y`, `mcpActions-JHeM3-7p` | name | send |
| 398 | `remove_sub_issue` | `useWebSocketTransport-B_zITPWP` | owner, repo, number, account_id, sub_issue_id | send |
| 399 | `rename_session` | `run-DkIZtJt9`, `useWebSocketTransport-B_zITPWP` | session_id, title, source | send |
| 400 | `rename_workspace` | `useWebSocketTransport-B_zITPWP` | workspace_id, name | send |
| 401 | `rename_workspace_branch` | `WorkspaceView-Chy-k-E3` | workspace_id, name | send |
| 402 | `reopen_issue` | `useWebSocketTransport-B_zITPWP` | owner, repo, number, account_id, entity_type | send |
| 403 | `repair_workspace_diff` | `WorkspaceView-Chy-k-E3` | workspace_id | send |
| 404 | `replace_experiment_choices` | `run-DkIZtJt9` | expected, choices | invoke |
| 405 | `reprioritize_sub_issue` | `useWebSocketTransport-B_zITPWP` | owner, repo, number, account_id, sub_issue_id, before_id, after_id | send |
| 406 | `rerequest_pull_request_review` | `useWebSocketTransport-B_zITPWP` | owner, repo, number, account_id, reviewer | send |
| 407 | `rerun_failed_workflow_runs` | `useWebSocketTransport-B_zITPWP` | owner, repo, account_id, run_ids | send |
| 408 | `rerun_workflow_job` | `useWebSocketTransport-B_zITPWP` | owner, repo, account_id, job_id | send |
| 409 | `reset_repository_default_branch` | `RepositorySettingsView--k1OdMnb` | repository_id | send |
| 410 | `resize_terminal` | `remote-ahp-transport-BV2kGXI8` | session_id, channel_uri, cols, rows | send |
| 411 | `resolve_azure_cli_account` | `useAzureCliAccountSetup-DRVgwqLw` | base_url | invoke |
| 412 | `resolve_commit_reference` | `commitReferenceValidation-DGdKPEiI` | owner, repo, sha, host | invoke |
| 413 | `resolve_diff_anchor` | `useWebSocketTransport-B_zITPWP` | document_id, anchor_key, overscan | send |
| 414 | `resolve_diff_anchors` | `PullRequestDetailView-Bat20_JB` | document_id, anchor_keys, overscan | send |
| 415 | `resolve_draft_agent_model` | `composer-DIv7Hazy` | models | invoke |
| 416 | `resolve_github_reference_kind` | `useWebSocketTransport-B_zITPWP` | owner, repo, number | send |
| 417 | `resolve_mcp_catalog_policy` | `useMcpCatalogPolicy-D411cqo4`, `useOnboardingRecommendation-DWqRR9R8` | account | invoke |
| 418 | `resource_subscription_batch` | `useWebSocketTransport-B_zITPWP` | changes | send |
| 419 | `respond_to_permission` | `useWebSocketTransport-B_zITPWP` | session_id, result | send |
| 420 | `restart_session` | `useWebSocketTransport-B_zITPWP` | session_id, include_history | send |
| 421 | `restart_session_connector_mcp_server` | `useConversationTaskOpener-Bff7rtj7` | session_id, server_name | send |
| 422 | `restore_repository_origin` | `App-CadoFbyw` | repository_id | send |
| 423 | `restore_session` | `run-DkIZtJt9` | session_id | send |
| 424 | `restore_workspace` | `useWebSocketTransport-B_zITPWP` | workspace_id | send |
| 425 | `resume_remote_session` | `run-DkIZtJt9` | task_id, repo_owner, repo_name, branch, name, repository_id, account_id | send |
| 426 | `resume_remote_session_url` | `run-DkIZtJt9` | task_id, repo_owner, repo_name | send |
| 427 | `resume_session` | `useWebSocketTransport-B_zITPWP` | session_id, include_history | send |
| 428 | `retry_local_remote_access` | `run-DkIZtJt9` | — | send |
| 429 | `retry_mcp_servers` | `run-DkIZtJt9` | — | send |
| 430 | `retry_platform_mutation` | `useWebSocketTransport-B_zITPWP` | mutation_id | send |
| 431 | `retry_session_managed_plugins` | `useWebSocketTransport-B_zITPWP` | session_id | invoke |
| 432 | `retry_workspace_init` | `renderOpenInMenuPopupSection-DJfA759E`, `run-DkIZtJt9`, `useWebSocketTransport-B_zITPWP` +1 | workspace_id | send |
| 433 | `revoke_extension_capability_consent` | `SessionsSettingsView-CXUZDQcI` | extension_id, installation_key | invoke |
| 434 | `run_cloud_workflow_now` | `useWebSocketTransport-B_zITPWP` | workflow_id, owner, repo, event | send |
| 435 | `run_workflow_now` | `useWebSocketTransport-B_zITPWP` | id | send |
| 436 | `run_workspace_script` | `useWebSocketTransport-B_zITPWP` | workspace_id, script_name | send |
| 437 | `run_workspace_setup` | `WorkspaceView-Chy-k-E3` | workspace_id | send |
| 438 | `save_dropped_file` | `attachment-staging-BqTZ_d2V` | data, file_name, workspace_id | invoke |
| 439 | `save_inline_review_comment` | `useWebSocketTransport-B_zITPWP` | comment | send |
| 440 | `save_inline_review_reply` | `useWebSocketTransport-B_zITPWP` | reply | send |
| 441 | `save_pasted_text` | `attachment-staging-BqTZ_d2V` | text, workspace_id | invoke |
| 442 | `save_proxy_credential` | `NetworkSettingsView-BAj3hZVe` | — | invoke |
| 443 | `search_customize_catalog` | `customizeRegistryRuntimeProvider-C_h92oSr` | query, category | invoke |
| 444 | `search_diff_document` | `useWebSocketTransport-B_zITPWP` | document_id, query, case_sensitive | send |
| 445 | `search_github_repos` | `RepoPicker-CM_PD66F` | query, account_id, owner | send |
| 446 | `search_repo_items` | `mode-anchor-AKxFoJr1` | repo_full_name, hash_mentions, store_refresh | send |
| 447 | `search_repository_branches` | `repository-picker-Jrrak9Kj`, `RepositoryBranchPicker-B_CKqgBi`, `RepositoryReadme-DvlXb3kR` | repository_id, query | invoke |
| 448 | `search_top_repos` | `App-CadoFbyw`, `RepoPicker-CM_PD66F`, `router-CRF5z5Cx` | query | send |
| 449 | `search_users` | `App-CadoFbyw`, `useWebSocketTransport-B_zITPWP` | account_id, query, include_organizations, org, owner, repo | send |
| 450 | `select_office_account` | `run-DkIZtJt9` | account_id, expected_generation, expected_backend_instance_id | send |
| 451 | `select_session_agent` | `composer-DIv7Hazy` | session_id, name | send |
| 452 | `send_background_task_message` | `useWebSocketTransport-B_zITPWP` | session_id, task_id, message | send |
| 453 | `send_terminal_input` | `remote-ahp-transport-BV2kGXI8`, `useConversationTaskOpener-Bff7rtj7` | session_id, channel_uri, data | send |
| 454 | `set_agent_extension_enabled` | `useWebSocketTransport-B_zITPWP` | extension_id, enabled | send |
| 455 | `set_agent_merge` | `floatingConversationButtonStyles-bFVsNcmg` | workspace_id, enabled, sandbox | invoke |
| 456 | `set_agent_merge_network_restriction` | `floatingConversationButtonStyles-bFVsNcmg` | workspace_id, enabled | invoke |
| 457 | `set_app_activity` | `useWebSocketTransport-B_zITPWP` | — | send |
| 458 | `set_assisted_approval_instructions` | `SessionsSettingsView-CXUZDQcI` | instructions, origin, revision | invoke |
| 459 | `set_close_issue_references` | `useWebSocketTransport-B_zITPWP` | owner, repo, account_id, action, issue_id, pull_request_ids, entity_type | send |
| 460 | `set_coauthor_enabled` | `SessionsSettingsView-CXUZDQcI` | enabled | send |
| 461 | `set_default_github_account` | `AccountSettingsView-p_AG01Iw`, `run-DkIZtJt9` | account_id | send |
| 462 | `set_easter_eggs_enabled` | `App-CadoFbyw` | enabled | send |
| 463 | `set_event_subscription_enabled` | `run-DkIZtJt9` | session_id, subscription_id, enabled | send |
| 464 | `set_extension_capability_consent_unattended` | `SessionsSettingsView-CXUZDQcI` | extension_id, installation_key, granted_at, unattended | invoke |
| 465 | `set_image_generation_watermark` | `SessionsSettingsView-CXUZDQcI` | watermark | send |
| 466 | `set_inbox_widget_items_checked` | `useWebSocketTransport-B_zITPWP` | session_id, op_id, checked | send |
| 467 | `set_inline_review_comment_status` | `useWebSocketTransport-B_zITPWP` | comment_id, status | send |
| 468 | `set_issue_dependency` | `useWebSocketTransport-B_zITPWP` | action, relation, owner, repo, number, account_id, id, target_owner, target_repo, target_number, target_id | send |
| 469 | `set_issue_milestone` | `useWebSocketTransport-B_zITPWP` | owner, repo, number, account_id, milestone | send |
| 470 | `set_issue_type` | `useWebSocketTransport-B_zITPWP` | owner, repo, number, account_id, issue_type | send |
| 471 | `set_keep_awake` | `useWebSocketTransport-B_zITPWP` | enabled, grace_period_minutes, include_agent_merge | send |
| 472 | `set_provider_pr_completion_preferences` | `WorkspaceView-Chy-k-E3` | workspace_id, target, generation, selected | send |
| 473 | `set_pull_request_reviewers` | `useWebSocketTransport-B_zITPWP` | owner, repo, number, account_id, reviewers | send |
| 474 | `set_repository_copilot_account` | `RepositorySettingsView--k1OdMnb` | repository_id, account_id | send |
| 475 | `set_repository_github_account` | `RepositorySettingsView--k1OdMnb`, `run-DkIZtJt9` | repository_id, account_id | send |
| 476 | `set_repository_mcp_server_enabled` | `RepositorySettingsView--k1OdMnb` | repository_id, name, enabled | send |
| 477 | `set_repository_sandbox_enabled` | `RepositorySettingsView--k1OdMnb` | repository_id, enabled | send |
| 478 | `set_repository_sandbox_policy` | `RepositorySettingsView--k1OdMnb` | repository_id, policy | send |
| 479 | `set_repository_sidebar_visibility` | `RepositorySettingsView--k1OdMnb`, `run-DkIZtJt9` | repository_id, show_in_sidebar | send |
| 480 | `set_repository_starred` | `RepositoryHeader-HvdQFXY4` | starred | invoke |
| 481 | `set_repository_subscription` | `RepositoryHeader-HvdQFXY4` | subscription | invoke |
| 482 | `set_repository_wait_for_checkout_on_new_sessions` | `RepositorySettingsView--k1OdMnb` | repository_id, enabled | send |
| 483 | `set_session_mode` | `composer-DIv7Hazy`, `useWebSocketTransport-B_zITPWP` | session_id, mode | send |
| 484 | `set_session_read_state` | `useWebSocketTransport-B_zITPWP` | session_id, is_read | send |
| 485 | `set_session_read_visibility` | `useWebSocketTransport-B_zITPWP` | session_ids | send |
| 486 | `set_session_remote_control` | `run-DkIZtJt9`, `WorkspaceView-Chy-k-E3` | session_id, enabled | send |
| 487 | `set_session_sandbox_temporarily_disabled` | `StartupPermissionPrompt-B3VSX06M` | session_id, disabled, permission_request_id, direct_user_interaction | invoke |
| 488 | `set_skill_disabled` | `useWebSocketTransport-B_zITPWP` | name, disabled | send |
| 489 | `set_streamer_mode_preference` | `settingsSections-BTvW3YLw` | enabled | invoke |
| 490 | `set_viewed_sessions` | `useWebSocketTransport-B_zITPWP` | session_ids | send |
| 491 | `set_workspace_comparison_base` | `workspace-DSZiS3dp` | workspace_id, comparison_base_ref | invoke |
| 492 | `set_workspace_parent_link` | `useWebSocketTransport-B_zITPWP` | child_workspace_id, parent_workspace_id | send |
| 493 | `share_diagnostics_gist` | `healthCheckView-DdKQYo6V`, `run-DkIZtJt9` | diagnostics_text, description, file_name, include_app_logs | invoke |
| 494 | `skill_import` | `ExtensionsView-Bttbjh8Y` | action | invoke |
| 495 | `stage_project_repository_selection` | `useConversationTaskOpener-Bff7rtj7` | setup_id, selection_handle | invoke |
| 496 | `start_cloud_workspace_session` | `useWebSocketTransport-B_zITPWP` | workspace_id, kickoff_prompt, kickoff_mode, kickoff_model, kickoff_provider_id, kickoff_reasoning_effort, kickoff_context_tier, kickoff_attachments, kickoff_agent, kickoff_agent_scope | send |
| 497 | `start_fleet` | `composer-DIv7Hazy`, `useWebSocketTransport-B_zITPWP` | session_id, prompt | send |
| 498 | `start_local_remote_access` | `run-DkIZtJt9` | — | send |
| 499 | `start_project_repository_registration` | `useConversationTaskOpener-Bff7rtj7` | setup_id, submission_id, staged_ids | invoke |
| 500 | `start_workspace_file_draft_resolution` | `useWebSocketTransport-B_zITPWP` | workspace_id, session_id | send |
| 501 | `stop_llama_runner` | `useWebSocketTransport-B_zITPWP` | provider_id, repo | send |
| 502 | `stop_local_remote_access` | `run-DkIZtJt9` | — | send |
| 503 | `stop_workspace_script` | `useWebSocketTransport-B_zITPWP` | workspace_id, script | send |
| 504 | `submit_session_warmup` | `App-CadoFbyw`, `useWebSocketTransport-B_zITPWP` | composer_id, generation_id, client_prompt_committed_at_ms, prompt, attachments, config | send |
| 505 | `subscribe_changeset_channel` | `useWebSocketTransport-B_zITPWP` | session_id, channel_uri | send |
| 506 | `subscribe_repository_mcp_status` | `projectPluginInventoryDemand-D3kc4Pt3` | repository_id | send |
| 507 | `subscribe_workspace_changes` | `useWebSocketTransport-B_zITPWP` | workspace_id, mode | send |
| 508 | `subscribe_workspace_changes_summary` | `useWebSocketTransport-B_zITPWP` | workspace_id, mode, generation, candidate_paths | send |
| 509 | `summarize_activity` | `useConversationTaskOpener-Bff7rtj7` | session_id, text, title | invoke |
| 510 | `sync_pr_workspace` | `useWebSocketTransport-B_zITPWP` | workspace_id, mode | send |
| 511 | `terminal_output_result` | `useWebSocketTransport-B_zITPWP` | session_id | send |
| 512 | `test_model_provider` | `useWebSocketTransport-B_zITPWP` | provider_id | send |
| 513 | `track_telemetry` | `useWebSocketTransport-B_zITPWP` | event | send |
| 514 | `trigger_repository_code_search_index` | `useWebSocketTransport-B_zITPWP` | repository_id | invoke |
| 515 | `trust_repository_mcp_folder` | `RepositorySettingsView--k1OdMnb` | repository_id | send |
| 516 | `unlock_private_preview` | `App-CadoFbyw` | phrase | invoke |
| 517 | `unsubscribe_repository_mcp_status` | `projectPluginInventoryDemand-D3kc4Pt3` | repository_id | send |
| 518 | `unsubscribe_workspace_changes` | `useWebSocketTransport-B_zITPWP` | workspace_id, mode | send |
| 519 | `unsubscribe_workspace_changes_summary` | `useWebSocketTransport-B_zITPWP` | workspace_id, mode, generation | send |
| 520 | `unwatch_artifact_directory` | `useWebSocketTransport-B_zITPWP` | watch_id | send |
| 521 | `unwatch_plan` | `WorkspaceView-Chy-k-E3` | session_id | send |
| 522 | `update_agent_merge_network_hosts` | `floatingConversationButtonStyles-bFVsNcmg` | workspace_id, action | invoke |
| 523 | `update_cloud_workflow` | `useWebSocketTransport-B_zITPWP`, `WorkflowGalleryRoute-ChdWe_7F` | repository_id, id, owner, repo, disabled | send |
| 524 | `update_instructions` | `useWebSocketTransport-B_zITPWP` | writer_id, sequence, instructions | send |
| 525 | `update_issue_body` | `useWebSocketTransport-B_zITPWP` | owner, repo, number, account_id, body, expected_body | send |
| 526 | `update_issue_comment` | `useWebSocketTransport-B_zITPWP` | owner, repo, number, account_id, comment_id, body, expected_body, entity_type | send |
| 527 | `update_issue_title` | `useWebSocketTransport-B_zITPWP` | owner, repo, number, account_id, title, expected_title | send |
| 528 | `update_mcp_config_server` | `useMcpCatalogPolicy-D411cqo4` | old_name, name, config | send |
| 529 | `update_plan` | `WorkspaceView-Chy-k-E3` | session_id, content | send |
| 530 | `update_pull_request_body` | `useWebSocketTransport-B_zITPWP` | owner, repo, number, account_id, body, expected_body | send |
| 531 | `update_pull_request_branch` | `useWebSocketTransport-B_zITPWP` | workspace_id | send |
| 532 | `update_pull_request_branch_by_ref` | `useWebSocketTransport-B_zITPWP` | owner, repo, number, account_id | send |
| 533 | `update_pull_request_review` | `useWebSocketTransport-B_zITPWP` | owner, repo, number, account_id, review_id, body | send |
| 534 | `update_pull_request_review_comment` | `useWebSocketTransport-B_zITPWP` | owner, repo, number, account_id, comment_id, body, expected_body, thread_node_id, thread_resolved | send |
| 535 | `update_pull_request_title` | `useWebSocketTransport-B_zITPWP` | owner, repo, number, account_id, title, expected_title | send |
| 536 | `update_repository_reusable_worktree_settings` | `RepositorySettingsView--k1OdMnb` | repository_id, enabled, max_count, expiry_days, copy_on_write_enabled | send |
| 537 | `update_repository_settings` | `RepositorySettingsView--k1OdMnb`, `useWebSocketTransport-B_zITPWP` | repository_id, scripts_json, server_ready_pattern, auto_open_in_browser, auto_issue_session, remote_control, instructions | send |
| 538 | `update_storage_location` | `App-CadoFbyw`, `router-CRF5z5Cx`, `useWebSocketTransport-B_zITPWP` | path | send |
| 539 | `update_workflow` | `useWebSocketTransport-B_zITPWP` | — | send |
| 540 | `update_worktree_location` | `SessionsSettingsView-CXUZDQcI` | path_template | send |
| 541 | `upload_github_attachment` | `useWebSocketTransport-B_zITPWP` | owner, repo, account_id, name, content_type | send |
| 542 | `upsert_model_provider` | `useWebSocketTransport-B_zITPWP` | provider, secret | send |
| 543 | `upsert_provider_model` | `useWebSocketTransport-B_zITPWP` | model | send |
| 544 | `watch_artifact_directory` | `useWebSocketTransport-B_zITPWP` | watch_id, request, directories | send |
| 545 | `watch_plan` | `WorkspaceView-Chy-k-E3` | session_id | send |
| 546 | `write_binary_file` | `autogrow-height-C4GuVzLx`, `mcpAppStartFailureAnnouncer-hOjuB4CJ`, `mermaidThemePalette-Bf_NnRne` +1 | path, bytes_base64 | invoke |

## 7. `shared/src/commands.ts` 常量核对（已闭环）

首次比对时（`shared/src/commands.ts` 585 条）有 148 条原版命令缺失（98 invoke、50 send），清单已写入
`docs/subsystems/30-command-surface.md` 第 5 节并通报 redo-04。redo-04 已（board #356）把 148 条全部补进
`shared/src/commands.ts`，现共 **733 条**命令常量；复核本清单 546 条命令，缺口 **0**。
`shared/src/commands.ts` 同时保留若干重建兼容别名（如 `sessions_list` 等），原版 snake_case 为主命名。

## 8. 还原边界

- 本清单只统计通过 transport 的 `$`/`T_` 直接发出的命令；个别通过其他分块包装函数间接发送的命令，其字面量位于包装函数所在分块，同样被捕获。
- 原版后端是 Tauri 宿主内的本地服务，含文件系统/GitHub API/进程管理等重能力；重建后端（v3）用 SQLite + 真实 GitHub REST + 真实 LLM API 实现核心子集，其余命令为重建兼容别名或未实现（见第 10 节）。
- 事件字段仅记录消费者实际读取的键；未在 bundle 中出现响应类型定义的命令按“通用 ack / 事件回包”处理。

## 9. 服务端推送事件（bundle 分发器实测，119 个）

来源：`useWebSocketTransport-B_zITPWP.js` 中处理服务端帧的 `switch(e.type)` 分支（从 `case \`session_read_states\`` 起约 120 KB 区间提取）。

**会话/模型/传输**：`session_read_states`、`session_read_state_set`、`session_mcp_readiness_waiting`、`session_message_sent`、
`session_message_delivery_unknown`、`project_identity_icon_assigned`、`session_title_updated`、`session_metadata_updated`、
`session_rename_error`、`session_todos_result`、`my_copilot_profile_result`、`my_copilot_profile_changed`、`my_copilot_priorities_result`、
`my_copilot_priorities_changed`、`my_copilot_scheduled_tasks_result`、`my_copilot_scheduled_tasks_changed`、
`session_automation_mutation_result`、`session_liveness_result`、`session_working_directory_changed`、`session_local_access_updated`、
`local_remote_access_updated`、`local_remote_access_stopped`、`session_remote_control_updated`、`session_usage_updated`、
`agent_merge_usage_updated`、`session_managed_model_options`、`session_state_result`、`session_remote_availability_changed`、
`session_mode_result`、`session_permission_mode_changed`、`session_permission_projection`、`session_sandbox_status_changed`、
`session_mode_changed`、`session_provider_swap_started`、`session_provider_swap_completed`、`session_extensibility_refresh_failed`、
`session_extensibility_result`、`session_extensibility_error`、`error`、`unauthorized`、`service_unavailable`。

**仓库/工作区**：`repository_created`、`repository_create_failed`、`repository_create_progress`、`repository_clone_started`、
`repository_requires_init`、`user_orgs_list`、`repository_list`、`repository_deleted`、`remote_repository_delete_confirmation_required`、
`repository_updated`、`repository_origin_restored`、`repository_origin_updated`、`repository_reusable_worktree_settings`、
`repository_reusable_worktree_action_result`、`repository_checkout_membership_changed`、`repository_renamed`、
`repository_detected_default_branch`、`repository_code_search_index_status`、`repo_config_error`、`instructions`、`instructions_updated`、
`instructions_discovered`、`instructions_discovery_failed`、`storage_location`、`worktree_location_update_failed`、`workspace_action_result`、
`workspace_create_accepted`、`workspace_created`、`cli_session_visibility_changed`、`workspace_list`、`archived_workspaces_list`、
`archived_workspaces_list_failed`、`managed_workspaces_list`、`workspace_commits_loading`、`workspace_commits_list`、`session_opened`、
`session_peeked`、`remote_workspace_delete_confirmation_required`、`workspace_deleted`、`workspace_archived`、`work_preserved`、
`work_restored`、`empty_workspaces_deleted`、`workspace_restored`、`workspaces_changed`、`auto_clean_pending`、`workspace_changed`、
`workspace_detail`、`workspace_init_progress`、`workspace_clone_progress`、`workspace_activity_updated`、`workspace_disk_usage`、
`deletion_storage_estimate`、`read_workspace_text_file_result`、`write_workspace_text_file_result`、`disk_space_pressure`、
`quota_snapshot_updated`、`session_context_info`、`session_insights`。

**账户/GitHub 认证**：`microsoft_services_consent_required`、`microsoft_services_consent_closed`、`account_login_progress`、
`account_login_succeeded`、`account_login_failed`、`github_auth_success`、`github_auth_check_passed`、`default_model_reset`、
`github_auth_info_updated`、`github_staff_info_updated`、`github_auth_issue`、`github_auth_required`、`github_auth_error`、
`github_account_auth_error`、`github_account_auth_refreshed`、`github_logout_success`、`account_profile_updated`、`accounts_list`、
`accounts_changed` 等。

其他主分发器事件（不在上述 switch 中，由独立处理器消费）：`session_event`、`session_history`、`session_history_preview`、
`session_history_progress`、`session_history_deferred`、`session_history_backfill_complete`、`session_history_chunk`、`session_history_part`、
`session_history_retired`、`session_created`、`session_deleted`、`session_resumed`、`session_resume_cancelled`、`session_resume_failed`、
`session_sync_warning`、`workspace_list`、`models_list`、`model_providers_list`、`provider_models_list`、`provider_test_result`、
`provider_catalog_result`、`general_chat_sessions_list`、`general_chat_sessions_changed`、`canvas_catalog`、`diff_document_manifest`、
`diff_document_rows`、`error_with_policy_helper`、`github_api_error`。

## 10. v3 后端注册核对（T28，2026-12-29）

- `shared/src/commands.ts`：733 条命令常量（原版 546 + 重建/历史别名）。以 tsx 加载 `backend/src/commands/*.ts`（26 个模块）
  实际注册 **474** 条唯一命令；其中落在 733 条常量内 195 条，未注册 538 条；另有 279 条重建自定义别名不在常量表（`sessions.*`、
  `workspaces.*`、`pulls_*`、`repos_*`、`mywork_list` 等，`docs/RUNTIME-SPEC.md` 使用）。
- 本任务补齐：`core.ts` 新增 `get_websocket_info` → `{ port, token, renderer_token }`；`index.ts` 的 `CommandDeps` 增加 `port`/`token`。
- 未注册的 538 条原版命令按领域归类：
  - 会话高级能力：`ask_session_question`、`edit_session_message`、`restart_session`、`get_session_queue`、`update_session_queue_item`、
    `session_history`、`load_older_session_history`、`peek_session`、`probe_session_liveness`、`set_session_mode`、`set_session_model` 等；
  - 桌面宿主/进程/文件：`get_default_shell`、`get_shell_environment`、`reveal_main_window`、`get_app_window_activity`、`drain_pending_deep_links`、
    `read_remote_resource`、`get_log_files` 的部分同义命令等；
  - 本地模型 llama runner：`llama_runner_status`、`load_llama_runner`、`stop_llama_runner`、`download_local_model`、`browse_local_model_catalog` 等；
  - 扩展画布 webview 租约：`app_extension_*`、`*_extension_canvas_webview`（约 45 条）；
  - 云工作流/软件工厂/自动化/takeoff 扩展命令：`dynamic_workflow_*`、`mission_control_*`、`takeoff_*`、`run_session_automation` 等；
  - 远端主机/SSH/WSL/沙箱：`remote_host_*`、`register_ssh_remote_host`、`register_wsl_remote_host`、`mission_control_*` 等；
  - 协作/社交空间/artifact/plan：`artifact_*`、`get_space_*`、`watch_plan`、`update_plan`、`read_plan` 等；
  - 其余为重建范围外的桌面专属命令（渲染器崩溃上报、Windows 任务栏、office 账户、实验开关快照等）。
- 关键响应/事件形状（原版消费者实测）：

| 命令 | 原版回包 |
|---|---|
| `get_session_read_states`（send + request_id） | 事件 `session_read_states { request_id, states[] }`；消费者 `k5e(request_id, states)` 遍历设置 `E5e` |
| `set_session_read_state`（send + request_id） | 事件 `session_read_state_set { session_id, request_id, error? }`；消费者 `A5e(session_id, request_id, error)` |
| `list_models`（send + request_id） | 事件 `models_list { request_id, models, copilot_models_unavailable, auto_tiers, provider_models_incomplete }` |
| `get_websocket_info`（invoke） | `{ port, token, renderer_token }` |
| `session_created` / `session_resumed` | 会话生命周期事件；`session_resumed` 可带 `request_id` 与上次超时状态 |
| `session_event` | 实时事件 `history_request_id === undefined`；内层 `event.type` 为点分名，`ephemeral` 事件不落历史 |

- 重建现状：`commands/sessions.ts`（T12）初始实现返回 invoke `{ states }`、`set_session_read_state` 回包缺 `request_id`、元数据用
  `session_renamed`/`session_updated`；已转交 T12，其在分支 `feat/t12-s08-chats`（commit `5e61cd3`，PR #36）修正为原版
  `session_read_states` / `session_read_state_set` / `session_title_updated` / `session_metadata_updated` /
  `session_working_directory_changed` / `session_rename_error` 事件（保留 invoke data 兼容）。详见
  `docs/subsystems/30-command-surface.md` §5.3。
