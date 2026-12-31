# 94 — 登录设计商讨 2：交互 / 流程 / 无障碍评审与最终决策（R9-A-03）

本文件是第九轮 A 域登录重做的第二轮商讨（交互 / 流程 / 无障碍），由 `r9a-03-review-flow` 产出，
与 `r9a-01-design-spec` 的 `94-login-redesign.md`、`r9a-02-review-visual` 的 `94-login-review-1.md` 配套，
作为 `r9a-04-login-ui`（视觉实现）与 `r9a-05-login-flow`（流程实现）的实现口径。两者冲突时以本文件第 4、10 节为准。

## 0. 输入与证据

| 来源 | 内容 |
|---|---|
| `frontend/src/pages/SignInPage.tsx` | 现状四阶段 `idle / enterprise / login / success`，无账户时主按钮是 `GitHubBrowserLogin`，设备码入口藏在 `Other sign-in options` 内 |
| `frontend/src/features/auth/AccountDeviceCodeView.tsx` | 设备码抖动、自动复制、打开浏览器状态机；`account-device-code-live-region` 为空壳；无 reduced-motion 分支 |
| `frontend/src/features/auth/GitHubBrowserLogin.tsx` | 浏览器 OAuth，错误只映射 `github_oauth_not_configured`，未区分 redirect_uri 错误，无切回设备码入口 |
| `frontend/src/features/auth/EnterpriseAccountForm.tsx` | 企业地址校验表单，`kind="cloud"`，`Cancel` / `Continue` |
| `frontend/src/features/cloudAuth/CloudBrowserLogin.tsx` | 云端登录区块，`data-testid="cloud-browser-login"` |
| `frontend/src/features/auth/useDeviceLoginPolling.ts` | 5s 轮询；`expired` / `error` 直接 `setAuthError`，未做可读错误映射 |
| `frontend/src/pages/OnboardingPage.tsx` | 欢迎步已用 `onSignIn → enterAuthorize()`（设备码）；未登录时却把 `GitHubBrowserLogin` 放在最前 |
| bundle `assets/AccountDeviceCodeView-5zYHDf2x.js` | 设备码视图全部文案与状态机；`aria-live` 状态容器 + `useAnnounce` 的 sr-only 播报（`account-device-code-live-region`） |
| bundle `assets/AccountAuthFlow-B_TBG7Vj.js` | `Authorization failed`、`Try again`、`Cancel`、`Authorize with GitHub.com in your browser using a device code.` |
| bundle `assets/router-CRF5z5Cx.js`（onboarding 区段） | `Sign in to GitHub`、`Continue as @<login>`、`Use a different account`、`Sign in to GitHub Enterprise Cloud (*.ghe.com)`、`Sign-in opens your default browser. Authorize the app there, then return here to continue.`，以及设备码错误映射函数 `fa(message, host)` |
| `docs/research/94-login-redesign.md`（01，PR #392）、`docs/research/94-login-review-1.md`（02） | 设计规范与视觉评审；冲突处以本文件 §4 裁决为准 |
| 既有测试 | `tests/login-gate-flow.test.ts` 断言 `SignInPage` 必须 `import { GitHubBrowserLogin }` 且 JSX 挂载 `<GitHubBrowserLogin`；`tests/auth-pages.test.ts` 断言 `SignInPage` 含 `CloudBrowserLogin`；`tests/auth-gate.test.ts` 只断言路由与门禁 |

## 1. 现状问题清单（评审发现）

1. `SignInPage` 无账户时出现两个 `primary` 按钮（`GitHubBrowserLogin` 与 `Other sign-in options` 里的设备码按钮），默认路径是浏览器 OAuth，触发 GitHub `redirect_uri` 报错（用户图4）。
2. `Other sign-in options` 内的 `Use device code instead` 分组在主 CTA 改为设备码后重复；分组标题自造（bundle 无该标题）。
3. 已有默认账户时 `GitHubBrowserLogin` 的 `label="Use a different account"` 会在设备码成为默认后与「Use a different account」次按钮语义冲突。
4. `idle` 态 `<h1 className="sr-only">Sign in to GitHub</h1>` 不可见，不满足 SPEC「可见 h1」；`success` / `login` 用 `<h1>`，但 `enterprise` 态用 `<h2>` 无 h1。
5. 阶段切换（`idle → login → success`、失败、`Cancel → idle`）没有任何焦点移动；`Cancel` 后键盘用户焦点丢失到 `body`。
6. `account-device-code-live-region` 是空的：bundle 用 `useAnnounce` 向它写入复制反馈（并按 `copyCount` 交替追加 `\u00A0` 以强制重复播报），当前实现丢了这一行为。
7. 设备码视图 `animate-fade-in` 与 8×50ms 抖动动画没有 `motion-reduce` 分支。
8. `startLogin` 在点击到 `phase === 'login'` 渲染前可被双击触发两次 `requestAccountLogin`。
9. `authError` 原文直接展示：设备码过期/请求失败没有按 bundle `fa()` 映射为可操作文案，也没有区分「可重试」与「地址被拒」。
10. `GitHubBrowserLogin` 对 `redirect_uri` 相关错误没有「Use device code instead」出口；用户只能自己再点开 `Other sign-in options` 找设备码。
11. `OnboardingPage` 未登录欢迎步把 `GitHubBrowserLogin` 作为首屏主入口，默认登录不统一（用户需求 3）。

## 2. 最终交互流程（`SignInPage` 状态机）

状态仍为 `idle | enterprise | login | success`，不新增状态；`failed` 是 `login` 且 `authError` 非空的子态。

