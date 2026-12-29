# Subsystem 43 · 云端认证与云端数据命令面（R2-11）

> 调研与契约文档：[../research/43-cloud-auth.md](../research/43-cloud-auth.md)（由 R2-09 维护）。
> 共享契约：`shared/src/domain/cloud.ts`（`CLOUD_COMMANDS`、`CLOUD_EVENTS`、`CLOUD_ERROR_CODES`、记录类型）。
> 客户端与存储：`backend/src/cloud/**`（由 R2-10 提供：`client.ts` / `store.ts` / `browser.ts`）。

## 1. 职责与文件

| 路径 | 职责 |
|---|---|
| `backend/src/commands/cloud.ts` | 注册 6 条云端认证/会话命令，整合 `backend/src/cloud` 的会话状态并广播云端事件 |
| `backend/src/commands/cloudProjects.ts` | 注册 13 条云端数据命令：有会话时优先代理 `kcool.work`，不可达或未登录时回退本地 SQLite `records`（`source: 'local'`），页面不崩 |
| `backend/test/cloud-commands.test.ts` | fake registry/deps + fake fetch 测试命令注册与关键响应（不依赖真实网络/浏览器） |
| `backend/src/cloud/**` | kcool.work OAuth/API 客户端、SQLite 云会话存储、系统浏览器打开工具（R2-10，未在本任务修改） |

`backend/src/index.ts` 启动时按文件名动态加载 `commands/*.ts`；两个模块都通过 `registry.has(type)` 做幂等保护，不与其他模块冲突。

## 2. 云端架构（kcool.work）

默认 base 为 `https://kcool.work`，可用环境变量 `CLOUD_API_BASE` 或 `kv['cloud_api_base']` 覆盖（优先级：env > 设置项 > 默认值）。

1. App 调 `cloud_auth_start`：生成 `state = crypto.randomUUID()`，返回 `https://kcool.work/index.php?return=myapp%3A%2F%2Fauth%2Fcallback&state=<state>`（`return` 解码后为 `myapp://auth/callback`），并尝试用系统浏览器打开；打开失败仍返回 `authUrl`，`opened: false`。
2. kcool.work 跳转 GitHub 授权（带 `state`）→ 回调 `?code=...&state=...` → 服务端换 token、取用户信息、生成一次性 `ticket` → 302 到 `myapp://auth/callback?ticket=xxx&state=<state>`。
3. App 捕获深链后校验 `ticket` 存在且 `state === pendingState`（不匹配丢弃），再调 `cloud_auth_complete { ticket, state }`：后端 `POST /api/token.php`（`Content-Type: application/x-www-form-urlencoded`，body `ticket=<ticket>`）换会话 token（响应 `{ token, user }`，兼容 `data` 包裹），再 `GET /api/me.php`（`Authorization: Bearer <token>`）取用户，写入 `kv['cloud_session']`。
4. 之后的云端请求均带 `Authorization: Bearer <session token>`。
5. Electron 单实例深链：`app.requestSingleInstanceLock()`，`second-instance` 从 argv 找 `myapp://` 链接，macOS 走 `open-url`。后端在 `registerCommands` 中创建 `createSingleInstanceDeepLinkHandler`（`getPendingState` 读取当前 `pendingAuth.state`），收到 `myapp://auth/callback?ticket=&state=` 时自动调用 `cloud_auth_complete`；`argv` 初始参数在注册时处理，运行时深链通过 handler 的 `handleUrl / onSecondInstance / onOpenUrl` 投递（测试或宿主可通过 `deps.onDeepLinkHandler` 取得 handler）。

## 3. 认证命令（`backend/src/commands/cloud.ts`）

