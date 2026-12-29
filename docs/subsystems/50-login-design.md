# Subsystem 50 · 登录设计（浏览器 GitHub OAuth · 登录门禁）

> 调研文档：[../research/50-login-design.md](../research/50-login-design.md)。
> 相关：`docs/subsystems/49-oauth-login.md`（OAuth 配置收口）、`docs/subsystems/50-folder-picker.md`（原生文件夹选择）、
> `docs/subsystems/45-auth-pages.md`（独立登录/引导页）、`docs/subsystems/07-auth.md`（设备码/PAT/账户）。

## 1. 职责与文件清单

| 路径 | 职责 |
|---|---|
| `backend/src/env.ts` | 启动时按顺序加载 `.env` / `.env.local`（cwd 与仓库根），不覆盖已有环境变量；`.env` 已 gitignore |
| `backend/src/github/oauthConfig.ts` | `resolveGithubOAuthConfig(db)` / `getGithubOAuthStatus(db)`：环境变量 > 设置 > 未配置，返回 `{ clientId, clientSecret, source }` 与布尔状态（不含凭据值） |
| `backend/src/github/auth.ts` | host 归一化、`buildGithubOAuthAuthorizeUrl`、`exchangeGithubOAuthCode`（form-urlencoded）、`verifyGithubToken`、设备码流程、账户存取与 `toPublicAccount` 脱敏 |
| `backend/src/github/oauthCallbackServer.ts` | `127.0.0.1` 本地回调服务器：随机/固定端口、默认路径 `/oauth/github/callback`、成功/失败 HTML、`waitForCallback(timeoutMs)`、`close()` |
| `backend/src/commands/accounts.ts` | 注册 `github_oauth_start` / `github_oauth_status` / `github_oauth_config` / `cancel_github_auth` / `logout_github` 及设备码、PAT、账户管理命令 |
| `shared/src/domain/accounts.ts` | `ACCOUNT_COMMANDS`（含 `githubOAuthConfig`）、`ACCOUNT_EVENTS`、`Account` 公开类型、`AccountsListPayload` 等 |
| `frontend/src/stores/accountStore.ts` | 账户与认证状态；`requestAccountsList` / `requestGithubOAuthStart` / `requestGithubOAuthStatus` / `requestCancelLogin` / `bindAccountEvents`；`deriveAuthFlags` 派生 `isAuthenticated` / `accountsLoaded` / `activeAccount` / `authRequired`；`AUTH_STATE_CHANGED_EVENT` 事件 |
| `frontend/src/features/auth/GitHubBrowserLogin.tsx` | 浏览器 OAuth 按钮与轮询组件（`github-browser-login`） |
| `frontend/src/pages/SignInPage.tsx` | 独立 `/sign-in` 页面（`sign-in-page`），组合 `GitHubBrowserLogin`、设备码流程、`EnterpriseAccountForm`、`CloudBrowserLogin` |
| `frontend/src/router/RequireAuth.tsx` | `RequireAuth`（未登录重定向 `/sign-in`，携带 `from`）与 `SignInGate`（已登录离开 `/sign-in`） |
| `frontend/src/router/paths.ts` | `PATHS.signIn = '/sign-in'`、`PATHS.onboarding`、`PUBLIC_PATHS = [PATHS.signIn, PATHS.onboarding]` |
| `frontend/src/router/routes.tsx` | `/sign-in` 用 `SignInGate` 包裹；`/onboarding` 公开；其余路由收进 `<Route element={<RequireAuth />}>` |
| `frontend/src/features/onboarding/OnboardingEntryRedirect.tsx` / `onboardingRouting.ts` | 引导完成度守卫（不再处理未登录回跳，登录门禁统一由 `RequireAuth` 负责） |
| `frontend/src/features/settings/views/GitHubSettingsView.tsx` | 设置 → GitHub：OAuth 状态区与可选自定义覆盖（不显示/不回填已保存凭据） |
| `backend/test/github-oauth.test.ts` | 配置优先级、授权 URL、token 交换表单、回调服务器、命令安全测试 |
| `tests/auth-gate.test.ts` | 路由门禁断言：`RequireAuth` 包裹范围、未登录重定向、`/sign-in`、`/onboarding` 例外 |
| `tests/account-store-auth.test.ts` | `deriveAuthFlags`、`selectAuthState`、`AUTH_STATE_CHANGED_EVENT`、OAuth 命令封装 |

## 2. 配置模型

```
resolveGithubOAuthConfig(db) -> { clientId: string|null, clientSecret: string|null, source: 'env'|'settings'|null }
getGithubOAuthStatus(db)     -> { configured, clientIdConfigured, clientSecretConfigured, source }
```

