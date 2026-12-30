# features/accountMenu

独立账户菜单与云端账户区块组件，供侧栏（shell）和设置页接入独立 `/sign-in`、`/onboarding`、`/get-started` 入口与云端登录状态。

- `AccountMenu`：账户下拉菜单（触发按钮 + `createPortal` 到 `document.body` 的 `role="menu"` 弹层，`fixed` 定位，宽 248px，`surface-floating` / `rounded-large` / `shadow-[var(--shadow-floating-border-medium)]` 类）。弹层默认在触发按钮上方 4px 向上展开（`align` 控制左/右对齐），下方空间不足时自动翻转，避免被侧栏溢出容器裁剪（对齐原版 `side="top" align="start" sideOffset={4}`）。
  未登录显示 `Sign in` → `/sign-in`、`Set up Copilot` → `/onboarding`、`Get started` → `/get-started`；
  已登录显示 GitHub 账户（`accountStore` 默认账户或 `user`）与云端登录状态（`cloudStore`：已登录显示用户名/邮箱与 `Sign out`，未登录显示 `Sign in with GitHub in browser` → `/sign-in`），另含 `Manage accounts` → `/settings?section=account` 与 GitHub `Sign out of GitHub`。点击外部或按 `Escape` 关闭。
  原版依据与差异见 `docs/research/67-account-menu.md`。
- `CloudAccountSection`：设置页风格区块，展示连接状态、云端账户信息、GitHub 账户/最近错误、`Refresh`、`Sign out`、`Reconnect` / `Sign in with GitHub in browser`（内联展开 `CloudBrowserLogin`）与跳转 `/sign-in` 的入口。

依赖：`@/stores/accountStore`、`@/stores/cloudStore`（`useCloudStore` / `cloudStore`）、`@/features/cloudAuth/CloudBrowserLogin`、`@/features/auth`（`Button`、`AuthAvatar`、`icons`）、`@shared/domain/accounts`。

接口与接入方式见 `docs/subsystems/67-account-menu.md`（旧版说明 `docs/subsystems/48-account-menu.md`）。
