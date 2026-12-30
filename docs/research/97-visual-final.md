# 97 · 第九轮视觉终验（R9-D-04）

> 只读源码的视觉终验：对用户图 1–16 与第九轮需求逐项采集 headless Edge 截图与 DOM 测量，列出实测结果、源码证据、残余差异与未覆盖项。
> 本任务未修改 `frontend/`、`backend/`、`shared/`、`desktop/` 或 `tools/` 下任何文件。

## 1. 验证对象与环境

| 项 | 值 |
|---|---|
| 验证提交 | master `659a9ee`（`git archive master` 快照到临时目录；当时 master 已合并第九轮全部 A/B/C/D 分支，并已合入第十轮 R10-01…R10-07） |
| 中间观察点 | master `27f4735`（第九轮 A/B/C 合并、第十轮未合并）、`8bded98`（R10-02/05/06 已合入）；本报告数字均取 `659a9ee` |
| 采集脚本 | `docs/qa/round9-final/capture-round9-final.mjs`（自启动 mock GitHub / mock LLM / 两个 QA backend / 两个 Vite / headless Edge CDP） |
| 种子 | `docs/qa/round9-final/seed-round9.mjs`（临时目录 `qa.db` / `qa-noaccount.db`，不改仓库数据库） |
| 视口 | 1600×1000（PR 页另测 1180×900） |
| 原始数据 | `docs/qa/round9-final/report.json`，22 张截图同目录 |
| 控制台 | auth / settings / chat / scroll / pulls 五个阶段 `consoleErrors` 均为空 |
| 复验命令 | `QA_COMMIT=659a9ee QA_REPO_ROOT=<checkout> QA_DIR=<tmp> node docs/qa/round9-final/capture-round9-final.mjs <outDir>` |

限制（先说明）：用户图 1–16 的原始截图文件不在本仓库/本机工作区中，本次逐项核对依据 `docs/PLAN.md` 第九轮、`docs/SPEC.md` §7 与 board 任务描述中的图号说明，不是对原图的逐像素比对。真实 Electron 桌面窗口未能交互式启动（见 §5）。

## 2. 逐项结果（图 1–16 / 第九轮需求）

### 2.1 图 1/5 登录页 GitHub 品牌 + 默认设备码（R9-A-04/A-05）

| 检查 | 实测（`659a9ee`，无账号库 `/sign-in`） |
|---|---|
| 品牌壳 | `[data-testid="sign-in-page"]` 与 `[data-testid="auth-shell"]` 同时存在；卡片 `main` 440×325，居中于 (580,338)–(1020,662) |
| 可见 h1 | 唯一 h1 `Sign in to GitHub`，非 sr-only，153×32 @ (653,371) |
| Octocat | `svg[data-testid="auth-octocat-mark"]` 32×32 @ (613,371)，`viewBox="0 0 16 16"` |
| 波浪背景 | `[data-testid="auth-wave-backdrop"]` 1600×1000，6 个子节点含 3 条 SVG 波浪；动画在 `[data-auth-wave-layer]` 子层（`AuthWaveBackdrop.tsx:4,12`） |
| 主 CTA | `[data-testid="sign-in-primary-device"]`，文案 `Sign in with device code`，188×40 @ (613,482)，排在最前（primary） |
| 次要路径 | `details[data-testid="sign-in-more-options"]` 默认折叠，summary `Other sign-in options`；展开后含 `Sign in with GitHub in browser`、`Sign in to GitHub Enterprise Cloud (*.ghe.com)`、`Cloud sign-in`（截图 `signin-more-options.png`） |
| 深色 | `prefers-color-scheme: dark` 下 `html[data-theme-tone="dark"]`，截图 `signin-dark.png`；`body` 背景计算值为透明（底色在根容器上），仅记录 |
| 已登录访问 | 有账号库访问 `/sign-in` 被重定向到 `/` |

源码：`frontend/src/pages/SignInPage.tsx:259,268,295`、`frontend/src/features/auth/AuthBrandShell.tsx:32`、`AuthWaveBackdrop.tsx:4-15`。
截图：`signin-light.png`、`signin-dark.png`、`signin-more-options.png`。

### 2.2 设备码界面（R9-A-04/A-05/A-06）

