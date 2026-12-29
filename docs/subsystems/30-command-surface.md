# 子系统 30 · 后端原版核心命令面（`backend/src/commands/core.ts`）

> 调研文档：[../research/30-command-surface.md](../research/30-command-surface.md)（546 个原版 WS 命令的完整清单与抽取方法）。

## 1. 职责

`backend/src/commands/core.ts` 只注册**启动必需且未被其他领域命令模块覆盖**的原版命令：

- 连通性/版本探针（`ping`、`version`、`get_server_info`）；
- 模型目录与模型提供者管理（`list_models`、`list_model_providers`、`list_provider_models`、`list_session_models`、`upsert_model_provider`、`delete_model_provider`、`upsert_provider_model`、`delete_provider_model`、`test_model_provider`、`list_provider_catalog`）。

以下命令由其他成员模块负责，本模块**不重复注册**（运行时已核对 `backend/src/commands/` 现有文件）：

| 领域 | 命令 | 归属模块 |
|---|---|---|
| 应用状态 | `bootstrap_app_state`、`get_app_state`、`set_app_state_value*` | `commands/app.ts`（redo-29） |
| 账户/认证 | `list_accounts`、`account_start_login`、`cancel_github_auth`、`refresh_github_account_auth`、`logout_github`、`remove_account`、`set_default_github_account`、`get_github_account_auth_statuses`、`get_account_quota`、`list_account_orgs`、`resolve_azure_cli_account`、`get_storage_location`、`update_storage_location` 等 | `commands/accounts.ts`（redo-07） |
| 会话 | `sessions.*` / `session_*` | `commands/sessions.ts`（redo-08） |
| 设置 | `settings.*` | `commands/settings.ts`（redo-06） |
| 工作区 / 仓库 / PR / Issue / 扩展 / 工作流 / 通知 / 终端 / 语音 / 浏览器 / 画布 / 空间 / 诊断 / 标志 | 各自领域 | 对应 `commands/<domain>.ts` |

## 2. 注册命令契约

`registerCommands(registry, { db, broadcast })`，使用 `registry.register(type, (params, ctx) => data)`；错误抛 `CommandError`（`code` 为 `bad_request` / `not_found`）。

| 命令 | 请求参数 | 返回值 `data` | 事件 | 错误 |
|---|---|---|---|---|
| `ping` | — | `{ pong: true, ts, instance_id }` | — | — |
| `version` | — | `{ name, version, protocol_version, node, started_at }` | — | — |
| `get_server_info` | — | `{ instance_id, name, version, protocol_version, started_at, methods[] }` | — | — |
| `list_models` | `repository_id?`, `request_id?` | `{ models[], copilot_models_unavailable:false, auto_tiers:null, provider_models_incomplete:false }` | 带 `request_id` 时向请求方发 `models_list{type, request_id, ...data}` | — |
| `list_model_providers` | `request_id?` | `{ providers[] }` | `model_providers_list{type, request_id, providers}` | — |
| `list_provider_models` | `provider_id?`, `request_id?` | `{ models[] }`（ProviderModelRecord） | `provider_models_list{type, request_id, models}` | — |
| `list_session_models` | `session_id`（必填）, `request_id?` | `{ session_id, models[], quota_snapshots:[], auto_tiers:null, auto_tiers_error:null, copilot_models_unavailable:false }` | `session_models_list{type, request_id, ...data}` | `bad_request` |
| `upsert_model_provider` | `provider{id,name?,kind?,base_url?,enabled?}`（或 `provider` 字符串 + 顶层字段）, `secret?` | `{ provider }` | 广播 `model_provider_upserted{provider}` | `bad_request` |
| `delete_model_provider` | `provider_id` | `{ deleted:true, provider_id }`（连带删除该 provider 的模型） | 广播 `model_provider_deleted{provider_id}` | `bad_request` / `not_found` |
| `upsert_provider_model` | `model{id,provider_id,name?,description?,context_window?,max_output_tokens?}`（或顶层字段） | `{ model }` | 广播 `provider_model_upserted{model}` | `bad_request` / `not_found`（provider 不存在） |
| `delete_provider_model` | `model_id` | `{ deleted:true, model_id }` | 广播 `provider_model_deleted{model_id}` | `bad_request` / `not_found` |
| `test_model_provider` | `provider_id`, `request_id?` | `{ provider_id, ok, status:'ok'\|'disabled', message, latency_ms }` | `provider_test_result{type, request_id, ...data}` | `bad_request` / `not_found` |
| `list_provider_catalog` | `provider_id?`, `request_id?` | `{ models[], provider_id: string\|null }` | `provider_catalog_result{type, request_id, ...data}` | — |

