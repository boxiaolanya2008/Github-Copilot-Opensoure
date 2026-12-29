# 07 — 登录 / 引导 / 账户（subsystem）

## 范围

| 文件 | 职责 |
|---|---|
| `shared/src/domain/accounts.ts` | 账户类型、账户种类能力表/标签、命令与事件常量、账户辅助函数 |
| `backend/src/commands/accounts.ts` | 账户命令、登录设备码模拟、SQLite kv 持久化（`accounts`、`storage_location`） |
| `frontend/src/stores/accountStore.ts` | `AuthStore` 还原（状态 + 动作）、命令封装、服务端事件绑定 |
| `frontend/src/features/auth/**` | 设备码视图、统一登录流程、添加账户弹窗、Manage accounts 按钮、企业地址校验、Azure CLI hook、账户设置区、Button/图标 |
| `frontend/src/features/onboarding/**` | `WordReveal`、`OnboardingWaveCanvas`、`HolographicMona`、`StartupPermissionPrompt`、`onboardingStore` |
| `frontend/src/pages/OnboardingPage.tsx` | `/onboarding` 页面（默认导出），步骤机与逐字文案 |
| `docs/research/07-auth.md` | 来源切片、原始符号映射、逐字文案与状态机记录 |

## 共享契约（`@shared/domain/accounts`）

- 类型：`Account`、`AccountKind`、`AccountAuthIssue`、`AccountsListPayload`、`StorageLocationPayload`、`AzureCliAccount`、
  事件负载（`LoginProgressEvent`、`LoginSucceededEvent`、`LoginFailedEvent`、`AccountsListEvent`、`AccountRemovalFailedEvent`、
  `AccountAuthRefreshedEvent`）。
- 常量：`ACCOUNT_KIND_CAPABILITIES`、`ACCOUNT_KIND_LABELS`、`ACCOUNT_COMMANDS`、`ACCOUNT_EVENTS`、`DEFAULT_ACCOUNT_HOST`、
  `DEFAULT_ACCOUNT_LOGIN_URL`、`STORAGE_LOCATION_DEFAULT_PATH`。
- 函数：`isAccountKind`、`capabilitiesForKind`、`isDotComAccount`、`isGitHubCloudAccount`、`isGitHubAccount`、
  `isEnterpriseCloudAccount`、`isEnterpriseServerAccount`、`isMicrosoftAccount`、`isGoogleAccount`、
  `canOwnCopilotProvider`、`supportsIssueActions`、`supportsGenericAuthRecovery`、`supportsProviderSignIn`、
  `accountKindLabel`、`isGitHubCloudHost`、`accountHostFromUrl`、`resolveAccountHost`、`accountAvatarUrl`、`accountHandle`、
  `accountDisplayName`、`accountDescription`、`hasMultipleGitHubHosts`、`pickDefaultGitHubAccount`、`resolveGitHubAccount`、
  `resolveSessionAccountDescription`、`defaultLoginForKind`。

## 后端命令（`backend/src/commands/accounts.ts`）

每个命令仅在 `registry.has(name)` 为假时注册，避免与其他模块冲突。

