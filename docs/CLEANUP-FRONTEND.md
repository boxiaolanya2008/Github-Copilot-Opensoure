# CLEANUP-FRONTEND — 前端虚拟/演示数据审计与清理清单

依据 `docs/RUNTIME-SPEC.md` 第 6 节：前端不得保留假回退数据（假安全告警、假脉冲、假图表、假仓库、假用户、假模型、假会话、空态伪装成有数据等）。
审计范围：`frontend/src/**`（截至 2026-12-29 本次扫描快照）。
归属按 `docs/PLAN.md` R01–R40 与看板 feature 分工映射（功能补全成员 `feat-01..feat-30`）。

## 1. 审计方法

```bash
# 关键字特征
grep -rnEi "demo|seed|mock|fake|fallback|sample|示例|DEMO_|MOCK_" frontend/src --include=*.ts --include=*.tsx
# 假身份 / 假仓库 / 假组织特征
grep -rnE "octocat|octo-org|The Octocat|github-samples|hello-world|demo-|DEFAULT_VIEWER_LOGIN" frontend/src --include=*.ts --include=*.tsx
```

排除项（非虚拟数据，保留）：`ErrorBoundary.fallback` 属性、`Thumbnail.fallback`、`BrowserTabIcon.fallbackIcon`、`diff` 的 `var(--terminal-ansi-*, fallback)`、`i18n/format.ts` 类型定义、`features/voice/voiceService.ts` 的 `sampleRate/samples` 字段名、`features/diagnostics/**` 的真实采样（`sampledAt/frameSampleCount`）、`lib/native.ts` 的原生桌面仿真层（T36 设计）、`FALLBACK_APP_VERSION = '0.2.0'`（与根/前端 `package.json` 版本一致）。

## 2. 本成员（clean-02）自有文件清理结果

自有范围：`frontend/src/lib/**`、`frontend/src/stores/appStore.ts`、`frontend/src/stores/uiStore.ts`、`frontend/src/components/**`。

扫描结论：**未发现**虚拟/演示数据、假兜底数据、硬编码假用户（如 `The Octocat`）、假会话/假仓库/假计数。唯一改动：应用户/feat-28 请求清理了 `lib/telemetry.ts` 中无人使用的本地伪造遥测事件缓冲（见下表）。

| 文件 | 检查项 | 结论 |
|---|---|---|
| `frontend/src/lib/store.ts` | 通用 store/useStore/persisted store | 无假数据 |
| `frontend/src/lib/utils.ts` | 日期/字节/防抖工具 | 无假数据 |
| `frontend/src/lib/native.ts` | 桌面仿真层（剪贴板/窗口/缩放/对话框/热键） | 仿真命令属于 T36 原生桌面仿真设计，非应用虚拟数据；`FALLBACK_APP_VERSION='0.2.0'` 与 `package.json` 一致 |
| `frontend/src/lib/i18n.ts` | 翻译门面 | 无假数据（归 feat-28，按要求未改） |
| `frontend/src/lib/telemetry.ts` | 遥测工具 | 应 feat-28 要求已清理：删除无人使用的 `localEvents` 本地伪造事件缓冲、`LOCAL_BUFFER_LIMIT`、`localSequence` 及 `getLocalTelemetryEvents`/`clearLocalTelemetryEvents` 导出；`track()` 仅 fire-and-forget 发后端 `telemetry_track`（不带本地生成的假 id/假 time），返回 `null`；`loadRecentTelemetry` 只读后端记录 |
| `frontend/src/stores/appStore.ts` | 主题/设置/应用状态 | 无假数据；账户初始为空数组/未登录态 |
| `frontend/src/stores/uiStore.ts` | 侧栏/命令面板/右侧面板/toast | 无假数据 |
| `frontend/src/components/**` | `feedback/*` `ui/*` 基础组件 | 无假数据；`Avatar` 无 src 时显示首字母占位而非假用户 |

## 3. 前端其余模块待清理清单

### 3.1 活动 / 脉冲 / 安全（归属 feat-20，T32）

