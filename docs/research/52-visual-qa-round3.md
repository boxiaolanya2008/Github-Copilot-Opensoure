# 52 — 第三轮视觉 QA 核对清单与截图（R3-18）

本文件是第三轮收敛（R3-18）的视觉 QA 记录：对照用户截图 #6 / #9 / #10 与第三轮需求（登录门禁与 `/sign-in` 独立页、
OAuth 设置页不出现硬编码 Client ID、`/pulls` 标题与图标不重叠、Composer `New session` 菜单可见且可打开工作区选择器、
`Open folder` 调原生文件夹选择器），给出可执行核对清单、基于 master 实测的截图、结论与未覆盖项。
截图、采集脚本与原始 DOM 报告位于 `docs/qa/round3/`。

## 1. 采集环境与方法

- 被测代码：`origin/master` @ `56c35e7`（包含 R3-01..R3-17、R3-19、R3-20 已合并的 PR #142–#163）。
  采集完成后 master 上只有 `9a5ae93`（仅文档与 `tests/login-gate-flow.test.ts`），不影响前端/后端渲染结果。
- dev server：在本 worktree（分支 `feat/r3-18-visual-qa`）启动，避免占用现有 5173/7801：
  - 后端：`PORT=7802 DB_PATH=<tmp>/qa.db GITHUB_OAUTH_CLIENT_ID=qa-placeholder-client-id GITHUB_OAUTH_CLIENT_SECRET=qa-placeholder-secret npx tsx backend/src/index.ts`。
    `qa-placeholder-*` 仅用于验证“界面不显示 Client ID”，不是真实凭据；未配置状态另起一次不带这两个环境变量的后端复测。
  - 前端：`BACKEND_PORT=7802 npx vite --port 5181 --strictPort`（`frontend/` 目录）。
- 截图画布：Edge headless（`--headless=new`），1600×1000，通过 CDP 驱动（`docs/qa/round3/capture-round3.mjs`，Node 24 全局
  `WebSocket`，无新增依赖），日志收集 `Runtime.exceptionThrown` 与 `console.error`。
- 登录态：未登录阶段使用空的 `records/accounts` 表；已登录阶段向临时 DB 写入一条假 GitHub 账户
  （`acct_r3_qa` / `@qa-viewer`，token 为占位符，不能访问 GitHub API），用于渲染 `/settings`、`/pulls`、`/new`。
  因此 `/pulls` 只能验证页头与空态（“Connect your GitHub account”），不能验证带真实 PR 数据的列表项。
- 原生文件夹选择器：QA 注入脚本拦截前端发出的 `pick_local_folder` WebSocket 帧并回放
  `{ path: "C:/Users/31702/AppData/Local/Temp/r3qa", cancelled: false }`，因此不会在桌面弹出真实的 Windows 对话框，
  同时能验证前端确实以该命令调用原生选择器、并在返回路径后把该文件夹作为工作区打开。
- 复现命令（见 §7）。

## 2. 截图清单与实测观察

全部截图位于 `docs/qa/round3/`（1600×1000）；原始测量数据在 `report.json`（已配置 OAuth）与
`report-unconfigured.json`（未配置 OAuth 的第二次采集）。

