# Issues Log

Tracked reconstruction issues. When GitHub access (`gh`) is unavailable, entries record local commit hashes and
stay in `open` status until pushed.

## Format

- `#`: GitHub issue number (`gh issue create`), or `local:<commit>` when `gh` is unavailable.
- `Status`: `open` | `fixed` | `closed`.
- `Priority`: `P0` | `P1` | `P2` | `P3`.
- `Created`: `YYYY-MM-DD` (absolute date).
- `Notes`: scope, files touched, fix/verification summary and PR link.
- One row per issue; append new rows at the bottom, keep the header table intact.

| # | Title | Status | Priority | Created | Notes |
|---|---|---|---|---|---|
| #1 | T02: 将 30 个哈希 CSS 重命名为可读领域名并同步引用 | closed | P1 | 2026-12-29 | 全部 30 个哈希 CSS `git mv` 为领域名，index.css 顺序不变，无旧名残留。PR #2。 |
| #3 | fix: T01 OnboardingWaveCanvas CSS variable color resolution | closed | P0 | 2026-12-29 | 探针 div 解析 `--true-color-*` 为 rgb + 主题属性监听重绘，19 个单测通过，消除 addColorStop 报错。PR #4。 |
| #5 | T04: Get Started 独立路由页面与入口 | closed | P0 | 2026-12-29 | 新增 `/get-started` 页面与 features/getStarted，文案逐字来自 HomeView/UnifiedProjectOnboarding，docs 42。PR #6。 |
| #7 | T03: CSS 校验工具与 CSS-REWRITE 文档同步重命名映射 | closed | P1 | 2026-12-29 | css-verify.mjs 增加旧→新映射，CSS-REWRITE.md 更新，tests/css-verify.test.ts 11 passed。PR #9。 |
| #8 | T07: S03 CSS/字体/媒体与 UI 基础件核对 | closed | P1 | 2026-12-29 | 资源 URL 核验 0 缺失，补齐 invertocat-wave .glb，CSS 文档换新名。PR #10。 |
| #11 | T21: S17 file viewers/editors aligned with bundle | closed | P1 | 2026-12-29 | CodeFileViewer / FileViewBanner / MarkdownFileEditor 对齐原版 DOM 与文案。PR #12。 |
| #13 | T26: S25 browser preview/media + S26 markdown/charts bundle alignment | closed | P1 | 2026-12-29 | BrowserPanel/ImagePreview 对齐，移除自创标签条，docs 25/26 更新。PR #18。 |
| #14 | T20: S16 仓库与代码浏览对照 bundle 核对与补齐 | closed | P1 | 2026-12-29 | RepositoryHeader/CodeView/FilePreview/Commits/RepoPicker 对齐 bundle。PR #17。 |
| #15 | T22: align canvas host and workflow/cloud/software-factory/takeoff views with bundle | closed | P1 | 2026-12-29 | Canvas 文案/图标规则、/templates 模板画廊、WorkflowDialog 预设对齐。PR #23。 |
| #16 | T23: Align extensions/MCP/skills/connectors with bundle | closed | P1 | 2026-12-29 | Customize header/三标签/筛选/McpServerDialog 对齐。PR #20。 |
| #19 | T19: S15 Issues/My Work/Inbox 对照 bundle 核对 | closed | P1 | 2026-12-29 | MyWorkDetailPane、data-testid、空态文案与命令面记录。PR #24。 |
| #21 | T05: S01 核心入口与壳层核对与补齐 | closed | P1 | 2026-12-29 | Sidebar 渐隐变量/滚动遮罩、默认隐藏项、Get started 入口。PR #26。 |
| #22 | T29: 对齐 S32 活动/安全/脉冲 + S33 GitHub 数据 + S34 办公画布 + S35 空间小组件 | closed | P1 | 2026-12-29 | Security/Pulse 重命名与重置、GistsCanvas 自动保存、Office 图标路径修复。PR #30。 |
| #25 | T06: S02 routing, navigation and command palette match bundle | closed | P1 | 2026-12-29 | F6 导航、navigation.get-started、快捷键双阶段、CommandPalette 对齐。PR #28。 |
| #27 | T09: S05 state layer and hooks alignment with bundle | closed | P1 | 2026-12-29 | store 持久化/水合 API、主题属性写入、uiStore 行为对齐。PR #31。 |
| #29 | T18: S14 Pull Requests 对照 bundle 核对 | closed | P1 | 2026-12-29 | 检查标签/阻塞文案/空态/ReviewComposer 对齐。PR #32。 |
| #33 | T16: S12 终端与右侧面板对照 bundle 核对 | closed | P1 | 2026-12-29 | TerminalPane 状态文案/字体回退、RightPanel 可访问性与缩放对齐。PR #35。 |
| #34 | T12: S08 会话列表/Grid/会话 RPC 对照 bundle 补齐 | closed | P1 | 2026-12-29 | 新增 resume/set_mode/remove 命令与事件，Grid 焦点逻辑，已读/标题事件形状。PR #36。 |
| #37 | T17 S13 Git/Diff 视图核对 | closed | P1 | 2026-12-29 | DiffSurface/DiffViewer/DiffFileHeader/DiffFileList 对齐。PR #38。 |
| #39 | T25: S23 首页/最近/搜索 + S24 年度回顾/产品更新/诊断/Dashboard 对照 bundle 核对与补齐 | closed | P1 | 2026-12-29 | Home checklist toast、Recent 空态、YearInReview 文案、诊断与 Dashboard 菜单/确认框。PR #41。 |
| #40 | T08: Align WS flat protocol with original bundle | closed | P1 | 2026-12-29 | 响应加 type:"command_result"、server_hello、requester_id、线性退避、命令清单 855 条。PR #42。 |
| #43 | T24: align voice, dispatch and notifications with bundle | closed | P1 | 2026-12-29 | Voice/Dispatch/toast 弹层对齐 bundle。PR #44。 |
| #45 | T30: S36–S40 原生/测试/Mock/文档审计/视觉 QA + 仓库约定收尾 | closed | P2 | 2026-12-29 | UI kit / window / native 收尾；audit-coverage 登记 S41/S42；README 路径修正；LF 修复。PR #46。 |
| #47 | T15: S11 align workspaces, workspace picker and RPC with bundle | closed | P1 | 2026-12-29 | WorkspaceView/Header/HoverPreview/WorkspacesPage/workspacePicker 与 RPC 对齐。PR #48。 |
| #49 | T11: S07 登录/引导/账户对照 bundle 核对 | closed | P1 | 2026-12-29 | 设备码流程、AccountDeviceCodeView 状态机、OnboardingPage 步骤文案对齐。PR #50。 |
| #51 | T28: 对齐后端核心、命令面与会话流式引擎（S29–S31） | closed | P1 | 2026-12-29 | get_websocket_info、session.error/delta/tool 事件语义、文档 29–31。PR #52。 |
| #53 | T13: S09 conversation timeline alignment with original bundle | closed | P1 | 2026-12-29 | 空态轮播提示、MessageBubble/ThoughtRow/ToolCallRow/ModelChangeRow 对齐。PR #54。 |
| #55 | T14: S10 Composer/NewSession 对照 bundle 核对与补齐 | closed | P1 | 2026-12-29 | home-glass 外壳、输入行 grid、footer、环境默认 Computer、文案对齐。PR #56。 |
| #57 | T27: align i18n, flags/telemetry/experiments and LLM providers with bundle | closed | P1 | 2026-12-29 | i18n catalog 513 条、实验页属性、LLM provider 文案与 docs 41。PR #58。 |
| #59 | T10: 设置与偏好（S06）对照原版核对与补齐 | closed | P1 | 2026-12-29 | SETTINGS_TABS 补齐排序、主题属性与 first-paint schema、zoom 范围、文案与 id 对齐。PR #60。 |
| #70 | R2-30: 仓库约定与文档登记收尾（S43–S47 登记、ISSUES/PR、CHANGELOG、README） | closed | P2 | 2026-12-29 | audit-coverage DOMAINS 登记 S43–S47 并重生成 INDEX/COVERAGE；CHANGELOG [3.2.0]；README/README-ZH 补 /sign-in /onboarding /get-started、云端页面与 CLOUD_API_BASE；package.json 3.2.0；LICENSE/AGENTS.md/CLAUDE.md 核对。PR #72。 |
| #61 | R2-01 fix: render composer menus outside the input bar | closed | P0 | 2026-12-29 | ComposerMenu 改 createPortal + fixed 锚点定位，向上展开不遮挡输入栏。PR #62。 |
| #63 | R2-09 add cloud auth and cloud data shared contracts | closed | P0 | 2026-12-29 | shared/domain/cloud.ts 19 条 cloud_* 命令与类型；6ac4697 适配 https + myapp://auth/callback + state。PR #64。 |
| #65 | R2-08 keep home focused and link to standalone onboarding/sign-in | closed | P1 | 2026-12-29 | 首页精简，入口链接到 /onboarding 与 /sign-in。PR #66。 |
| #67 | R2-26 add auth pages tests and smoke script | closed | P2 | 2026-12-29 | 路由/页面契约测试与 smoke-auth.mjs。PR #68。 |
| #69 | R2-12 add browser cloud login flow and myapp deep-link handling | closed | P0 | 2026-12-29 | CloudBrowserLogin、deepLink、cloudAuthStore；6974e80 适配 /auth/callback 与 state。PR #73。 |
| #71 | R2-04 adopt styled Select across settings and model providers | closed | P1 | 2026-12-29 | Active model 等改用 @/components/ui/Select。PR #74。 |
| #75 | R2-05 add standalone sign-in page | closed | P0 | 2026-12-29 | 独立 /sign-in 页面（设备码/企业/浏览器云端登录）。PR #76。 |
| #77 | R2-13 add kcool.work dev fake server and cloud auth flow tests | closed | P1 | 2026-12-29 | fake 服务器 + smoke-cloud 14 checks；67a6eb3 适配 /auth/callback、state、form。PR #78。 |
| #79 | R2-10 add cloud OAuth client for kcool.work | closed | P0 | 2026-12-29 | 后端 cloud client/store/browser/deepLink；d37f6d1 适配 form-urlencoded、state、单实例深链。PR #80。 |
| #81 | R2-29 add account menu and cloud account section components | closed | P2 | 2026-12-29 | features/accountMenu 组件，协调者修正为 cloudStore 模块级 action 调用。PR #82。 |
| #83 | R2-07 register sign-in, onboarding and cloud routes with shell entries | closed | P0 | 2026-12-29 | 路由常量/壳层入口/OnboardingEntryRedirect 挂载。PR #87。 |
| #84 | R2-24 add cloud deeplink and store tests | closed | P2 | 2026-12-29 | 深链/store 单测；420b480 适配 callback+state 契约。PR #89。 |
| #85 | R2-23 add cloud UI research and subsystem docs | closed | P2 | 2026-12-29 | docs 44 云端界面文档。PR #86。 |
| #88 | R2-03 add GitHub-style Select and use it in SettingsSelect | closed | P0 | 2026-12-29 | 自定义 Select（portal/键盘/ARIA/Primer 样式），SettingsSelect 委托。PR #92。 |
| #90 | R2-14 add cloud store and shared cloud UI components | closed | P0 | 2026-12-29 | cloudStore + CloudConnectionGate 等；e737334 支持 completeAuth(ticket, state?)。PR #91。 |
| #93 | R2-19 complete cloud project shell UI | closed | P1 | 2026-12-29 | ProjectShellView 头部/标签/空态与门禁。PR #94。 |
| #95 | R2-22 add backend cloud data store and proxy | closed | P1 | 2026-12-29 | backend/src/cloudData SQLite CRUD + kcool.work 代理与降级。PR #98。 |
| #96 | R2-18 complete Dreaming cloud UI | closed | P1 | 2026-12-29 | DreamRunView 列表/详情/启动。PR #100。 |
| #97 | R2-15 complete cloud projects UI | closed | P1 | 2026-12-29 | CloudProjectsView 列表/搜索/创建弹窗。PR #101。 |
| #99 | R2-17 complete Takeoff cloud project UI | closed | P1 | 2026-12-29 | Takeoff 列表/详情/阶段清单。PR #102。 |
| #103 | R2-21 complete workflows page with cloud connection gate | closed | P1 | 2026-12-29 | WorkflowsPage 接 CloudConnectionGate 与云端工作流。PR #105。 |
| #104 | R2-06 restore standalone onboarding flow | closed | P0 | 2026-12-29 | /onboarding 完整步骤、OnboardingEntryRedirect、?reset=1。PR #106。 |
| #107 | R2-20 complete software factories cloud UI | closed | P1 | 2026-12-29 | 工厂卡片/弹窗/详情视图。PR #109。 |
| #108 | R2-28 add composer menu and select control tests | closed | P2 | 2026-12-29 | 弹层定位与 Select 纯函数测试 42 passed。PR #110。 |
| #111 | R2-11 add backend cloud auth and cloud data commands | closed | P0 | 2026-12-29 | 19 条云命令；bf12e91 加 state 校验、form-urlencoded、深链自动完成。PR #112。 |
| #113 | R2-02 make settings dialog scrollable with auto-hiding scrollbar | closed | P0 | 2026-12-29 | 设置弹窗滚轮分发与按需滚动条。PR #114。 |
| #115 | R2-16 complete cloud workflow run UI | closed | P1 | 2026-12-29 | CloudWorkflowView 运行历史/时间线/日志。PR #116。 |
| #117 | R2-27 round-2 visual QA checklist and screenshots | closed | P2 | 2026-12-29 | 18 张截图与 QA 清单。PR #118。 |
| #119 | R2-25 add sign-in, onboarding and cloud UI i18n strings | closed | P2 | 2026-12-29 | catalog 690 条，删除旧 SignIn 键。PR #120。 |
| #135 | R3-19: 仓库约定与文档登记收尾（S48–S52、CHANGELOG 3.3.0、README OAuth 配置） | closed | P2 | 2026-12-30 | audit-coverage DOMAINS 登记 S48–S53，重生成 COVERAGE/INDEX；CHANGELOG [3.3.0]；README/README-ZH 补 OAuth 配置（.env，无硬编码凭据）；package.json 3.3.0；LICENSE/AGENTS.md/CLAUDE.md 核对。PR #138。 |
| #121 | R3-01 centralize GitHub OAuth config and status command | closed | P0 | 2026-12-30 | oauthConfig（env > settings，不暴露 secret）、github_oauth_config、logout 清理 oauthFlow；17 tests。PR #125。 |
| #122 | R3-08 add native folder picker backend command | closed | P0 | 2026-12-30 | pick_local_folder：Windows PowerShell FolderBrowserDialog、macOS osascript、Linux zenity/kdialog；16 tests。PR #123。 |
| #124 | R3-03 add login route guard requiring sign-in before chat | closed | P0 | 2026-12-30 | RequireAuth + SignInGate，非 /sign-in、/onboarding 路由受保护重定向 /sign-in；10 tests。PR #126。 |
| #127 | R3-02 remove hardcoded OAuth client display from GitHub settings | closed | P0 | 2026-12-30 | 设置页显示 github_oauth_config 只读状态，自定义覆盖默认折叠。PR #129。 |
| #128 | R3-06 add auth state helpers to account store | closed | P1 | 2026-12-30 | activeAccount/authRequired/selectAuthState/signOutAll/OAuth 封装；12 tests。PR #130。 |
| #131 | R3-09 use native folder picker for Open folder | closed | P1 | 2026-12-30 | pickLocalFolder + useFolderPicker 回退目录浏览。PR #133；后续文档 PR #161。 |
| #132 | R3-05 make browser GitHub OAuth the primary sign-in flow | closed | P0 | 2026-12-30 | 独立登录页以 GitHubBrowserLogin 为主，设备码/企业/云登录折叠。PR #137。 |
| #134 | R3-14 add login gate and OAuth config tests | closed | P2 | 2026-12-30 | login-gate-flow 测试与 smoke-login-gate.mjs。PR #136。 |
| #139 | R3-07 connect sign-in, onboarding and app entry flow | closed | P0 | 2026-12-30 | 登录→引导→对话衔接，移除误导守卫。PR #141。 |
| #140 | R3-04 gate shell UI behind GitHub sign-in state | closed | P0 | 2026-12-30 | AppShell 未登录短路修复为交由 RequireAuth 重定向（PR #163）。PR #142。 |
| #143 | R3-12 fix pull requests heading overlapping icon | closed | P1 | 2026-12-30 | 预留 --content-leading-inset，标题/flex 可换行。PR #144。 |
| #145 | R3-20 fake GitHub OAuth server and end-to-end flow tests | closed | P2 | 2026-12-30 | dev-github-fake + smoke-github-oauth（8 checks）+ flow 11 tests。PR #146。 |
| #147 | R3-17 document OAuth login design, gate and folder picker | closed | P2 | 2026-12-30 | 50-login-design/51-folder-picker 文档。PR #149。 |
| #151 | R3-16 unify cloud auth entry with GitHub OAuth sign-in | closed | P1 | 2026-12-30 | CloudBrowserLogin 降级为 Cloud sync 次要能力。PR #153。 |
| #152 | R3-10 build workspace picker dialog for new sessions | closed | P1 | 2026-12-30 | WorkspacePickerDialog/Panel 接入原生 pick_local_folder。PR #154、#156。 |
| #157 | R3-11 make composer menus visible and wire New session picker | closed | P0 | 2026-12-30 | 修复 footer overflow-hidden 裁剪导致菜单只剩阴影；New session 菜单 + Open folder + WorkspacePickerDialog。PR #159。 |
| #158 | R3-15 add round-3 UI regression tests | closed | P2 | 2026-12-30 | composer-menu-v3/workspace-picker 23 tests。PR #160。 |
| #148 | R3-13 add round-3 auth gate, OAuth and folder picker i18n strings | closed | P2 | 2026-12-30 | 第三轮英文文案键。PR #150。 |
| #164 | R3-18 round-3 visual QA checklist and screenshots | closed | P2 | 2026-12-30 | 12 张截图；未登录 / /new /settings 均跳转 /sign-in、设置无硬编码 ID、/pulls 无重叠、New session 菜单可见、Open folder 调 pick_local_folder；console 0 错误。PR #165。 |
| #168 | R4-30: 仓库约定与文档登记（CHANGELOG 3.4.0、OAuth 默认凭据说明、S54/S55 登记） | closed | P2 | 2026-12-30 | audit-coverage DOMAINS 登记 S54 conversation-ui / S55 visual-qa-round4，兼容 53-conversation-ui.md 与 54-conv-*.md；CHANGELOG [3.4.0]；README/README-ZH 更新内置默认 GitHub OAuth App 说明与安全提示、对话区组件清单；package.json 3.4.0；重生成 COVERAGE/INDEX；LICENSE/AGENTS.md/CLAUDE.md 核对。PR #171。 |
| #232 | R5-20: 第五轮文档登记收尾（S56–S58、CHANGELOG 3.5.0、桌面端/对话工具说明） | open | P2 | 2026-12-30 | audit-coverage DOMAINS 登记 S56 conversation-tools / S57 desktop-shell / S58 visual-qa-round5，重生成 COVERAGE/INDEX（complete 53 / partial 1 / missing 3，未合并文档如实保留）；CHANGELOG [3.5.0]；README/README-ZH 更新默认桌面端启动、网页 --web 模式与桌面构建说明；LICENSE/AGENTS.md/CLAUDE.md 核对。PR #233。 |
