# 67 — Account Menu（侧栏账户菜单子系统，R7-02 方向修复）

## 1. 范围

- `frontend/src/features/accountMenu/AccountMenu.tsx`：侧栏底部账户触发按钮与向上弹出的账户菜单（portal + fixed）。
- `frontend/src/features/accountMenu/CloudAccountSection.tsx`：设置页云端账户区块（无弹层）。
- `frontend/src/features/auth/AccountSwitcherMenu.tsx`：多账户切换菜单（同样向上弹出）。
- 只读接入：`frontend/src/shell/SidebarFooter.tsx`（`<AccountMenu className="min-w-0 flex-1" align="start" />`）。
- 调研记录：[docs/research/67-account-menu.md](../research/67-account-menu.md)
- 旧版说明：[docs/subsystems/48-account-menu.md](./48-account-menu.md)（保留历史记录）。

## 2. 模块结构

| 文件 | 职责 |
|---|---|
| `AccountMenu.tsx` | 导出 `AccountMenu`、`AccountMenuProps`；触发按钮 + `createPortal` 到 `document.body` 的 `role="menu"` 弹层 |
| `CloudAccountSection.tsx` | 导出 `CloudAccountSection`、`CloudAccountSectionProps`；云连接状态与登录/退出按钮 |
| `index.ts` | barrel 导出（API 不变） |
| `AccountSwitcherMenu.tsx` | 导出 `AccountSwitcherMenu`、`AccountSwitcherMenuProps`；账户列表切换与 `AddAccountDialog` |

## 3. 行为契约（AccountMenu）

| Prop | 类型 | 默认 | 说明 |
|---|---|---|---|
| `align` | `'start' \| 'end'` | `'end'` | 弹层与触发按钮左/右对齐（`SidebarFooter` 传 `'start'`） |
| `className` | `string` | — | 外层容器附加类 |
| `onNavigate` | `(path: string) => void` | `useNavigate()` | 跳转覆盖 |

- 触发按钮：`h-7 w-full gap-2 rounded-medium px-1`；已登录显示 20px `AuthAvatar` + `@login` + `ChevronDownIcon`，`aria-label="@login, open user menu"`；未登录显示 `Sign in`。
- 弹层方向：**始终优先向上展开**（原版 `side="top" align="start" sideOffset={4}`）。以触发按钮矩形为锚点：
  - `left`：`align === 'start'` 取按钮左缘，否则取按钮右缘减 248；夹取在视口左右 8px 内。
  - 默认 `bottom = window.innerHeight - rect.top + 4`（底边距 = 按钮上方 4px，即弹层在按钮上方）。
  - 上方空间不足且下方足够时翻转：`top = rect.bottom + 4`。
  - `resize` 与 `scroll`（捕获）时重新定位；菜单在定位完成前 `visibility: hidden`。
- 弹层渲染：`createPortal` 到 `document.body`，`position: fixed`，类 `z-context-menu flex w-[248px] min-w-[248px] max-w-[248px] flex-col rounded-large surface-floating bg-clip-padding p-1 shadow-[var(--shadow-floating-border-medium)]`；`data-testid="account-menu"`、`data-side="top"`、`data-align`。因脱离侧栏滚动/溢出容器，不会被裁剪。
- 菜单内容：
  - 已登录账户头部（`data-testid="user-menu-account"`，`data-account-menu-github`）：28px 头像、`@login`（`text-caption font-semibold`）、名称/主机（`text-caption text-muted`）。
  - Cloud account 区块（`data-testid="account-menu-cloud"`）：状态图标（`SpinnerIcon`/`CheckIcon`/`CautionIcon`）、云端用户或状态文本、`Sign out` / `Sign in with GitHub in browser`。
  - 未登录 `Sign in` → `/sign-in`；`Set up Copilot` → `/onboarding`；`Get started` → `/get-started`；已登录 `Manage accounts` → `/settings?section=account`、`Sign out of GitHub`（`requestLogoutGithub()`，`danger`）。
  - 菜单项左侧 16px 图标（`ArrowUpRightIcon`/`PlusIcon`/`SettingsIcon`/`CloseIcon`）。
- 关闭：点击触发容器与 portal 菜单之外、`Escape`、选择菜单项后；操作结果写入 `aria-live="polite"`。
- 挂载时绑定账户事件、按需请求账户列表；云状态为 `unknown` 时调用 `refreshStatus()`。

## 4. 行为契约（AccountSwitcherMenu）

- 同样 `createPortal` + `fixed` 向上锚定（宽 280px，`data-side="top"`、`data-align`），越界夹取与空间不足翻转；`resize`/`scroll` 重算；外部点击同时检查触发容器与 portal。
- `AddAccountDialog` 保持原位渲染；导出与 props 不变。

## 5. 接入

```tsx
import { AccountMenu } from '@/features/accountMenu';

<AccountMenu align="start" className="min-w-0 flex-1" onNavigate={(path) => navigate(path)} />
```

## 6. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json` 通过。
- 原版依据与差异见 [docs/research/67-account-menu.md](../research/67-account-menu.md)。