### 2.1 `idle` — 无 GitHub 账户

- 卡片头部：`OctocatMark size={32}`（`aria-hidden="true"`，`shrink-0`）+ 唯一可见 `<h1>Sign in to GitHub</h1>`，同一行 `flex items-center gap-3`；h1 class `font-[family-name:var(--font-sans-display)] text-title-medium leading-[32px] font-medium tracking-[-0.5px] text-default`（均已在预编译 CSS 中，见 §4）。
- 品牌文案（h1 下方可见 `<p>`，不加 `aria-hidden`）：`GitHub` + `, the fastest way from idea to done. Run sessions in parallel, track your progress, and keep your work moving.`；class `font-[family-name:var(--font-sans-display)] text-title-medium leading-[32px] font-medium tracking-[-0.5px]`（不带 `lg:` 前缀，02 #124）。
- 主 CTA（唯一 primary，large，`data-testid="sign-in-primary-device"`）：文案 **`Sign in with device code`**，点击调用 `startLogin()`（`requestAccountLogin('github', undefined)`）。
- 说明（`aria-describedby` 指向它）：`Sign-in opens your default browser. Authorize the app there, then return here to continue.`（bundle 逐字）。
- 次要路径：`details[data-testid="sign-in-more-options"]`，见 §2.4。

### 2.2 `idle` — 已有默认 GitHub 账户（`defaultAccount`）

- 标题：`<h1>Sign in to GitHub</h1>`。
- 主 CTA（primary，large，`data-testid="sign-in-continue-as"`）：`Continue as @<login>`（带头像 size-5），点击 `finishSignIn()`（写持久化 + 跳 `returnTarget` 或 `/onboarding`）。
- 次按钮（default，large，`data-testid="sign-in-use-different-account"`）：`Use a different account`，点击 `startLogin()` 走设备码（不是浏览器 OAuth）。
- 说明：`Signing in with a different account opens your default browser. Authorize the app there, then return here to continue.`（bundle 逐字：前缀切换）。
- 次要路径：同一个 `details[data-testid="sign-in-more-options"]`。

### 2.3 `login`（设备码进行中 / 失败）

- 标题：由 `AuthBrandShell` 的 `title` 传入：未失败 `Sign in to GitHub`；失败 `Authorization failed`（卡片内唯一可见 `<h1>`，`SignInPage` 不再自己渲染 h1；可把 `data-testid="sign-in-login-heading"` 放到该态内容区/标题容器仅用于测试与焦点，不额外加 h1）。
- 未失败：说明 `Authorize with GitHub.com in your browser using a device code.` + `AccountDeviceCodeView` + `Cancel`（default，small）。区域 `data-testid="sign-in-device-region"`，`aria-busy={!userCode}`。
- 失败：`div[role="alert"][data-testid="sign-in-error"]`（`tabIndex={-1}`）展示 `describeDeviceLoginError(authError, hostLabel)`；按钮 `Try again`（primary，small，`startLogin(pendingHost ?? undefined)`，保留企业 host）+ `Cancel`（default，small，`cancelLogin()`）。
- 设备码超时后的「Issues with authorization? Try again」仍由 `AccountDeviceCodeView` 内部 `onRetry` 触发（保留）。

### 2.4 `Other sign-in options`（`details`，两态共用）

- `summary` 文案 `Other sign-in options`（原生键盘 Enter/Space 展开；不设 `open` 默认值）。
- 顺序（从上到下）：
  1. 浏览器 OAuth：`<GitHubBrowserLogin onSignedIn={finishSignIn} onUseDeviceCode={() => startLogin()} />`，默认 label `Sign in with GitHub in browser`，失败时提供 `Use device code instead`。
  2. 企业云：`Button variant="default" size="medium"` 文案 `Sign in to GitHub Enterprise Cloud (*.ghe.com)`（`data-testid="sign-in-enterprise"`），点击 `setPhase('enterprise')`。
  3. 云端登录：`<CloudBrowserLogin />`，上方 `border-t border-muted pt-4` 分隔（保留）。
- 删除现有 `Use device code instead` 小标题与其中的设备码按钮（设备码已是主路径）；不再出现两个设备码入口。

### 2.5 `enterprise`

- 渲染 `EnterpriseAccountForm kind="cloud"`（表单内标题仍为 `Add Enterprise Cloud account` 等 bundle 文案，不改、不改 h1，因为它同时用于设置页弹窗）；`onBack` 回 `idle`；`onAuthorizing` → `startLogin(host)`。
- 该态的可见 h1 由 `AuthBrandShell` 的 `title="Sign in to GitHub Enterprise Cloud"` 提供（见 §8.4），与表单内 `<h2>` 并存，保证任意时刻唯一 h1。

### 2.6 `success`

- 保留：`h1` `Authorization complete`、账户行、`Continue as @<login>`（primary，large，`data-testid="sign-in-continue-as"`）；容器 `role="status"`。
- 进入该态后清理 `authError` / `pendingHost` 为 null（已有 `clearAuthFlow()`）。

### 2.7 取消 / 卸载

- `Cancel`（login 态 / 失败态）：`requestCancelLogin()` + `clearAuthFlow()` + `sawCodeRef = false` + `pendingHost = null` + `setPhase('idle')`，随后 focus 主 CTA。
- 组件卸载时若 `phaseRef.current === 'login'` 仍执行 `requestCancelLogin()` + `clearAuthFlow()`（保留现有 effect）。
- 浏览器 OAuth 的 `Cancel` 在 `GitHubBrowserLogin` 内（调 `cancel_github_auth`），不影响设备码流程。

