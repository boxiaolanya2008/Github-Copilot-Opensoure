# PLAN v2 — 全部推翻后的 40 人忠实还原

## 背景
v1 的 40 个成员自创了一套界面/主题/英文导航，与原版 `github-exe-extracted`（GitHub Copilot 桌面端，Tauri WebView）差距巨大。
用户要求全部推翻，用 40 个编排成员（同一 DeepSeek 模型）**边读原版源码边写**，还原结果必须与原版界面一致。

## 做法
1. 已清空 v1 的 `shared/ backend/ frontend/ tests/ scripts/ tools/` 源码与文档，只保留：工作区约定文件、原版素材、原版 CSS 副本
   （`frontend/src/styles/original/`）、原版静态素材副本（`frontend/public/`）、原版 `index.html`（入口改为 `/src/main.tsx`）、
   新的最小基线（workspaces 配置、flat WS 协议类型/客户端、最小后端 server/registry/db、最小前端 main/App/router、脚本
   `scripts/dev.mjs`、`scripts/serve-original.mjs`、`scripts/screenshot.mjs`）。
2. 40 个成员 `redo-01..redo-40` 按领域分工，先读 `github-app-no-soure/files/github-exe-extracted/` 中对应源文件（导出/JSX/class 名/字符串），
   再直接把忠实还原的代码写入主目录各自 `files_owned`。所有视觉以原版 CSS + DOM + 文案为准（见 `docs/SPEC.md` v2）。

