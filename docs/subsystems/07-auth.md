# 07 — 登录 / 引导 / 账户（subsystem）

## 范围

| 文件 | 职责 |
|---|---|
| `shared/src/domain/accounts.ts` | 账户类型（公开视图含 `hasToken`，不含 `token`）、登录/轮询载荷类型、命令与事件常量、账户辅助函数 |
| `backend/src/github/auth.ts` | GitHub 认证核心：host 归一化、API/Web base URL、PAT 校验（`GET /user` + `GET /user/emails`）、OAuth Device Flow（`/login/device/code`、`/login/oauth/access_token`）、records `accounts` 账户存取与 token 脱敏 |
| `backend/src/commands/accounts.ts` | 真实账户命令：登录、设备码轮询、刷新授权、登出、删除/切换默认账户、组织列表、Azure CLI 账户、存储位置 |
| `frontend/src/stores/accountStore.ts` | 账户状态层、命令封装（`requestAccountsList`/`requestAccountLogin`/`requestSignInWithToken`/`requestPollLogin`/`requestRefreshAccountAuth`/`requestLogoutGithub` 等）、服务端事件绑定 |
| `frontend/src/features/auth/**` | `AccountAuthFlow`（add/refresh 设备码流）、`AccountDeviceCodeView`（原版抖动/复制/打开浏览器/120s 重试）、`AddAccountDialog`、`AccountSwitcherMenu`、`AccountSettingsSection`、`EnterpriseAccountForm`、`ManageAccountsButton`、`useDeviceLoginPolling` 等（已删除 bundle 中不存在的 `SignIn`） |
| `frontend/src/features/onboarding/**` | `WordReveal`、`OnboardingWaveCanvas`、`HolographicMona`、`StartupPermissionPrompt`、`onboardingStore` |
| `frontend/src/pages/OnboardingPage.tsx` | `/onboarding` 页面（默认导出），欢迎/企业/授权/仓库/体检/缺失订阅/缺失特性步骤；授权步骤为原版 `Or` 设备码视图并自动发起 `account_start_login` |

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

- `AccountAuthFlow`：对照 `AccountAuthFlow-B_TBG7Vj.js`；`add` 进入即发 `account_start_login`（企业 host 走 `host` 参数）；`refresh` 显示账户摘要与 `Refreshing` 徽标并发 `refresh_github_account_auth`；标题 `Add GitHub account` / `Update authorization` / `Authorization refreshed` / `Authorization failed`，错误内联条 + `Try again`，底部 `Cancel` / `Back to accounts`；卸载或切换请求时 50ms 防抖取消进行中的授权。
- `AccountDeviceCodeView`：对照 `AccountDeviceCodeView-5zYHDf2x.js`；8 次 50ms 设备码抖动、自动复制、`copying → copied → opening → opened → waiting` 状态机（800/1600/2500/250/400ms）、120s 后 `Issues with authorization? Try again`、仅 waiting 显示 `Open browser` / `Copy link`；通过 `useDeviceLoginPolling` 轮询 `account_poll_login`。
- `AddAccountDialog`：对照 `AddAccountDialog-DHVHpi3Y.js`；未开始时提示 `Click Authorize to get a device code, then enter it on GitHub.com.`（刷新模式 `Your GitHub authorization has expired, sign in again to continue.`），`Authorize` 发起设备码，`Cancel` 关闭并取消流程；新增账户数增加或刷新完成自动关闭。
- `AccountSwitcherMenu`：重建侧辅助菜单——列出账户切换默认、Add account、Manage accounts、Sign out；未登录显示 `Sign in to GitHub`。
- `AccountSettingsSection`：`Connected accounts` + `Repositories use the default account unless changed in repository settings.`；空态 `No connected accounts. Use Add account above to connect an account.`；Add account 菜单 GitHub.com（`Personal and enterprise accounts`）/ Enterprise Cloud / Enterprise Server；账户行 `Default` 徽章、`Set as default`（多账户时）、`Update authorization`、`Remove account`（最后一个 GitHub 账户走登出，确认文案 `Remove account for <name>?` + `You'll be signed out of the app.`）。
- `EnterpriseAccountForm`：校验并归一化企业地址，错误文案与 `enterprise-validate-url-BXMm3pvi.js` 一致，随后交由父级以 `host` 进入登录流程。
- `ManageAccountsButton`、`useAzureCliAccountSetup`、`Button`、`enterpriseUrl`、`icons`、`openExternalUrl` 保留原契约。

