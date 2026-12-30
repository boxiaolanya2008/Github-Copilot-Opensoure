# 94 — 登录页流程与次要路径（R9-A-05 研究/实现说明）

范围：`frontend/src/pages/SignInPage.tsx`、`frontend/src/pages/OnboardingPage.tsx`、`frontend/src/features/auth/GitHubBrowserLogin.tsx`、
`frontend/src/features/auth/EnterpriseAccountForm.tsx`、`frontend/src/features/auth/useDeviceLoginPolling.ts`。

## 问题

1. `/sign-in` 无账户时主入口是 `GitHubBrowserLogin`（浏览器 OAuth），默认点击跳 GitHub 报 `redirect_uri` 未关联（用户图4）。
2. `Other sign-in options` 里又出现一套设备码入口；已有默认账户时浏览器登录仍用 `Use a different account` 作 label，与设备码次按钮语义冲突。
3. idle 态 `<h1 className="sr-only">` 不可见；失败态直接显示后端原始错误未映射为可操作文案。
4. 未登录 onboarding 欢迎步同样把 `GitHubBrowserLogin` 放在首屏主入口。

## 实现口径（按 94-login-review-1/2 定稿）

### SignInPage

- 卡片：使用 R9-A-04 的 `AuthBrandShell`（440px 卡片 + OctocatMark + AuthWaveBackdrop + 可见 h1），SignInPage 不再自渲染 h1、也不再加外层包裹 div；直接渲染 `<AuthBrandShell pageTestId="sign-in-page" title={shellTitle}>`，由壳的根 div 承载 `data-testid="sign-in-page"`（`min-h-full` 视口高度基准由壳根提供）。
  `shellTitle` 按态传：idle `Sign in to GitHub`、login `Sign in to GitHub` / 失败 `Authorization failed`、enterprise `Sign in to GitHub Enterprise Cloud (*.ghe.com)`、success `Authorization complete`；idle 内容顶部渲染 GitHub 品牌句（不依赖可选的 `subtitle` prop）。
- idle 无账户：唯一 primary 主 CTA `Sign in with device code`（`data-testid="sign-in-primary-device"`）→ `startLogin()`（`requestAccountLogin('github', undefined)` 设备码），
  下方提示 `Sign-in opens your default browser. Authorize the app there, then return here to continue.`。
- idle 已有默认账户：primary `Continue as @<login>`（`sign-in-continue-as`）→ `finishSignIn()`；次按钮 `Use a different account`（`sign-in-use-different-account`）→ `startLogin()` 设备码；
  提示切换为 `Signing in with a different account opens your default browser. Authorize the app there, then return here to continue.`。
- `details[data-testid="sign-in-more-options"]`（summary `Other sign-in options`）内依次：
  `GitHubBrowserLogin`（默认 label `Sign in with GitHub in browser`，`onUseDeviceCode={() => startLogin()}`）、
  企业入口按钮 `Sign in to GitHub Enterprise Cloud (*.ghe.com)`（`sign-in-enterprise` → phase `enterprise`）、
  `CloudBrowserLogin`（`Cloud sign-in` 区块）。
- login 态：`section[data-testid="sign-in-device-region"][aria-busy=!userCode]`，`h1[data-testid="sign-in-login-heading"][tabIndex=-1]`；
  失败态错误容器 `[data-testid="sign-in-error"][role=alert][tabIndex=-1]`，文案经 `describeDeviceLoginError(authError, hostLabel)` 映射；`Try again` / `Cancel`。
- enterprise 态：外层 `h1.sr-only` `Sign in to GitHub Enterprise Cloud (*.ghe.com)` + `EnterpriseAccountForm kind="cloud"`。
- success 态：`h1` `Authorization complete` + 账户行 + `Continue as @<login>`，进入后聚焦标题。
- 焦点：login/success 进入时聚焦标题；Cancel 回 idle 后聚焦主 CTA（`sign-in-primary-device` 或 `sign-in-continue-as`）。

### GitHubBrowserLogin

- 维持 `github_oauth_start` / `github_oauth_status` / `cancel_github_auth` 流程与 `data-testid="github-browser-login"`。
- props 新增 `onUseDeviceCode?: () => void`。
- `describeOAuthError(message, code)`：`code === 'github_oauth_redirect_uri_invalid'` 或 message 匹配 `/redirect_uri_mismatch|redirect[_ ]uri|redirect URI/i` 时，
  显示 `GitHub rejected the redirect URI for this app. Register the callback URL in your GitHub OAuth App settings, or use device code instead.`；
  传入 `onUseDeviceCode` 时错误下方渲染 `Use device code instead` 按钮（`data-testid="sign-in-use-device-code"`）。
- 保留 `github_oauth_not_configured` 的管理员配置提示。

### useDeviceLoginPolling

- 新增纯函数 `describeDeviceLoginError(message, hostLabel)`，按 94-login-review-2 §3 映射 bundle `fa()` 文案：
  `Device code expired`（含 last network error）→ 过期+无法连接提示；`Device code request` 按状态码/描述区分不可达、可重试、拒绝；`Authorization error:` / `Unexpected response from GitHub` → 未完成登录提示；其他原样返回。
- 轮询循环、`requestPollLogin` 的 `expired/error` 处理、transient 异常重试与 `clearTimeout` 清理保持不变；写入 `setAuthError` 前调用 `describeDeviceLoginError(..., 'GitHub.com')`。

### OnboardingPage

- 未登录欢迎步：主 CTA 改为 `Sign in with device code`（primary，`data-testid="onboarding-primary-device"`，`onClick={onSignIn}` → `enterAuthorize()` 设备码，无外链图标）；
  企业云按钮保留；`GitHubBrowserLogin` 降到主 CTA 下方作为次要入口并传 `onUseDeviceCode={onSignIn}`；`CloudBrowserLogin` 保留。
- 已登录欢迎步不变（`Continue as @<login>` + `Use a different account` 已是设备码 `onSignIn`）。
- 快捷键 Mod+D 仍直接进入设备码授权步。

### EnterpriseAccountForm

- 不改行为与文案（bundle 校验/错误文案与 `onAuthorizing` 保持）；`enterprise-url-announcer`、`onboarding-enterprise-url-blur-error` 等 testid 保留。

## 测试

- `tests/r9a-auth-flow.test.ts`：SignInPage 主 CTA/更多选项/焦点与 aria 契约、GitHubBrowserLogin redirect_uri 映射与回退按钮、OnboardingPage 主 CTA、EnterpriseAccountForm/useDeviceLoginPolling 契约、`describeDeviceLoginError` 全分支。
- `tests/auth-pages.test.ts`、`tests/login-gate-flow.test.ts`：按新默认流程补充断言；保留既有 `GitHubBrowserLogin` import/挂载与 `sign-in-page` / `sign-in-more-options` / `github-browser-login`。
- 验证命令：`npx vitest run tests/r9a-auth-flow.test.ts tests/auth-pages.test.ts tests/login-gate-flow.test.ts tests/auth-gate.test.ts`、`npx tsc --noEmit -p frontend/tsconfig.json`。
