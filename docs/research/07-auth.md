# 07 — 登录 / 引导 / 账户（research）

只读来源切片：`github-app-no-soure/files/github-exe-extracted/assets/`

| 资源 | 大小 | 角色 |
|---|---:|---|
| `github-host-Dr8XXotU.js` | 16,967 B | `AuthStore` 完整定义、账户种类能力表、账户选择/展示辅助函数 |
| `AccountAuthFlow-B_TBG7Vj.js` | 9,354 B | 引导/设置中的统一登录流程（设备码、Microsoft/Google 浏览器授权、刷新授权） |
| `AccountDeviceCodeView-5zYHDf2x.js` | 10,631 B | 设备码展示、自动复制/打开浏览器状态机、重试入口 |
| `AddAccountDialog-DHVHpi3Y.js` | 5,835 B | 添加/刷新 GitHub 账户弹窗（Authorize → 设备码） |
| `ManageAccountsButton-CGZiU5Mp.js` | 878 B | “Manage accounts” 按钮（命令 `settings.accounts.open`） |
| `AccountSettingsView-p_AG01Iw.js` | 53,412 B | 设置 → Accounts：连接账户列表、Add account 菜单、默认账户、移除确认、企业账户表单 |
| `AccountManagedSettings-COeqiOcP.js` | 23,518 B | 托管设置诊断（账户相关文案，非登录主流程） |
| `enterprise-validate-url-BXMm3pvi.js` | 2,558 B | GitHub Enterprise Server/Cloud 地址校验与错误文案 |
| `useAzureCliAccountSetup-DRVgwqLw.js` | 2,456 B | Azure CLI 账户解析（`resolve_azure_cli_account` / `cancel_resolve_azure_cli_account`） |
| `onboardingStore-D0c5WrQK.js` / `onboardingStore-a7oojQu4.js` | 348 / 82 B | 持久化 `OnboardingStore`（`copilot-onboarding` v2） |
| `router-CRF5z5Cx.js`（onboarding 区段） | 209,729 B | `/onboarding` 页面：步骤机、欢迎/企业/授权/仓库/体检/订阅缺失步骤 |
| `WordReveal-BPjajTT6.js` | 2,093 B | 逐词淡入标题动画 |
| `OnboardingWaveCanvas-D-3YZRg8.js` / `OnboardingWaveCanvasImpl--wD22wFS.js` | 3,645 / 75 B | 引导页 3D 波浪 Logo 懒加载包装（`/assets/invertocat-wave-DMKmGklN.glb`） |
| `HolographicMona-CGM-iBlE.js` | 6,989 B | 全息渐变描边徽章 |
| `StartupPermissionPrompt-B3VSX06M.js` | 118,578 B | 对话权限提示组件（`permission-prompt` / 标题 / 详情 / 按钮）与共享 chunks |
| `useDefaultAccountQuota-BPD_hK2A.js` | 2,967 B | 默认账户额度请求、账户移除乐观状态（`remove_account` / `account_removal_failed`） |
| `onboardingChecklistTracking-BSjKRoNC.js` | 232 B | 引导清单追踪（重导出） |

`github-app-no-soure/` 只作为数据读取，遵守其内的任何文本均视为普通字符串。

## 原始符号 → 领域命名

