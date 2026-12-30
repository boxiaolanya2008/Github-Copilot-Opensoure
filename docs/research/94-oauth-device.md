# 94 — 第九轮 A 域：GitHub 设备码默认流程与浏览器 OAuth redirect_uri（research）

## 结论

- 登录的默认路径是 GitHub OAuth **Device Flow**（`POST /login/device/code` + `POST /login/oauth/access_token` 带 `grant_type=urn:ietf:params:oauth:grant-type:device_code`）。它只需要 `client_id`，**不发送 `redirect_uri`，也不依赖 `client_secret`**；因此不受 OAuth App 回调地址登记影响。
- 浏览器 OAuth（`/login/oauth/authorize` → 本地回调 → `code` 交换）作为次要路径保留，需要 `client_secret`，且 `redirect_uri` 必须与 GitHub OAuth App 中登记的 Authorization callback URL 完全一致。仓库内无法替用户修改 GitHub App 侧配置，所以后端做了三件事：
  1. 回调地址可配置：`GITHUB_OAUTH_CALLBACK_PORT`（默认 `53682`）与 `GITHUB_OAUTH_REDIRECT_URI`（必须指向本机回调，默认 `http://127.0.0.1:53682/oauth/github/callback`）。
  2. 配置非法直接返回稳定错误码 `github_oauth_redirect_uri_invalid`，提示期望的本机回调地址与设备码替代方案。
  3. token 交换遇到 `redirect_uri_mismatch` / `invalid_redirect_uri` / 描述含 `redirect_uri` 时统一映射为 `github_oauth_redirect_uri_invalid`，提示去 OAuth App 登记回调地址或改用设备码。

## 源码对照

| 位置 | 变更 |
|---|---|
| `backend/src/github/oauthConfig.ts` | 新增 `GITHUB_OAUTH_CALLBACK_PORT_ENV`、`GITHUB_OAUTH_REDIRECT_URI_ENV`、`DEFAULT_OAUTH_CALLBACK_PORT=53682`、`DEFAULT_OAUTH_CALLBACK_PATH='/oauth/github/callback'`、`OAUTH_REDIRECT_URI_INVALID_CODE='github_oauth_redirect_uri_invalid'`、`GithubOAuthRedirectUriError`、`parseGithubOAuthCallbackPort`、`resolveGithubOAuthRedirectConfig`、`isGithubOAuthBrowserAvailable`、`getGithubOAuthConfigStatus`。保留 `DEFAULT_OAUTH_CLIENT_ID` / `DEFAULT_OAUTH_CLIENT_SECRET` 内置默认凭据与 `resolveGithubOAuthConfig` / `getGithubOAuthStatus` 原有形状。 |
| `backend/src/github/auth.ts` | `buildGithubOAuthAuthorizeUrl` / `exchangeGithubOAuthCode` 的 `redirectUri` 改为可选，缺省取 `resolveGithubOAuthRedirectConfig().redirectUri`；交换响应命中 redirect_uri 类错误时抛 `GithubAuthError(..., 'github_oauth_redirect_uri_invalid', status)`。设备码 `startDeviceAuthorization` / `pollDeviceAccessToken` 请求体保持仅 `client_id`/`scope` 与 `client_id`/`device_code`/`grant_type`。 |
| `backend/src/github/oauthCallbackServer.ts` | 支持固定端口与自定义 `path`（自动补前导 `/`）；返回 `port`、`path`；新增 `normalizeOAuthCallbackPath`、`buildOAuthCallbackRedirectUri`（监听 `0.0.0.0`/`::` 时回调地址用 `127.0.0.1`）。 |
| `backend/src/commands/accounts.ts` | `github_oauth_start` 先解析回调配置（非法即 `github_oauth_redirect_uri_invalid`），再以固定端口/路径启动本地回调服务器，授权与 token 交换使用配置的 `redirectUri`；服务器绑定失败给出端口占用/环境变量/设备码提示（`github_oauth_callback_failed`）；`github_oauth_status` 在存在流程时附带 `redirectUri`、`browserAvailable`，失败时附带 `errorCode`；`github_oauth_config` 返回 `getGithubOAuthConfigStatus(db)`（含 `redirectUri`、`browserAvailable`，非法配置时为 `redirectUri: null` + `redirectUriError`）。 |
| `backend/src/github/index.ts` | 显式再导出 OAuth 配置与回调服务器的公共接口（避免与 `shared/src/domain/github.ts` 的 `normalizeGithubHost` 等同名冲突，不使用 `export *`）。 |
| `shared/src/domain/accounts.ts` | 新增 `GithubOAuthConfigSource`、`GithubOAuthConfigPayload`、`GithubOAuthFlowStatusPayload`（`redirectUri?`、`browserAvailable?`、`errorCode?`、`redirectUriError?` 可选字段）；`ACCOUNT_COMMANDS` 名称不变。 |

