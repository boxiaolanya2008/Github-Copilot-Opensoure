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
`provider-setup`、`complete`。本切片实现除 `provider-setup`（依赖模型提供方设置，归 R10）外的步骤。

欢迎步骤标题分段：`GitHub`（`text-default font-medium`）+ `, the fastest way from idea to done. Run sessions in parallel,
track your progress, and keep your work moving.`（`text-muted`），`WordReveal` baseDelay 1000。已登录按钮：`Continue as
@<login>`、`Use a different account`（aria-label `Use a different account, Mod + d. Opens in a new browser tab.`），
链接 `sign in with GitHub Enterprise Cloud (*.ghe.com)`；未登录按钮：`Sign in to GitHub`（aria-label `Sign in to GitHub,
Mod + d. Opens in a new browser tab.`）、`Sign in to GitHub Enterprise Cloud (*.ghe.com)`。提示：
`Sign-in opens your default browser. Authorize the app there, then return here to continue.`（已登录换账户时前缀为
`Signing in with a different account opens your default browser.`）。快捷键：`Mod+d`（换账户）、`Mod+e`（企业云），
`Escape` 跳过引导。

企业步骤：标题 `Enter your server address` + ` to connect your GitHub Enterprise Cloud account.`；输入 `id="onboarding-enterprise-address"`、
`aria-labelledby="headline-enterprise"`、占位符 `https://example.ghe.com`；失焦校验、输入 1800ms 去抖校验，错误
`Error: <message>`（`id="onboarding-enterprise-url-error"`）与失焦空值 `onboarding-enterprise-url-blur-error`；按钮
`Continue`（aria-label `Continue, Enter`，aria-disabled）与 `Cancel`。输入 github.com 地址时提示 `To sign in to GitHub.com,
use the regular sign-in flow instead of GitHub Enterprise Cloud.`。

授权步骤（`Or` 组件）：进入时立即发起设备码登录；标题在等待前为 `Opening <hostLabel>` + ` in your browser to authorize...`，
进入 waiting 或已授权后切换为 `Authorize the app in your browser` + ` using this code.`；副标题 `Enter this code in your
browser to authorize the app, then return here to continue.`；设备码抖动 8 次/50ms，初始占位 `---------`；状态行
`Copying code to clipboard...`、`Code copied to clipboard`、`Couldn't copy the code automatically`、`Opening <host> in your
browser...`、`Opened <host> in your browser`、`Waiting for authorization...`、`Issues with authorization? Try again`（120s）、
`Authorization complete`；等待中按钮 `Open browser`（aria-label `Open browser, Mod + b. Opens in a new browser tab.`）、
`Copy link`、`Cancel`（aria-label `Cancel, Escape`）；错误时显示 `Try again`。授权成功后 1200ms 自动进入下一步。

仓库步骤：标题 `Connect your ` + `work` + `. Start with a local folder or a repository.`；`Clone location` 按钮
（aria-label `<path>, change clone location`）、`Browse GitHub...`、`Select GitHub repositories` / `Clone new or select
already cloned repositories.`（浏览弹层标题）、`Show sample repositories`、`Run health check`、`Local folders and
repositories`、`Work with your documents, research, or code. Any folder works.`、`Choose a folder...`（原版）、`Use a
different account`、`Continue`、`Skip`、`Couldn't load repositories.`。

体检步骤：标题 `Running a quick ` + `health check.`；诊断行 `Copilot Runtime`、`GitHub auth`、`Git`、`Storage`，值
`Unknown version` / `Not found` / `Writable` / `Not writable`；结果提示 `All health checks passed.`、`Some health checks
need attention.`、`Unable to run diagnostics. Check again to retry.`；按钮 `Continue`、`Back`、`Check again`。

缺失订阅步骤：`You need an active` + ` GitHub Copilot` + ` subscription to use the app.`、`See subscriptions`（打开
`https://gh.io/github-app-plans`）、`Sign out`。

缺失特性步骤（管理员未启用，`missing-features`）：`Your administrator needs to enable the ` + `GitHub Copilot app` + `.`、
`Open Copilot settings`（打开 `https://<host>/settings/copilot/features`）、`Sign out`。

## 设备码视图状态机（`AccountDeviceCodeView`）

1. 设备码逐字抖动：每 50ms 随机生成 8 位（字符集 `ABCDEFGHJKLMNPQRSTUVWXYZ0123456789`，第 5 位为 `-`），8 次后定格为
   `deviceCode`；未就绪时 aria-label `Generating device code`。
2. 自动复制：`navigator.clipboard.writeText`（降级 `execCommand`），状态 `pending` → `copied` / `failed`；提示行
   `Copying code to clipboard…`、`Code copied to clipboard`、`Couldn't copy the code automatically`、tooltip `Copy to
   clipboard` / `Copied!`。
3. 浏览器打开：800ms → `copied`，1600ms → `opening`，2500ms → 打开 `verificationUri` 后等自动复制落定 250ms → `opened`，
   随后 400ms → `waiting`；文案 `Opening <host> in your browser…`、`Opened <host> in your browser`、`Waiting for
   authorization…`。
