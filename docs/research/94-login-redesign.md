# 94 — 登录 / 设备码重做设计规范（research，第九轮 R9-A-01）

第九轮 A 域（S94）用户图 1（登录页无 GitHub 品牌元素）与图 5（设备码页重做）的设计规范。
本文是 R9-A-02（视觉评审）、R9-A-03（流程/无障碍评审定稿）、R9-A-04（视觉实现 A）、R9-A-05（流程实现 B）
的共同依据；02/03 的结论若与本稿有出入，以 02/03 达成的定稿为准，但不得新增主题 token 或自创与 bundle 冲突的文案。

相关文档：`docs/research/45-auth-pages.md`（现有 `/sign-in` 文案与状态机）、`docs/research/07-auth.md`（设备码）、
`docs/research/50-login-design.md`（OAuth 与门禁）、`docs/subsystems/94-login-redesign.md`（组件契约与验收）。

## 1. 原版依据（全部只读，来自 `github-app-no-soure/files/github-exe-extracted/assets/`）

| 资产 | 用途 | 本规范引用的事实 |
|---|---|---|
| `icons-BkU4bVZY.js` | Octocat 标记 SVG | 路径常量 `nd`（字符区间 88858–89579，共 721 字符）；渲染器 `Ah`（字符偏移 108903，`forwardRef`）：`<svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 16 16" fill="currentColor" className={className} aria-hidden="true" {...rest}><path d={nd} /></svg>`，`size` 默认 16。该文件同时包含 lucide 24px 图标集，不要与其他图标路径混淆 |
| `AccountDeviceCodeView-5zYHDf2x.js` | 设备码视图 | 文案、五段状态机 `copying → copied → opening → opened → waiting`、120000ms 等待超时、250ms 打开延迟、8 次 × 50ms 抖动、`Code copied to clipboard`、`Open browser` / `Copy link`、`data-testid="account-device-code-live-region"` |
| `AccountAuthFlow-B_TBG7Vj.js` | 登录流标题/错误 | `Authorization failed`、`Authorize with GitHub.com in your browser using a device code.`、`Try again`、`Cancel`、`Back to accounts` |
| `router-CRF5z5Cx.js`（onboarding 区段，字符 46000–53500） | 原版欢迎/授权步骤 | `GitHub` + `, the fastest way from idea to done. Run sessions in parallel, track your progress, and keep your work moving.`；`Continue as @<login>`、`Use a different account`、`Sign in to GitHub`、`Sign in to GitHub Enterprise Cloud (*.ghe.com)`、`Sign-in opens your default browser. Authorize the app there, then return here to continue.`、`Signing in with a different account opens your default browser.`、`Authorize the app in your browser using this code.`、`Opening ${host} in your browser to authorize...`、`Authorization complete`、`Issues with authorization?`、`Try again` |
| `invertocat-wave-DMKmGklN.glb` | 引导页 3D 波浪资产 | 仅 `OnboardingWaveCanvas` 以 `/assets/invertocat-wave-DMKmGklN.glb` 引用；登录/设备码页的 CSS 波浪不用 GLB，改用 SVG 渐变波浪（`AuthWaveBackdrop`），不重复加载 3D 资产 |
| `app-base.part1.css` / `github-theme.part1.css` | 既有主题变量与工具类 | `--true-color-cyan/violet/pink/green`、`--background-color-default`、`--text-title-large/medium`、`--text-body-ui/small`、`rounded-large`、`surface-overlay`、`shadow-floating-medium`、`border-muted`、`text-default/muted`、`bg-default`、`animate-fade-in*`、`motion-safe:animate-fade-in` |

### 1.1 Octocat 标记路径（逐字，来自 `icons-BkU4bVZY.js` 的 `nd`）

```
M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656
```

注意：

- 该路径原样不含结尾 `z`，实现必须逐字复制 bundle 字符串（不要在中间改写坐标或补 `Z`）。
- 渲染属性与 bundle 一致：`viewBox="0 0 16 16"`、`fill="currentColor"`、`aria-hidden="true"`、`width/height = size`，不设 `stroke`。
- 证据补充：该组件在 `icons-BkU4bVZY.js` 内导出为 `Vr`（`export{... Ah as Vr ...}`），被 `App-CadoFbyw.js`、`HomeView-ChwOEFyF.js`、`OnboardingWaveCanvas-D-3YZRg8.js` 等引入；`docs/research/94-login-review-1.md` 中「icons chunk 无 GitHub mark path」的判断有误，应以本节为准（标准 octicon 路径与 bundle `nd` 坐标不同，禁止替换）。
- `OctocatMark` 放在 `frontend/src/features/auth/authBrandIcons.tsx`，props `{ size?: number; className?: string }`，默认 `size = 16`；
  `AuthBrandShell` 头部使用 `size={32}`，颜色继承 `text-default`。
- 该标记是 GitHub 品牌元素（不是用户头像）；`aria-hidden`，不承担可访问名称。

### 1.2 品牌标题文案（逐字来自 `router-CRF5z5Cx.js`）

两段式：`GitHub`（`text-default font-medium`） + `, the fastest way from idea to done. Run sessions in parallel, track your progress, and keep your work moving.`（`text-muted`）。
排版沿用现有 `BRAND_TITLE_CLASS`：`font-[family-name:var(--font-sans-display)] text-title-medium leading-[32px] lg:text-title-large lg:leading-[44px] font-medium tracking-[-0.5px]`。

