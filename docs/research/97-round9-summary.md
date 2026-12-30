# 97 — 第九轮（R9）收尾总结：A/B/C/D 域交付与残余差异

任务：R9-D-03（worker-r9d-docs，分支 `feat/r9d-03-docs`）。范围：只改 `README.md`、`README-ZH.md`、
`docs/ISSUES.md`、`docs/PR.md`、`docs/research/97-round9-summary.md`、`docs/subsystems/97-round9-summary.md`，
以及本任务自己的 GitHub issue/PR。不改 `frontend/`、`backend/`、`shared/`、`desktop/`、`tools/` 源码。

依据：`docs/PLAN.md` 第九轮（R9，2026-12-30，30 编排）、`docs/SPEC.md` §7（A/B/C 域与通用约定）、
`AGENTS.md`。时间与编号均来自 `gh issue list` / `gh pr list` 只读查询（收尾时快照，见第 5 节）。

> 本文件按 PLAN / SPEC 与 GitHub 上实际存在的 issue/PR 记录，不把尚未合并的交付写成已完成；未覆盖、未合并与
> 仍存差异在第 4、5 节逐条列出。

## 1. 第九轮目标（依据 PLAN 第九轮 / SPEC §7）

- A 域（S94）：登录/设备码页重做（GitHub 品牌壳、设备码默认主流程、浏览器 OAuth/企业/云端收进
  `Other sign-in options`）、后端设备码与 OAuth `redirect_uri` 配置、模型提供商表单对齐与 `ModelCatalogDialog`、
  设置侧栏行节奏、会话状态栏（上下文圆环弹层 / 模型切换 / 去掉 UUID 与 `/No model`）、i18n 与 A 域视觉 QA。
- B 域（S95）：会话滚轮回顶与回到最新、对话行保真、List dir 目录树与 Create +N、工具卡片/分组折叠动画、
  `@` mentions 与 Library 文件夹选择/文件类型图标、输入栏视觉还原、diff 卡片与 DiffStat、会话/工作区滚动、
  i18n、B 域文档与集成契约测试。
- C 域（S96）：Pull requests 列表页页签/搜索框/顶部按钮重叠修复（用户图 16）、桌面标题栏双击最大化/还原。
- D 域（补齐编排）：R9-D-01 模型提供商/状态栏核对、R9-D-02 全局回归、R9-D-03 文档收尾（本任务）、
  R9-D-04 视觉终验。

## 2. 交付清单（按域）

### 2.1 A 域（S94）

| 任务 | 交付摘要 | Issue | PR（状态） |
|---|---|---|---|
| R9-A-01 | 登录/设备码重做设计规范（docs 94-login-redesign） | #390 | #392 merged |
| R9-A-02 | 登录设计商讨 1：视觉/资产/布局评审（94-login-review-1） | #396 | #397 merged |
| R9-A-03 | 登录设计商讨 2：交互/流程/无障碍定稿（94-login-review-2） | #407 | #410 merged |
| R9-A-04 | `AuthBrandShell` / `AuthWaveBackdrop` / `OctocatMark` / `AccountDeviceCodeView` 三步视觉；后续 PR #425 对齐 review-2 裁决 | #416 | #417 merged、#425 merged |
| R9-A-05 | `SignInPage` 主 CTA 默认设备码、`Other sign-in options`、redirect_uri 提示与 `Use device code instead`、`AuthBrandShell` 接入 | #411、#423 | #413 merged、#424 merged |
| R9-A-06 | 设备码 start/poll 不发送 `redirect_uri`/client_secret；`GITHUB_OAUTH_REDIRECT_URI`、`GITHUB_OAUTH_CALLBACK_PORT`、`github_oauth_redirect_uri_invalid` | #384 | #385 merged |
| R9-A-07 | Add model provider 表单对齐 + `ModelCatalogDialog` / `catalogSelection` | #372 | #373 merged |
| R9-A-08 | 设置侧栏 `h-8`、`gap-2`、固定 `size-4` 图标槽、`mt-2 first:mt-0` | #391 | #393 merged |
| R9-A-09 | `ConversationStatusBar` 上下文圆环弹层、模型菜单、去除 UUID 与 `/No model`、`useComposerModels` 事件刷新 | #386 | #388 merged |
| R9-A-10 | i18n catalog + en/zh-CN 登记 A/B 域文案 | #400 | #401 merged |
| R9-A-11 | DOMAINS 登记 S94–S96、重生成 INDEX/COVERAGE、`tests/r9a-conventions.test.ts` | #370 | #371 merged |
| R9-A-12 | A 域视觉 QA（`docs/qa/round9-auth/**`、94-visual-qa） | 收尾时无 | 收尾时无（见第 5 节） |

