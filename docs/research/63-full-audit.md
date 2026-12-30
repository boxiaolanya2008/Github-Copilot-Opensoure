# 63 — 第六轮全量代码审计：原版 bundle（JS / CSS / HTML）vs 重建实现（R6-15）

本文件是第六轮（R6-15）的审计报告：对原版反编译产物 `github-app-no-soure/files/github-exe-extracted/`
的**全部代码类文件**做盘点与分类统计，对核心文件做定向精读（抽取 UI 文案、class、命令、DOM 结构），
并与当前重建仓库（分支 `feat/r6-15-full-audit`，基线 `6bffc2f`，即第五轮收尾后的 master 状态）逐领域对照，
输出还原差距清单，覆盖用户截图 #13 / #14 / #15 的全部 6 项诉求。

> 诚实声明（见 §3）：原版 `assets/` 下有 **1567 个 `.js`**（合计约 60.0 MB 压缩前源码）与 **22 个 `.css`**（1.2 MB）。
> 本审计**没有**逐字读完全部 1567 个文件；其中 349 个是 Shiki 语法高亮 grammar、65 个是 Shiki 主题、
> 57 个是连字（hyphenation）词典、11 个是 Web Worker、23 个是第三方 vendor，这些只做了程序化分类。
> 真正逐文件精读/定向精读的是 §3.2、§3.3 列出的核心文件。下文所有"原版行为"结论都注明来源文件与字符串。

## 1. 审计范围与方法

