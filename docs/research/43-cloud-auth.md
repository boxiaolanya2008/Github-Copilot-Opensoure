# 43 — Cloud Auth / 云端认证与云端数据共享契约（调研 + 契约）

> 契约实现：`shared/src/domain/cloud.ts`（类型、常量、命令名、事件名、错误码），命令名同步登记于
> `shared/src/commands.ts`（camelCase key → snake_case wire name）并从 `shared/src/index.ts` 导出。
> 本文件是 R2 云端系列任务（R2-09 契约、R2-10 OAuth 客户端、R2-11 后端命令面、R2-12 前端浏览器登录、
> R2-13 fake 服务器、R2-14 store/组件、R2-15+ 页面）共享的单一事实来源。
> 说明：云后端 `kcool.work` 为用户自有服务，不在原版 bundle 中；下文的授权时序来自用户提供的架构说明，
> 数据端点路径与返回形状为本重建项目的契约约定，后端可在不可达时降级为本地 SQLite 记录（`source: 'local'`）。

## 1. 架构与授权时序

`kcool.work` 默认使用 HTTPS（默认基址 `https://kcool.work`，可用 `CLOUD_API_BASE` 覆盖）；桌面/手机 App
使用系统浏览器完成 GitHub 授权，再通过自定义协议深链 `myapp://auth/callback?ticket=...&state=...` 携带
一次性票据与 OAuth `state` 回跳 App。App 不接触 GitHub OAuth secret，也不直接持有 kcool.work 的 GitHub
token——它只换取并持有 kcool.work 自己签发的 session token。

```
App/后端/Electron            系统浏览器                     kcool.work                      GitHub
   |  pendingState = randomUUID()
   |  GET /index.php?return=myapp://auth/callback&state=<state>
   |------------------------->|                               |
   |                          | GET /index.php?return=...&state=...
   |                          |------------------------------>|
   |                          | 302 -> GitHub authorize (state)
   |                          |<------------------------------|
   |                          |-----------------------------> |  (用户授权)
   |                          |<----------------------------- |  ?code=...&state=...
   |                          | GET /index.php?code=&state=   |
   |                          |------------------------------>|
   |                          |   校验 state，用 secret 换 token，取用户信息，生成一次性 ticket
   |                          | 302 -> myapp://auth/callback?ticket=xxx&state=<state>
   |<-------------------------|                               |
   |  App 捕获深链（Electron second-instance/open-url 或浏览器兜底）
   |  校验 ticket 存在且 state === pendingState，不匹配则丢弃；随后清空 pendingState
   |  RPC: cloud_auth_complete { ticket, state? }             |
   |  POST /api/token.php  (application/x-www-form-urlencoded, ticket=...)
   |--------------------------------------------------------->|
   |                      200 { token, user }                |
   |<---------------------------------------------------------|
   |  GET /api/me.php  Authorization: Bearer <token>          |
   |--------------------------------------------------------->|
   |                      200 { user/account }               |
   |<---------------------------------------------------------|
   |  之后所有云数据请求携带 Authorization: Bearer <token>     |
```

分步说明：

1. App 调后端命令 `cloud_auth_start`：生成 `pendingState`（`crypto.randomUUID()`），后端用
   `buildCloudAuthUrl(base, state)` 生成授权地址
   `${base}/index.php?return=myapp%3A%2F%2Fauth%2Fcallback&state=<state>`
   （`return` 取 `CLOUD_AUTH_RETURN_URL = 'myapp://auth/callback'`），尝试用系统浏览器打开，失败也仍返回
   `authUrl` 与 `state` 供前端手动打开并保存 `pendingState`。
2. `kcool.work/index.php` 校验/沿用 `state` 并 302 到 GitHub OAuth authorize。
3. GitHub 回调 `kcool.work/index.php?code=...&state=...`。
4. `kcool.work` 校验 `state`，用 OAuth secret 换取 GitHub token、拉取用户信息，并生成一次性、短时效的
   `ticket`。
