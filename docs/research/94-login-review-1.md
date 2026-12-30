# 94 — 登录/设备码重做评审 1：视觉、资产与布局（R9-A-02）

范围：`/sign-in`（SignInPage 四态：idle / enterprise / login / success）与 `AccountDeviceCodeView` 的视觉、资产、布局评审。
输入：`frontend/src/pages/SignInPage.tsx`、`frontend/src/features/auth/AccountDeviceCodeView.tsx`、
`frontend/src/pages/OnboardingPage.tsx`、`frontend/src/features/onboarding/OnboardingWaveCanvas.tsx`、
`frontend/src/features/onboarding/HolographicMona.tsx`、预编译原版 CSS `frontend/src/styles/original/**`，
以及 bundle（只作数据）`assets/AccountAuthFlow-B_TBG7Vj.js`、`assets/AccountDeviceCodeView-5zYHDf2x.js`、
`assets/router-CRF5z5Cx.js`（登录/引导页组件位于该 chunk）、`assets/OnboardingWaveCanvasImpl--wD22wFS.js`、
`assets/invertocat-wave-DMKmGklN.glb`、`assets/invertocat-DxRBW3af.glb`。

本文件是 01 设计规范（`docs/research/94-login-redesign.md`）与 03 交互/流程/无障碍评审
（`docs/research/94-login-review-2.md`）之间的视觉口径，供 04（AuthBrandShell / AuthWaveBackdrop / OctocatMark /
AccountDeviceCodeView 视觉）与 05（SignInPage 流程）实施。与 03 在 board（seq 108）已对齐：03 的 1/3/4/6/7/8 条
交互与 aria 口径无视觉分歧；本文档给出 2/5 与层级的最终结论。

## 1. 资产核查结论（bundle 事实）

| 资产 | 事实 | 对登录页的结论 |
| --- | --- | --- |
| `assets/invertocat-wave-DMKmGklN.glb`（801,476 B） | 仅被 `OnboardingWaveCanvasImpl--wD22wFS.js` 以 three.js `liteScene` 加载（`/assets/invertocat-wave-DMKmGklN.glb`），网格名 `Circle` / `BG Plane`（`BG Plane` 在场景中被隐藏），圆环 stencil/depth 渲染 | 它是 **引导页 3D 波浪圆环**，不是登录页资源。我们已有 `/assets/invertocat-wave-DMKmGklN.glb` 与 `OnboardingWaveCanvas`（2D canvas 近似，`radius = min(w,h) * 0.36`，渐变 cyan→violet→pink→green），登录页不引入新 three.js 场景 |
| `assets/invertocat-DxRBW3af.glb`（621,632 B） | `public/assets` 中不存在，仅用于 Invertocat 画布 | 不用于登录页 |
| `assets/router-CRF5z5Cx.js` 登录/欢迎步骤 | 原版引导页登录是 **654px 无卡片列**：`grid grid-cols-1 md:grid-cols-[40%_minmax(0,1fr)] … max-w-[1200px]`；标题上方是 `OnboardingWaveCanvas className="size-8 md:size-12"`（32→48px）；品牌句样式 `font-[family-name:var(--font-sans-display)] text-title-medium leading-[32px] lg:text-title-large lg:leading-[44px] font-medium tracking-[-0.5px]`（`p aria-hidden`，屏幕阅读器用 sr-only h1）；按钮行 `flex items-center gap-3 max-md:flex-col max-md:items-stretch`，主按钮 `Sign in to GitHub`（size large，aria-label 含 `Opens in a new browser tab.`），次按钮 `Sign in to GitHub Enterprise Cloud (*.ghe.com)`；提示句 `Sign-in opens your default browser. Authorize the app there, then return here to continue.` | 440px 卡片 + 全屏波浪背景是 **新设计**，不是 bundle 复刻。bundle 中可逐字沿用的只有文案、标题字体组与 4 色渐变；`/sign-in` 卡片外框、波浪背景层、OctocatMark 属于新增视觉，不在文档/提交中声称“来自原版” |
| `assets/icons-BkU4bVZY.js` | **已复核（更正初稿）**：GitHub mark path 确实在 chunk 内，常量 `nd` 位于字符 88858–89579（721 字符，`M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 … c.266-.265.47-.5.657-.656`，末尾无 `z`）；渲染器 `Ah` 位于偏移 108903：`width/height=size`（默认 16）、`viewBox="0 0 16 16"`、`fill="currentColor"`、`aria-hidden="true"`、`forwardRef`。初稿按经典 octicon `M8 0C3.58…`/`8.013 8.013` 搜索才误判为不存在（该 chunk 用的是新版 GitHub mark 路径） | `OctocatMark` 逐字复制 bundle 的 `nd` 路径（不改坐标、不补 `Z`），属性与 `Ah` 一致（`viewBox="0 0 16 16"`、`fill="currentColor"`、`aria-hidden="true"`、`size` 默认 16、不设 `stroke`），位置 `frontend/src/features/auth/authBrandIcons.tsx` |
| 渐变先例 | `OnboardingWaveCanvas`：`createLinearGradient` 色标 cyan / violet 0.35 / pink 0.65 / green；`HolographicMona.tsx`：`linear-gradient(115deg, var(--true-color-cyan), var(--true-color-violet) 22%, var(--true-color-pink) 38%, var(--true-color-cyan) 52%, var(--true-color-green) 66%, var(--true-color-violet) 82%, var(--true-color-pink))` | 波浪与 Octocat 光环只用 `--true-color-cyan / violet / pink / green` 与 `--background-color-default`，不新增主题 token；`--true-color-*` 本身随主题切换（`github-theme.part1.css` 取 `--base-display-color-*-5`，`app-base.part1.css` 用 `color-mix(in lab, var(--n-7) 28%, var(--true-*))`），浅/深色自动适配 |

