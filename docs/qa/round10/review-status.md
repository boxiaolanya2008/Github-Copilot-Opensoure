# Round 10 Review A — 状态栏菜单 / 弹层位置 / Context 对齐 / Tokens 与缓存命中率 / Effort 与上下文选择

- Reviewer: r10-review-status（R10-11，只读源码，仅写本文档）
- 审查基线: `origin/master` 从 `27f4735` 到 `b49e1a7`（含 R10-01..R10-08、R10-10 follow-up）
- 验证方式: 分支/合并后源码逐行核对 + 原版 bundle（`composer-DIv7Hazy.js`、`AgentDescriptionTooltip-DXLUsCfr.js`，仅作数据）+ `tests/round10-*.test.ts` 等 11 个测试文件实跑 + 用临时 vitest 用例（未提交）驱动真实 `createAgentEngine` + 假 OpenAI SSE 端点做端到端验证 + 引用 `docs/qa/round10/report.json`（r10-visual-capture 采集）

## 1. 用户需求与结论

| 用户需求 | 结论 | 证据 |
| --- | --- | --- |
| 图17 上下文弹层应放右边 | 通过 | `ConversationStatusBar.tsx` `CONTEXT_POPOVER_CLASS` 为 `bottom-full right-0`；`report.json` `contextPopover.rightEdgeDeltaFromTrigger = 0`，`withinViewport = true`，右缘 834.7 ≤ 1600 |
| 图18 模型菜单加入可调思考强度 Effort（Low/High/Max 子菜单） | 通过 | 一级菜单 `conversation-status-menu` 含 Model/Effort/Context 三行；`conversation-status-effort-submenu` 含 Default + Low/High/Max，`role=menuitemradio`/`aria-checked`，选后 `onSelectEffort(option/null)` 持久化；`report.json` 采集到 Effort 子菜单 rect (831.5,851)-(1023.5,957) 在视口内 |
| 图19 选择模型也用子菜单（Model ▸ Search models） | 通过 | `conversation-status-model-submenu` w-72，含 `Search models` 搜索框（`data-testid=conversation-status-model-search`）+ ✓/图标/模型名+provider，↑↓/Enter/Esc 键盘；`report.json` 采集到 5 个模型项、rect 在视口内 |
| 图20 上下文弹层加入 Tokens 与缓存命中率 | 通过（端到端已修） | `UsageSummary`：`↑ 19.0M (18.3M cached)` / `↓ 95.5K (49.0K reasoning)`，`Cache hit 96.3%`（`formatCacheHitRate(inputTokens, cachedTokens)`，input/cached ≤ 0 返回 null 不渲染）。端到端：见 §3 |
| 图21 Context 行前留空 / 标签前对齐 | 通过 | R10-02 把 Tokens 与 Context 行统一为原版 bundle 的 `grid grid-cols-[6.5rem_1fr] items-start gap-x-3`，去掉失效的 `@min-[20rem]` 容器查询；状态栏弹层已在 affebe6（PR #476）改为单个 `UsageSummary usage={normalizedUsage}`，两行共用同一标签列与数值列，并恢复 breakdown 百分比/hover/键盘交互；`report.json` 中 Tokens 区块与 Context 行左缘同为 523.7，Context 标签左内边距 13px（`mx-1` 4px + `px-1` 4px + 边框），两个入口（Composer/状态栏）一致 |
| 与 Effort 同位置加入上下文长度选择 | 通过 | 一级菜单 Context 行 + `conversation-status-context-submenu`（Default + 128K/200K/1M，来自 `getModelContextWindowOptions(model)`），选后 `onSelectContextWindow(value/null)` 持久化；会话 `contextWindow` 决定 `get_session_usage` 的 `limit`（实测 128000 → `limit: 128000`） |

## 2. 审查过程记录（发现 → 发给谁 → 复验）

### 2.1 基线核查（#229，发给 r10-status-menu / r10-context-tokens）
- `ConversationStatusBar.tsx` `POPOVER_CLASS` 原为 `left-0` → 已在 R10-01 改为 `right-0`，复验通过。
- 菜单/弹层行 `mx-2` 与 `USAGE_ACTION_ROW_CLASS` 负边距叠加缩进 → R10-01/R10-02 均已改 `mx-1`，复验通过。
- `UsageSummary` Tokens 行 flex-col 与 Context 行 `@min-[20rem]:grid` 不一致且弹层无 `@container` 祖先（`@min-[20rem]:*` 不生效）→ R10-02 已改统一 `grid-cols-[6.5rem_1fr]`，复验通过。
- `get_session_usage` 的 `tokenUsage` 恒为 null（见 2.2）→ 已升级为阻塞项。