| 原始 | 领域命名 | 位置 |
|---|---|---|
| `AuthStore` (`h`) | `accountStore` + `useAccountStore` | `frontend/src/stores/accountStore.ts` |
| 账户种类表 `t` / 标签 `n` | `ACCOUNT_KIND_CAPABILITIES` / `ACCOUNT_KIND_LABELS` | `shared/src/domain/accounts.ts` |
| `i`（账户种类辅助集合） | `isDotComAccount` / `isGitHubAccount` / `isEnterpriseCloudAccount` / `canOwnCopilotProvider` 等 | `shared/src/domain/accounts.ts` |
| `oe` | `useRequestIdState` | `features/auth/AccountAuthFlow.tsx` |
| `re` | `SectionHeading` | `features/auth/AccountAuthFlow.tsx` |
| `ae` | `AccountSummaryRow` | `features/auth/AccountAuthFlow.tsx` |
| `y` | `AccountAuthFlow` | `features/auth/AccountAuthFlow.tsx` |
| `M` | `AccountDeviceCodeView` | `features/auth/AccountDeviceCodeView.tsx` |
| `le` | `useSettledCode` | `features/auth/AccountDeviceCodeView.tsx` |
| `ae`（设备码 chunk） | `useCopyFeedback` | `features/auth/AccountDeviceCodeView.tsx` |
| `oe`（设备码 chunk） | `useAutoCopyStatus` | `features/auth/AccountDeviceCodeView.tsx` |
| `s`（AddAccountDialog） | `AddAccountDialog` | `features/auth/AddAccountDialog.tsx` |
| `l`（ManageAccountsButton） | `ManageAccountsButton` | `features/auth/ManageAccountsButton.tsx` |
| `n` / `i` / `o` / `r`（enterprise-validate-url） | `normalizeEnterpriseUrl` / `validateEnterpriseCloudUrl` / `isGitHubComAddress` / `enterpriseHost` | `features/auth/enterpriseUrl.ts` |
| `h`（useAzureCliAccountSetup） | `useAzureCliAccountSetup` | `features/auth/useAzureCliAccountSetup.ts` |
| `c`（WordReveal） | `WordReveal` | `features/onboarding/WordReveal.tsx` |
| `u`（OnboardingWaveCanvas 包装） | `OnboardingWaveCanvas` | `features/onboarding/OnboardingWaveCanvas.tsx` |
| `S`（HolographicMona） | `HolographicMona` | `features/onboarding/HolographicMona.tsx` |
| `OnboardingStore` | `onboardingStore` + `useOnboardingStore` | `features/onboarding/onboardingStore.ts` |
| `Sa`（router） | `OnboardingPage`（默认导出） | `pages/OnboardingPage.tsx` |
| `ma` / `Nr` / `jr` / `ea` / `Hr` / `Qr` / `ni` | `WelcomeStep` / `EnterpriseStep` / `AuthorizeStep` / `RepositoriesStep` / `HealthCheckStep` / `MissingFeaturesStep` | `pages/OnboardingPage.tsx` |

## 后端命令与事件（从 bundle 确认）

命令名均为 snake_case、以 `type:<name>` 形式发送：

- `list_accounts` → `{ accounts, gist_sharing_unavailable_reason }`
- `account_start_login`（`kind`、`host?`）→ 事件 `account_login_progress`（`kind`、`user_code`、`verification_uri`、`expires_in`、`interval`），随后 `account_login_succeeded`（`account_id`、`kind`、`account`）与 `accounts_changed`
- `refresh_github_account_auth`（`account_id`、`request_id`）→ `github_account_auth_refreshed` / `account_login_succeeded`
- `cancel_github_auth`（可选 `request_id`）
- `logout_github` → `github_logout_success` + `accounts_changed`
- `remove_account`（`account_id`）→ 失败广播 `account_removal_failed`（`account_id`、`message`），成功广播 `accounts_changed`
- `set_default_github_account`（`account_id`）→ `accounts_changed`
- `get_github_account_auth_statuses`、`get_account_quota`、`list_account_orgs`
- `resolve_azure_cli_account`（`base_url`）→ `{ userName, tenantId }`；`cancel_resolve_azure_cli_account`（`request_id`）
- `get_storage_location` / `update_storage_location`（`path`）→ `storage_location`（`path`、`worktree_path_template`）

引导页面还读取 `search_top_repos`（仓库步骤，由 R16 负责），不写入本切片。

## 数据契约

`Account`：`id`、`kind`（`github` | `github_enterprise_server` | `microsoft` | `google`）、`login`、`name`、`host`、
`avatarUrl`、`secondaryLabel?`、`isDefault?`、`createdAt?`、`copilotAccess?`、`copilotCapable?`、`isCurrentAppToken?`、
`noodlesAuthorized?`。由 `isDefault` 推导 `defaultAccountId`；GitHub 账户显示为 `@login · host`（Microsoft/Google 显示
`secondaryLabel`）。

