# Copilot 桌面端还原工程

本工程基于 `github-app-no-soure/files/github-exe-extracted/` 中提取的压缩前端产物（GitHub Copilot 桌面端，
Tauri WebView，共 1567 个 JS 分块、22 个 CSS 文件），进行**重命名后的完整还原**：界面、功能、前端、后端与共享协议。

## 目标产物

- `rebuilt/frontend` — React + Vite 单页应用，还原全部路由、视图、组件、状态仓库与 CSS 设计令牌。
- `rebuilt/backend` — Node.js WebSocket 命令服务 + SQLite 持久化，实现前端实际调用的 RPC 命令面。
- `rebuilt/shared` — 前后端共享的协议、Schema 与领域类型。

所有变量、函数、类型、文件、Store、路由、RPC 命令、CSS 类名均重新设计为清晰可读的领域命名，不复用压缩混淆名。

## 目录结构

| 路径 | 说明 |
|---|---|
| `github-app-no-soure/` | 原始提取产物与探测脚本（只读素材） |
| `docs/` | 子系统登记处、调研笔记、PLAN、SPEC、ISSUES、PR 记录 |
| `docs/research/` | 30 位只读 `[planner]` 成员产出的调研报告 |
| `docs/subsystems/` | 每个还原子系统的登记文档 |
| `rebuilt/` | 还原后的应用 Monorepo |

## 流程

1. 30 个只读 `[planner]` 编排查看 `github-app-no-soure/` 的全部文件，输出 `docs/research/NN-<领域>.md` 与计划任务。
2. 主代理汇总 `docs/PLAN.md` 与 `docs/SPEC.md`，`[qa]` 成员质检打分。
3. 通过后派遣 30 个编码编排按模块实现 `rebuilt/`。

## 许可

见 [LICENSE](LICENSE)（1Titan Open Source License 1.0）。