| 凭据 | 环境变量（优先） | 设置键（KV `settings:values`） |
|---|---|---|
| Client ID | `GITHUB_OAUTH_CLIENT_ID` | `github.oauthClientId` |
| Client Secret | `GITHUB_OAUTH_CLIENT_SECRET` | `github.oauthClientSecret` |
| 回调端口（可选） | `GITHUB_OAUTH_CALLBACK_PORT`（默认 0 = 随机） | — |
| Web base 覆盖（测试/私有部署） | `GITHUB_WEB_BASE_URL`（仅 github.com） | — |

- `configured = clientIdConfigured && clientSecretConfigured`；浏览器 OAuth 启动前要求两者都存在。
- `source` 取 Client ID 与 Client Secret 中解析到的来源（env 优先）。
- `.env.example` 只给出空键名；真实值仅存在于部署环境的 `.env` / 环境变量（gitignored）。不同设备配置同一 OAuth App
  的凭据即可登录，仓库中不保存任何真实 ID/Secret。
- `github_oauth_config` 只返回布尔值与来源；Client Secret 从不进入日志、事件、命令响应或前端状态。

## 3. 命令协议

传输为 WS flat 协议：请求 `{ type, request_id, data }`，响应 `{ request_id, data }` 或
`{ request_id, error, error_code, data: null }`。

| 命令 | 参数 | 响应 `data` | 广播事件 |
|---|---|---|---|
| `github_oauth_start` | `{ host?: string }` | `{ started: true, authorizeUrl, state, redirectUri, opened, host }` | 失败时 `account_login_failed` |
| `github_oauth_status` | `{}` | `{ status: 'idle'\|'pending'\|'authorized'\|'error', account?, message?, host? }` | — |
| `github_oauth_config` | `{}` | `{ configured, clientIdConfigured, clientSecretConfigured, source }` | — |
| `cancel_github_auth` | `{ request_id?: string, device_code?: string }` | `{ cancelled: boolean }` | — |
| `logout_github` | `{}` | `{ ok: true }` | `github_logout_success`、`accounts_changed` |
| `list_accounts` | `{}` | `{ accounts, gist_sharing_unavailable_reason: null }` | — |

`github_oauth_start` 行为要点：

1. 解析配置；缺少 Client ID 或 Client Secret 抛 `github_oauth_not_configured`。
2. 取消并关闭已有 `PendingOAuthFlow`（含回调服务器）。
3. `startOAuthCallbackServer({ port: GITHUB_OAUTH_CALLBACK_PORT || 0 })`；监听失败抛 `github_oauth_callback_failed`。
4. `state = randomUUID()`；`buildGithubOAuthAuthorizeUrl` 拼出授权 URL（`client_id`、`redirect_uri`、`state`、
   `scope=repo read:user user:email read:org notifications`、`allow_signup=true`）。
5. `openSystemBrowser(authorizeUrl)`；打开失败仍返回 `opened: false` 与 `authorizeUrl`。
6. 后台等待回调（5 分钟超时）：校验 `error`/`code`/`state` → `exchangeGithubOAuthCode`（`POST /login/oauth/access_token`，
   `application/x-www-form-urlencoded`：`client_id`、`client_secret`、`code`、`redirect_uri`）→ `verifyGithubToken` →
   `upsertAccountFromIdentity` → 广播 `account_login_succeeded` + `accounts_changed`；任何分支最终 `close()` 回调服务器。

### 错误码

| 错误码 | 来源 |
|---|---|
| `github_oauth_not_configured` | 配置缺失 |
| `github_oauth_callback_failed` | 本地回调服务器启动失败 |
| `github_oauth_bad_code` | GitHub `bad_verification_code` |
| `github_oauth_bad_credentials` | GitHub `incorrect_client_credentials` |
| `github_oauth_error` | 其它 token 交换错误 |
| `github_network_error` | 网络不可达 |

## 4. 状态与事件

### 4.1 后端流程状态

`PendingOAuthFlow`（`backend/src/commands/accounts.ts`，进程内单实例，新的 `github_oauth_start` 会替换旧流程）：

| 字段 | 说明 |
|---|---|
| `state` | 本次登录随机 UUID，回调必须匹配 |
| `host` | 归一化后的 GitHub host（默认 `github.com`） |
| `redirectUri` | 本地回调地址 `http://127.0.0.1:<port>/oauth/github/callback` |
| `authorizeUrl` | GitHub 授权页 URL |
| `server` | `OAuthCallbackServer` 实例 |
| `status` | `'pending' \| 'authorized' \| 'error'` |
| `message?` | 失败原因（取消/拒绝/state 不匹配/换票错误） |
| `account?` | 成功后的公开账户（无 token） |
| `createdAt` | 创建时间 |