### 2.8 `OnboardingPage`（`r9a-05` 拥有）

- 未登录欢迎步：主 CTA 改为设备码（`onClick={onSignIn}` → `enterAuthorize()`，文案 `Sign in with device code`，`data-testid="onboarding-primary-device"`）；`GitHubBrowserLogin` 降到主 CTA 之下（作为次要「Sign in with GitHub in browser」，可放在 `details[data-testid="onboarding-more-options"]` 或 `border-t` 分隔区），仍挂载以满足 `auth-pages.test.ts` 对 `CloudBrowserLogin` 的断言与 `login-gate-flow` 对 `GitHubBrowserLogin` 的断言。
- 已登录欢迎步不变（`Continue as @<login>` + `Use a different account`，后者已是 `onSignIn → enterAuthorize()` 设备码）。

## 3. 失败重试 / 错误文案映射

在 `frontend/src/features/auth/useDeviceLoginPolling.ts` 导出纯函数
`describeDeviceLoginError(message: string, hostLabel: string): string`（供 `SignInPage` 渲染与 `useDeviceLoginPolling` 写入 `authError` 前调用），
逐字对齐 bundle `router-CRF5z5Cx.js` 的 `fa()` 映射：

| 原始前缀 | 映射后文案 | 是否可重试 |
|---|---|---|
| `Device code expired` 且含 `last network error` | `Your sign-in code expired while <hostLabel> couldn't be reached. Check your connection or VPN, then get a new code.` | 是 |
| `Device code expired`（其他） | `Your sign-in code expired. Get a new code to keep going.` | 是 |
| `Device code request` 无 `(NNN...)` | `Couldn't reach <hostLabel> to start sign-in. Check your connection or VPN, then try again.` | 是 |
| `Device code request` 含状态码 `>=500 || 408 || 429` 或描述含 `try again` | `<hostLabel> couldn't start sign-in right now. Try again in a moment.` | 是 |
| `Device code request` 含其他状态码与描述 | `<hostLabel> refused sign-in: <描述>` | 否（仍显示 Try again，用户可改企业地址） |
| `Device code request` 含其他状态码无描述 | `<hostLabel> refused sign-in (<NNN>). Check the address and try again.` | 否 |
| `Authorization error:` / `Unexpected response from GitHub` | `<hostLabel> didn't finish sign-in. Get a new code and try again.` | 是 |
| 其他 | 原样返回 `message` | 是（默认） |

`hostLabel = pendingHost ?? 'GitHub.com'`。状态码正则 `/\((\d{3})[^)]*\)(?::\s*(.+))?$/s`。

## 4. 与 `R9-A-02`（视觉）的分歧与最终裁决

讨论记录：board `#87`、`#98`（03 发起）、`#108`（02 回复）、`#113`（01 回复）、`#124`（02 最终复核，撤回 rAF 方案、改为局部 `<style>` keyframes；步骤 1–3 始终渲染）、`#136`（01 更正 Octocat 路径与类名，但波浪口径写回 rAF，被本表裁决取代），以及 `docs/research/94-login-review-1.md`（02）、`docs/research/94-login-redesign.md`（01）。本节为最终口径，04/05 直接照此实现；01、02 两稿之间冲突处也在此裁决。

