# RUNTIME-SPEC — 真实功能与数据契约（v3 功能补全）

> 目标：删除所有虚拟/演示数据，接入真实 GitHub 与真实 LLM API，补全 GitHub 登录、PR/Issue、右侧边栏、工作区选择、发送消息、工具调用等全部功能。
> 未登录 GitHub / 未配置 API key 时必须展示真实的空态或登录/配置提示，**不得**任何假数据、假回复、假计数、模拟数据兜底。

## 1. GitHub 登录与账户（gh-auth / gh-rest-client）
- 账户记录（records collection `accounts`）：`{ id, login, name, avatarUrl, host, kind:'github', token, isDefault, createdAt, updatedAt }`。token 只存本地 SQLite，不回传完整值给前端（列表返回 `hasToken:true`）。
- 登录方式：
  - PAT：`account_sign_in({ host, token })` → 调 GitHub `GET /user` 校验（host=github.com 用 `https://api.github.com`；GHES 用 `https://<host>/api/v3`），成功则 upsert 账户。
  - Device flow（可选/配置）：`account_start_login({ host })` 返回 `{ deviceCode, userCode, verificationUri, expiresIn, interval }`；轮询 `account_poll_login({ deviceCode, host })` → `{ status:'pending'|'authorized'|'expired'|'error', account? }`。OAuth client_id 从设置 `github.oauthClientId` 或环境变量 `GITHUB_OAUTH_CLIENT_ID` 读取；未配置时返回可读错误并引导用 PAT。
- 兼容旧命令名：`list_accounts`、`accounts_list`、`account_start_login`、`refresh_github_account_auth`、`cancel_github_auth`、`logout_github`、`remove_account`、`set_default_github_account`。
- 所有 GitHub 请求走 `backend/src/github/client.ts` 的 `getGithubClient(deps)`：`request({ method, path, query?, body?, host?, token? })` 自动带 active account token、`Accept: application/vnd.github+json`、`User-Agent`、处理 401/403/404/422/rate-limit，返回 `{ status, data, headers }` 或抛错（code: github_unauthorized / github_not_found / github_rate_limited / github_error）。

## 2. 真实 GitHub 数据（repos-live / pulls-live / issues-live / mywork-inbox-live）
- repositories：`list_repositories` → `GET /user/repos?sort=updated&affiliation=owner,collaborator,organization_member`；`get_repository`、`list_branches`、`get_repository_tree`（Git Trees API recursive）、`get_repository_file`（Contents API，base64 解码）、`list_commits`、`get_commit`、`create_repository`、`search_repositories` 等。
- pull_requests：`list_pull_requests({ repo?, state?, query? })`（`/issues?` 或 `GET /repos/{o}/{r}/pulls`）、详情（pulls/{n} + files + reviews + comments + checks）、`create_pull_request`、`merge_pull_request`、`close_pull_request`、`reopen_pull_request`、`submit_pr_review`（approve/request_changes/comment）、`add_pr_review_comment`、`create_issue_comment`。
- issues：`list_issues`、`get_issue`（含 comments）、`create_issue`、`update_issue`、`close_issue`、`reopen_issue`、`create_issue_comment`、`update_issue_labels` / `set_issue_labels`、`set_issue_assignees`。
- My Work / Inbox：来自真实 `GET /notifications`、`GET /issues?filter=assigned|created|mentioned`、`GET /pulls?review-requested=@me`；无 token 返回空并提示登录。
- 错误、空、加载三态；未登录文案统一英文（如 `Sign in to GitHub to continue` / `Connect your GitHub account`）。

## 3. LLM 提供商与 API Key（llm-providers）
- 记录（records collection `model_providers`）：`{ id, name, kind:'openai'|'anthropic', baseUrl, apiKey, models: string[], enabled, createdAt, updatedAt }`。默认 openai baseUrl `https://api.openai.com/v1`；anthropic `https://api.anthropic.com`。支持自定义 baseUrl（DeepSeek/OpenRouter/本地等 OpenAI 兼容）。
- 命令：`list_model_providers`、`upsert_model_provider({ id?, name, kind, baseUrl, apiKey, models? })`、`delete_model_provider({ id })`、`test_model_provider({ id })`（GET /models 或简单请求校验 key）、`list_provider_models({ id })`（拉 /models，失败回退已保存 models）、`list_models` / `list_session_models`（汇总所有启用 provider 的模型 `{ id: 'providerId::model', model, providerId, providerName, displayName }`）、`get_active_model` / `set_active_model({ modelId })`。
- 存储 `kv['active_model']`。前端设置页 `features/modelProviders` 导出 `ModelProvidersSettings`（API key 输入 password 类型、baseUrl、模型列表编辑/拉取、测试连接、新增/删除 provider）。
- 绝不内置任何真实 key；无 key 时聊天明确报错 `No model provider configured. Add an API key in Settings → Model providers.`。

