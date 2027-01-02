# COVERAGE — 资产到领域覆盖矩阵（v2 忠实还原）

由 `node tools/audit-coverage.mjs --write` 生成；数据来源 `github-app-no-soure/files/github-exe-extracted/_report.json`。
生成日期：2027-01-02。

## 总计

| 指标 | 数值 |
|---|---|
| 提取资产条目 | 1854（ok 1854 / fail 0） |
| 已归类到 R01–R104 | 1852 |
| 非代码元数据 | 2 |
| 未归类 | 0 |
| 原始大小（raw / comp） | 81580824 / 23489296 字节 |

## 类别统计

| 类别 | 说明 | 数量 |
|---|---|---|
| `js-view` | JS 视图/组件 | 798 |
| `syntax` | 语法（Shiki grammar / CodeMirror mode） | 332 |
| `js-state` | JS 状态/store/通用 hook | 169 |
| `icon` | 图标 | 136 |
| `locale` | locale 数据 | 78 |
| `font` | 字体 | 77 |
| `theme` | 主题（Shiki theme / 主题引导） | 66 |
| `vendor` | vendor 依赖 | 57 |
| `hash-chunk` | 哈希命名 chunk | 56 |
| `media` | 媒体/图片 | 47 |
| `css` | CSS | 23 |
| `worker` | Web Worker | 11 |
| `metadata` | 非代码元数据 | 2 |
| `html` | HTML 入口 | 2 |

## 领域矩阵（R01–R104）

