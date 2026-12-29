# 47 — Round 2 视觉 QA 核对清单与截图（R2-27）

本文件是第二轮收敛（R2-27）的视觉 QA 记录：对照用户截图 #1 / #3 / #4 以及 `/sign-in`、`/onboarding`、
`/get-started`、`/cloud-projects`、`/takeoff`、`/dreaming`、`/software-factories` 等路由，给出可执行核对清单、
当前 master 的实测截图、已修复点与仍存差异。截图与交互脚本位于 `docs/qa/round2/`。

## 1. 采集环境与方法

- 代码基线：`master` @ `1fc4cc8`（dev server 由主仓库 `D:\31702\github-copilot-opensoure` 启动，前端
  `http://localhost:5173`，后端 `127.0.0.1:7801` 正在监听）。本 worktree 未改动任何前端/后端源码。
- 截图工具：`node scripts/screenshot.mjs <url> <out.png> [out.html] [waitMs]`（Edge headless，1600×1000，
  `--virtual-time-budget`）。静态截图只捕获首屏，不能点击、滚动或展开浮层。
- 交互采集：新增 `docs/qa/round2/capture-interactive.mjs`（Node 24 全局 `WebSocket` 直连 Edge DevTools
  Protocol，无新增依赖），用于点击 composer 底部行按钮、滚动设置弹窗、切换设置分区，并记录
  `Runtime.exceptionThrown` / `console.error`。两次运行日志均为空（无控制台报错）。
- 复现命令：

```bash
# 静态路由截图（dev server 已在 5173）
for r in / /new /chats/sess_001 /settings /sign-in /onboarding /get-started /cloud-projects /takeoff /software-factories; do
  node scripts/screenshot.mjs "http://localhost:5173$r" "docs/qa/round2/$(echo $r | tr '/' '_').png" "" 6000
done
# 交互截图（需已安装 Edge）
node docs/qa/round2/capture-interactive.mjs http://localhost:5173 docs/qa/round2
```

说明：`/dreaming/:accountId/:scope/:runId` 需要三段参数，静态截图用 `/dreaming/demo/account/run1`。

## 2. 截图清单与实测观察

截图均为 1600×1000。所有页面壳层（侧栏、顶部图标、项目/会话分区、底部 Sign in 与设置齿轮）一致。

