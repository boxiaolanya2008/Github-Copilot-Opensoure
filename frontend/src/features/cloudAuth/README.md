# features/cloudAuth

浏览器云端登录（kcool.work）与 `myapp://auth/callback` 自定义协议深链处理（含 `state` 校验）。

## 流程

1. 用户点击 `Sign in with GitHub in browser`（或 `CloudBrowserLogin` 内的同名按钮），前端调用后端命令 `cloud_auth_start`。
2. 后端生成 `state` 并返回 `authUrl`（`https://kcool.work/index.php?return=myapp%3A%2F%2Fauth%2Fcallback&state=<state>`），同时尝试拉起系统浏览器；若返回 `opened: false`，前端调用 `lib/native.ts` 的 `openExternalUrl(authUrl)` 用 `window.open` 兜底。界面在等待期间显示该链接和 `Open browser again` 按钮；`cloudAuthStore` 保存返回的 `state` 到 `pendingState`。
3. 用户在浏览器完成 GitHub 授权，kcool.work 换取 token 与用户信息后生成一次性 ticket，并 302 到 `myapp://auth/callback?ticket=xxx&state=<state>`。
4. App 通过 `registerCloudAuthDeepLink` 捕获回调：监听 `window` 的 `myapp://` 自定义事件、`BroadcastChannel('myapp-auth')`、`localStorage['myapp:auth:callback']` 的 `storage` 事件、Tauri `deep-link://new-url`（若存在），以及 `window.location.search` 中 `?ticket=` / `?code=&state=` 的兜底。各来源按 ticket 去重（5 秒窗口）。回调 URL 保留 `/callback` 路径与 `state` 参数；若存在 `pendingState` 且回调 `state` 不一致则丢弃该深链并继续等待。
5. 捕获到 ticket（或用户在输入框粘贴 `myapp://auth/callback?ticket=...&state=...` 回调 URL 或裸 ticket）后调用 `cloud_auth_complete { ticket, state }`（裸 ticket 使用保存的 `pendingState` 作为 state）；后端校验 state 后 POST `/api/token.php`（form-urlencoded）换 session token 并 GET `/api/me.php`，返回 `{ authenticated, account, user }`。
6. 成功后清空 `pendingState`，状态变为 `signed_in` 并回调 `onSignedIn(user)`；失败显示后端错误信息，可重试或粘贴新 ticket。`Cancel` 调用 `cloud_auth_cancel` 并重置本地状态。

## 导出

- `CloudBrowserLogin`（具名 + default）：props `{ onSignedIn?: (user: CloudUser | null) => void; className?: string }`，供 `SignInPage` / `OnboardingPage` 使用。挂载时自动注册深链监听（`useCloudAuth`）。
- `deepLink.ts`：`parseCloudAuthCallback(url)`（解析 `myapp://auth/callback?ticket=&state=`、`myapp://auth?ticket=`、`myapp://auth?code=&state=`、`http(s)://.../?ticket=`、`?ticket=`，返回 `{ ticket, code, state, rawUrl }`）、`extractCloudAuthTicket(input)`（回调 URL、`?ticket=...` 或裸 ticket）、`registerCloudAuthDeepLink({ onCallback, window?, location?, storage?, consumeInitialLocation?, dedupeWindowMs? })`（返回 dispose，可注入依赖便于测试）、`notifyCloudAuthCallback(url)`（本地广播回调，测试/桥接用）、`resetCloudAuthDeepLinkDedupe()`。
- `cloudAuthStore.ts`：状态 `{ phase: 'idle'|'starting'|'waiting'|'completing'|'signed_in'|'error', authUrl, pendingState, ticket, user, error }`；动作 `startBrowserCloudAuth()`、`completeBrowserCloudAuth(ticketInput, stateOverride?)`、`handleCloudAuthCallback(callback)`、`cancelBrowserCloudAuth()`、`resetCloudAuthState()`。
- `useCloudAuth({ listen? })`：绑定 store（`@/lib/store`）并注册深链监听，返回状态与 `start` / `complete` / `cancel` / `reset`，供 `wx-cloud-store` 复用。
- 契约常量与命令来自 `@shared/domain/cloud`：`CLOUD_COMMANDS.authStart` / `authComplete` / `authCancel`、`CLOUD_AUTH_SCHEME`、`CLOUD_AUTH_RETURN_URL`、类型 `CloudAuthStartResult` / `CloudAuthCompleteResult` / `CloudUser`。

## 验证

- 类型检查：`npx tsc --noEmit -p frontend/tsconfig.json`（需 `shared/src/domain/cloud.ts` 已合并）。
- 手动：启动前端与后端（或 `scripts/dev-cloud-fake.mjs`），在 `/sign-in` 或 `/onboarding` 点击按钮，完成浏览器授权后确认自动回到 `signed_in`；也可直接粘贴 `myapp://auth?ticket=<ticket>` 测试手动完成；用 `notifyCloudAuthCallback('myapp://auth?ticket=test')` 在控制台模拟深链。
- 深链解析逻辑为纯函数，`registerCloudAuthDeepLink` 支持注入 `window` / `location` / `storage` 以便在 node 测试环境中使用假对象。