5. `kcool.work` 302 到 `myapp://auth/callback?ticket=xxx&state=<state>`（自定义协议回跳 App）。
6. App 捕获深链（Electron 单实例锁：win/linux `second-instance` 从 argv 找 `myapp://` 链接，macOS
   `open-url`；浏览器环境由前端 deepLink/store 兜底），校验 `ticket` 存在且 `state === pendingState`，
   不匹配直接丢弃，匹配后清空 `pendingState`。随后调后端命令 `cloud_auth_complete { ticket, state? }`
   （若后端存在 `pendingAuth` 且 state 不匹配抛 `state_mismatch`）；后端
   `POST /api/token.php`，`Content-Type: application/x-www-form-urlencoded`，body 为
   `URLSearchParams({ ticket })`，响应 JSON `{ token, user }`（兼容 `{ data: ... }` 包裹），换取
   kcool.work 自有 session token，再调 `GET /api/me.php` 获取用户信息，保存会话并广播
   `cloud_auth_succeeded`。
7. 之后所有云端请求带 `Authorization: Bearer <token>` 调用 `/api/me.php` 及云端数据端点。

安全约束：

- token 仅存于后端本地存储/内存，前端只通过 RPC 结果获得用户信息与认证状态；若通过
  `CLOUD_API_BASE` 覆盖为 http 地址，文档与 UI 不得宣称传输加密。
- `state` 必须每次登录随机生成并在回跳时严格比对，不匹配即丢弃深链（防登录 CSRF）。
- `ticket` 一次性使用；过期/重复使用应返回明确错误码（见 §5）。
- 不得把 GitHub OAuth secret 或 GitHub access token 引入 App 代码或日志。

## 2. 常量与端点（`shared/src/domain/cloud.ts`）

| 常量 | 值 | 用途 |
|---|---|---|
| `CLOUD_AUTH_SCHEME` | `'myapp'` | 自定义协议 scheme |
| `CLOUD_AUTH_DEEP_LINK_ORIGIN` | `'myapp://auth/callback'` | 深链 origin（`myapp://auth/callback?ticket=...&state=...`） |
| `CLOUD_AUTH_RETURN_URL` | `'myapp://auth/callback'` | `return` 参数与深链回跳地址（等于 `CLOUD_AUTH_DEEP_LINK_ORIGIN`） |
| `DEFAULT_CLOUD_API_BASE` | `'https://kcool.work'` | 默认云基址 |
| `CLOUD_API_BASE_ENV` | `'CLOUD_API_BASE'` | 覆盖基址的环境变量 |
| `CLOUD_WEB_AUTH_PATH` | `'/index.php'` | 浏览器授权入口 |
| `CLOUD_TOKEN_PATH` | `'/api/token.php'` | ticket 换取 session token |
| `CLOUD_ME_PATH` | `'/api/me.php'` | 当前用户信息（Bearer） |

辅助函数：

- `resolveCloudApiBase(env?)`：读取 `env.CLOUD_API_BASE`（通常传 `process.env`）；未设置或空白时回退
  `DEFAULT_CLOUD_API_BASE`；去掉末尾斜杠。
- `buildCloudUrl(base, path)`：拼接基址与路径（规范化 `path` 前导 `/`）。
- `generateCloudAuthState()`：`crypto.randomUUID()`。
- `buildCloudAuthUrl(base?, state?)`：返回
  `${base}/index.php?return=myapp%3A%2F%2Fauth%2Fcallback&state=<state>`（`return` 取
  `CLOUD_AUTH_RETURN_URL`；`state` 未传时用 `generateCloudAuthState()` 生成，调用方应传入并保存同一
  state 以便回跳校验）。

HTTP 端点约定：

| 方法与路径 | 请求 | 成功响应（兼容 `{ data: ... }` 包裹） | 失败 |
|---|---|---|---|
| `GET /index.php?return=myapp://auth/callback&state=<state>` | 浏览器导航 | `302` GitHub authorize（携带 `state`） | `400` 缺少 return |
| `GET /index.php?code=...&state=...` | GitHub 回调 | `302 myapp://auth/callback?ticket=...&state=<state>` | `400/401` state 不匹配或 code 无效 |
| `POST /api/token.php` | `application/x-www-form-urlencoded`，body `ticket=<ticket>`（兼容 JSON `{ "ticket": "..." }`） | `200 { "token": "...", "user"?: CloudUser, "expiresAt"?: ISO8601 }` | `400/410` ticket 无效/过期 |
| `GET /api/me.php` | `Authorization: Bearer <token>` | `200 CloudUser`（或 `{ user }` / `{ data }`） | `401` token 无效或过期 |

