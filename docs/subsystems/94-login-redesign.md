# 94 — 登录 / 设备码重做（subsystem，R9-A-01 设计规范）

> 调研与逐字依据：[../research/94-login-redesign.md](../research/94-login-redesign.md)。
> 相关：`docs/subsystems/45-auth-pages.md`、`docs/subsystems/50-login-design.md`、`docs/subsystems/07-auth.md`。

## 1. 范围与所有权

| 文件 | 所有者任务 | 职责 |
|---|---|---|
| `docs/research/94-login-redesign.md`、`docs/subsystems/94-login-redesign.md` | R9-A-01（本任务） | 登录/设备码重做设计规范（品牌元素、四态布局、三步视觉、主题/响应式/无障碍、验收） |
| `frontend/src/features/auth/AuthBrandShell.tsx`（新） | R9-A-04 | 品牌壳：`AuthWaveBackdrop` + 440px 卡片 + `OctocatMark` + 可见 `h1` |
| `frontend/src/features/auth/AuthWaveBackdrop.tsx`（新） | R9-A-04 | 仅用 `--true-color-*` 与 `--background-color-default` 的 3+ 层 SVG 渐变波浪，reduced-motion 静止 |
| `frontend/src/features/auth/authBrandIcons.tsx`（新） | R9-A-04 | `OctocatMark`：bundle `icons-BkU4bVZY.js` 的 16×16 mark-github 路径 |
| `frontend/src/features/auth/AccountDeviceCodeView.tsx` | R9-A-04 | 三步视觉（`Copy code` / `Open GitHub` / `Authorize`）与新增 `data-testid`，保留全部导出/时序/文案 |
| `tests/r9a-auth-brand.test.ts`（新） | R9-A-04 | 品牌组件与设备码视图静态契约测试 |
| `frontend/src/pages/SignInPage.tsx`、`OnboardingPage.tsx`、`GitHubBrowserLogin.tsx`、`EnterpriseAccountForm.tsx`、`useDeviceLoginPolling.ts`、`features/auth/README.md` | R9-A-05 | 四态布局、默认设备码主 CTA、`Other sign-in options` 次要路径、redirect_uri 失败提示与 `Use device code instead` |
| `docs/research/94-auth-flow.md`、`docs/subsystems/94-auth-flow.md`、`tests/r9a-auth-flow.test.ts` | R9-A-05 | 流程文档与测试 |
| `backend/src/github/**`、`backend/src/commands/accounts.ts`、`backend/src/env.ts`、`shared/src/domain/accounts.ts` | R9-A-06 | 设备码不依赖 redirect_uri/client_secret；`GITHUB_OAUTH_REDIRECT_URI` / `GITHUB_OAUTH_CALLBACK_PORT`；`github_oauth_redirect_uri_invalid` 映射；不泄露凭据 |
| `frontend/src/i18n/catalog.ts`、`locales/en.ts`、`locales/zh-CN.ts` | R9-A-10 | 登记本规范新增文案（`Sign in with GitHub` / `Sign in with device code` / `Other sign-in options` / `Sign in with GitHub in browser` / `Use device code instead` / `Copy code` / `Open GitHub` / `Authorize` / redirect_uri 提示） |
| `docs/qa/round9-auth/**`、`docs/research/94-visual-qa.md`、`docs/subsystems/94-visual-qa.md` | R9-A-12 | 浅/深色与窄屏截图、实测值、未覆盖项如实记录 |

本任务不改任何源码；02/03 的评审结论（`docs/research/94-login-review-1.md`、`94-login-review-2.md`）可细化数值与取舍，但不能违背：不新增主题 token、不改 bundle 文案、不改既有导出与状态机时序、保留既有 `data-testid`。

## 2. 组件接口契约

### 2.1 `AuthBrandShell`

```ts
export interface AuthBrandShellProps {
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  testId?: string; // 默认 'auth-shell'
}
export function AuthBrandShell(props: AuthBrandShellProps): JSX.Element;
```

