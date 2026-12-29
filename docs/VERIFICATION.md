# VERIFICATION — 本地假服务与后端端到端验证

负责：feat-30（验证假服务与测试基建）。本文件记录离线验证的假服务契约、运行方式、已验证项与当前结果。

## 1. 产物

| 文件 | 作用 |
|---|---|
| `scripts/dev-fakes.mjs` | 可独立运行 / 可导入的本地假服务（纯 `node:http`，无第三方依赖）：假 GitHub REST/OAuth + 假 OpenAI/Anthropic 兼容 LLM |
| `scripts/verify-backend.mjs` | 启动假服务 + 真实后端（随机端口、临时 SQLite DB、临时 git 工作区），通过 WebSocket 客户端做端到端验证 |
| `tests/dev-fakes.test.ts` | 假 GitHub 各端点、鉴权、device flow、搜索、变更；假 LLM SSE / 非流式 / tool_call / tool_use 的单元测试 |
| `tests/llm-stream.test.ts` | `backend/src/llm` 的 `streamChat` / `fetchProviderModels` / `testProviderConnection` 对假 LLM 的流式与工具调用测试，以及共享 `shared/src/domain/llm.ts` 纯函数测试 |
| `tests/github-client.test.ts` | `backend/src/github/client.ts` 的 `getGithubClient` 对假 GitHub 的鉴权、`GITHUB_API_BASE_URL` 覆盖、错误码映射测试 |

## 2. 运行方式

```bash
# 独立启动假服务（默认 GitHub 4545 / LLM 4546，支持 --help / --quiet / --github-port / --llm-port / --host）
node scripts/dev-fakes.mjs
# 启动后打印：
#   GitHub API  http://127.0.0.1:4545  (also /api/v3)
#   LLM API     OpenAI baseUrl http://127.0.0.1:4546/v1 ; Anthropic baseUrl http://127.0.0.1:4546
# 环境变量：FAKE_GITHUB_PORT、FAKE_LLM_PORT、FAKE_HOST

# 端到端验证后端（自动起停假服务与后端，随机端口 + 临时 DB）
node scripts/verify-backend.mjs                 # 文字报告，失败退出码 1（未实现不阻塞）
node scripts/verify-backend.mjs --json          # 追加 JSON 结果
node scripts/verify-backend.mjs --keep-temp     # 保留临时 DB / 工作区便于排查
node scripts/verify-backend.mjs --timeout 30000 # 单条命令超时（毫秒）

# 快速单元测试（不依赖后端进程）
npx vitest run tests/dev-fakes.test.ts tests/llm-stream.test.ts tests/github-client.test.ts
npm test
```

`verify-backend.mjs` 启动后端时注入的环境变量：

- `PORT=0`、`WS_TOKEN=<random>`、`DB_PATH=<temp>/app.db`
- `GITHUB_API_BASE_URL=<fake github>`、`GITHUB_WEB_BASE_URL=<fake github>`、`GITHUB_OAUTH_CLIENT_ID=fake-oauth-client-id`
- 假 GitHub 地址同时传给 `account_sign_in({ host: 'github.com' })` 与 device flow；在真实网络不可用时仍可完整跑通。

## 3. 假服务契约

### 3.1 假 GitHub（`http://127.0.0.1:<port>`，同时支持 `/api/v3` 前缀）