回调结果 `OAuthCallbackResult = { code, state, error, errorDescription }`；超时返回 `error: 'timeout'`。

### 4.2 账户事件（`ACCOUNT_EVENTS`）

| 事件 | 触发 | 载荷要点 |
|---|---|---|
| `account_login_succeeded` | 浏览器 OAuth / 设备码 / PAT 登录成功 | `{ type, account_id, kind, account }` |
| `account_login_failed` | 回调失败、换票失败、state 不匹配、设备码过期/错误 | `{ type, kind: 'github', message }` |
| `account_login_progress` | 设备码流程启动 | `{ type, kind, user_code, verification_uri, device_code, expires_in, interval }` |
| `accounts_changed` | 账户新增/更新/删除/切换默认/登出 | `{ type, accounts, gist_sharing_unavailable_reason }` |
| `github_logout_success` | `logout_github` | `{ type }` |
| `github_account_auth_refreshed` | `refresh_github_account_auth` 成功 | `{ type, account_id, request_id? }` |
| `account_removal_failed` | 删除不存在的账户 | `{ type, account_id, message }` |

前端 `bindAccountEvents()` 收到 `account_login_succeeded` 后重新请求 `list_accounts`（`requestAccountsList`），
并在事件处理中调用 `setAccountAuthRefreshed`；`GitHubBrowserLogin` 同时轮询 `github_oauth_status` 判定完成。

### 4.3 前端认证状态（`accountStore`）

- 已有字段：`accounts`、`accountsLoaded`、`isAuthenticated`、`user`、`defaultAccountId`、`authIssue`、`authError`、
  `isAuthenticating` 等。
- 派生字段（`deriveAuthFlags`，每次 `setState` 自动重算）：
  - `activeAccount`：默认账户 → 与 `user.login` 匹配的账户 → 首个账户 → `null`
  - `isAuthenticated`：`Boolean(user || activeAccount) && authIssue === null`
  - `authRequired`：`accountsLoaded && !isAuthenticated`
- `selectAuthState(state)` 返回快照 `{ isAuthenticated, accountsLoaded, authRequired, activeAccount, user }`。
- `isAuthenticated` / `accountsLoaded` / `authRequired` 变化时向 `window` 派发 `CustomEvent('copilot:auth-changed')`，
  `detail` 为上述快照。
- 封装：`requestGithubOAuthStart(host?)`（`github_oauth_start`，15s 超时）、`requestGithubOAuthStatus()`
  （`github_oauth_status`，5s 超时）、`requestCancelLogin()`、`signOutAll()`（= `requestLogoutGithub()`）。

### 4.4 门禁状态机（`RequireAuth` / `SignInGate`）

| 状态 | 条件 | 渲染/跳转 |
|---|---|---|
| 加载中 | `accountsLoaded === false` | `role="status"` 的 `Loading…` |
| 未登录 | `!isAuthenticated` 且无 `kind === 'github'` 账户 | `<Navigate to="/sign-in" replace state={{ from }} />` |
| 已登录（受保护路由） | 存在 github 账户或 `isAuthenticated` | 渲染 `<Outlet />` / children |
| 已登录（`/sign-in`） | `accountsLoaded && 已登录` | `<Navigate to={from 或 '/'} replace />` |
| 公开引导路由 | `/onboarding` | 不经过门禁，由引导守卫处理 |

`from` 只接受以单个 `/` 开头、非 `//`、非 `/sign-in` 的路径。

## 5. 安全要点

- 源码/默认设置/占位符/文档中没有任何真实 Client ID 或 Client Secret；`.env` 被 gitignore，`.env.example` 键值为空。
- 命令与事件中的账户一律经 `toPublicAccount` 去除 `token`；OAuth 流程不向渲染层返回 token 或 client secret。
- 回调只监听 `127.0.0.1`；`state` 必须匹配；5 分钟超时；流程替换、取消、登出、失败都会关闭回调服务器。
- 设置页自定义覆盖默认折叠、输入框始终从空开始、Client secret 为 password 类型；`github_oauth_config` 仅暴露布尔状态。
- Token 交换使用 `application/x-www-form-urlencoded`，与 GitHub OAuth App 规范一致。

## 6. 验证

```bash
npx tsc --noEmit -p backend/tsconfig.json
npx tsc --noEmit -p frontend/tsconfig.json
npx vitest run backend/test/github-oauth.test.ts tests/auth-gate.test.ts tests/account-store-auth.test.ts
```

手工验收见 [../research/50-login-design.md](../research/50-login-design.md) 第 5 节。
