# Subsystem 48 — Account Menu

独立账户下拉菜单与云端账户设置区块，供壳层（侧栏/顶栏）与设置页接入 `/sign-in`、`/onboarding`、`/get-started` 及云端登录状态（kcool.work）。

## 文件

| 路径 | 作用 |
|---|---|
| `frontend/src/features/accountMenu/AccountMenu.tsx` | 账户下拉菜单（触发按钮 + `role="menu"` 弹层） |
| `frontend/src/features/accountMenu/CloudAccountSection.tsx` | 设置页风格云端账户区块（状态、账户信息、退出、重连、内联 `CloudBrowserLogin`） |
| `frontend/src/features/accountMenu/index.ts` | barrel 导出 |
| `frontend/src/features/accountMenu/README.md` | 模块说明 |
| `docs/subsystems/48-account-menu.md` | 本文档 |

## 依赖

- `@/stores/accountStore`：`useAccountStore`、`accountStore`、`bindAccountEvents`、`requestAccountsList`、`requestLogoutGithub`；`@shared/domain/accounts` 的 `pickDefaultGitHubAccount`。
- `@/stores/cloudStore`（S43，wx-cloud-store）：`useCloudStore` 读取 `status`（`unknown | signed_out | signed_in | error`）、`user`（`CloudUser | null`）、`baseUrl`、`loading`、`error`；`cloudStore.getState().refreshStatus()` / `logout()`。
- `@/features/cloudAuth/CloudBrowserLogin`（wx-cloud-frontend）：`CloudBrowserLogin`（props `{ onSignedIn?, className? }`）。
- `@/features/auth`：`AuthAvatar`、`Button`、`icons`（`CheckIcon`、`ChevronDownIcon`、`CautionIcon`、`SpinnerIcon`）。

## 组件 API

### `AccountMenu`

```tsx
import { AccountMenu } from '@/features/accountMenu';

<AccountMenu align="end" className="w-full" onNavigate={(path) => navigate(path)} />
```

| Prop | 类型 | 默认 | 说明 |
|---|---|---|---|
| `align` | `'start' \| 'end'` | `'end'` | 弹层相对触发按钮的左/右对齐 |
| `className` | `string` | — | 外层容器附加类 |
| `onNavigate` | `(path: string) => void` | 使用 `useNavigate()` | 覆盖跳转行为（测试或自定义路由） |

行为：

- 触发按钮：已登录显示 `AuthAvatar` + `@login`；未登录显示 `Sign in`；`aria-haspopup="menu"` / `aria-expanded`。
- 未登录菜单项：`Sign in` → `/sign-in`、`Set up Copilot` → `/onboarding`、`Get started` → `/get-started`。
- 已登录：顶部显示 GitHub 账户（默认 `Account` 或 `accountStore.user` 的名字、登录名、主机）。
- 云端区块（`Cloud account`）：已登录显示云端用户名称、`@login · email` 与 `Sign out`（调用 `cloudStore.logout()`）；未登录/错误显示状态（`Not signed in` / `Connection error` / `Checking…`）与 `Sign in with GitHub in browser` → `/sign-in`。
- 已登录附加项：`Manage accounts` → `/settings?section=account`、`Sign out of GitHub`（`requestLogoutGithub()`）。
- 关闭：点击外部 `mousedown`、`Escape`、选择菜单项后关闭；操作结果写入 `aria-live="polite"` 区域。
- 挂载时绑定账户事件、未加载时请求账户列表；云状态为 `unknown` 时调用 `refreshStatus()`。
- 弹层类：`surface-floating`、`rounded-large`、`shadow-[var(--shadow-floating-border-medium)]`、`z-context-menu`，与 composer 菜单一致。

### `CloudAccountSection`

```tsx
import { CloudAccountSection } from '@/features/accountMenu';

<CloudAccountSection />
```

| Prop | 类型 | 说明 |
|---|---|---|
| `className` | `string` | 外层类 |

行为：

- 标题 `Cloud account` 与说明；`Connection status` 行显示 `Connected` / `Not signed in` / `Connection error` / `Checking…` 及 `baseUrl`（`data-testid="cloud-account-status"`、`data-status`）。
- 已登录显示云端头像、名称、`@login · email`（`data-testid="cloud-account-user"`）。
- 存在 GitHub `user` 或云端错误时显示 `GitHub account` / `Last error` 行与 `Refresh`（`refreshStatus()`）。
- 操作：已登录 `Reconnect`（切换内联 `CloudBrowserLogin`）与 `Sign out`（`cloudStore.logout()`）；未登录 `Sign in with GitHub in browser`（展开内联 `CloudBrowserLogin`）与 `Open sign-in page` → `/sign-in`。
- `CloudBrowserLogin` 的 `onSignedIn` 后折叠面板并调用 `refreshStatus()` 同步云端状态。

## 接入方式

### 壳层（`frontend/src/shell/**`，wx-router-shell）

```tsx
import { AccountMenu } from '@/features/accountMenu';

<AccountMenu align="end" />
```

替换或补充现有侧栏/账户区域入口；`Sign in` 与 `Get started` 直接来自菜单，无需重复实现。

### 设置页（`frontend/src/features/settings/views/**`）

```tsx
import { CloudAccountSection } from '@/features/accountMenu';

<CloudAccountSection />
```

建议放在 `Account` 分组 `AccountSettingsSection` 之后，作为云端账户区块。

## 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`：在本分支单独运行会报缺少 `@/stores/cloudStore` 与 `@/features/cloudAuth/CloudBrowserLogin`（对应任务尚未合并 master）；按契约临时放置类型桩后验证通过，合并后即可解析。
- 合并后：未登录点击触发按钮可见 `Sign in` / `Set up Copilot` / `Get started` 并分别跳转 `/sign-in`、`/onboarding`、`/get-started`；已登录可见 GitHub 账户与云端状态；`Escape`/点击外部关闭。
- 设置页渲染 `CloudAccountSection` 可 `Refresh` / `Sign out` / 展开 `CloudBrowserLogin`。
