# 45 — 独立登录与引导页（subsystem，R2-06）

## 范围

| 文件 | 职责 |
|---|---|
| `frontend/src/pages/OnboardingPage.tsx` | 独立的 `/onboarding` 页面（默认导出），完整渲染 `welcome` / `enterprise` / `authorize` / `repositories` / `health-check` / `missing-features` / `missing-subscription` / `complete` 流程 |
| `frontend/src/features/onboarding/onboardingStore.ts` | 完成标记持久化与重置；同步 `appStore.hasCompletedOnboarding`、`localStorage` 与后端设置项 |
| `frontend/src/features/onboarding/onboardingRouting.ts` | 首次启动/登录态入口判定纯函数（对照原版 `App-CadoFbyw.js` 的路由守卫 `fK`） |
| `frontend/src/features/onboarding/OnboardingEntryRedirect.tsx` | 路由守卫组件，挂载到 App 根层后按 `resolveOnboardingRedirect` 重定向 |
| `frontend/src/features/onboarding/OnboardingWaveCanvas.tsx` | 引导徽标动画画布；通过 `@/lib/cssColor` 探针解析主题色，避免向 `addColorStop` 传 `var(--*)` |
| `frontend/src/features/onboarding/WordReveal.tsx` | 标题逐词淡入 |
| `frontend/src/features/onboarding/HolographicMona.tsx` / `StartupPermissionPrompt.tsx` | 引导配套视觉与启动权限弹层结构 |
| `frontend/src/features/cloudAuth/CloudBrowserLogin.tsx`（R2-12） | 浏览器云端登录入口；`OnboardingPage` 通过 `import { CloudBrowserLogin } from '@/features/cloudAuth/CloudBrowserLogin'` 使用 |

`/sign-in` 独立登录页由 R2-05（`frontend/src/pages/SignInPage.tsx`）提供；本页只负责引导流程。

## 步骤与行为

| 步骤 | 展示与交互 |
|---|---|
| `welcome` | 标题 `GitHub, the fastest way from idea to done...`；未登录：主入口为 `GitHubBrowserLogin`（浏览器 GitHub OAuth，`github_oauth_start`/`github_oauth_status`），其次设备码 `Sign in to GitHub`（立即发起 `account_start_login` 并进入 `authorize`）、`Sign in to GitHub Enterprise Cloud (*.ghe.com)`（`Mod+E`），以及 `CloudBrowserLogin` 浏览器云端登录入口（标题 `Sign in with GitHub in browser`）；浏览器 OAuth / 云端登录成功后进入 `repositories`；已登录：直接显示 `Continue as @login`（跳过登录进入 `repositories`，随后 `Continue`/`Skip` 完成引导）、`Use a different account`、`sign in with GitHub Enterprise Cloud (*.ghe.com)`，下方保留 `GitHubBrowserLogin` 与 `CloudBrowserLogin` |
| `enterprise` | 输入 `https://example.ghe.com`，1800ms 去抖/失焦校验，`Continue` / `Cancel`；`github.com` 地址引导回普通登录；提交后以 host 进入 `authorize` 并发起设备码 |
| `authorize` | 原版设备码视图：复制/自动复制、打开浏览器、等待授权、120s 后 `Issues with authorization? Try again`、`Authorization complete`；已授权后 1200ms 自动推进：`copilotAccess === false` → `missing-subscription`，`copilotCapable === false` → `missing-features`，否则 `repositories`；`Cancel` 取消登录回到 `welcome` |
| `repositories` | 标题 `Connect your work. Start with a local folder or a repository.`；`Clone location` 来自 `get_storage_location`；`Browse GitHub...` 弹层读取真实 `list_repositories`；`Use a different account`、`Continue` / `Skip` 均触发完成 |
| `health-check` | `Copilot Runtime` / `GitHub auth` / `Git` / `Storage` 四行；`Copilot Runtime` 与 `Git` 在重建后端无对应命令时如实显示 `Not found`；`Continue` / `Back` / `Check again` |
| `missing-features` | `Your administrator needs to enable the GitHub Copilot app.` + `Open Copilot settings` / `Sign out` |
| `missing-subscription` | `You need an active GitHub Copilot subscription to use the app.` + `See subscriptions` / `Sign out` |
| `complete` | 完成态：当前/最后一步播放 `animate-onboarding-completion-out` 或 520ms 定时后写回完成标记并 `navigate('/', { replace: true })` |

完成/跳过统一走 `finalizeOnboarding()`：写入 `onboardingStore.completeOnboarding()`（同时同步 `appStore`、`localStorage` 与 `update_setting('onboarding.completed', true)`）后回到 `/`。`Escape` 直接完成并回 `/`；`?step=complete` 在 520ms 后走同一路径。未登录完成引导同样回到 `/`（由 `RequireAuth` 决定后续进入 `/sign-in` 或主界面）。

## 登录 → 引导 → 主界面衔接（R3-07）

