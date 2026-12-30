# PLAN v3 — 30 人收敛任务（T01–T30，2026-12-29）

> 原始提案由 planner-1 提交，经 QA（86 分 pass）评审并由指挥官批准。

## 目标
基于原版 bundle（github-app-no-soure/files/github-exe-extracted/assets）对重建项目做 5 项收敛：修复 OnboardingWaveCanvas 的 canvas 渐变 CSS 变量报错（用原版探针方案解析为真实 rgb 颜色）；将 frontend/src/styles/original 下 30 个哈希 CSS 重命名为可读领域名并同步全部引用；按 40 个领域 + 新增 S41(LLM providers)/S42(Get Started) 逐文件对照 bundle 修正功能/布局/主题并补齐文档；基于原版 "Get started" 内容实现独立 /get-started 路由页面与入口；保持仓库约定（无垃圾注释、每个子模块 README、docs 登记 01–42、必备文件、worker 各自 commit+push+gh issue/PR）。共 30 个任务，每个文件唯一 owner。

## 架构与分工
[v1 planner-1] 仓库为 npm workspaces 四层：shared/src（协议/领域类型）、backend/src（WS 命令服务 + SQLite）、frontend/src（React 19 + Vite，路由/壳层/features/pages/stores/styles/original）、docs + tools + tests。原版只读数据在 github-app-no-soure/。规划按 30 个 worker 分工：
1) 横切修复线（T01–T04）：T01 只改 OnboardingWaveCanvas 与新增 frontend/src/lib/cssColor.ts；T02 独占 frontend/src/styles/original/** 做 CSS 重命名与 index.css/README 同步；T03 独占 tools/css-verify.mjs、docs/CSS-REWRITE.md、tests/css-verify.test.ts 同步重命名引用；T04 独占 Get Started 页面/feature 与 router/routes.tsx、router/paths.ts 注册独立路由。
2) 领域核对线（T05–T29，25 个 worker）：按 S01–S40 分组，每组独占其前端 features/pages/stores、shared/domain、backend/commands 与对应 docs/research/NN-*.md、docs/subsystems/NN-*.md 及模块 README.md。缺失领域 S01、S08、S09、S10、S16、S24、S32、S40 优先补齐。
3) 收尾约定线（T30）：独占 components/ui/**、components/feedback/**、frontend/src/lib/native.ts、features/window/**、tests/**、scripts/**、tools/audit-coverage.mjs、根 README/README-ZH/CHANGELOG/ISSUES/PR 与 docs/INDEX.md、docs/COVERAGE.md；负责 S36–S40、重生成文档索引、检查 LICENSE/README/README-ZH/AGENTS/CHANGELOG 必备文件与各子模块 README。
文件所有权规则：每个任务在 tasks[].deliverable 与下方 PLAN 表格中列出 files_owned；公共入口文件只归一个 worker（router/routes.tsx+paths.ts→T04；router/navConfig.ts+index.ts+navigation/**→T06；frontend/src/lib/** 中 cssColor.ts→T01、i18n.ts+telemetry.ts→T27、其余→T09；lib/native.ts→T30）。共享类型变更由所属领域 worker 在本任务内同步更新 shared/src 对应 domain 文件，不跨 worker 改对方文件。所有 worker 完成后由协调者合并 PR 并重跑 npm run typecheck && npm run build && npm test 与 docs 审计。
Git 流程：每个 worker 从 master 建分支（feat/<task-id>-<slug>），仅提交自己的 files_owned，推送并用 gh 创建 issue 与 PR，PR 描述引用任务 id，记录到 docs/ISSUES.md 与 docs/PR.md（T30 汇总，其他 worker 在 PR 中说明；为避免多 worker 同时写 docs/ISSUES.md/PR.md 冲突，T30 独占这两个文件并在合并后统一登记）。
[v2 planner-1] 仓库为 npm workspaces 四层：shared/src、backend/src、frontend/src、docs + tools + tests；原版只读数据在 github-app-no-soure/。30 个 worker 分三线：
1) 横切修复线（T01–T04）：T01 OnboardingWaveCanvas + 新增 frontend/src/lib/cssColor.ts + tests/onboarding-wave.test.ts（仅此 3 文件，不改 docs/07、不改 vitest.config.ts/package.json）；T02 独占 frontend/src/styles/original/**；T03 独占 tools/css-verify.mjs、docs/CSS-REWRITE.md、tests/css-verify.test.ts；T04 独占 features/getStarted/**、pages/GetStartedPage.tsx、router/routes.tsx、router/paths.ts、docs research/subsystems 42。
2) 领域核对线（T05–T29，25 个 worker）：每任务独占对应的 frontend features/pages/stores、shared/domain、backend dirs/commands、docs research/subsystems 及模块 README。
3) 收尾线（T30）：独占 components/ui+feedback、lib/native.ts、features/window/**、tests/scripts（除已归属测试）、tools/audit-coverage.mjs、package.json、vitest.config.ts、根 README/README-ZH/CHANGELOG/ISSUES/PR、docs/INDEX/COVERAGE/ASSET-INVENTORY、跨领域旧文档，负责 S36–S40 与文档登记收尾。
全量文件唯一 owner（含 QA 点名补漏）：frontend/src/main.tsx→T05；features/modelProviders/**、shared/domain/llm.ts、backend/src/llm/**、backend/commands/providers.ts、docs research/subsystems 41→T27；features/rightPanel/**→T16；features/widgets/**→T29；features/workspacePicker/**、backend/src/workspace/**→T15；backend/src/agent/**→T28；backend/src/github/**、shared/domain/github.ts、commands/{gists,insights}.ts→T29；shared/domain/inbox.ts、commands/inbox.ts→T19；shared/src/index.ts→T08；package.json、vitest.config.ts、tools/audit-coverage.mjs、docs/research/ASSET-INVENTORY.md、docs/subsystems/13-canvas.md→T30；tools/css-verify.mjs→T03；docs/subsystems/23-search.md→T25；docs/subsystems/03-css-formatting.md→T07；docs/subsystems/11-workspace-picker.md→T15；docs/subsystems/12-right-panel.md→T16；docs/subsystems/15-inbox-mywork.md→T19。
Git 流程：每 worker 独立分支 feat/<task-id>-<slug>，只提交 files_owned，push 并用 gh 建 issue+PR；docs/ISSUES.md 与 docs/PR.md 由 T30 独占统一登记；协调者合并并重跑 typecheck/build/test 与 docs 审计。

## 任务列表
### T01 修复 OnboardingWaveCanvas addColorStop CSS 变量报错
- role: worker-wave-fix
- files_owned: files_owned: frontend/src/features/onboarding/OnboardingWaveCanvas.tsx, frontend/src/lib/cssColor.ts, tests/onboarding-wave.test.ts; 解析 --true-color-* 为实际颜色并支持主题变化重绘，单测覆盖，产出 docs/research/07-auth.md 中相关片段更新（与 T11 协调，不改其整文件）。

### T02 CSS 重命名：30 个哈希 CSS 改为可读领域名并同步 index.css
- role: worker-css-rename
- files_owned: files_owned: frontend/src/styles/original/**; 按 SPEC §2 映射表重命名全部 30 个 CSS，保持内容逐字不变与 @import 顺序，更新 index.css 与 styles/original/README.md 清单。

### T03 CSS 工具与文档引用同步（css-verify / CSS-REWRITE）
- role: worker-css-tooling
- files_owned: files_owned: tools/css-verify.mjs, docs/CSS-REWRITE.md, tests/css-verify.test.ts; 兼容重命名后文件名与基线旧名映射，更新文档，新增映射/规范化测试。

### T04 Get Started 独立路由页面与入口
- role: worker-get-started
- files_owned: files_owned: frontend/src/features/getStarted/**, frontend/src/pages/GetStartedPage.tsx, frontend/src/router/routes.tsx, frontend/src/router/paths.ts, docs/research/42-get-started.md, docs/subsystems/42-get-started.md; 基于 bundle HomeView/UnifiedProjectOnboarding/OnboardingWaveCanvas 抽取真实文案实现 /get-started，并 board 通知 T05 在壳层加入口。

### T05 S01 核心入口与壳层核对与补齐（missing）
- role: worker-s01
- files_owned: files_owned: frontend/src/App.tsx, frontend/src/shell/**, docs/research/01-core-shell.md, docs/subsystems/01-core-shell.md; 对照 App-CadoFbyw.js 等修正壳层结构/class，按 T04 通知在 SidebarFooter/Nav 添加 Get started 入口。

### T06 S02 路由、导航与命令面板核对
- role: worker-s02
- files_owned: files_owned: frontend/src/router/index.ts, frontend/src/router/navConfig.ts, frontend/src/features/navigation/**, docs/research/02-routing.md, docs/subsystems/02-routing.md; 对照 router-CRF5z5Cx.js 修正路由/命令面板/NotFound；需改 routes.tsx 或 paths.ts 时通知 T04。

### T07 S03 CSS/字体/媒体与 UI 基础件核对
- role: worker-s03
- files_owned: files_owned: frontend/src/styles/README.md, frontend/src/assets/**, docs/research/03-design-system.md, docs/subsystems/03-design-system.md, docs/subsystems/03-css-formatting.md; 更新 CSS 新文件名引用，核对资产路径无 404；不改 styles/original/** 与 components/ui/**。

### T08 S04 WS flat 协议核对
- role: worker-s04
- files_owned: files_owned: shared/src/protocol.ts, shared/src/commands.ts, frontend/src/protocol/**, backend/src/server.ts, backend/src/registry.ts, tests/protocol.test.ts, docs/research/04-transport.md, docs/subsystems/04-transport.md; 核对原版命令名/snake_case/错误形状与重连语义，汇总其他 worker 新增命令。

### T09 S05 状态层与通用 hooks 核对
- role: worker-s05
- files_owned: files_owned: frontend/src/lib/**（除 cssColor.ts、i18n.ts、telemetry.ts、native.ts）, frontend/src/stores/appStore.ts, frontend/src/stores/uiStore.ts, docs/research/05-state.md, docs/subsystems/05-state.md; 对照 stores-core 等 chunk 修正 store 框架与主题应用。

### T10 S06 设置与偏好核对
- role: worker-s06
- files_owned: files_owned: shared/src/domain/settings.ts, backend/src/commands/settings.ts, frontend/src/features/settings/**, frontend/src/stores/settingsStore.ts, frontend/src/pages/SettingsPage.tsx, docs/research/06-settings.md, docs/subsystems/06-settings.md; 对照原版各 *SettingsView chunk 修正分区/控件/文案/RPC。

### T11 S07 登录/引导/账户核对
- role: worker-s07
- files_owned: files_owned: shared/src/domain/accounts.ts, backend/src/commands/accounts.ts, frontend/src/features/auth/**, frontend/src/features/onboarding/**（除 OnboardingWaveCanvas.tsx）, frontend/src/stores/accountStore.ts, frontend/src/pages/OnboardingPage.tsx, docs/research/07-auth.md, docs/subsystems/07-auth.md; 对照 Account* / UnifiedProjectOnboarding 等 chunk 核对。

### T12 S08 会话列表/Grid/会话 RPC 核对与补齐（missing）
- role: worker-s08
- files_owned: files_owned: shared/src/domain/sessions.ts, backend/src/commands/sessions.ts, frontend/src/features/chats/**, frontend/src/stores/sessionStore.ts, frontend/src/pages/ChatsPage.tsx, frontend/src/pages/GridPage.tsx, docs/research/08-chats.md, docs/subsystems/08-chats.md; 对照 ChatsView/ChatSessionShell/SessionGridView 等 chunk 修正。

### T13 S09 会话详情/对话时间线核对与补齐（missing）
- role: worker-s09
- files_owned: files_owned: frontend/src/features/conversation/**, frontend/src/pages/ChatDetailPage.tsx, docs/research/09-conversation.md, docs/subsystems/09-conversation.md; 对照 Conversation* chunk 修正消息气泡/工具调用/思考/模型变更行。

### T14 S10 Composer/NewSession 核对与补齐（missing）
- role: worker-s10
- files_owned: files_owned: frontend/src/features/composer/**, frontend/src/pages/NewSessionPage.tsx, docs/research/10-composer.md, docs/subsystems/10-composer.md; 对照 composer-DIv7Hazy.js 等修正输入框/命令/@/模型选择/背景产物行与 NewSession 页面。

### T15 S11 工作区核对
- role: worker-s11
- files_owned: files_owned: shared/src/domain/workspaces.ts, backend/src/commands/workspaces.ts, frontend/src/features/workspaces/**, frontend/src/stores/workspaceStore.ts, frontend/src/pages/WorkspacesPage.tsx, frontend/src/pages/WorkspaceDetailPage.tsx, docs/research/11-workspaces.md, docs/subsystems/11-workspaces.md, docs/subsystems/11-workspace-picker.md; 对照 WorkspaceView* chunk 修正布局/标签/右侧抽屉。

### T16 S12 终端核对
- role: worker-s12
- files_owned: files_owned: shared/src/domain/terminal.ts, backend/src/commands/terminal.ts, frontend/src/features/terminal/**, docs/research/12-terminal.md, docs/subsystems/12-terminal.md, docs/subsystems/12-right-panel.md; 对照 TerminalPane/TerminalPaneImpl 修正。

### T17 S13 Git/Diff 视图核对
- role: worker-s13
- files_owned: files_owned: shared/src/domain/git.ts, backend/src/commands/git.ts, frontend/src/features/diff/**, docs/research/13-git-diff.md, docs/subsystems/13-git-diff.md; 对照 DiffSurfaceV4/DiffViewer/DiffStat/DiffHorizontalScrollbar 修正，更新 README 中旧 CSS 名。

### T18 S14 Pull Requests 核对
- role: worker-s14
- files_owned: files_owned: shared/src/domain/pullRequests.ts, backend/src/commands/pullRequests.ts, frontend/src/features/pullRequests/**, frontend/src/pages/PullsPage.tsx, frontend/src/pages/PullDetailPage.tsx, docs/research/14-pulls.md, docs/subsystems/14-pulls.md; 对照 PullRequestDetailView 等 chunk 修正列表/详情/评审/检查。

### T19 S15 Issues/My Work/Inbox 核对
- role: worker-s15
- files_owned: files_owned: shared/src/domain/workItems.ts, backend/src/commands/workItems.ts, frontend/src/features/workItems/**, frontend/src/features/myWork/**, frontend/src/pages/IssuesPage.tsx, frontend/src/pages/IssueDetailPage.tsx, frontend/src/pages/MyWorkPage.tsx, frontend/src/pages/InboxPage.tsx, docs/research/15-work-items.md, docs/subsystems/15-work-items.md, docs/subsystems/15-inbox-mywork.md; 对照 MyWork*/IssueOverviewContent 修正。

