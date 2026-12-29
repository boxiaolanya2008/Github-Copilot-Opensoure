# 50 — 登录设计（浏览器 GitHub OAuth + 登录门禁 + 独立 /sign-in）

第三轮（R3）登录链路的整体设计文档：浏览器 GitHub OAuth、本地回环回调、凭据配置来源、登录门禁与独立登录页。
相关文档：`docs/research/07-auth.md`（设备码/PAT/账户）、`docs/research/45-auth-pages.md`（独立登录页文案）、
`docs/research/49-oauth-login.md`（设置页 OAuth 配置收口）、`docs/subsystems/49-oauth-login.md`、
`docs/subsystems/50-login-design.md`、`docs/subsystems/50-folder-picker.md`。

## 1. 目标

- 用户在 `/sign-in`（以及 `/onboarding` 欢迎步骤）点击登录后，打开系统浏览器完成 GitHub OAuth App 授权，
  回到应用后账户自动保存并进入已登录状态。
- 未登录用户不能进入对话/主界面，统一重定向到 `/sign-in`；`/onboarding` 与 `/sign-in` 是公开路由。
- OAuth App 的 Client ID / Client Secret **只来自后端运行环境或用户自定义设置**，源码、默认设置、UI 占位符、
  文档中不出现任何真实凭据；不同设备部署在各自环境变量配置同一个 OAuth App 即可登录。

## 2. 登录架构（浏览器 GitHub OAuth）

```
前端 GitHubBrowserLogin
  └─ github_oauth_start { host? }
        ├─ 校验配置（clientId + clientSecret，缺失抛 github_oauth_not_configured）
        ├─ 取消旧流程并关闭旧回调服务器
        ├─ 启动本地回调服务器 127.0.0.1:<随机端口>/oauth/github/callback
        ├─ state = randomUUID()
        ├─ 拼 authorize URL → 打开系统浏览器
        │     {webBase}/login/oauth/authorize?client_id=&redirect_uri=&state=&scope=&allow_signup=true
        │     scope = "repo read:user user:email read:org notifications"
        └─ 后台等待回调（5 分钟超时）
              GitHub 302 → 127.0.0.1:<port>/oauth/github/callback?code=&state=
                ├─ 校验 state 与发起时一致（不匹配 → error）
                ├─ POST {webBase}/login/oauth/access_token
                │     Accept: application/json
                │     Content-Type: application/x-www-form-urlencoded
                │     body: client_id&client_secret&code&redirect_uri
                ├─ verifyGithubToken(host, token)：GET /user + /user/emails
                ├─ upsertAccountFromIdentity：写入 records.accounts（token 仅本地存储）
                ├─ 广播 account_login_succeeded + accounts_changed
                └─ 关闭回调服务器
前端每 1.2s 轮询 github_oauth_status → authorized 后 requestAccountsList() 刷新账户
```

### 2.1 关键约束

- 回调服务器只监听 `127.0.0.1`，默认随机端口（`GITHUB_OAUTH_CALLBACK_PORT` 可固定），路径 `/oauth/github/callback`。
  回调页返回简单 HTML 提示 `You are signed in` / `Sign in failed`，不携带 token。
- `state` 每次用 `randomUUID()` 生成，回调 `state` 不一致直接失败，不进入换 token 步骤。
- 回调失败（`error` / 无 `code` / 超时）写入流程状态并广播 `account_login_failed`；任何分支都会关闭回调服务器。
- Token 交换明确使用 `application/x-www-form-urlencoded` 表单，字段 `client_id`、`client_secret`、`code`、`redirect_uri`。
- 换到的 token 在响应里只返回给后端，命令返回值、事件、前端状态均不含 token；账户公开视图只带 `hasToken`。
- 授权页与 token/device 端点跟随 host：`github.com` 默认 `https://github.com`（可用 `GITHUB_WEB_BASE_URL` 指向假服务），
  企业 host 使用 `https://<host>`。

### 2.2 命令面（`shared/src/domain/accounts.ts` / `backend/src/commands/accounts.ts`）

| 命令 | 参数 | 响应 | 说明 |
|---|---|---|---|
| `github_oauth_start` | `{ host?: string }` | `{ started: true, authorizeUrl, state, redirectUri, opened, host }` | 先检查 Client ID 与 Secret 均已配置；`opened` 表示系统浏览器是否成功拉起，失败时前端用 `window.open(authorizeUrl)` 兜底 |
| `github_oauth_status` | — | `{ status: 'idle' \| 'pending' \| 'authorized' \| 'error', account?, message?, host? }` | 轮询用；`account` 为脱敏公开账户 |
| `github_oauth_config` | — | `{ configured, clientIdConfigured, clientSecretConfigured, source: 'env' \| 'settings' \| null }` | 只返回配置状态，绝不返回值本身 |
| `cancel_github_auth` | `{ request_id? \| device_code? }` | `{ cancelled: boolean }` | 同时取消设备码流程与浏览器 OAuth 流程（关闭回调服务器）；重复调用安全 |
| `logout_github` | — | `{ ok: true }` | 取消全部流程、关闭回调服务器、清空账户并广播登出 |

