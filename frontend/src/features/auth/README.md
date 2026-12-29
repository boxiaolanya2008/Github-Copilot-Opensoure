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

- `GitHubBrowserLogin`：应用内 GitHub OAuth 浏览器登录主入口。调用 `github_oauth_start` 打开授权页并轮询
  `github_oauth_status`；等待态显示 `Waiting for you to authorize…`、`Open GitHub again` 与 `Cancel`；
  成功后先 `requestAccountsList()` 刷新账户再回调 `onSignedIn`。若后端返回 `github_oauth_not_configured`
  （或消息含 OAuth not configured），显示管理员配置提示（`GITHUB_OAUTH_CLIENT_ID` / `GITHUB_OAUTH_CLIENT_SECRET`），
  不包含任何硬编码 Client ID。支持 `label` 覆盖按钮文案（已有账户时为 `Use a different account`）。

独立登录页 `frontend/src/pages/SignInPage.tsx`（`/sign-in`，R3-05）是唯一登录入口：挂载时 `bindAccountEvents()` +
`requestAccountsList()`；已登录直接显示 `Continue as @<login>` 并跳转 `location.state.from`（校验为站内路径）或 `/`；
未登录主 CTA 为 `GitHubBrowserLogin`，成功后按 `onboardingStore.hasCompletedOnboarding` 跳转 `/onboarding` 或返回目标页。
设备码登录（`Use device code instead`）、企业主机表单（`EnterpriseAccountForm` / `*.ghe.com`）与
`@/features/cloudAuth/CloudBrowserLogin` 收在 `Other sign-in options` 折叠区作为次要入口。页面文案与状态映射见
`docs/research/45-auth-pages.md`。

命令契约见 `shared/src/domain/accounts.ts`，后端实现见 `backend/src/github/auth.ts` 与 `backend/src/commands/accounts.ts`。