- 根：`data-testid={testId ?? 'auth-shell'}`，`relative isolate flex min-h-full w-full items-start justify-center overflow-y-auto bg-default px-4 py-10 text-default md:items-center md:px-6 md:py-12`。
- 内部结构：`<AuthWaveBackdrop />` → `<main className="relative z-10 w-full max-w-[440px] rounded-large border border-muted surface-overlay p-6 shadow-floating-medium md:p-8">` → `header`（`<OctocatMark size={32} />` + 可见 `<h1>`）→ `children` 容器（`mt-6 flex flex-col gap-5`）→ 可选 `footer`。
- 颜色只走既有语义类，不写死颜色值。

### 2.2 `AuthWaveBackdrop`

```ts
export function AuthWaveBackdrop(props: { className?: string }): JSX.Element;
```

- 根：`data-testid="auth-wave-backdrop"`、`aria-hidden="true"`、`pointer-events-none fixed inset-0 -z-10 overflow-hidden`。
- 绘制层 ≥3：底层径向光晕（cyan/violet）、中层宽幅贝塞尔波带（cyan→violet、pink→green）、前景细波描边；所有颜色为 `var(--true-color-cyan|violet|pink|green)` 或 `var(--background-color-default)`，配合 `opacity`/`stopOpacity` 0.12–0.35。
- 动效：局部 `<style>` 定义 `@keyframes auth-wave-drift`、`@keyframes auth-wave-float`，应用元素带 `auth-wave-animated` 类；同一 `<style>` 内 `@media (prefers-reduced-motion: reduce) { .auth-wave-animated { animation: none !important; } }`。
- 禁止：新增 `--auth-*` 变量、颜色字面量、`<img>`/GLB 资产、拦截指针事件。

### 2.3 `OctocatMark`（`authBrandIcons.tsx`）

```ts
export const OCTOCAT_MARK_PATH: string; // 721 字符，逐字来自 icons-BkU4bVZY.js 的 nd
export function OctocatMark(props: { size?: number; className?: string }): JSX.Element; // size 默认 16
```

- `<svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className={className}><path d={OCTOCAT_MARK_PATH} /></svg>`。
- 路径原文见 research §1.1；不得改写坐标、不得补 `Z`、不得换成 lucide 路径。

### 2.4 `AccountDeviceCodeView`（保留既有 API）

- 既有导出：`AUTO_COPY_SYNC_EVENT`、`CODE_COPIED_MESSAGE`、`useAutoCopyStatus`、`claimBrowserOpenedOnce`、`useCopyFeedback`、`AccountDeviceCodeView`；Props：`{ deviceCode, verificationUri, hostLabel, loadingCode?, onRetry? }`。
- 状态机：`copying -(800ms)-> copied -(800ms)-> opening`；`browserReady(2500ms)` + 自动复制非 `pending` 后 `-250ms-> opened`（`claimBrowserOpenedOnce` 后打开浏览器）；`-400ms-> waiting`；`waiting` 满 `120000ms` 显示 `Issues with authorization? Try again`。
- 根 `data-testid="account-device-code-view"`；新增 `device-code-step-1|2|3`、`device-code-card`、`device-code-status`、`device-code-open`、`device-code-copy-link`；保留 `account-device-code-live-region`。

### 2.5 `SignInPage` 四态

| phase | h1 | 关键元素 / data-testid |
|---|---|---|
| `idle` | `Sign in to GitHub` | 品牌文案；`sign-in-primary-device`（默认设备码 `startLogin()`）；已有账户时 `sign-in-continue-as`；`sign-in-more-options` 内 `github-browser-login`、企业按钮、`Cloud sign-in` + `cloud-browser-login` |
| `enterprise` | `Sign in to GitHub Enterprise Cloud` | `EnterpriseAccountForm kind="cloud"`，返回 `idle` |
| `login` | 失败 `Authorization failed` / 否则 `Sign in to GitHub` | `Authorize with GitHub.com in your browser using a device code.` + `AccountDeviceCodeView` + `Cancel`；失败 `role="alert"` + `Try again` + `Cancel` |
| `success` | `Authorization complete` | `role="status"`、账户行、`Continue as @<login>` → `finishSignIn()` |