用 mock GitHub（`GITHUB_WEB_BASE_URL` 指向本地 7990 端口）走真实 RPC：点击主 CTA → 后端 `startDeviceAuthorization` → 返回 `user_code=ABCD-1234`。

- 可见 testid：`account-device-code-view`、`device-code-step-1`、`device-code-card`、`device-code-step-2`、`device-code-step-3`、`device-code-status`、`device-code-copy-status`、`account-device-code-live-region`。
- 三步文本：`Copy code` + 代码卡 `ABCD-1234`（191×54 @ 649,480）、`2 Open GitHub`、`3 Authorize`；步骤矩形 y 452–534 / 550–574 / 590–614。
- 状态行：`Copying code to clipboard…`；截图 `device-code.png`。
- 残余：headless 下剪贴板写入被拒，live region 出现 `Couldn't copy the code automatically`，因此未采集到 `device-code-open`/`device-code-copy-link`（等待/已打开）状态，也未走通「授权完成」；与 R9-A-12 观察一致，属环境限制，授权完成态见 §5 未覆盖项。

### 2.3 图 2 Add model provider 表单对齐（R9-A-07）

设置 → Model providers → Add provider，`[data-testid="model-provider-form"]`：

| 元素 | 矩形 | 值 |
|---|---|---|
| Display name label | (614,389)–(912,409) | 298×20 |
| Display name input | (614,413)–(912,445) | 298×32 |
| Provider Select（`Add model provider`） | (928,413)–(1226,445) | 298×32 |
| top 差 | — | **0 px** |
| height 差 | — | **0 px** |
| 横向间距 | — | **16 px** |
| 供应商描述 | (614,457)–(1226,475) `[data-testid="model-provider-kind-description"]` | 不在 `.grid` 内；距网格底 12 px；与 Select 不重叠 |

网格 class：`grid grid-cols-1 gap-x-4 gap-y-3 @md:grid-cols-2 @md:items-start`（`modelProviders/index.tsx:403,404,433`）。截图 `model-provider-form.png`。

### 2.4 图 9 Refresh catalog 选模型对话框（R9-A-07）

Base URL 填本地 mock `http://127.0.0.1:7991/v1`（`/v1/models` 返回 5 个模型），点击 `Refresh catalog` 后：

| 行为 | 实测 |
|---|---|
| 打开 | `ModelCatalogDialog`（`Dialog title="Browse catalog"`，内容 `[data-testid="model-catalog-dialog"]`） |
| 搜索框 | `[data-testid="model-catalog-search"]`，placeholder `Search models…` |
| 默认全选 | 5 项全部勾选，`[data-testid="model-catalog-count"]` = `5 of 5 selected`；列表 gpt-4.1 / gpt-4.5-preview / gpt-4o / gpt-4o-mini / o3-mini |
| 搜索 `mini` | 列表过滤为 2 项（gpt-4o-mini、o3-mini）；计数仍显示总选中 `5 of 5 selected` |
| 过滤态 Clear all | 2 个可见项取消，计数 `3 of 5 selected`（仍勾选被过滤掉的 3 项） |
| 过滤态 Select all | 2 个可见项重新勾选，计数 `5 of 5 selected` |
| Cancel | 对话框关闭，Models textarea 值仍为 `""`（未改写） |
| 重开 + 无过滤 Clear all | 0/5 选中 |
| 只勾选 gpt-4o-mini + `Add selected models` | 对话框关闭，Models textarea 写回 `gpt-4o-mini` |

截图：`model-catalog-dialog.png`、`model-catalog-filtered.png`、`model-catalog-cleared.png`。
轻微观察：过滤态下「Clear all / Select all」只作用于当前可见项，标签文案写的是 all，可能让用户误以为会清空/全选全部 5 个；无过滤时语义正确。未判为阻塞。

### 2.5 图 6 设置侧栏图标间距与行节奏（R9-A-08）

22 行全部实测：

- 行按钮 class 统一为 `flex h-8 w-full items-center gap-2 rounded-medium px-2 …`，高度全部 **32 px**。
- 图标槽统一 `flex size-4 shrink-0 items-center justify-center …`，图标全部 **16×16**。
- 图标槽到标签间距 **8 px**（`gap-2`）；组内行距 **34 px**（32 + 2 gap），跨组 **40 px**（32 + 8 `mt-2`），仅两处跨组出现在第 14→15、19→20 行。
- 截图 `settings-sidebar.png`。源码 `SettingsSidebar.tsx:127,134`。