### 2.2 R10-02 上下文 Tokens/缓存命中率（PR #438，be363b4 → 58b6607）
- 审查发现（#245）：`backend/src/commands/context.ts:238` 只读 `session.tokenUsage`，全 backend 无任何写入；`engine/index.ts` usage 仅广播不落库 → 实跑会话 Tokens 区块永不显示。
- 复验：be363b4 的 4.25rem 标签列与「cached=0 显示 0%」被 58b6607 替换为原版 6.5rem 列 + cached≤0 隐藏命中率（`formatCacheHitRate(inputTokens, cachedTokens): string | null`）；`round10-context-tokens.test.ts`(10) + `r9a-status-bar.test.ts`(13) + `conversation-css.test.ts`(6) = 29 passed。
- 闭环：@指挥官 #252 授权 r10-session-prefs 在 `engine/index.ts` `executeRun` 累加 `session.tokenUsage` 并写回；master 端到端实测通过（§3）。

### 2.3 R10-04 模型能力与 LLM 透传（PR #446 → #453 → #464）
- 审查发现（#250）：运行时 `streamChat` 来自 `backend/src/engine/llmClient.ts`，`backend/src/llm/client.ts` 的 `buildOpenAiChatBody` 等不在运行路径。
- 回复（#249/#261）：r10-model-catalog 在 `engine/llmClient.ts` 补 mapping（202432e）：`reasoning_effort`（OpenAI 推理模型） / `output_config: { effort }`（Claude），`max_tokens = min(8192, contextWindow)`；随后 `DEFAULT_CONTEXT_WINDOW=200000` 改名 `DEFAULT_MODEL_CONTEXT_WINDOW=128000`（与 `context.ts` 一致，f4c6b3f / PR #453）；按建议补 `StreamChatOptions` 可选字段并删强转（ac32616 / PR #464，待确认合并后复跑 14 passed）。
- 复验：`round10-model-catalog.test.ts` 14 passed；端到端实测 `o3-mini` + effort `high` 请求体 `reasoning_effort: "high"`、`max_tokens: 8192`（§3）。

### 2.4 R10-03 会话 Effort/Context 偏好与 tokenUsage 写回（PR #457 → #465）
- 审查发现（#258）：r10-session-prefs worktree 在 `engine/llmClient.ts` 与已合并的 202432e 重复实现映射 → 已 rebase 删除重复，仅保留 `engine/index.ts` 透传 + `accumulateSessionTokenUsage`（cached 取 `cachedTokens ?? cacheReadTokens`，保留 session 其它字段）。
- 审查发现（#273 注意项）：`handleSelectEffort/onSelectContextWindow` 未处理 null → 已在 5be1e22 / PR #465 改为 `string | null` / `number | null` 并传 null 清除为继承，复验 master `ChatDetailPage.tsx` 通过；`StreamChatOptions` 字段由 ac32616 补齐。
- 复验：`round10-session-prefs.test.ts` 15 passed（master），`typecheck -w backend` 通过。

### 2.5 R10-01 状态栏菜单（PR #452 → #460，88ff245 / 5ea55a5 / 7d673be）
- 通过项（#265）：一级 3 行 + 3 个子菜单、搜索框、键盘、焦点归还、Default 行、`CONTEXT_POPOVER_CLASS` right-0、上下文优先级 `resolveEffectiveContextWindow`（会话 → 模型/provider → 模型选项首项）、`mx-1`；类名均在 original CSS 存在。`report.json`（75ffffe）实测：一级菜单 (603.5,851)-(827.5,957) 三行，Model/Effort/Context 子菜单紧贴右侧 4px，全部 withinViewport。
- 遗留（#265 / #293）→ **已修复并复验**（分支 feat/r10-01-status-menu，commit b4943e1/affebe6，PR #476）：删除 `ContextSegment/buildContextSegments/ContextUsageSection/tokensOnlyUsage`，弹层数据分支改为单个 `<UsageSummary usage={normalizedUsage} className="!gap-y-0 [&>div]:px-1 [&>div]:py-2" />`；`tests/round10-status-menu.test.ts` 去掉旧断言，改为断言含 `<UsageSummary usage={normalizedUsage}`、不含 `ContextUsageSection/buildContextSegments/ContextSegment/tokensOnlyUsage`，保留 `right-0` 与菜单/键盘/Default 行断言。已合并 master（9c98d1f，PR #476）。复验：以 origin/master 的 `ConversationStatusBar.tsx`/`tests/round10-status-menu.test.ts`/`tests/round10-context-tokens.test.ts` 实跑 `round10-status-menu`(13)+`r9a-status-bar`(13)+`conversation-css`(6)+`round10-context-tokens`(10)+`round10-integration`(11)+`round10-session-prefs`(15) = 6 files / 68 passed。修复前的问题记录如下：上下文弹层曾由 `ConversationStatusBar.tsx` 自写 `ContextSegment/buildContextSegments/ContextUsageSection`（行 369/411/1091-1092）与 `<UsageSummary usage={tokensOnlyUsage ?? {}} />` 拼接，并保留 `tests/round10-status-menu.test.ts` 中 `not.toContain('grid-cols-[6.5rem_1fr]')`、`flex items-start gap-x-3` 等旧断言。后果：Tokens 行走 6.5rem 标签列（数值列 ~116px 起），Context 行走自适应标签 flex 行（数值列 ~60px 起），两行数值列不对齐；Context 明细缺 R10-02 的百分比列、hover 高亮与键盘 roving focus。已两次发 r10-status-menu/@指挥官（#265、#293），r10-status-menu 回“无剩余改动”，截至 master `b49e1a7` 未改。（原修复指令已按 §4 落地）。