## 2. 关键约束：class 必须存在于预编译 CSS

前端没有 Tailwind 构建步骤（`frontend/package.json` 仅 vite/react/zustand/router），`frontend/src/styles/original/**` 是
从 bundle 抽取的预编译 CSS 并由 `tools/css-verify.mjs` 冻结。**任何不在 `original/*.css` 中的 class 都是死类**。
逐类核对结果（`grep` 匹配 `.类名` 后跟 `{`/`,`/空白）：

存在（可用）：`max-w-[440px]`、`w-[440px]`、`p-6`、`p-8`、`sm:p-6`、`sm:p-8`、`px-4`、`px-6`、`py-8`、`py-12`、
`rounded-large`、`rounded-medium`、`rounded-small`、`rounded-full`、`border`、`border-muted`、`border-default`、
`surface-overlay`、`shadow-floating-medium`、`min-h-full`、`w-full`、`items-center`、`justify-center`、`items-start`、
`sm:items-center`、`flex`、`flex-col`、`flex-1`、`gap-1`…`gap-6`、`gap-x-4`、`gap-y-4`、`relative`、`isolate`、`absolute`、
`inset-0`、`z-0`、`z-10`、`-z-10`、`overflow-hidden`、`overflow-y-auto`、`overflow-x-hidden`、`pointer-events-none`、
`select-none`、`size-5`…`size-12`、`size-16`、`size-24`、`size-32`、`mx-auto`、`shrink-0`、`min-w-0`、`max-w-full`、
`font-[family-name:var(--font-sans-display)]`、`text-title-medium`、`text-title-large`、`text-title-small`、`leading-[32px]`、
`lg:leading-[44px]`、`tracking-[-0.5px]`、`text-body-ui`、`text-body-small`、`leading-body-ui`、`leading-body-small`、
`font-medium`、`font-semibold`、`text-default`、`text-muted`、`text-danger`、`bg-default`、`bg-muted`、`text-center`、
`font-mono`、`text-[20px]`、`text-[13px]`、`tracking-[0.12em]`、`leading-none`、`tabular-nums`、`animate-fade-in`、
`animate-spin`、`motion-reduce:animate-none`、`motion-reduce:transition-none`、`transition-colors`、`duration-200`、
`duration-300`、`ease-out`、`sr-only`、`outline-none`、`focus-visible:outline-2`、`focus-visible:outline-offset-2`、
`focus-visible:outline-focus-default`、`hover:bg-button-invisible-hover`、`active:bg-button-invisible-active`、`-mx-3`、`-my-2`。