| 截图 | 路由 / 条件 | 实测观察 | 结论 |
|---|---|---|---|
| `unauth-home-redirect.png` | 未登录访问 `/` | 地址栏最终为 `/sign-in`，裸壳登录页（无侧栏、无设置导航），标题 `Sign in to GitHub` | 通过 |
| `unauth-new-redirect.png` | 未登录访问 `/new` | 地址栏最终为 `/sign-in` | 通过 |
| `unauth-settings-redirect.png` | 未登录访问 `/settings` | 地址栏最终为 `/sign-in`，未挂载设置弹窗 | 通过 |
| `sign-in.png` | 未登录直接访问 `/sign-in` | 独立完整登录页：品牌标题 `GitHub, the fastest way from idea to done. …`，主按钮 `Sign in with GitHub in browser ↗`，说明 `Sign-in opens your default browser. Authorize the app there, then return here to continue.`，下方折叠项 `Other sign-in options`（收起时不渲染设备码/企业/云同步表单）；DOM 中无侧栏 `<aside>`、无 Settings 导航、`client id` 匹配 0 条、无输入框 | 通过 |
| `onboarding-unauth.png` | 未登录访问 `/onboarding`（等待 9000ms） | 仍可访问（门禁例外），显示品牌文案、`Sign in with GitHub in browser`、`Other sign-in options` 折叠区（设备码/企业主机/云同步） | 通过 |
| `sign-in-signed-in-redirect.png` | 已登录访问 `/sign-in` | 自动回到 `/`（首页），侧栏完整（New / My Copilot / Pull requests / … / `@qa-viewer`） | 通过 |
| `settings-github-oauth.png` | 已登录 `/settings` → 左侧 `GitHub` | 状态卡显示 `Configured by the app`、`Client ID: configured · Client secret: configured`、`Refresh`；下方 `▸ Use a custom GitHub OAuth App` 默认折叠；`qa-placeholder-client-id` 未出现在页面文本与任何输入值中；页面输入框仅 `GitHub host = github.com` 与空的 password（PAT） | 通过（对应截图 #6） |
| `settings-github-oauth-override.png` | 同上，展开 `Use a custom GitHub OAuth App` | 两个自定义输入均为空（client ID 为 text、空 placeholder `Your GitHub OAuth App client ID`；secret 为 password、空值），无预填值 | 通过 |
| `settings-github-oauth-unconfigured.png` | 后端不带 `GITHUB_OAUTH_CLIENT_ID/SECRET` 重启后的第二次采集 | 状态卡显示 `Not configured`、`Client ID: not set · Client secret: not set`；占位符 marker 同样不出现在文本/输入值中 | 通过（附加状态） |
| `pulls.png` | 已登录 `/pulls` | 顶栏 `Pull requests 0` + 右侧 `+ Create pull request`；标题 `h1` 矩形 `(296,9)–(412,39)`，顶栏内唯一 `<svg>` 为按钮内加号 `(1452,17)–(1466,31)`，与标题矩形交集为空（`overlaps=[]`）；标题左侧无任何图标/绝对定位元素叠字；下方搜索框、状态页签、快捷筛选与 `Connect your GitHub account` 空态正常 | 通过（对应截图 #9 的重叠问题） |
| `new-session-menu.png` | 已登录 `/new`，点击底栏 `New session`（`aria-label="Workspace: New session"`） | 弹出可见的工作区选择浮层：矩形 `(565,319)–(945,511)`（380×192），`backgroundColor=rgb(255,255,255)`、`opacity=1`、`visibility=visible`、`zIndex=80`，中心点 `elementFromPoint` 命中的元素位于菜单内（`topmostAtCenterInsideMenu=true`）；内容 `Where to work` / `No sessions yet` / `Open folder` / `Browse folders` / `GitHub repositories`。修复前该菜单被 composer footer 的 `overflow-hidden` 裁剪，只剩阴影（即截图 #10 现象） | 通过（对应截图 #10） |
| `open-folder-picked.png` | 上一步点击菜单项 `Open folder`（原生选择器响应被替换为 `C:/Users/31702/AppData/Local/Temp/r3qa`） | 拦截到一帧 `{ type: "pick_local_folder", title: "Select a folder", initialPath: null }`；随后该目录作为工作区打开：侧栏 Projects 出现 `r3qa`，composer 工作区触发器变为 `Workspace: r3qa`，菜单已关闭；无控制台报错 | 通过 |

两次采集（配置 / 未配置 OAuth）的所有步骤 `console.error` / `Runtime.exceptionThrown` 均为 0 条。

## 3. 可执行 QA 核对清单

每项含：路由 / 操作步骤 / 期望 / 截图路径（相对 `docs/qa/round3/`）。`[x]` 本轮实测通过；`[ ]` 未通过或未覆盖。