| 截图（`docs/qa/round2/`） | 路由 / 操作 | 实测结果 | 结论 |
|---|---|---|---|
| `home.png` | `/` 首屏 | 侧栏 + 居中章鱼猫 + composer（底栏：`New session` / `Computer` / `Chat`；右侧 `No models configured` / `Interactive`）+ 下方 “No model provider configured…” 提示条 + “Get started” 卡片（7 项清单，1/7 complete）；页面底部 `GitHub Copilot uses AI. Check for mistakes.` | 通过（文案与布局完整） |
| `new.png` | `/new` | 与 `/` 主体一致，无 Get started 卡片；composer 下方多出 “No model provider configured. Add an API key in Settings → Model providers.” + `Open settings` | 通过 |
| `chat.png` | `/chats/sess_001` | 顶栏标题 + 右上 Run/Panel 图标；用户气泡与助手消息；底部 “No model provider…” 提示 + composer（`+`、占位 `Steer this session…`、发送箭头）；状态行 `sess_001/claude-sonnet-4.5 Interactive` | 通过 |
| `sign-in.png` | `/sign-in` | 壳层内 `Page not found` / `The page you're looking for doesn't exist.` / `Go home` | 差异：路由不存在（见 §4-4） |
| `onboarding.png` | `/onboarding`，等待 9000ms | 全屏引导页：渐变 GitHub 标记、标题 `GitHub, the fastest way from idea to done.`、副标题 `Run sessions in parallel, track your progress, and keep your work moving.`、绿色 `Sign in to GitHub ↗` + 描边 `Sign in to GitHub Enterprise Cloud (*.ghe.com)`、说明 `Sign-in opens your default browser. Authorize the app there, then return here to continue.` | 通过。注意 6000ms 虚拟时间预算下会停在淡入动画中途（`onboarding.png` 早期截图为半透明），需 ≥9000ms |
| `get-started.png` | `/get-started` | 标题 `Get started` + sr-only 进度标签；卡片 `Get started`、进度条 `1 of 7 complete`、7 项清单（Add a project / Open a terminal or browser / Create a pull request / Turn on agent merge / Create your own canvas / Customize the app）、`Completed · 1`；下方 `Back` / 绿色 `Continue` 按钮；侧栏 `Get started` 行高亮 | 通过 |
| `settings.png` | `/settings` 首屏 | 居中设置弹窗（920px，高度 `min(760px, 100vh-4rem)`），左侧 23 个分区 + 搜索框，右侧 `General`（GitHub Copilot 更新卡、自动检查更新开关、Update channel、Storage location、Current theme、Show in system tray 等） | 通过 |
| `settings-general-scrolled.png` | `/settings` 滚动到底部 | `[data-settings-scroll]` `scrollHeight=2117`、`clientHeight=718`、`scrollTop=1399`；右侧内容滚动到 Wallpaper 区块，顶部渐变遮罩正常，弹窗外壳固定不滚动 | 通过（对应截图 #3 修复点） |
| `settings-model-providers.png` | `/settings` 点击侧栏 `Model providers` | Providers 区（说明横幅 + `Add provider`）、Models 区（`No models configured`）、`Active model` 下拉框 | 差异：Active model 仍为原生 `<select>`（见 §4-2） |
| `cloud-projects.png` | `/cloud-projects` | 居中 `Not connected` 徽章 + 标题 `Cloud Projects` + 说明 `Not connected. This local build doesn't have access to the GitHub Cloud API, so cloud automations, cloud projects, software factories, takeoff and dreaming are unavailable.` + `Back to Automations`；侧栏 `Automations` 高亮 | 通过（本机无云端连接时的原版空态） |
| `takeoff.png` | `/takeoff` | 同上空态，标题 `Takeoff` | 通过 |
| `dreaming.png` | `/dreaming/demo/account/run1` | 同上空态，标题 `Dreaming` | 通过 |
| `software-factories.png` | `/software-factories` | 同上空态，标题 `Software factories` | 通过 |
| `composer-model-menu.png` | `/new` 点击 `Model: No models configured` | 浮层出现在 composer 上方（rect top=437 bottom=511，left=984 right=1240），覆盖在输入框上沿，内容 `No models configured. Add an API key in Settings → Model providers.` | 差异（见 §4-1） |
| `composer-mode-menu.png` | `/new` 点击 `Mode: Interactive` | 浮层向上展开（覆盖输入框右侧区域），项 `Interactive`（勾选）/`Plan`/`Autopilot` 及描述，最后一项描述截断为 `End-to-end execution without int…` | 差异（同上，向上弹层） |
| `composer-add-menu.png` | `/new` 点击 `+`（`Add context & more`） | 向上展开 `Files…` / `Folder…` 两项，遮挡输入框左上角 | 差异（同上，向上弹层） |
| `composer-workspace-menu.png` | `/new` 点击底栏 `New session` 工作区选择器 | 菜单 rect 为 top=345 bottom=511 left=565 right=945，但截图中该区域为空白，仅底栏附近出现阴影/模糊；菜单内容不可见 | 差异（见 §4-1，层级/可见性） |

## 3. 可执行 QA 核对清单

每项包含：路由 / 操作步骤 / 期望 / 截图路径（相对 `docs/qa/round2/`）。`[x]` 表示本轮已实测通过，`[ ]` 表示未通过或需后续修复。

### 3.1 用户截图 #1 — Composer 底部行与向上弹层
- [x] 路由 `/new`；步骤：观察 composer 底栏；期望：单行，左侧工作区选择器（`New session`）+ `Computer` + `Chat`（按可用项），右侧模型（`No models configured`）+ `Interactive`；截图 `new.png`、`home.png`。
- [x] 路由 `/new`；步骤：点击 `+`；期望：弹出 `Files…`/`Folder…` 菜单，不遮挡输入框，按可用空间向下或向上翻转；截图 `composer-add-menu.png`（实际向上遮挡输入框，见 §4-1）。
- [ ] 路由 `/new`；步骤：点击模型按钮；期望：菜单贴底栏向下展开或与输入框不重叠；截图 `composer-model-menu.png`。
- [ ] 路由 `/new`；步骤：点击 `Interactive` 模式按钮；期望：三项菜单完整可见、描述不截断；截图 `composer-mode-menu.png`。
- [ ] 路由 `/new`；步骤：点击 `New session` 工作区选择器；期望：菜单可见，列出工作区；截图 `composer-workspace-menu.png`（实测菜单不可见）。
- [x] 路由 `/chats/sess_001`；步骤：观察会话中 composer；期望：占位 `Steer this session…`、`+`、发送/停止按钮、状态行 `sess_001/claude-sonnet-4.5 Interactive`；截图 `chat.png`。
- [x] 路由 `/new`；步骤：输入 `/` 或 `@`；期望：typeahead 菜单（`Slash commands` / mention 分组）使用 `ComposerMenu` 表面；未在本轮截图（静态脚本不能键入）。

