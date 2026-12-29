# 50 — 登录门禁（R3-03）

## 目标

未登录用户不能进入对话与主界面，必须先进入独立登录页 `/sign-in` 完成登录；已登录用户访问 `/sign-in` 自动回到首页（或登录前来源页）。

## 门禁范围

- 需要登录（由 `RequireAuth` 包裹的 layout route）：
  `/`、`/new`、`/chats`、`/chats/:chatId`、`/my-copilot`、`/get-started`、`/grid`、`/workspaces`、`/spaces`、`/canvases`、`/recent`、`/search`、`/pulls`、`/issues`、`/mywork`、`/inbox`、`/commits`、`/code`、`/extensions`、`/activity`、`/pulse`、`/security`、`/health`、`/dashboard`、`/templates`、`/workflows`、云路由（`cloud-projects`、`cloud`、`software-factories`、`projects`、`takeoff`、`dreaming`）、仓库路由 `:owner/:repo` 及其子路由、以及 404 兜底。
- 始终可访问（不经过 `RequireAuth`）：`/sign-in`、`/onboarding`。
- 设置页 `/settings` 保留原有背景 location 叠加渲染逻辑：其背景路由仍受门禁保护，未登录直接打开会因背景回落为 `/` 被重定向到 `/sign-in`。

## 组件行为

### `frontend/src/router/RequireAuth.tsx`

- 读取 `accountStore` 的 `accountsLoaded`、`isAuthenticated`、`accounts`；挂载时 `bindAccountEvents()` 绑定账户事件，未加载账户时调用 `requestAccountsList()`，请求失败时调用 `setAuthLoaded()`，避免无限加载。
- `accountsLoaded === false`：显示轻量加载态（`role="status"`，文案 `Loading…`）。
- 未登录（`!isAuthenticated` 且不存在 `kind === 'github'` 的账户）：
  `<Navigate to={PATHS.signIn} replace state={{ from: location.pathname + location.search }} />`。
- 已登录：渲染 `children`，未传 children 时渲染 `<Outlet />`。
- `SignInGate`：渲染登录页；当账户已加载且已登录时，重定向到 `location.state.from`（仅接受以单个 `/` 开头的站内路径，排除 `/sign-in`），否则回到 `PATHS.home`。

### `frontend/src/router/paths.ts`

- `PATHS.signIn = '/sign-in'` 保持兼容；新增 `PUBLIC_PATHS = [PATHS.signIn, PATHS.onboarding]` 便于测试与其他模块复用。

### `frontend/src/router/routes.tsx`

- `/sign-in` 路由 element 为 `<SignInGate><SignInPage /></SignInGate>`；其余除 `/onboarding` 外的路由全部收进无路径的 `<Route element={<RequireAuth />}>` layout route。
- 设置背景 location 逻辑（`backgroundLocationRef`、`DEFAULT_BACKGROUND_LOCATION`、`SettingsPage` 叠加）保持不变。

## 验收

- `npx tsc --noEmit -p frontend/tsconfig.json` 通过。
- `npx vitest run tests/auth-gate.test.ts` 通过，断言：
  - `routes.tsx` 用 `RequireAuth` 包裹非 `/sign-in`、非 `/onboarding` 路由，且两者在门禁之外；
  - `RequireAuth` 未登录时 `<Navigate to={PATHS.signIn} replace state={{ from: ... }} />`；
  - `RequireAuth` 读取 `accountsLoaded`/`isAuthenticated`，挂载时绑定事件并请求账户列表；
  - `SignInPage` 默认导出存在；
  - `/onboarding` 不被重定向。
- 手工验证：未登录访问 `/`、`/chats` 被重定向到 `/sign-in`；登录后访问 `/sign-in` 回到 `/`；`/onboarding` 始终可访问。