### T20 S16 仓库与代码浏览核对与补齐（missing）
- role: worker-s16
- files_owned: files_owned: shared/src/domain/repositories.ts, backend/src/commands/repositories.ts, frontend/src/features/repositories/**, frontend/src/stores/repositoryStore.ts, frontend/src/pages/RepoLayoutPage.tsx, RepoCodePage.tsx, RepoCommitsPage.tsx, RepoCommitDetailPage.tsx, CommitsPage.tsx, CodePage.tsx, GroupPage.tsx, PreviewRepositoriesPage.tsx, docs/research/16-repositories.md, docs/subsystems/16-repositories.md; 对照 Repository* chunk 修正。

### T21 S17 文件查看器/编辑器核对
- role: worker-s17
- files_owned: files_owned: shared/src/domain/files.ts, frontend/src/features/viewers/**, docs/research/17-viewers.md, docs/subsystems/17-viewers.md; 对照 CodeFileEditor/MarkdownFileEditor chunk 修正 DOM/class，更新旧 CSS 名。

### T22 S18 Spaces 画布宿主 + S19 工作流/云/软件工厂/Takeoff 核对
- role: worker-s18-s19
- files_owned: files_owned: shared/src/domain/canvases.ts, shared/src/domain/workflows.ts, backend/src/commands/canvases.ts, backend/src/commands/workflows.ts, frontend/src/features/canvas/**, frontend/src/features/workflows/**, frontend/src/features/softwareFactories/**, frontend/src/stores/canvasStore.ts, frontend/src/pages/TemplatesPage.tsx, WorkflowsPage.tsx, CloudProjectsPage.tsx, CloudWorkflowPage.tsx, SoftwareFactoriesPage.tsx, ProjectPage.tsx, TakeoffPage.tsx, DreamingPage.tsx, docs/research/18-canvas.md, 19-workflows.md, docs/subsystems/18-canvas.md, 19-workflows.md; 对照 SpaceView/AppCanvasView/WorkflowsView/CloudProjectView/TakeoffProjectView 等修正。

### T23 S20 扩展/MCP/技能/连接器核对
- role: worker-s20
- files_owned: files_owned: shared/src/domain/extensions.ts, backend/src/commands/extensions.ts, frontend/src/features/extensions/**, frontend/src/stores/extensionStore.ts, frontend/src/pages/ExtensionsPage.tsx, docs/research/20-extensions.md, docs/subsystems/20-extensions.md; 对照 ExtensionsView/McpSettingsView 等修正。

### T24 S21 语音/Dispatch + S22 通知/toast/弹层核对
- role: worker-s21-s22
- files_owned: files_owned: shared/src/domain/voice.ts, shared/src/domain/notifications.ts, backend/src/commands/voice.ts, backend/src/commands/notifications.ts, frontend/src/features/voice/**, frontend/src/features/dispatch/**, frontend/src/features/notifications/**, frontend/src/stores/voiceStore.ts, frontend/src/stores/notificationStore.ts, docs/research/21-voice.md, 22-notifications.md, docs/subsystems/21-voice.md, 22-notifications.md; 对照 Voice*/Dispatch*/toast/tooltip chunk 修正。