### 2.6 图 8 会话底部状态栏：圆环弹层 / 模型菜单（R9-A-09 + R9-B-01 + R10-01）

会话页 `/chats/sess_r9_chat`（seed 4 条消息、provider 4 个模型）：

- `[data-testid="conversation-status-bar"]` 文本 `Idle gpt-4o-mini Interactive`；子 testid：`conversation-status-dot`、`conversation-status-label`、`conversation-status-model-button`、`conversation-status-model`、`conversation-status-mode`、`status-context-ring`。
- 底栏与正文中均无 UUID 片段，无 `/No model` 文本。
- 点圆环：`[data-testid="status-context-popover"]`（role=dialog）(481,892)–(801,956) 320×64，文本 `Context 1% 128K`；弹层 `bottom-full right-0`（`ConversationStatusBar.tsx:189,1071`）。截图 `status-bar-context.png`。种子会话没有 token usage 记录，故 Tokens/缓存命中率行未出现（属 R10-02 范围，由 `docs/qa/round10` 覆盖）。
- 点模型按钮：`[data-testid="conversation-status-model-menu"]` role=menu (603,851)–(827,957)，一级行 `Model gpt-4o-mini` / `Effort Default` / `Context 128K`；点 `Model` 打开 `[data-testid="conversation-status-model-submenu"]` (831,778)–(1119,957) 288×179，含搜索框 placeholder `Search models` 与 4 个 `menuitemradio`（当前项 ✓ gpt-4o-mini）。截图 `status-bar-model-menu.png`、`status-bar-model-submenu.png`。
- 说明：第九轮中该菜单是直接列模型的单层列表（在 `27f4735` 采集到）；`659a9ee` 上已由 R10-01 改为 Model/Effort/Context 结构，第九轮「可切换模型/不显示 UUID/No model」目标仍满足。Effort 的 Low/High/Max 子菜单与 Context 的 128K/200K/1M 子菜单本轮未逐项点击（R10 验收范围，R10-10 已采）。

### 2.7 图 11 对话行保真：唯一复制按钮 / 时间 / 换行空行 / Thought for（R9-B-02）

| 检查 | 实测 |
|---|---|
| 复制按钮 | `Copy assistant message` × **2**（对应 2 条 assistant 文本行，各 1 个）；`Copy user message` × 1；无重复复制按钮 |
| 操作容器 | `[data-testid="assistant-message-actions"]` × 2 |
| 时间 | 3 个时间戳（`3:11`），与 3 条消息行一一对应；assistant 时间与复制按钮同排（复制按钮 right≈598，时间 left=610） |
| Thought | 文本精确 `Thought for 20s`（91×20 @ 598,141）；图标尺寸常量 `CONVERSATION_ICON_SIZE = { thought: 14, tool: 14, action: 14 }`（`conversation/icons.tsx:6-11`） |
| 单换行 | 第 2 条 assistant 行保留 1 个 `<br>` |
| 连续空行 | 3 个空行折叠为段落间距：2 个 `<p>`，0 个空 `<p>` |
| 行数 | `conversation-message-row` × 4（1 user + 1 thought + 2 assistant text） |

### 2.8 图 11 List dir 目录树 + Create +N（R9-B-03 / R9-B-08）

- 分组头：`List dir: workspace root and 3 other tool calls +93`（DiffStat 汇总 +93）。
- 展开分组并展开 `List dir` 工具行：`[data-testid="directory-tree"]`（role=tree）11 个节点，文本顺序 `README.md package.json src app.ts features parser.ts styles app.css assets logo.png tsconfig.json`；矩形 (613,230)–(1287,494) 675×264。源码 `conversation/DirectoryTree.tsx:171,230,234`、`ViewTool.tsx`、`ToolCallRow.tsx:6`。
- Create 卡片：头部 `Create index.html +93`（`WriteFileTool.tsx:638,641` 使用 `DiffStat`），元信息 `Started Dec 31, 2026 · 3:11 AM Duration 1s Lines 93 Output 3.6 KB`，复制控件只有 1 个（`write-copy-button`，aria=`Copy file contents`）。
- 观察：展开后的 Create 卡片内 `Create index.html +93` 出现两次（外层展开行 + 卡片文件头），属重复展示同一统计；截图 `chat-tools-expanded.png`、`chat.png`。