| 议题 | 01 / 02 的差异或倾向 | 03 最终裁决 | 依据 |
|---|---|---|---|
| 卡片宽度与可用类 | 一致：440px；02 指出预编译 CSS 无 Tailwind 构建，`max-w-[520px]`、`md:items-center`、`md:p-8`、`border-danger`、`md:text-[30px]`、`text-[30px]`、`md:tracking-[0.16em]`、`tracking-[0.16em]`、`md:text-[24px]` 都是死类（`md:px-6`、`sm:items-center` 有效）；`border-danger-muted`/`border-danger-emphasis` 有效；设备码字号定稿 `font-mono text-[20px] tracking-[0.12em]`（bundle 原值） | **`max-w-[440px]`，卡片 `p-6 sm:p-8`；页面根 `px-4 py-8`**。根：`relative isolate flex min-h-full w-full items-center justify-center overflow-y-auto overflow-x-hidden bg-default px-4 py-8 text-default`；卡片：`relative z-10 w-full max-w-[440px] rounded-large border border-muted surface-overlay p-6 sm:p-8 shadow-floating-medium`（`data-testid="auth-shell"`）；失败横幅 `border-danger-muted` + `text-danger`；设备码 `font-mono text-[20px] leading-none font-medium tracking-[0.12em]` | 02 逐类核对 `styles/original/**` 的结果（#108/#124） |
| 波浪层级与实现 | 方案反复：02 #108 rAF → 02 #124 撤回 rAF、采纳 01 的局部 `<style>` keyframes → 01 #136 规范又写回 rAF「不新增 CSS/@keyframes」；层级一致：`absolute inset-0 z-0 overflow-hidden` + 根 `relative isolate` + 卡片 `relative z-10`（不用 `fixed -z-10`） | **最终裁决（不再变动）：组件内局部 `<style>` + `@keyframes auth-wave-drift` 等 + `@media (prefers-reduced-motion: reduce)` 禁用动画**，不改 `styles/original/**`、不新增 CSS 文件/主题 token。位置/层级：首个绝对定位子元素 `pointer-events-none select-none absolute inset-0 z-0 overflow-hidden`、`aria-hidden="true"`、`data-testid="auth-wave-backdrop"`；`data-animated` 可选（不再作为验收要求，reduced-motion 以媒体查询为准）。4 层（2 径向柔光 + 3 SVG 波浪），浅色 0.18/0.16/0.12、深色 0.22/0.20/0.16，仅 `--true-color-cyan|violet|pink|green` 与 `--background-color-default` | 02 #124 与 r9a-04 已提交实现（commit 6712ae2 的 `WAVE_ANIMATION_CSS` 局部 `<style>`）一致；01 #136 的 rAF 口径被本条取代（01 已声明 02/03 定稿优先） |
| Octocat 路径 | 02 初稿称 bundle 未找到 mark-github 路径，建议用公开 GitHub logo 路径；01 给出 `icons-BkU4bVZY.js` 偏移 88858 起的 721 字符路径 `nd`；02 #124 已更正初稿并确认 01 §1.1 正确 | **采用 01 的 bundle 路径逐字值**（已复核：`icons-BkU4bVZY.js` 偏移 88858 存在 `M6.766 11.328c-2.063-.25…`，长度 721，无结尾 `z`，`viewBox="0 0 16 16"`、`fill="currentColor"`、`aria-hidden="true"`，渲染器 `Ah`）；04 逐字复制 `nd`，不补 `z`；测试不得要求其他路径 | runtime 复核 + 02 #124 一致 |
| Octocat 位置 | 01 澄清：Octocat 在卡片头部与 h1 同一行（`flex items-center gap-3`），不是藏在卡片后；波浪才在卡片后 | **同意 01**：`OctocatMark size={32}` 在卡片 header 内、h1 左侧，`aria-hidden="true"`；`h1` 负责可访问标题；波浪在卡片后（`aria-hidden`、`pointer-events-none`） | 无分歧 |
| idle h1 与品牌句 | 一致：可见唯一 h1 `Sign in to GitHub`；品牌句为 h1 下方可见 `<p>`，去掉 `aria-hidden`；02 #124：440 卡片内品牌句/标题只用 `text-title-medium leading-[32px]`，不带 `lg:text-title-large lg:leading-[44px]`（类存在但 44px 行高过大），不再保留第二个 sr-only h1 | **同意**：h1 class `font-[family-name:var(--font-sans-display)] text-title-medium leading-[32px] font-medium tracking-[-0.5px] text-default`；品牌句同样用 `font-[family-name:var(--font-sans-display)] text-title-medium leading-[32px] font-medium tracking-[-0.5px]`（两段 `text-default font-medium` + `text-muted`），不带 `lg:` 前缀。每态恰好一个可见 h1：idle/login `Sign in to GitHub`、login 失败 `Authorization failed`、enterprise `Sign in to GitHub Enterprise Cloud`、success `Authorization complete`；h1 由 `AuthBrandShell` 的 `title` prop 传入（见 §8.4） | 无障碍标题结构 + 01/02 一致 + 02 #124 |
| 主 CTA 文案与图标 | 01 §3.2 写 `Sign in with GitHub`（bundle 原文）或 `Sign in with device code` 二选一并以 03 为准，#113 同意收敛为 `Sign in with device code`；02 §6 表格写 `Sign in with GitHub`，§3 文字说按 03 口径 | **统一为 `Sign in with device code`**（`data-testid="sign-in-primary-device"`）；h1 用 bundle `Sign in to GitHub`，不冲突；**主 CTA 不带外链图标**（流程入口，不直接打开外链）；`Open browser`、`Sign in with GitHub in browser`、`Use a different account` 保留 `ArrowUpRightIcon` | 用户图3 圈选文案；01 #113、02 #108 均同意 03 |
| 浏览器登录 vs Use a different account | 01 §3.2 允许把 `Use a different account` 作为浏览器登录 label；02 §6 已有账户态：「`Continue as @<login>` 主 + `Use a different account` 次（触发设备码）」 | **`GitHubBrowserLogin` 的 label 两态固定为 `Sign in with GitHub in browser`**；`Use a different account` 只作已有账户时的设备码次按钮（`data-testid="sign-in-use-different-account"`，onClick `startLogin()`）；不再出现「Use a different account」指向浏览器 OAuth | 设备码成为默认后语义不再冲突；01 #113 要求「Use a different account」保留为次入口，浏览器按钮保留在 Other sign-in options |
| 3 步视觉（Copy code / Open GitHub / Authorize） | 02 #124：步骤 1–3 **始终渲染**，未到达 `data-state="pending"`（`text-muted`、序号圆点弱化），到达切 `active/done`，避免 800→1600→2500ms 切换时卡片高度跳动；`device-code-open` / `device-code-copy-link` 仍只在 `waiting` 出现。01 给 `<ol aria-label="Sign-in steps">` + h2，#113 接受步骤条 `aria-hidden` + `data-active` 并存 | **步骤容器 `<ol aria-hidden="true">` 且三步常驻**：只做视觉，状态映射 `copying→1、copied/opening→2、opened/waiting→3`；每步 `data-testid="device-code-step-1|2|3"` 始终在 DOM，`data-state="done|active|pending"`，当前步另有 `data-active="true"`；步骤标题用 `<h2>` 仅作样式/结构（在 `aria-hidden` 内不进入读屏大纲）；不新增按钮、不改变时序。**所有可读状态文本与 `Try again` 按钮只放在 `data-testid="device-code-status"` 容器（`aria-live="polite"`）**，步骤内不重复放可交互元素 | 避免高度跳动（02 #124）+ 避免读屏重复播报三次相同状态；01 #113 已同意 |
| 设备码卡片按钮文案 | 01 §4.2：代码本身即复制按钮，不另建 Copy code 按钮；02 未反对 | **保留 bundle 行为**：`device-code-card` 内的代码按钮即复制入口，`aria-label` 保持 `<code>. Copy device code to clipboard`；不新增第二个复制按钮（避免重复 Tab 停靠点） | bundle `AccountDeviceCodeView` 行为 |