**不存在（禁止使用）**，其中前 3 个正出现在当前 `SignInPage.tsx`，是死类：
`max-w-[520px]`（当前卡片 520 并未生效）、`md:items-center`（当前居中在 desktop 不生效）、`md:p-8`；
以及 `sm:px-6`、`sm:py-12`、`md:px-8`、`lg:px-6`、`lg:p-8`、`md:py-12`、`md:p-6`、`md:text-title-large`、`leading-[44px]`（无前缀）、
`sm:max-w-[440px]`、`md:max-w-[440px]`、`w-[min(440px,100%)]`、`w-[calc(100%-2rem)]`、`blur-3xl`、`scale-110`、
`duration-700`、`duration-1000`、`opacity-25`、`bg-fixed`、`bg-center`、`h-1/2`、`h-2/3`、`rounded`、`border-danger`
（应为 `border-danger-muted` 或 `border-danger-emphasis`；当前失败横幅与 01 规范 §2.3/§3.4 的 `border-danger` 都是死类）、
`divide-y`、`space-y-4`、`sm:text-center`、`justify-items-center`、`w-dvw`、`mask-image`、`blur-3xl`（以及 `blur-*`）；
任意值动画类只有预编译 CSS 里出现过的精确字符串可用（`animate-[fade-in_50ms|180ms|250ms|700ms_ease-out_forwards]`、
`animate-[spin_3s_linear_infinite]`、`animate-[shimmer_...]`、`animate-[prerelease-...]` 等，`motion-safe:` 同理只有
`fade-in_180ms/250ms` 等少数已生成），除此之外的 `animate-[...]` 与 `motion-safe:animate-[...]` 都是死类；
`h-[420px]`、`w-[420px]` 经复核在预编译 CSS 中存在（不是死类），但波浪层尺寸用 SVG `viewBox`/属性表达，不用像素工具类；
01 规范旧稿 §2.4/§4.2 中的设备码字号类 `md:text-[30px]`、`text-[30px]`、`md:tracking-[0.16em]`、`tracking-[0.16em]`、`md:text-[24px]`
也不存在（只有 `text-[20px]`、`text-[24px]`、`tracking-[0.12em]` 可用）；`md:px-6` 经复核同样不存在（`grep '\.md\\:px-6'` 无命中），
页面横向内边距只用 `px-4`（或 `px-6`，二者均无断点前缀）。
波浪的渐变/剪裁一律用 SVG `<defs>` 与内联 `style`，不依赖任意值 class。

## 3. 页面根与卡片（确认 440px）

```
页面根: relative isolate flex min-h-full w-full items-center justify-center overflow-y-auto overflow-x-hidden
        bg-default px-4 py-8 text-default
        属性: data-testid="sign-in-page"
波浪层: AuthWaveBackdrop（首个绝对定位子元素）:
        pointer-events-none select-none absolute inset-0 z-0 overflow-hidden
        属性: aria-hidden="true" data-testid="auth-wave-backdrop" data-animated="true|false"
卡片:   AuthBrandShell 根:
        relative z-10 w-full max-w-[440px] rounded-large border border-muted surface-overlay
        p-6 sm:p-8 shadow-floating-medium
        属性: data-testid="auth-shell"
内部:   卡内纵向分区 flex flex-col gap-5（header 与 body 之间 gap-4/gap-5；品牌行与 h1 同排）
```

- 宽度：`max-w-[440px]` = 440px（`rounded-large` = `--radius-large` = 0.75rem = 12px；`p-6` = 24px，`sm:p-8` = 32px；
  `px-4` = 16px；`py-8` = 32px）。440 在 360px 视口下为 360−32 = 328px，在 320px 下为 288px；≥472px 视口恒为 440px。
  不要加 `w-[440px]`（小屏会溢出）。
