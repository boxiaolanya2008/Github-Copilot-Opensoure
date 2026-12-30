# docs/qa/round10 — 第十轮（状态栏菜单 / 上下文 Tokens / 会话偏好 / @ 按钮 / GitHub OAuth 自定义区块）验收清单

本清单对应任务 R10-08（worker r10-integration-tests），覆盖第十轮用户需求（用户图 17–22）：
状态栏模型菜单与 Effort/Context 子菜单重做、上下文弹层右对齐、Context 标签对齐、Tokens 明细与缓存命中率、
会话级思考强度/上下文长度持久化、`@` 按钮不预置 `@`、GitHub OAuth「Use a custom GitHub OAuth App」默认展开无折叠。
自动化契约测试位于 `tests/round10-integration.test.ts`；本文件给出逐项人工验收步骤、预期截图要点与验证命令。

R10-10（`r10-visual-capture`）的采集脚本/截图/report.json 与 R10-11 / R10-12 的评审文档分别放在
`docs/qa/round10/` 下（`capture-round10.mjs`、`screens/**`、`report.json`、`review-status.md`、`review-ui.md`），
本文件只定义验收口径与步骤。

## 自动化契约覆盖（tests/round10-integration.test.ts）

| 需求 | 用户图 | 契约测试分组 | 实现归属 | 断言要点 |
|---|---|---|---|---|
| 1 状态栏菜单结构 | 图 18、图 19 | `status bar menu structure` | R10-01 `ConversationStatusBar.tsx` | 一级项 `Model` / `Effort` / `Context`；`conversation-status-menu`、`-model`、`-effort`、`-context`、`conversation-status-model-search`、`-model-submenu`、`-effort-submenu`、`-context-submenu`、`-effort-option`、`-context-option`；`Search models`、effort 选项 low/high/max、`role="menu"` / `role="menuitemradio"` / `aria-checked`、↑↓ Enter Esc、`onSelectModel`；`CONTEXT_POPOVER_CLASS` 右对齐（含 `right-0`、不含 `left-0`）且保留 `status-context-ring` / `status-context-popover` |
| 2 Tokens 区块与缓存命中率 | 图 20、图 21 | `UsageSummary Tokens block and cache hit rate` | R10-02 `UsageSummary.tsx` / `ComposerContextMenu.tsx` | `Tokens`、`cached`、`reasoning`、输入/输出方向（`↑` 或 `Sent to model`；`↓` 或 `Received from model`）；`inputTokens/outputTokens/cachedTokens/reasoningTokens`；`formatCacheHitRate(inputTokens, cachedTokens)` 纯函数（`(cached / input) * 100`、`toFixed(1)`、`input <= 0 || cached <= 0` 返回 `null`，钳制 0–100）与 `formatCacheHitLabel` 的 `Cache hit` 文案 |
| 3 会话偏好持久化与透传 | 图 18、图 19 | `per-session reasoningEffort/contextWindow persistence` | R10-03 `shared/src/domain/sessions.ts`、`backend/src/commands/sessions.ts`、`frontend/src/stores/sessionStore.ts`、`frontend/src/pages/ChatDetailPage.tsx` | `reasoningEffort` / `SESSION_REASONING_EFFORTS`（low/high/max）、`contextWindow`、`setSessionPreferences`（`session_set_preferences`）；后端含 `reasoningEffort|reasoning_effort`、`contextWindow|context_window` 与 `session_updated` 广播；store 透传、ChatDetailPage 传给 `ConversationStatusBar`（`onSelectEffort` / `onSelectContextWindow`） |
| 4 `@` 按钮不预置 `@` | — | `@ button opens Library without pre-filling @` | R10-05 `MessageComposer.tsx` | 不再存在 `insertMentionTrigger`；`composer-mention-button` 的 `onClick={toggleLibraryMenu}` 且 `toggleLibraryMenu` 只 `setLibraryOpen(true)` 不写 `setValue`；保留 `LibraryMenu` 与手动输入 `findComposerTrigger` |
| 5 GitHub OAuth 自定义区块默认展开 | 图 22 | `custom GitHub OAuth section expanded by default` | R10-06 `GitHubSettingsView.tsx` | 保留 `Use a custom GitHub OAuth App` / `Custom OAuth client ID` / `Custom OAuth client secret` / `Save override`；无 `aria-expanded={open}`、无 `setOpen((value) => !value)`、无 `▾/▸` 折叠切换 |
| 6 第十轮 i18n 文案登记 | — | `round-10 i18n catalog entries` | R10-07 `frontend/src/i18n/catalog.ts`（+ locales） | catalog 含 `Model`、`Effort`、`Context`、`Low`、`High`、`Max`、`Search models`、`Tokens` 精确值；合并字符串含 `cached`、`reasoning`、`cache hit`、`Retry`、`Close` |