> 01/02 在合并前如再改稿，以本节表格为准；任何新证据需在 board 贴出并由 03 更新本表。

## 5. 键盘与焦点规范

1. **Tab 顺序**：h1 之前无焦点元素（品牌区不可聚焦）→ 主 CTA →（`details summary` → 展开后浏览器登录按钮 → 企业按钮 → Cloud 区块）→ `CloudBrowserLogin` 内部控件。`details` 折叠时内部控件不可聚焦（原生行为）。
2. **阶段切换焦点**（`requestAnimationFrame` 后 `focus({ preventScroll: true })`；容器 `tabIndex={-1}` + `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-default`）：
   - `idle → login`：`SignInPage` focus `[data-testid="sign-in-device-region"]`（容器 `tabIndex={-1}`；读屏先读区域与标题）。
   - 设备码就绪（`deviceCode` 从空变非空）：不移动焦点，代码按钮仍在 Tab 序列。
   - `authError` 出现（失败态）：focus `[data-testid="sign-in-error"]`（`role="alert"` 同时播报）。
   - `login → success`：focus `[data-testid="sign-in-success"]`（容器 `tabIndex={-1}`，`role="status"`）。
   - `login → idle`（`Cancel`）：focus `[data-testid="sign-in-primary-device"]`（无账户）或 `sign-in-continue-as`。
   - `enterprise → idle`（`Cancel`）：focus `[data-testid="sign-in-enterprise"]`（若 details 仍展开）或 `sign-in-primary-device`。
3. **防重复提交**：`startLogin` 用 `startingRef` 同步守卫；`phase === 'login'` 且 `!userCode && !authError` 时 `Cancel` 仍可用；调用 `startLogin` 的按钮在 `startingRef` 为 true 时 `aria-busy={true}`（不长期 `disabled` 导致焦点丢失）。
4. **键盘快捷键**：`SignInPage` 不新增全局键监听（不绑定 Mod+d / Mod+e，避免与桌面端/浏览器冲突）；原生 Enter/Space 激活按钮与 summary。
5. **`EnterpriseAccountForm`**：`autoFocus` 保留；校验失败错误 `role` 由 `aria-describedby` 关联（现状 `aria-invalid` + `aria-describedby` 正确，不改）。
6. **焦点可见**：所有交互元素 `focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default`（`Button` 组件已内置）。
7. **不设 tabindex > 0**；不使用 `outline-none` 无替代。

## 6. ARIA 与 aria-live 规范

| 区域 | 属性 | 说明 |
|---|---|---|
| 根容器 | `main[data-testid="sign-in-page"]` | 保持唯一 `main` |
| 卡片 | `section` / `AuthBrandShell` `data-testid="auth-shell"` | `aria-labelledby` 指向当前 h1（可选） |
| 品牌波浪 | `aria-hidden="true"` | 装饰性 |
| 设备码区域 | `data-testid="sign-in-device-region"`，`aria-busy={!userCode}` | 加载代码中 |
| 设备码状态行容器 | `aria-live="polite"`（现状保留，bundle 原样） | 复制/打开/等待状态文案 |
| `account-device-code-live-region` | `aria-live="polite" aria-atomic="true"`，sr-only | **不得为空壳**：`copied` 时文本 `Code copied to clipboard`（第 N 次复制追加 `\u00A0`.repeat(N % 2) 强制重播，bundle `useAnnounce` 行为）；`autoCopyStatus === 'failed'` 时 `Couldn't copy the code automatically`；其他状态清空。只播报复制结果，避免与状态容器重复播报 |
| 代码按钮 | `aria-label` `<code>. Copy device code to clipboard` / `Generating device code`；`aria-describedby` 指向说明段 | 保留 |
| 视觉三步 | `<ol aria-hidden="true">`（步骤标题用 `<h2>` 仅作样式） | 仅视觉，不进入读屏大纲；状态文本与 `Try again` 只在 `device-code-status` |
| 设备码状态容器 | `data-testid="device-code-status"` `aria-live="polite"` | 唯一的状态播报区域（复制/打开/等待/重试） |
| 失败横幅 | `role="alert"` `data-testid="sign-in-error"`，错误文本 `data-selectable="true"` | 保留 |
| 成功态 | 容器 `role="status"` | 保留 |
| 复制按钮反馈 | 图标 `aria-hidden`，`Copied!` 仅作 `title` | 保留 |

## 7. reduced-motion 与动效

1. `AccountDeviceCodeView`：`window.matchMedia('(prefers-reduced-motion: reduce)').matches` 为真时，`useDeviceCodeJitter` 跳过 8×50ms 抖动，直接 `display = finalCode` 且 `settled = true`；根容器 `animate-fade-in motion-reduce:animate-none`。
2. `SignInPage`：错误横幅 `animate-fade-in motion-reduce:animate-none`；不新增动画。
3. `AuthBrandShell` / `AuthWaveBackdrop`（04）：组件内局部 `<style>` 定义波浪 keyframes（如 `auth-wave-drift`，周期 15–24s、ease-in-out、infinite），同段 `<style>` 写 `@media (prefers-reduced-motion: reduce)` 将所有波浪层 `animation: none !important`（保留静态渐变）；不改 `styles/original/**`、不新增 CSS 文件。`AuthBrandShell` 过渡类用 `motion-reduce:transition-none`。CSS 动画类须为预编译 CSS 中存在的类（如 `motion-safe:animate-fade-in`），不得使用不存在的 `animate-[...]` 任意值类（预编译 CSS 无 JIT，任意值不生效）。
4. 阶段切换不做滚动动画；`focus({ preventScroll: true })`。

