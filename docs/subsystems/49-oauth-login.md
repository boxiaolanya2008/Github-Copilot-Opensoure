# Subsystem 49 — GitHub OAuth 登录（配置收口）

GitHub 登录的浏览器 OAuth 与设备码（device flow）统一配置解析、状态查询与本地回调服务器流程。按用户明确要求，后端内置默认 OAuth App 凭据（`DEFAULT_OAUTH_CLIENT_ID` / `DEFAULT_OAUTH_CLIENT_SECRET`），任何设备无需 `.env` 即可开箱登录；部署方仍可通过环境变量或设置项覆盖。

## 文件

| 路径 | 作用 |
|---|---|
| `backend/src/github/oauthConfig.ts` | 统一解析 OAuth 配置：`resolveGithubOAuthConfig(db)`、`getGithubOAuthStatus(db)` |
| `backend/src/github/auth.ts` | 设备码与浏览器 OAuth 的授权 URL、token 交换、账户存储；`getGithubOAuthStatus` 转出 |
| `backend/src/github/oauthCallbackServer.ts` | `127.0.0.1` 本地回环回调服务器（默认路径 `/oauth/github/callback`） |
| `backend/src/commands/accounts.ts` | 命令注册：`github_oauth_start` / `github_oauth_status` / `github_oauth_config` / `cancel_github_auth` / `logout_github` |
| `shared/src/domain/accounts.ts` | `ACCOUNT_COMMANDS.githubOAuthConfig = 'github_oauth_config'` |
| `backend/test/github-oauth.test.ts` | 配置优先级、授权 URL、token 交换表单、错误码、回调服务器、命令安全 |
| `docs/subsystems/49-oauth-login.md` | 本文档 |

## 配置方式

优先级：环境变量 > 设置（`settings:values` KV 中的 `github.oauthClientId` / `github.oauthClientSecret`）> 内置默认 OAuth App（`backend/src/github/oauthConfig.ts` 的 `DEFAULT_OAUTH_CLIENT_ID` / `DEFAULT_OAUTH_CLIENT_SECRET`）。两个凭据分别按该优先级解析；未配置的干净设备 `source` 为 `builtin`，`configured` 为 `true`。

| 来源 | Client ID | Client Secret |
|---|---|---|
| `.env` / 进程环境（覆盖用） | `GITHUB_OAUTH_CLIENT_ID` | `GITHUB_OAUTH_CLIENT_SECRET` |
| 设置项（覆盖用） | `github.oauthClientId` | `github.oauthClientSecret` |
| 内置默认（开箱可用） | `DEFAULT_OAUTH_CLIENT_ID` | `DEFAULT_OAUTH_CLIENT_SECRET` |
| 可选回调端口 | `GITHUB_OAUTH_CALLBACK_PORT`（默认随机端口） | — |

`.env` 已 gitignore；`.env.example` 仅给出空键名。后端启动时由 `backend/src/env.ts` 加载 `.env` / `.env.local`，不覆盖已有环境变量。前端与 shared 源码不保存任何凭据字面量，设置页在内置默认下显示 `Configured by the app`。

默认 OAuth App 的 Authorization callback URL 需覆盖本地回调地址 `http://127.0.0.1:<port>/oauth/github/callback`（可用 `GITHUB_OAUTH_CALLBACK_PORT` 固定端口）。部署方若要使用自己的 OAuth App，在 GitHub 创建后通过环境变量或设置项覆盖即可。

## 状态对象

`resolveGithubOAuthConfig(db)` → `{ clientId, clientSecret, source: 'env' | 'settings' | 'builtin' | null }`，仅后端内部使用。

`getGithubOAuthStatus(db)` / 命令 `github_oauth_config` 只返回配置布尔状态与来源（不含凭据值，`source` 可为 `env`、`settings`、`builtin` 或 `null`）：

```json
{ "configured": true, "clientIdConfigured": true, "clientSecretConfigured": true, "source": "builtin" }
```

`configured` 为 `clientIdConfigured && clientSecretConfigured`（浏览器 OAuth 需要两者；设备码仅需 client id）。设备码流程与浏览器 OAuth 流程共用同一配置解析。

## 命令与流程

- `github_oauth_start`（参数可选 `host`）：先校验配置，缺失时抛 `github_oauth_not_configured`；再取消并关闭已有流程与回调服务器，启动 `127.0.0.1` 回调服务器，生成随机 `state`，拼出 `https://<host>/login/oauth/authorize`（`client_id`、`redirect_uri`、`state`、`scope=repo read:user user:email read:org notifications`、`allow_signup=true`）并打开系统浏览器。返回 `{ started, authorizeUrl, state, redirectUri, opened, host }`。
- `github_oauth_status`：返回 `{ status: 'idle' | 'pending' | 'authorized' | 'error', account?, message?, host? }`。
- `github_oauth_config`：返回上述状态对象。
- `cancel_github_auth`：取消设备码流程并关闭浏览器 OAuth 回调服务器，返回 `{ cancelled }`；重复调用安全。
- `logout_github`：取消设备码流程、关闭并清空浏览器 OAuth 流程、清空已存账户并广播登出事件。

回调处理：`state` 必须与发起时一致，否则报错 “GitHub authorization state did not match”；5 分钟无回调超时；token 交换表单字段为 `client_id`、`client_secret`、`code`、`redirect_uri`。错误码映射：`bad_verification_code` → `github_oauth_bad_code`，`incorrect_client_credentials` → `github_oauth_bad_credentials`，其他 → `github_oauth_error`，网络失败 → `github_network_error`，未配置 → `github_oauth_not_configured`。任何分支都会 `close()` 本地回调服务器。

## 端点（GitHub）

- 授权页：`{webBase}/login/oauth/authorize`
- Token 交换：`POST {webBase}/login/oauth/access_token`（`Accept: application/json`）
- 设备码：`POST {webBase}/login/device/code`，轮询同上 token 端点

`webBase` 对 github.com 可由 `GITHUB_WEB_BASE_URL` 覆盖（测试/私有部署）；GHES 主机使用 `https://<host>`。

## 安全注意

- Client Secret 只用于后端向 GitHub 发起的 token 交换请求，绝不写入日志、广播事件、命令返回值或前端状态。
- `github_oauth_config` 只返回布尔配置状态与来源，不返回值本身。
- `state` 使用 `randomUUID()` 每次生成，回调校验不匹配即失败；回调服务器只监听 `127.0.0.1`。
- 内置默认 OAuth App 凭据按用户要求硬编码在后端 `oauthConfig.ts` 中；公开仓库会暴露 Client ID 与 Client Secret，存在被滥用风险，部署方应通过 `GITHUB_OAUTH_CLIENT_ID` / `GITHUB_OAUTH_CLIENT_SECRET` 环境变量覆盖为自己的 App。凭据不进入前端/shared 源码，也不默认存入 SQLite（仅在用户主动写入设置时存入 KV）。
- 卸载/退出、重新发起登录、登出与异常失败都会关闭本地回调服务器。

## 验证

- `npx tsc --noEmit -p backend/tsconfig.json`
- `npx vitest run backend/test/github-oauth.test.ts tests/github-oauth-flow.test.ts tests/login-gate-flow.test.ts`
- `node scripts/smoke-login-gate.mjs`
