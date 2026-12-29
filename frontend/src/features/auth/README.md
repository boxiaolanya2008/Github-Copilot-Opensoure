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

独立登录页 `frontend/src/pages/SignInPage.tsx`（`/sign-in`，R2-05）复用 `AccountDeviceCodeView` 与 `EnterpriseAccountForm`，
并在卡片底部渲染 `@/features/cloudAuth/CloudBrowserLogin`；页面文案与状态映射见 `docs/research/45-auth-pages.md`。

命令契约见 `shared/src/domain/accounts.ts`，后端实现见 `backend/src/github/auth.ts` 与 `backend/src/commands/accounts.ts`。
