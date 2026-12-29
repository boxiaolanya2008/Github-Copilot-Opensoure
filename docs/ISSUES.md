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
| #70 | R2-30: 仓库约定与文档登记收尾（S43–S47 登记、ISSUES/PR、CHANGELOG、README） | closed | P2 | 2026-12-29 | audit-coverage DOMAINS 登记 S43–S47 并重生成 INDEX/COVERAGE（S43–S47 暂 missing，随分支合并转 complete）；CHANGELOG [3.2.0]；README/README-ZH 补 /sign-in /onboarding /get-started、云端页面与 CLOUD_API_BASE；package.json 3.2.0；LICENSE/AGENTS.md/CLAUDE.md 核对。PR #72。 |