4. `waiting` 超过 120000ms 显示 `Issues with authorization? Try again`；仅 `waiting` 时显示按钮 `Open browser`（aria-label
   `Open browser. Opens in a new browser tab.`）与 `Copy link`。
5. 描述文案：`Your default browser opens automatically. Enter this code to authorize the app, then return here to continue.`；
   aria-live region `data-testid="account-device-code-live-region"`。

## T11 核对修正记录

- 删除 bundle 中不存在的 `SignIn`（设备码/PAT 标签页组件）；`AccountAuthFlow`、`AddAccountDialog` 均改为原版设备码流程
  （`account_start_login` / `refresh_github_account_auth` + `AccountDeviceCodeView`），错误行、标题、按钮与 `Refreshing` 徽标逐字对齐。
- `AccountDeviceCodeView` 移除自造元素（Verification URL 行、倒计时、过期提示、`Requesting device code…`、`Copy code` 按钮），
  恢复原版 DOM/状态机/文案。
- `AddAccountDialog` 移除自我编写的 PAT 表单与说明文案，恢复原版 `Click Authorize to get a device code, then enter it on GitHub.com.`、
  `Your GitHub authorization has expired, sign in again to continue.`、`Authorize` / `Cancel` 按钮与底部提示。
- `AccountSettingsSection` 修正：描述改为 `Repositories use the default account unless changed in repository settings.`、空态
  `No connected accounts. Use Add account above to connect an account.`、GitHub.com 菜单描述 `Personal and enterprise accounts`、
  移除确认文案按原版 `Remove account for <name>?`（企业账户附 `(@login)`），移除自造 `Signed in` 徽标/告警与底部 `Sign out`。
- `OnboardingPage` 欢迎/企业/授权/仓库/体检/缺失订阅/缺失特性各步文案与结构、`Or` 设备码视图、授权后 1200ms 自动推进对齐 bundle；
  `?step=` 直接进入 `authorize` 时自动发起设备码登录。
- 已知偏差：仓库步骤未实现 `list_local_folders` / `search_top_repos` / `create_repository_*` 原版命令面，仍使用重建侧真实
  `list_repositories` 列表与 `get_storage_location`；体检步骤未实现 `get_healthcheck`，以真实 `list_accounts` / `get_storage_location`
  结果填充 `GitHub auth` / `Storage`，`Copilot Runtime` / `Git` 如实显示 `Not found`；`AccountSwitcherMenu` 为重建侧辅助菜单，bundle 无同名 chunk。

## 账户设置（`AccountSettingsSection`）

- `Connected accounts` / `Repositories use the default account unless changed in repository settings.` /
  `No connected accounts. Use Add account above to connect an account.`
- Add account 菜单项逐字：`GitHub.com`（`Personal and enterprise accounts`）、`GitHub Enterprise Cloud`（`Accounts on your
  company’s ghe.com domain`）、`GitHub Enterprise Server`（`Accounts on a self-hosted GitHub instance`）、`Sign in with
  Google`（`Docs, Sheets, Slides and Drive`）、`Sign in with Microsoft`（`Work, school or personal account. Azure DevOps and
  Microsoft Office.`）
- 默认徽章 `Default`（tooltip `Used by default on repositories and sessions`）；行操作 `Set as default`（仅多
  个 GitHub 账户且非默认时）、`Update authorization`、`Remove account`；移除确认 `Remove account for <name>?`
  （非 github.com 企业账户为 `<name> (@login)`）、`You'll be signed out of the app.`、`Cancel`、`Remove account`；
  移除中 `Removing account…`、完成后 `Account removed.`。
- 行 aria-label：`Account actions, <display>`；测试 id `github-account-card-<id>`。
- 原版 `Sign in with Google` / `Sign in with Microsoft` 菜单项仅在对应回调存在时渲染；重建后端仅实现 GitHub 设备码流，
  本切片只渲染前 3 项并记为差异。

## 实现说明与已知取舍

- `OnboardingWaveCanvasImpl` 原版依赖 `invertocat-wave-DMKmGklN.glb` 与 WebGL 场景；`frontend/public/assets/` 未包含该 GLB，
  本切片用同尺寸 `<canvas>` 绘制渐变波浪作为占位，容器结构与 `data-testid="onboarding-wave-canvas"` 保留，未新增原版外
  文案。
- `StartupPermissionPrompt` 原始归属对话权限（`Conversation`/`HomeView` 引用），本切片按其原始结构还原展示组件
  （`permission-prompt`、`permission-prompt-title`、`permission-prompt-details`、`CanOfferSessionApproval` 相关动作文案），
  未接入对话流。
- 后端 `accounts` 命令使用真实 GitHub API（`backend/src/github/auth.ts`）：不再写入演示账户，`list_accounts` 只返回 SQLite
  `records.accounts` 中的真实账户；`account_start_login` 走 GitHub Device Flow 并由后台定时轮询，`logout_github` 清空。
- 引导进度写入 `localStorage['copilot-rebuild.onboarded'] = 'true'` 与原始键
  `localStorage['copilot-onboarding'] = {"state":{"hasCompletedOnboarding":true},"version":2}`，并调用设置 store 的
  `updateSetting('onboarding.completed', true)`（命令 `update_setting`，由 R06 维护）。
