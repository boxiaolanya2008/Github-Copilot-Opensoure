# Subsystem Registry

`docs/` is the registry for every subsystem of the reconstruction. Each row links to its research note and
subsystem document under `docs/research/` and `docs/subsystems/`. This index is updated whenever a subsystem is
added or changed; the coverage matrix and source-asset counts live in [COVERAGE.md](COVERAGE.md).

## Cross-cutting documents

| ID | Document | Status | Description |
|---|---|---|---|
| S00 | [research/ASSET-INVENTORY.md](research/ASSET-INVENTORY.md) | complete | Raw asset inventory generated from `_report.json` (1854 entries) |
| S90 | [COVERAGE.md](COVERAGE.md) | complete | Asset-to-domain coverage matrix and unclassified list (`tools/audit-coverage.mjs`) |
| S91 | [ISSUES.md](ISSUES.md) | maintained | Issue log |
| S92 | [PR.md](PR.md) | maintained | Pull request log |

## Subsystems 01–40

| ID | Subsystem | Member | Status | Research | Subsystem doc |
|---|---|---|---|---|---|
| 01 | 核心入口与壳层 | worker-01 | complete | [01-core-shell.md](research/01-core-shell.md) | [01-core-shell.md](subsystems/01-core-shell.md) |
| 02 | 路由与导航 | worker-02 | partial | [02-routing.md](research/02-routing.md) | `docs/subsystems/02-routing.md` |
| 03 | 设计系统与 UI 基础件 | worker-03 | complete | [03-design-system.md](research/03-design-system.md) | [03-design-system.md](subsystems/03-design-system.md) |
| 04 | WebSocket 传输协议 | worker-04 | complete | [04-transport.md](research/04-transport.md) | [04-transport.md](subsystems/04-transport.md) |
| 05 | 状态层与全局 store | worker-05 | complete | [05-state.md](research/05-state.md) | [05-state.md](subsystems/05-state.md) |
| 06 | 设置与偏好 | worker-06 | complete | [06-settings.md](research/06-settings.md) | [06-settings.md](subsystems/06-settings.md) |
| 07 | 登录 / 引导 / 账户 | worker-07 | complete | [07-auth.md](research/07-auth.md) | [07-auth.md](subsystems/07-auth.md) |
| 08 | 会话与聊天 | worker-08 | complete | [08-chats.md](research/08-chats.md) | [08-chats.md](subsystems/08-chats.md) |
| 09 | 输入框与对话渲染 | worker-09 | complete | [09-composer.md](research/09-composer.md) | [09-composer.md](subsystems/09-composer.md) |
| 10 | 工作区 | worker-10 | complete | [10-workspaces.md](research/10-workspaces.md) | [10-workspaces.md](subsystems/10-workspaces.md) |
| 11 | 终端 | worker-11 | complete | [11-terminal.md](research/11-terminal.md) | [11-terminal.md](subsystems/11-terminal.md) |
| 12 | Git 与 Diff 视图 | worker-12 | complete | [12-git-diff.md](research/12-git-diff.md) | [12-git-diff.md](subsystems/12-git-diff.md) |
| 13 | 画布平台 | worker-13 | complete | [13-canvas.md](research/13-canvas.md) | [13-canvas.md](subsystems/13-canvas.md) |
| 14 | Pull Requests | worker-14 | complete | [14-pulls.md](research/14-pulls.md) | [14-pulls.md](subsystems/14-pulls.md) |
| 15 | Issues / My Work / Inbox | worker-15 | complete | [15-work-items.md](research/15-work-items.md) | [15-work-items.md](subsystems/15-work-items.md) |
| 16 | 仓库与代码浏览 | worker-16 | complete | [16-repositories.md](research/16-repositories.md) | [16-repositories.md](subsystems/16-repositories.md) |
| 17 | 代码 / Markdown 查看与编辑 | worker-17 | complete | [17-viewers.md](research/17-viewers.md) | [17-viewers.md](subsystems/17-viewers.md) |
| 18 | 云项目 | worker-18 | complete | [18-cloud-projects.md](research/18-cloud-projects.md) | [18-cloud-projects.md](subsystems/18-cloud-projects.md) |
| 19 | 工作流 / 自动化 / 软件工厂 | worker-19 | complete | [19-workflows.md](research/19-workflows.md) | [19-workflows.md](subsystems/19-workflows.md) |
| 20 | 扩展 / MCP / 技能 / 连接器 | worker-20 | complete | [20-extensions.md](research/20-extensions.md) | [20-extensions.md](subsystems/20-extensions.md) |
| 21 | 语音与 Dispatch | worker-21 | complete | [21-voice.md](research/21-voice.md) | [21-voice.md](subsystems/21-voice.md) |
| 22 | 通知、toast 与全局弹层 | worker-22 | complete | [22-notifications.md](research/22-notifications.md) | [22-notifications.md](subsystems/22-notifications.md) |
| 23 | 首页 / 最近 / 全局搜索 | worker-23 | complete | [23-home-search.md](research/23-home-search.md) | [23-home-search.md](subsystems/23-home-search.md) |
| 24 | 年度回顾 / 产品更新 / 诊断 | worker-24 | complete | [24-misc-features.md](research/24-misc-features.md) | [24-misc-features.md](subsystems/24-misc-features.md) |
| 25 | 浏览器预览与媒体 | worker-25 | complete | [25-browser-media.md](research/25-browser-media.md) | [25-browser-media.md](subsystems/25-browser-media.md) |
| 26 | Markdown 渲染与图表 | worker-26 | complete | [26-markdown-charts.md](research/26-markdown-charts.md) | [26-markdown-charts.md](subsystems/26-markdown-charts.md) |
| 27 | 国际化与格式化 | worker-27 | complete | [27-i18n.md](research/27-i18n.md) | [27-i18n.md](subsystems/27-i18n.md) |
| 28 | 遥测 / 特性开关 / 实验 | worker-28 | complete | [28-flags-telemetry.md](research/28-flags-telemetry.md) | [28-flags-telemetry.md](subsystems/28-flags-telemetry.md) |
| 29 | 后端核心与 SQLite 持久化 | worker-29 | complete | [29-backend-core.md](research/29-backend-core.md) | [29-backend-core.md](subsystems/29-backend-core.md) |
| 30 | Agent 会话流式引擎 | worker-30 | complete | [30-agent-engine.md](research/30-agent-engine.md) | [30-agent-engine.md](subsystems/30-agent-engine.md) |
| 31 | 共享领域核心 | worker-31 | complete | [31-shared-core.md](research/31-shared-core.md) | [31-shared-core.md](subsystems/31-shared-core.md) |
| 32 | 活动 / 安全 / 脉冲页面 | worker-32 | complete | [32-activity-security.md](research/32-activity-security.md) | [32-activity-security.md](subsystems/32-activity-security.md) |
| 33 | GitHub 数据层与 API 客户端 | worker-33 | complete | [33-github-data.md](research/33-github-data.md) | [33-github-data.md](subsystems/33-github-data.md) |
| 34 | 办公文档画布 | worker-34 | complete | [34-office-canvases.md](research/34-office-canvases.md) | [34-office-canvases.md](subsystems/34-office-canvases.md) |
| 35 | 空间与小组件 | worker-35 | complete | [35-spaces.md](research/35-spaces.md) | [35-spaces.md](subsystems/35-spaces.md) |
| 36 | 原生桌面仿真层 | worker-36 | complete | [36-native-layer.md](research/36-native-layer.md) | [36-native-layer.md](subsystems/36-native-layer.md) |
| 37 | 测试与验证基建 | worker-37 | complete | [37-testing.md](research/37-testing.md) | [37-testing.md](subsystems/37-testing.md) |
| 38 | Mock 数据与种子工厂 | worker-38 | complete | [38-mock-data.md](research/38-mock-data.md) | [38-mock-data.md](subsystems/38-mock-data.md) |
| 39 | 文档与资产覆盖审计 | worker-39 | complete | [39-docs-audit.md](research/39-docs-audit.md) | [39-docs-audit.md](subsystems/39-docs-audit.md) |
| 40 | 图标 / 字体 / 主题 / 语法目录 | worker-40 | complete | [40-assets-themes.md](research/40-assets-themes.md) | [40-assets-themes.md](subsystems/40-assets-themes.md) |

Status legend: `complete` = research + subsystem docs present; `partial` = one of the two present; `missing` = neither
present yet (as reported by `node tools/audit-coverage.mjs`).
