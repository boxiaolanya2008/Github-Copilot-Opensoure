# 07 — 登录 / 引导 / 账户（subsystem）

## 范围

| 文件 | 职责 |
|---|---|
| `shared/src/domain/accounts.ts` | 账户类型（公开视图含 `hasToken`，不含 `token`）、登录/轮询载荷类型、命令与事件常量、账户辅助函数 |
| `backend/src/github/auth.ts` | GitHub 认证核心：host 归一化、API/Web base URL、PAT 校验（`GET /user` + `GET /user/emails`）、OAuth Device Flow（`/login/device/code`、`/login/oauth/access_token`）、records `accounts` 账户存取与 token 脱敏 |
| `backend/src/commands/accounts.ts` | 真实账户命令：登录、设备码轮询、刷新授权、登出、删除/切换默认账户、组织列表、Azure CLI 账户、存储位置 |
| `frontend/src/stores/accountStore.ts` | 账户状态层、命令封装（`requestAccountsList`/`requestAccountLogin`/`requestSignInWithToken`/`requestPollLogin`/`requestRefreshAccountAuth`/`requestLogoutGithub` 等）、服务端事件绑定 |
| `frontend/src/features/auth/**` | `SignIn`（设备码/PAT 二选一）、`AccountDeviceCodeView`（真实 user_code/verification_uri、复制、倒计时、过期重试、轮询）、`AddAccountDialog`、`AccountSwitcherMenu`、`AccountAuthFlow`、`AccountSettingsSection`、`EnterpriseAccountForm`、`ManageAccountsButton`、`useDeviceLoginPolling` 等 |
| `frontend/src/features/onboarding/**` | `WordReveal`、`OnboardingWaveCanvas`、`HolographicMona`、`StartupPermissionPrompt`、`onboardingStore` |
| `frontend/src/pages/OnboardingPage.tsx` | `/onboarding` 页面（默认导出），登录步骤使用真实 `SignIn`，仓库步骤读取真实 `list_repositories` |

## 存储契约（records collection `accounts`）

记录字段：`{ id, kind:'github', login, name, avatarUrl, host, email?, token, isDefault, createdAt, updatedAt, isCurrentAppToken? }`。

- `token` 只写入本地 SQLite `records.accounts`；所有命令响应与广播事件中的账户都经过 `toPublicAccount()` 去除 `token` 并附加 `hasToken: true`。
- `isDefault` 始终唯一；删除默认账户或首次登录时自动归一化。
- 读取时忽略并清理历史演示/无 token 的旧记录（例如旧 `seed` 的 `acc_octocat`）。

## GitHub 认证（`backend/src/github/auth.ts`）

- host 归一化：去掉协议与路径，默认 `github.com`。
- API base：`github.com` → `https://api.github.com`；`*.ghe.com` → `https://api.<host>`；其它 GHES → `https://<host>/api/v3`。
- Web/OAuth base：`github.com` → `https://github.com`；其它 → `https://<host>`。
- 测试/本地假服务可通过 `GITHUB_API_BASE_URL`、`GITHUB_WEB_BASE_URL` 覆盖 github.com 的 API/Web base。
- OAuth client_id：设置 `github.oauthClientId`（kv `settings:values`）或环境变量 `GITHUB_OAUTH_CLIENT_ID`；未配置时抛出 `github_oauth_not_configured` 可读错误，引导改用 PAT。
- 错误码：`github_unauthorized`（401）、`github_forbidden`（403）、`github_rate_limited`（403 remaining=0 / 429）、`github_not_found`（404）、`github_error`（422/其它）、`github_network_error`（网络不可达）、`github_oauth_not_configured`、`github_oauth_error`。
- PAT 校验：`GET /user` 后尽力读取 `GET /user/emails` 取 primary/verified 邮箱（403/404 忽略）。

## 后端命令（`backend/src/commands/accounts.ts`，均以 `registry.has` 守卫防重名）