说明：

- `invoke` 响应由 server 统一发 `{request_id, data}`；同时为兼容原版“send + 事件回包”模式，带 `request_id` 发送的调用还会经 `ctx.send` 收到同名事件（`models_list` 等）。无 `request_id` 时不发事件，避免重复广播。
- 状态变更类命令（upsert/delete）用 `broadcast` 通知所有连接。
- `models[]` 条目字段：`id, name, vendor, provider, provider_id?, family?, description, model_picker_enabled, supported_endpoints, capabilities{supports{tool_calls,vision,parallel_tool_calls?},limits{max_context_window_tokens,max_output_tokens}}, policy{state:'enabled'}, billing{multiplier}, icon`。内置模型 id 取自 bundle 中出现的模型标识（`gpt-5.6-sol`、`gpt-5.6-sol-fast`、`gpt-5.6-luna`、`gpt-5.6-terra`、`gpt-5.5`、`gpt-5.4`、`gpt-5.3-codex`、`gpt-5`、`gpt-5-mini`、`claude-opus-4.6`/`-fast`/`-1m`、`claude-opus-4.7`、`claude-opus-4.8`、`claude-opus-5`、`claude-sonnet-4.6`、`gemini-3.5-flash`、`gemini-3.6-flash`、`gemini-4-neon`），默认模型与 `backend/src/engine/index.ts` 的 `DEFAULT_AGENT_MODEL = 'gpt-5.6-sol'` 一致。

## 3. 持久化（`kv` 表）

| kv key | 值 | 说明 |
|---|---|---|
| `core:instance_id` | string（UUID） | 服务实例 id，首次访问生成并持久化，重启保持不变 |
| `core:model_providers` | `ModelProviderRecord[]` | 首次访问种入 `copilot` provider（`GitHub Copilot`，`kind:'copilot'`） |
| `core:provider_models` | `ProviderModelRecord[]` | 首次访问种入 `llama3.3-70b`（provider `copilot`） |

`has_secret` 只记录是否配置了密钥（布尔），不持久化明文 secret。

## 4. 与其他子系统集成

- `backend/src/engine/index.ts` 的 `AGENT_MODELS` 与 `list_models` 输出的 OpenAI/Anthropic 模型 id 对齐，便于 `sessions.models` 与 `list_models` 返回一致模型。
- `list_models` 事件名与字段对齐原版 `models_list`（`useWebSocketTransport-B_zITPWP.js` 中 `k6t(t.models,t.copilot_models_unavailable,t.request_id,t.auto_tiers,t.provider_models_incomplete)`），前端 renderer 的 model store 可直接消费。
- `ping`/`version`/`get_server_info` 为重建服务的诊断扩展：原版 bundle 中不存在同名 WS 命令（原版版本信息走 `get_app_state`/`get_healthcheck`），保留用于健康探针与 `scripts/smoke-*.mjs` 冒烟。

## 5. `shared/src/commands.ts` 命令常量核对（已闭环）

首次比对（`shared/src/commands.ts` 585 条）发现本清单 148 条命令缺失（98 invoke + 50 send），已通报 redo-04。
redo-04 已把 148 条全部补入，现 `shared/src/commands.ts` 共 733 条命令常量；复核本清单 546 条命令，缺口为 0。
当时缺口记录保留如下：

以当前 `shared/src/commands.ts`（585 条）比对，以下 148 条原版命令缺失（其中 98 条 invoke）：