## 2. 品牌元素设计

### 2.1 `AuthBrandShell`（`frontend/src/features/auth/AuthBrandShell.tsx`，R9-A-04 新建）

- Props（R9-A-02/03 定稿）：`{ children: React.ReactNode; footer?: React.ReactNode; className?: string; testId?: string; title?: string }`；`title` 默认 `Sign in to GitHub`，`SignInPage` 按状态传入（`Sign in to GitHub` / `Sign in to GitHub Enterprise Cloud` / `Authorization failed` / `Authorization complete`），`SignInPage` 自身不再渲染 `<h1>`，由 `AuthBrandShell` 统一渲染唯一可见 `h1`。
- 结构（DOM 契约）：

```tsx
<div className="relative isolate flex min-h-full w-full items-center justify-center overflow-y-auto overflow-x-hidden bg-default px-4 py-8 text-default" data-testid={testId ?? 'auth-shell'}>
  <AuthWaveBackdrop />
  <main className="relative z-10 w-full max-w-[440px] rounded-large border border-muted surface-overlay p-6 shadow-floating-medium sm:p-8">
    <header className="flex flex-col gap-3">
      <div className="flex items-center gap-2 text-default">
        <OctocatMark size={32} className="shrink-0" />
        <h1 className="text-title-medium leading-[32px] font-medium tracking-[-0.5px]">{title ?? 'Sign in to GitHub'}</h1>
      </div>
      {/* 品牌标题/说明段落由调用方 children 或 header 插槽提供 */}
    </header>
    <div className="mt-6 flex flex-col gap-5">{children}</div>
    {footer ? <footer className="mt-6 border-t border-muted pt-4 text-body-small text-muted">{footer}</footer> : null}
  </main>
</div>
```

- 根节点必须保持 `min-h-full w-full`（嵌入路由壳层后仍撑满视口）；卡片宽度 440px、`rounded-large`、`surface-overlay`、`shadow-floating-medium`、`border-muted`、`p-6 sm:p-8`。
- 类名可用性（已对照 `frontend/src/styles/original/*.css` 预编译结果）：`max-w-[440px]`、`p-6`、`sm:p-8`、`px-4`、`py-8`、`items-center`、`overflow-x-hidden`、`rounded-large`、`surface-overlay`、`shadow-floating-medium`、`border-muted`、`text-title-medium`、`leading-[32px]`、`text-body-ui`、`text-body-small`、`text-[20px]`、`text-[24px]`、`tracking-[0.12em]`、`max-md:flex-col`、`motion-safe:animate-fade-in` 均存在；`max-w-[520px]`、`md:items-center`、`md:p-8`、`md:py-12`、`md:px-6` 等不存在，禁止使用（写了也不生效）。
- `h1` 必须是可见标题（不再用 `sr-only`），每个 SignInPage 状态恰好一个 `h1`；`OctocatMark` 与其同一行，左侧 8px 间距。
- 外层 `data-testid` 默认 `auth-shell`；`SignInPage` 调用时保留外层页面 `data-testid="sign-in-page"`（可传 `testId="auth-shell"` 或在 `sign-in-page` 内嵌 `auth-shell`，二者都不能删）。
- 不使用任何新主题变量或新颜色字面量；颜色只走既有语义类（`bg-default`、`surface-overlay`、`text-default`、`text-muted`、`border-muted`、`border-danger-muted`、`bg-muted`、`text-danger`）；失败横幅用 `border-danger-muted`（已核实存在于 `app-base`，`border-danger` 在部分变体下过重）。

### 2.2 `AuthWaveBackdrop`（`frontend/src/features/auth/AuthWaveBackdrop.tsx`，R9-A-04 新建）

- 背景层：`aria-hidden="true"`，`data-testid="auth-wave-backdrop"`，`className="pointer-events-none select-none absolute inset-0 z-0 overflow-hidden"`，位于卡片（`relative z-10`）之后；不拦截点击。
- 至少 4 层视觉波浪/光晕（2 层径向柔光 + 3 条 SVG 波浪，R9-A-02 定稿；SVG `<path>`/`<ellipse>` + 径向 `radialGradient`），**只用**以下 CSS 变量作为颜色或渐变停靠点：
  `var(--true-color-cyan)`、`var(--true-color-violet)`、`var(--true-color-pink)`、`var(--true-color-green)`、`var(--background-color-default)`。
  可以配合 `opacity`（0.12–0.35）与 `stopOpacity` 控制存在感；禁止新增 `--auth-*` 之类的主题 token，禁止写死 `#hex`/`rgb()` 颜色。
- 层次建议（浅/深色主题共用同一个组件，颜色随主题变量自动切换）：
  1. 底层光晕：左上 `radialGradient`（cyan 0.28 → transparent），右下 `radialGradient`（violet 0.22 → transparent），中心底色 `var(--background-color-default)`。
  2. 中层波浪：两条贯穿视口的宽幅 cubic 贝塞尔波带（cyan→violet 与 pink→green 线性渐变，opacity 0.18/0.14），置于底部 35%–45%。
  3. 前景细波：一条 2px 描边波浪（`stroke="var(--true-color-cyan)"` opacity 0.35）叠在最上，或顶部右侧小型 pink 光斑。
