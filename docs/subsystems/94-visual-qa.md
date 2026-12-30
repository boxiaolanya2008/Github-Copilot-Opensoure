# 94 — visual QA round 9 A domain (subsystem registry)

- 文档：`docs/research/94-visual-qa.md`（QA 清单、SPEC 对照、实测结果、残余差异、未覆盖项）
- 证据目录：`docs/qa/round9-auth/`
  - `README.md` — 截图/报告说明、脚本用法与复现命令
  - `seed-round9-auth.mjs` — 临时 QA 数据库与工作区种子（默认含 `acct_r9_qa`；`--fresh` 零账号态）
  - `capture-round9-auth.mjs` — Edge headless CDP 截图 + DOM 测量；`signin` / `app` 两阶段；内置假模型列表 HTTP 服务
  - `report.json` — 实测数据（`checks.signin`、`checks.app`、`consoleErrors`）
  - `signin-light.png`、`signin-dark.png`、`device-code.png`
  - `settings-sidebar.png`、`model-provider-form.png`、`model-catalog-dialog.png`、`model-catalog-cleared.png`、`model-catalog-search.png`
  - `status-bar-context.png`、`status-bar-model-menu.png`、`status-bar-model-selected.png`
- 范围：只读 QA，不改 `frontend/`、`backend/`、`shared/`；不接触主库 `backend/data/app.db` 与 `.env`；fake GitHub 与假模型端点仅本地临时使用，占位凭据。
- 采集基线：主仓 master 合入 R9-A 各 PR（#373/#385/#393/#388/#401/#417/#413/#418 等）后；signin 最终重采在 `42286d3`（含 #424/#425 auth-shell/login 修订）。
- 通过项：登录页浅/深色（440px 卡片、Octocat、波浪背景、设备码主 CTA、more-options 折叠）；设备码三步视觉；Add provider 表单 top/height 差 0px、横向间距 16px、描述移出网格；Refresh catalog 对话框默认全选 5/5、Clear all 0/5、搜索过滤、Select all 过滤态、确认按序写回、Cancel 不改写；设置侧栏 22 行统一 h-8 / 16px 图标 / 8px 图标-标签间距 / 组间 8px、组内 2px；状态栏圆环弹层（Context 0% 200K）与模型切换菜单（gpt-4o → gpt-4o-mini），无原始 sessionId 与 `/No model`。
- 仍存/未覆盖：提供商保存后对话页仍显示 `No model provider configured` 提示条；headless 剪贴板失败提示；设备码授权完成态、more-options 展开视觉、redirect_uri 失败提示、Refresh catalog 错误分支、有账号登录页、桌面端均未截图；详见 research §6。