| # | 位置 | 问题 | 建议 |
|---|---|---|---|
| 1 | `features/activity/activityData.ts:67-88` | `demoWeekCount` / `demoActivityWeeks` 用线性同余生成假活动热力图周数据 | 删除函数，无数据返回空周数组 |
| 2 | `features/activity/activityData.ts:123-128` | `loadRepositoryActivity` catch/空结果回退 `demoActivityWeeks()`，并标 `source:'demo'` | 回退为空 `weeks: []` 或错误态 |
| 3 | `features/activity/activityData.ts:131-154` | `DEMO_ACTIVITY_TEMPLATES`（`octo-org/copilot-desktop` 假仓库、假提交/PR/Issue/Release）与 `demoRecentActivity` | 删除模板与函数 |
| 4 | `features/activity/activityData.ts:190-194` | `loadRecentActivity` catch/空结果回退 `demoRecentActivity` | 返回空列表 + 错误提示 |
| 5 | `features/activity/activityData.ts:51,56` | `source: 'backend' \| 'demo'` 类型 | 收敛为 `'backend'`（或移除 source） |
| 6 | `features/activity/index.ts:8-9` | 导出 `demoActivityWeeks` / `demoRecentActivity` | 移除导出 |
| 7 | `pages/ActivityPage.tsx:7,48` | 活动数据未就绪时回退 `demoActivityWeeks()` | 改为真实空态 |
| 8 | `features/pulse/PulseWidgets.tsx:6,121` | 图表回退 `demoActivityWeeks()` | 改为空图表/空态 |
| 9 | `features/pulse/pulseData.ts:44-72` | `DEMO_ISSUES`（`demo-issue-*`、`octo-org/copilot-*`、`octocat/mona/hubot`） | 删除 |
| 10 | `features/pulse/pulseData.ts:74-...` | `DEMO_PULL_REQUESTS`（`demo-pr-482` 等、`octocat`） | 删除 |
| 11 | `features/pulse/pulseData.ts:146-153,162-169` | `demoPulseData` 与空结果回退假 PR/Issue | 空即空态，删 `source:'demo'` |
| 12 | `features/pulse/pulseData.ts:171-173` | `pulseStorageKey` 默认 `octo-org/copilot-desktop` | 改为无 scope 时统一 `global` 键 |
| 13 | `features/security/securityData.ts:20` | `DEMO_REPOS = ['octo-org/copilot-desktop', ...]` 假仓库 | 删除 |
| 14 | `features/security/securityData.ts:22-28` | `demoSecurityTarget` 无 owner/repo 时回退 `octo-org/copilot-desktop` | 无目标时显示选择仓库/未登录态 |
| 15 | `features/security/securityData.ts:31-...` | `demoSecurityRows` 假 secret/code-scanning 告警 | 删除 |
| 16 | `features/security/securityData.ts:209-234` | `loadSecurityAlerts` 空/错误/catch 回退 `demo()` | 返回空 + 真实错误原因 |
| 17 | `features/security/securityData.ts:15` | `source: 'backend' \| 'demo'` 类型 | 收敛 |
| 18 | `features/security/index.ts:22-23` | 导出 `demoSecurityRows` / `demoSecurityTarget` | 移除导出 |

### 3.2 办公画布 / Gist（归属 feat-26，T34）