### 2.9 图 13 工具卡片/分组展开收起动画（R9-B-04）

`ToolCallGroup` 展开/收起的实测（`659a9ee`）：

- 关闭时面板未挂载（`mounted=false`）。
- 打开后：裁剪容器 class `grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none`，computed `transition-property: grid-template-rows`、`transition-duration: 0.2s`（样式表中存在含 `grid-template-rows` 的规则：`gridRulePresent=true`）；内层 `min-h-0 overflow-hidden`；chevron 带 `transition-transform duration-150 ease-out motion-reduce:transition-none rotate-90`。
- 在 headless 中 rAF 的 `expand-finish` 只有产生绘制帧后才执行：点击后 40/120/570/970 ms 的脚本轮询期间 inline rows 仍为 `0fr`；触发一帧（`Page.captureScreenshot`）后立即变为 inline `1fr` / computed `2151.69px`（`animationAfterPaint`）。即测量期间的状态是 headless 无帧导致的，不是动画缺失。
- 收起：60 ms 时 `data-collapsible-panel-clip-state="closed"` 仍挂载；400 ms 后已卸载。
- 源码：`toolDisclosureStore.ts:7-12,41-46,52-64`、`ToolCallGroup.tsx:259-262`、`ToolCardShell.tsx:299-302`。

### 2.10 图 12/14/15 输入栏与 @ Library（R9-B-05 / R9-B-06 / R10-05）

会话页 `/chats/sess_r9_chat` 的 `[data-testid="conversation-composer-area"]`：

| 项 | 实测 |
|---|---|
| 输入框 | `<textarea>` aria-label `Steer this session…`；`[data-testid="composer-placeholder"]` 文本 `Steer this session…`（有值时隐藏） |
| @ 按钮 | `[data-testid="composer-mention-button"]` aria-label `Repository file or folder…`，28×28 @ (597,925)，图标 `@` |
| 麦克风 | `[data-testid="composer-voice-button"]` aria-label `Start voice recording`，28×28 @ (1243,925) |
| 发送 | 截图中右侧为黑色圆形向上箭头按钮（composer-library.png / chat.png 可见）；本次脚本按 aria 精确匹配未取到其 aria 文本，仅作视觉确认 |
| 底栏 | chat 面 `showFooter=false`，模型 gpt-4o-mini 与模式 Interactive 位于 ConversationStatusBar |
| 类型 `@`（深链会话） | Library 弹出（role=listbox，含 `Library` 标题与自定义滚动条 `custom-scrollbar-thumb`），但选项 0，文本 `No results found.`（见残余差异） |
| 打开工作区后再进入会话（SPA） | 先访问 `/workspaces/ws_r9_1t`（`openWorkspace` 设置 activeWorkspaceId）再 SPA 跳到 `/chats/sess_r9_chat`，输入 `@`：11 个选项，含文件夹 assets/features/src/styles 与文件 app.css(css)、app.ts(ts)、logo.png(image)、package.json(json)、parser.ts(ts)、README.md(md)、tsconfig.json(json)，每个带 `[data-file-icon-kind]`；菜单 (570,625)–(1306,905) 736×280；截图 `composer-library-workspace.png` |

源码：`composer/MessageComposer.tsx:499,958,1005,1018`、`LibraryMenu.tsx:10,44,275`、`fileTypeIcons.tsx:177,202`、`useMentionItems.ts:95+`。
未覆盖：Background / Artifacts 胶囊仅在 count>0 时渲染，种子会话无后台任务/产物，`chips=[]`，未做视觉核对。

### 2.11 图 7 滚轮不回顶 + 回到最新按钮（R9-B-01）

`/chats/sess_r9_scroll`（60 条消息，scrollHeight 4793 / clientHeight 956）：