设备码流程（`account_start_login` / `account_poll_login`）与浏览器 OAuth 共用同一套凭据解析；
PAT 登录（`account_sign_in`）保留作为无 OAuth App 配置时的替代方案。

### 2.3 凭据配置来源与部署

配置解析在 `backend/src/github/oauthConfig.ts`（`resolveGithubOAuthConfig(db)`），优先级：

1. 后端环境变量：`GITHUB_OAUTH_CLIENT_ID`、`GITHUB_OAUTH_CLIENT_SECRET`
2. 用户自定义设置（KV `settings:values`）：`github.oauthClientId`、`github.oauthClientSecret`
3. 未配置 → `github_oauth_not_configured`

`.env` / `.env.local` 由 `backend/src/env.ts` 在后端启动时加载（不覆盖已存在的进程环境变量），且 `.env` 已列入
`.gitignore`。仓库只提交 `.env.example`，其中键值为空：

```
GITHUB_OAUTH_CLIENT_ID=
GITHUB_OAUTH_CLIENT_SECRET=
```

部署步骤：

1. 在 GitHub 创建 OAuth App（Settings → Developer settings → OAuth Apps），Client ID / Client Secret 填入本机
   `.env`（占位符示例：`GITHUB_OAUTH_CLIENT_ID=<your-client-id>`、`GITHUB_OAUTH_CLIENT_SECRET=<your-client-secret>`）。
2. Authorization callback URL 指向本地回环回调，例如 `http://127.0.0.1:8787/oauth/github/callback`；若固定端口，
   同时设置 `GITHUB_OAUTH_CALLBACK_PORT=8787`。GitHub OAuth App 允许 localhost/127.0.0.1 的任意端口回环回调，
   端口随机时只需确保回调 URL 前缀为 `http://127.0.0.1/oauth/github/callback`。
3. 不同设备/开发者各自在部署环境（`.env`、进程环境变量或系统环境变量）配置**同一个 OAuth App** 的凭据；
   仓库、构建产物、默认设置与文档内不保存任何真实 Client ID / Secret。
4. 设置页 GitHub 标签的 OAuth 区域只显示布尔状态与来源（`Configured by the app` / `Configured in settings` /
   `Not configured`），提供可选的自定义覆盖输入（默认折叠、从不回填已保存值、Client secret 为 password 输入），
   环境变量优先于设置覆盖。

### 2.4 错误码

| 错误码 | 场景 |
|---|---|
| `github_oauth_not_configured` | 缺少 Client ID 或 Client Secret（启动前校验，直接返回可读提示） |
| `github_oauth_callback_failed` | 本地回调服务器无法监听（端口占用等） |
| `github_oauth_bad_code` | GitHub 返回 `bad_verification_code`（code 无效/过期） |
| `github_oauth_bad_credentials` | GitHub 返回 `incorrect_client_credentials` |
| `github_oauth_error` | 其它 token 交换错误 |
| `github_network_error` | 无法访问 GitHub |

## 3. 登录门禁

实现：`frontend/src/router/RequireAuth.tsx`（`RequireAuth`、`SignInGate`）+ `frontend/src/router/routes.tsx` +
`frontend/src/router/paths.ts`（`PATHS.signIn = '/sign-in'`、`PUBLIC_PATHS = ['/sign-in', '/onboarding']`）。

### 3.1 门禁范围

- 公开（不经过 `RequireAuth`）：`/sign-in`、`/onboarding`。
- 需要登录：`/`、`/new`、`/chats`、`/chats/:chatId`、`/my-copilot`、`/get-started`、`/grid`、`/workspaces`、
  `/workspaces/:workspaceId`、`/spaces/:spaceId?`、`/canvases`、应用画布路由、`/recent`、`/search`、`/pulls`、
  `/issues`、`/mywork`、`/inbox`、`/commits`、`/code`、`/extensions`、`/activity`、`/pulse`、`/security`、`/health`、
  `/dashboard`、`/dashboards/:dashboardTabId`、`/templates`、`/workflows`、全部云路由（`/cloud-projects*`、`/cloud/:id*`、
  `/software-factories`、`/projects/:id`、`/takeoff*`、`/dreaming/:accountId/:scope/:runId`）、`/groups/:owner/:repo/:groupId`、
  `/preview-repositories/:name`、仓库路由 `/:owner/:repo` 及其子路由，以及 404 兜底。
- `/settings` 保持背景 location 叠加渲染：其背景路由仍受门禁保护；未登录直接打开时背景回落为 `/` 并被重定向到 `/sign-in`。
- 这些非公开路由统一收进无路径的 `<Route element={<RequireAuth />}>` layout route。

### 3.2 `RequireAuth` 行为

- 挂载时 `bindAccountEvents()` 绑定账户事件；若 `accountsLoaded === false` 则调用 `requestAccountsList()`，
  失败时 `setAuthLoaded()` 兜底，避免无限加载。
- `accountsLoaded === false`：渲染轻量加载态（`role="status"`，文案 `Loading…`）。
- 未登录（`!isAuthenticated` 且不存在 `kind === 'github'` 账户）：
  `<Navigate to="/sign-in" replace state={{ from: pathname + search }} />`。