| 命令 | 参数 | 响应 / 行为 |
|---|---|---|
| `list_accounts`（别名 `accounts_list`） | — | `{ accounts, gist_sharing_unavailable_reason: null }`，不写种子、无演示账户 |
| `account_sign_in`（别名 `accounts_sign_in`/`accounts_add` 带 token 时） | `host?`, `token` | 真实校验 PAT → upsert 账户 → 广播 `account_login_succeeded` + `accounts_changed` → `{ account, accounts, gist_sharing_unavailable_reason }` |
| `account_start_login`（别名 `accounts_add`/`accounts_sign_in` 无 token 时） | `host?`, `kind?` | 读取 client_id 后请求 GitHub Device Flow → 启动后台轮询 → 广播 `account_login_progress` → `{ started, deviceCode, userCode, verificationUri, expiresIn, interval, host }` |
| `account_poll_login` | `device_code?`（或 `deviceCode`）, `host?` | 返回流程状态 `{ status: 'pending'|'authorized'|'expired'|'error', account?, message? }`；必要时触发一次 GitHub 轮询（节流） |
| `refresh_github_account_auth` | `account_id`, `request_id?` | 以存储 token 重新 `GET /user` 校验；成功更新资料并广播 `github_account_auth_refreshed` + `account_login_succeeded` + `accounts_changed`，返回 `{ started, account }`；失败广播 `account_login_failed` 返回 `{ started:false, message }` |
| `cancel_github_auth` | `request_id?`/`device_code?` | 停止设备码流程/定时器，返回 `{ cancelled }` |
| `logout_github` | — | 清空流程与全部账户，广播 `github_logout_success` 与空 `accounts_changed`，返回 `{ ok: true }` |
| `remove_account`（别名 `accounts_remove`） | `account_id` | 删除并重选默认账户，广播 `accounts_changed`，返回 `{ removed: true, accounts, ... }`；不存在广播 `account_removal_failed` 并抛 `not_found` |
| `set_default_github_account`（别名 `accounts_switch`） | `account_id` | 切换默认账户，广播 `accounts_changed` |
| `get_github_account_auth_statuses` | — | `{ statuses: [{ accountId, status: 'ok'|'missing_token' }] }` |
| `get_account_quota` | `account_id?` | 无真实 Copilot 额度接口，返回空值（`has_quota: null`, `usage: null`, `reset_date: null`），不伪造额度 |
| `list_account_orgs` | `account_id?` | 真实 `GET /user/orgs?per_page=100`，无账户返回 `{ orgs: [] }` |
| `resolve_azure_cli_account` | `base_url` | 执行 `az account show --output json` 解析真实 `user.name`/`tenantId`；CLI 不可用/未登录返回可读错误 |
| `cancel_resolve_azure_cli_account` | — | `{ cancelled: true }` |
| `get_storage_location` / `update_storage_location` | `path?` | kv `storage_location` 读写，默认 `~/Copilot`，广播 `storage_location` |

设备码流程状态保存在进程内存（10 分钟清理），后台按 `interval` 轮询 GitHub：`authorization_pending`/`slow_down` 继续等待，`expired_token` 标记过期并广播 `account_login_failed`，`access_denied`/`device_flow_disabled` 等标记错误，成功后校验 `/user`、upsert 账户并广播 `account_login_succeeded` + `accounts_changed`。

## 前端状态层（`frontend/src/stores/accountStore.ts`）

- 状态字段：账户列表、`accountsLoaded`、`isAuthenticating`、`userCode`、`verificationUri`、`loginExpiresAt`、`authError`、默认账户/用户、认证问题等。
- 命令封装：`requestAccountsList`、`requestAccountLogin(kind, host?)`（成功后写入真实设备码与过期时间）、`requestSignInWithToken(host, token)`、`requestPollLogin(deviceCode?, host?)`、`requestCancelLogin`、`requestRemoveAccount`、`requestSetDefaultAccount`、`requestRefreshAccountAuth`、`requestLogoutGithub`。
- `bindAccountEvents()`：处理 `accounts_list`/`accounts_changed`/`account_login_progress`/`account_login_succeeded`/`account_login_failed`/`github_account_auth_refreshed`/`github_logout_success`/`account_removal_failed`/`account_profile_updated`。

