# 85 — visual QA round 8 (subsystem registry)

- 文档：`docs/research/85-visual-qa-round8.md`（QA 清单、原版依据、实测结果、差异与未覆盖项）
- 证据目录：`docs/qa/round8/`
  - `README.md` — 截图/报告说明与复现命令
  - `seed-round8.mjs` — 临时 QA 数据库与工作区种子（`sess_r8_groups`、`sess_r8_streaming`）
  - `capture-round8.mjs` — Edge headless CDP 截图 + DOM 测量 + store 事件模拟流式帧 + SSE HTTP 探测
  - `report.json` — 实测测量数据（分组、连接线、thought、卡片 meta、diff 行、流式帧、SSE）
  - `groups-collapsed.png`、`group-expanded.png`、`tool-bash-expanded.png`、`tool-powershell-expanded.png`、
    `tool-view-expanded.png`、`tool-create-expanded.png`、`streaming-frame-0.png`、`streaming-frame-0-expanded.png`、
    `streaming-frame-1.png`
- 范围：只读 QA，不改 `frontend/`、`backend/`、`shared/`；采集中不接触主库 `backend/data/app.db` 与 `.env`。
- 采集基线：master `8cfa6b5`（含 R8-01..R8-20 与 R8-21 修复）。通过：分组头与折叠、左侧连接线、Bash/PowerShell/View/Create
  卡片（行号/diff/高亮/复制/meta）、流式中间帧（diff 8→11→12 逐行增长、助手文本平滑）、后端 SSE 响应头。
- 仍存差异：历史 `Thought for 20s` 显示 `1s`（后端 `normalizeSessionMessage` 丢弃 `startedAt/completedAt/durationMs`）；
  卡片缺 `Duration`（`ConversationTimeline` 未向 `ToolCallRow` 传时长字段）；Vite dev 未代理 `/events`、`/sse`；
  Create 无复制按钮；View/Create 时间格式为中文区域；运行中分组初始不自动展开。