## 8. 最终 DOM / data-testid / 文案决策清单

### 8.1 SignInPage 根与卡片

| 项 | 决策 |
|---|---|
| 根 | `div[data-testid="sign-in-page"]`：`relative isolate flex min-h-full w-full items-center justify-center overflow-y-auto overflow-x-hidden bg-default px-4 py-8 text-default`（按 02 核验的可用类；删除死类 `max-w-[520px]`、`md:items-center`、`md:p-8`、`border-danger`，失败横幅改 `border-danger-muted`） |
| 卡片 | `AuthBrandShell`（04）的 `main`：`relative z-10 w-full max-w-[440px] rounded-large border border-muted surface-overlay p-6 sm:p-8 shadow-floating-medium`；`data-testid="auth-shell"` |
| 波浪 | `AuthWaveBackdrop` 为首个绝对定位子元素：`pointer-events-none select-none absolute inset-0 z-0 overflow-hidden`，`aria-hidden="true"`，`data-testid="auth-wave-backdrop"`；4 层（2 径向柔光 + 远/中/近 3 条 SVG 波浪），浅色 0.18/0.16/0.12、深色 0.22/0.20/0.16，仅 `var(--true-color-cyan|violet|pink|green)` 与 `var(--background-color-default)`；动效用组件内局部 `<style>` keyframes（选择器用 `[data-auth-wave-layer]` 等属性或已有类，不依赖新工具类）+ `@media (prefers-reduced-motion: reduce)` 禁用；`data-animated` 可选 |
| Octocat | `OctocatMark size={32}`（bundle 路径，见 §4；`aria-hidden="true"`；无独立 testid 要求，若 04 加则用 `auth-octocat-mark`） |

### 8.2 data-testid 表

| data-testid | 元素 | 状态 | 来源 |
|---|---|---|---|
| `sign-in-page` | 根 div | 保留 | 既有 |
| `auth-shell` | 卡片根 | 新增（04） | SPEC |
| `auth-wave-backdrop` | 波浪层 | 新增（04） | SPEC |
| `auth-octocat-mark` | Octocat SVG | 新增（04） | 本文件 |
| `sign-in-primary-device` | 无账户主 CTA 按钮 | 新增 | SPEC |
| `sign-in-continue-as` | 已有账户 `Continue as @login` 按钮（idle/success） | 新增 | 本文件 |
| `sign-in-use-different-account` | 已有账户次按钮 `Use a different account` | 新增 | 本文件 |
| `sign-in-more-options` | `details` | 保留 | 既有测试 |
| `sign-in-enterprise` | 企业云入口按钮 | 新增 | 本文件 |
| `sign-in-use-device-code` | 浏览器 OAuth 失败后的回退按钮 | 新增 | SPEC |
| `sign-in-login-heading` | login 态标题容器（可选，仅测试/定位用，不得额外渲染第二个 h1） | 可选 | 本文件 |
| `sign-in-error` | 失败态 `role="alert"` 容器（`tabIndex={-1}`） | 新增 | 本文件 |
| `sign-in-device-region` | 设备码区域容器（`tabIndex={-1}`，`aria-busy`） | 新增 | 本文件 |
| `github-browser-login` | `GitHubBrowserLogin` 根 | 保留 | 既有 |
| `cloud-browser-login` | `CloudBrowserLogin` 根 | 保留 | 既有 |
| `enterprise-url-announcer` / `onboarding-enterprise-url-blur-error` | `EnterpriseAccountForm` | 保留 | 既有 |
| `account-device-code-live-region` | 复制反馈 sr-only 区 | 保留并填充 | 既有/bundle |
| `account-device-code-view` | `AccountDeviceCodeView` 根 | 新增（04） | 01 |
| `device-code-card`、`device-code-step-1|2|3`、`device-code-status`、`device-code-open`、`device-code-copy-link`、`device-code-copy-status` | 设备码视图 | 新增（04） | 01 |
| `sign-in-success` | success 态内容容器（`tabIndex={-1}`，`role="status"`） | 新增（05） | 01 |
| `onboarding-primary-device` / `onboarding-more-options` | OnboardingPage 未登录欢迎步 | 新增（05） | 本文件 |

### 8.3 文案表（逐字）