### 当前合并状态（如实记录）

本任务分支 `feat/r10-08-integration` 基于 `27f4735`。编写本套件时 R10-01..R10-07 各实现分支尚未提交/合并，
因此套件按功能探测实现标记并在未合并时**整组跳过**（`describe.skipIf`），组名标注归属任务，例如
`status bar menu structure (R10-01)`；已合并后若源码契约不满足，则在组内以 `'R10-01 (r10-status-menu) not merged yet: ...'`
或具体断言信息清晰失败。

探测标记（实现合并后自动生效）：

| 分组 | 生效条件（基于当前源码） |
|---|---|
| R10-01 状态栏菜单 | `ConversationStatusBar.tsx` 含 `conversation-status-menu-model` |
| R10-02 Tokens/缓存命中率 | `UsageSummary.tsx` 或 `ComposerContextMenu.tsx` 含 `cache hit` / `cacheHit`（忽略大小写） |
| R10-03 会话偏好 | `shared/src/domain/sessions.ts`、`sessionStore.ts` 含 `reasoningEffort`，`backend/src/commands/sessions.ts` 含 `reasoningEffort` 或 `reasoning_effort` |
| R10-05 `@` 按钮 | `MessageComposer.tsx` 保留 `composer-mention-button` 且不再含 `insertMentionTrigger` |
| R10-06 OAuth 区块 | `GitHubSettingsView.tsx` 含 `Use a custom GitHub OAuth App` 且不含 `aria-expanded={open}` |
| R10-07 i18n | `frontend/src/i18n/catalog.ts` 含 `cache hit` / `cacheHit`（忽略大小写） |

在基线 `27f4735`（实现未合并）上运行 `npx vitest run tests/round10-integration.test.ts`：**11 skipped / 0 failed**（6 个功能组均待合并）。

### 合并后状态（基于 `eba6036`，R10-01..07 均已合并）

R10-01/02/03/04/05/06/07 合并进 `master` 后按实际源码同步了 3 处断言：

1. 弹层常量由 `POPOVER_CLASS` 改为 `CONTEXT_POPOVER_CLASS`，断言改为解析该常量字符串，要求含 `right-0` 且不含 `left-0`。
2. 缓存命中率由 `UsageSummary.formatCacheHitRate(inputTokens, cachedTokens): string | null` 实现（`(cached / input) * 100`，`toFixed(1)`，`input <= 0 || cached <= 0` 返回 `null`），断言改为源码契约 + 纯函数行为（`'96.3%'`、`0`/`undefined` 返回 `null`、超 100% 钳制为 `'100.0%'`）。
3. `@` 按钮实际实现为 `onClick={toggleLibraryMenu}`（`setLibraryOpen(true)`，不调用 `setValue`），合法插入 `@path ` 的模板仍保留在 `selectLibraryItem` 中，断言改为不再存在 `insertMentionTrigger` 且 `toggleLibraryMenu` 函数体不写输入值。

在 `eba6036` 上运行 `npx vitest run tests/round10-integration.test.ts`：**11/11 通过**；`npx tsc --noEmit -p frontend/tsconfig.json` 通过。
若后续实现命名再变化，需按实际契约同步本套件并在本节记录。

## 逐项人工验收步骤

启动方式参考 `docs/qa/round9-auth/` 的 `seed-round9-auth.mjs` / `capture-round9-auth.mjs`（fake GitHub + 假模型端点，headless Edge 1600×1000）。
建议在 `master` 合入 R10 各实现 PR 后执行；每项保留截图与偏差说明。

### 1. 状态栏菜单结构（图 18 / 图 19）