### T25 S23 首页/最近/搜索 + S24 年度回顾/产品更新/诊断/Dashboard 核对与补齐（S24 missing）
- role: worker-s23-s24
- files_owned: files_owned: shared/src/domain/search.ts, shared/src/domain/diagnostics.ts, backend/src/commands/search.ts, backend/src/commands/diagnostics.ts, frontend/src/features/home/**, frontend/src/features/search/**, frontend/src/features/yearInReview/**, frontend/src/features/productUpdates/**, frontend/src/features/diagnostics/**, frontend/src/pages/HomePage.tsx, RecentPage.tsx, SearchPage.tsx, HealthPage.tsx, DashboardPage.tsx, docs/research/23-home-search.md, 24-misc-features.md, docs/subsystems/23-home-search.md, 23-search.md, 24-misc-features.md; 对照 HomeView/YearInReview*/ProductUpdateSlides/Diagnostics*/Dashboard 修正。

### T26 S25 浏览器预览与媒体 + S26 Markdown 渲染与图表核对
- role: worker-s25-s26
- files_owned: files_owned: shared/src/domain/browser.ts, backend/src/commands/browser.ts, frontend/src/features/browserPreview/**, frontend/src/features/media/**, frontend/src/features/markdown/**, frontend/src/features/charts/**, docs/research/25-browser-media.md, 26-markdown-charts.md, docs/subsystems/25-browser-media.md, 26-markdown-charts.md; 对照 BrowserPanel/BrowserTabIcon/markdown/katex/chart chunk 修正，更新旧 CSS 名。

### T27 S27 i18n + S28 遥测/特性开关/实验核对
- role: worker-s27-s28
- files_owned: files_owned: frontend/src/lib/i18n.ts, frontend/src/lib/telemetry.ts, frontend/src/i18n/**, shared/src/domain/flags.ts, backend/src/commands/flags.ts, frontend/src/stores/featureFlagStore.ts, frontend/src/features/experiments/**, docs/research/27-i18n.md, 28-flags-telemetry.md, docs/subsystems/27-i18n.md, 28-flags-telemetry.md; 校对英文文案逐字来自 bundle，修正 flags/telemetry/experiments。

### T28 S29–S31 后端核心/命令面/会话流式引擎核对
- role: worker-s29-s31
- files_owned: files_owned: backend/src/index.ts, backend/src/db.ts, backend/src/seed.ts, backend/src/commands/app.ts, backend/src/commands/core*.ts, backend/src/commands/ 下未归属其他任务的公共命令文件, backend/src/engine/**, shared/src/mock/**, docs/research/29-backend-core.md, 30-command-surface.md, 31-agent-engine.md, docs/subsystems/29-backend-core.md, 30-command-surface.md, 31-agent-engine.md; 对照原版命令清单/session_event 语义修正。

### T29 S32 活动/安全/脉冲 + S33 GitHub 数据 + S34 办公/Gist/Invertocat + S35 空间与小组件核对（S32 missing）
- role: worker-s32-s35
- files_owned: files_owned: frontend/src/features/activity/**, frontend/src/features/security/**, frontend/src/features/pulse/**, frontend/src/pages/ActivityPage.tsx, SecurityPage.tsx, PulsePage.tsx, frontend/src/features/office/**, frontend/src/features/gists/**, frontend/src/features/invertocat/**, shared/src/domain/spaces.ts, backend/src/commands/spaces.ts, frontend/src/features/spaces/**, frontend/src/pages/SpacesPage.tsx, docs/research/32-activity-security.md, 33-github-data.md, 34-office-canvases.md, 35-spaces.md, docs/subsystems/32-activity-security.md, 33-github-data.md, 34-office-canvases.md, 35-spaces.md; 对照 ActivityTicker/SecurityView/RepositoryPulseRoute/OfficeCanvas/GistsCanvas/InvertocatCanvas/SpaceView 修正。

### T30 S36–S40 原生/测试/Mock/文档审计/视觉 QA + 仓库约定收尾
- role: worker-s36-s40-docs
- files_owned: files_owned: frontend/src/lib/native.ts, frontend/src/features/window/**, frontend/src/components/ui/**, frontend/src/components/feedback/**, tests/**（除 protocol.test.ts、onboarding-wave.test.ts、css-verify.test.ts）, scripts/**, tools/audit-coverage.mjs, docs/research/36-native-layer.md, 37-testing.md, 38-mock-data.md, 39-docs-audit.md, 40-visual-qa.md, docs/subsystems/36-native-layer.md, 37-testing.md, 38-mock-data.md, 39-docs-audit.md, 40-visual-qa.md, docs/INDEX.md, docs/COVERAGE.md, docs/ISSUES.md, docs/PR.md, CHANGELOG.md, README.md, README-ZH.md, docs/SUBSYSTEM-REGISTRY.md（如需）; 修正 README 中 rebuilt/ 过期路径为实际 frontend/backend/shared；核对 LICENSE/AGENTS.md/CLAUDE.md 齐全；重跑 node tools/audit-coverage.mjs --write-index 确保 40 领域无 missing；完善 components/ui/feedback 与测试脚本；合并后统一登记 ISSUES.md/PR.md。

### T31 修复 OnboardingWaveCanvas addColorStop CSS 变量报错（探针解析 + 主题监听）
- role: worker-wave-fix
- files_owned: files_owned: frontend/src/features/onboarding/OnboardingWaveCanvas.tsx, frontend/src/lib/cssColor.ts, tests/onboarding-wave.test.ts; 实现探针 div + getComputedStyle(probe).color + fallback 归一化与 MutationObserver 主题监听（SPEC §1），node 环境可注入依赖纯函数测试断言 rgb(...)/hex 输出，不写 docs/research/07-auth.md（通过 board 转交 T11）。

### T32 CSS 重命名：30 个哈希 CSS 改为可读领域名并同步 index.css 与 original/README.md
- role: worker-css-rename
- files_owned: files_owned: frontend/src/styles/original/**（含 index.css 与 original/README.md）；按 SPEC §2 映射表重命名全部 30 个 CSS，内容逐字不变，@import 顺序不变；不触碰 frontend/src/styles/README.md（归 T07）。

### T33 CSS 工具与文档引用同步（tools/css-verify.mjs / docs/CSS-REWRITE.md）
- role: worker-css-tooling
- files_owned: files_owned: tools/css-verify.mjs, docs/CSS-REWRITE.md, tests/css-verify.test.ts; 兼容重命名后文件名与基线旧名映射，更新文档，新增映射/规范化测试；不触碰 tools/audit-coverage.mjs（归 T30）。

### T34 Get Started 独立路由页面与入口 + docs 42
- role: worker-get-started
- files_owned: files_owned: frontend/src/features/getStarted/**, frontend/src/pages/GetStartedPage.tsx, frontend/src/router/routes.tsx, frontend/src/router/paths.ts, docs/research/42-get-started.md, docs/subsystems/42-get-started.md; 基于 bundle HomeView/UnifiedProjectOnboarding/OnboardingWaveCanvas 抽取真实文案实现 /get-started，board 通知 T05 在壳层加入口与 T30 登记 42。

### T35 S04 WS flat 协议核对（含 shared/src/index.ts）
- role: worker-s04
- files_owned: files_owned: shared/src/protocol.ts, shared/src/commands.ts, shared/src/index.ts, frontend/src/protocol/**, backend/src/server.ts, backend/src/registry.ts, tests/protocol.test.ts, docs/research/04-transport.md, docs/subsystems/04-transport.md; 核对命令名/snake_case/错误形状与重连语义，汇总其他 worker 新增命令。

### T36 S07 登录/引导/账户核对（含 07 文档写入 T01 修复要点）
- role: worker-s07
- files_owned: files_owned: shared/src/domain/accounts.ts, backend/src/commands/accounts.ts, frontend/src/features/auth/**, frontend/src/features/onboarding/**（除 OnboardingWaveCanvas.tsx）, frontend/src/stores/accountStore.ts, frontend/src/pages/OnboardingPage.tsx, docs/research/07-auth.md, docs/subsystems/07-auth.md; 对照 Account*/UnifiedProjectOnboarding 等 chunk 核对，并从 board 接收 T01 修复要点写入 07 文档。