| # | 位置 | 问题 | 建议 |
|---|---|---|---|
| 19 | `features/office/demoData.ts:11-330` | `DEMO_WORKBOOK`（`Quarterly plan.xlsx`）、`DEMO_DOCUMENT`、`DEMO_DECK`、`DEMO_*_ARTIFACT`（`sessionId:'demo-session'`、`C:\Users\demo\...`）、`createDemoArtifact` | 删除整个 `demoData.ts`；空文档/空白工作簿代替 |
| 20 | `features/office/index.tsx:13-20` | 公共导出所有 `DEMO_*` 与 `createDemoArtifact` | 移除导出 |
| 21 | `features/office/OfficeCanvasHost.tsx:2,30` | `artifact ?? createDemoArtifact(type)` 假文档回退 | 空文档状态 |
| 22 | `features/office/WordEditor.tsx:3,75` | `artifact ?? DEMO_WORD_ARTIFACT` | 空文档 |
| 23 | `features/office/DocxEditableCanvas.tsx:3,70` | `artifact ?? DEMO_WORD_ARTIFACT` | 空文档 |
| 24 | `features/office/PptxSlideCanvas.tsx:2,72` | `artifact ?? DEMO_POWERPOINT_ARTIFACT` | 空白幻灯片 |
| 25 | `features/office/SpreadsheetCanvas.tsx:2,69` | `artifact ?? DEMO_EXCEL_ARTIFACT` | 空白工作簿 |
| 26 | `features/gists/demoGists.ts:3+` | `DEMO_GISTS`（owner `mona`、`gist-canvas-snippets`、假 `gist.github.com` URL 与源码内容） | 删除文件；接真实 Gists API 或空态 |
| 27 | `features/gists/GistsCanvas.tsx:3,98` | 默认状态 `initialGists ?? DEMO_GISTS` | 默认空数组 + 加载/空/未登录态 |
| 28 | `features/gists/index.tsx:2` | 导出 `DEMO_GISTS` | 移除导出 |

### 3.3 工作流 / 云项目 / 软件工厂（归属 feat-21，T19）

| # | 位置 | 问题 | 建议 |
|---|---|---|---|
| 29 | `features/workflows/CloudProjectsView.tsx:13-17,154` | `SUGGESTED_REPOSITORIES` 假仓库 `octocat/github-app|docs|website`，初始列表即假仓库 | 初始空，来自真实仓库列表/登录引导 |
| 30 | `features/workflows/TemplatesContent.tsx:13-46` | `SKILLS` 硬编码假技能（`skill_issue_triage` 等，绑定 `octocat/github-app`） | 删除或接真实技能扫描 |
| 31 | `features/workflows/TemplatesContent.tsx:48,182` | 默认 repository 硬编码 `{ owner: 'octocat', name: 'github-app' }` | 未选仓库时为空并提示选择 |
| 32 | `features/workflows/WorkflowDialog.tsx:117` | 创建 workflow 默认 `{ owner: 'octocat', name: 'github-app' }` | 必填校验，不用假默认值 |
| 33 | `features/workflows/WorkflowsGallery.tsx:460` | 硬编码链接 `/dreaming/octocat/personal/dr_personal_1` | 改为真实 dreaming 列表/路由（无数据空态） |
| 34 | `features/softwareFactories/SoftwareFactoryView.tsx:55,279` | `proposal.proposedBy?.login ?? 'octocat'` 假作者兜底 | 缺失时显示 `Unknown` 或不显示 |
| 35 | `shared/src/domain/workflows.ts:478-...`（跨层参考） | `PROJECT_TEMPLATES` / `AUTOMATION_TEMPLATES` 静态目录 | 由 feat-21 决定是否保留为模板（须明确非用户数据）；UI 不能预填假仓库 |

### 3.4 Issues / 工作项（归属 feat-05，T15）

| # | 位置 | 问题 | 建议 |
|---|---|---|---|
| 36 | `features/workItems/CreateIssueDialog.tsx:4,93-96` | 指派人候选注入假 viewer `The Octocat`（`DEFAULT_VIEWER_LOGIN` + 假头像） | 来自真实 `@me` / viewer 账户；未登录不显示 |
| 37 | `features/workItems/CreateIssueDialog.tsx:276` | `@me` 过滤依赖 `DEFAULT_VIEWER_LOGIN` | 改为真实 viewer login |
| 38 | `features/workItems/IssueDetailView.tsx:5,243` | 评论框头像固定用 `DEFAULT_VIEWER_LOGIN`（octocat） | 用当前登录账户头像，未登录显示占位 |
| 39 | `shared/src/domain/workItems.ts:191,230,313`（跨层参考） | `DEFAULT_VIEWER_LOGIN = 'octocat'` 及默认参数 | 改为调用方传入真实 viewer，无默认真人 |

### 3.5 仓库与代码浏览（归属 feat-03，T16）