1. 打开一个已有模型配置的会话 `/chats/<sessionId>`，点击底部状态栏的模型按钮。
2. 预期一级菜单包含三行：`Model  <当前模型> ›`、`Effort  <当前强度> ›`、`Context  <当前上下文> ›`（数据缺失时对应行隐藏，不出现空行）。
3. 点击/悬停 `Model`：右侧展开搜索弹层，含 placeholder 为 `Search models` 的搜索框与模型列表；每项左侧有选中 ✓ 图标、模型图标与名称；`role="menu"` / `role="menuitemradio"` / `aria-checked` 正确；↑↓ 移动、Enter 选中（切换模型）、Esc 关闭并归还焦点到按钮；输入关键词可过滤列表。
4. 点击 `Effort`：右侧展开 `Low / High / Max`，当前项带 ✓；点击后菜单关闭且状态栏/菜单显示新值。
5. 点击 `Context`：右侧展开上下文长度选项（如 `128K / 200K / 1M`，取自模型能力/默认列表），当前项带 ✓；点击后生效。
6. 点击外部区域或连续按 Esc 关闭全部子菜单；无残留弹层、无焦点丢失。
7. 截图要点：一级菜单展开、Model 搜索子菜单（含搜索过滤后列表、选中项 ✓）、Effort 子菜单、Context 子菜单、Esc 关闭后的状态栏；记录 1600×1000 下菜单是否超出视口右侧。

### 2. 上下文弹层位置与 Context 对齐（图 17 / 图 18 / 图 21）

1. 点击状态栏右侧圆环按钮（`status-context-ring`）打开弹层（`status-context-popover`）。
2. 预期弹层右对齐、向上展开并锚定在圆环右上方，不遮挡输入框左侧，不越出窗口右边缘（无横向滚动）。
3. Context 行左对齐，前面无多余固定宽空白/左 padding：`Context` 标签与进度条同一行或合理同行布局；下方百分比左、总长度（如 `1%` 与 `128K`）左右两端对齐；breakdown 明细圆点 + 名称左、数值右，数字右对齐。
4. 保留 Loading 态、错误态 `Context usage unavailable` + Retry、模式标签与状态点；不出现原始会话 UUID 与 `"/No model"`。
5. 截图要点：弹层整体（贴近右侧）、Context 行局部放大（标签无留空）、breakdown 展开、错误态 + Retry。

### 3. Tokens 区块与缓存命中率（图 20）

1. 在弹层内找到 `Tokens` 区块，预期右侧两行：`↑ <输入> (<缓存> cached)` 与 `↓ <输出> (<推理> reasoning)`（或等价的图标 + `Sent to model` / `Received from model` 无障碍标签），数值用 `formatTokenCount` 格式（如 `19.0M`、`95.5K`）。
2. 缓存命中率显示为百分比（如 `Cache hit 96.3%` 或 `96.3% cached`），由 `cachedTokens / inputTokens` 计算并保留 1 位小数。
3. 边界：`inputTokens` 为 0 时显示 `—` 或隐藏命中率（不出现 `NaN%` / `Infinity%`）；`cachedTokens` 或 `reasoningTokens` 为 0/缺失时括号显示 `0` 或省略，且不出现 `undefined`。
4. 无 Tokens 数据时区块整体不渲染，不留下空标题。
5. 截图要点：完整 Tokens 区块（含 cached/reasoning 与命中率）、零输入回退、缺失字段回退。

### 4. Effort / Context 会话偏好持久化（图 18 / 图 19）

1. 在会话 A 中把 Effort 设为 `High`、Context 设为 `200K`（或列表内可选值），发送一条消息。
2. 检查后端请求：发送消息透传 `reasoningEffort` / `contextWindow`（按 R10-04 与 provider 映射）；provider 不支持时安全忽略，不报错。
3. 刷新页面或切换会话再切回会话 A：Effort / Context 恢复为上次选择。
4. 在会话 B 中选择不同值：会话 A 与 B 互不影响（per-session 持久化）。
5. 直接通过 WebSocket/命令 `session_set_preferences` 传入未知 effort 或非法 contextWindow：回退为继承/忽略，不崩溃；`session_updated` 广播带出新字段。
6. 截图要点：会话 A 设置后的菜单 ✓ 状态、刷新后恢复、会话 B 独立值、未知值回退。