## 前端组件（`features/auth`）

- `SignIn`：设备码与个人令牌两种方式二选一；设备码方式调用 `account_start_login` 并渲染 `AccountDeviceCodeView`；PAT 方式密码输入调用 `account_sign_in`；真实错误展示；自身绑定账户事件。
- `AccountDeviceCodeView`：只显示后端返回的真实 `user_code` 与 `verification_uri`（无随机假设备码）；自动复制与打开浏览器、`Copy code` / `Copy link` / `Open browser`、剩余有效期倒计时（来自 `loginExpiresAt`）、过期提示与 `Try again`、120s 等待重试；内部通过 `useDeviceLoginPolling` 轮询 `account_poll_login`。
- `AccountAuthFlow`：`add` 模式渲染 `SignIn(host)`；`refresh` 模式显示账户摘要、重新校验存储 token（`refresh_github_account_auth`）或重新登录。
- `AddAccountDialog`：添加模式提供 PAT / 设备码二选一；刷新模式可重新校验已有 token 或重新登录；关闭时取消进行中的流程并清理状态。
- `AccountSwitcherMenu`：侧边栏/页头账户切换菜单——列出账户切换默认、Add account、Manage accounts、Sign out；未登录显示 `Sign in to GitHub`。
- `AccountSettingsSection`：真实登录状态（`Signed in as @login` 或 `Not signed in` 空态）、Add account 菜单仅 GitHub.com / Enterprise Cloud / Enterprise Server、账户行显示 `Default`/`Signed in`/token 缺失告警、设为默认、Update authorization、Remove account（最后一个账户走登出）、Sign out。
- `EnterpriseAccountForm`：只校验并归一化企业地址，随后交由父级以 `host` 进入真实登录流程。
- `ManageAccountsButton`、`useAzureCliAccountSetup`、`Button`、`enterpriseUrl`、`icons` 保留原契约。

## 引导（`features/onboarding` + `pages/OnboardingPage.tsx`）

- 步骤：`welcome`、`enterprise`、`authorize`、`repositories`、`health-check`、`missing-features`、`complete`，支持 `?step=<name>`。
- `welcome`：已登录显示 `Continue as @login` / `Use a different account`；未登录显示 `Sign in to GitHub` / GitHub Enterprise Cloud；登录进入 `authorize`。
- `authorize`：渲染真实 `SignIn`（设备码或 PAT），成功后自动进入 `repositories`；取消时调用 `cancel_github_auth` 并清空状态回到 `welcome`。
- `repositories`：`Clone location` 来自 `get_storage_location`；仓库列表来自真实 `list_repositories`（加载/空态/错误重试，无内置示例仓库）；无示例仓库假数据。
- `health-check`：真实调用 `requestAccountsList` 展示 GitHub 认证状态与后端连接状态，无伪造运行时/版本状态。
- `missing-features`：保留订阅缺失文案与 `Open Copilot settings` / `Sign out`（真实调 `logout_github`）。
- 全局快捷键：`Escape` 完成引导返回 `/`；`Mod+d` 进入登录步骤；`Mod+e` 企业云步骤。
- 进入 `complete` 调用 `completeOnboarding()` 后 360ms 导航 `/`。

## 验证

- `npx tsc --noEmit -p shared/tsconfig.json` 通过；`backend`、`frontend` 中本切片文件 0 错误。
- 本地假 GitHub 服务器冒烟（Node `http` + 临时脚本）：旧演示账户被清理、无效 PAT 抛 `github_unauthorized`、有效 PAT upsert 并返回 `hasToken`（响应不含 token 明文、SQLite 存 token）、`list_account_orgs` 读真实 `/user/orgs`、`refresh_github_account_auth` 重新 `/user` 校验、设备码 `account_start_login` → `account_poll_login` 由 pending 到 authorized 并广播事件、`logout_github` 清空、缺 OAuth client_id 返回 `github_oauth_not_configured`——全部通过。