### 2.2 B 域（S95）

| 任务 | 交付摘要 | Issue | PR（状态） |
|---|---|---|---|
| R9-B-01 | `useConversationScroll`（48px 阈值、仅在底部自动跟随、回到最新按钮）；`ChatDetailPage` 底栏接入 `ConversationStatusBar` | #394 | #395 merged、#418 merged（集成） |
| R9-B-02 | 每条助手消息唯一复制按钮/时间戳、MarkdownLite 空行归一、`Thought for Ns`、图标尺寸 ≥14 | #409 | #412 merged |
| R9-B-03 | `DirectoryTree` 目录树与 18 行截断、`WriteFileTool` `Create <basename>` + `+N` | #387 | #389 merged |
| R9-B-04 | 工具卡片与分组 `grid-template-rows` 0fr↔1fr 动画与 chevron 旋转 | #374 | #375 merged |
| R9-B-05 | `findComposerTrigger` 修复、`useMentionItems`、`LibraryMenu`、`fileTypeIcons` | #398 | #399 merged |
| R9-B-06 | 输入栏集成 @ Library、Background/Artifacts 胶囊、`+`/`@`、麦克风、黑色圆形发送按钮、placeholder/steered | #419 | #420 merged |
| R9-B-07 | CSS/class 合规审计与 56-conversation-css 文档同步 | 收尾时无 | 收尾时无（见第 5 节） |
| R9-B-08 | diff 卡片头 DiffStat（+N/-N）与单一复制/展开控件，保留流式行 diff | #414 | #415 merged |
| R9-B-09 | 会话列表与工作区会话树/文件面板滚动与展示核对 | #403 | #406 merged |
| R9-B-10 | B 域 i18n catalog 覆盖核对测试与文档 | #376（open） | #377 merged |
| R9-B-11 | docs 95-r9b-conversation-composer、模块 README、CHANGELOG 3.9.0、`tests/r9b-conventions.test.ts` | #379 | #381 merged |
| R9-B-12 | `tests/r9b-integration.test.ts` 与 `docs/qa/round9/README.md` | #402 | #404 merged |

### 2.3 C 域（S96）

| 任务 | 交付摘要 | Issue | PR（状态） |
|---|---|---|---|
| R9-C-01 | 修复 Pull requests 列表页 Open/Closed/Merged/All 页签与搜索框/顶部按钮重叠，分区布局并让页签过滤生效；docs 96-r9c-pr-titlebar | #421（open） | #422 merged |
| R9-C-02 | Windows 自定义标题栏拖拽区双击经 preload/IPC `copilot:window-toggle-maximize` 切换最大化/还原，不吞按钮点击，macOS 保持系统默认 | #378 | #380 merged |

### 2.4 D 域（补齐编排，S97）

| 任务 | 交付摘要 | Issue | PR（状态） |
|---|---|---|---|
| R9-D-01 | `tests/r9d-provider-checks.test.ts` 与 docs 97-r9d-verification（模型目录对话框 / 状态栏契约核对） | #405（open） | #408 merged |
| R9-D-02 | 全局 typecheck/vitest/css-verify/audit 基线，`docs/qa/round9/regression.md`、`tests/r9d-regression.test.ts` | #382（open） | #383 merged |
| R9-D-03 | 本任务：README/README-ZH 第九轮变更、ISSUES/PR 登记、97 总结（research + subsystem） | 本任务 issue | 本任务 PR |
| R9-D-04 | 视觉终验 `docs/qa/round9-final/**`、97-visual-final | 收尾时无 | 收尾时无（见第 5 节） |

