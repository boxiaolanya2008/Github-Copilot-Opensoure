# features/auth

GitHub 登录与账户管理 UI。

- `SignIn`：设备码流程与个人访问令牌（PAT）二选一，真实调用后端 `account_start_login` / `account_sign_in`。
- `AccountDeviceCodeView`：展示后端返回的真实 `user_code` 与 `verification_uri`，提供复制、打开浏览器、倒计时、过期重试与 `account_poll_login` 轮询。
- `AddAccountDialog`：在弹窗中提供 PAT 或设备码登录，刷新模式可重新校验已存 token 或重新登录。
- `AccountSwitcherMenu`：账户切换菜单（切换默认、添加账户、管理账户、退出登录）。
- `AccountSettingsSection`：设置页账户区——真实登录状态、添加账户（GitHub.com / Enterprise Cloud / Enterprise Server）、设为默认、更新授权、移除、退出。
- `AccountAuthFlow` / `EnterpriseAccountForm` / `ManageAccountsButton` / `Button` / `icons` / `enterpriseUrl`：流程与基础组件。

命令契约见 `shared/src/domain/accounts.ts`，后端实现见 `backend/src/github/auth.ts` 与 `backend/src/commands/accounts.ts`。