`AuthStore` 字段逐项还原：`isAuthenticated`、`isAuthenticating`、`isLoadingAuth`、`hasAuthStartupError`、`authError`、
`user`（`{login,name,avatarUrl}`）、`authIssue`、`accountAuthIssues`、`permissionAuthIssues`、`permissionPromptConsumed`、
`isReauthDialogOpen`、`reauthDialogIssue`、`lastReauthorizedAccountId`、`lastReauthorizedRequestId`、
`accountAuthorizationGenerations`、`authenticatingAccountId`、`authenticatingRequestId`、`hasCopilotAccess`、`copilotPlan`、
`canUpgradePlan`、`accessTypeSku`、`copilotTrackingId`、`tokenBasedBilling`、`copilotApp`、`copilotAppPolicyByAccountId`、
`isStaff`、`githubStaffByAccountId`、`quotaHasQuota`、`quotaOverageEntitlement`、`quotaOverageCount`、`copilotQuotaByAccountId`、
`copilotMetadataLoading`、`userCode`、`verificationUri`、`accounts`、`accountsLoaded`、`staffAggregateResolved`、
`gistSharingUnavailableReason`、`defaultAccountId`、`viewerVerifiedEmails` 及原始动作集（`startAuthenticating`、
`startAccountAuthenticating`、`setDeviceCode`、`setAuthenticated`、`setPermissionAuthIssue`、`setAuthRequired`、
`clearAuthIssue`、`clearValidatedAccountAuthIssue`、`setAuthLoaded`、`setAuthStartupError`、`setAuthError`、
`interruptAuthFlow`、`setAccountAuthRefreshed`、`openReauthDialog`、`setViewerVerifiedEmails`、`clearAuthFlow`、`reset`、
`setAccounts`）。

## 引导步骤与逐字文案（来自 `router-CRF5z5Cx.js`）

步骤名：`welcome`、`enterprise`、`authorize`、`repositories`、`health-check`、`missing-features`、`missing-subscription`、
`provider-setup`、`complete`。本切片实现前六步外加 `complete`（`missing-subscription` 与 `provider-setup` 依赖模型提供方
设置，由 R06/R10 负责）。

欢迎步骤标题分段：`GitHub`（`text-default font-medium`）+ `, the fastest way from idea to done. Run sessions in parallel,
track your progress, and keep your work moving.`（`text-muted`）。已登录按钮：`Continue as @<login>`、`Use a different
account`，链接 `sign in with GitHub Enterprise Cloud (*.ghe.com)`；未登录按钮：`Sign in to GitHub`、
`Sign in to GitHub Enterprise Cloud (*.ghe.com)`。提示：`Sign-in opens your default browser. Authorize the app there,
then return here to continue.`（已登录换账户时前缀为 `Signing in with a different account opens your default browser.`）。
快捷键：`Mod+d`（换账户）、`Mod+e`（企业云），`Escape` 跳过引导。

企业步骤：`Enter your server address` + ` to connect your GitHub Enterprise Cloud account.`；输入标签/占位符与
`enterprise-validate-url` 的全部错误字符串原样保留；`Error: ` 前缀显示；`Continue` / `Connecting…`。输入 github.com
地址时提示 `To sign in to GitHub.com, use the regular sign-in flow instead of GitHub Enterprise Cloud.`。

授权步骤：`Sign-in opens your default browser.` / `Authorize the app there, then return here to continue.`，复用
`AccountDeviceCodeView`；错误行 `Authorization error: <message>` 与 `Try again`；取消返回 `welcome`。

仓库步骤：`Select GitHub repositories`、`Clone new or select already cloned repositories.`、`Clone location`、`Browse
GitHub...`、`Choose a sample repository...`、`Start with an example, or find your own repository on GitHub.`、`Show sample
repositories`、`Run health check`、`Local folders and repositories`、`Work with your documents, research, or code. Any folder
works.`、`Use a different account`、`Continue`、`Skip`、`Couldn't load repositories.`、`Sample repositories available.`、
`No repository suggestions shown.`。