| 命令 | 参数 | 成功响应 | 说明 / 广播 |
|---|---|---|---|
| `cloud_auth_start` | — | `{ authUrl, state, opened }` | 生成一次性 `state` 并拼入 `buildAuthUrl(base, state)`，记录待完成登录；广播无 |
| `cloud_auth_complete` | `{ ticket, state? }` | `{ authenticated: true, account, user }` | 若存在 pending 登录且 `state !== pendingState`（含未传 state）抛 `state_mismatch` 且保留 pending；校验通过即清除 pending。表单编码换 token，`me.php` 刷新用户（`me.php` 失败时若 token 响应自带 `user` 则回退使用）。不返回会话 token 给渲染层；广播 `cloud_auth_succeeded { type, authenticated, account, user }`；失败抛带 `code` 的 Error 并广播 `cloud_auth_failed { type, error, error_code }` |
| `cloud_auth_cancel` | — | `{ ok: true, cancelled }` | 清除待完成登录；确有 pending 时广播 `cloud_auth_cancelled` |
| `cloud_status` | — | `{ authenticated, user, account, baseUrl, expiresAt }` | 读取 `kv['cloud_session']`，过期会话视为未登录，绝不抛错 |
| `cloud_me` | — | `{ authenticated: true, user, account }` | 用当前会话 Bearer 请求 `GET /api/me.php`，成功更新会话缓存；未登录抛 `not_authenticated`；返回 `unauthorized`/`not_authenticated` 时清除会话并广播 `cloud_session_expired` 与 `cloud_status_changed` |
| `cloud_logout` | — | `{ ok: true, authenticated: false }` | 清除 `kv['cloud_session']` 与 pending 登录；广播 `cloud_status_changed` |

`registerCommands(registry, deps)` 的 `deps` 兼容 `CommandDeps`（`{ db, broadcast, port?, token? }`），并可注入测试用 `fetchImpl`、`openBrowser`、`now`、`argv`、`onDeepLinkHandler`。

## 4. 云端数据命令（`backend/src/commands/cloudProjects.ts`）

返回形状与 `shared/src/domain/cloud.ts` 一致：列表返回 `CloudListResult<T> = { items, source: 'cloud' | 'local', total }`；单项/创建/启动返回 `CloudItemResult<T> = { item, source }`。

| 命令 | 参数 | 响应 item 类型 | kcool.work 端点（有会话时） |
|---|---|---|---|
| `cloud_list_projects` | `{ query?, limit? }` | `CloudProject[]` | `GET /api/projects.php?q=` |
| `cloud_create_project` | `{ name, description?, goal?, repository? }` | `CloudProject` | `POST /api/projects.php` body `{ name, description, goal, repository }` |
| `cloud_get_project` | `{ id }`（兼容 `project_id`） | `CloudProject` | `GET /api/projects.php?id=` |
| `cloud_list_workflows` | `{ query?, limit? }` | `CloudWorkflow[]` | `GET /api/workflows.php?q=` |
| `cloud_get_workflow` | `{ id }`（兼容 `workflow_id`） | `CloudWorkflow` | `GET /api/workflows.php?id=` |
| `cloud_start_workflow_run` | `{ workflow_id, branch?, prompt? }` | `CloudWorkflowRun` | `POST /api/workflow_runs.php` body `{ workflow_id, branch, prompt }` |
| `cloud_list_takeoff_projects` | `{ query?, limit? }` | `CloudTakeoffProject[]` | `GET /api/takeoff_projects.php?q=` |
| `cloud_get_takeoff_project` | `{ id }` | `CloudTakeoffProject` | `GET /api/takeoff_projects.php?id=` |
| `cloud_list_dreams` | `{ query?, limit? }` | `CloudDreamRun[]` | `GET /api/dreams.php?q=` |
| `cloud_start_dream` | `{ scope?, kind?, label?, repository?, prompt? }` | `CloudDreamRun` | `POST /api/dreams.php` |
| `cloud_list_factories` | `{ query?, limit? }` | `CloudFactory[]` | `GET /api/factories.php?q=` |
| `cloud_create_factory` | `{ name, repository?, description? }` | `CloudFactory` | `POST /api/factories.php` |
| `cloud_get_factory` | `{ id }`（兼容 `factory_id`） | `CloudFactory` | `GET /api/factories.php?id=` |

约定与降级：