## 40 任务分工
| 任务 | 成员 | 领域 | 主要写入 |
|---|---|---|---|
| R01 | redo-01 | 原版壳层（TitleBar/图标栏/侧栏/Projects/Sessions 区/Outlet 布局） | frontend/src/App.tsx, frontend/src/shell/** |
| R02 | redo-02 | 原版路由与导航（全部路径、命令面板、快捷键、NotFound） | frontend/src/router/**, features/navigation/** |
| R03 | redo-03 | 原版 CSS/字体/图标整合（22 CSS 顺序、资源 404 排查、主题变量） | frontend/src/styles/**, frontend/src/assets/** |
| R04 | redo-04 | 原版 WS flat 协议（shared protocol/commands、frontend client、backend server/registry、测试） | shared/src/protocol.ts, shared/src/commands.ts, frontend/src/protocol/**, backend/src/{server,registry}.ts |
| R05 | redo-05 | 状态层（store 框架、appStore/UI store、连接状态、原版 store 映射） | frontend/src/lib/**, frontend/src/stores/{appStore,uiStore}.ts |
| R06 | redo-06 | 设置（原版设置分区、控件、持久化 RPC） | shared/src/domain/settings.ts, backend/src/commands/settings.ts, frontend/src/features/settings/**, stores/settingsStore.ts, pages/SettingsPage.tsx |
| R07 | redo-07 | 登录/引导/账户（设备码、企业主机、账户切换） | shared/src/domain/accounts.ts, backend/src/commands/accounts.ts, frontend/src/features/auth/**, features/onboarding/**, stores/accountStore.ts, pages/OnboardingPage.tsx |
| R08 | redo-08 | 会话列表/侧栏 Sessions 区/Grid + 会话 RPC | shared/src/domain/sessions.ts, backend/src/commands/sessions.ts, frontend/src/features/chats/**, stores/sessionStore.ts, pages/ChatsPage.tsx, pages/GridPage.tsx |
| R09 | redo-09 | 会话详情/对话时间线（消息气泡、工具调用折叠行、思考行、模型变更行） | frontend/src/features/conversation/**, frontend/src/pages/ChatDetailPage.tsx |
| R10 | redo-10 | Composer 输入框（Delegate a task、/ 命令、@ 文件、模型选择、背景/产物行）与 NewSessionPage | frontend/src/features/composer/**, frontend/src/pages/NewSessionPage.tsx |
| R11 | redo-11 | 工作区（WorkspaceView 布局、标签、右侧抽屉） | shared/src/domain/workspaces.ts, backend/src/commands/workspaces.ts, frontend/src/features/workspaces/**, stores/workspaceStore.ts, pages/WorkspacesPage.tsx, pages/WorkspaceDetailPage.tsx |
| R12 | redo-12 | 终端（原版 TerminalPane 结构/样式 + 模拟 shell 后端） | shared/src/domain/terminal.ts, backend/src/commands/terminal.ts, frontend/src/features/terminal/** |
| R13 | redo-13 | Git/Diff（DiffSurface/DiffViewer 原版结构与样式） | shared/src/domain/git.ts, backend/src/commands/git.ts, frontend/src/features/diff/** |
| R14 | redo-14 | Pull Requests（原版列表/详情/评审/检查） | shared/src/domain/pullRequests.ts, backend/src/commands/pullRequests.ts, frontend/src/features/pullRequests/**, pages/PullsPage.tsx, pages/PullDetailPage.tsx |
| R15 | redo-15 | Issues / My Work / Inbox | shared/src/domain/workItems.ts, backend/src/commands/workItems.ts, frontend/src/features/workItems/**, features/myWork/**, pages/IssuesPage/IssueDetailPage/MyWorkPage/InboxPage.tsx |
| R16 | redo-16 | 仓库与代码浏览（Repo 布局/代码/提交/分组/预览页） | shared/src/domain/repositories.ts, backend/src/commands/repositories.ts, frontend/src/features/repositories/**, stores/repositoryStore.ts, pages/Repo*.tsx, pages/CommitsPage/CodePage/GroupPage/PreviewRepositoriesPage.tsx |
| R17 | redo-17 | 文件查看器/编辑器（CodeFileEditor/MarkdownFileEditor 原版 DOM） | shared/src/domain/files.ts, frontend/src/features/viewers/** |
| R18 | redo-18 | Spaces/画布宿主（SpaceView/AppCanvasView/ExtensionCanvas 原版结构） | shared/src/domain/canvases.ts, backend/src/commands/canvases.ts, frontend/src/features/canvas/**, stores/canvasStore.ts |
| R19 | redo-19 | 工作流/云项目/软件工厂/Takeoff（8 个页面） | shared/src/domain/workflows.ts, backend/src/commands/workflows.ts, frontend/src/features/workflows/**, features/softwareFactories/**, 对应 pages |
| R20 | redo-20 | 扩展/MCP/技能/连接器 | shared/src/domain/extensions.ts, backend/src/commands/extensions.ts, frontend/src/features/extensions/**, stores/extensionStore.ts, pages/ExtensionsPage.tsx |
| R21 | redo-21 | 语音与 Dispatch | shared/src/domain/voice.ts, backend/src/commands/voice.ts, frontend/src/features/voice/**, stores/voiceStore.ts |
| R22 | redo-22 | 通知/toast/全局弹层（原版 toast/dialog 结构） | shared/src/domain/notifications.ts, backend/src/commands/notifications.ts, frontend/src/stores/notificationStore.ts, features/notifications/**, components/feedback/** |
| R23 | redo-23 | 首页/最近/搜索 | shared/src/domain/search.ts, frontend/src/features/home/**, features/search/**, pages/HomePage/RecentPage/SearchPage.tsx |
| R24 | redo-24 | 年度回顾/产品更新/诊断与 Dashboard/Health | shared/src/domain/diagnostics.ts, backend/src/commands/diagnostics.ts, frontend/src/features/yearInReview/**, productUpdates/**, diagnostics/**, pages/HealthPage.tsx, pages/DashboardPage.tsx |
| R25 | redo-25 | 浏览器预览与媒体组件 | shared/src/domain/browser.ts, backend/src/commands/browser.ts, frontend/src/features/browserPreview/**, features/media/** |
| R26 | redo-26 | Markdown 渲染与图表 | frontend/src/features/markdown/**, features/charts/** |
| R27 | redo-27 | 原版文案抽取与 i18n 基础设施（en 默认，文案逐字来自 bundle） | frontend/src/lib/i18n.ts, frontend/src/i18n/** |
| R28 | redo-28 | 遥测/特性开关/实验 | shared/src/domain/flags.ts, backend/src/commands/flags.ts, frontend/src/lib/telemetry.ts, stores/featureFlagStore.ts, features/experiments/** |
| R29 | redo-29 | 后端核心（db/registry/seed/命令加载/启动、通用记录存储） | backend/src/index.ts, backend/src/db.ts, backend/src/seed.ts, backend/src/commands/app.ts |
| R30 | redo-30 | 后端原版命令面（从 bundle 抽取命令清单，实现 bootstrap/会话/账户等核心命令 + 响应形状） | shared/src/commands.ts, backend/src/commands/core*.ts, docs/subsystems/30-*.md |
| R31 | redo-31 | 后端会话流式引擎（原版 session_event 语义） | backend/src/engine/** |
| R32 | redo-32 | 活动/安全/脉冲页面 | frontend/src/features/activity/**, security/**, pulse/**, pages/ActivityPage/SecurityPage/PulsePage.tsx |
| R33 | redo-33 | 后端 PR/Issue/仓库命令 | backend/src/commands/pullRequests.ts, workItems.ts, repositories.ts（与 R14/15/16 协调：若已被占，则只补后端实现文件? 见说明） |
| R34 | redo-34 | 办公文档画布（Office/PPTX/DOCX/Gist/Invertocat） | frontend/src/features/office/**, features/gists/**, features/invertocat/** |
| R35 | redo-35 | 空间与小组件 | shared/src/domain/spaces.ts, backend/src/commands/spaces.ts, frontend/src/features/spaces/**, pages/SpacesPage.tsx |
| R36 | redo-36 | 原生桌面仿真（剪贴板/缩放/窗口标题/文件对话框） | frontend/src/lib/native.ts, frontend/src/features/window/** |
| R37 | redo-37 | 验证基建（冒烟脚本、截图对比、测试、路由核验） | tests/**, scripts/smoke-*.mjs, vitest 配置 |
| R38 | redo-38 | Mock 数据与种子工厂 | shared/src/mock/** |
| R39 | redo-39 | 文档与覆盖审计 | docs/COVERAGE.md, docs/INDEX.md, tools/audit-coverage.mjs（放 tools/）, CHANGELOG.md |
| R40 | redo-40 | 原版视觉 QA 与部件补齐（与原版截图逐页对照，修差异） | frontend/src/components/ui/**, docs/research/40-visual-qa.md |

协调约定：路由文件与共享入口由 R02 维护；页面文件由各领域成员创建；后端命令模块按 `backend/src/commands/<domain>.ts` 自动加载（文件名冲突时用领域唯一名）。