### 2.6 R10-10 视觉采集（PR #459 → #463，75ffffe）
- 旧报告（9837030，基于 23a6d6e）为合并前旧状态栏，已废弃。
- 新报告在 master `eba6036`/`659a9ee` 采集：一级菜单 3 行、Model/Effort/Context 子菜单、上下文弹层右对齐、Tokens 区块 `↑ 48.2K (16.4K cached)` / `↓ 9.1K (2.6K reasoning)` / `Cache hit 34.0%`、Context 26% 200K、label inset 13px、console errors 0。
- 未覆盖：1024 宽度下菜单 `left-0` + 子菜单向右（224+4+288=516px）越界测量；r10-i18n 的 context breakdown 标签补登记（PR #471，review B 跟踪）。

## 3. 端到端验证（master b49e1a7，临时用例未提交）

用真实 `createAgentEngine` + 假 OpenAI 兼容 SSE 端点（返回 `prompt_tokens: 1000, completion_tokens: 200, prompt_tokens_details.cached_tokens: 800, completion_tokens_details.reasoning_tokens: 50`），会话记录 `modelId: p1::o3-mini, reasoningEffort: high, contextWindow: 128000`：

- 引擎写回 session：`tokenUsage = { totalInputTokens: 1000, totalOutputTokens: 200, totalCachedTokens: 800, totalCacheReadTokens: 800, totalCacheWriteTokens: 0, totalReasoningTokens: 50 }`
- `get_session_usage` 返回：`tokenUsage` 同上，`limit: 128000`，`percentage: 0.4`
- 请求体：`reasoning_effort: "high"`，`max_tokens: 8192`（`< 8192` 时才由 contextWindow 封顶）
- 对应 UI（UsageSummary 纯函数已测）：`↑ 1.0K (800 cached)`、`↓ 200 (50.0 reasoning)`、`Cache hit 80.0%`

## 4. 遗留项与修复指令

1. 状态栏上下文弹层重复实现 Context 行（**已修复并合入 master**，9c98d1f / PR #476；master 复验 68 passed，见 §2.5）：
   - 删除 `ConversationStatusBar.tsx` 的 `ContextSegment`、`buildContextSegments`、`ContextUsageSection`、`tokensOnlyUsage`；
   - 弹层数据分支改单个 `<UsageSummary usage={normalizedUsage} className="!gap-y-0 [&>div]:px-1 [&>div]:py-2" />`；
   - 更新 `tests/round10-status-menu.test.ts`：断言含 `<UsageSummary usage={normalizedUsage}`、不含 `ContextUsageSection`/`buildContextSegments`，保留 `right-0`、菜单/键盘/Default 行断言。
2. 可选观察（未阻塞）：
   - 模型一级菜单容器 `MENU_CONTAINER_CLASS` 为 `left-0` + 子菜单向右 flex，1600 实测在视口内；更窄视口（≤1024）未采集，建议后续做视口碰撞检查。
   - `normalizeReasoningEffort` 在 `shared/domain/sessions.ts` 与 `shared/domain/llm.ts` 各一份（取值一致 low/high/max）。
   - 菜单中 Default 行为选后回继承（`onSelectEffort(null)` / `onSelectContextWindow(null)`），与用户图18 的 Low/High/Max 兼容。

## 5. 复跑命令

```bash
npx vitest run tests/round10-status-menu.test.ts tests/round10-context-tokens.test.ts \
  tests/round10-session-prefs.test.ts tests/round10-model-catalog.test.ts tests/round10-i18n.test.ts \
  tests/round10-integration.test.ts tests/round10-composer-at.test.ts tests/round10-oauth-section.test.ts \
  tests/round10-conventions.test.ts tests/r9a-status-bar.test.ts tests/conversation-css.test.ts
# master b49e1a7: 11 files / 135 passed
```