### 3.1 登录门禁与 `/sign-in` 独立页
- [x] 未登录访问 `/`；期望：地址栏自动跳转到 `/sign-in`；截图 `unauth-home-redirect.png`。
- [x] 未登录访问 `/new`；期望：自动跳转到 `/sign-in`；截图 `unauth-new-redirect.png`。
- [x] 未登录访问 `/settings`；期望：自动跳转到 `/sign-in`，不渲染设置弹窗；截图 `unauth-settings-redirect.png`。
- [x] 未登录直接访问 `/sign-in`；期望：独立裸页（无侧栏/设置导航），文案与原版一致，主 CTA 为浏览器 GitHub OAuth，次要登录项折叠在 `Other sign-in options`，不出现任何 Client ID；截图 `sign-in.png`。
- [x] 已登录访问 `/sign-in`；期望：自动回到 `/`（或来源路径）；截图 `sign-in-signed-in-redirect.png`。
- [x] 未登录访问 `/onboarding`；期望：仍可访问；截图 `onboarding-unauth.png`。
- [ ] 在 `/sign-in` 点击 `Sign in with GitHub in browser` 并完成真实 GitHub 授权；未在 headless 中点击（会打开系统默认浏览器走真实 OAuth），OAuth 链路由 `scripts/smoke-github-oauth.mjs` 与 `tests/github-oauth-flow.test.ts` 覆盖。

### 3.2 OAuth 设置页（不出现硬编码 Client ID）
- [x] 已登录 `/settings` → `GitHub`；期望：显示只读状态 `Configured by the app`（或 `Not configured`），不显示任何具体 Client ID/Secret；`qa-placeholder-client-id` 不在页面文本与输入值中；截图 `settings-github-oauth.png`、`settings-github-oauth-unconfigured.png`。
- [x] 展开 `Use a custom GitHub OAuth App`；期望：两个输入默认为空，client secret 为 password 类型；截图 `settings-github-oauth-override.png`。
- [ ] 在设置中保存历史遗留的 `github.oauthClientId` 后刷新；期望：提示该值已被应用配置取代并可清除（逻辑在 `GitHubSettingsView.tsx`，本轮未在 UI 中实际写入旧值验证）。

### 3.3 `/pulls` 标题与图标不重叠
- [x] 已登录访问 `/pulls`；期望：`Pull requests` 标题与左侧无图标重叠，图标仅在右侧 `Create pull request` 按钮内；截图 `pulls.png`。
- [ ] 带真实 PR 数据时（多个 PR、数量徽标非 0、侧栏折叠）复测标题与徽标间距；假账户无 GitHub token，无法拉取 PR。

### 3.4 Composer `New session` 菜单与工作区选择
- [x] `/new` 点击底栏 `New session`；期望：弹出可见、不透明、可点击的工作区选择浮层；截图 `new-session-menu.png`。
- [x] 菜单中点击 `Open folder`；期望：调用原生文件夹选择器命令，成功后关闭菜单并把所选目录作为工作区打开；截图 `open-folder-picked.png`（命令帧见 `report.json` 的 `checks.auth.openFolder.pickCalls`）。
- [ ] 点击 `Browse folders` / `GitHub repositories` 的目录浏览与仓库克隆分支；本轮未截图（沿用 R3-10 实现与单测）。
- [ ] `WorkspacePickerDialog`（`role="dialog"` 模态）路径：实际 `/new` 的 `New session` 触发器渲染的是 `WorkspacePicker` 弹层，点击 `Open folder` 直接调原生选择器，没有出现模态对话框；`WorkspacePickerDialog` 仅接在 `MessageComposer` 内置 fallback 工作区触发器上（`workspacePicker` prop 存在时不渲染）。详见 §6-1。