- 鉴权：除 `GET /`、`GET /__state`、`/login/*` 外都要求 `Authorization: Bearer <token>`（或 `token <token>`），缺失返回 `401 {"message":"Requires authentication"}`；token 为 `invalid`、`invalid-token`、`bad-token` 或以 `bad` 开头时返回 `401 {"message":"Bad credentials"}`；其他非空值均接受。
- 内存种子数据：用户 `octocat`（组织 `acme`、协作者 `hubot`）；仓库 `octocat/hello-world`（2 PR、3 issue、4 commit、main + feature/greeting 分支、src/ 与 README.md 等文件）、`octocat/spoon-knife`（空 PR/issue，用于空态）、`acme/widgets`（1 PR、1 issue、main + develop 分支）；3 条通知（2 未读）。
- 只读端点：`GET /user`、`/user/emails`、`/user/orgs`、`/user/repos`、`/users/:login`、`/rate_limit`、`/repos/:o/:r`、`/branches(/:name)`、`/commits(/:sha|branch)`、`/commits/:sha/check-runs`、`/commits/:sha/status`、`/git/trees/:sha`、`/contents`、`/contents/:path`（文件返回 base64，目录返回条目数组）、`/readme`、`/languages`、`/pulls`（`state/open/closed/all`、`head`、`base`）、`/pulls/:n`、`/pulls/:n/files|commits|reviews|comments`、`/issues`（`state`、`labels`、`assignee`、`creator`、`mentioned`）、`/issues/:n`、`/issues/:n/comments`、`/notifications`（默认未读，`all=true` 全部，`participating=true`）、`/search/issues`（支持 `is:pr`、`is:issue`、`repo:` 限定词）、`/search/repositories`。
- OAuth device flow：`POST /login/device/code`（需 `client_id`）→ `{ device_code, user_code, verification_uri, expires_in, interval }`；`POST /login/oauth/access_token` 默认第 1 次轮询返回 `authorization_pending`，第 2 次起返回 `access_token`（`pendingDevicePolls` 可调）；未知 device_code 返回 `expired_token`；带 `code`/`authorization_code` 直接返回 token。`GET /login/device?user_code=...` 可立即放行。
- 变更端点：`POST /user/repos`、`PATCH/DELETE /repos/:o/:r`、`PUT /contents/*`、`POST /pulls`、`PATCH /pulls/:n`、`PUT /pulls/:n/merge`、`POST /pulls/:n/reviews`、`POST /pulls/:n/comments`、`PATCH/DELETE /pulls/comments/:id`、`POST/PATCH /issues(/:n)`、`POST/PATCH/DELETE /issues/:n/comments`、`POST/PUT /issues/:n/labels`、`DELETE /issues/:n/labels/:name`、`POST/PUT/DELETE /issues/:n/assignees`、`PATCH/DELETE /notifications/threads/:id`、`PUT /notifications`；新建 PR 追加到对应列表并分配编号，合并 PR 设置 `merged/merged_at/merge_commit_sha`，创建/关闭 issue 同步更新仓库 `open_issues_count`。
- 未知路由返回 `404 {"message":"Not Found"}`；`GET /` 返回端点概要；`GET /__state` 返回当前仓库/PR/issue/最近请求快照（测试断言用）。
- 无 ETag/304、无分页 `Link` 头（`per_page`/`page` 会切片）；数据在内存中，重启即重置。

### 3.2 假 LLM（`http://127.0.0.1:<port>`，同时兼容 `/v1` 前缀）

- `GET /v1/models`（以及 `/v1/models`、`/v1/../models`）：`{ object:'list', data:[{id:'fake-gpt'}, {id:'fake-gpt-mini'}, {id:'fake-claude'}] }`，同时带 Anthropic 风格 `has_more/first_id/last_id/type/display_name`，两种客户端均可解析。
- OpenAI：`POST /v1/chat/completions`，`stream:true` 时按 `data: {...chunk}\n\n` 逐块发送 `choices[0].delta`，最后发送 `data: [DONE]`；`stream:false` 返回 `chat.completion` JSON。请求带 `tools` 且尚无 `role:'tool'` 消息时返回一次 `tool_calls`（优先 `list_dir`，其次 `read_file`/`write_file`/`search_files`/`run_command`，参数见脚本 `toolArgumentsFor`），`finish_reason: 'tool_calls'`；后续带 tool 结果消息的请求返回文本（`finish_reason: 'stop'`）。`tool_choice: 'none'` 强制文本。
- Anthropic：`POST /v1/messages`，`stream:true` 发送 `event: message_start / content_block_start / content_block_delta / content_block_stop / message_delta / message_stop` SSE；带 `tools` 且尚无 `tool_result` 时返回一个 `tool_use`（参数经两段 `input_json_delta` 发送以验证拼接），`stop_reason: 'tool_use'`；后续带 `tool_result` 的请求返回文本；`stream:false` 返回 `message` JSON。
- 文本回复格式：`Fake reply from <model>: you said "<最后一条用户文本>". FAKE_STREAM_OK`；收到工具结果后前缀 `Tool result received. `。常量 `FAKE_STREAM_MARKER = 'FAKE_STREAM_OK'`。
- 每个响应带 2ms 间隔写入以模拟流式；`GET /__requests` 返回最近 50 条 LLM 请求摘要；选项 `forceJson: true` 可强制非流式 JSON（用于测试 JSON 分支）。
- 不校验 API key（缺省 token 的后端请求也会被接受，便于单独测 SSE 解析）。