### 5. `@` 按钮不预填 `@`（用户原话）

1. 打开任意会话（含工作区），输入框为空时点击左侧 `@` 按钮（`data-testid="composer-mention-button"`）。
2. 预期：输入框文本仍为空，不出现 `@` 字符；Library 文件选择弹层立即打开（`aria-expanded` 为真）。
3. 在弹层中选择文件：输入框插入 `@path `（保留前置空格规则），焦点回到输入框，弹层关闭。
4. 手动在输入框输入 `@`：仍触发 Library 弹层并带 query 过滤；继续输入路径片段可过滤；Esc/外点关闭后焦点回输入框。
5. 无工作区时点击 `@`：显示空态/不可选，不写入 `@`。
6. 回归：`+` 菜单、斜杠命令菜单、placeholder/Steer 文案、发送按钮不受影响。
7. 截图要点：点击 `@` 后输入框空 + Library 打开、选择文件后的 `@path `、手动输入 `@` 过滤、Esc 关闭后。

### 6. GitHub OAuth 自定义区块默认展开（图 22）

1. 进入 Settings → GitHub（GitHubSettingsView）。
2. 预期 `Use a custom GitHub OAuth App` 标题作为普通区块标题/说明，无 ▸/▾ 折叠箭头，无 `aria-expanded` 切换按钮；表单（说明文字、`Custom OAuth client ID`、`Custom OAuth client secret`、`Save override` 按钮）始终可见，无需点击展开。
3. 间距：标题与说明、字段 description/hint、按钮之间间距统一，无因空白节点产生的多余空行或过大 gap；与页面其它小节一致。
4. 行为保留：填写 client id/secret 保存成功（`Custom OAuth override saved.`），已有 override 时可 `Clear override`；`data-subsetting-id="oauth-custom-override"` 保留。
5. 截图要点：GitHub 设置页整体（自定义区块展开）、局部间距对比第九轮截图、保存/清除后的状态提示。

### 7. i18n 与回归

1. 检查 `frontend/src/i18n/catalog.ts` 中第十轮新增键（`Model`、`Effort`、`Context`、`Low`、`High`、`Max`、`Search models`、`Tokens`、`cached`、`reasoning`、`Cache hit` 等）与源码逐字一致，无重复键；`en.ts` / `zh-CN.ts` overlay 约定保持。
2. 回归：第九轮状态栏既有行为（`status-context-ring`、模型按钮切换、模式标签、无 UUID/No model）、R9-B 输入栏 Library/mention、R9-C 标题栏双击与 PR 页签不受影响。
3. 截图要点：明暗主题各一张状态栏弹层与输入栏 `@` 交互；记录 console error 数量（应为 0）。

## 验证命令

```bash
# 本任务要求的定向套件
npx vitest run tests/round10-integration.test.ts

# 前端类型检查（注意使用仓库锁定 TypeScript 5.x；全局 tsc 7.x 会因 baseUrl 选项报错）
npx tsc --noEmit -p frontend/tsconfig.json

# 各实现分支合并后建议一并执行
npx vitest run tests/round10-status-menu.test.ts tests/round10-context-tokens.test.ts \
  tests/round10-session-prefs.test.ts tests/round10-model-catalog.test.ts \
  tests/round10-composer-at.test.ts tests/round10-oauth-section.test.ts \
  tests/round10-i18n.test.ts tests/round10-conventions.test.ts \
  tests/r9a-status-bar.test.ts tests/r9b-composer-ui.test.ts tests/r9b-composer-mentions.test.ts \
  tests/conversation-css.test.ts

# CSS 合规（不改 styles/original）
node tools/css-verify.mjs
```

注意：本仓库 `tests/*.ts` 需保持 LF；若 worktree 以 `core.autocrlf=true` 检出导致 CRLF，vitest 可能报
`Invalid or unexpected token`（见 `tests/README.md`）。本任务只新增 `tests/round10-integration.test.ts` 与
`docs/qa/round10/README.md`，未修改 `frontend/`、`backend/`、`shared/` 源码。本文件只定义人工验收步骤与截图要点，
未附带实际截图：截图采集由 R10-10（`docs/qa/round10/screens/**`、`report.json`）承担，评审见 R10-11 / R10-12。