## 引导（`features/onboarding` + `pages/OnboardingPage.tsx`）

- 步骤：`welcome`、`enterprise`、`authorize`、`repositories`、`health-check`、`missing-features`、`missing-subscription`、`complete`，支持 `?step=<name>`。
- `welcome`：已登录显示 `Continue as @login` / `Use a different account`；未登录显示 `Sign in to GitHub` / GitHub Enterprise Cloud；提示 `Sign-in opens your default browser. Authorize the app there, then return here to continue.`；点击登录立即发起 `account_start_login` 并进入 `authorize`。
- `enterprise`：`onboarding-enterprise-address` 输入、1800ms 去抖与失焦校验、`Continue` / `Cancel`，提交后以 host 进入 `authorize`。
- `authorize`：原版 `Or` 设备码视图（标题在 `Opening <host> in your browser to authorize...` 与 `Authorize the app in your browser using this code.` 间切换、`Enter this code in your browser to authorize the app, then return here to continue.`、复制/打开浏览器/等待/120s 重试/`Authorization complete`、`Try again` / `Open browser` / `Copy link` / `Cancel`）；授权完成后 1200ms 自动推进（`copilotAccess === false` 进 `missing-subscription`，否则 `repositories`）；取消调用 `cancel_github_auth` 并清空状态回到 `welcome`。
- `repositories`：标题 `Connect your work. Start with a local folder or a repository.`；`Clone location` 来自 `get_storage_location`；`Browse GitHub...` 弹层内读取真实 `list_repositories`（加载/空态/错误重试）；`Local folders and repositories` 说明、`Use a different account`、`Continue` / `Skip`。
- `health-check`：标题 `Running a quick health check.`；行 `Copilot Runtime`、`GitHub auth`、`Git`、`Storage`，其中 `GitHub auth` 来自真实 `list_accounts`、`Storage` 来自 `get_storage_location`，`Copilot Runtime` / `Git` 如实显示 `Not found`；提示 `All health checks passed.` / `Some health checks need attention.` / `Unable to run diagnostics. Check again to retry.`；`Continue` / `Back` / `Check again`。
- `missing-features`：`Your administrator needs to enable the GitHub Copilot app.` + `Open Copilot settings`（外开 `https://<host>/settings/copilot/features`）/ `Sign out`。
- `missing-subscription`：`You need an active GitHub Copilot subscription to use the app.` + `See subscriptions`（外开 `https://gh.io/github-app-plans`）/ `Sign out`。
- 全局快捷键：`Escape` 完成引导返回 `/`；`Mod+d` 进入登录步骤；`Mod+e` 企业云步骤。
- 错误横幅：非 welcome/enterprise 步骤的 `authError` 在顶部显示并可跳转 `Run health check`。
- 进入 `complete` 调用 `completeOnboarding()` 后 360ms 导航 `/`。

## 验证

- `npx tsc --noEmit -p shared/tsconfig.json` 通过；`backend`、`frontend` 中本切片文件 0 错误。
- 本地假 GitHub 服务器冒烟（Node `http` + 临时脚本）：旧演示账户被清理、无效 PAT 抛 `github_unauthorized`、有效 PAT upsert 并返回 `hasToken`（响应不含 token 明文、SQLite 存 token）、`list_account_orgs` 读真实 `/user/orgs`、`refresh_github_account_auth` 重新 `/user` 校验、设备码 `account_start_login` → `account_poll_login` 由 pending 到 authorized 并广播事件、`logout_github` 清空、缺 OAuth client_id 返回 `github_oauth_not_configured`——全部通过。