## 4. 会话与真实流式聊天（chat-stream / agent-tools）
- `sessions.send_message({ session_id|sessionId, text, model?, workspaceId? })`：保存 user 消息 → 调 LLM（stream:true）→ 通过服务端事件推送 `session_event`（`{type:'session_event', session_id, event:{type:'message_delta'|'message_completed'|'tool_call'|'tool_result'|'status'|'error', ...}}`）→ 完成/取消写最终消息。失败写 error 事件并保留可重试。
- 历史：`list_session_messages` / `get_session` 返回真实消息；取消 `abort_session`。
- 工具调用（`backend/src/agent/tools.ts`）：`read_file`、`write_file`、`list_dir`、`search_files`、`run_command`、`git_status`、`git_diff`。执行目录限定为会话/工作区 `workspacePath`（无工作区时在临时目录或拒绝写/执行并返回错误）。OpenAI 兼容 tool_calls 与 Anthropic tool_use 都要支持；工具结果作为 tool 消息回传并继续对话（最多 12 轮）。
- 前端 ChatDetailPage 展示流式文本、工具调用卡片（名称/参数/结果/错误/折叠）、停止按钮、错误提示与重试；模型选择器来自 `list_session_models`（无 provider 时提示去设置）。

## 5. 工作区（workspace-real / workspace-selector / files-viewer / terminal / right-sidebar）
- `workspaces.open({ path } 或 { repoFullName, branch? })`：本地目录需是存在的目录（本地路径），记录 `{ id, name, path, isGit, branch, remoteUrl?, createdAt }`；仓库模式 clone 到 `~/.copilot-rebuild/workspaces/<owner>__<repo>`（git clone 用 active token）。
- 命令：`list_workspaces`、`get_workspace`、`get_workspace_changes`（真实 `git status --porcelain=v1 -z` + `git diff`）、`list_workspace_files`、`read_workspace_file`、`write_workspace_file`、`delete_workspace_file`、`mkdir_workspace`、`search_workspace_files`（简单遍历匹配）、`commit_workspace_files`、`discard_workspace_file`、`checkout_workspace_branch`、`list_workspace_branches`、`create_workspace_branch`、`archive_workspace`、`delete_workspace`（不删本地目录，只移除记录）。路径越界一律拒绝。
- 终端：`terminal_create({ workspaceId?, cwd? })` 真实 `child_process.spawn`（win32 用 powershell.exe -NoLogo / cmd.exe，posix 用 bash），输出 `terminal_output` 事件，`terminal_input` 写入 stdin、`terminal_resize`、`terminal_close` 杀进程；会话关闭时清理。
- 工作区选择器：`features/workspacePicker` 导出 `WorkspacePicker({ value, onChange })`（列出本地工作区/最近 + “Open folder…” 调后端目录选择/输入路径 + GitHub 仓库列表），Composer 与 NewSessionPage 使用。
- 右侧边栏：`features/rightPanel` 导出 `RightPanel`、`RightPanelToggle`；聊天/工作区视图右侧可展开面板，Tab：Files（文件树/查看）、Changes（git 变更/diff）、Terminal、Context（会话/工作区信息、模型、token 用量）。宽度可拖拽并持久化 localStorage。

## 6. 无虚拟数据
- 删除 `shared/src/mock/**`、`backend/src/github/demo-data.ts`、`backend/src/seed.ts` 中的演示数据，以及所有命令文件内的内联种子/演示响应（grep `demo|seed|mock|fake|Sample|No projects yet` 之外的假数据）。
- 前端不得有假回退数据（如假 security alerts、假 pulse、假图表数字、假 artifacts 计数、假 “Background 7”）。
- 首次启动数据库为空：首页/列表显示真实空态；GitHub 未登录显示登录引导；模型未配置显示配置引导。

## 7. 验证
- `npm run typecheck` 0 错误、`npm run build` 成功、`npm test` 通过。
- 本地假服务（scripts/dev-fakes.mjs）：假的 GitHub REST/OAuth 与 OpenAI/Anthropic 流式服务器，用于无真实 key 时端到端验证登录、PR/Issue 拉取、发消息流式、工具调用。