云端数据端点（R2-10/R2-11/R2-13 约定）：基于会话 token 代理到 `kcool.work`，路径形如
`/api/<resource>.php`（如 `/api/projects.php`、`/api/workflows.php`、`/api/takeoff_projects.php`、
`/api/dreams.php`、`/api/factories.php`），全部带 `Authorization: Bearer <token>`；响应同样允许
`{ data: ... }` 包裹。云数据请求不可达/未认证时，后端命令使用本地 SQLite records/kv 存储提供可用数据，
结果带 `source: 'local'` 与 `CloudListResult`/`CloudItemResult` 包裹；成功来自云端时为 `source: 'cloud'`。
页面不得因云端不可达而崩溃。

## 3. 共享类型

| 类型 | 说明 |
|---|---|
| `CloudUser` / `CloudAccount` | 云端用户：`id`, `login`, `name?`, `email?`, `avatarUrl?`, `htmlUrl?`, `provider?`（`CloudAccount` 为 `CloudUser` 别名） |
| `CloudSession` | 后端持久化会话：`token`, `account`, `expiresAt?`, `baseUrl?`, `createdAt?` |
| `CloudStatus` | `cloud_status` 响应：`{ authenticated, user?, account?, baseUrl? }` |
| `CloudAuthStartResult` | `cloud_auth_start` 响应：`{ authUrl, state?, opened? }` |
| `CloudAuthCompleteInput` / `CloudAuthCompleteResult` | `cloud_auth_complete` 参数 `{ ticket }`；响应 `{ authenticated: true, account, user, session? }` |
| `CloudSource` | `'cloud' \| 'local'` |
| `CloudListResult<T>` | 列表响应 `{ items: T[], source, total? }` |
| `CloudItemResult<T>` | 单项/动作响应 `{ item: T, source }` |
| `CloudProject`, `CloudWorkflow`, `CloudWorkflowRun` | 复用 `shared/src/domain/workflows.ts` 的同名类型（前端工作流页面已使用） |
| `CloudTakeoffProject` | Takeoff 项目记录：`id`, `name`, `description?`, `repository?`, `branch?`, `state: 'active' \| 'paused' \| 'proposal' \| 'archived'`, `automations?`, `settings?`, `createdBy?`, `createdAt`, `updatedAt`, `source?` |
| `CloudDreamRun` | `DreamRun` 别名（`shared/src/domain/workflows.ts`） |
| `CloudFactory` | `SoftwareFactory` 别名（`shared/src/domain/workflows.ts`） |
| `CloudCreateProjectInput` / `CloudCreateFactoryInput` / `CloudStartWorkflowRunInput` / `CloudStartDreamInput` | 创建/启动命令的 snake_case 参数约定（字段名保持 camelCase，wire 上用 snake_case 传递，如 `workflow_id`） |
| 各 `*ListResult` / `*Result` | 对应命令响应别名，如 `CloudProjectListResult = CloudListResult<CloudProject>` |

## 4. 命令清单（`CLOUD_COMMANDS` ↔ `COMMANDS`）

线协议统一为 snake_case（`COMMANDS` 中以 camelCase key 登记），所有命令经后端 WebSocket JSON-RPC 调用。

| `CLOUD_COMMANDS` key | wire 名 | 参数（wire） | 响应 |
|---|---|---|---|
| `authStart` | `cloud_auth_start` | `{}` | `CloudAuthStartResult`（含 `authUrl` 与 `state`） |
| `authComplete` | `cloud_auth_complete` | `{ ticket, state? }`（state 不匹配抛 `state_mismatch`） | `CloudAuthCompleteResult` |
| `authCancel` | `cloud_auth_cancel` | `{}` | `{ cancelled: true }` |
| `status` | `cloud_status` | `{}` | `CloudStatus` |
| `me` | `cloud_me` | `{}`（Bearer 由后端附加） | `CloudUser` 或 `{ user }` |
| `logout` | `cloud_logout` | `{}` | `{ authenticated: false }` |
| `listProjects` | `cloud_list_projects` | `CloudListQuery` (`query?`, `limit?`, `cursor?`) | `CloudProjectListResult` |
| `createProject` | `cloud_create_project` | `CloudCreateProjectInput` | `CloudProjectResult` |
| `getProject` | `cloud_get_project` | `{ project_id }` 或 `{ id }` | `CloudProjectResult` |
| `listWorkflows` | `cloud_list_workflows` | `CloudListQuery` | `CloudWorkflowListResult` |
| `getWorkflow` | `cloud_get_workflow` | `{ workflow_id }` 或 `{ id }` | `CloudWorkflowResult` |
| `startWorkflowRun` | `cloud_start_workflow_run` | `{ workflow_id }`（或 `CloudStartWorkflowRunInput`） | `CloudWorkflowRunResult` |
| `listTakeoffProjects` | `cloud_list_takeoff_projects` | `CloudListQuery` | `CloudTakeoffProjectListResult` |
| `getTakeoffProject` | `cloud_get_takeoff_project` | `{ project_id }` 或 `{ id }` | `CloudTakeoffProjectResult` |
| `listDreams` | `cloud_list_dreams` | `CloudListQuery` | `CloudDreamRunListResult` |
| `startDream` | `cloud_start_dream` | `CloudStartDreamInput` | `CloudDreamRunResult` |
| `listFactories` | `cloud_list_factories` | `CloudListQuery` | `CloudFactoryListResult` |
| `createFactory` | `cloud_create_factory` | `CloudCreateFactoryInput` | `CloudFactoryResult` |
| `getFactory` | `cloud_get_factory` | `{ factory_id }` 或 `{ id }` | `CloudFactoryResult` |