| 位置 | 文案 | 出处 |
|---|---|---|
| idle/success/login 标题 | `Sign in to GitHub` / 失败 `Authorization failed` / 成功 `Authorization complete` | bundle |
| 品牌段 | `GitHub`, `, the fastest way from idea to done. Run sessions in parallel, track your progress, and keep your work moving.` | bundle |
| 无账户主 CTA | `Sign in with device code` | 用户图3 圈选文案（优先于自造 `Sign in with GitHub`） |
| 无账户说明 | `Sign-in opens your default browser. Authorize the app there, then return here to continue.` | bundle |
| 已有账户主 CTA | `Continue as @<login>` | bundle |
| 已有账户次按钮 | `Use a different account` | bundle |
| 已有账户说明 | `Signing in with a different account opens your default browser. Authorize the app there, then return here to continue.` | bundle |
| 展开摘要 | `Other sign-in options` | 用户图3 / 既有 |
| 浏览器登录按钮 | `Sign in with GitHub in browser`（两态一致，不再用 `Use a different account` 作其 label） | 既有 |
| 企业云入口 | `Sign in to GitHub Enterprise Cloud (*.ghe.com)` | bundle |
| 云端区块 | `Cloud sync` 等 `CloudBrowserLogin` 既有文案不变 | bundle |
| 浏览器等待/错误 | `Waiting for you to authorize…`、`Finish signing in with GitHub in your browser, then return here.`、`Open GitHub again`、`Cancel`、`GitHub authorization failed. Try again.` | 既有 |
| 浏览器 OAuth 未配置 | `GitHub OAuth is not configured on this server. Ask an administrator to configure OAuth (GITHUB_OAUTH_CLIENT_ID / GITHUB_OAUTH_CLIENT_SECRET), then try again.` | 既有 |
| 浏览器 OAuth redirect_uri 被拒 | `GitHub rejected the redirect URI for this app. Register the callback URL in your GitHub OAuth App settings, or use device code instead.`（code `github_oauth_redirect_uri_invalid` 或 message 含 `redirect_uri` / `redirect URI`；与 r9a-10 catalog `redirectUriRejected` 逐字一致） | r9a-10 catalog / 01 §3.6（配合 06） |
| OAuth 回退按钮 | `Use device code instead` | SPEC |
| 设备码说明 | `Your default browser opens automatically. Enter this code to authorize the app, then return here to continue.` | bundle |
| 设备码状态 | `Copying code to clipboard…`、`Code copied to clipboard`、`Couldn't copy the code automatically`、`Opening <host> in your browser…`、`Opened <host> in your browser`、`Waiting for authorization…`、`Issues with authorization?` + `Try again`、`Open browser`、`Copy link` | bundle |
| 设备码 aria-label | `<code>. Copy device code to clipboard`、`Generating device code`、`Open browser. Opens in a new browser tab.`、`Copy to clipboard` / `Copied!` | bundle |
| 登录态标题/说明 | `Sign in to GitHub`；`Authorize with GitHub.com in your browser using a device code.`；失败 `Authorization failed` | bundle `AccountAuthFlow` |
| 失败按钮 | `Try again`（primary）、`Cancel`（default） | bundle |
| 企业表单 | `Add Enterprise Cloud account`、`Enter the address of your GitHub Enterprise Cloud instance.`、`Enterprise Cloud server address`、`https://example.ghe.com`、`Cancel`、`Continue` | bundle（不改） |
| 复制播报 | `Code copied to clipboard`（重复时追加 `\u00A0`） / `Couldn't copy the code automatically` | bundle `AccountDeviceCodeView` |

新增/变更文案同步给 `r9a-10-i18n` 登记到 `frontend/src/i18n/catalog.ts`、`locales/en.ts`、`locales/zh-CN.ts`。

### 8.4 组件接口变更

- `AuthBrandShellProps` 在 04 约定的 `{children, footer?, className?, testId?}` 上新增可选 `title?: ReactNode`（默认 `Sign in to GitHub`）：由 `SignInPage` 按态传入唯一可见 h1 文案（idle/login `Sign in to GitHub`、失败 `Authorization failed`、enterprise `Sign in to GitHub Enterprise Cloud`、success `Authorization complete`）；`AuthBrandShell` 在卡片 header 渲染 `OctocatMark size={32}` + `<h1>`，`SignInPage` 不再自己渲染 h1，避免重复。
- `AuthBrandShell` 再增可选 `pageTestId?: string`：提供时写到组件根 `div`（页根）的 `data-testid`，`SignInPage` 传 `pageTestId="sign-in-page"`（根 div 自带 `relative isolate ... px-4 py-8` 布局，不再另包一层容器，避免双 `min-h-full`/双 padding）；卡片 `main` 的 `data-testid={testId ?? 'auth-shell'}` 不变。这样 `sign-in-page`（外层根）与 `auth-shell`（卡片 main）同时存在且只有一套页面布局。
- 品牌句（`GitHub, the fastest way from idea to done…`）只渲染一次：若 `AuthBrandShell` 提供可选 `subtitle?: ReactNode`，由 `SignInPage` idle 态传「GitHub 品牌句」并由 Shell 渲染在 h1 下方（`<p>`，不带 `aria-hidden`）；否则由 `SignInPage` 在 children 内渲染。不得两处同时渲染，也不得只传 prop 而 Shell 不渲染（master 45e0809 上出现过 `subtitle` 无对应 prop 的集成缺陷，需修正）。
- `GitHubBrowserLoginProps` 新增可选 `onUseDeviceCode?: () => void`；`describeOAuthError(message, code)` 增加 redirect_uri 分支（`code === 'github_oauth_redirect_uri_invalid'` 或 message 匹配 `/redirect[_ ]uri/i`）；`GitHubOAuthStatusResult` 增加可选 `errorCode?: string`，轮询 `status === 'error'` 时同时传 `result.errorCode`（r9a-06 的 `github_oauth_status` 已返回 `errorCode`）；错误态渲染 `Button variant="default" size="small" data-testid="sign-in-use-device-code"` 文案 `Use device code instead`（仅当传入 `onUseDeviceCode`）。
- `SignInPage` 内部新增 `describeDeviceLoginError` 的调用（来自 `useDeviceLoginPolling.ts` 的具名导出，纯函数）；`useDeviceLoginPolling.ts` 的 `useDeviceLoginPolling` 行为不变（仍 5s 轮询、`expired/error` 时 `setAuthError(describeDeviceLoginError(...))`）。
- `AccountDeviceCodeView` 导出集合不变（`AUTO_COPY_SYNC_EVENT`、`CODE_COPIED_MESSAGE`、`useAutoCopyStatus`、`claimBrowserOpenedOnce`、`useCopyFeedback`、`AccountDeviceCodeView`）；新增内部播报逻辑，不改 props。
- `EnterpriseAccountForm`、`CloudBrowserLogin` 不改（由 05 仅按需挂载）。