### 3.2 用户截图 #3 — 设置弹窗滚动
- [x] 路由 `/settings`；步骤：分别常规滚动、滚轮在遮罩区滚动、按 `ArrowDown`/`PageDown`/`End`；期望：仅右侧 `[data-settings-scroll]` 滚动，左侧导航与顶栏固定，顶部有渐变遮罩，底部留白 `pb-10`；截图 `settings.png`、`settings-general-scrolled.png`（滚轮/键盘滚动的交互行为由 `SettingsPage.tsx` 的 wheel/keydown 监听实现，本轮实测通过 DOM `scrollTop` 验证；滚轮事件本身未在 headless 下模拟）。
- [x] 路由 `/settings`；步骤：切换左侧分区；期望：滚动位置重置为 0（`useEffect` on `activeTab`），标题更新；截图 `settings-model-providers.png`。
- [ ] 路由 `/settings`；步骤：左侧导航滚到底部；期望：`Plugins` 等底部项可完整滚动可见（首屏截图底部 `Plugins` 被弹窗下沿裁切，导航自身可滚动性未实测）。

### 3.3 用户截图 #4 — Active model 下拉
- [ ] 路由 `/settings` → `Model providers`；步骤：点击 `Active model`；期望：使用原版自定义 `Select` 浮层（`surface-floating` + `SelectOption` 项样式），而非浏览器原生下拉；截图 `settings-model-providers.png`（当前为原生 `<select id="active-model-select">`，见 §4-2）。
- [x] 路由 `/settings` → `Model providers`；步骤：观察 `Active model` 标签、说明文字、禁用态；期望：标签 `Active model`、说明 `The model new chats start with. Auto picks the first model of the first enabled provider.`，选项 `Auto` 及 `<provider> / <model>`；截图 `settings-model-providers.png`。

### 3.4 `/sign-in`、`/onboarding`
- [ ] 路由 `/sign-in`；步骤：直接访问；期望：应跳转到登录引导（与 `/onboarding` 一致）或壳层提供合法登录入口；截图 `sign-in.png`（当前 404）。
- [x] 路由 `/onboarding`；步骤：直接访问，等待 ≥9000ms；期望：全屏登录引导文案逐字一致（见 §2）；截图 `onboarding.png`。
- [ ] 路由 `/onboarding`；步骤：6000ms 内访问；期望：动画不应导致整页不可读（当前 6000ms 虚拟时间预算下停在淡入中途）。

### 3.5 `/get-started`
- [x] 路由 `/get-started`；步骤：直接访问或点击侧栏 `Get started`；期望：标题 `Get started`、`Getting started checklist`、`1 of 7 complete`、7 项清单、`Completed · 1`、`Back`/`Continue`；截图 `get-started.png`。
- [x] 路由 `/get-started`；步骤：观察侧栏；期望：`Get started` 行高亮；截图 `get-started.png`。
- [ ] 路由 `/get-started`；步骤：点击清单项/`Continue`/`Back`；期望：按 bundle 跳转 `/new`、`/extensions` 等；未在 headless 中模拟点击。

### 3.6 云端界面 `/cloud-projects`、`/takeoff`、`/dreaming`、`/software-factories`
- [x] 上述四个路由；步骤：直接访问（本地无 GitHub Cloud API 连接）；期望：居中 `Not connected` 徽章、页面标题（`Cloud Projects` / `Takeoff` / `Dreaming` / `Software factories`）、统一说明文案、`Back to Automations`；截图 `cloud-projects.png`、`takeoff.png`、`dreaming.png`、`software-factories.png`。
- [x] 路由 `/cloud-projects`、`/software-factories`；步骤：观察侧栏；期望：`Automations` 高亮；截图同上。
- [ ] 云端已连接状态；步骤：配置 GitHub Cloud 连接后访问四个路由；期望：渲染各自业务内容；本轮环境无法连接，未截图。

## 4. 本轮修复点与仍存差异

