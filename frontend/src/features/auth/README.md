# features/auth

GitHub 登录与账户管理 UI，逐字对照 bundle 的 `AccountAuthFlow-B_TBG7Vj.js`、`AccountDeviceCodeView-5zYHDf2x.js`、
`AddAccountDialog-DHVHpi3Y.js`、`AccountSettingsView-p_AG01Iw.js`、`enterprise-validate-url-BXMm3pvi.js`。

- `AccountAuthFlow`：`add` / `refresh` 两种模式；标题 `Add GitHub account` / `Update authorization` / `Authorization refreshed` /
  `Authorization failed`，设备码视图 `AccountDeviceCodeView`，Microsoft/Google 状态行与 `Try again` / `Cancel` / `Back to accounts`。
- `AccountDeviceCodeView`：8 次 50ms 抖动设备码、自动复制与打开浏览器状态机（`copying → copied → opening → opened → waiting`）、
  120s 等待重试、`Open browser` / `Copy link`，文案逐字来自 bundle。
- `AddAccountDialog`：`Add GitHub account` / `Refresh GitHub authorization` 弹窗，`Authorize` 触发设备码，错误与关闭行为对照原 chunk。
- `AccountSettingsSection`：`Connected accounts` 列表、加账户菜单（GitHub.com / Enterprise Cloud / Enterprise Server）、默认徽章、
  `Set as default` / `Update authorization` / `Remove account` 与移除确认文案。
- `AccountSwitcherMenu`：账户切换菜单（切换默认、添加账户、管理账户、退出登录）。
- `EnterpriseAccountForm`：校验并归一化企业地址，错误文案与 `enterprise-validate-url-BXMm3pvi.js` 一致。
- `ManageAccountsButton` / `Button` / `icons` / `enterpriseUrl` / `openExternalUrl` / `useDeviceLoginPolling` /
  `useAzureCliAccountSetup`：原契约辅助模块。

- `GitHubBrowserLogin`：次要的 GitHub OAuth 浏览器登录入口（`Other sign-in options` 内）。调用 `github_oauth_start` 打开授权页并轮询
  `github_oauth_status`；等待态显示 `Waiting for you to authorize…`、`Open GitHub again` 与 `Cancel`；
  成功后先 `requestAccountsList()` 刷新账户再回调 `onSignedIn`。若后端返回 `github_oauth_not_configured`
  （或消息含 OAuth not configured），显示管理员配置提示（`GITHUB_OAUTH_CLIENT_ID` / `GITHUB_OAUTH_CLIENT_SECRET`），
  不包含任何硬编码 Client ID。`redirect_uri` 被拒（`github_oauth_redirect_uri_invalid` 或消息含 redirect_uri）时提示
  `GitHub rejected the redirect URI for this app. Register the callback URL in your GitHub OAuth App settings, or use device code instead.`，
  传入 `onUseDeviceCode` 时显示 `Use device code instead` 回退按钮（`sign-in-use-device-code`）。默认 label 为 `Sign in with GitHub in browser`。

独立登录页 `frontend/src/pages/SignInPage.tsx`（`/sign-in`，R3-05）是唯一登录入口：挂载时 `bindAccountEvents()` +
`requestAccountsList()`。未登录默认主 CTA 为设备码登录 `Sign in with device code`（`sign-in-primary-device` → `startLogin()`），
成功后按 `onboardingStore.hasCompletedOnboarding` 跳转 `/onboarding` 或返回目标页；已有默认账户时显示 `Continue as @<login>` 与
`Use a different account`（设备码）。浏览器 OAuth（`GitHubBrowserLogin`）、企业主机表单（`EnterpriseAccountForm` / `*.ghe.com`，
`Sign in to GitHub Enterprise Cloud (*.ghe.com)`）与 `@/features/cloudAuth/CloudBrowserLogin` 收在
`Other sign-in options`（`details[data-testid="sign-in-more-options"]`）作为次要入口；页面使用 `AuthBrandShell` 包裹，按态传 `title`（`Sign in to GitHub` / `Authorization failed` / `Sign in to GitHub Enterprise Cloud (*.ghe.com)` / `Authorization complete`），由壳渲染可见 `h1`、OctocatMark 与 AuthWaveBackdrop。
`useDeviceLoginPolling.ts` 额外导出纯函数 `describeDeviceLoginError(message, hostLabel)`，把设备码过期/请求失败等错误映射为 bundle 文案。
页面文案与状态映射见 `docs/research/94-auth-flow.md`（早期记录见 `docs/research/07-auth.md`）。

命令契约见 `shared/src/domain/accounts.ts`，后端实现见 `backend/src/github/auth.ts` 与 `backend/src/commands/accounts.ts`。