- 动效（R9-A-02/03 最终定稿，见 board seq 144/148）：组件内局部 `<style>` 定义 `@keyframes auth-wave-drift` / `@keyframes auth-wave-float`（L1 22s、L2 16s `alternate-reverse`、L3 11s），波浪层元素用属性选择器 `[data-auth-wave-layer="far|mid|near"]` 指向（局部 style 内用 `.auth-wave-animated` / 属性选择器，不依赖未生成的任意值动画类）；同一 `<style>` 内 `@media (prefers-reduced-motion: reduce) { animation: none !important; }` 命中上述选择器；根元素 `data-animated` 改为可选。不触碰 `frontend/src/styles/original/**`（`css-verify` 不受影响），不新增全局 CSS 文件，不用 `fixed -z-10`，不要求 rAF。避免死类：`blur-3xl`、`md:p-8`、未生成的 `animate-[...]`/`motion-safe:animate-[...]`；`h-[420px]`/`w-[420px]` 存在但波浪优先用 SVG viewBox 尺寸；可用的任意值动画仅限 `animate-[fade-in_50ms|180ms|250ms|700ms_ease-out_forwards]`、`animate-[spin_3s_linear_infinite]` 等精确字符串；`animate-fade-in`、`motion-safe:animate-fade-in` 可用。
- 性能：SVG 内不内联位图，不加载 `/assets/invertocat-wave-DMKmGklN.glb`；`preserveAspectRatio="none"` 让波浪铺满任意宽高。
- 测试契约（`tests/r9a-auth-brand.test.ts` 可静态断言源码）：文件包含 `data-testid="auth-wave-backdrop"`、`aria-hidden="true"`、至少 4 个绘制层（`<path`/`radialGradient` 计数）、包含全部四个 `--true-color-*` 变量与 `--background-color-default`、包含 `prefers-reduced-motion` 与 `data-animated`，且不出现 `#[0-9a-fA-F]{3,8}` 颜色字面量与 `--auth-` 自定义变量。

### 2.3 色彩与主题

| 场景 | 浅色主题 | 深色主题 | 来源 |
|---|---|---|---|
| 页面底色 | `--background-color-default`（近白） | `--background-color-default`（近黑） | 既有语义变量 |
| 卡片 | `surface-overlay`（`--surface-fill-overlay`） | `surface-overlay`（深色 `#2f3133` 等） | `github-theme.part1.css` |
| 卡片描边/阴影 | `border-muted` + `shadow-floating-medium` | 同左 | `app-base.part1.css` |
| 品牌波浪 | cyan/violet/pink/green `--true-color-*` | 同一组变量，主题切换时自动取深色值 | `github-theme.part1.css` |
| 主文字/次文字 | `text-default` / `text-muted` | 同左 | 既有 |
| 错误 | `border-danger` + `text-danger`（`role="alert"`） | 同左 | 既有 |
| 代码卡片 | `bg-muted` + `border-muted` + `rounded-medium`，等宽 `font-mono` | 同左 | 既有 |

- 禁止新增主题 token、禁止在 TSX 中写死品牌色十六进制值；所有颜色均通过既有变量/工具类读取。
- 深色模式检查：波浪层不高于 0.35 不透明度，避免深色卡片边缘发灰；`surface-overlay` 与页面底色需可辨（卡片有边框 + 阴影）。

### 2.4 响应式

| 断点 | 页面容器 | 卡片 | 波浪 | 设备码字号 |
|---|---|---|---|---|
| `< md`（<768px） | `px-4 py-8`，垂直居中（`items-center`，内容超高时 `overflow-y-auto` 滚动） | 宽 100%，`max-w-[440px]`，`p-6` | `absolute inset-0 z-0` 溢出隐藏，3+ 层 | 代码 20px（`text-[20px] leading-none tracking-[0.12em]`），按钮纵向堆叠（`max-md:flex-col`，该工具类存在） |
| `sm+`（≥640px） | `px-4 py-8` | `max-w-[440px]`，`sm:p-8` | 全部 3+ 层 | 同上，代码卡片与 `Copy link` 操作按钮横向排列 |
| 矮屏（高度 <640px） | 容器 `overflow-y-auto`，卡片可滚动不裁切 | 同左 | 同左 | 同左 |

- 所有交互按钮触控目标高度 ≥32px（`size="small"` 为 32px，主 CTA 为 `size="large"` 40px）；窄屏 `max-md:flex-col` 纵向堆叠。

### 2.5 动效与 reduced-motion

- 只允许两类动效：① 背景波浪缓慢漂移；② 内容淡入（既有 `animate-fade-in` / `motion-safe:animate-fade-in`）。
- `prefers-reduced-motion: reduce`：`auth-wave-animated` 的 `animation: none`；不用 `animate-spin` 之外的新 keyframe 做必需信息提示，spinner 为既有 `animate-spin`（状态文本仍可见，不依赖动画传达状态）。
- 设备码抖动（8×50ms）、复制反馈 2s、阶段定时（800/1600/2500/250/400ms）属于既有状态机时序，**不因 reduced-motion 改变**（文案与 aria-live 保证无动画也可理解）。

## 3. SignInPage 四态布局与 DOM / data-testid

`frontend/src/pages/SignInPage.tsx` 现有 `phase: 'idle' | 'enterprise' | 'login' | 'success'`（另有 `login` 内的失败子态）。
R9-A-05 将页面包进 `AuthBrandShell`（或保留 `sign-in-page` 外层并内嵌 `AuthBrandShell`），四个状态的布局与契约如下。