- 页面外层保留 `data-testid="sign-in-page"`；`GitHubBrowserLogin` 的 import 与 JSX 挂载、`data-testid="github-browser-login"` 与 `Other sign-in options` 文案不变（`tests/login-gate-flow.test.ts`、`tests/auth-pages.test.ts` 依赖）。
- 默认主 CTA 只触发设备码登录（`requestAccountLogin('github', host)`，不依赖 `redirect_uri`）。
- 浏览器 OAuth 失败（`github_oauth_redirect_uri_invalid` 或 redirect URI 被拒）时显示 `GitHub rejected the redirect URI for this OAuth app. Sign in with device code instead.` 与 `Use device code instead` 按钮切回设备码。

## 3. 数据与主题流

```
/sign-in (SignInPage)
 ├─ AuthBrandShell ── AuthWaveBackdrop (SVG layers, var(--true-color-*))  ← 主题切换自动重着色（无 JS 监听）
 │                 └─ OctocatMark + h1 + children
 ├─ idle: sign-in-primary-device → startLogin() → accountStore.requestAccountLogin('github', host)  [设备码]
 │        sign-in-more-options → GitHubBrowserLogin (github_oauth_start/status) / EnterpriseAccountForm / CloudBrowserLogin
 ├─ login: AccountDeviceCodeView ← userCode / verificationUri / hostLabel
 │        stage: copying → copied → opening → opened → waiting (120s 超时)
 │        useDeviceLoginPolling 轮询；新增账户 → phase 'success'
 └─ success: Continue as @login → writePersistedAuth + navigate(/onboarding | returnTarget)
```

- 设备码流程不经过 `github_oauth_start`，不发送 `redirect_uri` / `client_secret`（后端 R9-A-06 保证）。
- 波浪颜色随根元素主题属性变化自动切换，不需要像 `OnboardingWaveCanvas` 那样探测 CSS 颜色（SVG 使用 CSS 变量，浏览器直接解析）。

## 4. 验收命令与指标

| 检查 | 命令 / 指标 |
|---|---|
| 类型检查 | `npx tsc --noEmit -p frontend/tsconfig.json` |
| 品牌/设备码契约 | `npx vitest run tests/r9a-auth-brand.test.ts`（R9-A-04） |
| 登录流程契约 | `npx vitest run tests/r9a-auth-flow.test.ts tests/auth-pages.test.ts tests/login-gate-flow.test.ts`（R9-A-05） |
| 文案登记 | `npx vitest run tests/r9a-i18n.test.ts`（R9-A-10） |
| 视觉指标（R9-A-12） | 浅/深色 `/sign-in` 与设备码页截图；卡片宽 440px（≥768px 时中心 x 与视口中心差 ≤2px）；背景 ≥3 层渐变；设备码字号 24px（窄屏）/30px（≥md）；375px 宽无横向滚动；`prefers-reduced-motion` 下波浪 `animation-name: none` |
| 失败场景（须如实记录） | 浏览器 OAuth redirect_uri 由 GitHub OAuth App 侧配置决定，仓库内仅做错误映射与引导改用设备码，不在报告里声称已修复 |

## 5. 风险与开放项（交给 R9-A-02 / R9-A-03 定稿）

1. `SignInPage` 现有 `BRAND_TITLE_CLASS` 与 `h1` 的关系：本规范要求 `h1` 可见且唯一；若把品牌句作为 `h1`，则 `Sign in to GitHub` 作为副标题——二选一，由 R9-A-03 定稿并写入 `94-login-review-2.md`，但必须保证可见 `h1` 含 GitHub 品牌文案。
2. 步骤 2/3 在未到达前是隐藏占位还是仅已到达渲染：本规范允许二选一，但测试与实现必须一致（建议仅渲染已到达步骤，避免读屏提前朗读未开始步骤）。
3. `SignInPage` 是否完全用 `AuthBrandShell` 替换 `main` 容器：需保证外层 `data-testid="sign-in-page"` 仍存在（可作 `AuthBrandShell` 的 `testId` 或外层包裹）。
4. 局部 `<style>` 波浪 keyframes 与 `tools/css-verify.mjs` 无关（该工具只校验 `frontend/src/styles/original/**`），但 `AuthWaveBackdrop` 的类名不得出现在 `tests/conversation-css.test.ts` 扫描目录中。