### T37 S11 工作区（含 workspacePicker 与 backend/workspace）核对
- role: worker-s11
- files_owned: files_owned: shared/src/domain/workspaces.ts, backend/src/commands/workspaces.ts, backend/src/workspace/**, frontend/src/features/workspaces/**, frontend/src/features/workspacePicker/**, frontend/src/stores/workspaceStore.ts, frontend/src/pages/WorkspacesPage.tsx, frontend/src/pages/WorkspaceDetailPage.tsx, docs/research/11-workspaces.md, docs/subsystems/11-workspaces.md, docs/subsystems/11-workspace-picker.md。

### T38 S12 终端与右侧面板核对
- role: worker-s12
- files_owned: files_owned: shared/src/domain/terminal.ts, backend/src/commands/terminal.ts, frontend/src/features/terminal/**, frontend/src/features/rightPanel/**, docs/research/12-terminal.md, docs/subsystems/12-terminal.md, docs/subsystems/12-right-panel.md。

### T39 S15 Issues/My Work/Inbox 核对（含 inbox 后端/shared）
- role: worker-s15
- files_owned: files_owned: shared/src/domain/workItems.ts, shared/src/domain/inbox.ts, backend/src/commands/workItems.ts, backend/src/commands/inbox.ts, frontend/src/features/workItems/**, frontend/src/features/myWork/**, frontend/src/pages/IssuesPage.tsx, IssueDetailPage.tsx, MyWorkPage.tsx, InboxPage.tsx, docs/research/15-work-items.md, docs/subsystems/15-work-items.md, docs/subsystems/15-inbox-mywork.md。

### T40 S18 Spaces 画布 + S19 工作流/云/软件工厂/Takeoff 核对
- role: worker-s18-s19
- files_owned: files_owned: shared/src/domain/canvases.ts, workflows.ts, backend/src/commands/canvases.ts, workflows.ts, frontend/src/features/canvas/**, frontend/src/features/workflows/**, frontend/src/features/softwareFactories/**, frontend/src/stores/canvasStore.ts, frontend/src/pages/TemplatesPage.tsx, WorkflowsPage.tsx, CloudProjectsPage.tsx, CloudWorkflowPage.tsx, SoftwareFactoriesPage.tsx, ProjectPage.tsx, TakeoffPage.tsx, DreamingPage.tsx, docs/research/18-canvas.md, 19-workflows.md, docs/subsystems/18-canvas.md, 19-workflows.md。

### T41 S23 首页/最近/搜索 + S24 年度回顾/产品更新/诊断/Dashboard 核对（S24 missing）
- role: worker-s23-s24
- files_owned: files_owned: shared/src/domain/search.ts, shared/src/domain/diagnostics.ts, backend/src/commands/search.ts, backend/src/commands/diagnostics.ts, frontend/src/features/home/**, frontend/src/features/search/**, frontend/src/features/yearInReview/**, frontend/src/features/productUpdates/**, frontend/src/features/diagnostics/**, frontend/src/pages/HomePage.tsx, RecentPage.tsx, SearchPage.tsx, HealthPage.tsx, DashboardPage.tsx, docs/research/23-home-search.md, 24-misc-features.md, docs/subsystems/23-home-search.md, 23-search.md, 24-misc-features.md。

### T42 S27 i18n + S28 遥测/特性开关/实验 + S41 模型提供商/LLM 核对（新建 research/41）
- role: worker-s27-s28
- files_owned: files_owned: frontend/src/lib/i18n.ts, frontend/src/lib/telemetry.ts, frontend/src/i18n/**, shared/src/domain/flags.ts, shared/src/domain/llm.ts, backend/src/commands/flags.ts, backend/src/commands/providers.ts, backend/src/llm/**, frontend/src/stores/featureFlagStore.ts, frontend/src/features/experiments/**, frontend/src/features/modelProviders/**, docs/research/27-i18n.md, 28-flags-telemetry.md, 新建 docs/research/41-llm-providers.md, docs/subsystems/27-i18n.md, 28-flags-telemetry.md, 41-llm-providers.md; 校对英文文案逐字来自 bundle。

### T43 S29–S31 后端核心/命令面/会话流式引擎/agent 核对
- role: worker-s29-s31
- files_owned: files_owned: backend/src/index.ts, backend/src/db.ts, backend/src/seed.ts, backend/src/agent/**, backend/src/commands/app.ts, backend/src/commands/core*.ts, backend/src/engine/**, shared/src/mock/**, docs/research/29-backend-core.md, 30-command-surface.md, 31-agent-engine.md, docs/subsystems/29-backend-core.md, 30-command-surface.md, 31-agent-engine.md。

### T44 S36–S40 + 仓库约定收尾（audit DOMAINS 41/42、INDEX、README、package.json/vitest.config.ts）
- role: worker-s36-s40-docs
- files_owned: files_owned: frontend/src/lib/native.ts, frontend/src/features/window/**, frontend/src/components/ui/**, frontend/src/components/feedback/**, tests/**（除 protocol.test.ts、onboarding-wave.test.ts、css-verify.test.ts）, scripts/**, tools/audit-coverage.mjs, package.json, vitest.config.ts, docs/research/ASSET-INVENTORY.md, docs/research/36-native-layer.md, 37-testing.md, 38-mock-data.md, 39-docs-audit.md, 40-visual-qa.md, docs/subsystems/13-canvas.md, 36-native-layer.md, 37-testing.md, 38-mock-data.md, 39-docs-audit.md, 40-visual-qa.md, docs/INDEX.md, docs/COVERAGE.md, docs/ISSUES.md, docs/PR.md, CHANGELOG.md, README.md, README-ZH.md; 在 tools/audit-coverage.mjs DOMAINS 注册 41 llm-providers 与 42 get-started 并重跑 --write-index；修正 README rebuilt/ 路径；核对 LICENSE/AGENTS.md/CLAUDE.md 与各子模块 README；合并后统一登记 ISSUES/PR。

## 验收
1) npm run typecheck、npm run build、npm test 全绿；npm run dev 可启动，访问 /onboarding 及含 OnboardingWaveCanvas 的页面无 addColorStop/Uncaught SyntaxError，渐变颜色由探针解析为 rgb 值（主题切换后重绘）。2) frontend/src/styles/original 下无哈希后缀 CSS 且无旧文件名引用残留（github-app-no-soure/ 除外）；index.css 可解析、导入顺序不变；tools/css-verify.mjs 通过；styles/original/README.md 由 T02 更新、styles/README.md 由 T07 更新。3) /get-started 独立路由可访问并渲染基于 bundle "Get Started"/UnifiedProjectOnboarding/OnboardingWaveCanvas 的界面，有可见入口，文案逐字来自 bundle。4) docs/research 与 docs/subsystems 覆盖 01–42（含新建 research/41、research+subsystems/42），tools/audit-coverage.mjs DOMAINS 含 41/42，docs/INDEX.md 无 missing；所有子模块目录有 README.md；LICENSE/README.md/README-ZH.md/AGENTS.md/CHANGELOG.md 齐全且 README 路径与实际目录一致。5) 每个 worker 在独立分支 commit+push 并创建 issue 与 PR，T30 汇总登记 docs/ISSUES.md 与 docs/PR.md。6) 无垃圾注释、无自创文案/主题令牌、无越界修改他人 files_owned；T01 不改 docs/research/07-auth.md，测试在 node 环境通过且不修改 vitest.config.ts。

## 正文计划
PLAN v2（30 tasks，全部并行/按依赖执行，每任务独占 files_owned；本版修正 v1 QA 指出的 6 点）

阶段 A 横切修复
- T01 OnboardingWaveCanvas 渐变修复：解析 CSS 变量为真实颜色后再调用 addColorStop。按原版 themeColorResolver-BoguscR3.js + resolvedCssColor-a8LsK6iP.js 的探针方案实现：创建隐藏探针 div#__invertocat_color_probe 追加到 document.documentElement，设置 probe.style.color = `var(<name>, <fallback>)` 后读取 getComputedStyle(probe).color（浏览器解析为 rgb(...)）；可选用 1x1 canvas getImageData 二次校验；对每个色值再经 fallback 归一化保证输出为合法 CSS 颜色（rgb()/rgba()/hex），绝不把 var(...) 传给 addColorStop。监听 document.documentElement 的 data-theme-source、data-color-mode、data-theme-tone、data-light-theme、data-dark-theme、data-high-contrast、data-color-vision-profile 属性变化（对应 frontend/src/stores/appStore.ts:114-133 与 settingsStore.ts:96-118 的写入）后重绘。测试不依赖 jsdom：把 var() 解析、探针读取、归一化拆为可注入依赖的纯函数（注入 fake document/getComputedStyle/canvas 上下文），在现有 vitest node 环境运行，断言输出匹配 /^rgba?\(/ 或 #hex 且主题切换后颜色更新；T01 不修改 vitest.config.ts/package.json。T01 不写 docs/research/07-auth.md（T11 独占），修复要点通过 board 转交 T11 写入 07 文档。
- T02 CSS 重命名：把 frontend/src/styles/original 下 30 个带哈希 CSS 全部改为可读领域名（映射见 SPEC §2），同步重写 index.css 的 @import 顺序（顺序语义不变）与 styles/original/README.md 清单；禁止改动任何 CSS 规则内容。仅拥有 frontend/src/styles/original/**（含 index.css、original/README.md）；不触碰 frontend/src/styles/README.md（归 T07）。
- T03 CSS 工具/文档引用同步：更新 tools/css-verify.mjs（兼容重命名后的文件名与基线旧名映射）、docs/CSS-REWRITE.md、新增 tests/css-verify.test.ts；其余 docs/research/*、docs/subsystems/*、模块 README 中的旧 CSS 名由对应领域 worker 在各自任务中同步（T05–T29）；T03 不触碰 tools/audit-coverage.mjs（归 T30）。
- T04 Get Started 独立界面：从 bundle HomeView-ChwOEFyF.js（"Get started" 清单标题 id=home-onboarding-checklist-title、sr-only "Getting started progress"）、UnifiedProjectOnboarding-BTZKBKnw.js、OnboardingWaveCanvasImpl、onboardingStore 抽取真实文案/结构，新建 features/getStarted/** 与 pages/GetStartedPage.tsx，在 router/routes.tsx 注册 /get-started 与 router/paths.ts 常量；页面内提供入口按钮，并通过 board 通知 T05 在壳层加可见入口。T04 同时新建 docs/research/42-get-started.md 与 docs/subsystems/42-get-started.md，T30 在 tools/audit-coverage.mjs 登记 42 并写入 docs/INDEX.md。

阶段 B 领域核对（每个 worker：读 bundle 对应 chunk → 对照现有 src 逐项修正功能/布局/主题/class/文案 → 更新 docs/research/NN 与 docs/subsystems/NN（含原版文件对照表、差异与修复记录）→ 确保模块目录有 README.md → 运行针对性 tsc --noEmit/测试 → commit/push/gh issue+PR）
- T05 S01 核心入口与壳层：frontend/src/App.tsx、frontend/src/main.tsx、frontend/src/shell/**（含 SidebarFooter/Nav 的 Get started 入口，承接 T04 通知）、docs 01。
- T06 S02 路由与导航/命令面板：frontend/src/router/index.ts、navConfig.ts、frontend/src/features/navigation/**（routes.tsx/paths.ts 归 T04）。
- T07 S03 CSS/字体/媒体与 UI 基础件：frontend/src/styles/README.md、frontend/src/assets/**、docs/research/03-design-system.md、docs/subsystems/03-design-system.md、docs/subsystems/03-css-formatting.md；更新 CSS 新文件名引用，核对资产路径无 404；不改 styles/original/**、components/ui/**。
- T08 S04 WS flat 协议：shared/src/protocol.ts、shared/src/commands.ts、shared/src/index.ts、frontend/src/protocol/**、backend/src/server.ts、backend/src/registry.ts、tests/protocol.test.ts、docs 04。
- T09 S05 状态层：frontend/src/lib/**（除 cssColor.ts、i18n.ts、telemetry.ts、native.ts）、frontend/src/stores/appStore.ts、uiStore.ts、docs 05。
- T10 S06 设置：shared/src/domain/settings.ts、backend/src/commands/settings.ts、features/settings/**、stores/settingsStore.ts、pages/SettingsPage.tsx、docs 06。
- T11 S07 登录/引导/账户：shared/src/domain/accounts.ts、backend/src/commands/accounts.ts、features/auth/**、features/onboarding/**（除 OnboardingWaveCanvas.tsx 归 T01）、stores/accountStore.ts、pages/OnboardingPage.tsx、docs 07。
- T12 S08 会话列表（补齐）：shared/src/domain/sessions.ts、backend/src/commands/sessions.ts、features/chats/**、stores/sessionStore.ts、pages/ChatsPage.tsx、GridPage.tsx、docs 08。
- T13 S09 会话详情（补齐）：features/conversation/**、pages/ChatDetailPage.tsx、docs 09。
- T14 S10 Composer/NewSession（补齐）：features/composer/**、pages/NewSessionPage.tsx、docs 10。
- T15 S11 工作区：shared/src/domain/workspaces.ts、backend/src/commands/workspaces.ts、backend/src/workspace/**、features/workspaces/**、features/workspacePicker/**、stores/workspaceStore.ts、pages/WorkspacesPage.tsx、WorkspaceDetailPage.tsx、docs 11、docs/subsystems/11-workspace-picker.md。
- T16 S12 终端与右侧面板：shared/src/domain/terminal.ts、backend/src/commands/terminal.ts、features/terminal/**、features/rightPanel/**、docs 12、docs/subsystems/12-right-panel.md。
- T17 S13 Git/Diff：shared/src/domain/git.ts、backend/src/commands/git.ts、features/diff/**、docs 13。
- T18 S14 Pull Requests：shared/src/domain/pullRequests.ts、backend/src/commands/pullRequests.ts、features/pullRequests/**、pages/PullsPage.tsx、PullDetailPage.tsx、docs 14。
- T19 S15 Issues/My Work/Inbox：shared/src/domain/workItems.ts、shared/src/domain/inbox.ts、backend/src/commands/workItems.ts、backend/src/commands/inbox.ts、features/workItems/**、features/myWork/**、pages IssuesPage/IssueDetailPage/MyWorkPage/InboxPage、docs 15、docs/subsystems/15-inbox-mywork.md。
- T20 S16 仓库与代码浏览（补齐）：shared/src/domain/repositories.ts、backend/src/commands/repositories.ts、features/repositories/**、stores/repositoryStore.ts、pages RepoLayoutPage/RepoCodePage/RepoCommitsPage/RepoCommitDetailPage/CommitsPage/CodePage/GroupPage/PreviewRepositoriesPage、docs 16。
- T21 S17 文件查看器/编辑器：shared/src/domain/files.ts、features/viewers/**、docs 17。
- T22 S18+S19 Spaces 画布宿主 + 工作流/云/软件工厂/Takeoff：shared/src/domain/canvases.ts、workflows.ts、backend/src/commands/canvases.ts、workflows.ts、features/canvas/**、features/workflows/**、features/softwareFactories/**、stores/canvasStore.ts、pages Templates/Workflows/CloudProjects/CloudWorkflow/SoftwareFactories/Project/Takeoff/Dreaming、docs 18、19。
- T23 S20 扩展/MCP/技能/连接器：shared/src/domain/extensions.ts、backend/src/commands/extensions.ts、features/extensions/**、stores/extensionStore.ts、pages/ExtensionsPage.tsx、docs 20。
- T24 S21+S22 语音/Dispatch + 通知/toast/弹层：shared/src/domain/voice.ts、notifications.ts、backend/src/commands/voice.ts、notifications.ts、features/voice/**、features/dispatch/**、features/notifications/**、stores/voiceStore.ts、notificationStore.ts、docs 21、22。
- T25 S23 首页/最近/搜索 + S24 年度回顾/产品更新/诊断/Dashboard（补齐）：shared/src/domain/search.ts、diagnostics.ts、backend/src/commands/search.ts、diagnostics.ts、features/home/**、features/search/**、features/yearInReview/**、features/productUpdates/**、features/diagnostics/**、pages HomePage/RecentPage/SearchPage/HealthPage/DashboardPage、docs 23、24、docs/subsystems/23-search.md。
- T26 S25+S26 浏览器预览与媒体 + Markdown/图表：shared/src/domain/browser.ts、backend/src/commands/browser.ts、features/browserPreview/**、features/media/**、features/markdown/**、features/charts/**、docs 25、26。
- T27 S27 i18n + S28 遥测/特性开关/实验 + S41 模型提供商/LLM：frontend/src/lib/i18n.ts、frontend/src/lib/telemetry.ts、frontend/src/i18n/**、shared/src/domain/flags.ts、shared/src/domain/llm.ts、backend/src/commands/flags.ts、backend/src/commands/providers.ts、backend/src/llm/**、frontend/src/stores/featureFlagStore.ts、frontend/src/features/experiments/**、frontend/src/features/modelProviders/**、docs 27、28、docs/subsystems/41-llm-providers.md、新建 docs/research/41-llm-providers.md。
- T28 S29+S30+S31 后端核心/命令面/会话引擎：backend/src/index.ts、db.ts、seed.ts、backend/src/agent/**、backend/src/commands/app.ts、backend/src/commands/core*.ts、backend/src/engine/**、shared/src/mock/**、docs 29、30、31。
- T29 S32+S33+S34+S35：frontend/src/features/activity/**、security/**、pulse/**、pages ActivityPage/SecurityPage/PulsePage、features/office/**、gists/**、invertocat/**、features/spaces/**、features/widgets/**、shared/src/domain/spaces.ts、shared/src/domain/github.ts、shared/src/domain/gists? （无则跳过）、backend/src/commands/spaces.ts、backend/src/commands/gists.ts、backend/src/commands/insights.ts、backend/src/github/**、pages/SpacesPage.tsx、docs 32、33、34、35。
- T30 S36–S40 + 仓库约定收尾：frontend/src/lib/native.ts、frontend/src/features/window/**、frontend/src/components/ui/**、frontend/src/components/feedback/**、tests/**（除 protocol.test.ts、onboarding-wave.test.ts、css-verify.test.ts）、scripts/**、tools/audit-coverage.mjs、package.json、vitest.config.ts、docs/research/36-40*.md、docs/subsystems/36-40*.md、docs/INDEX.md、docs/COVERAGE.md、docs/ISSUES.md、docs/PR.md、docs/research/ASSET-INVENTORY.md、docs/subsystems/13-canvas.md（删除或标注归档）、CHANGELOG.md、README.md、README-ZH.md。更新 tools/audit-coverage.mjs 的 DOMAINS 登记 41 llm-providers 与 42 get-started 并重生成 docs/INDEX.md 使 41/42 进入登记表；修复 README 中 rebuilt/ 过期路径；重跑 node tools/audit-coverage.mjs --write-index；检查 LICENSE/AGENTS.md/CLAUDE.md 齐全与各子模块 README。

全量文件唯一 owner 表（消除未归属）：
- frontend/src/main.tsx → T05
- features/modelProviders/** → T27；features/rightPanel/** → T16；features/widgets/** → T29；features/workspacePicker/** → T15
- backend/src/agent/** → T28；backend/src/github/** → T29；backend/src/llm/** → T27；backend/src/workspace/** → T15
- shared/src/domain/github.ts → T29；shared/src/domain/llm.ts → T27；shared/src/domain/inbox.ts → T19；shared/src/index.ts → T08
- backend/src/commands/gists.ts → T29；inbox.ts → T19；insights.ts → T29；providers.ts → T27
- package.json、vitest.config.ts → T30；tools/css-verify.mjs → T03；tools/audit-coverage.mjs → T30
- 跨领域 docs：docs/research/ASSET-INVENTORY.md → T30；docs/subsystems/13-canvas.md → T30；docs/subsystems/23-search.md → T25；docs/subsystems/41-llm-providers.md 与新建 docs/research/41-llm-providers.md → T27；docs/research/42-get-started.md 与 docs/subsystems/42-get-started.md → T04；docs/subsystems/03-css-formatting.md → T07；docs/subsystems/11-workspace-picker.md → T15；docs/subsystems/12-right-panel.md → T16；docs/subsystems/15-inbox-mywork.md → T19。
- 其余未提及的 backend/src/commands/*.ts 均已在 T10/T11/T12/T15/T16/T17/T18/T19/T20/T22/T23/T24/T25/T26/T27/T29 分配；如出现新增文件，按领域归对应任务，并在 board 报告。

验收总则：
1. npm run typecheck、npm run build、npm test 全绿；npm run dev 可启动。
2. 浏览器打开 /onboarding 及触发 OnboardingWaveCanvas 的页面控制台无 addColorStop/Uncaught SyntaxError；渐变实际使用解析后的 rgb 颜色而非永久兜底色。
3. frontend/src/styles/original 下无哈希文件名，index.css 全部导入可解析，tools/css-verify.mjs 通过。
4. /get-started 可访问且渲染原版 Get started 界面，入口可点击到达。
5. 40+2 份 research/subsystem 文档存在，docs/INDEX.md 登记 01–42 无 missing，子模块 README 齐全，无垃圾注释，无自创文案/主题色。
6. 每个 worker 已 commit、push 分支并创建 issue 与 PR；T30 汇总到 docs/ISSUES.md、docs/PR.md。

## 第九轮（R9，2026-12-30，30 编排）

目标：按用户图1–16 与文字完成 UI 保真修复，分 A/B/C 三域 26 个任务 + 4 个补齐/QA 编排，共 30 个编码 worker。

### A 域（S94，12 任务，docs/research|subsystems/94-*）
- R9-A-01 登录/设备码重做设计规范（1 个设计：docs 94-login-redesign，SPEC §1）
- R9-A-02 登录设计商讨 1（视觉/资产/布局评审，docs 94-login-review-1）
- R9-A-03 登录设计商讨 2（交互/流程/无障碍定稿，docs 94-login-review-2）
- R9-A-04 登录与设备码视觉实现 A：AuthBrandShell / AuthWaveBackdrop / authBrandIcons（Octocat）/ AccountDeviceCodeView（三步视觉）
- R9-A-05 登录页流程与次要路径实现 B：SignInPage 默认设备码主 CTA，浏览器 OAuth/企业/云端登录收进 Other sign-in options，GitHubBrowserLogin redirect_uri 失败提示
- R9-A-06 后端设备码默认流程 + 浏览器 OAuth redirect_uri 配置（GITHUB_OAUTH_REDIRECT_URI / GITHUB_OAUTH_CALLBACK_PORT）与错误码 github_oauth_redirect_uri_invalid
- R9-A-07 Add model provider 表单对齐（图2）+ Refresh catalog 选模型对话框（图9：默认全选/全不选/搜索/确认写回）
- R9-A-08 设置侧栏图标间距与行节奏统一（图6：h-8、size-4、gap-2、mt-2 first:mt-0）
- R9-A-09 会话状态栏重做（图8：圆环可点看上下文、模型切换菜单、去除 UUID 与 /No model）
- R9-A-10 i18n catalog 同步（R9-A 文案）
- R9-A-11 S94 登记：tools/audit-coverage.mjs DOMAINS、INDEX/COVERAGE、tests/r9a-conventions.test.ts
- R9-A-12 A 域视觉 QA（docs/qa/round9-auth/**、94-visual-qa）

### B 域（S95，12 任务，docs/research|subsystems/95-*）
- R9-B-01 修复会话消息列表滚轮回顶（图7）+ ChatDetailPage 底部状态栏（按 A SPEC §5 挂载 ConversationStatusBar）与回到最新按钮
- R9-B-02 对话行保真（图11）：唯一复制按钮+时间位置、换行/空行归一、Thought for Ns、图标尺寸（图10）
- R9-B-03 List dir/文件列表改为目录树（图11）+ Create +N 卡片
- R9-B-04 工具卡片与分组展开/收起 grid-template-rows 动画（图13）
- R9-B-05 mentions 触发修复、Library 文件选择弹层、按语言文件类型图标（图12）
- R9-B-06 输入栏视觉完美还原与 @ Library 集成（图12/14/15：chips、+ 与 @、麦克风、黑色发送按钮、placeholder/steered、底部状态）
- R9-B-07 CSS/class 合规审计与 56-conversation-css 文档同步
- R9-B-08 工具 diff 卡片与 DiffStat 还原（+93 统计、单一复制控件）
- R9-B-09 会话列表与工作区会话树/文件面板滚动与展示核对
- R9-B-10 i18n catalog 登记（对话/输入栏/工具卡片文案）
- R9-B-11 B 域文档 95、DOMAINS 95、模块 README、CHANGELOG 3.9.0、tests/r9b-conventions.test.ts
- R9-B-12 B 域集成契约测试与 docs/qa/round9/README.md

### C 域（S96，2 任务，docs/research|subsystems/96-*）
- R9-C-01 修复 Pull requests 页签（Open/Closed/Merged/All）与搜索框/顶部按钮重叠（图16）
- R9-C-02 修复桌面标题栏双击最大化/还原

### 补齐编排（30 个编码 worker 中的 4 个）
- R9-D-01 MCP/模型提供商相关回归核对与补齐（读 bundle 核对）；并在 A-07 完成后验收对话框默认勾选/搜索/取消行为
- R9-D-02 round9 全局回归测试：typecheck、目标 vitest、build、docs 审计（audit-coverage --write-index）、css-verify
- R9-D-03 ISSUES.md / PR.md / README / README-ZH / CHANGELOG 汇总与 issue 收集
- R9-D-04 视觉终验：收集截图证据并列残余差异（只读）

流程：规划（planner-auth / planner-conv / 指挥官 C 域）→ 协调者代行 QA 评审（pass 78，用户要求跳过独立 QA）→ approve(merge) → 30 worker（分支 feat/r9*，只改 files_owned，commit+push+gh issue/PR，board @指挥官 汇报）→ 协调者合并、全量验证、登记 ISSUES/PR。

验收总则：
1. 图1/5 登录与设备码页有 GitHub 品牌元素且默认设备码登录；图2 表单对齐；图9 模型对话框；图6 侧栏节奏；图8 状态栏可看上下文/切模型；后端认证测试通过。
2. 图7 滚动不回顶；图10 图标尺寸；图11 唯一复制/无多余空行/目录树；图12 Library+@+语言图标；图13 折叠动画；图14/15 输入栏一致。
3. 图16 PR 页签不重叠；标题栏双击最大化/还原。
4. npm run typecheck && npm run build && npm test 通过；docs 94/95/96 登记且 INDEX 无 missing；ISSUES/PR 记录。