## 9. 测试契约（04/05 各自新增测试须覆盖）

- `tests/r9a-auth-brand.test.ts`（04）：`AuthBrandShell`（含可选 `title`）/ `AuthWaveBackdrop` / `OctocatMark` 导出与 testid；`OctocatMark` 路径逐字等于 bundle `icons-BkU4bVZY.js` 的 721 字符路径（见 §4）；`AuthWaveBackdrop` 用组件内局部 `<style>` keyframes + `prefers-reduced-motion` 禁用动画，不新增 CSS 文件/主题变量/hex 颜色；死类（`max-w-[520px]`、`md:items-center`、`md:p-8`、`border-danger`）不出现在 04/05 的文件中；`AccountDeviceCodeView` 保留全部现有导出与 bundle 文案；步骤映射 `copying→1、copied/opening→2、opened/waiting→3`；reduced-motion 分支存在；仅用 `--true-color-*` 变量（与 01/02 测试不冲突）。
- `tests/r9a-auth-flow.test.ts`（05）：
  - 源码契约：`SignInPage` 含 `import { GitHubBrowserLogin }` 与 `<GitHubBrowserLogin`、`CloudBrowserLogin`、`<details` + `sign-in-more-options`、`Other sign-in options`、`sign-in-primary-device`、`onClick={() => startLogin()` 或等价设备码主 CTA、`sign-in-use-device-code`。
  - 纯函数：直接 import `describeDeviceLoginError`（来自 `frontend/src/features/auth/useDeviceLoginPolling.ts`，无 DOM 依赖）断言 §3 全部映射分支、`hostLabel` 插值、未知错误原样返回。
  - `GitHubBrowserLogin` 源码：`onUseDeviceCode` prop、`github_oauth_redirect_uri_invalid` 映射、`Use device code instead` 文案。
  - 焦点/无障碍源码契约：`tabIndex={-1}` + `.focus(` 存在于 `SignInPage`；`aria-busy` 存在；`account-device-code-live-region` 仍有文本更新逻辑；`motion-reduce` 在 `AccountDeviceCodeView.tsx` 存在。
  - 既有 `tests/login-gate-flow.test.ts`、`tests/auth-pages.test.ts`、`tests/auth-gate.test.ts` 保持通过（不得删除 `GitHubBrowserLogin` 挂载）。
- 验证命令：`npx vitest run tests/r9a-auth-flow.test.ts tests/login-gate-flow.test.ts tests/auth-pages.test.ts tests/auth-gate.test.ts`，`npx tsc --noEmit -p frontend/tsconfig.json`。

## 10. 残余风险与未决

1. 浏览器 OAuth 的 `redirect_uri` 属于 GitHub OAuth App 侧配置，仓库内不能保证修复；本文件只确保默认路径不再走它，且失败时有明确回退（与 `r9a-06` 一致）。
2. `r9a-04` 与 `r9a-05` 共享 `SignInPage` 卡片结构（`AuthBrandShell`）：05 在 04 分支未合并时按其约定接口 import，最终由协调者合并后复跑 `npx tsc --noEmit -p frontend/tsconfig.json` 与上述 vitest。
3. 聚焦后 `focus-visible` 环仅在键盘触发时显示；程序化 `.focus()` 对 `tabIndex={-1}` 容器通常不显示环，属预期（容器不给 `outline-none`，保留默认轮廓或 `focus-visible` 样式）。
4. 本文件只做评审与决策，不改任何源码；视觉实现归 04/05。`AuthBrandShell` 新增可选 `title` prop 需 04 在实现时提供、05 按本文件调用；若 04 先提交时未带 `title`，05 可在 board `@r9a-04-login-ui` 要求补充，或在合并评估时一次性调整（不得在 `SignInPage` 另加第二个 `h1`）。
5. `r9a-04-login-ui` 已提交的 commit `6712ae2` 中，`AuthBrandShell.tsx` 仍含死类 `md:p-8`、根布局与 §8.1 不一致，`AuthWaveBackdrop.tsx` 含 `blur-3xl`、未生成的 `animate-[...]`/`motion-safe:animate-[...]` 任意值类（02 #148 复核：`h-[420px]`/`w-[420px]` 在预编译 CSS 中确实存在，不算死类，但波浪建议用 SVG viewBox 尺寸；可用的任意值动画仅 `animate-[fade-in_50ms|180ms|250ms|700ms_ease-out_forwards]`、`animate-[spin_3s_linear_infinite]` 等精确字符串，优先 `motion-safe:animate-fade-in`）；04 应按 §4/§8.1 自查修正，至少保证不依赖死类表达关键布局与动效（波浪动效选择器用 `[data-auth-wave-layer]` 属性，不依赖工具类）。
6. `r9a-10-i18n` 的 catalog 已登记 `signInWithDeviceCode`、`redirectUriRejected`、`useDeviceCodeInstead`、`signInWithGitHubInBrowser` 等键；04/05 源码文案必须与 catalog 逐字一致，缺失键由 10 补齐。
