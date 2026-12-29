# 45 — 登录页面（research，第二轮 R2-05）

只读来源切片：`github-app-no-soure/files/github-exe-extracted/assets/`。本文件记录独立 `/sign-in` 页面的原版文案出处、
组件映射与登录状态机；账户管理与引导页细节见 `docs/research/07-auth.md`。

## 原版依据

| 资源 | 角色 | 本页复用的文案/行为 |
|---|---|---|
| `router-CRF5z5Cx.js`（onboarding 区段） | `WelcomeStep` / `EnterpriseStep` / `AuthorizeStep` | 品牌标题与说明、`Sign in to GitHub`、`Sign in to GitHub Enterprise Cloud (*.ghe.com)`、`Use a different account`、`Continue as @<login>`、`Authorization complete`、`Authorize the app in your browser` 等设备码状态机 |
| `AccountAuthFlow-B_TBG7Vj.js` | 登录流标题与错误态 | `Authorization failed`、`Try again`、`Cancel`、`Authorize with GitHub.com in your browser using a device code.` |
| `AccountDeviceCodeView-5zYHDf2x.js` | 设备码视图 | `frontend/src/features/auth/AccountDeviceCodeView.tsx` 原样复用（抖动、自动复制、打开浏览器、120s 重试） |
| `AccountSettingsView-p_AG01Iw.js` | 企业账户表单 | `Add Enterprise Cloud account`、`Enter the address of your GitHub Enterprise Cloud instance.`（`EnterpriseAccountForm`） |

## 页面与路由契约

- 页面：`frontend/src/pages/SignInPage.tsx`（默认导出 `SignInPage`），独立卡片布局（`data-testid="sign-in-page"`），
  不依赖 `HomePage` 内嵌，自带事件绑定与账户列表加载。
- 路由：由路由 worker 在 `frontend/src/router/routes.tsx` 注册 `<Route path="sign-in" element={<SignInPage />} />`，
  路径常量 `PATHS.signIn = '/sign-in'`（`frontend/src/router/paths.ts`）。
- 浏览器云端登录入口：页面底部渲染 `CloudBrowserLogin`，导入路径
  `@/features/cloudAuth/CloudBrowserLogin`（由 cloud 前端 worker 实现，无必传 props；组件自身处理云登录状态）。

## 状态与文案（逐字来自 bundle）

1. `idle`（未登录）：品牌 `GitHub` + `, the fastest way from idea to done. Run sessions in parallel, track your progress,
   and keep your work moving.`；按钮 `Sign in to GitHub`（aria-label `Sign in to GitHub, Mod + d. Opens in a new browser tab.`）、
   `Sign in to GitHub Enterprise Cloud (*.ghe.com)`；提示 `Sign-in opens your default browser. Authorize the app there, then
   return here to continue.`。
2. `idle`（已有 GitHub 账户）：`Continue as @<login>`、`Use a different account`（aria-label `Use a different account,
   Mod + d. Opens in a new browser tab.`）、`Or` + `sign in with GitHub Enterprise Cloud (*.ghe.com)`。
3. `enterprise`：`EnterpriseAccountForm kind="cloud"` 校验并归一化 `*.ghe.com` 地址，提交后以该 host 发起设备码登录。
4. `login`：标题 `Sign in to GitHub`、说明 `Authorize with GitHub.com in your browser using a device code.`，主体为
   `AccountDeviceCodeView`（`hostLabel` = 企业 host 或 `GitHub.com`），底部 `Cancel`。
5. 失败态：标题 `Authorization failed`、`role="alert"` 错误横幅、按钮 `Try again` / `Cancel`。
6. 成功态：检测到新增 GitHub 账户后清理登录流并显示 `Authorization complete`、账户行（`@<login> · <host>`）与
   `Continue as @<login>`（跳转 `/`）。

## 实现映射

| 行为 | 实现 |
|---|---|
| 发起登录 | `accountStore.startAccountAuthenticating(undefined, null)` + `requestAccountLogin('github', host)` |
| 设备码 | `AccountDeviceCodeView`（内部 `useDeviceLoginPolling`） |
| 成功判定 | 记录进入登录时的账户 id 集合，出现新的 `github` 账户即成功并 `clearAuthFlow()` |
| 取消/卸载 | `requestCancelLogin()` + `clearAuthFlow()` |
| 事件绑定 | `bindAccountEvents()` + `requestAccountsList()`（挂载时） |

## 兼容性

`frontend/src/features/auth/index.ts` 的既有导出保持不变，设置页（`AccountSettingsSection`）与引导页
（`OnboardingPage`）对 `AccountAuthFlow`、`AccountDeviceCodeView`、`EnterpriseAccountForm` 的引用不受影响。

## 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`：在 `@/features/cloudAuth/CloudBrowserLogin` 合并前会报缺模块
  （由 cloud 前端 worker 提供），其余无错误。
