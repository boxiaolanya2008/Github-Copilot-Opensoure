# 98 — 第十轮（R10）：状态栏菜单重构、上下文 Tokens/缓存命中率、会话思考强度与上下文长度偏好、@ 不预置、GitHub OAuth 自定义区块默认展开

任务：R10-09（worker `r10-docs`，分支 `feat/r10-09-docs`）。范围：只改 `docs/research/98-round10.md`、
`docs/subsystems/98-round10.md`、`tools/audit-coverage.mjs`（DOMAINS）、`docs/INDEX.md`、`docs/COVERAGE.md`、
`CHANGELOG.md`、`README.md`、`README-ZH.md`、`tests/round10-conventions.test.ts`。不改 `frontend/`、`backend/`、
`shared/`、`desktop/` 源码。

依据：协调者第十轮任务 brief（board `#200`–`#222`：R10-01 … R10-12）、`docs/PLAN.md` 第九轮（沿用其编排
约定）、`docs/SPEC.md` §7（R9 状态栏/输入栏/设置约定，第十轮在其上增量）、`AGENTS.md`、用户截图（图 17–22）。
领域登记：`tools/audit-coverage.mjs` 新增 `[98, 'r10-status-effort-context', ...]`。

> 本文件按任务 brief 与落盘位置记录第十轮需求与实现边界；截至本文件写入时，各实现分支仍在并行 worktree 中
> 开发，未合并进 master。第 5 节逐条列出未合并/待核对项，不把尚未合并的交付写成已完成。

## 1. 第十轮目标（用户截图 17–22 对应需求）

1. **状态栏上下文弹层位置（图 17 / 图 18）**：上下文用量弹层（`status-context-popover`）放在右侧，右对齐/
   向上展开并锚定在圆环按钮右上方，不遮挡输入框左侧、不横向越界。
2. **状态栏模型菜单重构（图 18 / 图 19）**：模型按钮一级菜单含 `Model`、`Effort`、`Context` 三行（可带
   Retry 行），各自向右展开子菜单：
   - `Model` → 搜索弹层（placeholder `Search models`，每项 ✓ + 图标 + 模型名，`role=menu/menuitemradio/
     aria-checked`，键盘 ↑↓ Enter Esc）；
   - `Effort` → `Low / High / Max`（当前项 ✓）；
   - `Context` → 上下文长度选项（如 128K / 200K / 1M，当前项 ✓）。
   - 保留既有 `conversation-status-model-button` / `conversation-status-model-menu` 与
     `status-context-ring` / `status-context-popover`；Esc / 外点关闭全部子菜单，焦点归还按钮；无数据时优雅隐藏对应行。
3. **Tokens 区块与缓存命中率（图 20）**：`UsageSummary` 增加 `Tokens` 区块：
   - `↑ {formatTokenCount(inputTokens)} ({formatTokenCount(cachedTokens)} cached)`
   - `↓ {formatTokenCount(outputTokens)} ({formatTokenCount(reasoningTokens)} reasoning)`
   - 缓存命中率（`cachedTokens / inputTokens`，输入为 0 时显示 `—` 或隐藏），字段缺失取合理回退。
4. **Context 标签对齐（图 21）**：弹层内 `Context` 行前不再留空，标签列左对齐、进度条/数值右对齐，
   breakdown 名称左、数字右。
5. **思考强度与上下文长度可调并持久化**：会话级偏好 `reasoningEffort`（`low | high | max`，默认继承）与
   `contextWindow`（上下文长度选择，`number | null`），后端校验/持久化/广播 `session_updated`，发送时透传到
   LLM 请求（`reasoningEffort`、`contextWindow`）；前端 `sessionStore` 与 `ChatDetailPage` 维护并乐观更新，
   重载后恢复。
6. **`@` 不预置（用户原话：“那个 `@` 让用户自己输入而不是预制一个 `@` 在那里”）**：点击输入栏 `@` 按钮不把
   `@` 写入输入框，直接打开 Library 文件选择弹层；选中后插入 `@path `；用户手动输入 `@` 仍触发 mention/Library
   并带 query 过滤。
7. **GitHub OAuth 自定义区块默认展开（图 22）**：`Use a custom GitHub OAuth App` 初始 `open=true`，移除折叠开关，
   表单（说明、client ID、client secret、Save override）始终可见，并按图 22 统一空行/间距。
8. **i18n / 集成测试 / 评审 / 视觉 QA**：catalog 登记 `Model/Effort/Context/Low/High/Max/Search models/Tokens/
   cached/reasoning/Cache hit` 等文案；`tests/round10-integration.test.ts` 与 `docs/qa/round10/README.md`；
   reviewer 审查（状态栏 A、UI B）与视觉采集（`docs/qa/round10/`）。

