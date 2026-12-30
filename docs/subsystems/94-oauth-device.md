# 94 — GitHub 设备码默认登录与浏览器 OAuth redirect_uri（subsystem）

## 职责与模块

| 文件 | 职责 |
|---|---|
| `backend/src/github/oauthConfig.ts` | OAuth 凭据解析（env > settings > builtin）、回调端口/redirect_uri 解析与校验、`browserAvailable`、状态/配置响应 |
| `backend/src/github/auth.ts` | Device Flow 启动/轮询（无 redirect_uri、无 client_secret）、浏览器 OAuth 授权 URL 构建与 code 交换、redirect_uri 错误映射 |
| `backend/src/github/oauthCallbackServer.ts` | 本地 `127.0.0.1` 回调服务器：固定或临时端口、可配置 path、state/code 回传 |
| `backend/src/commands/accounts.ts` | `github_oauth_start` / `github_oauth_status` / `github_oauth_config` / `cancel_github_auth` / `logout_github` 等账户命令 |
| `backend/src/github/index.ts` | 显式导出 OAuth 配置与回调服务器公共接口 |
| `shared/src/domain/accounts.ts` | `GithubOAuthConfigPayload`、`GithubOAuthFlowStatusPayload` 可选字段；命令名 `ACCOUNT_COMMANDS` 不变 |

## 环境变量

| 变量 | 默认 | 说明 |
|---|---|---|
| `GITHUB_OAUTH_CLIENT_ID` | 内置默认 | 覆盖 OAuth App client id；其次 `github.oauthClientId` 设置；最后内置默认 |
| `GITHUB_OAUTH_CLIENT_SECRET` | 内置默认 | 浏览器 OAuth code 交换用；设备码流程不需要 |
| `GITHUB_OAUTH_CALLBACK_PORT` | `53682` | 浏览器 OAuth 本地回调固定端口（1024–65535 整数） |
| `GITHUB_OAUTH_REDIRECT_URI` | `http://127.0.0.1:<port>/oauth/github/callback` | 必须与本地回调 host/port/path 一致，且已在 OAuth App 登记 |
| `GITHUB_OAUTH_BROWSER_DISABLED` | 未设置 | 设为 `1` 时 `browserAvailable=false` |

`backend/src/env.ts` 会把仓库根 `.env` / `.env.local` 与进程 cwd 下同名文件加载到 `process.env`（已有键不覆盖），上述变量无需额外解析。

## 流程

### 默认：Device Flow

1. `account_start_login` → `startDeviceAuthorization`：`POST https://github.com/login/device/code`，表单仅 `client_id`、`scope`。
2. 返回 `{ deviceCode, userCode, verificationUri, expiresIn, interval, host }` 并广播 `account_login_progress`。
3. 后台按 interval 轮询 `pollDeviceAccessToken`：`POST /login/oauth/access_token`，表单仅 `client_id`、`device_code`、`grant_type=urn:ietf:params:oauth:grant-type:device_code`；处理 `authorization_pending` / `slow_down` / `expired_token` / `access_denied` / `device_flow_disabled`。
4. 成功 → `GET /user` 校验身份 → upsert 账户 → 广播 `account_login_succeeded` + `accounts_changed`。

### 次要：浏览器 OAuth

1. `github_oauth_start`：解析 `resolveGithubOAuthRedirectConfig()`（非法抛 `github_oauth_redirect_uri_invalid`）→ 在配置端口/路径上启动 `startOAuthCallbackServer`（绑定失败抛 `github_oauth_callback_failed`）→ `buildGithubOAuthAuthorizeUrl` 带配置的 `redirect_uri` 与 `state` → 打开系统浏览器。
2. 浏览器回到本地回调，校验 `state`。
3. `exchangeGithubOAuthCode`：`POST /login/oauth/access_token`，表单 `client_id`、`client_secret`、`code`、`redirect_uri`。
4. GitHub 若返回 `redirect_uri_mismatch` / `invalid_redirect_uri` / 描述含 `redirect_uri`，抛 `GithubAuthError('...', 'github_oauth_redirect_uri_invalid', status)`，消息说明需在 OAuth App 登记该回调地址或改用设备码。
5. 流程状态：`github_oauth_status` → `{ status: 'pending' | 'authorized' | 'error', account?, message?, host?, redirectUri?, browserAvailable?, errorCode? }`；无流程时 `{ status: 'idle' }`。

## 命令契约

| 命令 | 响应 |
|---|---|
| `account_start_login` / `account_poll_login` | 默认设备码流程（不变） |
| `github_oauth_start` | `{ started: true, authorizeUrl, state, redirectUri, opened, host }`；错误码 `github_oauth_redirect_uri_invalid`、`github_oauth_callback_failed`、`github_oauth_not_configured` |
| `github_oauth_status` | 见上；失败时 `errorCode` 可为 `github_oauth_redirect_uri_invalid` 等 |
| `github_oauth_config` | `{ configured, clientIdConfigured, clientSecretConfigured, source, redirectUri, browserAvailable, redirectUriError? }`，绝不包含 client id/secret 值 |
| `cancel_github_auth` / `logout_github` | 清理设备码流程与 OAuth 回调服务器（不变） |

## 验收

- `npx vitest run tests/r9a-oauth.test.ts tests/github-oauth-flow.test.ts tests/login-gate-flow.test.ts`：53 passed。
- `npm run typecheck -w shared`、`npm run typecheck -w backend`：通过。
- 设备码请求体无 `redirect_uri`/`client_secret`；默认回调 `http://127.0.0.1:53682/oauth/github/callback`；非法 env 与 GitHub redirect_uri 类错误均映射 `github_oauth_redirect_uri_invalid` 并提示设备码；状态/配置响应不含凭据值。
- 遗留：`backend/test/github-oauth.test.ts` 两条旧断言待新契约更新（详见 `docs/research/94-oauth-device.md`）。