- invoke（98）：`acknowledge_renderer_crash_incident`、`app_extension_acknowledge_canvas_attention`、`app_extension_describe_provider`、`app_extension_inspect`、`app_extension_open_pr_session`、`app_extension_open_pr_url_session`、`app_extension_override_projection_polling`、`app_extension_repository_create_from`、`app_extension_resolve_pr_session_url`、`attach_project_repository_sources`、`automation_grouping`、`change_github_user_status`、`check_gh_cli`、`check_mcp_reauth`、`commit_github_owner_readme`、`connect_connector`、`continue_in_project`、`delete_proxy_credential`、`disconnect_connector`、`dismiss_renderer_crash_incident`、`ensure_directory`、`export_diagnostics_zip`、`get_agency_info`、`get_app_logs`、`get_app_state`、`get_assisted_approval_instructions`、`get_canvas_extension_policy`、`get_cloud_workflow_configuration`、`get_customize_picks`、`get_default_shell`、`get_dream_memory_mutations`、`get_github_account_auth_statuses`、`get_github_owner`、`get_github_owner_people`、`get_github_owner_readme`、`get_github_owner_repositories`、`get_healthcheck`、`get_inbox_custom_fields`、`get_inbox_projects`、`get_log_files`、`get_managed_policies`、`get_proxy_credential`、`get_pull_request_body`、`get_renderer_crash_incident`、`get_renderer_crash_investigation_prompt`、`get_repository_code`、`get_repository_commit`、`get_repository_commit_metadata`、`get_repository_commits`、`get_repository_file_paths`、`get_repository_github_url`、`get_repository_metadata`、`get_repository_visibility`、`get_session_preflight`、`get_shell_environment`、`get_space_contribution_activity`、`get_space_contributions`、`get_space_deployments`、`get_space_filter_suggestions`、`get_space_github_trending`、`get_space_merge_queue`、`get_space_repository_timeline`、`get_space_security_alerts`、`get_space_workflow_runs`、`get_year_in_review`、`install_agency`、`list_account_orgs`、`list_cloud_workflow_mcp_servers`、`list_dream_summaries`、`list_extension_capability_consents`、`list_installed_mcp_companion_apps`、`list_system_sounds`、`manage_custom_connector`、`plan_catalogue_mcp`、`preview_experiment_reset`、`preview_experiments`、`read_pasted_text`、`refresh_repository_default_branch`、`replace_experiment_choices`、`resolve_azure_cli_account`、`resolve_commit_reference`、`resolve_draft_agent_model`、`resolve_mcp_catalog_policy`、`revoke_extension_capability_consent`、`save_proxy_credential`、`search_customize_catalog`、`search_repository_branches`、`set_assisted_approval_instructions`、`set_extension_capability_consent_unattended`、`set_repository_starred`、`set_repository_subscription`、`set_streamer_mode_preference`、`share_diagnostics_gist`、`skill_import`、`stage_project_repository_selection`、`start_project_repository_registration`、`unlock_private_preview`、`write_binary_file`

- send（50）：`add_mcp_config_server`、`app_interactive`、`check_github_auth`、`clear_github_network_debug`、`clear_platform_cache_debug`、`enable_mcp_config_servers`、`ensure_session_warmup`、`fetch_github_reference_previews`、`get_database_version_debug`、`get_factory_automation_proposal`、`get_factory_automation_proposals`、`get_github_network_debug`、`get_repo_mentionables`、`get_repository_detected_default_branch`、`get_resource_subscription_debug`、`get_session_channel_debug`、`get_workspace_changes_debug`、`history_page`、`list_remote_sessions`、`pause_all_sessions`、`reconnect_local_repository_checkout`、`refresh_repository`、`release_session_warmup`、`remove_account`、`remove_mcp_config_server`、`reset_repository_default_branch`、`resolve_diff_anchors`、`resume_remote_session`、`resume_remote_session_url`、`retry_local_remote_access`、`retry_mcp_servers`、`select_office_account`、`set_coauthor_enabled`、`set_default_github_account`、`set_easter_eggs_enabled`、`set_image_generation_watermark`、`set_repository_copilot_account`、`set_repository_github_account`、`set_repository_mcp_server_enabled`、`set_repository_sandbox_enabled`、`set_repository_sandbox_policy`、`set_repository_sidebar_visibility`、`set_repository_wait_for_checkout_on_new_sessions`、`start_local_remote_access`、`stop_local_remote_access`、`subscribe_repository_mcp_status`、`trust_repository_mcp_folder`、`unsubscribe_repository_mcp_status`、`update_mcp_config_server`、`update_worktree_location`

## 6. 验证

- `npx tsc --noEmit -p backend`：`backend/src/commands/core.ts` 0 错误（同次运行仅 `repositories.ts` 由其他成员写入中的语法错误）。
- 内存 SQLite 冒烟（`tsx`）：`ping` / `version` / `get_server_info` / `list_models`（20 条模型并发送 `models_list` 事件）/ `list_model_providers` / `upsert_model_provider` / `upsert_provider_model` / `test_model_provider` / `delete_provider_model` / `delete_model_provider` / 不存在 provider 返回 `code=not_found` 全部通过；广播事件序列为 `model_provider_upserted, provider_model_upserted, provider_model_deleted, model_provider_deleted`。

## 7. 已知限制

- 模型提供者不进行真实网络连通测试（`test_model_provider` 返回确定性结果）。
- 未实现本地 llama runner 下载/加载相关命令（`llama_runner_status`、`load_llama_runner`、`browse_local_model_catalog`、`download_local_model` 等）——属桌面宿主本地模型能力，留作后续补充。
- 546 条原版命令中只有少量由本模块实现；其余为各领域模块的模拟实现或未实现命令，覆盖率见 `docs/research/30-command-surface.md` 第 6 节清单与各领域子系统文档。