- 先置 `scrollTop=0`，连续 6 次 `WheelEvent(deltaY=400)` + `scrollBy(0,400)` → `scrollTop=2400`（未回顶）。
- 产生绘制帧后出现 `button[aria-label="Scroll to bottom"]` 32×32 @ (924,869)–(956,901)；800 ms 后 `scrollTop` 仍为 2400。
- 继续滚动到底：`scrollTop=3837`，距底 0。截图 `chat-scrolled-up.png`。
- 源码：`useConversationScroll.ts:3,19-23,51+`（阈值 48 px）、`ChatDetailPage.tsx:106-107,398`（`onWheel`/`onScroll`/按钮）。
- 限制：本环境 headless Edge 的 CDP `Input.dispatchMouseEvent(mouseWheel)` 多次 30 s 超时，改为页面内派发 `WheelEvent` + `scrollBy` 驱动；真实硬件滚轮未直接演练。旧 master 基线（`70296d9`）在同场景也未复现回顶（基线脚本只跑通一次，roll 到 2400 后稳定），目前证据只能说明合并后行为正确，不能证明旧 bug 的触发条件已被精确复现。

### 2.12 图 16 Pull requests 页签/搜索框/顶部按钮不重叠（R9-C-01）

`/pulls`，mock GitHub `/issues` 返回 5 条 PR（3 open 含 1 draft、1 closed、1 merged）：

- 1600×1000：头部 (280,0)–(1600,48) 含 h1 `Pull requests` + 计数 3 + `Create pull request` (1443,10)–(1584,38)；工具栏行：搜索框 (296,57)–(1377,85) 宽 1081，分段页签 (1385,56)–(1584,86) 宽 199（Open/Closed/Merged/All，Open 选中），搜索与页签间隙 **8 px**；预设胶囊行在其下。三组两两无重叠；页签右缘与 Create 右缘对齐 1584；搜索/页签区顶边 56 ≥ 头部底 48；`pageScrollWidth=1600`。
- 1180×900：搜索 (296,57)–(957,85) 宽 661，页签 (965,56)–(1164,86)，间隙 8 px，Create (1023,10)–(1164,38)，无重叠、无溢出（`pageScrollWidth=1180`）。截图 `pulls.png`、`pulls-1180.png`。
- 点击 `Merged` 页签：`aria-selected=true`，列表变为 1 条（#38），过滤生效。
- 源码：`PullRequestListView.tsx:76,86,99,104,120,156`（header / toolbar / search-form / state-tabs / content 分区，`min-w-48 flex-1 basis-48`）。
- 限制：基线（未合入 R9-C-01 的 master `70296d9`）在 1600 宽下同样未出现重叠（搜索 296–1377、页签 1385–1584），因此「图 16 红圈」在原宽度的具体触发条件未在基线中复现；本报告只证明合并后的实现在 1600 与 1180 宽度下无重叠、无溢出，且 R9-C-01 的 8 项源码契约测试通过（见 §3）。

### 2.13 桌面标题栏双击最大化/还原（R9-C-02，源码 + 测试证据）

无法在无头环境操作真实 Electron 窗口，以下为源码与测试证据：

- `desktop/main.cjs:384` `ipcMain.on('copilot:window-toggle-maximize')`：`isMaximized() ? unmaximize() : maximize()`。
- `desktop/preload.cjs:76-77` `toggleMaximize()` → `ipcRenderer.send('copilot:window-toggle-maximize')`，经 `contextBridge` 暴露 `window.copilotDesktop.toggleMaximize`。
- `desktop/preload.cjs:101-115,125-165` 为 `[data-tauri-drag-region]:not("false")` 注入 `-webkit-app-region: drag`、交互控件 `no-drag`；拖拽区 mousedown 触发 `copilot:window-drag`（`detail>=2` 不触发）。
- `frontend/src/features/window/index.tsx:63-93,565`：`useCustomTitlebarDoubleClick` 捕获 `window dblclick`，要求左键、未 preventDefault、非 macOS、桌面运行时、`html[data-windows-custom-titlebar]`、非滚动条命中、目标位于拖拽区（排除按钮/链接/输入等），随后 `toggleCustomTitlebarMaximize()`（bridge 优先，否则 `getCurrentWindow().toggleMaximize()`）。
- 快照上运行 `npx vitest run tests/r9c-titlebar.test.ts tests/r9c-pr-tabs.test.ts` → 2 个文件、20 个测试全部通过（12 + 8）。