- 登录成功（独立登录页 `/sign-in` 或引导页内置的 `GitHubBrowserLogin` / `CloudBrowserLogin` / 设备码）：若 `onboardingStore.hasCompletedOnboarding === false`，进入 `/onboarding`；已完成引导时进入 `/`。
- 已登录访问 `/onboarding`：`welcome` 步骤显示 `Continue as @<login>`，点击后跳过登录直接进入 `repositories`，`Continue`/`Skip` 完成引导并回 `/`。
- 未登录访问 `/onboarding`：页面正常渲染，可通过 `GitHubBrowserLogin`（首选）、`CloudBrowserLogin` 或设备码完成登录后再完成引导；`Escape` 也可直接完成引导并回 `/`。
- 页面卸载时若仍处于设备码登录中，取消登录并清理 `accountStore` 登录流。
- `?reset=1` / `?force=1` 在组件挂载或 query 变化时调用 `resetOnboarding()` 并回到 `welcome`；`?step=<name>` 随 query 变化同步到对应步骤。

## 入口与路由语义

原版 `App-CadoFbyw.js` 的守卫逻辑已提取为可测试纯函数。R3-07 起登录门禁由 `RequireAuth`（w3-auth-gate）接管，`OnboardingEntryRedirect` 仅负责引导入口：`isLoadingAuth` 时跳过；未完成引导或已登录但 Copilot app 被禁用时强制 `/onboarding`；在 `/onboarding` 且已登录、已完成且未被禁用时回 `/`；不再把"已完成但未登录"的用户弹回 `/onboarding`（未登录访问受保护路由由 `RequireAuth` 送往 `/sign-in`）。函数签名：

- `resolveOnboardingRedirect({ isLoadingAuth, isAuthenticated, hasAuthIssue, hasCompletedOnboarding, isCopilotAppAccessBlocked, pathname, search })`
- `isOnboardingResetRequested(search)`：`?reset=1`、`?force=1`（或 `true`）
- `isOnboardingEntryRequested(search)`：重置参数或任意非空 `?step=`

由 `wx-router-shell`（R2-07）在 App/路由根层挂载 `<OnboardingEntryRedirect />` 即恢复"首次启动/未登录时显示引导"。

强制重新进入完整引导：

- `/onboarding?reset=1` 或 `/onboarding?force=1`：进入时调用 `onboardingStore.resetOnboarding()`，清空完成标记并回到 `welcome`，且守卫不会把用户弹回 `/`。
- `/onboarding?step=<welcome|enterprise|authorize|repositories|health-check|missing-features|missing-subscription|complete>`：直达指定步骤；同时绕过"已完成 → `/`"的重定向。
- 无 query 访问 `/onboarding`：按守卫语义，已登录且已完成引导时回到 `/`（与引导页外入口语义一致）；未登录或未完成引导时停留在引导页。侧栏/首页/命令面板入口应使用 `/onboarding?reset=1` 或先调用 `resetOnboarding()`。

## 持久化键

| 键 | 形态 | 说明 |
|---|---|---|
| `copilot-onboarding` | JSON `{ state: { hasCompletedOnboarding: boolean }, version: 2 }` | 原版 zustand persist `OnboardingStore` 的 key/name/version；`version < 2` 时迁移为 `false` |
| `copilot-rebuild.onboarded` | 字符串 `'true'`（完成时写入，重置时移除） | 兼容既有 `GuardedNavigate.isOnboardingComplete()` 读取 |
| 设置项 `onboarding.completed` | boolean | 通过 `update_setting` 同步到后端 |

`onboardingStore.completeOnboarding()` / `resetOnboarding()` 同时调用 `appStore.completeOnboarding()` / `resetOnboarding()`，保证 `hasCompletedOnboarding` 在 store 与本地存储之间一致。

## OnboardingWaveCanvas

原版 `OnboardingWaveCanvasImpl--wD22wFS.js` 为 WebGL GLB（`/assets/invertocat-wave-DMKmGklN.glb`）场景；重建版用 2D canvas 绘制等效波形成员，并保留 `data-testid="onboarding-wave-canvas"` 与 `data-asset`。T01 修复要点：不再把 `var(--*)` 直接传给 `CanvasGradient.addColorStop`，改为 `resolveThemeColors()`（经 `@/lib/cssColor` 探针元素 + `getComputedStyle` 解析为真实 `rgb(...)`）并通过 `observeThemeChanges()` 监听主题属性变化重绘，绘制过程无 `addColorStop` 异常。

## 验证

```bash
npx tsc --noEmit -p frontend/tsconfig.json
npx vitest run tests/auth-pages.test.ts
```

`CloudBrowserLogin` 由 R2-12（`feat/r2-12-cloud-frontend`）提供；在 R2-12 合并前单独检出本分支执行 `tsc` 会报 `@/features/cloudAuth/CloudBrowserLogin` 模块缺失，合并后即可解析。

## 已知差距

- `list_local_folders` / `search_top_repos` / `get_healthcheck` 后端未实现，`repositories` 使用 `list_repositories`，`health-check` 的 `Copilot Runtime` / `Git` 如实显示 `Not found`。
- `missing-features` 仅在默认账户 `copilotCapable === false` 时由授权步骤自动进入；更细的管理员策略字段后端尚未提供。
- 原版 `provider-setup`（模型提供商配置）步骤未在重建版引导中提供入口。