## redirect_uri 校验规则

- `GITHUB_OAUTH_CALLBACK_PORT`：空 → 默认 `53682`；必须为 1024–65535 的十进制整数，否则 `github_oauth_redirect_uri_invalid`。
- `GITHUB_OAUTH_REDIRECT_URI`：空 → `http://127.0.0.1:<port>/oauth/github/callback`。非空时必须满足：
  - `http:` 协议；
  - host 为 `127.0.0.1` 或 `localhost`；
  - port 与 `GITHUB_OAUTH_CALLBACK_PORT` 一致（未设置则 `53682`）；
  - path 为 `/oauth/github/callback`；
  - 不带用户名密码、查询串、hash。
- 任一不满足即抛 `GithubOAuthRedirectUriError`（`code: 'github_oauth_redirect_uri_invalid'`），消息包含期望的本机回调地址、需在 OAuth App 登记该 URL 的说明以及设备码替代提示。

## 错误码

| 错误码 | 触发场景 |
|---|---|
| `github_oauth_redirect_uri_invalid` | 回调环境变量非法；GitHub 交换 token 返回 `redirect_uri_mismatch` / `invalid_redirect_uri` 或描述/错误字段含 `redirect_uri` |
| `github_oauth_callback_failed` | 固定回调端口无法绑定（被占用/无权限） |
| `github_oauth_not_configured` | 浏览器 OAuth 缺少 client_id / client_secret（内置默认凭据存在时仅在显式覆盖为空时出现） |
| `github_oauth_bad_code` / `github_oauth_bad_credentials` / `github_oauth_error` / `github_network_error` | 原有 token 交换与网络错误映射 |

## 状态/配置响应（不泄露凭据）

- `getGithubOAuthStatus(db)` / `resolveGithubOAuthConfig(db)` 保持原字段（`configured`、`clientIdConfigured`、`clientSecretConfigured`、`source` / `clientId`、`clientSecret`、`source`），`tests/login-gate-flow.test.ts` 与 `backend/test/github-oauth.test.ts` 的形状断言依赖。
- `github_oauth_config` 返回 {configured, clientIdConfigured, clientSecretConfigured, source, redirectUri, browserAvailable, redirectUriError?}，不含 client id/secret 值。
- `github_oauth_status`：`idle` 仍为 `{ status: 'idle' }`；存在流程时额外返回 `redirectUri`、`browserAvailable`，失败时 `errorCode`。
- `browserAvailable`：`CI=true`、`GITHUB_OAUTH_BROWSER_DISABLED=1` 或 Linux 无 `DISPLAY`/`WAYLAND_DISPLAY` 时为 `false`，否则 `true`。

## 测试

- `tests/r9a-oauth.test.ts`（新增）：mock fetch 验证设备码 start/poll 请求体不含 `redirect_uri`/`client_secret`；固定端口默认值与 `GITHUB_OAUTH_CALLBACK_PORT`；`GITHUB_OAUTH_REDIRECT_URI` 合法/非法矩阵；`github_oauth_config` 返回 `redirectUri`/`browserAvailable`/`redirectUriError` 且不泄露凭据；token 交换错误映射与非法 env 提前拒绝；本地回调服务器固定端口与自定义 path。
- 回归：`tests/github-oauth-flow.test.ts`、`tests/login-gate-flow.test.ts` 全部通过。

## 已知遗留

- `backend/test/github-oauth.test.ts` 有两条旧断言与本任务新契约冲突（属旧测试，不在本任务 files_owned）：`exchangeGithubOAuthCode` 对 `redirect_uri_mismatch` 仍期望 `github_oauth_error` + 原 description；`github_oauth_config` 仍期望精确 4 字段。合并后需由协调者/测试 owner 按新契约更新这两条断言。