## 3. 残余差异与观察（如实）

1. **深链会话的 @ Library 为空**：直接加载 `/chats/:id` 时 `workspaceStore.activeWorkspaceId` 为 null，`ChatDetailPage` 的 `<MessageComposer>` 未传 `workspaceId`，`useMentionItems` 回退到 `activeWorkspaceId`，因此 `@` 弹出 Library 后显示 `No results found.`（0 项）。只有先进入工作区或在新会话里选过工作区后，Library 才列出文件（已验证 11 项含类型图标）。这是与图 12 预期最直接的残余差异；建议在 ChatDetailPage 传入会话所属 `session.workspaceId`（或 MessageComposer 接受 `sessionWorkspaceId`）。
2. **模型目录对话框过滤态 Clear all/Select all 语义**：过滤时只作用于可见项（`5 of 5 selected` → Clear all → `3 of 5 selected`），标签文案是 all；无过滤时正常（0/5）。计数在过滤态仍显示总选中数。
3. **Create 卡片 +N 重复**：展开后的 Create 卡片中 `Create index.html +93` 在展开行和卡片文件头各出现一次（统计本身正确，复制控件仅 1 个）。
4. **设备码复制失败态**：headless 剪贴板拒绝导致停在 `Copying code to clipboard…` + live region `Couldn't copy the code automatically`，`device-code-open`/`device-code-copy-link` 未采集（环境限制，R9-A-12 同样记录）。
5. **状态栏弹层 Tokens 未出现**：种子会话无 token usage 记录，弹层只显示 `Context 1% 128K`；Tokens/缓存命中率由 R10-02 与 `docs/qa/round10` 覆盖，本报告不下结论。
6. **文档登记**：`docs/INDEX.md` 与 `tools/audit-coverage.mjs` 的 DOMAINS 未登记 `97-visual-final`（INDEX/COVERAGE 由 R9-A-11 / R10-09 独占），如需进入登记表由协调者或后续文档任务补登。

## 4. 未覆盖项

- 用户原始截图 1–16 不在工作区：未做像素级对照，仅按文字化需求/图号描述核对。
- 真实 Electron 桌面窗口交互（Windows 标题栏双击最大化/还原、最大化后还原、按钮不吞点击、滚动条/输入框双击不触发）：只有源码与 `tests/r9c-titlebar.test.ts` 契约证据。
- 真实硬件滚轮（CDP `Input.dispatchMouseEvent` 在 headless Edge 多次超时，改用页面内 `WheelEvent` + `scrollBy`）；旧 master 上 bug 的触发条件未精确复现。
- 设备码授权完成态、过期/重试/错误态；浏览器 OAuth redirect_uri 失败提示的界面（R9-A-12 已覆盖，本次未重复采集）。
- 模型目录对话框的错误分支（Refresh 失败、空目录）；provider 保存后的提示条。
- 输入栏 Background / Artifacts 胶囊、停止态发送按钮、拖拽附件、斜杠菜单。
- 状态栏 Effort（Low/High/Max）与 Context（128K/200K/1M）子菜单逐项选择（R10 范围，见 `docs/qa/round10`）。
- 1180px 以下的 PR 页（620px 由 R9-C-01 worker 自测并记录于 docs/research/96）。
- 亮/暗两套主题下的全部页面（仅登录页做了 dark 截图）。

## 5. 结论

在 master `659a9ee` 上，第九轮图 1–16 对应的主要目标（登录页 GitHub 品牌 + 默认设备码、设备码三步、Add provider 表单对齐 0/0/16px、模型目录对话框全选/搜索/取消/确认写回、设置侧栏 h-8/size-4/gap-2 统一、状态栏圆环弹层与模型菜单且无 UUID/No model、唯一复制按钮/时间/Thought for、目录树与 Create +93、折叠 grid-template-rows 0.2s 动画、@ Library 类型图标、滚轮不回顶与回到最新、PR 页签/搜索/按钮分区不重叠、标题栏双击 IPC 契约）均有源码 + 运行截图/测量或测试证据支持；未发现阻塞性回归。最值得后续处理的残余差异是「深链会话 @ Library 为空」（§3.1）。