- 已登录：渲染 `<Outlet />`（或传入的 children）。

### 3.3 已登录访问 `/sign-in`

`/sign-in` 路由包裹 `<SignInGate>`：当 `accountsLoaded` 且已登录时，重定向到 `location.state.from`（仅接受单个 `/` 开头、
非 `//`、非 `/sign-in` 的站内路径），否则回到 `/`。

### 3.4 引导页关系

- `OnboardingEntryRedirect` / `resolveOnboardingRedirect` 负责引导完成度导航：未完成引导 → `/onboarding`；
  `/onboarding` 上已登录、已完成且未被禁用 → `/`。
- 登录门禁由 `RequireAuth` 统一负责，引导守卫不再把"已完成引导但未登录"的用户弹回 `/onboarding`。
- 登录成功且引导未完成 → `/onboarding`；引导完成（`Continue`/`Skip`/`Escape`/`?step=complete`）→ `/`。
- `/onboarding` 欢迎步骤未登录时优先展示 `GitHubBrowserLogin`（浏览器 OAuth），`/onboarding?reset=1`、`?step=<name>` 依然生效。

## 4. 独立 `/sign-in` 页面

文件：`frontend/src/pages/SignInPage.tsx`（默认导出，`data-testid="sign-in-page"`），路由 `/sign-in` 由
`SignInGate` 包裹。页面为独立居中卡片布局，不依赖 `AppShell`。

- `idle`（无账户）：品牌文案、`Sign in to GitHub`、`Sign in to GitHub Enterprise Cloud (*.ghe.com)`、提示
  `Sign-in opens your default browser. Authorize the app there, then return here to continue.`；
  下方 `GitHubBrowserLogin`（浏览器 OAuth）与 `CloudBrowserLogin`（kcool.work 云端登录）两个独立区块。
- `idle`（已有 GitHub 账户）：`Continue as @<login>`、`Use a different account`、企业登录链接。
- `login`：设备码流程状态（企业 host 或 GitHub.com），含 `Cancel` / `Authorization failed` / `Try again`。
- `enterprise`：`EnterpriseAccountForm kind="cloud"`，校验并归一化 `*.ghe.com` 后以该 host 开始登录。
- `success`：显示 `Authorization complete`、账户行与 `Continue as @<login>`（跳转 `/`）。

`GitHubBrowserLogin`（`frontend/src/features/auth/GitHubBrowserLogin.tsx`）：

1. 点击后 `github_oauth_start`；若 `opened === false` 则 `window.open(authorizeUrl, '_blank', 'noopener,noreferrer')`。
2. 进入 pending，显示 `Waiting for you to authorize with GitHub in your browser…`、`Open GitHub again` 链接与 `Cancel`。
3. 每 1.2s 轮询 `github_oauth_status`：`authorized` → 刷新账户列表并 `onSignedIn`；`error` → 显示 `message`；
   `idle` → 停止轮询。
4. 卸载或取消时停止轮询；`Cancel` 调用 `cancel_github_auth`（后端关闭回调服务器）。

## 5. 验收步骤

1. **未配置**：不设置 `GITHUB_OAUTH_CLIENT_ID/SECRET` 且无自定义设置时，访问 `/sign-in` 点击浏览器登录，
   页面显示可读错误 `GitHub OAuth is not configured...`（错误码 `github_oauth_not_configured`）；
   `github_oauth_config` 返回 `{ configured: false, clientIdConfigured: false, clientSecretConfigured: false, source: null }`。
2. **配置**：`.env` 写入占位符对应的真实 OAuth App 凭据（`GITHUB_OAUTH_CLIENT_ID` / `GITHUB_OAUTH_CLIENT_SECRET`），
   重启后端；`github_oauth_config` 返回 `configured: true, source: 'env'`，不包含任何凭据字符串。
3. **登录**：`/sign-in` → `Sign in with GitHub in browser` → 系统浏览器打开 GitHub 授权页 → 授权后跳到
   `http://127.0.0.1:<port>/oauth/github/callback?code=...&state=...`（页面显示 `You are signed in`）→
   `github_oauth_status` 变为 `authorized` → 账户出现在 `list_accounts`（无 token 字段、`hasToken: true`）。
4. **门禁**：未登录访问 `/`、`/chats`、`/new`、`/workspaces`、`/:owner/:repo` 均重定向到 `/sign-in` 并携带 `from`；
   访问 `/onboarding` 不被重定向。登录后访问 `/sign-in` 自动回到 `from` 或 `/`。
5. **取消/失败**：在 GitHub 拒绝授权或点击 `Cancel`，回调服务器关闭，`github_oauth_status` 为 `error`/`idle`，
   不产生账户；重复点击登录不会残留多个回调服务器。
6. **安全**：搜索仓库源码、设置默认值、文档与 UI 文本，确认不包含真实 Client ID / Secret（仅有 `<your-client-id>`
   等占位符）；命令响应、事件与前端 store 中均不出现 token 或 client secret。
7. **退出**：`logout_github` 关闭回调服务器、清空账户；当前页面重定向回 `/sign-in`。
