# features/accountMenu

独立账户菜单与云端账户区块组件，供侧栏（shell）和设置页接入独立 `/sign-in`、`/onboarding`、`/get-started` 入口与云端登录状态。

- `AccountMenu`：账户下拉菜单（触发按钮 + `role="menu"` 弹层，`surface-floating` / `rounded-large` / `shadow-[var(--shadow-floating-border-medium)]` 类，对齐 composer 菜单）。
  未登录显示 `Sign in` → `/sign-in`、`Set up Copilot` → `/onboarding`、`Get started` → `/get-started`；
  已登录显示 GitHub 账户（`accountStore` 默认账户或 `user`）与云端登录状态（`cloudStore`：已登录显示用户名/邮箱与 `Sign out`，未登录显示 `Sign in with GitHub in browser` → `/sign-in`），另含 `Manage accounts` → `/settings?section=account` 与 GitHub `Sign out of GitHub`。点击外部或按 `Escape` 关闭。
- `CloudAccountSection`：设置页风格区块，展示连接状态、云端账户信息、GitHub 账户/最近错误、`Refresh`、`Sign out`、`Reconnect` / `Sign in with GitHub in browser`（内联展开 `CloudBrowserLogin`）与跳转 `/sign-in` 的入口。

依赖：`@/stores/accountStore`、`@/stores/cloudStore`（`useCloudStore` / `cloudStore`）、`@/features/cloudAuth/CloudBrowserLogin`、`@/features/auth`（`Button`、`AuthAvatar`、`icons`）、`@shared/domain/accounts`。

接口与接入方式见 `docs/subsystems/48-account-menu.md`。