## 2. 任务分解与落盘位置（依据 board `#200`–`#222` brief）

| 任务 | 范围 | 主要落盘文件 | 验证命令 |
|---|---|---|---|
| R10-01 状态栏菜单 | 一级菜单 Model/Effort/Context、右侧子菜单、搜索、键盘导航、弹层右对齐 | `frontend/src/features/conversation/ConversationStatusBar.tsx`、`tests/round10-status-menu.test.ts` | `npx vitest run tests/round10-status-menu.test.ts tests/r9a-status-bar.test.ts tests/conversation-css.test.ts`；`npx tsc --noEmit -p frontend/tsconfig.json` |
| R10-02 Tokens 与缓存命中率 | `UsageSummary` Tokens 区块、`↑/↓`、cached/reasoning、缓存命中率、标签对齐 | `frontend/src/features/conversation/UsageSummary.tsx`、`frontend/src/features/composer/ComposerContextMenu.tsx`、`tests/round10-context-tokens.test.ts` | `npx vitest run tests/round10-context-tokens.test.ts`；frontend tsc |
| R10-03 会话偏好持久化 | `SESSION_REASONING_EFFORTS`、`SessionReasoningEffort`、`session_set_preferences`、`session_updated`、store 与 ChatDetailPage 透传 | `shared/src/domain/sessions.ts`、`backend/src/commands/sessions.ts`、`frontend/src/stores/sessionStore.ts`、`frontend/src/pages/ChatDetailPage.tsx`、`tests/round10-session-prefs.test.ts` | `npx vitest run tests/round10-session-prefs.test.ts`；shared/backend typecheck；frontend tsc |
| R10-04 模型能力与 LLM 透传 | effort 档位与 context window 选项 helper；OpenAI 兼容请求体 `reasoning_effort` 与 max_tokens/contextWindow | `shared/src/domain/llm.ts`、`backend/src/llm/client.ts`、`backend/src/llm/storage.ts`、`backend/src/commands/providers.ts`、`frontend/src/features/composer/useComposerModels.ts`、`tests/round10-model-catalog.test.ts` | `npx vitest run tests/round10-model-catalog.test.ts`；shared/backend/tsc |
| R10-05 @ 不预置 | 点击 `@` 不写入文本、直接开 Library；手输 `@` 仍触发；Esc/外点/焦点归还 | `frontend/src/features/composer/MessageComposer.tsx`、`tests/round10-composer-at.test.ts` | `npx vitest run tests/round10-composer-at.test.ts tests/r9b-composer-ui.test.ts tests/r9b-composer-mentions.test.ts tests/conversation-css.test.ts`；frontend tsc |
| R10-06 OAuth 自定义区块 | 默认展开、移除折叠开关、间距统一 | `frontend/src/features/settings/views/GitHubSettingsView.tsx`、`frontend/src/features/settings/README.md`、`tests/round10-oauth-section.test.ts` | `npx vitest run tests/round10-oauth-section.test.ts`；frontend tsc |
| R10-07 i18n | catalog + en/zh-CN 登记第十轮文案 | `frontend/src/i18n/catalog.ts`、`frontend/src/i18n/locales/en.ts`、`frontend/src/i18n/locales/zh-CN.ts`、`tests/round10-i18n.test.ts` | `npx vitest run tests/round10-i18n.test.ts tests/r9a-i18n.test.ts tests/r9b-i18n.test.ts`；frontend tsc |
| R10-08 集成与 QA 清单 | 跨模块集成契约测试与人工验收清单 | `tests/round10-integration.test.ts`、`docs/qa/round10/README.md` | `npx vitest run tests/round10-integration.test.ts`；frontend tsc |
| R10-09 文档（本任务） | S98 文档、DOMAINS、INDEX/COVERAGE、CHANGELOG 3.10.0、README/README-ZH、约定测试 | 本文件、`docs/subsystems/98-round10.md`、`tools/audit-coverage.mjs`、`docs/INDEX.md`、`docs/COVERAGE.md`、`CHANGELOG.md`、`README.md`、`README-ZH.md`、`tests/round10-conventions.test.ts` | `npx vitest run tests/round10-conventions.test.ts`；`node tools/audit-coverage.mjs --write --write-index` |
| R10-10 视觉采集 | 状态栏菜单/弹层/@/OAuth 截图与坐标测量 | `docs/qa/round10/screens/**`、`docs/qa/round10/report.json`、`docs/qa/round10/capture-round10.mjs` | 脚本采集结果写入 report.json |
| R10-11 评审 A（状态栏） | 状态栏菜单/弹层位置/Context 对齐/Tokens 审查与跟踪 | `docs/qa/round10/review-status.md` | 审查记录 |
| R10-12 评审 B（UI） | @ 不预置、OAuth 默认展开与间距、整体审查 | `docs/qa/round10/review-ui.md` | 审查记录 |