### 3.5 `Open folder` 调用原生选择器
- [x] 工作区选择浮层点击 `Open folder`；期望：前端发出 `pick_local_folder`（`title="Select a folder"`）；截图/证据 `open-folder-picked.png`、`report.json`。
- [x] 原生选择器返回文件夹路径；期望：该路径作为工作区打开并显示在侧栏 Projects 与 composer 工作区触发器；截图 `open-folder-picked.png`。
- [x] 取消（`cancelled: true`）与失败回退；由 `useFolderPicker` 实现与 `tests/workspace-picker.test.ts` 覆盖，本轮未做 UI 截图。
- [ ] 真实 Windows `FolderBrowserDialog` 弹窗外观；为避免在桌面弹出阻塞对话框，本轮用 WebSocket 帧拦截替代，未截取真实系统对话框（后端命令/参数由 `backend/test/folder-picker.test.ts` 覆盖）。

## 4. 与用户截图 #6 / #9 / #10 的对照结论

### 4.1 截图 #6 — 设置页 OAuth 输入框显示硬编码 Client ID
- 结论：**已修复（master `56c35e7` 实测通过）**。
- 现状：`Settings → GitHub` 不再把 `github.oauthClientId` 渲染成输入内容，而是调用 `github_oauth_config` 展示只读状态
  （`Configured by the app` / `Not configured`，只显示 `Client ID: configured/not set`，不返回值）。
  只有用户主动展开 `Use a custom GitHub OAuth App` 才会出现空白输入框。以占位环境变量
  `GITHUB_OAUTH_CLIENT_ID=qa-placeholder-client-id` 启动后端后，该值在页面文本与所有输入值中均未出现。
- 证据：`settings-github-oauth.png`、`settings-github-oauth-override.png`、`settings-github-oauth-unconfigured.png`。

### 4.2 截图 #9 — `Pull requests` 标题与左侧图标重叠
- 结论：**已修复（master `56c35e7` 实测通过）**。
- 根因对照：原顶栏使用固定 `px-4`，而侧栏/自定义标题栏下的头部需要预留 `--content-leading-inset`，左侧 leading 控件与
  标题文字重叠。修复后（R3-12）`PullRequestListView` 顶栏使用 `data-content-leading-inset` +
  `pl-[max(var(--content-leading-inset),16px)]`，标题与数量徽标可换行排列。
- 实测：标题矩形 `(296,9)–(412,39)`；顶栏内唯一图标是右侧 `Create pull request` 的加号 `(1452,17)–(1466,31)`，
  与标题矩形交集为空，截图中 `Pull requests 0` 清晰无叠字。证据：`pulls.png`、`report.json` 的 `checks.auth.pulls`。

### 4.3 截图 #10 — 点击 `New session` 只出现黑色阴影，菜单不可见
- 结论：**已修复（master `56c35e7` 实测通过）**。
- 根因对照：`MessageComposer` footer 包裹层原先带 `overflow-hidden`，裁掉了向上展开的工作区菜单，只剩盒阴影；同时
  `ComposerMenu` 的 portal 容器依赖可能未生效的自定义 utility 背景。R3-11 将 footer 改为 `overflow-visible`，并给
  `ComposerMenu` 增加内联背景/边框/圆角/阴影/最小宽度/最大高度/`overflowY` 兜底（`zIndex: 80`）。
- 实测：点击 `New session` 后浮层 `Where to work` 可见（白底、不透明，尺寸 380×192，位于 `(565,319)–(945,511)`，
  中心点最上层元素在菜单内），含 `Open folder` / `Browse folders` / `GitHub repositories`；点击 `Open folder` 发出
  `pick_local_folder` 并打开工作区 `r3qa`。证据：`new-session-menu.png`、`open-folder-picked.png`。

## 5. QA 过程中发现并已闭环的问题