### 3.1 状态总览

| # | phase | 触发 | 标题（可见 h1） | 主内容 | 主要 data-testid |
|---|---|---|---|---|---|
| 1 | `idle`（未登录，无默认账户） | 初始 / 取消登录 / 重试回退 | `Sign in to GitHub` | 品牌文案、设备码主 CTA、`Other sign-in options` 折叠区 | `sign-in-page`、`auth-shell`、`sign-in-primary-device`、`sign-in-more-options`、`github-browser-login`、`cloud-browser-login` |
| 1b | `idle`（已有默认 GitHub 账户） | `accounts` 含默认账户 | `Sign in to GitHub` | `Continue as @<login>` 主按钮 + `Other sign-in options`（内含 `Sign in with GitHub in browser`、企业与云端登录） | `sign-in-continue-as`、`sign-in-more-options`、`github-browser-login` |
| 2 | `enterprise` | 点击 `Sign in to GitHub Enterprise Cloud (*.ghe.com)` | `Sign in to GitHub Enterprise Cloud` | `EnterpriseAccountForm kind="cloud"`，`Back`/`Cancel` 返回 `idle` | `sign-in-enterprise`（可加在包裹层）、`enterprise-url-announcer` |
| 3 | `login` | 主 CTA / `Sign in with device code` → `startLogin()` | 失败：`Authorization failed`；否则 `Sign in to GitHub` | 说明行 + `AccountDeviceCodeView`（三步视觉，见 §4）+ `Cancel`；失败显示 `role="alert"` 错误横幅 + `Try again` / `Cancel` | `account-device-code-view`、`device-code-step-1/2/3`、`device-code-card`、`device-code-status`、`device-code-open`、`device-code-copy-link`、`account-device-code-live-region` |
| 4 | `success` | 检测到新增 GitHub 账户且已有默认账户 | `Authorization complete` | 账户卡片（头像 + 名称 + `@login · host`）+ `Continue as @<login>` | `sign-in-success`、`sign-in-continue-as` |

说明：`phase === 'login'` 且 `authError` 时为失败子态（同一状态机位置，标题改 `Authorization failed`）；原 `success` 在 `!defaultAccount` 时回退到 `idle` 布局（沿用当前代码行为）。

### 3.2 `idle`（未登录）DOM

```jsx
<AuthBrandShell testId="auth-shell">
  {/* h1: Sign in to GitHub（可见；位于 logo 行） */}
  <p className={BRAND_TITLE_CLASS}>
    <span className="text-default font-medium">GitHub</span>
    <span className="text-muted">, the fastest way from idea to done. Run sessions in parallel, track your progress, and keep your work moving.</span>
  </p>
  <div className="flex flex-col gap-3">
    {defaultAccount && (/* Continue as @login，data-testid="sign-in-continue-as" */)}
    <Button variant="primary" size="large" data-testid="sign-in-primary-device" onClick={() => startLogin()}>
      {/* 文案见下 */}
      Sign in with device code
    </Button>
    <p className="text-body-ui text-muted">Sign-in opens your default browser. Authorize the app there, then return here to continue.</p>
  </div>
  <details className="group border-t border-muted pt-4" data-testid="sign-in-more-options">
    <summary className="cursor-pointer select-none text-body-ui text-muted hover:text-default">Other sign-in options</summary>
    <div className="mt-4 flex flex-col gap-5">
      <section className="flex flex-col gap-3">
        {/* GitHubBrowserLogin，默认 label="Sign in with GitHub in browser"；失败提示与 Use device code instead 见 §3.6 */}
      </section>
      <section className="flex flex-col gap-3 border-t border-muted pt-4">
        {/* 按钮 Sign in to GitHub Enterprise Cloud (*.ghe.com) → setPhase('enterprise') */}
      </section>
      <section className="border-t border-muted pt-4">
        <h2 className="mb-2 text-body-ui leading-body-ui font-semibold text-default">Cloud sign-in</h2>
        <CloudBrowserLogin />
      </section>
    </div>
  </details>
</AuthBrandShell>
```

- 主 CTA：`data-testid="sign-in-primary-device"`，默认点击直接 `startLogin()`（设备码，`requestAccountLogin('github', host)`，**不传/不依赖 redirect_uri**）。文案定稿为 `Sign in with device code`（见 board seq 113 与 `94-login-review-2.md`，i18n catalog `signIn.primaryDevice`）；页面可见 `h1` 仍为 bundle 原文 `Sign in to GitHub`。主 CTA 不带外链图标（`trailingVisual`/`leadingVisual` 均不设箭头），与浏览器跳转语义区分。
- 已有默认账户时，主 CTA 为 `Continue as @<login>`（`data-testid="sign-in-continue-as"`，`variant="primary" size="large"`，带头像 32px），设备码按钮作为次要按钮（`variant="default"`，文案 `Sign in with device code`）或在 `Other sign-in options` 中；`Sign in with GitHub in browser` 始终保留在 `Other sign-in options` 内。
- `GitHubBrowserLogin` 必须保持 import 与 JSX 挂载（`tests/login-gate-flow.test.ts` 断言），`data-testid="github-browser-login"` 不变。
- 原 `Use a different account` 仅在已有账户时作为次要入口语义保留（可放在 `Other sign-in options` 的浏览器登录按钮 label），不再作为唯一主入口。
- 所有 `Other sign-in options` 内元素仅展开时可见；`<summary>` 可键盘聚焦（Enter/Space 切换）。