## 3. 文档与仓库约定

- `README.md` / `README-ZH.md` 新增第九轮变更清单（本次提交）。
- `docs/ISSUES.md` 与 `docs/PR.md` 追加第九轮全部已创建的 issue/PR 行，格式与既有行一致（`#`、Title、Status、
  字段数、日期 2026-12-30）；issue 的 open/closed 与 PR 的 merged/open 以收尾时 `gh` 查询为准。
- S94/S95/S96 的 DOMAINS 登记与 `docs/INDEX.md` / `docs/COVERAGE.md` 由 R9-A-11（PR #371）完成；该 PR 合并时
  94–96 文档尚未全部进入 master，INDEX 中相应条目为 `missing`。协调者在全部 worker 合并后需重跑
  `node tools/audit-coverage.mjs --write --write-index` 使其变为 `complete`。
- CHANGELOG 3.9.0 由 R9-B-11（PR #381）写入；本任务未改 `CHANGELOG.md`（不在 files_owned）。

## 4. 残余差异与未覆盖项

1. **未完成/无 GitHub 记录的任务**：截至本任务收尾时，R9-A-12（A 域视觉 QA）、R9-B-07（CSS 合规审计）、
   R9-D-04（视觉终验）在 `gh issue list` / `gh pr list` 中尚未出现；其 worktree 分支（`feat/r9a-12-visual-qa`、
   `feat/r9b-07-css`、`feat/r9d-04-visual`）中可见未提交/进行中的 `docs/qa/round9-auth/`、`docs/qa/round9-final/`
   等产物。对应 issue/PR 编号未登记到 ISSUES.md / PR.md，需由协调者在其完成或合并后补录。
2. **issue 状态与 PR 状态不同步**：#376、#382、#396、#405、#421、#423、#426 在收尾时仍为 open，尽管对应 PR
   （#377、#383、#397、#408、#422、#424）已 merged（#426/#428 仍 open）；按 `gh` 原样登记，未自行改状态。
3. **无 issue 的 PR**：#418（R9-B-01 集成）、#425（R9-A-04 review-2 对齐后续）、#427（R9-B-12 集成断言对齐）
   为 follow-up PR，未创建独立 issue。
4. **COMMIT/PR 未包含的验证**：本任务只执行 `gh` 只读查询与文档检查，未运行 typecheck/build/test；全量回归以
   R9-D-02 的 `docs/qa/round9/regression.md` 为准（该文档为基线结果，部分依赖后续合并的分支）。
5. **INDEX 缺登记**：94/95/96 文档条目在 R9-A-11 生成的 INDEX 中为 `missing`，需合并后重跑 audit-coverage；
   S97（97-round9-summary）尚未加入 `tools/audit-coverage.mjs` DOMAINS（该文件不在本任务 files_owned）。
6. **视觉与交互实测**：本任务未采集截图或浏览器实测；用户图 1–16 的逐项视觉证据以 R9-A-12 / R9-D-04 的 QA 报告为准。

## 5. 收尾时 GitHub 快照（只读查询）

- `gh issue list --limit 120 --state all`：第九轮（编号 > #369）issue 共 29 条（#370–#426），创建时间 2026-12-30T12:24Z–12:44Z。
- `gh pr list --limit 120 --state all`：第九轮 PR 共 32 条（#371–#428 中的 R9 分支），截至最后查询除 #428 为 open 外均已 merged。
- 快照之后新增的 issue/PR（若 A-12 / B-07 / D-04 完成）由协调者按同一格式追加。

## 6. 复现查询

```bash
gh issue list --limit 120 --state all --json number,title,state,createdAt
gh pr list --limit 120 --state all --json number,title,state,createdAt,headRefName,mergedAt
git worktree list
```