事件（`CLOUD_EVENTS`，后端经广播发送给前端）：

| key | 事件名 | 说明 |
|---|---|---|
| `authSucceeded` | `cloud_auth_succeeded` | `cloud_auth_complete` 成功，payload 含用户/状态 |
| `authFailed` | `cloud_auth_failed` | 授权失败或票据无效 |
| `authCancelled` | `cloud_auth_cancelled` | `cloud_auth_cancel` 或用户取消 |
| `statusChanged` | `cloud_status_changed` | 登录态变化（含 logout） |
| `sessionExpired` | `cloud_session_expired` | `/api/me.php` 返回 401，需重新登录 |

## 5. 错误码约定（`CLOUD_ERROR_CODES`）

错误以带 `code` 的 Error 抛出（兼容现有 `WsCommandError` 风格），前端 `cloudStore` 将 `message` 写入
`error` 状态并保持 UI 可用。

| key | code | 触发场景 |
|---|---|---|
| `authCancelled` | `auth_cancelled` | 用户取消浏览器授权 / 调用了 `cloud_auth_cancel` |
| `stateMismatch` | `state_mismatch` | OAuth `state` 与发起时不一致 |
| `ticketExpired` | `ticket_expired` | 一次性 ticket 已过期 |
| `ticketInvalid` | `ticket_invalid` | ticket 不存在、格式错误或已被使用 |
| `unauthorized` | `unauthorized` | `/api/me.php` 或云数据端点返回 401 |
| `notAuthenticated` | `not_authenticated` | 本地无会话时调用需认证的命令 |
| `invalidResponse` | `invalid_response` | kcool.work 返回非预期 JSON/缺少 token 或用户字段 |
| `networkError` | `network_error` | 连接失败、DNS/超时之外的网络错误 |
| `timeout` | `timeout` | HTTP 请求超时 |
| `cloudUnavailable` | `cloud_unavailable` | 云数据端点不可达，命令降级为本地记录并标注 `source: 'local'` |

兼容规则：

- `POST /api/token.php` 与 `GET /api/me.php` 的成功响应同时兼容直接对象与 `{ data: ... }` 包裹；
  `token.php` 响应 shape 为 `{ token, user }`（`expiresAt` 可选，ISO 8601 字符串，未知时为 `null`/省略）。
- 深链格式：`myapp://auth/callback?ticket=<ticket>&state=<state>`；`ticket` 缺失或
  `state !== pendingState` 时丢弃，不发起换票。
- 任何成功响应中 `source` 缺省视为 `'cloud'`。
- Electron 桌面端单实例：`app.requestSingleInstanceLock()` 失败即退出；`second-instance` 从 argv 中找
  `myapp://` 链接，macOS 监听 `open-url`，统一交给 deepLink 解析与 state 校验后调用 `cloud_auth_complete`。

## 6. 验收与关联

- 类型/常量：`npx tsc --noEmit -p shared/tsconfig.json` 通过。
- 命令登记：`cloud_*` 共 19 条出现在 `COMMANDS` 的值中，且与 `CLOUD_COMMANDS` 一一对应。
- 关联文档/实现：`docs/subsystems/43-cloud-auth.md`（R2-11 后端命令面）、
  `backend/src/cloud/**`（R2-10）、`backend/src/commands/cloud*.ts`（R2-11）、
  `frontend/src/features/cloudAuth/**`（R2-12）、`frontend/src/stores/cloudStore.ts` 与
  `frontend/src/features/cloud/**`（R2-14）。