| 命令 | 参数 | 响应 / 事件 |
|---|---|---|
| `list_accounts`（别名 `accounts_list`） | — | `{ accounts, gist_sharing_unavailable_reason: null }`；首次调用在 kv `accounts` 写入演示账户 |
| `account_start_login`（别名 `accounts_add`、`accounts_sign_in`） | `kind`、`host?` | `{ started: true }`；立即广播 `account_login_progress`（设备码、`verification_uri`），1200ms 后新增账户并广播 `account_login_succeeded` 与 `accounts_changed` |
| `refresh_github_account_auth` | `account_id`、`request_id?` | `{ started: true }`；广播 `github_account_auth_refreshed` 与 `account_login_succeeded`；不存在则广播 `account_login_failed` 并返回 `{ started: false }` |
| `cancel_github_auth` | `request_id?` | `{ cancelled: boolean }`；取消待完成的登录定时器 |
| `remove_account`（别名 `accounts_remove`） | `account_id` | `{ removed: true, accounts, gist_sharing_unavailable_reason }`；成功后重选默认账户并广播 `accounts_changed`；不存在广播 `account_removal_failed` 并抛出 `not_found` |
| `set_default_github_account`（别名 `accounts_switch`） | `account_id` | `{ accounts, gist_sharing_unavailable_reason }`；广播 `accounts_changed` |
| `logout_github` | — | `{ ok: true }`；清空账户，广播 `github_logout_success` 与 `accounts_changed`（空列表） |
| `get_github_account_auth_statuses` | — | `{ statuses: [{ accountId, status: 'ok' }] }` |
| `get_account_quota` | `account_id?` | 额度快照 `{ account_id, has_quota, can_upgrade_plan, overage_count, overage_entitlement, reset_date, usage }` |
| `list_account_orgs` | `account_id?` | `{ orgs: [{ login, name, avatarUrl }] }` |
| `resolve_azure_cli_account` | `base_url` | `{ userName, tenantId }`；非法 URL 抛错 |
| `cancel_resolve_azure_cli_account` | `request_id?` | `{ cancelled: true }` |
| `get_storage_location` | — | `StorageLocationPayload`；广播 `storage_location` |
| `update_storage_location` | `path` | 保存到 kv `storage_location`，广播 `storage_location` |

设备码字符集与原版一致（`ABCDEFGHJKLMNPQRSTUVWXYZ0123456789`，`XXXX-XXXX`）。登录产物：`github`→`octocat`（重复时追加
`-2`、`-3`），`microsoft`→`microsoft-user`，`google`→`google-user`，企业服务器/云账户→`enterprise-user`（host 取
`host` 参数或默认值）。`accounts` 数组持久化为 JSON，`isDefault` 始终唯一（缺失时归到首项）。

## 前端状态层（`frontend/src/stores/accountStore.ts`）

- `accountStore` 由 `createStore` 创建，`useAccountStore(selector)` 通过 `useStore` 订阅。
- 状态字段与动作按 `AuthStore` 原语义移植：认证中标志、设备码、重授权请求匹配（`lastReauthorizedAccountId` /
  `lastReauthorizedRequestId`）、账户认证问题字典与权限问题列表、Copilot/额度元数据、`setAccounts` 清理已删账户相关缓存等。
- 附加动作 `applyAccountsPayload(accounts, reason)`：调用 `setAccounts` 后依据默认 GitHub 账户切换 `isAuthenticated` /
  `setAuthenticated`，无账户时置 `authIssue: missing_token`。
- 命令封装：`requestAccountsList`、`requestAccountLogin(kind, host?)`、`requestCancelLogin`、`requestRemoveAccount`、
  `requestSetDefaultAccount`、`requestRefreshAccountAuth`。均使用 `queueIfDisconnected: false`。
- `bindAccountEvents()` 订阅 `onServerEvent`：处理 `accounts_list`、`accounts_changed`、`account_login_progress`、
  `account_login_succeeded`、`account_login_failed`、`github_account_auth_refreshed`、`github_logout_success`、
  `account_removal_failed`、`account_profile_updated`。返回解绑函数。

## 前端认证组件（`features/auth`）

- `AccountDeviceCodeView`：设备码抖动定格、自动复制状态、打开浏览器时序（800/1600/2500ms + 250ms/400ms）、120s 重试提示、
  `Open browser` / `Copy link`、`account-device-code-live-region`。
- `AccountAuthFlow`：`mode: 'add' | 'refresh'`，按 `kind` 切换设备码视图或浏览器授权等待文案；刷新模式显示
  `Refreshing` 徽章账户摘要；错误内联提示 + `Try again`；底部 `Cancel` / `Back to accounts`；成功后自动返回。
- `AddAccountDialog`：标题 `Add GitHub account` / `Refresh GitHub authorization`；点击 `Authorize` 生成 `request_id`，
  调 `startAccountAuthenticating` 并发送登录/刷新命令；成功后关闭；关闭时取消进行中的登录并 `clearAuthFlow`。
- `AccountSettingsSection`：`Connected accounts` 列表、Add account 菜单、行内默认/更新授权/移除确认/登出，子视图切换
  `AccountAuthFlow` 与 `EnterpriseAccountForm`。