- 原始目录（只读数据）：`D:\31702\github-copilot-opensoure\github-app-no-soure\files\github-exe-extracted\`
  - `assets/*.js`、`assets/*.css`（Vite 产物，文件名带 hash）
  - 根目录 `index.html`、`first-paint-theme.js`、`first-paint-theme.css`、`blank.html`
  - 其余静态资源（png / svg / woff2 / woff / ttf / glb / mp4 / gif）只做计数，不属于代码类文件
- 重建目录：本 worktree 的 `frontend/`、`backend/`、`shared/`、`docs/`
- 方法：
  1. Node 脚本遍历 `assets/`，按内容特征分类（grammar / theme / hyphen / worker / wasm / vendor / app）并统计体积分布；
  2. 对核心 app chunk 用脚本抽取模板字符串/引号字符串（UI 文案）、`data-testid`、`className`、命令名（如 `prompt-composer.mode.set`、`session.context.show`、`session.compact`）、路由路径（`/[a-z-]+`）；
  3. 小文件整文件读取；大文件读取头部 + 关键字符串前后 ≥500 字节上下文，并在 §3 标注阅读深度；
  4. 对照重建源码（`frontend/src/**`、`backend/src/**`、`shared/src/**`）标注"已有/不一致/缺失"。

## 2. 原始代码类文件盘点

### 2.1 总量

| 类别 | 数量 | 说明 |
|---|---:|---|
| `assets/*.js` | 1567 | 合计 60.0 MB（未压缩源码字节） |
| `assets/*.css` | 22 | 合计 1.2 MB；已在重建仓库 `frontend/src/styles/original/` 重命名并完整保留（见 §5.2） |
| 根 `index.html` | 1 | 应用 HTML 壳（与重建 `frontend/index.html` 对应） |
| 根 `first-paint-theme.js` / `.css` | 2 | 首屏主题脚本与样式（重建 `frontend/public/` 同名保留） |
| 根 `blank.html` | 1 | 空白窗口/画布窗口壳 |
| `assets/` 下 `.html` | 0 | **原版 HTML 只有根目录 2 个文件**，assets 中无 HTML |
| 静态资源（非代码） | 97 | 30 woff2 / 26 woff / 20 ttf / 11 svg / 5 png / 2 jpg / 2 glb / 1 mp4 / 1 gif |

### 2.2 JS 分类（1567 个）

分类脚本按内容特征判定（见 §1），统计结果：

| 类别 | 数量 | 代表文件 | 是否与 UI 还原相关 |
|---|---:|---|---|
| app 业务 chunk | 1175 | `App-CadoFbyw.js`、`Conversation-DTjFx5aJ.js`、`composer-DIv7Hazy.js`、`useWebSocketTransport-B_zITPWP.js`、`useConversationTaskOpener-Bff7rtj7.js`、`router-CRF5z5Cx.js` | 是（本审计重点） |
| Shiki/TextMate grammar | 235 | `typescript-ChBIAejq.js`、`angular-ts-DDpgCxsY.js`、`emacs-lisp-C9PiwqqW.js`、`cpp-3l0cefD6.js` | 否（代码高亮数据） |
| Shiki 主题 | 65 | `ayu-dark-*.js`、`catppuccin-mocha-*.js`、`github-*`、`one-dark-pro-*.js`、`dracula-*.js` | 否（代码块配色） |
| hyphenation 词典 | 57 | `hu-BPixuxjf-Ct1fysVO.js`、`de-1901-*.js`、`en-us-*.js`、`af-*.js` | 否（Markdown 断字） |
| Web Worker | 11 | `beautifulMermaid.worker-*.js`、`syntax.worker-*.js`、`markdownClipboard.worker-*.js`、`diffSearch.worker-*.js`、`fileMentionSearch.worker-*` | 间接（性能/预览） |
| vendor 第三方库 | 23 | `vendor-react`、`vendor-markdown`、`vendor-mermaid`、`vendor-elk`、`vendor-terminal`、`katex-*`、`floating-ui.*`、`immer-*`、`react-*` | 间接（库本身） |
| WASM 加载器 | 1 | `wasm-S0UXjx1m.js`（Oniguruma 等 wasm 胶水） | 否 |

体积分布：`<10 KB` 1033 个、`10–100 KB` 435 个、`100–500 KB` 77 个、`≥500 KB` 22 个。
最大的 15 个 app chunk：

| 排名 | 体积 | 文件 | 作用（据内容判定） |
|---:|---:|---|---|
| 1 | 6.0 MB | `UniverWorkbookCanvas-DQB7yStm.js` | Univer 表格画布（办公） |
| 2 | 3.9 MB | `useWebSocketTransport-B_zITPWP.js` | 协议/状态/命令/斜杠命令等**实际核心实现大部头**（大量小 chunk 只是从这里 re-export） |
| 3 | 1.6 MB | `useConversationTaskOpener-Bff7rtj7.js` | 工具调用渲染器、工具描述符、任务打开器（含 `Arguments` 视图） |
| 4 | 1.5 MB | `beautifulMermaid.worker-DrNU8rWU.js` | Mermaid 渲染 Worker |
| 5 | 1.3 MB | `App-CadoFbyw.js` | 应用壳、侧栏（导航/Projects/Sessions/工作区树）、路由 |
| 6 | 1.1 MB | `PullRequestDetailView-Bat20_JB.js` | PR 详情 |
| 7 | 932 KB | `interactive-D-81zW1v.js` | 交互式画布/图表运行库 |
| 8 | 922 KB | `InlineChartImpl-DJO7_589.js` | 内联图表渲染 |
| 9 | 884 KB | `SpaceView-BQC4dodj.js` | Spaces 画布宿主 |
| 10 | 820 KB | `WorkspaceView-Chy-k-E3.js` | 工作区视图（文件树/代码浏览/差异） |
| 11 | 784 KB | `launch-CI2b2JVZ.js` | 引导/启动流程 |
| 12 | 680 KB | `UnifiedProjectOnboarding-BTZKBKnw.js` | 统一项目引导（Clone/Open/Create） |
| 13 | 669 KB | `build-BuMhxpZu.js` | 构建/画布运行时 |
| 14 | 592 KB | `run-DkIZtJt9.js` | 工作流运行视图 |
| 15 | 534 KB | `projectVisualIdentityIcons-fbkgI2Ht.js` | 项目/仓库视觉图标集 |

### 2.3 关键入口与间接层

- `index-B8EZvXZE.js`（2.8 KB）：经典 Vite 入口。做 three 件事：`modulepreload` polyfill、`crypto.randomUUID` 补丁、
  调用 `firstPaintTheme` 的首屏恢复 `t()`，然后动态 `import('./main-CtEDCGeo.js')`，失败时走 `frontendStartup` 的启动错误恢复。
  它的 `__vite__mapDeps` 列出了首屏依赖的最高优先级模块（`store`、`stores-core`、`schemas`、`firstPaintTheme`、
  `tauri-compat`、`platform`、`frontendStartup`、`featureFlagStore`、`streamingMarkdownBlocks` 等）。
- `router-CRF5z5Cx.js`（205 KB）：路由表与懒加载映射；能直接搜到的路径字面量只有 `/onboarding`、`/cloud-projects/projects/:projectId`、
  `/preview-repositories/${name}`，其余路径在 `useWebSocketTransport` 与各路由 chunk（`CloudProjectView`、`WorkflowsView`、
  `automationOverview`、`DreamingRunRoute`、`softwareFactoryPaths` 等）里拼装。
- **大量小 chunk 是 re-export 壳**：例如 `sidebarStore-B3Txerv4.js`（125 B）、`permissionModeStore-COTkSL_y.js`（391 B）、
  `permissionModeSync-8dJjgZwB.js`（186 B）、`chatFacts-DSDVVmI0.js`（663 B）、`conversationIngest-FjyAWpRC.js`（580 B）、
  `ChatSessionSlot-Btw60JUV.js`（202 B）、`themeAppearanceChange-CElw14eC.js`（175 B）、`onboardingStore-D0c5WrQK.js`（348 B）。
  它们从 `useWebSocketTransport-B_zITPWP.js` 导出同名符号。**因此"读 useWebSocketTransport"等于读了数十个逻辑模块**，
  但它有 3.9 MB，本轮只对其中与本轮 6 个问题相关的符号做了定向提取，未逐行通读。

### 2.4 CSS（22 个，assets）

按体积降序，与重建仓库 `frontend/src/styles/original/` 的一一映射见该目录 `README.md` 与 `docs/CSS-REWRITE.md`：

| 原版文件 | 体积 | 重建文件 | 关键角色 |
|---|---:|---|---|
| `App-qt0aIhk0.css` | 828,309 | `app-base.part1..8.css` | Tailwind v4 utilities + `@layer theme` 应用 token + Primer 主题 + `@font-face` + keyframes |
| `main-DsiH8pLb.css` | 95,522 | `github-theme.part1..2.css` | `[data-theme-source=github]` 语义 token 映射到 Primer `--bgColor-*`/`--fgColor-*` |
| `UniverWorkbookCanvas-CloOBRRW.css` | 85,189 | `univer-workbook-canvas.css` | Univer 表格 |
| `katex-B-Q3nfDX.css` | 29,736 | `katex.css` | KaTeX |
| `composer-extras-C8inzfFZ.css` | 17,872 | `composer-extras.css` | 输入栏扩展（渲染 markdown / source line 模块） |
| `DiffSurfaceV4-BGsAOV3i.css` | 14,747 | `diff-surface.css` | Diff 表面 v4（hunk、行号、token） |
| `voiceIntroScript-QKHT4vGL.css` | 8,193 | `voice-intro.css` | 语音介绍 |
| `App-DVxaXLQC.css` | 7,596 | `app-sidebar.css` | 壳层属性选择器（`[data-sidebar-row]`、titlebar、窗口 chrome） |
| `launch-DhkZbs-q.css` | 6,345 | `launch.css` | 启动/引导 |
| `run-CoxA8VCs.css` | 5,848 | `run.css` | 工作流运行/自动化指示 |
| `vendor-terminal-DkTCHfhq.css` | 4,623 | `vendor-terminal.css` | xterm.js |
| `ActivityTicker-DW8PNh-p.css` | 1,506 | `activity-ticker.css` | 活动 ticker |
| `useConversationTaskOpener-Fs_o9AXK.css` | 1,461 | `conversation-task-opener.css` | 任务打开器条带 |
| `MarkdownFileEditor-BzVRpXFy.css` | 1,341 | `markdown-file-editor.css` | Markdown 文件编辑器 |
| `composer-CoBxeWEg.css` | 1,135 | `composer.css` | 输入栏盒子/行模块 |
| `DiffViewer-B4azO_hV.css` | 1,109 | `diff-viewer.css` | Diff viewer 壳 |
| `button-group-DiUIKMiU.css` | 1,030 | `button-group.css` | ButtonGroup |
| `YearInReviewSnow-Cp-6J0zf.css` | 996 | `year-in-review-snow.css` | 年度回顾飘雪 |
| `StartupPermissionPrompt-t9wv_ozH.css` | 677 | `startup-permission-prompt.css` | 启动权限提示 |
| `useWorkspaceRemoteHostPresentation-BkcnZlNn.css` | 601 | `workspace-remote-host.css` | 远端主机状态点 |
| `comments-plugin-yirAY_9P.css` | 585 | `comments-plugin.css` | 评论编辑器 |
| `sidebar-section-C-jXQqG8.css` | 108 | `sidebar-section.css` | 侧栏 section rich-composer 微调 |

重建仓库额外保留了根 `first-paint-theme.css`（对应 `frontend/public/first-paint-theme.css`）、`frontend/src/styles/original/index.css`
（唯一入口，import 顺序镜像原版）。

### 2.5 根 HTML / 首屏主题

- 原版 `index.html` 与重建 `frontend/index.html` **结构逐字一致**：`<title>GitHub Copilot</title>`、经典
  `<script src="/first-paint-theme.js"></script>`、`<link rel="stylesheet" href="/first-paint-theme.css">`、
  `#root`、`<output id="startup-loader" class="startup-loader">`（含 `startup-loader-drag-region`、
  `startup-loader-label` = `Loading GitHub Copilot`、`startup-loader-mark` 的 16×16 GitHub 图标 path）、
  两个 `js-global-screen-reader-notice*` live region。重建仅把模块入口换成了 `/src/main.tsx` 并去掉了原版的
  `<meta name="copilot-router-preload" ...>` 预加载清单（该清单是原版 Vite 构建产物，重建项目用源码入口后不适用）。
- 原版 `first-paint-theme.js`：同步读取 `localStorage["copilot.first-paint-theme.v2"]`，校验 `themeName` / `mode` /
  `appearance.source` / `backgrounds` 后，在首屏绘制前设置 `html.style.colorScheme`、`data-theme-tone`、
  `--first-paint-background`（仅 `#rrggbb`）。`first-paint-theme.css` 定义 `html/body/#root` 尺寸与 `.startup-loader`。
  重建保留同名脚本与样式，`frontend/src/lib/` 的首屏主题恢复对应 `firstPaintTheme-DCN5lDeJ.js` 的 `t()`。

## 3. 已读文件与阅读深度（如实统计）

### 3.1 统计

| 深度 | 文件数 | 说明 |
|---|---:|---|
| 程序化分类/扫描 | 全部 1567 `.js` + 22 `.css` | 逐个读入做内容特征分类、体积统计、字符串/路径 grep |
| 整文件精读 | 14 | §3.2 列出的全部小/中文件 |
| 定向精读（头部 + 关键字符串上下文，非逐行） | 22 | §3.3 列出 |
| 仅分类、未读内容 | 349 | 235 grammar + 65 theme + 57 hyphenation + 11 worker + 1 wasm（剔除其中已被 §3.2/§3.3 覆盖的） |
| 其他 app chunk 未逐个打开 | ~1000 | 除体积前 70 名外的 app chunk（大多为小功能页/组件，文件名已足以映射，见 §4） |

### 3.2 整文件精读（14 个 + 3 个根文件）

| 文件 | 体积 | 读到的结论 |
|---|---:|---|
| `assets/index-B8EZvXZE.js` | 2.8 KB | 入口：preload polyfill、randomUUID 补丁、首屏主题、动态导入 `main-CtEDCGeo.js`、启动错误恢复 |
| `assets/sidebarStore-B3Txerv4.js` | 125 B | 从 `useWebSocketTransport` 导出 `useSidebarStore` 与 `CLI_SESSIONS_DAYS_OPTIONS`；无独立实现 |
| `assets/permissionModeStore-COTkSL_y.js` | 391 B | 导出 `usePermissionModeStore`、`PERMISSION_MODE_STORE_KEY/VERSION`、`getEffectivePermissionMode`、`isSafeAutoApprovalSupported`、`sessionAsksForApproval` 等 |
| `assets/permissionModeSync-8dJjgZwB.js` | 186 B | 权限模式偏好的跨窗口同步（`installPermissionModeSync`、`request/flushPermissionModePreferences`） |
| `assets/chatFacts-DSDVVmI0.js` | 663 B | 会话事实/派生状态 hooks：`useChatFact(s)`、`useChatList(s)`、`useCallFacts`、`useCallSearch`、`useQuestionCall`、`useQueuedRow`、`useSessionActivities`、`installChatFacts`、`installSessionKeeper` |
| `assets/conversationIngest-FjyAWpRC.js` | 580 B | 会话事件入库拦截器：`processSessionEvent`、`rebuildSessionFromEvents`、`prependSessionHistoryChunk`、`finalizeHistoryReconciliation`、`reconcileRemoteSnapshot`、`hydrateSessionMessages` 等 |
| `assets/ChatSessionSlot-Btw60JUV.js` | 202 B | `ChatSessionSlot` React context（`n`/`t` 导出） |
| `assets/onboardingStore-D0c5WrQK.js` | 348 B | zustand persist `OnboardingStore`（version 2，key `copilot-onboarding`，`hasCompletedOnboarding` / `completeOnboarding` / `resetOnboarding`） |
| `assets/themeAppearanceChange-CElw14eC.js` | 175 B | 主题重解析判定（`cssResolveTick` / `activeTone` / `previewingTheme` / `previewImage`） |
| `assets/firstPaintTheme-DCN5lDeJ.js` | 2.1 KB | `copilot.first-paint-theme.v2` 快照校验与 `data-theme-source`/`data-color-mode`/`data-{light,dark}-theme`/`data-active-theme` 恢复 |
| `assets/resolvedCssColor-a8LsK6iP.js` | 717 B | 用 1×1 canvas 的 `ctx.fillStyle` + `getImageData` 把任意 CSS 颜色（含 `var()`）解析成 RGBA（返回 `null` 表示无效）——即 T01 采用的"探针"方案 |
| `assets/OnboardingWaveCanvas-D-3YZRg8.js` | 3.6 KB | `lazy()` 加载 `OnboardingWaveCanvasImpl`，Suspense fallback 为 `data-testid="onboarding-wave-placeholder"` |
| `assets/OnboardingWaveCanvasImpl--wD22wFS.js` | 4.7 KB | **原版是 WebGL（liteScene）加载 `/assets/invertocat-wave-DMKmGklN.glb`**，按 `Circle` 物体做 stencil、克隆 `Circle` 材质、读取 `themeColorResolver().hoverForeground`、通过 `m.addClips` 播放名字含 `Wave` 的动画 clip；`role="button" aria-label="GitHub logo, play wave animation"`；失败时 `console.error("[onboarding-wave] Failed to ...")` |
| 根 `index.html` | 15 KB | 见 §2.5 |
| 根 `first-paint-theme.js` | 1.9 KB | 见 §2.5 |
| 根 `first-paint-theme.css` | — | `html`/`body`/`#root` 尺寸、`.startup-loader` 固定居中 |

### 3.3 定向精读（22 个）

| 文件 | 体积 | 定向读取的内容与结论 |
|---|---:|---|
| `assets/App-CadoFbyw.js` | 1.27 MB | 头部 import/preload 清单；侧栏导航配置 `Qie`（`Home` / `My Copilot` / `Pull requests` / `Issues` / `Security` / `Dashboards` / `Automations` / `Customize`）；`children:\`Sessions\`` 区块（`h3 sr-only`、`Sessions` 标题、filters、`__quick-chats__`、分组树、`repository-group-actions`、`New session in ${ie}`、`Open repository`、`Create from…`）；空态 `No sessions yet` / `No sessions` / `No sessions match these filters`；`Pinned session row` 报错断言；`New session` 命令调色板项 |
| `assets/Conversation-DTjFx5aJ.js` | 269 KB | 字符串集：`Thinking`、`Working`、`View ${n} images`、`Deleted`、`View`、`ToolCallGroupPanel`、`Showing ${e} earlier tool calls`、`Showing ${e} earlier steps`、`Show `；`data-tool-call-list-item-key` / `data-disclosure-row-button` / `data-standalone-reasoning` / `data-reasoning-activity-row` 的焦点恢复与 grouping 逻辑；**无 `Arguments` / `Show input` 字符串** |
| `assets/composer-DIv7Hazy.js` | 271 KB | 模式与权限：`sg={manual:'Always ask',assisted:hn.label,'allow-all':'Approve all'}`、`cg={manual:'Ask before running tools.',assisted:hn.description,'allow-all':'Run tools without asking.'}`、`lg=['manual','assisted','allow-all']`；会话模式 `interactive`/`plan`/`autopilot`/`fleet`（`case\`interactive\`:\`plan\``、`e!==\`autopilot\``、`/fleet`）；命令 `prompt-composer.mode.set`、`session.context.show`、`session.compact`、`settings.usage.open`、`model.set`；上下文 UI：`Context`、`Context usage breakdown`、`Used ${A}% of ${D}`、`Tokens`、`Plan`、`Compact conversation`、`Context usage is available once you start a conversation.`、`Context usage not available yet.`、`Usage hidden`、`Additional usage`、`Add context & more`、`Choose environment`、`Add files`、`Add folder`、`Ask anything`；`Mode updated to ${tr[e]}` 提示（tr 为模式显示名表） |
| `assets/useConversationTaskOpener-Bff7rtj7.js` | 1.66 MB | 工具卡片文案：`Bash`、`Running…`、`Completed`、`Failed · exit ${r}`、`Create file`、`Edit`、`Deleted`、`Read`、`View `、`Search`、`Fetch webpage`、`MCP app`、`Plan`、`Question`、`Approve`、`Arguments`、`Program`、`Progress`、`Output`、`Raw ${r} output`、`Show ${n} more`、`Showing ...`；`Arguments` 标签只在通用 tool-call 详情列表 `rz(code, isJson)` 中出现（配 `pre.max-h-40 overflow-auto whitespace-pre-wrap`），识别型工具（bash / 文件写改 / view / 搜索 / MCP / plan / question）走各自的专用卡片渲染 |
| `assets/StartupPermissionPrompt-B3VSX06M.js` | 119 KB | 审批提示文案：`Approve`、`Ask for confirmation`、`Run ${t}`、`Write this file`、`Read this file`、`Run this tool`、`MCP tool call`、`Fetch URL`、`Tool arguments`（仅 hook/custom-tool 审批详情里使用）、`Run outside the sandbox?`、`Completed`、`Created` / `Edited` / `Deleted`、`Showing the first ${r} ... items`、`View more details` |
| `assets/useWebSocketTransport-B_zITPWP.js` | 3.9 MB | 全量 grep：`EventSource`/`text/event-stream`/`Last-Event-ID` **0 命中**；确认唯一实时通道是 `WebSocket`（与 `new WebSocket` 命中文件一致：该文件、`UniverWorkbookCanvas`、`rfb`）。抽到路由片段 `/chats/new`、`/settings/account`、`/workspaces/:sessionId`、`/workflows/*`、`/cloud-projects/*`、`/gists`、`/inbox`、`/takeoff`、`/security-review`、`/repositories/...`；抽到 `/ask`、`/mcp`、`/remote`、`/skills`、`/computer`、`/memory` 等斜杠命令使用提示；`Plan mode` 字面量 |
| `assets/ChatsView-D3Xu1TvN.js` | 18.6 KB | 聊天视图：子代理任务内嵌 composer（占位 `Ask anything`、`Subagent models are fixed after they start.`）、`main-content-workspace-changes` testid、会话/工作区/标签页 store 选择器 |
| `assets/ChatSessionShell-DQaf0MOT.js` | 7.8 KB | 会话壳：空态提示文案数组（`This session is your scratch pad. Try things here.`、`Type \`/\` to explore session commands.` 等 10 条）、`My Copilot` 标题 `chat-header-title`、`New session` 默认标题、`ChatSessionSlot.Provider`、面板/侧聊开关、`office_connector_entry_points` 特性开关 |
| `assets/HomeView-ChwOEFyF.js` | 87 KB | **原版 `Get started` 是首页的 onboarding checklist section**（`h2#home-onboarding-checklist-title` = `Get started`、进度条 `X of Y complete`、关闭按钮 `Dismiss getting started checklist`、`data-home-onboarding-checklist`、`@lg:grid-cols-2` 项列表、`app_home_onboarding_checklist_shown/dismissed` 遥测） |
| `assets/router-CRF5z5Cx.js` | 210 KB | 路由/懒加载表；只含 `/onboarding`、`/cloud-projects/projects/:projectId`、`/preview-repositories/${name}` 字面量 |
| `assets/diffRenderShared-CM_26_rf.js` | 2.4 KB | Diff 行渲染共享 class：`bg-diffBlob-addLine`、`bg-diffBlob-delLine`、`text-diffBlob-addSign`、`text-diffBlob-delSign`、`text-diffBlob-lineNum`、`bg-diffBlob-additionNum`、`bg-diffBlob-deletionNum`、`--diff-intralineWord-fgColor`、行高 `20px`、字号 `12px`、行号栏 `w-10`、符号栏 `w-4` |
| `assets/streamingMarkdownBlocks-CjjtlgRy.js` | 11.2 KB | 流式 Markdown 分块：基于 remark/micromark，支持冻结已完成块、尾块重解析、未闭合代码栅栏/HTML 注释保持、`emailAutolink`/`strikethrough` 排除、`inlineCopilotRefs`、`frozenRequiresWholeDocument` |
| `assets/useConversationPaneController-B2rbSLZY.js` | 2.8 KB | 会话面板控制器：`sendMessage`、`abortSession`、`resumeSession`、草稿/排队消息、恢复错误原因、`app_client_compatibility` 开关 |
| `assets/sessionStatusModel-B2IFbxg5.js` | 8.5 KB | 会话状态模型（idle/working 等状态的展示映射） |
| `assets/workspace-DSZiS3dp.js` | 45 KB | 工作区数据（`ft` 等导出），工作区摘要、路径、会话绑定 |
| `assets/settingsSections-BTvW3YLw.js` | 52.5 KB | 设置分区 id 全集（`general-*`、`sessions-*`、`themes-*`、`accessibility-*`、`model-providers-*`、`account-*`、`managed-policies-*`、`computer-use-*`、`network-*`、`notifications-*` 等约 130 项） |
| `assets/DiffViewer-DRsaPty8.js` | 28 KB | DiffViewer 组件结构与字符串 |
| `assets/DiffSurfaceV4-CsyEUOfd.js` | 366 KB | DiffSurfaceV4 虚拟化 diff 表面 |
| `assets/UnifiedProjectOnboarding-BTZKBKnw.js` | 680 KB | 统一项目引导（Clone / Open / Create）与 `/settings/installations` 跳转 |
| `assets/launch-CI2b2JVZ.js` | 784 KB | 启动/引导流程与 `Autopilot` 文案 |

### 3.4 未细读且如实说明

- 235 个 Shiki grammar、65 个 Shiki 主题、57 个 hyphenation、11 个 worker、1 个 wasm：**只做分类，未读内容**（数据文件，与 UI 还原无关）。
- 其余 ~1000 个小 app chunk（设置各视图、PR/Issue 详情子组件、画布、云项目子视图等）：**未逐个打开**，
  只根据文件名与规模推断职责（§4 映射表只列能确认的映射）。
- `useWebSocketTransport-B_zITPWP.js`（3.9 MB）与 `useConversationTaskOpener-Bff7rtj7.js`（1.66 MB）、
  `App-CadoFbyw.js`（1.27 MB）、`UniverWorkbookCanvas` 等巨型文件**没有逐行通读**，只对关键符号/字符串及其上下文做了定向读取。
  任何声称"读完全部"的说法都与事实不符。

## 4. 原版 → 重建模块映射表（核心）

| 原版 chunk | 重建模块（基线 `6bffc2f`） | 状态 |
|---|---|---|
| `index-B8EZvXZE.js` + `main-CtEDCGeo.js` | `frontend/index.html`、`frontend/src/main.tsx`、`frontend/src/App.tsx` | 对应；去掉了原版 Vite 预加载 meta |
| `index.html` + `first-paint-theme.*` | `frontend/index.html`、`frontend/public/first-paint-theme.{js,css}` | 逐字对应 |
| `App-CadoFbyw.js`（壳/侧栏/导航） | `frontend/src/shell/AppShell.tsx`、`Sidebar*.tsx`、`frontend/src/router/navConfig.ts` | 有差异：nav `home` 标签为 `New`（原版 `Home`）；Sessions 按 repository 分组而非工作区；无每组 `New session in <workspace>` |
| `router-CRF5z5Cx.js` | `frontend/src/router/routes.tsx`、`paths.ts` | 基本覆盖；原版 `/workspaces/:sessionId` 式的会话内嵌工作区路由未实现 |
| `useWebSocketTransport-B_zITPWP.js` | `frontend/src/protocol/*`、`shared/src/protocol.ts`、`shared/src/commands.ts`、`backend/src/server.ts`、`backend/src/commands/*` | 协议面覆盖大部分；**无 SSE**（原版也没有，见 §8） |
| `Conversation-DTjFx5aJ.js` | `frontend/src/features/conversation/*`、`frontend/src/pages/ChatDetailPage.tsx` | 工具卡片基线含原始 JSON 参数（`tool-call-arguments`）；无 tool-call 分组折叠（`Showing N earlier tool calls`） |
| `composer-DIv7Hazy.js` | `frontend/src/features/composer/*` | 基线有 model/mode/workspace/environment 菜单；**缺上下文用量指示与 `Add context & more` 菜单、`/context` 弹层、`Compact conversation`**；模式为 `Interactive/Plan/Autopilot` 但未持久化到会话 |
| `useConversationTaskOpener-Bff7rtj7.js` | `frontend/src/features/conversation/*Tool*.tsx`、`ToolCallRow.tsx`、`ToolCardShell.tsx`、`toolRegistry.tsx` | 基线 `WriteFileTool` 有 `Show input` 原始 JSON；`ToolCallRow` 渲染 `tool-call-arguments` 与 Duration/元数据 |
| `StartupPermissionPrompt-B3VSX06M.js` | `frontend/src/features/onboarding/StartupPermissionPrompt.tsx`、`conversation/PermissionPrompt.tsx` | 对应 |
| `OnboardingWaveCanvas-D-3YZRg8.js` + `Impl` + `resolvedCssColor` | `frontend/src/features/onboarding/OnboardingWaveCanvas.tsx`、`frontend/src/lib/cssColor.ts` | 重建为 2D canvas 波浪（原版为 WebGL GLB 模型）；R6-T01 用探针解析修复 CSS 变量渐变报错 |
| `ChatSessionShell-*.js` | `frontend/src/shell/AppShell.tsx`、`ChatDetailPage.tsx` | 部分；空态提示与 `chat-header-title` 等未全量对齐 |
| `ChatsView-*.js` / `SessionGridView` | `frontend/src/pages/ChatsPage.tsx`、`GridPage.tsx`、`features/chats/*` | 对应 |
| `streamingMarkdownBlocks-CjjtlgRy.js` | `frontend/src/features/markdown/parser.ts`、`MarkdownView.tsx` | 部分（未实现冻结块/尾块重解析的同等语义） |
| `diffRenderShared` / `DiffSurfaceV4` / `DiffViewer` | `frontend/src/features/diff/*`、`styles/original/diff-*.css` | 对应 |
| `HomeView-ChwOEFyF.js`（`Get started` checklist） | `frontend/src/pages/HomePage.tsx`、`features/home/*`；独立 `/get-started` 页 `pages/GetStartedPage.tsx`、`features/getStarted/*` | 原版是首页内嵌 checklist；重建额外做了独立路由（R5/T04） |
| `YearInReviewDialog-B4L8nVgT.js` + snow css | `frontend/src/features/yearInReview/*` | 对应 |
| `ExtensionsView-Bttbjh8Y.js` | `frontend/src/pages/ExtensionsPage.tsx`、`features/extensions/*` | 对应 |
| `PullRequestDetailView-Bat20_JB.js` | `frontend/src/features/pullRequests/*`、`PullsPage.tsx`、`PullDetailPage.tsx` | 对应 |
| `MyWorkInboxView-rOcP-uXx.js` | `frontend/src/pages/MyWorkPage.tsx`、`InboxPage.tsx`、`features/myWork/*` | 对应 |
| `WorkspaceView-Chy-k-E3.js` | `frontend/src/features/workspaces/*`、`pages/Workspace*.tsx`、`features/rightPanel/*` | 对应 |
| `SpaceView-BQC4dodj.js` | `frontend/src/pages/SpacesPage.tsx`、`features/spaces/*` | 对应 |
| `UniverWorkbookCanvas` / `DocxEditableCanvas` / `PptxSlideCanvas` | `frontend/src/features/office/*` | 对应（简化实现） |
| `settingsSections-BTvW3YLw.js` + `*SettingsView-*.js` | `frontend/src/pages/SettingsPage.tsx`、`features/settings/views/*`、`stores/settingsStore.ts`、`backend/src/commands/settings.ts` | 对应；分区数量按重建视图裁剪 |
| `ModelProvidersSettingsView-DLdCJG2h.js` | `frontend/src/features/modelProviders/index.tsx`、`features/modelProviders/*`、`frontend/src/features/settings/views/OtherSettingsViews.tsx`、`backend/src/llm/*` | 对应 |
| `onboardingStore`、`launch`、`UnifiedProjectOnboarding` | `frontend/src/features/onboarding/*`、`pages/OnboardingPage.tsx`、`pages/SignInPage.tsx` | 对应（流程为重建简化版） |
| `BackgroundTasks*` / `WorkspaceAgentConversationTab` | `frontend/src/features/cloud/*`、`features/workflows/*` | 对应 |

## 5. 还原对照表：当前实现 vs 原版

> 基线 = 分支 `feat/r6-15-full-audit` 起点 `6bffc2f`。本轮并行任务（R6-01..R6-14）会修改其中的差距项；
> 本表只描述基线真实状态，不把未合并工作当作已完成。

### 5.1 组件/文案/class/交互/命令对照

| 领域 | 原版依据 | 重建基线 | 判定 |
|---|---|---|---|
| 侧栏导航项 | `App-CadoFbyw.js` `Qie`：`Home`、`My Copilot`、`Pull requests`、`Issues`、`Security`、`Dashboards`、`Automations`、`Customize` | `navConfig.ts` 同序，但 `home.label = 'New'` | **文案不一致**（应为 `Home`） |
| 侧栏 Sessions 分组 | `children:\`Sessions\`` 区块：按 workspace/repository 树分组，行操作 `Open repository` / `Create from…` / `New session in ${ie}`，另有 `Pinned` 组与 filters | `SidebarSessions.tsx` 用 `projectSessions()` 按 `repository` 分组，无工作区文件夹树，无每组 `New session in <workspace>` | **有差距**（R6-07/R6-08） |
| 侧栏空态 | `No sessions yet` / `No sessions` / `No sessions match these filters` | 已使用同文案（`NO_SESSIONS_*` 常量） | 一致 |
| 侧栏 `Get started` | 原版为首页 `Get started` checklist section（`HomeView`），侧栏无此入口 | 重建侧栏有 `Get started` + `Onboarding` 入口；并有 `/get-started` 独立页 | **超出原版**（T04 需求，保留） |
| Composer 工作区选择 | `composer-DIv7Hazy.js` 底部工作区按钮 + 工作区列表 + `Open folder` | 基线已有 `composer-workspace-button` 菜单（工作区列表 + `Open folder…`），但选中仅是本地 state/回调，**无 `New session in <workspace>`，不创建绑定会话** | **部分**（R6-09） |
| 会话内模式切换 | 模式 `interactive` / `plan` / `autopilot`（`fleet` 等为斜杠命令）；`prompt-composer.mode.set`；`Mode updated to ${tr[e]}`；权限模式 `manual/assisted/allow-all`（`Always ask` / `Assisted`(hn.label) / `Approve all`） | 基线 `MODE_LABELS = Interactive/Plan/Autopilot`，菜单存在，`ChatDetailPage` 只 `setMode` 本地 state，**不调用 `set_session_mode`、不读会话 currentMode、无权限模式切换** | **有差距**（R6-10；后端已有 `setSessionMode` 命令） |
| Composer 底栏 | 底部行同时含工作区/环境、模型（含推理强度后缀）、模式、上下文指示 | 基线底栏含工作区/环境/仓库 + 右侧模型/模式；**无上下文指示**，模型标签无推理强度后缀 | **有差距**（R6-12/R6-13） |
| 上下文用量 UI | `Context usage breakdown` 分段条（`UsageSummary` 的 `ContextSegment`）、`Used X% of Y`、`Tokens`（`Sent to model`/`Received from model` 图标）、`Compact conversation`（`session.compact`）、`/context`→`session.context.show`、`Add context & more` 菜单 | 基线 `UsageSummary.tsx` 已按原版分段类型实现但**从未被任何页面渲染**；`ConversationStatusBar` 也未渲染；无 `ComposerContextMenu`；无 `/context` 命令；侧栏无上下文展示（符合"不放侧栏"） | **缺失/未接线**（R6-11/R6-12/R6-13） |
| 工具卡片（写/编辑/删除） | 识别型工具走专用卡片：头行 `Create file` / `Edit` / `Deleted` + 路径 + diff；`Arguments` 仅在通用工具详情 `rz()` 中以折叠详情存在 | 基线 `WriteFileTool.tsx` 有 `<details>Show input</details>` + 原始 JSON（第 329 行）；`ToolCallRow.tsx` 渲染 `tool-call-arguments` JSON 与元数据列表 | **有差距（截图 #13）**（R6-01/R6-02/R6-03/R6-04） |
| 工具卡片（bash/search/web/MCP） | `Bash` + 命令 + `Output`（`Raw ${r} output` 仅失败/特定场景）；`Search`/`Fetch webpage`；搜索/网页专用摘要；MCP 进度/输出 | 基线 `BashTool/SearchTools/WebTools/McpToolCard` 渲染原始 JSON 参数与元数据 | **有差距（截图 #13）**（R6-03） |
| 工具调用分组 | `ToolCallGroupPanel`、`Showing ${e} earlier tool calls`、`Showing ${e} earlier steps`、`data-tool-call-list-item-key` | 未找到实现 | 缺失（低优先） |
| Diff 行样式 | `bg-diffBlob-addLine` / `delLine` / `text-diffBlob-*`、`--diff-intralineWord-fgColor` | 基线使用 `diff-surface.css`/`diff-viewer.css` 的对应 class（`DiffSurface.tsx`、`DiffHunkView.tsx`） | 一致 |
| 权限模式 | `Always ask` / `Ask before running tools.` / `Approve all` / `Run tools without asking.` | 无权限模式选择 UI（会话级） | 缺失（中优先） |
| 模型选择 | `composer-DIv7Hazy.js` 模型菜单 + 推理强度选择；`Model selection is unavailable` | 基线有模型菜单（`composer-model-button`），无推理强度选择 | 部分 |
| 空态提示 | `ChatSessionShell-DQaf0MOT.js` 的 10 条提示（`This session is your scratch pad...`、`Type / to explore session commands.` 等） | 基线 `ConversationEmptyState.tsx` 有自己的文案集合 | 待对齐（低优先） |
| 默认标题 | `New session`（`ChatSessionShell` `F=\`New session\``） | 已有 | 一致 |
| 页面标题 | `<title>GitHub Copilot</title>` | 一致 | 一致 |
| 实时传输 | 原版只有 WebSocket（`useWebSocketTransport`）；**`EventSource`/`text/event-stream`/`Last-Event-ID` 全 bundle 0 命中** | 重建 WS 已实现；SSE 不在基线 | SSE 属**新增能力**（用户要求，R6-05/R6-06），不是"还原原版" |
| 流式 Markdown | `streamingMarkdownBlocks`：已完成块冻结 + 尾块重解析、未闭合代码栅栏/HTML 注释挂起 | `parser.ts`/`MarkdownView.tsx` 为简化实现 | 功能差距（低优先） |
| 路由 | 原版 `/chats/new`、`/workspaces/:sessionId`、`/workflows?view=automations|dreaming|shared`、`/cloud-projects/...`、`/settings/account` 等 | 重建用 `/new`、`/workspaces/:workspaceId`、`/workflows`、`/cloud-projects/...`、`/settings`；多数路径重命名 | 路径命名差异（可接受，需在文档中登记） |
| 设置分区 | `settingsSections` ~130 个 id（`general-*`、`sessions-*`、`themes-*`、`accessibility-*`、`model-providers-*`、`account-*`、`managed-policies-*`、`computer-use-*`、`network-*`、`notifications-*`） | `features/settings/views/*` 按领域视图覆盖主要项，未逐项对齐全部 id | 部分 |
| Onboarding 波浪 | WebGL GLB（`invertocat-wave-DMKmGklN.glb`，liteScene） | 2D canvas 波浪；T01 修复 `addColorStop` 收到 CSS 变量字符串报错，改用 canvas 探针解析为真实颜色 | 实现方式不同（低优先） |

### 5.2 已确认一致/已还原的项

- 22 个原版 CSS + `first-paint-theme.css` 全部保留并重命名为可读文件名，`styles/original/README.md` 登记映射；
- `index.html` 启动壳（`startup-loader`、`Loading GitHub Copilot`、双屏幕阅读器 live region）逐字一致；
- 主题首屏恢复（`copilot.first-paint-theme.v2`、`data-theme-source=github`、`data-theme-tone`、`--first-paint-background`）一致；
- 侧栏空态、默认会话标题 `New session`、diff 行 class、主要导航项顺序与名称（除 `Home` 外）一致；
- 主要工具卡片文件名与注册表（`toolRegistry.tsx`）覆盖 bash/view/write/edit/delete/diff/plan/todo/approval/question/mcp/search/web；
- 后端会话命令含 `set_mode`（`SESSION_COMMANDS.setSessionMode`）、`create_session` 支持 `workspace_id` 持久化。

## 6. 差距清单（基线 `6bffc2f`，按优先级）

| 编号 | 差距 | 优先级 | 负责模块（基线文件） | 本轮任务 |
|---|---|---|---|---|
| G1 | 工具卡片展示原始 JSON 参数 / `Show input` / 元数据列表（截图 #13） | P0 | `frontend/src/features/conversation/{WriteFileTool,EditFileTool,DeleteFileTool,ToolCallRow,ToolCardShell,ViewTool,ReadFileTool,BashTool,SearchTools,WebTools,McpToolCard,DiffToolCard,FileChangesTool,PlanToolCard,TodoList,ToolApprovalCard,QuestionToolCard}.tsx` | R6-01..R6-04 |
| G2 | 侧栏 Sessions 未按工作区文件夹分组、无每组 `New session in <workspace>`（截图 #14） | P0 | `frontend/src/shell/{SidebarSessions,Sidebar}.tsx`、`features/chats/sessionPresentation.ts`、`stores/{sessionStore,workspaceStore}.ts` | R6-07 / R6-08 |
| G3 | 输入栏无法"在指定工作区新建会话"（选择列表与 `New session in <workspace>`）（截图 #14/#15） | P0 | `frontend/src/features/composer/MessageComposer.tsx`、`features/workspacePicker/*` | R6-09 / R6-20 |
| G4 | 对话中无法切换/持久化模式（`prompt-composer.mode.set` ↔ `set_session_mode`），只有本地 state（截图 #13/#15） | P0 | `frontend/src/features/composer/{MessageComposer,composerStrings}.ts`、`pages/{ChatDetailPage,NewSessionPage}.tsx` | R6-10 |
| G5 | 上下文用量无 UI（`UsageSummary` 未渲染、无底栏上下文指示与弹层、`/context` 无命令）（截图 #15） | P0 | `frontend/src/features/conversation/UsageSummary.tsx`、`features/composer/`、`backend/src/commands/`、`shared/src/domain/` | R6-11 / R6-12 / R6-13 |
| G6 | 实时流式仅有 WS；用户要求 SSE | P1（新需求） | `backend/src/server.ts`、`frontend/src/protocol/client.ts` | R6-05 / R6-06 |
| G7 | 侧栏导航 `home` 文案 `New` ≠ 原版 `Home` | P1 | `frontend/src/router/navConfig.ts` | 待修（见 §7） |
| G8 | 底栏模型标签缺推理强度后缀（原版 `模型名 · Qwen Low` 格式）、缺状态圆点 | P1 | `frontend/src/features/composer/` | R6-13 |
| G9 | 无权限模式选择（`Always ask` / `Assisted` / `Approve all`） | P1 | `frontend/src/features/composer/` | 后续 |
| G10 | 对话页整体密度/宽度/标题栏与时间线间距未按原版对齐（截图 #13） | P1 | `frontend/src/pages/ChatDetailPage.tsx`、`features/conversation/ConversationTimeline.tsx` | R6-14 |
| G11 | `Add context & more` 菜单、文件/文件夹附件入口的图标与文案未逐字对齐 | P2 | `frontend/src/features/composer/MessageComposer.tsx` | 后续 |
| G12 | 工具调用分组折叠（`ToolCallGroupPanel` / `Showing N earlier tool calls`）未实现 | P2 | `frontend/src/features/conversation/` | 后续 |
| G13 | 流式 Markdown 冻结块/尾块重解析语义缺失 | P2 | `frontend/src/features/markdown/parser.ts` | 后续 |
| G14 | 会话空态 10 条提示文案未对齐原版 | P2 | `frontend/src/features/conversation/ConversationEmptyState.tsx` | 后续 |
| G15 | Onboarding 波浪原版为 WebGL GLB，重建为 2D canvas | P2 | `frontend/src/features/onboarding/OnboardingWaveCanvas.tsx` | T01（只修颜色探针） |
| G16 | 路由命名与原版不完全一致（`/new` vs `/chats/new` 等） | P2 | `frontend/src/router/paths.ts` | 接受（文档登记） |
| G17 | 设置分区 id 全集未逐项对齐 | P2 | `frontend/src/features/settings/` | 后续 |

## 7. 截图 #13 / #14 / #15 涉及项专项结论

| 用户诉求 | 原版依据 | 基线问题 | 对应任务 |
|---|---|---|---|
| 工具卡片冗余数据（截图 #13：显示 arguments/JSON/元素数据） | 识别型工具走专用卡片（`Create file`/`Edit`/`Deleted`/`Bash`/`View` 等）；`Arguments` 只在通用工具详情的折叠详情 `rz()` 里出现，非默认正文 | `WriteFileTool.tsx:329` `Show input` 原始 JSON；`ToolCallRow.tsx:410` `data-testid="tool-call-arguments"` 原样 JSON + Duration 等元数据 | R6-01..R6-04 |
| SSE | 原版**无 SSE**，只有 WebSocket（`useWebSocketTransport`） | 基线只有 WS；SSE 需新增（后端 `/events` + 前端 `sseClient`，与 WS 合并、去重、Last-Event-ID） | R6-05 / R6-06 |
| 侧栏工作区分组（截图 #14） | `App-CadoFbyw.js` Sessions 分组树：工作区行 + 缩进会话行 + 组内 `New session in <workspace>` + `Open repository` / `Create from…` | 基线按 `repository` 分组，无工作区文件夹行与组内新建动作 | R6-07 / R6-08 |
| 指定工作区新建会话（截图 #14/#15） | 侧栏组内 `New session in <workspace>`；composer 工作区选择器 | 基线 composer 菜单只能切换本地工作区状态，不创建绑定该工作区的会话；侧栏无此入口 | R6-09（+ R6-20 选择弹窗） |
| 会话中切换模式（截图 #13/#15） | `interactive`/`plan`/`autopilot`，命令 `prompt-composer.mode.set`，提示 `Mode updated to X`；权限 `Always ask`/`Assisted`/`Approve all` | 基线有模式菜单但只改本地 state，无持久化、无权限模式 | R6-10 |
| 上下文查看位置（截图 #15，且不许放侧栏） | 原版在 composer 底栏上下文指示 + `Context usage breakdown` 弹层 + `Tokens` 明细 + `Compact conversation`；`/context` → `session.context.show` | 基线 `UsageSummary`/`ConversationStatusBar` 组件存在但未渲染；无底栏上下文、无弹层、无命令；侧栏无上下文（无需移除） | R6-11 / R6-12 / R6-13 |

## 8. SSE 结论

- 对全部 1567 个 JS 与 2 个 HTML 的 grep：`EventSource`、`text/event-stream`、`Last-Event-ID`、`server-sent` 均 **0 命中**；
  `SSE` 字面量 88 次全部是单词子串（如 `MESSAGE`/`ASSESS` 等大小写不敏感匹配或编码字符串）。
- 原版实时通道是 WebSocket：`new WebSocket`/`WebSocket(` 仅出现在 `useWebSocketTransport-B_zITPWP.js`、
  `UniverWorkbookCanvas-DQB7yStm.js`、`rfb-Cw3mtRGP.js`（rfb 为远程桌面协议）。
- 因此 SSE（后端 `/events` + 前端 `sseClient`）是**用户新增需求**，不属于"原版还原"，实现时不应破坏 WS 测试与行为。

## 9. 仍未覆盖 / 建议

1. 未逐个打开的 ~1000 个小 app chunk（多为设置子视图、PR/Issue 子组件、云项目子视图）：若后续要做逐页像素级对照，应另起任务按域名逐 chunk 精读。
2. 巨型文件 `useWebSocketTransport-B_zITPWP.js` 内实际包含 30+ 个逻辑模块（侧栏 store、权限模式、chatFacts、conversationIngest 等），后续重构类任务应先在该文件内 grep 出对应符号片段再改。
3. 截图 #13/#14/#15 的修复效果由 R6-18 视觉 QA 与 R6-17 契约测试验证，本报告不替代实测。
4. 文档索引：`docs/subsystems/63-full-audit.md`、`docs/INDEX.md`（由 R6-19 统一登记 S63）。