| # | 位置 | 问题 | 建议 |
|---|---|---|---|
| 40 | `features/repositories/StandaloneRepositoryShell.tsx:16` | `pickDefaultRepository` 优先挑 `octocat/hello-world` 假仓库 | 直接取 `repositories[0]`，无仓库显示空态/登录引导 |

### 3.6 登录 / 引导（归属 feat-01，T07）

| # | 位置 | 问题 | 建议 |
|---|---|---|---|
| 41 | `pages/OnboardingPage.tsx:26-30` | `SAMPLE_REPOSITORIES` 假仓库 `github-samples/hello-world|todo-app|notes` | 改用真实 `list_repositories`；未登录展示登录引导 |
| 42 | `pages/OnboardingPage.tsx:558-707` | 基于 `SAMPLE_REPOSITORIES` 的假样本勾选 UI 与文案（`Show sample repositories`） | 删除假样本选择，改为真实仓库选择 |

### 3.7 Composer 输入框（归属 feat-09，T09）

| # | 位置 | 问题 | 建议 |
|---|---|---|---|
| 43 | `features/composer/MessageComposer.tsx:62-63,95-96` | `FALLBACK_MODELS`（假 `Default` 模型）与 `FALLBACK_ENVIRONMENTS`（假 `Computer` 环境） | 无模型时显示“去设置配置 provider”空态，不显示假模型 |

### 3.8 语音 / Dispatch（归属 feat-23，T21）

| # | 位置 | 问题 | 建议 |
|---|---|---|---|
| 44 | `features/voice/voiceService.ts:32-46` | `invokeOrFallback`：后端命令异常时静默回退本地假实现 | 只在后端不可用时明确报错/空态；不要吞掉 `WsCommandError` 之外的失败并伪造成功 |
| 45 | `features/voice/voiceService.ts:47,59-64` | `localModels` 复制 `VOICE_DEFAULT_MODELS`，`fetchVoiceModels` 回退假模型目录（含 `isDownloaded:true/isLoaded:true`） | 后端无数据返回空数组并提示 |
| 46 | `features/voice/voiceService.ts:66-96` | `downloadVoiceModel` / `deleteVoiceModel` 本地假状态切换 | 调真实后端或报不支持 |
| 47 | `features/voice/voiceService.ts:98-120` | `listVoiceInputDevices` / `testVoiceInputDevice` 返回假设备与假测试结果（`rms 0.112`、`peak 0.418`、`signalDetected:true`） | 使用真实 `navigator.mediaDevices` 或报不支持 |
| 48 | `features/voice/voiceService.ts:126-140` | 语言列表、麦克风权限 `'granted'`、打开系统设置 `{ ok:true }` 均为假成功 | 真实 Browser API/明确错误 |
| 49 | `features/voice/voiceService.ts:149-327` | `startSession` / 转写 / dispatch / history / lease 等大量 `invokeOrFallback` 假本地状态（假转写与假历史） | 删除本地假实现；后端无命令时提示不支持 |
| 50 | `shared/src/domain/voice.ts:426-452`（跨层参考） | `VOICE_DEFAULT_MODELS`（标 `isDownloaded:true`）、`VOICE_DEFAULT_INPUT_DEVICES`（假 `builtin microphone`） | 改为空目录/真实设备枚举 |
| 51 | `features/voice/voiceIntro.ts:9-36` | `VOICE_CONTROL_INTRO_EXAMPLES` / `TRIAL_EXAMPLES` / `DRAFT_SAMPLES` 示例文案 | 低优先级：疑似原版 UI 示例文案，需对照 bundle 确认；若为自造示例则删除 |

### 3.9 Git / Diff（归属 feat-24，T12）

| # | 位置 | 问题 | 建议 |
|---|---|---|---|
| 52 | `features/diff/DiffViewer.tsx:53` | 默认 prop `workspaceId = 'demo'` | 去掉默认值；缺 workspace 显示真实空态 |

### 3.10 诊断 / Dashboard / 年度回顾（归属 feat-27，T24）

| # | 位置 | 问题 | 建议 |
|---|---|---|---|
| 53 | `pages/DashboardPage.tsx:6-7,72-77` | `DEFAULT_OWNER='github-samples'`、`DEFAULT_REPO='task-dashboard'` 假仓库 owner/repo 兜底 | 无路由 owner/repo 时取真实默认仓库或空态 |