- 高度：卡片高度由内容决定；`items-center` 居中，外层 `overflow-y-auto` 保证矮视口（<560px 高）可滚动而不裁切顶部。
  不要用 `h-screen` 固定卡片。
- 边框：用 `border border-muted`（比 `border-default` 轻，波浪光晕下边缘更干净）。`shadow-floating-medium` 已足够，
  不要再叠 `shadow-floating-large`。
- z 层级：页面根 `isolate`，波浪 `z-0`，卡片 `relative z-10`。**不要**给波浪 `-z-10`（避免被根背景吞没/与固定层叠加）。
- 按钮宽度：卡片内主 CTA 在 idle/login 态 `w-full`（bundle 原版 `max-md:flex-col max-md:items-stretch` 的窄屏行为）；
  主/次按钮纵向 `flex flex-col gap-3`，success 态“Continue as @login”单按钮 `w-full`。
- 文案：不做未登记的新文案；h1 `Sign in to GitHub`、折叠 summary `Other sign-in options`、设备码按钮
  `Sign in with device code` 与 `Sign in with GitHub in browser` 按 03/SPEC 口径，由 10 登记 catalog。

## 4. 卡片头部与 Octocat

- 头部行：`flex items-center gap-3`；`OctocatMark size={32}`（`size-8`，`viewBox="0 0 16 16"`，`fill="currentColor"`，
  `aria-hidden="true"`，默认 `className="shrink-0 text-default"`）+ 唯一 `h1`：
  `font-[family-name:var(--font-sans-display)] text-title-medium leading-[32px] font-medium tracking-[-0.5px] text-default`。
  440px 卡片内不加 `lg:text-title-large`（44px 行高对 440 卡片过大）。
- 路径：逐字取 bundle `icons-BkU4bVZY.js` 的 `nd`（`M6.766 11.328c-2.063…0.657-.656`，721 字符，无结尾 `z`），
  `OctocatMark` props `{ size?: number; className?: string }`（默认 16），不设 `stroke`。
- 位置：Octocat 在卡片左上与 h1 垂直居中（`items-center`），距卡片内容左缘 0（在 24/32px 内边距之后），不悬浮在波浪上。
- 品牌句（idle 态）：h1 下方 `mt-1 text-body-ui text-muted`，逐字保留
  `GitHub, the fastest way from idea to done. Run sessions in parallel, track your progress, and keep your work moving.`；
  idle/success/login 四态都只保留一个 h1：idle 用“Sign in to GitHub”，login 用“Sign in to GitHub”（失败态可用“Authorization failed”），
  success 用“Authorization complete”；login/enterprise 态保留同一 Octocat 32px 头部以保证状态切换时卡片不跳动。
- Octocat 光环（可选装饰，不抢主体）：若 04 做彩色描边，用 `HolographicMona` 同款 115deg 四色渐变环，
  宽度 1px（`p-px`），不旋转（波浪已动，静态避免干扰）；不加也可，不列为验收项。
- 设备码视图内代码按钮：`font-mono text-[20px] leading-none font-medium tracking-[0.12em]`（原版 20px/0.12em），
  `rounded-medium px-3 py-2 -mx-3 -my-2 hover:bg-button-invisible-hover active:bg-button-invisible-active`，
  复制状态图标 16px（`size-4`）。原版 `AccountDeviceCodeView-5zYHDf2x.js` 的文案与状态机由 04 保留，视觉只包裹卡片。
- 失败横幅：`rounded-medium border border-danger-muted px-3 py-2 text-body-small text-danger`（替换死类 `border-danger`），
  `role="alert"`，`data-testid="sign-in-error"`。

## 5. AuthWaveBackdrop（4 层，透明度上限）