## 4. `verify-backend.mjs` 检查项与当前结果

最近一次运行：2026-12-29，环境 Node v24.18.0 / git 2.55.0 / Windows。

```
Summary: 30 passed, 0 failed, 0 unimplemented, 0 skipped
RESULT: PASS
```

| 分组 | 检查 | 结果 / 细节 |
|---|---|---|
| fakes | 假 GitHub 无 Authorization 返回 401、带 token 返回 200；假 LLM `/v1/models` 含 `fake-gpt` | pass |
| auth | `account_sign_in` 拒绝无效 token（`github_unauthorized`） | pass |
| auth | `account_sign_in({host:'github.com', token})` 用假 GitHub PAT 登录 → `octocat`，响应不含原始 token（`hasToken:true`） | pass |
| auth | `list_accounts` 返回已登录账户且不泄露 token | pass |
| auth | `account_start_login` 返回 `deviceCode/userCode/verificationUri/interval` | pass |
| auth | `account_poll_login` 轮询（pending → authorized）后账户出现 | pass（4 次轮询内 authorized） |
| github | `list_repositories` 返回 `octocat/hello-world`、`octocat/spoon-knife`、`acme/widgets` | pass |
| github | `get_repository` / `list_branches`（`main`、`feature/greeting`）/ `list_commits` | pass |
| github | `get_repository_tree`（含 `README.md`）/ `get_repository_file`（返回 README 内容） | pass |
| github | `list_pull_requests` 含 #1；`get_pull_request` 详情含标题；`get_pull_request_files` 含 `src/greeting.ts` | pass |
| github | `list_issues` / `get_issue`（标题匹配）/ `create_issue`（新建 #4）/ `create_issue_comment` | pass |
| github | `notifications_list` 读取 `GET /notifications`（3 条，2 未读） | pass |
| providers | `upsert_model_provider`（id=`fake-openai`，kind=`openai`，baseUrl=`<fake>/v1`，models=`fake-gpt,fake-gpt-mini`）不泄露 apiKey | pass |
| providers | `list_model_providers` 含该 provider 且不泄露 apiKey | pass |
| providers | `test_model_provider` → `ok:true`，`models: fake-claude,fake-gpt,fake-gpt-mini`（真实请求假 `/v1/models`） | pass |
| providers | `list_provider_models` → `source:remote`，含 `fake-gpt` | pass |
| providers | `list_models` 含 `fake-openai::fake-gpt`；`set_active_model` / `get_active_model` 往返一致 | pass |
| chat-openai | `create_session` | pass |
| chat-openai | `send_message` 流式：收到 `message_delta`(7 次)、`tool_call`(list_dir)、`tool_result`、`message_completed`，拼接文本含 `FAKE_STREAM_OK`；对假 LLM 发 2 次请求（首轮 tool_calls、次轮带 tool 结果）。无工作区时工具返回明确错误 `No workspace is attached to this session.`（符合 RUNTIME-SPEC，不伪造成功） | pass |
| chat-openai | `list_session_messages` 持久化 user / tool / assistant 三条消息，assistant 含 `FAKE_STREAM_OK` | pass |
| chat-openai | 未知模型 `send_message` 返回明确错误（`invalid_model`: `Unknown model ...`） | pass |
| chat-anthropic | 配置 Anthropic provider（baseUrl=`<fake>`）→ `send_message` 走 `/v1/messages` 流式：`tool_call`(list_dir)、`tool_result`、`message_delta` 含 `FAKE_STREAM_OK`；共 2 次 Anthropic 请求 | pass |
| workspace | `workspaces.open({path})` 打开临时 git 目录并返回 workspace 记录（响应含路径） | pass |
| workspace | `workspaces.list` 包含该 workspace | pass |
| workspace | `workspaces.list_files` 列出 `hello.txt`；`workspaces.read_file` 返回真实内容 | pass |
| workspace | `workspaces.write_file` 真实写入磁盘并校验文件内容 | pass |
| workspace | 路径越界 `../outside.txt` 被拒绝（`path_outside_workspace`） | pass |
| workspace | `workspaces.get_changes` 报告修改的 `README.md`（临时 git 仓库） | pass |
| workspace | `terminal_create` → `terminal_input 'echo hello-term'` → 收到含 `hello-term` 的 `terminal_output` → `terminal_close` | pass |
| workspace | 带 `workspaceId` 的 `create_session` + `send_message`：`list_dir` 工具 `success:true`，结果列出工作区文件 | pass |