### 3.3 `enterprise` DOM

- 通过 `EnterpriseAccountForm kind="cloud"` 渲染，标题 `Sign in to GitHub Enterprise Cloud`（或在表单上方由 `AuthBrandShell` 提供可见 h1），保留返回按钮 `Back`/`Cancel` 回到 `idle`。
- 提交后以企业 host 调用 `startLogin(host)` 进入 `login` 状态，`hostLabel` 显示该 host（如 `example.ghe.com`）。

### 3.4 `login`（设备码）DOM

```jsx
<AuthBrandShell testId="auth-shell">
  {/* h1: 失败 ? 'Authorization failed' : 'Sign in to GitHub' */}
  {failed ? (
    <>
      <div className="animate-fade-in rounded-medium border border-danger-muted px-3 py-2 text-body-small text-danger" role="alert">
        <p data-selectable="true">{authError}</p>
      </div>
      <div className="flex items-center gap-2">
        <Button variant="primary" size="small" onClick={() => startLogin(pendingHost ?? undefined)}>Try again</Button>
        <Button variant="default" size="small" onClick={cancelLogin}>Cancel</Button>
      </div>
    </>
  ) : (
    <>
      <p className="text-body-ui text-muted">Authorize with GitHub.com in your browser using a device code.</p>
      <AccountDeviceCodeView deviceCode={userCode ?? undefined} verificationUri={verificationUri ?? undefined} hostLabel={hostLabel} onRetry={() => startLogin(pendingHost ?? undefined)} />
      <div><Button variant="default" size="small" onClick={cancelLogin}>Cancel</Button></div>
    </>
  )}
</AuthBrandShell>
```

- 非失败态主说明 `Authorize with GitHub.com in your browser using a device code.`（bundle `AccountAuthFlow` 原文）；企业 host 时 `hostLabel` 替换文案中的 `GitHub.com` 仍由 `AccountDeviceCodeView` 负责 `Opening/Opened ${hostLabel}…`。
- 取消/卸载清理行为不变：`requestCancelLogin()` + `clearAuthFlow()`。

### 3.5 `success` DOM

- `role="status"` 容器、可见 h1 `Authorization complete`；账户行（头像 40px、`name || login`、`@login · host`）；主按钮 `Continue as @<login>` → `finishSignIn()`（按 `onboardingStore.hasCompletedOnboarding` 跳 `/onboarding` 或 `returnTarget`）。

### 3.6 次要路径（浏览器 OAuth）文案与错误映射（R9-A-05 + R9-A-06 协作）

- 按钮（`GitHubBrowserLogin`）：默认 `Sign in with GitHub in browser`（i18n 登记）；已在 `Other sign-in options` 内，不再作为主 CTA。
- `redirect_uri` 相关失败（后端错误码 `github_oauth_redirect_uri_invalid` 或消息包含 redirect URI 拒绝）：提示 `GitHub rejected the redirect URI for this OAuth app. Sign in with device code instead.`（i18n 登记；文案由 R9-A-05 与 R9-A-10 统一，不得宣称已修复 GitHub 侧配置），并提供按钮 `Use device code instead` → 调用 `startLogin()` 切回设备码。
- 其它错误沿用 `GitHubBrowserLogin` 现有错误分支（`github_oauth_not_configured` 等）。

## 4. AccountDeviceCodeView 三步视觉与状态映射

`frontend/src/features/auth/AccountDeviceCodeView.tsx`（R9-A-04 负责）。
**保留全部既有导出与行为**：`AUTO_COPY_SYNC_EVENT`、`CODE_COPIED_MESSAGE`、`useAutoCopyStatus`、`claimBrowserOpenedOnce`、`useCopyFeedback`、`AccountDeviceCodeView`（以及 `AccountDeviceCodeViewProps`）。
状态机五段 `copying → copied → opening → opened → waiting`、时序（800ms → copied、1600ms → opening、2500ms markBrowserReady、250ms 打开、400ms → waiting、120000ms 超时）与 `useDeviceLoginPolling` 调用保持不变。

### 4.1 三步视觉映射（新增）

| 步骤 | `data-testid` | 标题（bundle 原文） | 覆盖的 `stage` | 说明/图标 |
|---|---|---|---|---|
| 1 | `device-code-step-1` | `Copy code` | `copying` | 设备码卡片（`device-code-card`）位于步骤 1 内；自动复制进行中显示 `SpinnerIcon`，失败 `CautionIcon`，成功 `CheckIcon` |
| 2 | `device-code-step-2` | `Open GitHub` | `copied`、`opening` | 进入（`stage !== 'copying'`）后 `data-state="active"`；状态文本 `Opening ${hostLabel} in your browser…` 在 `device-code-status` 中 + `SpinnerIcon` |
| 3 | `device-code-step-3` | `Authorize` | `opened`、`waiting` | 进入后 `data-state="active"`；状态文本 `Opened ${hostLabel} in your browser` + `ArrowUpRightIcon`；等待态 `Waiting for authorization…`，超时后 `Issues with authorization? Try again`（均在 `device-code-status`） |

- 同时只能有一个步骤处于 `data-active="true"`（当前步骤）；已完成步骤 `data-state="done"`，当前 `data-state="active"`，后续 `data-state="pending"`。映射函数（可导出纯函数便于测试，命名由实现决定）：
  `copying → 1`；`copied`、`opening` → `2`；`opened`、`waiting` → `3`。