实现：`AuthWaveBackdrop` 输出一个绝对定位容器 + 内联 SVG（`viewBox="0 0 1440 900"`，`preserveAspectRatio="xMidYMax slice"`，
`className="pointer-events-none select-none absolute inset-0 z-0 overflow-hidden"`，`aria-hidden="true"`）。
不依赖任意外部图片；`<defs>` 里定义 3 个 `linearGradient` 与 2 个 `radialGradient`，stop 用 `stopColor` 指向
`var(--true-color-cyan|violet|pink|green)`，透明端用 `stopColor="var(--background-color-default)"` + `stopOpacity={0}`。

| 层 | 元素 | 位置/尺寸（1440×900 基准） | 填充 | 浅色 opacity | 深色 opacity | 动效 |
| --- | --- | --- | --- | --- | --- | --- |
| L0 柔光 | 2 个径向渐变圆 | 椭圆 A 中心 (50%, 108%)，rx 62% / ry 46%；椭圆 B 中心 (12%, -8%)，rx 40% / ry 34% | A: pink→transparent；B: cyan→transparent | 0.14 / 0.10 | 0.18 / 0.14 | 静 |
| L1 远波 | wave path（底部，顶点 y≈560，谷 y≈620，2.5 个周期） | 宽 104%，left −2% | cyan → violet | 0.18 | 0.22 | 18–24s 水平漂移 ±20px |
| L2 中波 | wave path（y≈650–720，3 周期，相位偏移 0.33π） | 宽 108%，left −4% | violet → pink | 0.16 | 0.20 | 14–18s 漂移 ±16px（反向） |
| L3 近波 | wave path（y≈760–860，2 周期，底部贴边） | 宽 112%，left −6% | pink → green → 透明（下端过渡到 `--background-color-default`） | 0.12 | 0.16 | 10–13s 漂移 ±12px |

- 层数与透明度规则：**共 4 层（3 条波浪 + 1 组柔光）**；每个像素叠加后的总着色 ≤ 0.30（浅）/ ≤ 0.36（深）；
  卡片 `surface-overlay` 不透明，所有文字在卡片内，因此正文对比度不受波浪影响（`text-muted` on `surface-overlay` 保持原版对比）。
  波浪只画在视口底部 45% 与右上/左下角柔光，卡片正中区域（±220px）基本为纯 `--background-color-default`。
- 浅/深色：不需要 JS 分支——`--true-color-*` 与 `--background-color-default` 随主题切换；透明度取上表即可。
  若 04 选择按主题区分，以 `document.documentElement.dataset.colorMode === 'dark'` 读取并随 `MutationObserver`
  更新（复用 `lib/cssColor.ts` 的 `observeThemeChanges` 思路），不得新增 `--auth-*` 变量或写死 hex。
- 窄屏（<640px）：L1–L3 波浪高度收缩到视口底部 28%（`height: 28vh; min-height: 200px` 由 CSS 内联或 SVG 宽高比控制）；
  L0 柔光 opacity 降至上表 70%；卡片占满宽度减去 `px-4`，不遮罩卡片；横向 `overflow-hidden` 防止漂移出滚动条。
  超宽屏（≥1600px）：SVG `preserveAspectRatio="xMidYMax slice"` 自动铺满，不重复平铺。
- 动效实现（**最终定稿，以 03 的 `94-login-review-2.md` PR #410 最新版 commit ceb3ae9 为准：组件内局部 `<style>` +
  `@keyframes`；rAF 方案撤回，不再要求**；不触碰 `frontend/src/styles/original/**`，`tools/css-verify.mjs` 不受影响）：
  `AuthWaveBackdrop` 内联 `<style>` 声明 `@keyframes auth-wave-drift`（`translateX(-4%)` ↔ `translateX(4%)`，L1 22s、
  L2 16s `alternate-reverse`、L3 11s，`ease-in-out infinite alternate`）与可选 `@keyframes auth-wave-float`
  （`translateY(-8px)` ↔ `translateY(8px)`，柔光层 18s）；`.auth-wave-animated` / `.auth-wave-layer` 只在该组件内联
  `<style>` 中使用，不写入 `styles/original`；同段 `<style>` 写
  `@media (prefers-reduced-motion: reduce) { .auth-wave-animated { animation: none !important; } }`，静止帧保留全部波浪。
  层级仍为 `absolute inset-0 z-0` + 根 `relative isolate` + 卡片 `relative z-10`；根元素 `data-animated` 为**可选**
  （03 commit 9526f73 定稿；若写则 `data-animated="true|false"` 供测试断言 reduced-motion 静止，不写不阻断验收）；
  波浪层选择器在局部 `<style>` 内用属性选择器 `[data-auth-wave-layer="far|mid|near"]`（或 `.auth-wave-animated`），不依赖
  预编译 CSS 之外的任意值动画类。宽屏 SVG `preserveAspectRatio="xMidYMax slice"`；
  入场淡入只用既有 `motion-safe:animate-fade-in`（类存在）。