### 2.1 跨任务契约（board `#224`，R10-03 提出）

- `shared/src/domain/sessions.ts`：导出 `SESSION_REASONING_EFFORTS = ['low','high','max']`、类型
  `SessionReasoningEffort`；`SessionRecord.reasoningEffort?: SessionReasoningEffort`（未设 = 继承）；
  `SessionRecord.contextWindow?: number | null`；命令常量 `SESSION_COMMANDS.setSessionPreferences =
  'session_set_preferences'`（参数 `{ session_id, reasoningEffort?, contextWindow?, model? }`，未知值回退/继承）。
- `send_message` / `sessions.send_message` 接受 `reasoning_effort` / `reasoningEffort` 与
  `context_window` / `contextWindow`，透传 engine 请求选项 `reasoningEffort` + `contextWindow`，广播
  `session_updated`。
- `ConversationStatusBar` 可选 props：`reasoningEffort`、`contextWindow`、`onSelectEffort(effort)`、
  `onSelectContextWindow(window)`、`onClearReasoningEffort?`、`onClearContextWindow?`（最终以 R10-01 签名为准）。
- 新菜单 data-testid：`conversation-status-menu`、`conversation-status-menu-model`、
  `conversation-status-menu-effort`、`conversation-status-menu-context`、`conversation-status-model-search`、
  `conversation-status-model-submenu`、`conversation-status-effort-submenu`、
  `conversation-status-context-submenu`、`conversation-status-effort-option`、
  `conversation-status-context-option`；保留 `conversation-status-model-button`、
  `conversation-status-model-menu`、`status-context-ring`、`status-context-popover`。
- 约束：使用原版已有 CSS class，不新增失效类（`tests/conversation-css.test.ts`）；`frontend/src/styles/original/**`
  禁止修改；禁止垃圾注释。

## 3. 文档与仓库约定（本任务交付）

- `tools/audit-coverage.mjs`：`DOMAINS` 新增 `[98, 'r10-status-effort-context', '第十轮：状态栏菜单（Model/Effort/Context）/ Tokens 缓存命中率 / 会话偏好透传 / @ 不预置 / OAuth 自定义区块']`；
  运行 `node tools/audit-coverage.mjs --write --write-index` 重生成 `docs/COVERAGE.md` 与 `docs/INDEX.md`，
  S98 为 `complete`（research 与 subsystems 均存在）。
- `CHANGELOG.md`：新增 `## [3.10.0] - 2026-12-30 — 第十轮收敛：…`（置于 3.9.0 之前）。
- `README.md` / `README-ZH.md`：在第九轮段落之前新增 `## Round 10 changes` / `## 第十轮变更`，指向本文件。
- `tests/round10-conventions.test.ts`：断言 docs 98（research/subsystem）存在并含关键契约、DOMAINS 含 S98、
  INDEX/COVERAGE 含 S98 行、CHANGELOG 3.10.0 位于 3.9.0 之前、README/README-ZH 含第十轮变更指向 98 文档、
  仓库约定文件齐全。

## 4. 验证命令

```bash
npx vitest run tests/round10-conventions.test.ts
node tools/audit-coverage.mjs --write --write-index
npx vitest run tests/r9a-conventions.test.ts
```

各实现任务的验证命令见第 2 节表格；全量回归由协调者在合并后执行 `npm run typecheck`、`npm test`、
`node tools/css-verify.mjs`。

## 5. 状态与待合并项（写入时快照）

1. R10-01 … R10-08、R10-10 … R10-12 均在并行 worktree 分支（`feat/r10-01-status-menu` … `feat/r10-12-review-ui`）
   中开发，写入本文件时远程尚无对应 `feat/r10-*` 提交；实现细节/最终 prop 名/data-testid 以合并后 master 源码
   与 `docs/qa/round10/` 为准。
2. 本任务只改 files_owned 内 9 个文件；未运行各实现任务测试，也未执行全量回归。
3. S98 仅登记本轮文档（`98-round10`）；R10-10/11/12 的 `docs/qa/round10/**` 属于 QA 证据，不单独登记 DOMAINS。
4. `package.json` 版本号不在本任务 files_owned，未改；由轮次收尾任务同步为 3.10.0。
5. `docs/ISSUES.md` / `docs/PR.md` 不在本任务 files_owned，本轮 issue/PR 编号由协调者统一登记。