| ID | 成员 | 领域 | research | subsystem | 文档状态 | 资产数 | 类别分布 |
|---|---|---|---|---|---|---|---|
| R01 | redo-01 | 核心入口与壳层 | `docs/research/01-core-shell.md` | `docs/subsystems/01-core-shell.md` | complete | 25 | js-view:20, js-state:3, html:2 |
| R02 | redo-02 | 路由与导航 / 命令面板 | `docs/research/02-routing.md` | `docs/subsystems/02-routing.md` | complete | 32 | js-view:27, js-state:5 |
| R03 | redo-03 | CSS / 字体 / 媒体与 UI 基础件 | `docs/research/03-design-system.md` | `docs/subsystems/03-css-formatting.md`<br>`docs/subsystems/03-design-system.md` | complete | 205 | font:77, js-view:58, media:47, css:23 |
| R04 | redo-04 | WebSocket flat 协议（前后端） | `docs/research/04-transport.md` | `docs/subsystems/04-transport.md` | complete | 8 | js-view:5, js-state:3 |
| R05 | redo-05 | 状态层与全局 store / 通用 hooks | `docs/research/05-state.md` | `docs/subsystems/05-state.md` | complete | 72 | js-state:56, vendor:12, js-view:3, worker:1 |
| R06 | redo-06 | 设置与偏好 | `docs/research/06-settings.md` | `docs/subsystems/06-settings.md` | complete | 52 | js-view:40, js-state:12 |
| R07 | redo-07 | 登录 / 引导 / 账户 | `docs/research/07-auth.md` | `docs/subsystems/07-auth.md` | complete | 11 | js-view:7, js-state:4 |
| R08 | redo-08 | 会话列表 / Grid / 会话 RPC | `docs/research/08-chats.md` | `docs/subsystems/08-chats.md` | complete | 27 | js-view:23, js-state:4 |
| R09 | redo-09 | 会话详情 / 对话时间线 | `docs/research/09-conversation.md` | `docs/subsystems/09-conversation.md` | complete | 16 | js-view:13, js-state:3 |
| R10 | redo-10 | Composer 输入框 / NewSession | `docs/research/10-composer.md` | `docs/subsystems/10-composer.md` | complete | 16 | js-view:12, js-state:4 |
| R11 | redo-11 | 工作区 | `docs/research/11-workspaces.md` | `docs/subsystems/11-workspace-picker.md`<br>`docs/subsystems/11-workspaces.md` | complete | 24 | js-view:15, js-state:9 |
| R12 | redo-12 | 终端 | `docs/research/12-terminal.md` | `docs/subsystems/12-right-panel.md`<br>`docs/subsystems/12-terminal.md` | complete | 11 | js-view:9, vendor:1, js-state:1 |
| R13 | redo-13 | Git / Diff 视图 | `docs/research/13-git-diff.md` | `docs/subsystems/13-git-diff.md` | complete | 7 | js-view:6, worker:1 |
| R14 | redo-14 | Pull Requests | `docs/research/14-pulls.md` | `docs/subsystems/14-pulls.md` | complete | 15 | js-view:13, worker:2 |
| R15 | redo-15 | Issues / My Work / Inbox | `docs/research/15-work-items.md` | `docs/subsystems/15-inbox-mywork.md`<br>`docs/subsystems/15-work-items.md` | complete | 23 | js-view:18, js-state:5 |
| R16 | redo-16 | 仓库与代码浏览 | `docs/research/16-repositories.md` | `docs/subsystems/16-repositories.md` | complete | 42 | js-view:35, js-state:7 |
| R17 | redo-17 | 文件查看器 / 编辑器 | `docs/research/17-viewers.md` | `docs/subsystems/17-viewers.md` | complete | 46 | vendor:28, js-view:11, js-state:6, worker:1 |
| R18 | redo-18 | Spaces 画布宿主 / 3D 场景 | `docs/research/18-canvas.md` | `docs/subsystems/13-canvas.md`<br>`docs/subsystems/18-canvas.md` | complete | 29 | js-view:27, js-state:1, vendor:1 |
| R19 | redo-19 | 工作流 / 云项目 / 软件工厂 / Takeoff | `docs/research/19-workflows.md` | `docs/subsystems/19-workflows.md` | complete | 94 | js-view:80, js-state:14 |
| R20 | redo-20 | 扩展 / MCP / 技能 / 连接器 | `docs/research/20-extensions.md` | `docs/subsystems/20-extensions.md` | complete | 22 | js-view:16, js-state:6 |
| R21 | redo-21 | 语音与 Dispatch | `docs/research/21-voice.md` | `docs/subsystems/21-voice.md` | complete | 18 | js-view:14, js-state:4 |
| R22 | redo-22 | 通知 / toast / 弹层 / tooltip | `docs/research/22-notifications.md` | `docs/subsystems/22-notifications.md` | complete | 29 | js-view:29 |
| R23 | redo-23 | 首页 / 最近 / 全局搜索 | `docs/research/23-home-search.md` | `docs/subsystems/23-home-search.md`<br>`docs/subsystems/23-search.md` | complete | 12 | js-view:10, js-state:2 |
| R24 | redo-24 | 年度回顾 / 产品更新 / 诊断 / Dashboard | `docs/research/24-misc-features.md` | `docs/subsystems/24-misc-features.md` | complete | 24 | js-view:23, js-state:1 |
| R25 | redo-25 | 浏览器预览与媒体 | `docs/research/25-browser-media.md` | `docs/subsystems/25-browser-media.md` | complete | 24 | js-view:22, js-state:2 |
| R26 | redo-26 | Markdown 渲染与图表（Mermaid / KaTeX / Vega） | `docs/research/26-markdown-charts.md` | `docs/subsystems/26-markdown-charts.md` | complete | 162 | js-view:88, hash-chunk:56, vendor:13, worker:4, js-state:1 |
| R27 | redo-27 | 国际化与格式化（含 locale） | `docs/research/27-i18n.md` | `docs/subsystems/27-i18n.md` | complete | 92 | locale:78, js-view:12, js-state:2 |
| R28 | redo-28 | 遥测 / 特性开关 / 实验 | `docs/research/28-flags-telemetry.md` | `docs/subsystems/28-flags-telemetry.md` | complete | 17 | js-view:12, js-state:5 |
| R29 | redo-29 | 后端核心与 SQLite 持久化 | `docs/research/29-backend-core.md` | `docs/subsystems/29-backend-core.md` | complete | 0 | — |
| R30 | redo-30 | 后端原版命令面 | `docs/research/30-command-surface.md` | `docs/subsystems/30-command-surface.md` | complete | 0 | — |
| R31 | redo-31 | 后端会话流式引擎（通用纯函数/工具归此） | `docs/research/31-agent-engine.md` | `docs/subsystems/31-agent-engine.md` | complete | 78 | js-view:78 |
| R32 | redo-32 | 活动 / 安全 / 脉冲页面 | `docs/research/32-activity-security.md` | `docs/subsystems/32-activity-security.md` | complete | 2 | js-view:2 |
| R33 | redo-33 | GitHub 数据层 / 后端 PR·Issue·仓库命令 | `docs/research/33-github-data.md` | `docs/subsystems/33-github-data.md` | complete | 12 | js-view:11, js-state:1 |
| R34 | redo-34 | 办公文档画布 / Gist / Invertocat | `docs/research/34-office-canvases.md` | `docs/subsystems/34-office-canvases.md` | complete | 19 | js-view:18, js-state:1 |
| R35 | redo-35 | 空间与小组件 | `docs/research/35-spaces.md` | `docs/subsystems/35-spaces.md` | complete | 6 | js-view:5, worker:1 |
| R36 | redo-36 | 原生桌面仿真层 | `docs/research/36-native-layer.md` | `docs/subsystems/36-native-layer.md` | complete | 31 | js-view:24, js-state:5, vendor:2 |
| R37 | redo-37 | 测试与验证基建 | `docs/research/37-testing.md` | `docs/subsystems/37-testing.md` | complete | 0 | — |
| R38 | redo-38 | Mock 数据与种子工厂 | `docs/research/38-mock-data.md` | `docs/subsystems/38-mock-data.md` | complete | 0 | — |
| R39 | redo-39 | 文档与资产覆盖审计 | `docs/research/39-docs-audit.md` | `docs/subsystems/39-docs-audit.md` | complete | 0 | — |
| R40 | redo-40 | 原版视觉 QA（图标 / 字体 / 主题 / 语法目录） | `docs/research/40-visual-qa.md`<br>`docs/research/94-visual-qa.md` | `docs/subsystems/40-visual-qa.md`<br>`docs/subsystems/94-visual-qa.md` | complete | 549 | syntax:332, icon:136, theme:66, js-view:12, js-state:2, worker:1 |
| R41 | redo-41 | 模型提供商 / LLM | `docs/research/41-llm-providers.md` | `docs/subsystems/41-llm-providers.md` | complete | 0 | — |
| R42 | redo-42 | Get Started 独立引导页 | `docs/research/42-get-started.md` | `docs/subsystems/42-get-started.md` | complete | 0 | — |
| R43 | redo-43 | 云端浏览器认证与 kcool.work API | `docs/research/43-cloud-auth.md` | `docs/subsystems/43-cloud-auth.md` | complete | 0 | — |
| R44 | redo-44 | 云端界面（项目 / 工作流 / Takeoff / Dreaming / 工厂） | `docs/research/44-cloud-ui.md` | `docs/subsystems/44-cloud-ui.md` | complete | 0 | — |
| R45 | redo-45 | 独立登录与引导页 | `docs/research/45-auth-pages.md` | `docs/subsystems/45-auth-pages.md` | complete | 0 | — |
| R46 | redo-46 | UI 交互修复（composer 弹层 / 设置滚动 / 下拉组件） | `docs/research/46-ui-fixes.md` | `docs/subsystems/46-ui-fixes.md` | complete | 0 | — |
| R47 | redo-47 | 第二轮视觉 QA | `docs/research/47-visual-qa-round2.md` | `docs/subsystems/47-visual-qa-round2.md` | complete | 0 | — |
| R48 | redo-48 | 账户菜单与云端账户分区 | — | `docs/subsystems/48-account-menu.md` | partial | 0 | — |
| R49 | redo-49 | GitHub OAuth 浏览器登录（统一配置） | `docs/research/49-oauth-login.md` | `docs/subsystems/49-oauth-login.md` | complete | 0 | — |
| R50 | redo-50 | 登录门禁（RequireAuth） | `docs/research/50-auth-gate.md`<br>`docs/research/50-login-design.md` | `docs/subsystems/50-login-design.md` | complete | 0 | — |
| R51 | redo-51 | 原生文件夹选择器 | `docs/research/51-folder-picker.md` | `docs/subsystems/50-folder-picker.md` | complete | 0 | — |
| R52 | redo-52 | 第三轮视觉 QA | `docs/research/52-visual-qa-round3.md` | `docs/subsystems/52-visual-qa-round3.md` | complete | 0 | — |
| R54 | redo-54 | 对话区组件完整还原 | `docs/research/53-conversation-ui.md`<br>`docs/research/54-conv-approvals.md`<br>`docs/research/54-conv-attachments.md`<br>`docs/research/54-conv-chat-page.md`<br>`docs/research/54-conv-data.md`<br>`docs/research/54-conv-errors.md`<br>`docs/research/54-conv-events.md`<br>`docs/research/54-conv-file-preview.md`<br>`docs/research/54-conv-icons.md`<br>`docs/research/54-conv-markdown.md`<br>`docs/research/54-conv-message-actions.md`<br>`docs/research/54-conv-message-bubble.md`<br>`docs/research/54-conv-model-change.md`<br>`docs/research/54-conv-questions.md`<br>`docs/research/54-conv-registry.md`<br>`docs/research/54-conv-status.md`<br>`docs/research/54-conv-thinking.md`<br>`docs/research/54-conv-timeline.md`<br>`docs/research/54-conv-todo-plan.md`<br>`docs/research/54-conv-tool-bash.md`<br>`docs/research/54-conv-tool-diff.md`<br>`docs/research/54-conv-tool-files.md`<br>`docs/research/54-conv-tool-mcp.md`<br>`docs/research/54-conv-tool-search.md`<br>`docs/research/54-conv-toolcall.md` | `docs/subsystems/53-conversation-ui.md`<br>`docs/subsystems/54-conv-approvals.md`<br>`docs/subsystems/54-conv-attachments.md`<br>`docs/subsystems/54-conv-chat-page.md`<br>`docs/subsystems/54-conv-data.md`<br>`docs/subsystems/54-conv-errors.md`<br>`docs/subsystems/54-conv-events.md`<br>`docs/subsystems/54-conv-file-preview.md`<br>`docs/subsystems/54-conv-icons.md`<br>`docs/subsystems/54-conv-markdown.md`<br>`docs/subsystems/54-conv-message-actions.md`<br>`docs/subsystems/54-conv-message-bubble.md`<br>`docs/subsystems/54-conv-model-change.md`<br>`docs/subsystems/54-conv-questions.md`<br>`docs/subsystems/54-conv-registry.md`<br>`docs/subsystems/54-conv-status.md`<br>`docs/subsystems/54-conv-thinking.md`<br>`docs/subsystems/54-conv-timeline.md`<br>`docs/subsystems/54-conv-todo-plan.md`<br>`docs/subsystems/54-conv-tool-bash.md`<br>`docs/subsystems/54-conv-tool-diff.md`<br>`docs/subsystems/54-conv-tool-files.md`<br>`docs/subsystems/54-conv-tool-mcp.md`<br>`docs/subsystems/54-conv-tool-search.md`<br>`docs/subsystems/54-conv-toolcall.md` | complete | 0 | — |
| R55 | redo-55 | 第四轮视觉 QA | `docs/research/55-visual-qa-round4.md` | `docs/subsystems/55-visual-qa-round4.md` | complete | 0 | — |
| R56 | redo-56 | 对话工具卡片与斜杠菜单还原（第五轮） | `docs/research/56-bash-card.md`<br>`docs/research/56-chat-layout.md`<br>`docs/research/56-composer-workspace.md`<br>`docs/research/56-conv-approvals.md`<br>`docs/research/56-conv-questions.md`<br>`docs/research/56-conversation-css.md`<br>`docs/research/56-diff-cards.md`<br>`docs/research/56-markdown-polish.md`<br>`docs/research/56-mcp-plan-cards.md`<br>`docs/research/56-message-polish.md`<br>`docs/research/56-search-web.md`<br>`docs/research/56-slash-commands.md`<br>`docs/research/56-slash-menu.md`<br>`docs/research/56-todo-plan.md`<br>`docs/research/56-tool-card-shell.md`<br>`docs/research/56-view-tool.md`<br>`docs/research/56-write-tools.md` | `docs/subsystems/56-bash-card.md`<br>`docs/subsystems/56-chat-layout.md`<br>`docs/subsystems/56-composer-workspace.md`<br>`docs/subsystems/56-conv-approvals.md`<br>`docs/subsystems/56-conv-questions.md`<br>`docs/subsystems/56-conversation-css.md`<br>`docs/subsystems/56-diff-cards.md`<br>`docs/subsystems/56-markdown-polish.md`<br>`docs/subsystems/56-mcp-plan-cards.md`<br>`docs/subsystems/56-message-polish.md`<br>`docs/subsystems/56-search-web.md`<br>`docs/subsystems/56-slash-commands.md`<br>`docs/subsystems/56-slash-menu.md`<br>`docs/subsystems/56-todo-plan.md`<br>`docs/subsystems/56-tool-card-shell.md`<br>`docs/subsystems/56-view-tool.md`<br>`docs/subsystems/56-write-tools.md` | complete | 0 | — |
| R57 | redo-57 | Electron 桌面壳与桌面构建/启动（第五轮） | `docs/research/57-desktop-runtime.md`<br>`docs/research/57-desktop-shell.md` | `docs/subsystems/57-desktop-shell.md` | complete | 0 | — |
| R58 | redo-58 | 第五轮视觉 QA | `docs/research/58-visual-qa-round5.md` | `docs/subsystems/58-visual-qa-round5.md` | complete | 0 | — |
| R59 | redo-59 | SSE 事件流（后端 /events + 前端 sseClient，与 WS 合并） | `docs/research/59-sse-client.md`<br>`docs/research/59-sse.md` | `docs/subsystems/59-sse-client.md`<br>`docs/subsystems/59-sse.md` | complete | 0 | — |
| R60 | redo-60 | 侧栏 Sessions 按工作区分组与工作区切换 | `docs/research/60-sidebar-data.md`<br>`docs/research/60-sidebar.md` | `docs/subsystems/60-sidebar-data.md`<br>`docs/subsystems/60-sidebar.md` | complete | 0 | — |
| R61 | redo-61 | 会话中切换模式（Autopilot / Interactive 等） | `docs/research/61-mode.md` | `docs/subsystems/61-mode.md` | complete | 0 | — |
| R62 | redo-62 | 上下文用量底栏与弹层 | `docs/research/62-context-ui.md`<br>`docs/research/62-context.md` | `docs/subsystems/62-context-ui.md`<br>`docs/subsystems/62-context.md` | complete | 0 | — |
| R63 | redo-63 | 第六轮全量审计报告 | `docs/research/63-full-audit.md` | `docs/subsystems/63-full-audit.md` | complete | 0 | — |
| R64 | redo-64 | 第六轮视觉 QA | `docs/research/64-visual-qa-round6.md` | `docs/subsystems/64-visual-qa-round6.md` | complete | 0 | — |
| R65 | redo-65 | 第六轮 Composer 控件与指定工作区新建会话（多文件按编号归入） | `docs/research/65-composer-footer.md`<br>`docs/research/65-workspace-picker.md` | `docs/subsystems/65-composer-footer.md`<br>`docs/subsystems/65-workspace-picker.md` | complete | 0 | — |
| R66 | redo-66 | 登录持久化（cookie / Electron partition / SQLite 恢复） | `docs/research/66-login-persist.md` | `docs/subsystems/66-login-persist.md` | complete | 0 | — |
| R67 | redo-67 | 账户菜单向上展开 | `docs/research/67-account-menu.md` | `docs/subsystems/67-account-menu.md` | complete | 0 | — |
| R68 | redo-68 | 移除 Projects 分区与思考过程显示修复 | `docs/research/68-remove-projects.md`<br>`docs/research/68-thinking.md` | `docs/subsystems/68-remove-projects.md`<br>`docs/subsystems/68-thinking.md` | complete | 0 | — |
| R69 | redo-69 | 移除工具下方重复结果行 | `docs/research/69-tool-results.md` | `docs/subsystems/69-tool-results.md` | complete | 0 | — |
| R70 | redo-70 | Composer 底栏可点击控件（工作区 / 模型 / 模式 / 上下文）与指定工作区新建会话 | `docs/research/70-composer-controls.md` | `docs/subsystems/70-composer-controls.md` | complete | 0 | — |
| R71 | redo-71 | 原版系统提示词提取与接入 | `docs/research/71-system-prompt.md` | `docs/subsystems/71-system-prompt.md` | complete | 0 | — |
| R72 | redo-72 | 默认桌面端启动（网页版仅 --web） | `docs/research/72-desktop-default.md` | `docs/subsystems/72-desktop-default.md` | complete | 0 | — |
| R73 | redo-73 | worktree 清理脚本 | `docs/research/73-worktree-cleanup.md` | `docs/subsystems/73-worktree-cleanup.md` | complete | 0 | — |
| R74 | redo-74 | 流式工具参数增量（后端 + 前端） | `docs/research/74-streaming-tool-args.md`<br>`docs/research/74-tool-stream-frontend.md` | `docs/subsystems/74-streaming-tool-args.md`<br>`docs/subsystems/74-tool-stream-frontend.md` | complete | 0 | — |
| R75 | redo-75 | 写入/编辑文件逐行实时 diff | `docs/research/75-write-diff-live.md` | `docs/subsystems/75-write-diff-live.md` | complete | 0 | — |
| R76 | redo-76 | SSE 逐 token 平滑输出（no-buffer / flush / rAF） | `docs/research/76-sse-smooth.md` | `docs/subsystems/76-sse-smooth.md` | complete | 0 | — |
| R77 | redo-77 | 工具调用分组头与折叠 | `docs/research/77-tool-groups.md` | `docs/subsystems/77-tool-groups.md` | complete | 0 | — |
| R78 | redo-78 | 时间线左侧连接线与工序节点 | `docs/research/78-tree-line.md` | `docs/subsystems/78-tree-line.md` | complete | 0 | — |
| R79 | redo-79 | View 卡片（语法高亮 + 行号 + footer meta + 复制） | `docs/research/79-view-card.md` | `docs/subsystems/79-view-card.md` | complete | 0 | — |
| R80 | redo-80 | Bash / PowerShell 卡片 | `docs/research/80-bash-card.md` | `docs/subsystems/80-bash-card.md` | complete | 0 | — |
| R81 | redo-81 | ToolCodeView 代码视图组件 | `docs/research/81-tool-code-view.md` | `docs/subsystems/81-tool-code-view.md` | complete | 0 | — |
| R82 | redo-82 | 工具卡片外壳 ToolCardShell | `docs/research/82-tool-card-shell.md` | `docs/subsystems/82-tool-card-shell.md` | complete | 0 | — |
| R83 | redo-83 | 工具卡片标题与 Thought for 行 | `docs/research/83-tool-titles.md` | `docs/subsystems/83-tool-titles.md` | complete | 0 | — |
| R84 | redo-84 | 流式消息平滑渲染 | `docs/research/84-smooth-render.md` | `docs/subsystems/84-smooth-render.md` | complete | 0 | — |
| R85 | redo-85 | 第八轮视觉 QA | `docs/research/85-visual-qa-round8.md` | `docs/subsystems/85-visual-qa-round8.md` | complete | 0 | — |
| R86 | redo-86 | 原版工具卡片 UI 调研 | `docs/research/86-original-tool-ui.md` | `docs/subsystems/86-original-tool-ui.md` | complete | 0 | — |
| R87 | redo-87 | 工具卡片折叠状态管理 | `docs/research/87-tool-disclosure.md` | `docs/subsystems/87-tool-disclosure.md` | complete | 0 | — |
| R88 | redo-88 | 行 diff 算法（lineDiff） | `docs/research/88-line-diff.md` | `docs/subsystems/88-line-diff.md` | complete | 0 | — |
| R89 | redo-89 | 流式 UI 与第八轮流式测试 | `docs/research/89-streaming-ui.md` | `docs/subsystems/89-streaming-ui.md` | complete | 0 | — |
| R94 | redo-94 | 第九轮 A 域：登录重设计 / 模型提供商 / 设置侧栏 / 状态栏 | `docs/research/94-auth-flow.md`<br>`docs/research/94-login-redesign.md`<br>`docs/research/94-login-review-1.md`<br>`docs/research/94-login-review-2.md`<br>`docs/research/94-model-providers.md`<br>`docs/research/94-oauth-device.md`<br>`docs/research/94-session-status-bar.md`<br>`docs/research/94-settings-sidebar.md` | `docs/subsystems/94-auth-flow.md`<br>`docs/subsystems/94-login-redesign.md`<br>`docs/subsystems/94-model-providers.md`<br>`docs/subsystems/94-oauth-device.md`<br>`docs/subsystems/94-session-status-bar.md`<br>`docs/subsystems/94-settings-sidebar.md` | complete | 0 | — |
| R95 | redo-95 | 第九轮 B 域：对话与输入栏 | `docs/research/95-r9b-conversation-composer.md`<br>`docs/research/95-r9b-i18n-check.md` | `docs/subsystems/95-r9b-conversation-composer.md` | complete | 0 | — |
| R96 | redo-96 | 第九轮 C 域：PR 页签与桌面标题栏 | `docs/research/96-r9c-pr-titlebar.md` | `docs/subsystems/96-r9c-pr-titlebar.md` | complete | 0 | — |
| R98 | redo-98 | 第十轮：状态栏菜单（Model/Effort/Context）/ Tokens 缓存命中率 / 会话偏好透传 / @ 不预置 / OAuth 自定义区块 | `docs/research/98-round10.md` | `docs/subsystems/98-round10.md` | complete | 0 | — |
| R101 | redo-101 | 第十八轮：供应商自定义请求头 / 工作区右键删除与菜单图标 / 会话菜单图标 / 上下文弹层间距 / Pulse 旁 token 箭头 / 消息细节 / 编辑消息回退代码 / 删除状态栏 Retry | `docs/research/101-round18.md` | `docs/subsystems/101-round18.md` | complete | 0 | — |
| R102 | redo-102 | 子代理自动调用与通话（无编排模式） | `docs/research/102-swarm-orchestration.md` | `docs/subsystems/102-swarm-orchestration.md` | complete | 0 | — |
| R103 | redo-103 | 子代理工具与 MCP 风格调用协议 | `docs/research/103-swarm-tools-mcp.md` | `docs/subsystems/103-swarm-tools-mcp.md` | complete | 0 | — |
| R104 | redo-104 | 子代理入口与输出顺序设计（去编排模式/流程图） | `docs/research/104-swarm-redesign.md` | `docs/subsystems/104-swarm-redesign.md` | complete | 0 | — |