- **未登录访问 `/`、`/new`、`/settings` 不跳转（集成中间态）**：首次采集（合并 R3-01..09、12、14、19、20 后）发现
  `AppShell.tsx` 在 `!isAuthenticated` 时返回 `ShellFrame + AccountGate` 而不渲染 `children`，导致 `routes.tsx` 的
  `RequireAuth`（`Navigate → /sign-in`）永不执行，地址栏停留在原路径并显示壳内门禁卡片，与“未登录直接访问 / 自动跳转”不符。
  已在 board 报告，R3-04 提交修复（`fix/r3-04-auth-gate-redirect`，PR #163：删除 `AccountGate` 与 `isLoadingAuth` 短路，
  `/settings` 浮层未登录直接跳转），合并后复测通过：`/`、`/new`、`/settings` 未登录均落在 `/sign-in`。上述截图均为修复后结果。
- 其余场景未发现失败项；两次全流程采集的控制台错误均为 0 条。

## 6. 仍存差异与未覆盖项

1. **`New session` 打开的是工作区选择浮层，而不是模态对话框**：需求文字为“点击菜单可见且能打开工作区弹窗”。实测 `/new`
   的 `New session` 渲染的是 `WorkspacePicker` 弹层（`Where to work` 面板），点击 `Open folder` 直接调原生选择器，没有出现
   `role="dialog"` 的 `WorkspacePickerDialog`；该对话框只在 `MessageComposer` 的 fallback 工作区触发器（无 `workspacePicker`
   prop 且动态加载到 `WorkspacePickerDialog` 时）才会打开。若“工作区弹窗”特指模态 `WorkspacePickerDialog`，此点仍需接线。
2. **真实原生文件夹对话框未截图**：headless QA 用 `pick_local_folder` 帧拦截验证调用与回写，未触发真实
   `FolderBrowserDialog`（会阻塞桌面并弹出系统窗口）；后端 PowerShell 参数、取消、错误分支由 `backend/test/folder-picker.test.ts` 覆盖。
3. **真实 GitHub 数据未覆盖**：假账户无有效 token，`/pulls` 只能验证页头与“Connect your GitHub account”空态，无法验证多 PR
   条目、非零数量徽标、会话列表与真实登录成功后的跳转；`Sign in with GitHub in browser` 的真实 OAuth 授权未在 UI 中点按。
4. **`/sign-in` 浏览器登录错误态**：未配置 OAuth 时点击主 CTA 的 `github_oauth_not_configured` 提示未在 UI 中触发（未点按会打开外部浏览器）。
5. **设置页旧 client ID 迁移提示**：写入旧 `github.oauthClientId` 后的“可清除”提示未在 UI 中实测。
6. **侧栏折叠态下的 `/pulls` 顶栏**：仅在展开侧栏下截图，未覆盖折叠侧栏（`--content-leading-inset` 变为 52px）时的标题位置。

## 7. 复现命令

```bash
# 1) 临时后端（不触碰主仓库 .env / app.db；占位 Client ID 仅用于验证“不显示”）
PORT=7802 DB_PATH=<tmp>/qa.db GITHUB_OAUTH_CLIENT_ID=qa-placeholder-client-id \
  GITHUB_OAUTH_CLIENT_SECRET=qa-placeholder-secret npx tsx backend/src/index.ts

# 2) 前端 dev server（避开 5173/7801）
cd frontend && BACKEND_PORT=7802 npx vite --port 5181 --strictPort

# 3) 全流程采集（未登录 -> 写入假账户 -> 已登录）
node docs/qa/round3/capture-round3.mjs http://localhost:5181 docs/qa/round3 \
  --db=<tmp>/qa.db --marker=qa-placeholder-client-id --qa-folder=<qaFolder> --phase=all

# 4) 未配置 OAuth 状态（不带 GITHUB_OAUTH_* 重启后端后）
node docs/qa/round3/capture-round3.mjs http://localhost:5181 <tmp>/unconf \
  --db=<tmp>/qa.db --marker=qa-placeholder-client-id --qa-folder=<qaFolder> --phase=auth
```

`<tmp>` 必须是 Node 可写的真实 Windows 路径（如 `C:/Users/<user>/AppData/Local/Temp/r3qa`）；`--qa-folder` 是原生选择器
被拦截后返回的文件夹路径，采集时会成为工作区。
