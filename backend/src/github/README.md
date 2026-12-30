# backend/src/github

GitHub 数据访问层与认证层：从 SQLite `records` 表读取仓库/Issue/PR/提交/用户数据，空集合时回退确定性演示数据，并提供 60 秒 TTL 缓存；同时提供 GitHub OAuth 设备码流程与本地回调服务器。

- `index.ts`：导出共享 GitHub 领域类型与 `createGithubClient({ db, cacheTtlMs? })`，并显式再导出 OAuth 配置与回调服务器接口
- `client.ts` / `cache.ts`：GitHub API 客户端与 TTL 缓存
- `normalize.ts`：记录字段归一化（兼容 camelCase / snake_case）
- `auth.ts`：device flow（`startDeviceAuthorization` / `pollDeviceAccessToken`，不发送 `redirect_uri`、不依赖 `client_secret`）、浏览器 OAuth（`buildGithubOAuthAuthorizeUrl` / `exchangeGithubOAuthCode`，`redirect_uri` 类错误映射为 `github_oauth_redirect_uri_invalid`）、PAT 校验与账户存取
- `oauthConfig.ts`：OAuth 凭据解析（env > settings > builtin 默认凭据）、`GITHUB_OAUTH_CALLBACK_PORT` / `GITHUB_OAUTH_REDIRECT_URI` 解析与校验（默认 `http://127.0.0.1:53682/oauth/github/callback`）、`browserAvailable`、状态/配置对象（不暴露凭据值）
- `oauthCallbackServer.ts`：`127.0.0.1` 本地回调服务器，支持固定/临时端口与自定义 `path`

本模块不直接注册 RPC 命令，由 `backend/src/commands/accounts.ts` 调用。相关文档：`docs/research/94-oauth-device.md`、`docs/subsystems/94-oauth-device.md`。