- `EnterpriseAccountForm`：Server/Cloud 两种表单，复刻 `enterprise-validate-url` 全部错误文案与 `enterprise-url-announcer`。
- `ManageAccountsButton`：`Manage accounts` 按钮，默认导航 `/settings?section=account`，可传 `onOpenAccounts` 覆盖。
- `useAzureCliAccountSetup(baseUrl, enabled, providerId)`：800ms 防抖后调用 `resolve_azure_cli_account`（90s 超时，Abort 取消）。
- `Button`：按原版 `data-variant`/`data-size` 类集合（default/primary/danger/invisible × small/medium/large）还原。

## 引导（`features/onboarding` + `pages/OnboardingPage.tsx`）

- `onboardingStore`：初始值来自 `localStorage['copilot-rebuild.onboarded'] === 'true'` 或 `copilot-onboarding` v2 快照；
  `completeOnboarding()` / `resetOnboarding()` 同步写两个 localStorage 键并调用 `updateSetting('onboarding.completed', value)`。
- `WordReveal`：按空白切词，逐词套 `animate-onboarding-word-reveal` 与延迟，动画结束移除类并置 `opacity:1`；`onComplete`
  在总延迟后回调（减少动效偏好时 0ms）。
- `OnboardingWaveCanvas`：`size-8 md:size-12` 容器的 canvas 波浪 Logo；`animate` 控制 rAF。
- `HolographicMona`：原版全息渐变描边与悬停旋转层。
- `StartupPermissionPrompt`：权限提示卡片结构与 `Allow` / `Always allow … for this session` / `Always allow … for this
  location` / `Don’t <verb>` 标签构造器 `buildPermissionLabels`。
- `OnboardingPage`（默认导出）：
  - 挂载时 `bindAccountEvents()` + `requestAccountsList()`；卸载解绑。
  - 步骤：`welcome`、`enterprise`、`authorize`、`repositories`、`health-check`、`missing-features`、`complete`；支持
    `?step=<name>` 直达。
  - `welcome` 依据当前默认 GitHub 账户显示 `Continue as @<login>` 或 `Sign in to GitHub`；登录调用
    `account_start_login` 并进入 `authorize`。
  - `authorize` 显示 `AccountDeviceCodeView`；认证成功后 `Continue` 进入 `repositories`；错误显示 `Authorization error:`。
  - `repositories` 读取 `get_storage_location` 显示 `Clone location`，提供示例仓库勾选、`Browse GitHub...`、
    `Run health check`、`Continue` / `Skip`。
  - `health-check` 600ms 后展示 `GitHub auth` / `Copilot Runtime` / `Version` 行，可 `Check again`。
  - `missing-features` 显示订阅缺失文案与 `Open Copilot settings` / `Sign out`。
  - 全局快捷键：`Escape` 完成引导并返回 `/`；`Mod+d` 换账户登录；`Mod+e` 企业云步骤。
  - 进入 `complete` 播放 `animate-onboarding-completion-out`，调用 `completeOnboarding()` 后 360ms 导航 `/`（replace）。

## 路由与集成

- `/onboarding` 由 `frontend/src/router/routes.tsx`（R02）导入 `pages/OnboardingPage.tsx` 默认导出。
- 其余领域可复用：`ManageAccountsButton`、`AccountSettingsSection`、`AccountAuthFlow`、`AddAccountDialog`、
  `AccountDeviceCodeView`、`useAzureCliAccountSetup`、`useAccountStore` / `accountStore`、`bindAccountEvents()`、
  `onboardingStore`。

## 验证

- `npx tsc --noEmit -p shared/tsconfig.json`、`npx tsc --noEmit -p backend/tsconfig.json`、
  `npx tsc --noEmit -p frontend/tsconfig.json` 对本切片文件无报错（仓库内其他成员文件当前存在语法/类型错误，与本切片无关；
  本切片单独以等价 tsconfig 仅包含自身文件时 `tsc --noEmit` 通过）。
- WebSocket 冒烟：`list_accounts` → 返回演示账户；`account_start_login` → 收到 `account_login_progress`、`account_login_succeeded`、
  `accounts_changed`；`remove_account` → 广播并更新默认账户；`get_storage_location` → `{ path: '~/Copilot' }`。