- 最终口径（R9-A-02/03）：`<ol aria-hidden="true">` 内始终渲染 step-1、step-2、step-3 三个 `<li>`，仅切换 `data-state` 与 `data-active`，不按 stage 卸载；步骤标题用 `<h2>` 仅作视觉样式（因 `ol` 整体 `aria-hidden`，不进入可访问树）；所有状态文本（`Opening…` / `Opened…` / `Waiting for authorization…` / `Issues with authorization? Try again` / 复制反馈）只放在 `data-testid="device-code-status"` 的 `aria-live="polite"` 区域，供读屏播报。
- 每一步的结构：`<li data-testid="device-code-step-N" data-state="active|done|pending" data-active={step === N ? 'true' : 'false'} className="flex items-start gap-3">`：左侧序号圆点（`size-6 rounded-full border` + 已完成时 `CheckIcon`，进行中 `SpinnerIcon`，待办数字），右侧 `标题` + 该步骤的内容/操作（步骤 1 内为 `device-code-card` 复制按钮；操作按钮 `device-code-open` / `device-code-copy-link` 仍在 `stage === 'waiting'` 时渲染于步骤区之后或步骤 3 内）。
- 容器：`<ol aria-hidden="true" className="flex flex-col gap-4">`。
- 代码字号：`font-mono text-[20px] tracking-[0.12em]`（或单档 `text-[24px]`，R9-A-04 二选一并固定；不写 `md:` 变体死类）；`prefers-reduced-motion: reduce` 时跳过 8×50ms 抖动，直接就位显示 `deviceCode`。
- 三段标题必须逐字出现在源码字符串中：`Copy code`、`Open GitHub`、`Authorize`（i18n catalog `signIn.steps.*`，R9-A-10 登记）。

### 4.2 DOM 结构（目标）

```jsx
<div className="flex flex-col gap-5 animate-fade-in" data-testid="account-device-code-view">
  <div aria-live="polite" className="sr-only" data-testid="account-device-code-live-region" />
  <p id={descriptionId} className="text-body-small text-muted">
    Your default browser opens automatically. Enter this code to authorize the app, then return here to continue.
  </p>
  <ol aria-hidden="true" className="flex flex-col gap-4">
    <li data-testid="device-code-step-1" data-state={stepState(1)} className="flex items-start gap-3">
      <span className="...circle...">{/* 1 / CheckIcon / SpinnerIcon */}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <h2 className="text-body-ui leading-body-ui font-semibold text-default">Copy code</h2>
        <div data-testid="device-code-card" className="flex flex-wrap items-center gap-2 self-start rounded-medium border border-muted bg-muted p-4">
          <button type="button" onClick={() => void handleCopy()} disabled={!deviceCode} aria-describedby={descriptionId}
            aria-label={codeLabel} title={copied ? 'Copied!' : 'Copy to clipboard'} className="...">
            <span aria-hidden="true" className={`font-mono text-[20px] leading-none font-medium tracking-[0.12em] transition-colors duration-300 ${settled ? 'text-default' : 'text-muted'}`}>{display}</span>
            {/* CopyIcon / CheckIcon 叠加 */}
          </button>
        </div>
        <div className="flex items-center gap-2 text-muted text-body-small" data-testid="device-code-copy-status">
          {copyIcon}<span>{copyTextMessage}</span>
        </div>
      </div>
    </li>
    {/* step 2 在 stage !== 'copying' 时渲染；step 3 在 opened/waiting 时渲染；每一步都有稳定 testid，未到达时可折叠为占位（pending）或仅渲染已到达步骤，二选一由 04 实现并按测试固定 */}
  </ol>
  <div className="flex flex-col gap-2 text-body-small" aria-live="polite" data-testid="device-code-status">
    {/* 步骤 2/3 的状态行：Opening/Opened/Waiting/Issues with authorization? Try again */}
  </div>
  {stage === 'waiting' && (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="primary" size="small" data-testid="device-code-open" onClick={() => openVerificationUri(verificationUri)} disabled={!verificationUri}
        aria-label="Open browser. Opens in a new browser tab." aria-describedby={descriptionId} leadingVisual={<ArrowUpRightIcon size={16} />}>Open browser</Button>
      {verificationUri && (
        <Button variant="default" size="small" data-testid="device-code-copy-link" onClick={() => void handleCopyLink()}
          leadingVisual={linkCopyCount > 0 ? <CheckIcon size={14} /> : <CopyIcon size={14} />}>
          <span className="flex items-center gap-1.5">Copy link{linkCopyCount > 0 ? <span className="sr-only">{CODE_COPIED_MESSAGE}</span> : null}</span>
        </Button>
      )}
    </div>
  )}
</div>
```

- `data-testid` 清单（必须全部存在）：`account-device-code-view`（根）、`account-device-code-live-region`、`device-code-step-1|2|3`、`device-code-card`、`device-code-status`、`device-code-open`、`device-code-copy-link`。
- 三个步骤 `<li>` 始终渲染（`ol aria-hidden="true"`），未到达的为 `data-state="pending"`；只切换 `data-state`/`data-active`，不卸载；`device-code-status` 文本随 stage 更新并承担读屏播报（`aria-live="polite"`）。
- `device-code-open` / `device-code-copy-link` 仅在 `stage === 'waiting'` 出现（与 bundle 一致，`stage === 'opened'` 的 400ms 内不显示）。
- `data-testid="device-code-status"` 的文本区域保留 bundle 的 `aria-live="polite"`。