- 仅当 `kv['cloud_session']` 存在且未过期时尝试代理；超时 8s（可注入 `timeoutMs`）、非 2xx、网络错误、非 JSON 响应一律静默视为不可达并回退本地，绝不向页面抛网络错误。
- 云端响应兼容 `{ items | <key> | results }`、`{ data: { ... } }`、`{ data: [ ... ] }` 与裸数组；单项兼容 `{ item }` / `{ <key> }` / `{ data: { id } }` / 裸对象。字段缺失时按共享类型补默认值，且兼容 camelCase 与 snake_case（如 `started_at`、`workflow_id`）。
- 本地回退使用 SQLite `records` 集合：`cloud_projects`、`cloud_workflows`、`cloud_workflow_runs`、`cloud_takeoff_projects`、`cloud_dreams`、`cloud_factories`。首次读取某集合且为空时写入一组确定性的本地种子记录（id 以 `local_` 开头，`source: 'local'`），随后列表/详情/创建都基于同一存储。
- `cloud_list_*` 支持 `query`/`q`/`search`（按 name/description/label 子串过滤）与 `limit`。
- 本地回退时 `cloud_list_workflows` 额外返回 `runs: CloudWorkflowRun[]`（来自 `cloud_workflow_runs`，按 `startedAt` 倒序），与前端 `cloudStore.loadWorkflows` 的 `runs` 读取兼容。
- 本地回退下的校验：创建项目/工厂、启动工作流运行要求必填参数（`name` / `workflow_id`），缺失抛 `invalid_request`；`get_*` 找不到抛 `not_found`。这些是参数/数据错误，不是网络错误。

## 5. 事件（`CLOUD_EVENTS`）

| 事件 | 触发 | 载荷要点 |
|---|---|---|
| `cloud_auth_succeeded` | `cloud_auth_complete` 成功 | `{ type, authenticated: true, account, user }` |
| `cloud_auth_failed` | `cloud_auth_complete` 失败 | `{ type, error, error_code }` |
| `cloud_auth_cancelled` | 有 pending 登录时 `cloud_auth_cancel` | `{ type }` |
| `cloud_session_expired` | `cloud_me` 收到 401/未认证 | `{ type, error, error_code }` |
| `cloud_status_changed` | `cloud_logout`、会话过期 | `{ type, authenticated, user, account, baseUrl, expiresAt }` |

## 6. 错误码（`CLOUD_ERROR_CODES`）

| 错误码 | 场景 |
|---|---|
| `ticket_invalid` | `cloud_auth_complete` 缺 ticket、深链缺 ticket，或 kcool.work 返回 400/422/无效票据 |
| `state_mismatch` | `cloud_auth_complete` 携带的 state 与 pending 登录不匹配，或深链 state 不匹配（不发起网络请求） |
| `ticket_expired` | kcool.work 提示票据过期 |
| `unauthorized` | `/api/me.php` 返回 401/403 |
| `not_authenticated` | `cloud_me` 无本地会话，或请求未带 token |
| `invalid_response` | 端点返回不可解析/缺少用户字段的响应（404/405 也映射到此） |
| `timeout` | 请求超时（408 或 AbortController 超时） |
| `network_error` | 无法连接 kcool.work、DNS/连接被拒 |
| `cloud_unavailable` | kcool.work 5xx |
| 本地回退专用 | `invalid_request`（缺必填参数）、`not_found`（本地记录不存在） |

错误经 `server.ts` 包装为 `{ request_id, error, error_code, data: null }`。

## 7. 存储键

| 键 | 位置 | 内容 |
|---|---|---|
| `cloud_session` | `kv` | `{ token, account, expiresAt, baseUrl, updatedAt }`（由 R2-10 `store.ts` 读写） |
| `cloud_api_base` | `kv` | 可选 base 覆盖（`CLOUD_API_BASE` 环境变量优先） |

## 8. 验证

- `npx tsc --noEmit -p backend/tsconfig.json`（0 错误；需 R2-09 的 `shared/src/domain/cloud.ts` 与 R2-10 的 `backend/src/cloud/**` 已合并）。
- `npx vitest run backend/test/cloud-commands.test.ts`（18 个用例：命令注册、auth start 的 return/state 参数、form-urlencoded 换票、state 不匹配拒绝、token 响应自带 user、深链自动完成与错误拒绝、cancel/status/me/logout、事件与错误码、本地回退列表/详情/创建/启动、kcool.work 代理与不可达降级）。
- `node scripts/smoke-backend.mjs`（真实 SQLite + WS 启动，确认 `cloud.ts` / `cloudProjects.ts` 被自动加载且无重复注册报错）。