- 测试可断言：`data-testid="auth-wave-backdrop"` 存在；`aria-hidden="true"`；`[data-auth-wave-layer]` 数量为 3
  （`far|mid|near`）+ 柔光层；每层 `fill` / `stopColor` 含 `var(--true-color-`；无任何 `#rrggbb`/`rgb(` 字面量；
  无 `--auth-*` 自定义变量；源码含 `prefers-reduced-motion` 与 `@keyframes auth-wave-`；不引用 `.glb`；
  容器 class 含 `pointer-events-none` 与 `z-0`；无 `md:p-8`/`blur-3xl`/未生成的 `animate-[...]` 死类。

## 6. 四态布局

| 态 | 头部 | 主体 | 底部 |
| --- | --- | --- | --- |
| idle（无账户） | Octocat 32 + h1 `Sign in to GitHub` + 品牌句 | 主 CTA `Sign in with device code`（03/01 定稿文案，不带外链图标；`data-testid="sign-in-primary-device"`，`w-full`，size large）+ 提示句 `Sign-in opens your default browser. Authorize the app there, then return here to continue.`（`text-body-small text-muted`）+ `<details data-testid="sign-in-more-options">`（`border-t border-muted pt-4`，summary `cursor-pointer select-none text-body-ui text-muted hover:text-default`，内层 `mt-4 flex flex-col gap-5`：浏览器 OAuth `GitHubBrowserLogin`、企业入口、`CloudBrowserLogin`） | 无 |
| idle（有默认账户） | 同上 | 主 CTA `Continue as @<login>`（`w-full`，`data-testid="sign-in-continue-as"`，可带 20px 头像 `size-5 rounded-full`）+ 次按钮 `Use a different account`（default，`w-full`，触发设备码）+ same details | 无 |
| enterprise | 同上 | `EnterpriseAccountForm`，`onBack` 返回 idle；输入与按钮同宽 `w-full` | 返回按钮（default small） |
| login | Octocat 32 + h1 `Sign in to GitHub`（失败态 `Authorization failed`） | `AccountDeviceCodeView`：三步视觉（`data-testid="device-code-step-1|2|3"`，`copying→1`、`copied/opening→2`、`opened/waiting→3`），代码卡片 `data-testid="device-code-card"`（`rounded-medium border border-muted bg-muted p-4 flex flex-col gap-3`，代码按钮见 §4），下方状态行 `text-body-small text-muted` gap-2，`Open browser` primary small + `Copy link` default small（`flex flex-wrap items-center gap-2`）；失败横幅见 §4 + `Try again`（primary small）/`Cancel`（default small） | `Cancel`（default small） |
| success | Octocat 32 + h1 `Authorization complete` | 账户卡 `flex items-center gap-3 rounded-medium bg-muted p-3`：头像 40px `rounded-full`，名称 `truncate text-body-ui font-medium text-default`，`@login · host` `text-body-ui text-muted` | `Continue as @<login>`（primary large `w-full`） |

间距：卡片内部主分区 `gap-5`（20px）；头部行到品牌句 `gap-1`；正文段落 `gap-2`（8px）；代码区到状态行 20px；
details 与上方内容之间 `mt-5` 或外层 `gap-5` + details `border-t border-muted pt-4`（16px）。
`AccountDeviceCodeView` 外层保留 `flex flex-col gap-5 animate-fade-in`，在 reduced-motion 下 `motion-reduce:animate-none`。