### 3.11 其他模块核查结论（未发现需清理的虚拟数据）

- `features/home/**`、`pages/HomePage.tsx`、`pages/RecentPage.tsx`（feat-16）：已为真实数据/原版文案，未发现假列表。
- `features/search/**`、`pages/SearchPage.tsx`（feat-17）：`searchData.ts` 只解析真实 `wsInvoke` 结果；最近项来自本地 localStorage。
- `features/chats/**`、`stores/sessionStore.ts`、`pages/ChatDetailPage.tsx`（feat-08/09）：无假会话种子。
- `features/notifications/**`、`stores/notificationStore.ts`（feat-15）：无假通知种子。
- `features/extensions/**`、`stores/extensionStore.ts`（feat-18）：前端无内置假扩展；`FeaturedSection` 数据来自 `@shared/domain/extensions`。
- `features/canvas/**`、`features/widgets/**`、`stores/canvasStore.ts`（feat-22）：`BUILTIN_CANVAS_IDS`/`BUILTIN_WIDGET_KINDS` 为真实能力目录，非假数据。
- `features/yearInReview/YearInReviewSnow.tsx:52-55`：固定 seed 仅用于雪花粒子布局，非业务数据。
- `features/settings/**`、`stores/settingsStore.ts`（feat-14）：`fallback` 为主题回调色兜底，非假数据。
- `features/diagnostics/**`（feat-27）：真实采样指标，无假数据。
- `features/auth/enterpriseUrl.ts:24`、`features/settings/views/NetworkSettingsView.tsx:81`：`example.ghe.com` / `proxy.example.com` 为输入框占位示例，非数据。

## 4. 跨层（shared/backend）关联参考（不在前端自有范围，供 clean-01 / 对应成员处理）

| 位置 | 问题 | 建议归属 |
|---|---|---|
| `backend/src/commands/spaces.ts:156-350` | 大量 `DEMO_REPOS`/`octocat`/`mona`/`hubot`/假部署与假 PR 列表 | clean-01 / feat-22 |
| `backend/src/commands/diagnostics.ts:90,147-148,367-418,514-518,667` | 假 `octocat`/`github-samples` 日志、事件、仓库统计 | clean-01 / feat-27 |
| `backend/src/commands/flags.ts:112` | `accountId ?? 'octocat'` | clean-01 / feat-28 |
| `backend/src/commands/git.ts:385` | `repository: 'octocat/hello-world'` | clean-01 / feat-24 |
| `backend/src/commands/core.ts:108` | `BUILTIN_MODELS` 静态模型目录 | feat-07 / clean-01 |
| `shared/src/domain/flags.ts:312` | `SEED_EXPERIMENTS` 预置实验 | feat-28 / clean-01 |
| `shared/src/domain/workItems.ts:191` | `DEFAULT_VIEWER_LOGIN='octocat'` | feat-05 |
| `shared/src/domain/voice.ts:426-452` | 默认语音模型/设备假数据 | feat-23 |

## 5. 看板通知记录

- 待发送：将本清单按归属通知 feat-20 / feat-26 / feat-21 / feat-05 / feat-03 / feat-01 / feat-09 / feat-23 / feat-24 / feat-27 与 @指挥官。

## 6. 复查收敛记录

