# 94 — 第九轮 A 域视觉 QA（登录/设备码、模型提供商表单与目录对话框、设置侧栏、会话状态栏）

任务：R9-A-12（docs/qa/round9-auth/**、docs/research/94-visual-qa.md、docs/subsystems/94-visual-qa.md）。
范围：只读源码 + 截图/DOM 实测，不修改 `frontend/`、`backend/`、`shared/`。
本文件所有“实测”均来自 `docs/qa/round9-auth/report.json` 与 `docs/qa/round9-auth/*.png`；未采集/未覆盖项在 §6 明确列出。

## 1. 采集环境与代码基线

| 项 | 值 |
|---|---|
| Worktree 分支 | `feat/r9a-12-visual-qa`（证据脚本与截图所在分支） |
| 采集运行仓 | 主仓 `D:/31702/github-copilot-opensoure`（含 node_modules、由协调者合入各 worker PR 的 master） |
| app 阶段基线 | master 已含 R9-A 合并：#373 A-07、#385 A-06、#393 A-08、#388 A-09、#401 A-10、#417 A-04、#413 A-05、#418 B-01（状态栏挂载）；另有 #371 A-11、#410 A-03 等 |
| signin 最终重采基线 | master `42286d3`（进一步合入 #424 A-05 auth-shell、#425 A-04 login-ui 修订，页面含 `auth-shell` / `auth-wave-backdrop` / `auth-octocat-mark`） |
| 浏览器 | Edge headless（CDP，`--headless=new`），1600×1000，deviceScaleFactor 1 |
| 前端 | Vite dev server `http://localhost:5458`（`BACKEND_PORT=7926`） |
| 后端 | QA 后端 `7926`，临时 SQLite `C:/Users/31702/AppData/Local/Temp/r9auth-{fresh,app}/qa.db`；占位 OAuth env；`GITHUB_WEB_BASE_URL`/`GITHUB_API_BASE_URL` 指向本地 `scripts/dev-github-fake.mjs`（4690） |
| 模型端点 | 采集脚本内置临时 HTTP 服务 `127.0.0.1:7936`，`GET /v1/models` 返回 `claude-sonnet-4-5, gpt-4o, gpt-4o-mini, o3-mini, text-embedding-3-small`（不访问真实 OpenAI） |
| 种子数据 | `seed-round9-auth.mjs`：工作区 `1t-code`（README.md、src/app.ts）、会话 `sess_r9_status`（2 条消息，model `claude-sonnet-4.5`）；`--fresh` 模式不含账号（登录页零账号态），默认模式含 `acct_r9_qa`（设置/会话可访问） |
| 采集脚本 | `docs/qa/round9-auth/capture-round9-auth.mjs`（`signin` / `app` 两阶段，report.json 合并写入） |
| 控制台错误 | signin 0 条、app-form 0 条、app-status 0 条（`report.json.consoleErrors`） |

## 2. SPEC §7 A 域期望（对照来源）

| 检查项 | SPEC/PLAN 期望 |
|---|---|
| 登录页 `/sign-in` | 默认设备码主 CTA `sign-in-primary-device`；`sign-in-more-options` 收起浏览器 OAuth/企业/云端；保留旧 testid `sign-in-page`、`github-browser-login`、`account-device-code-view`；GitHub 品牌元素（AuthBrandShell/AuthWaveBackdrop/OctocatMark） |
| 设备码 | `AccountDeviceCodeView` 三步视觉（Copy code / Open GitHub / Authorize），状态机时序不变 |
| 模型提供商表单 | Display name 与 provider Select 同 top/height（≤1px 差、≥12px 横向间距），描述移出网格 |
| Refresh catalog 对话框 | `model-catalog-*`，搜索 `Search models…`，默认全选，Select all / Clear all，`Add selected models` 按原顺序写回，Cancel 不改 |
| 设置侧栏 | 行 `h-8`、`gap-2`、图标槽 `size-4 shrink-0`、分组 `mt-2 first:mt-0` |
| 会话状态栏 | `ConversationStatusBar` 圆环 `status-context-ring` → `status-context-popover`；模型按钮 → `conversation-status-model-menu`；不显示原始 sessionId 与 `/No model`；R9-B-01 在 ChatDetailPage 挂载 |

## 3. 实测结果（`docs/qa/round9-auth/report.json`）

### QA-1 登录页浅色/深色与品牌元素

- 步骤：零账号后端（fresh DB）打开 `/sign-in`，`Emulation.setEmulatedMedia` 切 `prefers-color-scheme` light → dark。
- 截图：`signin-light.png`、`signin-dark.png`。
- 结果：**通过**。
  - 卡片 `auth-shell` 440×324.5，rect (580,337.8)–(1020,662.3)，水平/垂直居中；`auth-wave-backdrop` 可见（浅色紫/青/绿波浪 + 左上蓝色光晕，深色对应暗色波浪）。
  - 主 CTA：`sign-in-primary-device` 文本 `Sign in with device code`（188×40），位于卡片首位；`sign-in-more-options` 为 `<details>` 且 `open=false`；`github-browser-login`、`sign-in-enterprise`、`cloud-browser-login` 均在 more-options 内存在。
  - GitHub 元素：`auth-octocat-mark` 存在（卡片标题左侧 Octocat SVG），`svgCount=5`。
  - 主题：light `data-theme-tone=light`、root bg `rgb(255,255,255)`、card bg `rgb(255,255,255)`；dark `data-theme-tone=dark`、root bg `rgb(16,17,18)`、card bg `rgb(25,26,28)`。
  - testid 清单：`auth-wave-backdrop, auth-shell, auth-octocat-mark, sign-in-primary-device, sign-in-more-options, github-browser-login, sign-in-enterprise, cloud-browser-login`（`sign-in-page` 为根节点 testid，未在 root 子元素清单内）。

### QA-2 设备码态与三步视觉

- 步骤：点击 `sign-in-primary-device`；后端经 fake GitHub `POST /login/device/code` 取码；等待状态机（>2.2s）。
- 截图：`device-code.png`。
- 结果：**通过（授权完成态未采集，见 §6）**。
  - `deviceClick=primary-device`，`account-device-code-view` 出现，testid：`sign-in-device-region, account-device-code-view, account-device-code-live-region, device-code-step-1/2/3, device-code-card, device-code-status, device-code-copy-status`。
  - 步骤视觉：1 Copy code（对勾）、2 Open GitHub（当前进行中，蓝圈）、3 Authorize；代码卡 `E5DF-1B58`（mono，带复制按钮）；`error=null`。
  - 状态行：`Couldn't copy the code automatically` + `Opening GitHub.com in your browser…`（headless Edge 拒绝剪贴板写入，故自动复制失败提示出现——环境限制，非实现缺陷）。
  - 未见 `sign-in-primary-device` 以外的 GitHubBrowserLogin 入口占主要位置；登录页主 CTA 确为设备码。

### QA-3 Add model provider 表单对齐

- 步骤：`/settings` → Model providers → Add provider。
- 截图：`model-provider-form.png`。
- 结果：**通过**。
  - Display name 输入 `model-provider-name-input`：rect (614,311)–(912,343)，298×32；provider Select 触发 `#model-provider-kind[role=combobox]`：rect (928,311)–(1226,343)，298×32。
  - `topDiff = 0px`、`heightDiff = 0px`、`horizontalGap = 16px`（SPEC：≤1px / ≥12px）。
  - 标签：Display name 与 Add model provider 标签 rect 均 top 287、高 20；描述文本 `Hosted models over the Chat Completions API.` 在网格下方整行 (614,355)–(1226,373)，`inGrid=false`（`model-provider-kind-description`）。

### QA-4 Refresh catalog 对话框交互

- 步骤：表单填 Display name `QA Provider`、Base URL `http://127.0.0.1:7936/v1` → Refresh catalog（后端 `listProviderModels` 请求本地假端点，5 个模型按字典序）。
- 截图：`model-catalog-dialog.png`（默认全选）、`model-catalog-cleared.png`（Clear all）、`model-catalog-search.png`（搜索 `gpt`）。
- 结果：**通过**。
  - 默认：`5 of 5 selected`，5 项 `claude-sonnet-4-5, gpt-4o, gpt-4o-mini, o3-mini, text-embedding-3-small` 全部勾选；Select all 禁用、Clear all 可用；搜索占位 `Search models…`。
  - Clear all：`0 of 5 selected`，Clear all 禁用、Select all 可用。
  - 搜索 `gpt`：列表过滤为 `gpt-4o, gpt-4o-mini`，计数仍 `0 of 5 selected`。
  - 过滤态 Select all：`2 of 5 selected`，仅过滤可见两项勾选。
  - 清空搜索：5 项可见，已选 2 项保持。
  - 确认（`Add selected models`）：对话框关闭，Models textarea 写回 `gpt-4o\ngpt-4o-mini`（按目录顺序）。
  - 再次打开：恢复默认 `5 of 5 selected`；Cancel 后对话框关闭，textarea 仍为 `gpt-4o\ngpt-4o-mini`（不改写）。
  - 保存（Add provider）：表单关闭，provider 列表出现 `QA Provider OpenAI http://127.0.0.1:7936/v1 2 models …`。

### QA-5 设置侧栏图标/标签坐标与行节奏

- 步骤：`/settings`（General 激活）。
- 截图：`settings-sidebar.png`。
- 结果：**通过**。
  - 侧栏 `nav[aria-label="Settings"]` rect (341,121)–(581,879)，宽 240；`role=option` 行共 22 条（report 明细记录前 20 条，聚合统计覆盖全部 22 条）。
  - 行高：全部 32px（`h-8`）；图标：全部 16px（`size-4` 槽内）；图标右缘 → 标签左缘间距：全部 8px（`gap-2`）。
  - 行间距：组内相邻行 2px（`ul` 的 `space-y-0.5`），跨组 8px（`li` `mt-2 first:mt-0`）。首行 `General` 按钮 rect (349,230.5)–(572,262.5)，图标 (357,238.5)–(373,254.5)，标签左 381。
  - 行 label 顺序：General, Notifications, Accounts, GitHub, Managed settings, Sessions, Themes, Accessibility, Voice dictation, Computer Use, Network, Companion devices, Model providers, Cloud Projects, Experimental, ExP & settings, Environments, Agency, Debug tools, MCP servers（前 20 条）。

### QA-6 会话状态栏圆环弹层与模型切换菜单

- 步骤：用 app 种子库打开 `/chats/sess_r9_status`（seed 账号 + 保存 `QA Provider` 后 2 个模型）。
- 截图：`status-bar-context.png`、`status-bar-model-menu.png`、`status-bar-model-selected.png`。
- 结果：**通过（R9-B-01 已挂载）**。
  - 状态栏 `conversation-status-bar` 挂载，rect (560,964)–(1316,992)；文本 `Idle gpt-4o Interactive`；不含原始 sessionId（`showsRawSessionId=false`），不含 `/No model`（`showsNoModelLiteral=false`）。
  - 圆环 `status-context-ring` 28×28 (745.1,964)–(773.1,992)；点击打开 `status-context-popover`，rect (745.1,890.3)–(1065.1,956) 320×65.7，文本 `Context 0% 200K`（种子消息短，用量 0%）。
  - 模型按钮 `conversation-status-model-button` 点击打开 `conversation-status-model-menu`（150.3×66），两项 `role=menuitemradio`：`✓ gpt-4o QA Provider`（aria-checked=true）、`gpt-4o-mini QA Provider`。
  - 选择 `gpt-4o-mini`：状态栏模型标签 `gpt-4o` → `gpt-4o-mini`，菜单关闭。
  - 空态菜单（无模型提供商时）在未入最终 report 的早期试采中显示 `No models configured` + `Open Settings → Model providers`（testid `conversation-status-open-model-settings`），最终采集的 app DB 已保存 1 个提供商，故 report 记录为有模型态。

## 4. 观察到的残余差异

1. **模型提供商已保存后对话页仍显示提示条**：最终 `status-bar-*.png` 中，状态栏与模型菜单已加载 `QA Provider` 的 2 个模型，但 composer 上方仍显示 `No model provider configured. Add an API key in Settings → Model providers.` 提示条（`chat-no-provider-notice`）。状态栏模型数据来源与提示条判定来源不一致，需后续核对（本次只读 QA，未改源码）。
2. **设备码自动复制在 headless 环境失败**：显示 `Couldn't copy the code automatically`（浏览器剪贴板权限），非代码缺陷；真实桌面端未在本轮验证。
3. **Refresh catalog 成功提示**：确认写回后 `formInfo` 未在 `model-provider-form` 的 `<p>` 中匹配到 `Fetched N models.`（report `afterConfirm.formInfo` 仅匹配到描述段落）；提示是否渲染为 InlineBanner 未进一步定位。

## 5. 证据清单

- 截图与 report 位于 `docs/qa/round9-auth/`（详见该目录 `README.md`）。
- `report.json` 合并了 app 与 signin 两阶段，`consoleErrors` 为空数组：`app-form`、`app-status`、`signin`。

## 6. 未覆盖/未采集项（如实标注）

| 项 | 原因 |
|---|---|
| 设备码授权完成/成功跳转（轮询拿到 token → `Authorization complete`） | 未在浏览器内执行 fake GitHub `/login/device/approve` 流程；该链路由 R9-A-06 后端测试 `tests/r9a-oauth.test.ts` 覆盖 |
| `Other sign-in options` 展开后的浏览器登录/企业/云端登录视觉与 `redirect_uri` 失败提示 | 仅核对折叠态与 testid 存在性；失败提示走单测/后端，未做截图 |
| R9-A-05 “Continue as @account” 主流程态（有账号时的登录页） | fresh DB 为零账号态；有账号首页由 app 阶段（settings/chat）覆盖，登录页有账号态未单独截图 |
| Refresh catalog 网络失败/错误分支 | 采集仅走本地成功端点；失败提示未采集 |
| 模型目录条目的手动取消勾选单项 | 交互路径已在 Clear all / Select all / 搜索 / 确认 / Cancel 覆盖，单项点击未单独断言 |
| 真实桌面端（Electron）设备码跳转/剪贴板行为 | 仅 Edge headless Web 端采集 |
| R9-B 其它项（对话行、输入栏、目录树、折叠动画等） | 非本任务范围；B-01 状态栏挂载已由 QA-6 覆盖 |
| report 侧栏明细仅前 20 行 | 脚本 `items.slice(0, 20)`；聚合值（行高/图标/间距/行距）基于全部 22 行 |