## 7. 验收（可测）

1. `SignInPage.tsx` 不再出现 `max-w-[520px]`、`md:items-center`、`md:p-8`、`border-danger`（死类）；卡片根 class 含
   `max-w-[440px] rounded-large surface-overlay shadow-floating-medium p-6 sm:p-8 border-muted`，`data-testid="auth-shell"`。
2. `AuthBrandShell.tsx` 渲染 `auth-shell` 根、`OctocatMark size={32}`（`aria-hidden`）、唯一可见 `h1`（`text-title-medium leading-[32px]`）；
   props `{children, footer?, className?, testId?, title?}`（`title` 默认 `Sign in to GitHub`，按 03 §2 裁决，SignInPage 传态标题，
   自身不再渲染 h1）。
3. `AuthWaveBackdrop.tsx`：3 条波浪 + 柔光层，`absolute inset-0 z-0 pointer-events-none`，仅用
   `var(--true-color-cyan|violet|pink|green)` 与 `var(--background-color-default)`，无 hex/`rgb(`/新变量；
   `data-testid="auth-wave-backdrop"`、`aria-hidden="true"`（`data-animated` 可选）；组件内联 `<style>` 的
   `@keyframes auth-wave-*` + `prefers-reduced-motion` 静止规则（不用 rAF），不引用 `.glb`；不得用 `md:p-8`、`blur-3xl`、
   未生成的 `animate-[...]`/`motion-safe:animate-[...]` 死类。
4. `AccountDeviceCodeView.tsx` 保留全部既有导出与文案；含 `device-code-card`、`device-code-step-1|2|3` 与状态映射；
   代码按钮用白名单类（`text-[20px]` 或 `text-[24px]`，`tracking-[0.12em]`）；reduced-motion 跳过 8×50ms 抖动（03 第 5 条）。
5. 新建测试可静态断言上述 class/字符串/属性（node 环境，无需真实渲染）；不新增 `styles/original/**` 中的 CSS 文件。
6. 与 03 的 `94-login-review-2.md` 无分歧：默认设备码主 CTA、Continue as、失败重试/取消、aria-live、焦点与键盘口径以 03 为准。

## 8. 与 03 讨论记录与未决项

- board seq 108（r9a-02 → r9a-03）：确认 440px、`p-6 sm:p-8`、可见 h1 文案与类、波浪 4 层与 z 层级、渐变 token、
  reduced-motion 方案、死类清单；03 的 1/3/4/6/7/8 条交互口径无分歧。
- 未决（留给 01/04 实施时定，不阻断）：波浪层 class 名（用 `data-wave-layer="far|mid|near"` 作测试选择器）、
  OctocatMark 是否加 1px 四色光环（可选，不加不影响验收）、`GitHubBrowserLogin` 在企业态展开区的最终按钮样式沿用
  `Button` 现有 variant，不新增视觉。

## 9. 与 01 设计规范（94-login-redesign.md，commit fb048c6）的差异与裁决

01 规范明确“02/03 的结论若与本稿有出入，以 02/03 定稿为准”。逐条复核后：

1. **Octocat 路径（更正初稿）**：01 的 §1.1 正确，bundle `icons-BkU4bVZY.js` 的 `nd`（88858–89579，721 字符，
   `M6.766 11.328…0.657-.656`）与渲染器 `Ah`（108903）经复核属实；02 初稿“icons chunk 无 mark path”结论作废，
   已在 §1/§4 更正。04 逐字复制该路径，不补 `z`。
2. **01 规范 DOM 片段中的死类必须替换**（预编译 CSS 校验）：
   - `md:items-center` → 用 `items-center`（或 `sm:items-center`，存在）；
   - `md:p-8` → `sm:p-8`；`md:py-12` → `py-8` 或 `py-12`；`md:px-6` 不存在（初稿误判，复核 grep 无命中）→ 用 `px-4` 或 `px-6`；
   - `border-danger` → `border-danger-muted`（或 `border-danger-emphasis`）；`text-danger` 有效；
   - 设备码字号 `md:text-[30px]`/`text-[30px]`/`md:tracking-[0.16em]`/`tracking-[0.16em]`/`md:text-[24px]` 均不存在：
     定稿用 `font-mono text-[20px] tracking-[0.12em]`（bundle 原值，全部存在）；如需略大，只能 `text-[24px]` 单档，
     不做断点切换、不改 letter-spacing。