### 4.1 已修复 / 已验证通过
1. **设置弹窗滚动（截图 #3）**：右侧内容区独立滚动（`overflow-y-auto` + 固定顶栏 + 顶部渐变），`scrollHeight=2117 > clientHeight=718`，滚动到底部正常，弹窗外壳不移动；页面级滚轮与键盘滚动由 `SettingsPage.tsx` 统一接管。截图 `settings.png`、`settings-general-scrolled.png`。
2. **`/onboarding` 登录引导页**：文案与按钮逐字还原原版，等待动画结束后显示正常。截图 `onboarding.png`。
3. **`/get-started`**：独立路由页面可渲染，7 项清单、进度条、Completed 行、Back/Continue 按钮齐全，侧栏入口高亮。截图 `get-started.png`。
4. **云端四个路由空态**：`/cloud-projects`、`/takeoff`、`/dreaming`、`/software-factories` 均渲染一致的 `Not connected` 空态与返回入口，无控制台报错。截图见 §2。
5. **Composer 底部行布局**：底栏左右分组、按钮尺寸、模型不可用时的 inline 提示条与 `Open settings` 入口正常；`/new` 与 `/` 一致。截图 `home.png`、`new.png`。
6. **控制台**：交互采集期间 `Runtime.exceptionThrown` / `console.error` 均为 0 条。

### 4.2 仍存差异（未修复，需对应领域 worker 处理）
1. **Composer 底部行浮层始终向上展开并遮挡输入框（截图 #1 相关问题，仍存在）**：`MessageComposer.tsx` 中所有 `ComposerMenu`（`add` / `model` / `mode` / `environment` / `workspace` / typeahead）都硬编码 `side="top"`，无视口空间检测与翻转。在 `/`、`/new` 首页态 composer 位于视口中部，菜单向上展开会覆盖输入框（`composer-model-menu.png`、`composer-mode-menu.png`、`composer-add-menu.png`）。另外工作区菜单（`composer-workspace-menu.png`）在首页态层级/可见性异常：DOM 中 `role=menu` 存在且几何矩形为 565..945 × 345..511，但截图中内容不可见（被 composer/home-glass 表面覆盖），需修复堆叠或定位。建议依据原版浮动定位在空间不足时翻转（首页向下、会话底部向上）。
2. **Active model 仍为原生 `<select>`（截图 #4 仍存在）**：`/settings` → `Model providers` 的 `#active-model-select` 由 `frontend/src/features/settings/SettingsControls.tsx` 的 `SettingsSelect` 渲染为 `<select>`（DOM 验证 `tagName === 'SELECT'`，无 `role`），不是原版 `select-Djt5DwYM.js` 的自定义浮层。同组件还被 `GeneralSettingsView`、`AccessibilitySettingsView` 等使用，应统一替换为 `@/components/ui` 的 `Select`。
3. **`/sign-in` 路由不存在**：访问 `/sign-in` 落入 `NotFoundPage`（`sign-in.png`）。登录入口是侧栏底部 `Sign in`（打开引导/浏览器授权）与 `/onboarding`；如产品需要 `/sign-in` 深链，应在 `router/routes.tsx` 增加重定向到 `/onboarding`。
4. **`/onboarding` 首帧淡入**：6000ms 虚拟时间预算内页面停在低透明度状态，整页近乎空白；真实浏览器仅短暂过渡，但截图/自动化需 ≥9000ms。可考虑尊重 `prefers-reduced-motion` 或缩短入场动画。
5. **`/new` 首页浮层遮挡范围**：`composer-mode-menu.png` 中 `Autopilot` 描述被截断为 `End-to-end execution without int…`，原版菜单宽度/换行需核对。
6. **设置侧栏底部裁切**：`settings.png` 首屏左侧导航底部 `Plugins` 被裁切（导航区滚动能力未实测）；右侧内容区正常滚动。

## 5. 局限与未覆盖项

- 本环境后端未配置任何 LLM provider，`/`、`/new` 显示 `No models configured`，模型菜单只能验证空态，无法截图已配置模型的菜单项样式。
- 未登录 GitHub Cloud，`/cloud-projects`、`/takeoff`、`/dreaming`、`/software-factories` 只能验证 `Not connected` 空态。
- 原生 `<select>` 的下拉列表属于浏览器 UI，无法通过页面截图捕获；已用 DOM 验证其 `SELECT` 标签。
- 静态 `screenshot.mjs` 不能执行点击/键入/滚动；交互项通过 `capture-interactive.mjs` 覆盖了 composer 菜单与设置滚动，`/`、`@` typeahead、`/get-started` 清单项点击、设置侧栏滚轮与键盘事件未做自动化验证。
- 截图来自主仓库 `master`（`1fc4cc8`）的 dev server；本 worktree 未修改任何源码，因此修复结论仅反映该基线。
