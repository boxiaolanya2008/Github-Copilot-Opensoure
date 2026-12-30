# SPEC v3 — 本次收敛规格（T01–T30）

> 由 planner-1 提交并经 QA 批准；替换旧 v3 规格说明的增量部分。

SPEC v2

§1 OnboardingWaveCanvas 颜色解析修复（T01）
- 问题：frontend/src/features/onboarding/OnboardingWaveCanvas.tsx:34-37 将 'var(--true-color-cyan, #42b8dd)' 等字符串传给 CanvasRenderingContext2D gradient.addColorStop，解析失败抛错。
- 原版依据：OnboardingWaveCanvasImpl--wD22wFS.js 用 themeColorResolver-BoguscR3.js 的 hoverForeground；themeColorResolver 的 u(t,r) 创建隐藏 div#__invertocat_color_probe（position:absolute;width:0;height:0;overflow:hidden;pointerEvents:none，append 到 documentElement），设 probe.style.color=`var(${t}, #8b949e)` 后读 getComputedStyle(probe).color；resolvedCssColor-a8LsK6iP.js 用 1x1 canvas fillStyle + getImageData 校验/解析颜色，失败返回 null。
- 规格（新增 frontend/src/lib/cssColor.ts）：
  1. `extractVarColor(input, fallback): { name: string; fallback: string }`：解析 `var(--name, fallback)` 或裸 `--name`；非 var 输入返回 null。
  2. `createColorProbe(doc?)`: 复用/创建 div#__invertocat_color_probe（样式同原版），返回 `{ read(name, fallback) }`：设置 `probe.style.color = 'var(name, fallback)'`，读取 `getComputedStyle(probe).color`；若结果为空、以 var( 开头或非法则使用 fallback。可选 canvas 1x1 getImageData 校验（类似 resolvedCssColor）。
  3. `resolveColor(input, fallback, probe)`: 若输入不是 var() 且为合法颜色（如 #hex/rgb()）直接返回；否则用探针解析；最终保证返回值匹配 /^rgba?\(/ 或 /^#[0-9a-f]{3,8}$/i，否则返回 fallback 的 hex 归一化值。保证 addColorStop 永不收到 var()。
  4. `resolveThemeColors(probe?)`：返回 `{ cyan, violet, pink, green }`，分别解析 `--true-color-cyan`(fallback #42b8dd)、`--true-color-violet`(#8250df)、`--true-color-pink`(#db61a2)、`--true-color-green`(#3fb950)。
  5. `observeThemeChanges(callback, doc?)`：MutationObserver 监听 document.documentElement 的 attributes（attributeFilter: ['data-theme-source','data-color-mode','data-theme-tone','data-light-theme','data-dark-theme','data-high-contrast','data-color-vision-profile','style','class']），变化时重算并回调；返回 disconnect。
  - OnboardingWaveCanvas 使用 resolveThemeColors + observeThemeChanges：首次绘制前解析，主题变化时用新颜色重绘并取消/保持 rAF；组件卸载时 disconnect 并 cancelAnimationFrame。
- 测试（tests/onboarding-wave.test.ts，归 T01，node 环境，不改 vitest.config.ts/package.json）：注入 fake document/getComputedStyle 的探针测试：① 探针读取返回 'rgb(66, 184, 221)'；② 探针返回空或 'var(...)' 时回退 fallback；③ 裸 hex 透传；④ 主题属性变化触发回调后 resolveThemeColors 输出新 rgb；⑤ 断言输出匹配 /^rgba?\(/ 或 hex，不以 'var(' 开头。不得依赖 window/jsdom 全局。
- 验收：tsc --noEmit 通过；npm test 相关用例通过；源码 grep addColorStop 不含 var(；docs/research/07-auth.md 由 T11 写入，T01 通过 board 转交要点。

§2 CSS 重命名映射（T02 执行，T03/领域 worker 同步引用）
规则：只改文件名与 index.css 的 @import 路径，规则内容与导入顺序不变；新名一律 kebab-case 领域名。
| 原文件 | 新文件 |
|---|---|
| App-qt0aIhk0.part1..8.css | app-base.part1..8.css |
| App-DVxaXLQC.css | app-sidebar.css（已核对内容为 [data-sidebar-row] 圆角与 [data-sidebar-bulk-selection-row] 批量选择规则，语义正确） |
| main-DsiH8pLb.part1..2.css | github-theme.part1..2.css |
| button-group-DiUIKMiU.css | button-group.css |
| katex-B-Q3nfDX.css | katex.css |
| run-CoxA8VCs.css | run.css |
| useWorkspaceRemoteHostPresentation-BkcnZlNn.css | workspace-remote-host.css |
| composer-extras-C8inzfFZ.css | composer-extras.css |
| composer-CoBxeWEg.css | composer.css |
| voiceIntroScript-QKHT4vGL.css | voice-intro.css |
| YearInReviewSnow-Cp-6J0zf.css | year-in-review-snow.css |
| comments-plugin-yirAY_9P.css | comments-plugin.css |
| DiffViewer-B4azO_hV.css | diff-viewer.css |
| StartupPermissionPrompt-t9wv_ozH.css | startup-permission-prompt.css |
| ActivityTicker-DW8PNh-p.css | activity-ticker.css |
| sidebar-section-C-jXQqG8.css | sidebar-section.css |
| MarkdownFileEditor-BzVRpXFy.css | markdown-file-editor.css |
| DiffSurfaceV4-BGsAOV3i.css | diff-surface.css |
| useConversationTaskOpener-Fs_o9AXK.css | conversation-task-opener.css |
| vendor-terminal-DkTCHfhq.css | vendor-terminal.css |
| UniverWorkbookCanvas-CloOBRRW.css | univer-workbook-canvas.css |
| launch-DhkZbs-q.css | launch.css |
（共 30 个 CSS。）
所有权澄清：frontend/src/styles/original/**（含 index.css 与 styles/original/README.md 文件清单）归 T02；frontend/src/styles/README.md 归 T07，T07 据本映射更新其中的文件名清单；两者互不重叠。
- tools/css-verify.mjs 内定义同样 old→new 映射（或读取映射常量），按基线 css-baseline 旧名映射到新名比较；tests/css-verify.test.ts 覆盖 normalize/映射逻辑。
- 引用同步：docs/CSS-REWRITE.md 归 T03；docs/research/*.md、docs/subsystems/*.md、模块 README 中旧 CSS 名由所属领域 worker 替换；禁止修改 github-app-no-soure/。

§3 Get Started 独立界面规格（T04）
- 路由：frontend/src/router/paths.ts 增加 `getStarted: '/get-started'`；frontend/src/router/routes.tsx 增加 `<Route path="get-started" element={<GetStartedPage />} />`（在 `*` 之前，保持现有 shell 布局）。
- 页面：frontend/src/pages/GetStartedPage.tsx 默认导出；组合 frontend/src/features/getStarted/**：
  - 标题区文案逐字取自 bundle HomeView-ChwOEFyF.js：`Get started`（原版 h2 class `text-title-small font-semibold text-default`，id `home-onboarding-checklist-title` 语义保留）。
  - sr-only 可访问标签 `Getting started progress`（原版 HomeView 中 Kr 组件）。
  - 清单项：从 HomeView-ChwOEFyF.js 中 grep `home-onboarding-checklist` 相关字符串逐字抽取，不得自创；done 状态与跳转路由以 bundle 为准（/new、/extensions 等）。
  - 装饰：复用 OnboardingWaveCanvas（资产 URL `/assets/invertocat-wave-DMKmGklN.glb`）；参考 UnifiedProjectOnboarding-BTZKBKnw.js 步骤结构与 onboardingStore-D0c5WrQK.js / onboardingStore-a7oojQu4.js 状态。
  - 入口：页面内返回/继续按钮；T05 在壳层 SidebarFooter 或 SidebarNav 加入 `Get started` 链接到 /get-started（T04 通过 board 发出路径常量与需求）；T06 可在 navConfig 补命令面板入口。
- 文档：T04 新建 docs/research/42-get-started.md（列出 grep 到的全部字符串、出处文件与组件映射）与 docs/subsystems/42-get-started.md（路由、组件、入口、验收）；T30 在 tools/audit-coverage.mjs DOMAINS 中加入 [41,'llm-providers','模型提供商 / LLM'] 与 [42,'get-started','Get Started 独立引导页']，重跑 --write-index 使 docs/INDEX.md 登记 41/42。
- 验收：/get-started 独立可渲染无报错；文案 100% 来自 bundle；typecheck/build 通过；入口可见可达。

§4 领域 ↔ 原版 bundle 文件对照表（同 v1，另补 41/42）
| S | 领域 | 原版 bundle 关键 chunk（assets/） | 重建代码归属 |
|---|---|---|---|
| S01 | 核心壳层 | App-CadoFbyw.js, App-CrNf879D.js, App-DeMj6vd_.js, CloudComputerThumbnail-PfdR9gap.js, action-list-CgTfXmlt.js, sidebarStore-B3Txerv4.js, SecondaryWindowChrome-8ZCdwuAa.js, windowsCustomTitlebar-C7J2bo3x.js | frontend/src/App.tsx, main.tsx, shell/** |
| S02 | 路由/导航/命令面板 | router-CRF5z5Cx.js, AppOutletContextProvider-kUeLIbZE.js, command-palette 相关 chunk | router/index.ts, navConfig.ts, features/navigation/** |
| S03 | CSS/字体/资产 | 全部 30 CSS, index.html, first-paint-theme.* | styles/**, assets/** |
| S04 | WS 协议 | useWebSocketTransport-B_zITPWP.js, ws* chunks | shared/src/{protocol,commands,index}.ts, frontend/src/protocol/**, backend/src/{server,registry}.ts |
| S05 | 状态层 | stores-core-B9-ANKEp.js, 各 store chunk | frontend/src/lib/**, stores/{appStore,uiStore}.ts |
| S06 | 设置 | *SettingsView 系列 chunk | features/settings/**, stores/settingsStore.ts, pages/SettingsPage.tsx, commands/settings.ts |
| S07 | 登录/引导/账户 | Account*, AddAccountDialog, SignIn, UnifiedProjectOnboarding, OnboardingWaveCanvas* | features/auth/**, features/onboarding/**, pages/OnboardingPage.tsx |
| S08 | 会话列表/Grid | ChatsView, ChatSessionShell, ChatPanel, SessionGridView, SessionWindowView | features/chats/**, pages Chats/Grid, commands/sessions.ts |
| S09 | 会话详情/时间线 | Conversation, ConversationLoadingIndicator, ConversationLoadingRow, ChatSessionSlot | features/conversation/**, pages/ChatDetailPage.tsx |
| S10 | Composer/NewSession | composer-DIv7Hazy.js, composer-extras, ChatPanel | features/composer/**, pages/NewSessionPage.tsx |
| S11 | 工作区 | WorkspaceView*, WorkspaceRightDrawer, WorkspaceHoverPreviewCard, workspacePicker 相关 | features/workspaces/**, features/workspacePicker/**, backend/src/workspace/**, pages Workspaces/WorkspaceDetail |
| S12 | 终端/右侧面板 | TerminalPane, TerminalPaneImpl, vendor-terminal, rightPanel 相关 | features/terminal/**, features/rightPanel/** |
| S13 | Git/Diff | DiffSurfaceV4, DiffViewer, DiffStat, DiffHorizontalScrollbar | features/diff/**, commands/git.ts |
| S14 | Pull Requests | PullRequestDetailView, RepositoryWorkItemsRoute | features/pullRequests/**, pages Pulls/PullDetail |
| S15 | Issues/MyWork/Inbox | MyWork*, IssueOverviewContent, inbox 相关 | features/workItems/**, features/myWork/**, shared/domain/{workItems,inbox}.ts, commands/{workItems,inbox}.ts, pages Issues/IssueDetail/MyWork/Inbox |
| S16 | 仓库/代码浏览 | Repository*, RepoPicker/RepoInitDialog/RepoAddFailureDialog, CodeFileEditor | features/repositories/**, pages Repo*/Commits/Code/Group/PreviewRepositories |
| S17 | 文件查看器/编辑器 | CodeFileEditor*, MarkdownFileEditor | features/viewers/** |
| S18 | Spaces 画布 | SpaceView, SpaceWidget*, AppCanvasView, ExtensionCanvas, AppBuiltinCanvasView, CanvasArtwork | features/canvas/** |
| S19 | 工作流/云/软件工厂/Takeoff | WorkflowsView, Workflow*Route*, CloudProjectView, CloudWorkflowRoute, CloudComputerCanvas, Takeoff* | features/workflows/**, features/softwareFactories/**, 对应 pages |
| S20 | 扩展/MCP/技能/连接器 | ExtensionsView-Bttbjh8Y.js, McpSettingsView, McpAppCanvas | features/extensions/**, pages/ExtensionsPage.tsx |
| S21 | 语音/Dispatch | VoiceControlRuntime, VoiceInspectorPanel, VoiceModeSettingsView, DispatchPanel, DispatchVoice | features/voice/**, features/dispatch/** |
| S22 | 通知/toast/弹层 | tooltip-C0RqIly-.js, dialog-CP2EMjCe.js, dialog-backdrop-*.js, context-menu-*.js, NotificationsSettingsView | features/notifications/**, stores/notificationStore.ts |
| S23 | 首页/最近/搜索 | HomeView-ChwOEFyF.js, HomeLayoutPreview, HomePrereleaseNudgeBanner, HomeSectionHeader | features/home/**, features/search/**, pages Home/Recent/Search |
| S24 | 年度回顾/产品更新/诊断/Dashboard | YearInReviewDialog, YearInReviewSnow, ProductUpdateSlides, Diagnostics*, WebViewDiagnostics*, ProcessDiagnostics*, DashboardViewTab, HealthCheck* | features/{yearInReview,productUpdates,diagnostics}/**, pages Health/Dashboard |
| S25 | 浏览器预览与媒体 | BrowserPanel, BrowserTabIcon, browserPreview*, media 相关 | features/browserPreview/**, features/media/** |
| S26 | Markdown/图表 | vendor-markdown, katex, mermaid/vega/chart 相关 | features/markdown/**, features/charts/** |
| S27 | i18n/格式化 | locale/文案 chunk | lib/i18n.ts, i18n/** |
| S28 | 遥测/特性开关/实验 | flags/experiment 相关 | lib/telemetry.ts, stores/featureFlagStore.ts, features/experiments/**, domain/flags.ts |
| S29 | 后端核心 | server/registry/db/seed 语义 | backend/src/{index,db,seed}.ts, commands/app.ts, commands/core*.ts |
| S30 | 后端命令面 | wsInvoke 命令名提取 | shared/src/commands.ts, backend/src/commands/core*.ts |
| S31 | 会话流式引擎 | session_event/session_resumed 等事件 | backend/src/engine/**, backend/src/agent/** |
| S32 | 活动/安全/脉冲 | ActivityTicker-gwpex6Wx.js, SecurityView, RepositoryPulseRoute, insights | features/{activity,security,pulse}/**, pages Activity/Security/Pulse, commands/insights.ts |
| S33 | GitHub 数据层 | GitHub API 相关 chunk | shared/domain/github.ts, backend/src/github/**, commands/github 相关 |
| S34 | 办公/Gist/Invertocat | OfficeCanvas, UniverWorkbookCanvas, GistsCanvas, InvertocatCanvas, invertocat-wave-DMKmGklN.glb | features/{office,gists,invertocat}/**, commands/gists.ts, shared/domain/gists（如存在） |
| S35 | 空间与小组件 | SpaceView-BQC4dodj.js, SpaceContributionsWidget, SpaceWidgetSourceInstallDialog, SpaceWidgetState | features/{spaces,widgets}/**, domain/spaces.ts, commands/spaces.ts, pages/SpacesPage.tsx |
| S36 | 原生桌面仿真 | windowsCustomTitlebar, SecondaryWindowChrome, native 相关 | lib/native.ts, features/window/** |
| S37 | 测试与验证 | — | tests/**, scripts/** |
| S38 | Mock/种子 | — | shared/src/mock/**, backend seed |
| S39 | 文档/审计 | — | tools/audit-coverage.mjs, docs/INDEX.md, docs/COVERAGE.md, CHANGELOG.md, README* |
| S40 | 视觉 QA/基础部件 | button-KaFvIeLA.js, icon-button-CHW5tZGH.js, tooltip-C0RqIly-.js, input-QySnxoao.js, field-CMWXmDG.js, dialog-CP2EMjCe.js, accordion-BKLkmnUX.js, avatar-DOiFi7SU.js, select-Djt5DwYM.js, button-group-C7CH_e9N.js, context-menu-8fv0nRoS.js, counter-label-QAYCnKqq.js | components/ui/**, components/feedback/** |
| S41 | 模型提供商 / LLM | providers/model 相关 chunk | features/modelProviders/**, shared/domain/llm.ts, backend/src/llm/**, commands/providers.ts, docs/subsystems/41-llm-providers.md + 新建 docs/research/41-llm-providers.md |
| S42 | Get Started | HomeView-ChwOEFyF.js, UnifiedProjectOnboarding-BTZKBKnw.js, OnboardingWaveCanvasImpl--wD22wFS.js, onboardingStore* | features/getStarted/**, pages/GetStartedPage.tsx, router/routes.tsx, router/paths.ts, docs research/subsystems 42 |

§5 每个领域 worker 的工作规格（同 v1，补充）
1. grep/rg 定位原版 chunk，逐文件对照 DOM/className/文案/路由/Store/命令名/响应形状并修正；保持 v2 保真硬规则。
2. 更新对应 docs/research/NN 与 docs/subsystems/NN 并确保模块目录 README.md 存在；替换旧 CSS 文件名。
3. 运行针对性 tsc --noEmit（frontend/backend/shared 对应 tsconfig）与相关测试；不越界改他人 files_owned；禁止垃圾注释。
4. 独立分支 feat/<task-id>-<slug>，commit 带 Co-Authored-By: 1t-code <noreply@1t-code.dev>，push，gh issue create + gh pr create（描述结尾附 Generated with 1t-code 链接），PR 正文列 files_owned 与验证命令。
5. 统一验收：npm run typecheck && npm run build && npm test 通过；docs/INDEX.md 登记 01–42 无 missing；必要条件文件齐全且 README 路径与实际目录 frontend/backend/shared 一致。

§6 风险与缓解（同 v1，补充）
- CSS 重命名唯一事实源为 §2 映射表；styles/original/README.md 归 T02、styles/README.md 归 T07。
- router/routes.tsx 仅 T04 可改；T05/T06 需要路由/入口变更通过 board 通知 T04。
- shared/src/commands.ts、shared/src/index.ts 归 T08；领域 worker 新增命令名通过 board 通知 T08 汇总。
- tools/**：css-verify.mjs 归 T03、audit-coverage.mjs 归 T30；package.json/vitest.config.ts 归 T30，T01 测试不修改测试环境配置。
- 新文档 41/42 必须由 T27/T04 创建并在 T30 更新 audit-coverage DOMAINS 后进入 docs/INDEX.md。
- 30 个 worker 不修改 docs/ISSUES.md、docs/PR.md（T30 独占并统一登记）。

§7 第九轮（R9）规格（完整 SPEC 以 orchestrator_plan v1/v2/v3 为准，要点如下）

A 域（S94）：
- 登录页 /sign-in：AuthBrandShell + AuthWaveBackdrop（仅用 --true-color-* 变量）+ OctocatMark；主 CTA 设备码登录（data-testid=sign-in-primary-device），GitHubBrowserLogin/Enterprise/Cloud 收进 details[data-testid=sign-in-more-options]；保留 sign-in-page / github-browser-login / account-device-code-view 既有 testid 与 bundle 文案；AccountDeviceCodeView 三步视觉（Copy code / Open GitHub / Authorize），状态机时序不变。
- 后端：设备码 start/poll 不发送 redirect_uri/client_secret；新增 GITHUB_OAUTH_REDIRECT_URI、GITHUB_OAUTH_CALLBACK_PORT；redirect_uri 错误映射 github_oauth_redirect_uri_invalid 并提示 Use device code instead；保留内置默认 client id/secret。
- 模型提供商：Display name 与 provider Select 同 top/height（≤1px 差、≥12px 间距），描述移出网格；Refresh catalog 打开 ModelCatalogDialog（data-testid=model-catalog-*，搜索 Search models…，默认全选，Select all / Clear all，Add selected models 按原顺序写回，Cancel 不改）；纯函数 catalogSelection.ts。
- 设置侧栏：行 h-8 gap-2、图标槽 size-4 shrink-0、分组 mt-2 first:mt-0。
- 会话状态栏 ConversationStatusBar：props 见 v2 SPEC §5；status-context-ring 点击开 status-context-popover（UsageSummary/useContextUsage），模型按钮菜单 conversation-status-model-menu（onSelectModel / onOpenModelSettings），模式标签，不显示原始 sessionId 与 "/No model"；useComposerModels 新增 resolveModelOption/describeModelLabel 并监听模型事件刷新。

B 域（S95）：
- 滚动：useConversationScroll（computeConversationScrollState/canAutoFollow，阈值 48px），仅 atBottom 自动跟随，sessionId 切换重置一次；ChatDetailPage 用 ConversationStatusBar 替换手写 {sessionId}/{modelLabel} 底栏，并加 selectedModelId 状态/onSelectModel/onOpenModelSettings。
- 对话行：每 assistant 消息仅一个 copy+时间；MarkdownLite 空行归一；Thought for Ns；icons.tsx 尺寸常量 ≥14。
- DirectoryTree：buildDirectoryTree(entries) 支持扁平/路径/嵌套，递归渲染（data-testid=directory-tree/directory-listing，文件夹折叠，18 行 clamp），ViewTool/ToolCallRow 列表结果用目录树；WriteFileTool 头 `Create <basename>` + `+N`。
- 折叠动画：grid transition-[grid-template-rows] duration-200 ease-out + 0fr↔1fr + min-h-0；chevron transition-transform duration-150。
- Mentions/Library：findComposerTrigger 行首/换行后/选区 @ 触发；useMentionItems（只读 listWorkspaceDirectory）；LibraryMenu（Library 标题、16px 文件类型图标、role=option/aria-selected、键盘导航、自定义滚动条）；fileTypeIcons 覆盖 image/json/html/css/js/ts/md/py/rs/go/java/c/cpp/cs/rb/php/sh/yml/toml/xml/sql/txt/csv/lock/env/dat/exe/zip/pdf/folder。
- 输入栏：@ 集成 Library、+ 菜单、Background / Artifacts <count> chips、placeholder 仅空值、Steer this session…、麦克风按钮、黑色圆形发送按钮、ComposerFooter 模型·模式；不改 ComposerContextMenu/useComposerModels/ConversationStatusBar。
- 全部 frontend/src/styles/original/** 禁止修改；新增非原版 class 登记 tests/conversation-css.test.ts KNOWN_MISSING_CLASSES 与 docs/research/56-conversation-css.md。
- i18n：catalog.ts + en/zh-CN 登记本轮文案；docs 95 + DOMAINS 95 + README + CHANGELOG 3.9.0 + tests/r9b-conventions。

C 域（S96）：
- Pull requests 列表页：Open/Closed/Merged/All 分段页签与搜索框/顶部 + 按钮不重叠，按原版布局分区；测试 r9c-pr-tabs。
- 标题栏：Windows custom titlebar 拖拽区双击调用 copilot:window-toggle-maximize（最大化/还原切换）；拖拽区不吞按钮点击；macOS 保持系统默认；测试 r9c-titlebar。
- docs 96-r9c-pr-titlebar（research+subsystems）、DOMAINS 96、ISSUES/PR 登记。

通用：
- 每个 worker 只改自己 files_owned；分支 feat/r9*；commit 结尾 `Co-Authored-By: 1t-code <noreply@1t-code.dev>`；PR 描述结尾 `🤖 Generated with [1t-code](https://github.com/1Titan/1t-code)`；gh issue + PR；完成后 board_post "[done] ... @指挥官"。
- 禁止垃圾注释；禁止改 github-app-no-soure/**；只以 AGENTS.md/CLAUDE.md 为约定。