3. **波浪背景定位**：01 用 `fixed inset-0 -z-10`。定稿用 `absolute inset-0 z-0`，页面根 `relative isolate`、卡片 `relative z-10`：
   避免负 z 在无隔离祖先时被不透明祖先背景（AppShell/body 的 `bg-default`）吞没，也避免 fixed 在滚动容器中不随滚动。
   若 04 坚持 `fixed`，页面根必须同时保留 `isolate` 且不得给根以外任何祖先设背景遮挡。
4. **波浪动效**：按 03 最新版（commit ceb3ae9，PR #410）裁决，采用组件内局部 `<style>` + `@keyframes auth-wave-drift/float`
   + `prefers-reduced-motion` 下 `animation: none` + 根元素 `data-animated`；rAF 方案撤回，不再要求。层数/透明度/位置取本文
   §5 表格（4 层，浅色 0.18/0.16/0.12，深色 0.22/0.20/0.16）。
5. **h1 与品牌句**：01 的“卡片头部行 Octocat 32 + 可见 h1 `Sign in to GitHub`，品牌句作为 children”与本文一致；
   补充：440px 卡片内品牌句只用 `text-title-medium leading-[32px]`，不要带 `lg:text-title-large lg:leading-[44px]`
   （该组类存在，但在 lg 视口下 44px 行高在 440 卡片里过大）；品牌句加 `aria-hidden="true"`（原版装饰句）或保持普通段落均可，
   但屏幕阅读器已有可见 h1，不要再保留第二个 sr-only h1。
6. **三步占位**：01 留“未到达步骤可只渲染已到达步骤或渲染 pending 占位”二选一。视觉定稿（与 03 §4 一致）：步骤 1–3
   始终按顺序渲染在 `<ol aria-hidden="true">` 内，带 `data-testid="device-code-step-1|2|3"`、`data-state="active|done|pending"`、
   `data-active="true|false"`（同一时刻仅一个 active）；未到达为 `pending`（文字 `text-muted`、序号圆点描边弱化），
   到达后切 `active`/`done`，保证 800→1600→2500ms 切换时卡片高度稳定、无跳动。步骤标题 `h2` 仅样式不重复播报；
   状态文本与 `Try again` 只放在 `device-code-status`（`aria-live`）；不新增第二个 Copy code 按钮，代码卡片本身即复制按钮。
7. **`<main>` 与 `sign-in-page`**：01 让 `AuthBrandShell` 卡片用 `<main>`，`SignInPage` 保留 `data-testid="sign-in-page"` 外层；
   同意，整页只保留这一个 `<main>`。
8. **01 §6.1 测试第 3 条**要求 class 含 `md:p-8`，按第 2 条改为 `sm:p-8`；01 §6.3 “代码 24–30px”改为 20px（或 24px 单档）。
9. **01 修订 f61a406 后已无分歧**：01 已按本文定稿更新根/卡片/波浪 class、Octocat 路径、设备码 20px/0.12em 与卡片 `p-4`，
   主 CTA 文案定稿 `Sign in with device code`（无外链图标）、可见 h1 `Sign in to GitHub`；并确认 `md:px-6` 亦不存在
   （本文 §2/§9.2 已更正初稿误判）。
10. **01 commit 118c182 已同步最终波浪动效**（局部 `<style>` + `@keyframes auth-wave-drift/float` + `.auth-wave-animated` +
    reduced-motion `animation: none`，rAF 撤回），与本文件 §5 及 03 的 `94-login-review-2.md`（9526f73）一致；
    01 写根元素带 `data-animated`，03 将其定为可选（写了不冲突，不写不阻断验收）。