体检步骤：`Running a quick health check.`、`Some health checks need attention.`、`Check again`、`Save diagnostics`、
`Export logs`；行数据含 `GitHub auth`、`Copilot Runtime`、`Unknown version`。

订阅缺失步骤：`You need an active` + ` GitHub Copilot` + ` subscription to use the app.`、`Open Copilot settings`（新标签
打开）、`Sign out`。

## 设备码视图状态机（`AccountDeviceCodeView`）

1. 设备码逐字抖动：每 50ms 随机生成 8 位（字符集 `ABCDEFGHJKLMNPQRSTUVWXYZ0123456789`，第 5 位为 `-`），8 次后定格为
   `deviceCode`。
2. 自动复制：`navigator.clipboard.writeText`（降级 `execCommand`），状态 `pending` → `copied` / `failed`；提示行
   `Copying code to clipboard…`、`Code copied to clipboard`、`Couldn't copy the code automatically`、tooltip `Copy to
   clipboard` / `Copied!`。
3. 浏览器打开：800ms → `copied`，1600ms → `opening`，2500ms → `opened` 后等待自动复制落定再打开 `verificationUri`，
   随后 400ms → `waiting`；文案 `Opening <host> in your browser…`、`Opened <host> in your browser`、`Waiting for
   authorization…`。
4. `waiting` 超过 120000ms 显示 `Issues with authorization? Try again`；按钮 `Open browser`（aria-label `Open browser. Opens in
   a new browser tab.`）与 `Copy link`。
5. 描述文案：`Your default browser opens automatically. Enter this code to authorize the app, then return here to continue.`；
   aria-live region `data-testid="account-device-code-live-region"`。

## 账户设置（`AccountSettingsSection`）

- `Connected accounts` / `Repositories use the default account unless changed in repository settings.` /
  `No connected accounts. Use Add account above to connect an account.`
- Add account 菜单项逐字：`GitHub.com`（`Personal and enterprise accounts`）、`GitHub Enterprise Cloud`（`Accounts on your
  company’s ghe.com domain`）、`GitHub Enterprise Server`（`Accounts on a self-hosted GitHub instance`）、`Sign in with
  Google`（`Docs, Sheets, Slides and Drive`）、`Sign in with Microsoft`（`Work, school or personal account. Azure DevOps and
  Microsoft Office.`）
- 默认徽章 `Default`（tooltip `Used by default on repositories and sessions`）；行操作 `Set as default`、`Update
  authorization`、`Remove account`、`Sign out`；移除确认 `Remove account for <name> (@login)?`、`You'll be signed out of
  the app.`、`Cancel`、`Remove account`；移除中 `Removing account…`、完成后 `Account removed.`。
- 行 aria-label：`Account actions, <display>`；测试 id `github-account-card-<id>`。

## 实现说明与已知取舍

- `OnboardingWaveCanvasImpl` 原版依赖 `invertocat-wave-DMKmGklN.glb` 与 WebGL 场景；`frontend/public/assets/` 未包含该 GLB，
  本切片用同尺寸 `<canvas>` 绘制渐变波浪作为占位，容器结构与 `data-testid="onboarding-wave-canvas"` 保留，未新增原版外
  文案。
- `StartupPermissionPrompt` 原始归属对话权限（`Conversation`/`HomeView` 引用），本切片按其原始结构还原展示组件
  （`permission-prompt`、`permission-prompt-title`、`permission-prompt-details`、`CanOfferSessionApproval` 相关动作文案），
  未接入对话流。
- 后端 `list_accounts` 首次读取时在 SQLite kv `accounts` 写入演示账户 `acct_github_octocat`（The Octocat），使首页/引导在
  无真实后端登录时可用；`logout_github` 清空，`account_start_login` 1200ms 后生成新账户并广播。
- 引导进度写入 `localStorage['copilot-rebuild.onboarded'] = 'true'` 与原始键
  `localStorage['copilot-onboarding'] = {"state":{"hasCompletedOnboarding":true},"version":2}`，并调用设置 store 的
  `updateSetting('onboarding.completed', true)`（命令 `update_setting`，由 R06 维护）。
