# features/cloudAuth

云端同步（cloud sync）浏览器会话与 `myapp://auth/callback` 自定义协议深链处理（含 `state` 校验）。

## 两层登录语义

应用登录与云端同步是两个独立的层，界面与代码都不得混为一谈：

| 层 | 作用 | 命令 | 组件 | 凭据 |
| --- | --- | --- | --- | --- |
| GitHub OAuth（应用登录） | 决定谁在使用本应用，登录后写入本地账户表 | `github_oauth_start` / `github_oauth_status` / `cancel_github_auth` | `features/auth/GitHubBrowserLogin` | 由应用统一配置：`.env` 的 `GITHUB_OAUTH_CLIENT_ID` / `GITHUB_OAUTH_CLIENT_SECRET` 或设置项 `github.oauthClientId` / `github.oauthClientSecret`；源码与 UI 不硬编码、不回显 client id/secret |
| kcool.work 云端会话 | 仅用于云端项目/工作流/运行记录同步，不决定应用登录 | `cloud_auth_start` / `cloud_auth_complete` / `cloud_auth_cancel` | `features/cloudAuth/CloudBrowserLogin` | 后端 `cloud_auth_start` 生成的一次性 `state` + 浏览器回调 ticket |

`CloudBrowserLogin` 在新 UI 中是「云端同步」次要能力：

- 未登录 GitHub 时，主按钮为 `Sign in with GitHub`，优先走 `GitHubBrowserLogin` 的 OAuth 流程（可传 `onRequestGitHubSignIn` 让宿主页直接打开自己的 GitHub 登录入口；未传时在当前区块内联展开 `GitHubBrowserLogin`）。
- 已登录 GitHub 时显示当前 GitHub 账户，并提供 `Connect cloud sync` 次要按钮；未登录时云端浏览器会话折叠在 `Connect cloud sync in browser instead` 之后。
- 界面文案不再要求用户理解 kcool.work；授权 URL 仅在等待期间作为「浏览器未自动打开」的备用链接展示。
- 后端未配置 GitHub OAuth 时，`GitHubBrowserLogin` 只显示后端返回的可读错误（提示设置 `GITHUB_OAUTH_CLIENT_ID` / `GITHUB_OAUTH_CLIENT_SECRET` 或 `github.oauthClientId`），不会显示任何硬编码 client id。

## 云端同步流程

1. 用户点击 `Connect cloud sync`，前端调用后端命令 `cloud_auth_start`。
2. 后端生成 `state` 并返回 `authUrl`（`https://kcool.work/index.php?return=myapp%3A%2F%2Fauth%2Fcallback&state=<state>`），同时尝试拉起系统浏览器；若返回 `opened: false`，前端调用 `lib/native.ts` 的 `openExternalUrl(authUrl)` 用 `window.open` 兜底。界面在等待期间显示该链接和 `Open browser again` 按钮；`cloudAuthStore` 保存返回的 `state` 到 `pendingState`。
3. 用户在浏览器完成授权，kcool.work 换取 token 与用户信息后生成一次性 ticket，并 302 到 `myapp://auth/callback?ticket=xxx&state=<state>`。
4. App 通过 `registerCloudAuthDeepLink` 捕获回调：监听 `window` 的 `myapp://` 自定义事件、`BroadcastChannel('myapp-auth')`、`localStorage['myapp:auth:callback']` 的 `storage` 事件、Tauri `deep-link://new-url`（若存在），以及 `window.location.search` 中 `?ticket=` / `?code=&state=` 的兜底。各来源按 ticket 去重（5 秒窗口）。回调 URL 保留 `/callback` 路径与 `state` 参数；若存在 `pendingState` 且回调 `state` 不一致则丢弃该深链并继续等待。
5. 捕获到 ticket（或用户在输入框粘贴 `myapp://auth/callback?ticket=...&state=...` 回调 URL 或裸 ticket）后调用 `cloud_auth_complete { ticket, state }`（裸 ticket 使用保存的 `pendingState` 作为 state）；后端校验 state 后 POST `/api/token.php`（form-urlencoded）换 session token 并 GET `/api/me.php`，返回 `{ authenticated, account, user }`。
6. 成功后清空 `pendingState`，状态变为 `signed_in` 并回调 `onSignedIn(user)`；失败显示后端错误信息，可重试或粘贴新 ticket。`Cancel` 调用 `cloud_auth_cancel` 并重置本地状态。

## 导出

- `CloudBrowserLogin`（具名 + default）：props `{ onSignedIn?: (user: CloudUser | null) => void; className?: string; onRequestGitHubSignIn?: () => void }`，供 `SignInPage` / `OnboardingPage` / `CloudAccountSection` 使用。挂载时自动注册深链监听（`useCloudAuth`）。
- `deepLink.ts`：`parseCloudAuthCallback(url)`（解析 `myapp://auth/callback?ticket=&state=`、`myapp://auth?ticket=`、`myapp://auth?code=&state=`、`http(s)://.../?ticket=`、`?ticket=`，返回 `{ ticket, code, state, rawUrl }`）、`extractCloudAuthTicket(input)`（回调 URL、`?ticket=...` 或裸 ticket）、`registerCloudAuthDeepLink({ onCallback, window?, location?, storage?, consumeInitialLocation?, dedupeWindowMs? })`（返回 dispose，可注入依赖便于测试）、`notifyCloudAuthCallback(url)`（本地广播回调，测试/桥接用）、`resetCloudAuthDeepLinkDedupe()`。
- `cloudAuthStore.ts`：状态 `{ phase: 'idle'|'starting'|'waiting'|'completing'|'signed_in'|'error', authUrl, pendingState, ticket, user, error }`；动作 `startBrowserCloudAuth()`、`completeBrowserCloudAuth(ticketInput, stateOverride?)`、`handleCloudAuthCallback(callback)`、`cancelBrowserCloudAuth()`、`resetCloudAuthState()`。
- `useCloudAuth({ listen? })`：绑定 store（`@/lib/store`）并注册深链监听，返回状态与 `start` / `complete` / `cancel` / `reset`，供 `wx-cloud-store` 复用。
- 契约常量与命令来自 `@shared/domain/cloud`：`CLOUD_COMMANDS.authStart` / `authComplete` / `authCancel`、`CLOUD_AUTH_SCHEME`、`CLOUD_AUTH_RETURN_URL`、类型 `CloudAuthStartResult` / `CloudAuthCompleteResult` / `CloudUser`。

## 验证

- 类型检查：`npx tsc --noEmit -p frontend/tsconfig.json`（需 `shared/src/domain/cloud.ts` 已合并）。
- 单测：`npx vitest run tests/cloud-deeplink.test.ts tests/cloud-store.test.ts`。
- 手动：启动前端与后端（或 `scripts/dev-cloud-fake.mjs`），在 `/sign-in` 或 `/onboarding` 走 `GitHubBrowserLogin` 完成 GitHub OAuth 登录；再展开 `CloudBrowserLogin` 的云端同步入口，完成浏览器授权后确认自动回到 `signed_in`；也可直接粘贴 `myapp://auth?ticket=<ticket>` 测试手动完成；用 `notifyCloudAuthCallback('myapp://auth?ticket=test')` 在控制台模拟深链。
- 深链解析逻辑为纯函数，`registerCloudAuthDeepLink` 支持注入 `window` / `location` / `storage` 以便在 node 测试环境中使用假对象。