## 哈希命名 chunk（56 个纯哈希分块，经导入关系归类）

| chunk | 解析领域 | 直接引用方数量 | 直接引用方 |
|---|---|---|---|
| `/assets/DR6PKOQU-ZhcyrnXo.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/GY35JXOZ-DGSIjZ2o.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/G3MDBVQH-BZmnMkFw.js` | R26 | 2 | BNMLP6AG-C_Bc7xm_.js, QYHQDLKZ-CpkdBEJq.js |
| `/assets/XRRJ35LF-aUr7QzVp.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/KQOEJWJY-D-kJZ0RY.js` | R26 | 6 | FT5I3RHX-DpdKNF5e.js, MWY2J62P-bkiTqPve.js, NU5M23IW-DoyDa6Nw.js, UXCHDUKG-CkszdNjj.js |
| `/assets/5THPTBWS-Ce_hS451.js` | R26 | 2 | GY35JXOZ-DGSIjZ2o.js, NU5M23IW-DoyDa6Nw.js |
| `/assets/UHTQJXKL-BXxBPIgG.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/VKNV3BUX-CTR27CTb.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/E4RJ7UJB-DTQCTUhh.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/FP7KDXVC-DfJ__ksq.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/7WLXJQOR-D6QVYUu9.js` | R26 | 3 | F653G4FO-M_FtaGFj.js, N2QHACHQ-CclFJ1sa.js, QYHQDLKZ-CpkdBEJq.js |
| `/assets/VMV7XPHP-BgeCwgCA.js` | R26 | 13 | 2DXBBFLN-CpY9VC7U.js, 4UF3HTLV-Dse2ukf3.js, AKE5O7KZ-CKcmZngr.js, E4RJ7UJB-DTQCTUhh.js |
| `/assets/4TTDE5I4-CpBbdh4q.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/MWY2J62P-bkiTqPve.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/PU4ISKXV-CXEO9hhp.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/FKCDD66M-D_A5wn_D.js` | R26 | 7 | AAXQQPKT-h_FeGXad.js, BNMLP6AG-C_Bc7xm_.js, F653G4FO-M_FtaGFj.js, N2QHACHQ-CclFJ1sa.js |
| `/assets/DKTLEL5E-DciMwFJ1.js` | R26 | 29 | 2DXBBFLN-CpY9VC7U.js, 46IJ22JX-DjqS0sBq.js, 4TTDE5I4-CpBbdh4q.js, AAXQQPKT-h_FeGXad.js |
| `/assets/MFVI5XKI-DEXW6zl4.js` | R26 | 2 | AAXQQPKT-h_FeGXad.js, QYHQDLKZ-CpkdBEJq.js |
| `/assets/H5EEJPP2-BCKW_O8f.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/2DXBBFLN-CpY9VC7U.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/4UF3HTLV-Dse2ukf3.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/ERTIBQVS-Dij-axOQ.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/46IJ22JX-DjqS0sBq.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/NU5M23IW-DoyDa6Nw.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/UEXXS2NB-Bblo5Sd4.js` | R26 | 3 | FP7KDXVC-DfJ__ksq.js, MXGNCBL2-YIR0c-kk.js, OGLU4SIR-_J0yOiiy.js |
| `/assets/RZSVICHU-CsryxVW6.js` | R26 | 41 | 2DXBBFLN-CpY9VC7U.js, 46IJ22JX-DjqS0sBq.js, 4TTDE5I4-CpBbdh4q.js, 4UF3HTLV-Dse2ukf3.js |
| `/assets/URA2L2QI-DS_it0zI.js` | R26 | 7 | 46IJ22JX-DjqS0sBq.js, AAXQQPKT-h_FeGXad.js, F653G4FO-M_FtaGFj.js, KS3BB3KE-BLBs0xNy.js |
| `/assets/KXJRRZHI-BWKwVO3n.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/RVARI57O-CgA1WoRv.js` | R26 | 2 | 4TTDE5I4-CpBbdh4q.js, ZF3OVT4B-CWy_UWp2.js |
| `/assets/OUNS5N76-CC5QrDzX.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/UXCHDUKG-CkszdNjj.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/AAXQQPKT-h_FeGXad.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/NV4XNBIS-DirGm2wa.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/F653G4FO-M_FtaGFj.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/JZWSX6AR-B64OzG35.js` | R26 | 8 | AAXQQPKT-h_FeGXad.js, BNMLP6AG-C_Bc7xm_.js, F653G4FO-M_FtaGFj.js, N2QHACHQ-CclFJ1sa.js |
| `/assets/ZF3OVT4B-CWy_UWp2.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/KS3BB3KE-BLBs0xNy.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/AKE5O7KZ-CKcmZngr.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/HWDLEDTA-B3aKDPG5.js` | R26 | 18 | 46IJ22JX-DjqS0sBq.js, AAXQQPKT-h_FeGXad.js, AKE5O7KZ-CKcmZngr.js, BNMLP6AG-C_Bc7xm_.js |
| `/assets/N2QHACHQ-CclFJ1sa.js` | R26 | 3 | H5EEJPP2-BCKW_O8f.js, NV4XNBIS-DirGm2wa.js, flowchart-PF23AjV-.js |
| `/assets/FT5I3RHX-DpdKNF5e.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/EJ5KOXYD-CO3Nf6p0.js` | R26 | 5 | F653G4FO-M_FtaGFj.js, MWY2J62P-bkiTqPve.js, MermaidRendererImpl-Cq37bNvP.js, N2QHACHQ-CclFJ1sa.js |
| `/assets/FTXIJQGB-CggtIYAM.js` | R26 | 2 | F653G4FO-M_FtaGFj.js, N2QHACHQ-CclFJ1sa.js |
| `/assets/GUJTEFZK-DPEFMf5Q.js` | R26 | 22 | 46IJ22JX-DjqS0sBq.js, 4TTDE5I4-CpBbdh4q.js, AAXQQPKT-h_FeGXad.js, BNMLP6AG-C_Bc7xm_.js |
| `/assets/WEVWDWVA-Q2ANvKKe.js` | R26 | 2 | FP7KDXVC-DfJ__ksq.js, MXGNCBL2-YIR0c-kk.js |
| `/assets/YFKBLVVN-DuxS7UAI.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/ND66TM4A-BFiLn1jT.js` | R26 | 37 | 2DXBBFLN-CpY9VC7U.js, 46IJ22JX-DjqS0sBq.js, 4TTDE5I4-CpBbdh4q.js, 4UF3HTLV-Dse2ukf3.js |
| `/assets/N6DAJLIZ-CQuoBy7h.js` | R26 | 2 | KS3BB3KE-BLBs0xNy.js, UHTQJXKL-BXxBPIgG.js |
| `/assets/YHRE5QGZ-CGzMe634.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/PUZGS23X-B_vVIH4v.js` | R26 | 3 | E4RJ7UJB-DTQCTUhh.js, FT5I3RHX-DpdKNF5e.js, VKNV3BUX-CTR27CTb.js |
| `/assets/ELSXBIJH-CaGpgQO0.js` | R26 | 5 | BNMLP6AG-C_Bc7xm_.js, F653G4FO-M_FtaGFj.js, N2QHACHQ-CclFJ1sa.js, OUNS5N76-CC5QrDzX.js |
| `/assets/BNMLP6AG-C_Bc7xm_.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/Q3IYVLG5-CisM49Et.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/OGLU4SIR-_J0yOiiy.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/QYHQDLKZ-CpkdBEJq.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |
| `/assets/MXGNCBL2-YIR0c-kk.js` | R26 | 1 | MermaidRendererImpl-Cq37bNvP.js |

未解析哈希 chunk：0

## 未归类清单

无。全部 1854 条资产均已归类（其中 2 条非代码元数据另列）。

## 非代码元数据

- `/.build-fingerprint`
- `/license-notices.json`

## 文档状态汇总

- 领域文档：complete 95 / partial 1 / missing 0（共 96）
- docs/research 编号文件数：102；docs/subsystems 编号文件数：103

## 归类规则摘要

- 非 `/assets/` 条目：图标目录（app-icons/canvas-icons/connector-icons/icons/mcp-icons/model-icons/universe-connectors、favicon.png、vite.svg）→ R40；images/featured-assets → R03；`index.html`/`blank.html` → R01；`first-paint-theme.css` → R03；`first-paint-theme.js` → R40；`.build-fingerprint`、`license-notices.json` → 非代码元数据。
- `/assets/` 静态资源：CSS → R03；字体（woff/woff2/ttf）→ R03；png/jpg/gif/svg/glb/mp4 媒体 → R03；内嵌 base64 字体的 JS chunk → R03。
- `/assets/*.js`：按内容识别 Shiki grammar / CodeMirror legacy mode → R40、Shiki theme → R40、locale 数据表 → R27；`.worker` 按 worker 名称归属；`vendor-*` 与基础库按依赖归属（CodeMirror `dist-*` → R17，Tauri `dist-js-*` → R36，`vendor-3d` → R18，Mermaid/Markdown 依赖 → R26）；其余按领域关键字规则映射到 R01–R40（通用 hook/store → R05，UI 基础件 → R03，未命中者归 R31 通用工具）。
- 纯哈希命名 chunk（`/assets/[A-Z0-9]{8}-*.js`）通过导入关系做迭代不动点解析：由已归类 chunk 的引用方向投票归类；双哈希命名（如 `pieDiagram-XXX-YYY.js`）按去尾哈希后的名称规则归类。