说明：

- 命令名兼容：脚本按 `shared/src/domain/*` 常量与 RUNTIME-SPEC 名称发送，并为参数/别名准备了多组候选（如 `list_issues` 尝试 `{owner,repo}`、`{repos:[...]}`、`{repo_full_name}`）。若命令未注册（`unknown_command`）记为 `UNIMPLEMENTED`（不阻塞退出码），其他错误记为 `FAIL`，前置失败的下游项记为 `SKIP`。
- 上游依赖：`account_sign_in` / device flow 与 GitHub REST 客户端依赖 `GITHUB_API_BASE_URL` 覆盖（`backend/src/github/auth.ts` 与 `backend/src/github/client.ts` 已支持；feat-02 实现），device flow 的 web 端点依赖 `GITHUB_WEB_BASE_URL`。若后续改动移除这两个覆盖，对应的 GitHub 数据检查会出现 `FAIL` 并提示 `github_unauthorized`/连接错误。

## 5. 单元测试结果

最近一次 `npx vitest run`：

```
Test Files  7 passed (7)
     Tests  73 passed (73)
```

本子系统新增套件（29 个用例）：

| 文件 | 用例数 | 覆盖 |
|---|---|---|
| `tests/dev-fakes.test.ts` | 15 | 假 GitHub 鉴权 401（缺失/被拒 token）、`/user`/`/user/emails`/`/user/orgs`、`/api/v3` 前缀、仓库列表与 404、分支/提交（sha 与分支名）/tree/contents（base64 与目录）、PR 列表/详情/files/reviews/comments + 创建与合并、issue 列表/详情 + 创建/PATCH/评论/标签、通知读写、搜索（is:pr）、创建仓库、404 路由、device flow pending→authorized；假 LLM 模型列表、OpenAI 流式文本/`[DONE]`、OpenAI tool_call 一次 + 后续文本、非流式 JSON、`tool_choice:none`、Anthropic 流式事件、Anthropic `tool_use` partial_json + 后续文本、Anthropic 非流式 |
| `tests/llm-stream.test.ts` | 9 | 共享 `encodeModelId`/`parseModelId`/`maskApiKey`/`normalizeBaseUrl`；`backend/src/llm` 对假 LLM 的 `fetchProviderModels`、`testProviderConnection`、`streamChat`（OpenAI 文本/工具两轮、Anthropic 文本/tool_use 两轮、forceJson 非流式回退、不可达 provider 抛 `LlmRequestError(llm_request_failed)`） |
| `tests/github-client.test.ts` | 5 | 无账户 `github_unauthorized`、带账户走 fake 基址（含 query 透传）、404→`github_not_found`、POST 变更、被拒 token→`github_unauthorized` |

> 注：vitest 2（Vite 6）在 Node 24 下无法解析 `node:sqlite`（Vite 内置列表把 `node:` 前缀剥掉后查找 `sqlite`）。因此 `tests/llm-stream.test.ts` 与 `tests/github-client.test.ts` 通过 `vi.mock('../backend/src/db', ...)` 桩掉 db 模块（github-client 用最小内存 db 替身提供 accounts 查询）。需要真实 SQLite 的路径由 `scripts/verify-backend.mjs` 与 `backend/test/**` 覆盖。

## 6. 未覆盖 / 已知限制

- 仅验证后端 WS 协议与数据层，不含前端 UI 渲染/交互（见 clean-03/04/05 的验证文档与 `scripts/compare-visual.mjs`）。
- 假 GitHub 不实现 GraphQL、ETag/304、真实 TLS/HTTPS、分页 `Link` 头、仓库克隆（`workspaces.open({repoFullName})` 的 git clone 需要真实网络或本地 bare 仓库，未包含在脚本中）。
- 假 LLM 不校验 API key 与请求头，不实现嵌入、`count_tokens`、Responses API，也不模拟超时/限流；错误路径只通过不可达端口测试。
- `verify-backend.mjs` 的 `terminal` 检查依赖本机可用的 shell（Windows 使用 PowerShell/cmd）；无 shell 或无 git 的环境会对应 `FAIL`/`SKIP`。
- 假服务数据全部在内存中，重启重置；并发运行多个 `verify-backend.mjs` 不冲突（全部使用随机端口与独立临时目录）。