### 4.3 全部 bundle 文案（逐字，禁止改写）

| 文案 | 触发/条件 | 来源 chunk |
|---|---|---|
| `Your default browser opens automatically. Enter this code to authorize the app, then return here to continue.` | 描述段落（常驻） | AccountDeviceCodeView |
| `Generating device code` | `deviceCode` 为空时 `codeLabel` / 可访问名称 | AccountDeviceCodeView |
| `${deviceCode}. Copy device code to clipboard` | 有码时复制按钮 `aria-label` | AccountDeviceCodeView |
| `Copy to clipboard` / `Copied!` | 复制按钮 `title`（2s 反馈） | AccountDeviceCodeView |
| `Copying code to clipboard…` | `stage === 'copying'` 或自动复制 `pending` | AccountDeviceCodeView |
| `Couldn't copy the code automatically` | 自动复制 `failed` | AccountDeviceCodeView |
| `Code copied to clipboard` | 自动复制成功（`CODE_COPIED_MESSAGE`） | AccountDeviceCodeView |
| `Opening ${hostLabel} in your browser…` | `copied` / `opening` | AccountDeviceCodeView |
| `Opened ${hostLabel} in your browser` | `opened` / `waiting` | AccountDeviceCodeView |
| `Waiting for authorization…` | `waiting` 且未超过 120s | AccountDeviceCodeView |
| `Issues with authorization?` + `Try again` | `waiting` 超过 120000ms | AccountDeviceCodeView |
| `Open browser` | `waiting` 主按钮 | AccountDeviceCodeView |
| `Open browser. Opens in a new browser tab.` | 上按钮 `aria-label` | AccountDeviceCodeView |
| `Copy link` | `waiting` 次按钮（有 `verificationUri`） | AccountDeviceCodeView |
| `Opening` / `Waiting` | `SpinnerIcon` 的 `srText`（原版 `ce` 组件） | AccountDeviceCodeView |
| `Copy code` / `Open GitHub` / `Authorize` | 三步标题（本规范新增视觉，i18n 登记） | 本规范（R9-A-04） |

保留常量 `CODE_COPIED_MESSAGE = 'Code copied to clipboard'` 与 `AUTO_COPY_SYNC_EVENT = 'copilot:device-code-copy'` 原值。

`AccountDeviceCodeView` 在 `AccountAuthFlow`、`AddAccountDialog`、`SignInPage` 中复用：新增的步骤视觉只增加包裹层与 `data-testid`，不改变这些调用方的 props 与回调语义（`onRetry` 仅在 120s 超时后的 `Try again` 触发）。

## 5. 无障碍

- 每个 SignInPage 状态恰好一个可见 `h1`（`text-title-medium`），由 `AuthBrandShell` 的 `title` 渲染，`SignInPage` 自身不渲染 `h1`；设备码步骤条 `ol aria-hidden="true"`（步骤 `h2` 仅样式），状态由 `device-code-status` 的 `aria-live="polite"` 播报；`<main>` 为 `AuthBrandShell` 内的卡片；折叠区用原生 `<details>`/`<summary>`（键盘可操作，无需额外 role）。
- 颜色对比：正文 `text-default`/`text-muted` 在 `bg-default`/`surface-overlay` 上均来自既有主题对比度；波浪层 `aria-hidden` 不承载信息。
- 焦点：所有按钮/链接保留 `focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default` 或既有 Button 组件内置焦点样式；`details` 内首个可聚焦元素在展开后可 Tab 到达。
- 实时通知：`device-code-status` 与 `account-device-code-live-region` 使用 `aria-live="polite"`；错误横幅 `role="alert"`；成功态 `role="status"`。
- 设备码按钮：`aria-label="${code}. Copy device code to clipboard"`，码本身 `aria-hidden="true"` 以防读屏逐位朗读抖动字符；按钮 `disabled` 时 `aria-label` 为 `Generating device code`。
- `Open browser` 明确告知新标签页（`aria-label="Open browser. Opens in a new browser tab."`），并用 `aria-describedby` 关联描述。
- 装饰性 SVG（Octocat 标记、波浪、步骤图标）一律 `aria-hidden="true"`；`SpinnerIcon` 的 `srText` 通过 `sr-only` 文本提供 `Opening`/`Waiting`。
- 不自动聚焦、不抢焦点；不自动导航。

## 6. 可测验收（供 R9-A-04 / R9-A-05 / R9-A-12 使用）

### 6.1 静态契约测试（`tests/r9a-auth-brand.test.ts`，R9-A-04）