- 首轮扫描（本文件第 2–3 节）共记录前端待清理项 **53 条**，跨层参考 **8 条**。
- 本成员自有文件（`lib/**`、`appStore.ts`、`uiStore.ts`、`components/**`）：**0 条**需清理。
- 复查（同轮稍后，成员并行落盘中）：
  - 已收敛：#19–#25（feat-26 已删除 `features/office/demoData.ts`，`office/index.tsx` 改为导出 `blankArtifact`/`officeDocumentStorage`，四个画布改为空白文档）；#36、#37（feat-05 已移除 `CreateIssueDialog.tsx` 的 `The Octocat` 假指派人注入）。
  - 已收敛（后续）：#40（feat-03 确认并核实 `StandaloneRepositoryShell.tsx` 已移除 `octocat/hello-world` 偏好，`features/repositories/**` grep `octocat|hello-world` 0 命中，无 demo 回退）；#26–#28（feat-26 已删除 `features/gists/demoGists.ts`，`GistsCanvas.tsx`/`gists/index.tsx` 不再引用 `DEMO_GISTS`，改为 `gistsApi.ts` 调真实 `gists_list/gists_create/gists_update/gists_delete`，含加载/空/未登录/错误态；核实 `features/gists/**` 无 `DEMO_GISTS|demoGists` 引用）。
  - 已收敛（后续）：#38–#39（feat-05 已移除 `IssueDetailView.tsx` 的 `DEFAULT_VIEWER_LOGIN`，评论头像改用 accountStore 当前账户/占位圆点；`shared/src/domain/workItems.ts` 删除 `DEFAULT_VIEWER_LOGIN='octocat'`，`viewerLogin` 默认空串且无 viewer 时 `@me` 跳过匹配；`backend/src/commands/workItems.ts` 使用 active account 登录名；核实 `features/workItems/**`、`shared/src/domain/workItems.ts`、`backend/src/commands/workItems.ts` grep 0 命中）。
  - 已收敛（后续）：#29–#35（feat-21 已清理 workflows/softwareFactories：`CloudProjectsView`/`CloudWorkflowView`/`DreamRunView`/`ProjectShellView`/`TakeoffProjectView`/`SoftwareFactoryView` 改为 `CloudNotConnected` 诚实状态；`TemplatesContent` 删除假 `SKILLS` 与 octocat 默认仓库，改读 `get_project_templates` 本地模板+空态；`WorkflowDialog` 无假默认仓库；`WorkflowsGallery` 链接改 `/dreaming/me/personal/latest`；`shared/src/domain/workflows.ts` 删除 `PROJECT_TEMPLATES`/`AUTOMATION_TEMPLATES`；核实 grep octocat/demo/mock/fake 0 命中）。
  - 已收敛（后续）：#43（feat-09 已删除 `MessageComposer.tsx` 的 `FALLBACK_MODELS`/`FALLBACK_ENVIRONMENTS`，模型来自真实 `list_session_models`/`get_active_model`，空时显示 `No models configured` 提示；环境选择器仅在传入真实 `environments` 时渲染；核实 `features/composer`、`features/conversation` grep 0 命中假数据）。
  - 已收敛（后续）：#41–#42（feat-01 已从 `OnboardingPage.tsx` 移除 `SAMPLE_REPOSITORIES` 假仓库与假样本选择 UI，仓库步骤改调真实 `list_repositories`，含 `No repositories found.`/错误重试；核实 `OnboardingPage.tsx`、`features/auth`、`features/onboarding` grep 0 命中）。
  - 已收敛（后续）：#44–#51（feat-23 已删除 `voiceService.ts` 全部 `invokeOrFallback` 本地假实现与假设备/rms/peak/granted/转写/history/dispatch；设备改 `enumerateDevices`，麦克风测试用真实 `getUserMedia+AnalyserNode+MediaRecorder`，权限用 Permissions API，RPC 失败直抛；`shared/src/domain/voice.ts` 删除 `VOICE_DEFAULT_MODELS`/`VOICE_DEFAULT_INPUT_DEVICES`，默认 model=null；#51 `voiceIntro.ts` 示例文案已核对 bundle 原文，为原版文案保留）。
  - 已收敛（后续）：#53（feat-27 已删除 `DashboardPage.tsx` 的 `github-samples`/`task-dashboard` 默认兜底，现仅从路径解析 owner/repo，无仓库时显示 `No repository selected` 空态并走 `get_repository` 三态；核实 `DashboardPage.tsx`、`features/diagnostics`、`yearInReview`、`productUpdates`、`HealthPage` 无 demo/seed 残留）。
  - 仍待清理：#1–#18（activity/pulse/security，feat-20）；#52（`DiffViewer.tsx:53`，feat-24）。
  - 复扫统计：首轮 53 条中已收敛 34 条（#19–#51、#53），剩余 19 条待各归属成员处理（#1–#18、#52）。