1. `authBrandIcons.tsx` 导出 `OctocatMark`；源码包含 `viewBox="0 0 16 16"`、`fill="currentColor"`、`aria-hidden="true"`；路径逐字等于 §1.1 字符串（或至少包含开头 `M6.766 11.328c-2.063-.25` 与结尾 `c.266-.265.47-.5.657-.656`，长度 721）。
2. `AuthWaveBackdrop.tsx`：含 `data-testid="auth-wave-backdrop"`、`aria-hidden="true"`、`prefers-reduced-motion`、`@keyframes auth-wave-drift`/`auth-wave-float`、`[data-auth-wave-layer="far|mid|near"]`（或 `.auth-wave-animated`）；`data-animated` 可选；出现 `var(--true-color-cyan)`、`var(--true-color-violet)`、`var(--true-color-pink)`、`var(--true-color-green)`、`var(--background-color-default)`；不少于 4 层（2 径向柔光 + 3 条 SVG 波浪）；无 `--auth-` 新变量、无 `#rrggbb`/`rgb(` 颜色字面量、不引用 `.glb`、不改 `styles/original/**`、不使用 `blur-3xl`/`md:p-8` 等死类。
3. `AuthBrandShell.tsx`：props 含 `children`、`footer`、`className`、`testId`、`title`（默认 `Sign in to GitHub`）；默认 `data-testid="auth-shell"`；class 含 `max-w-[440px]`、`rounded-large`、`surface-overlay`、`shadow-floating-medium`、`border-muted`、`p-6`、`sm:p-8`；含 `OctocatMark` 且 `size={32}`；渲染唯一可见 `<h1`（取 `title`）；包含 `<AuthWaveBackdrop`。
4. `AccountDeviceCodeView.tsx`：六个既有导出仍存在（`AUTO_COPY_SYNC_EVENT`、`CODE_COPIED_MESSAGE`、`useAutoCopyStatus`、`claimBrowserOpenedOnce`、`useCopyFeedback`、`AccountDeviceCodeView`）；三个步骤标题字符串；`<ol aria-hidden="true"`；`data-testid="device-code-step-1"`/`-2`/`-3`、`device-code-card`、`device-code-status`、`device-code-open`、`device-code-copy-link`、`account-device-code-view`、`account-device-code-live-region`；全部 §4.3 文案逐字存在；步骤映射纯函数对 `copying→1`、`copied→2`、`opening→2`、`opened→3`、`waiting→3` 返回预期值。
5. `AccountDeviceCodeView` 保留时序常量（`800`、`1600`、`2500`、`250`、`400`、`120000` 语义）与 `useDeviceLoginPolling`。

### 6.2 流程契约测试（`tests/r9a-auth-flow.test.ts`，R9-A-05 新建/更新 `tests/auth-pages.test.ts`、`tests/login-gate-flow.test.ts`）

1. `SignInPage.tsx` 默认导出 `SignInPage`；仍 `import { GitHubBrowserLogin }` 且渲染 `<GitHubBrowserLogin`；保留 `data-testid="sign-in-page"`、`data-testid="sign-in-more-options"`、`Other sign-in options` 文案。
2. 主 CTA 带 `data-testid="sign-in-primary-device"`，其 `onClick` 调用 `startLogin()`（设备码 `requestAccountLogin('github', ...)`），默认路径不调用 `github_oauth_start`；`<GitHubBrowserLogin`、`EnterpriseAccountForm`、`CloudBrowserLogin` 均位于 `sign-in-more-options` 的 `<details>` 内。
3. 可见 `<h1` 与 `AuthBrandShell`（或至少 `data-testid="auth-shell"` / `OctocatMark` / `AuthWaveBackdrop` 引入）存在；`sr-only` 的 `Sign in to GitHub` 不再作为唯一标题。
4. 保留 `Continue as @`、`Authorization complete`、`Authorization failed`、`Try again`、`Cancel`、`Sign-in opens your default browser. Authorize the app there, then return here to continue.` 等原文案；`github-browser-login` 不变。
5. 浏览器 OAuth 失败提示与 `Use device code instead` 按钮存在，点击后回到设备码 `login` 状态。

### 6.3 主观/视觉验收（R9-A-12 截图）

- 浅色与深色 `/sign-in` 截图：卡片居中、440px 宽、可见 Octocat + `h1`、背景至少 4 层（2 柔光 + 3 波浪，cyan/violet/pink/green）且不遮挡卡片文字；主 CTA 为 `Sign in with device code`。
- 设备码页截图：三个步骤标题可见，当前步骤高亮；设备码卡片等宽字体 20px、`letter-spacing: 0.12em`；`waiting` 时显示 `Open browser` / `Copy link`；窄屏（375px）无横向滚动。
- `prefers-reduced-motion: reduce` 下波浪无位移（`[data-auth-wave-layer]` 的 `animation: none`；未自动测量则如实写明）。
- 仍存在的未覆盖项（如浏览器 OAuth redirect_uri 需 GitHub OAuth App 侧登记）必须如实写入报告，不得声称已在仓库内修复。

## 7. 明确不做 / 边界

- 不新增主题 token、不改 `frontend/src/styles/original/**`（CSS 基线受 `tools/css-verify.mjs` 约束）；波浪动画只在 `AuthWaveBackdrop.tsx` 局部 `<style>` 中声明（`auth-wave-drift`/`auth-wave-float` + reduced-motion 关闭），不新增全局 CSS 文件。
- 不修改 `AccountDeviceCodeView` 的既有导出签名、状态机时序、文案；不把设备码登录改为依赖 `redirect_uri` 或 `client_secret`。
- 不新增与 bundle 冲突的文案；新增的 UI 标签仅限 `Copy code`、`Open GitHub`、`Authorize`、`Sign in with GitHub in browser`、`Use device code instead`、`Sign in with device code`（主 CTA，定稿）等已在任务 SPEC 与 i18n catalog 登记的键；`Sign in to GitHub` 等 bundle 原文保持逐字不变。
- 本任务（R9-A-01）只落盘文档 `docs/research/94-login-redesign.md` 与 `docs/subsystems/94-login-redesign.md`，不改代码。
