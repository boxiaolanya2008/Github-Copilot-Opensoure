# docs/qa/round18 — 第十八轮（自定义请求头 / 工作区右键删除与图标 / 会话菜单图标 / 上下文间距 / Pulse token 箭头 / 消息操作行 / 编辑消息回退代码 / 状态栏去 Retry）验收清单

本清单对应任务 R18-10（worker r18-integration），覆盖第十八轮 8 项用户需求（用户图 46–51）。
自动化契约测试位于 `tests/round18-integration.test.ts`；本文件给出逐项人工验收步骤、截图要点与验证命令。

其他任务在 `docs/qa/round18/` 下的产物：`regression.md`（R18-18 回归基线）、`review-a.md`（R18-11）、`review-b.md`（R18-12）、
`report.json` / `screens/**` / `capture-round18.mjs`（R18-14 视觉采集）。本文件只定义验收口径与步骤。

## 自动化契约覆盖（tests/round18-integration.test.ts）

| 需求 | 用户图 | 契约测试分组 | 实现归属 | 断言要点 |
|---|---|---|---|---|
| ① 模型供应商自定义请求头 | 图 46 | `provider custom headers` | R18-02 `r18-provider-headers` / R18-16 `r18-provider-backend` | `shared/src/domain/llm.ts`：`ProviderHeaders`、`ModelProviderRecord/Summary/UpsertInput.headers`、`parseCustomHeadersInput` / `normalizeProviderHeaders` / `mergeRequestHeaders`、`BLOCKED_CUSTOM_HEADER_NAMES` / `RESERVED_CUSTOM_HEADER_NAMES`；纯函数行为：对象/数组解析、非法头名/CRLF/空值/`Host`/`Authorization` 抛错、内置 `content-type`/`authorization` 不被自定义覆盖；`backend/src/llm/client.ts` 的 `buildHeaders`/`buildModelListHeaders` 与 `engine/llmClient.ts` 的 `streamOpenAiCompatible`/`streamAnthropic` 均走 `mergeRequestHeaders`；`commands/providers.ts` 调用 `parseCustomHeadersInput`，`llm/storage.ts` 读写保留/返回 headers；`modelProviders/index.tsx` 含 `Custom headers` / `model-provider-field-headers` / `model-provider-add-header` / `model-provider-header-name` / `model-provider-header-value` / `Add header` / `Remove` 并调用 `parseCustomHeadersInput` |
| ② 工作区右键菜单含删除工作区与图标 | 图 46 / 图 47 | `workspace context menu Delete workspace and icons` | R18-01 `r18-workspace-menu` / R18-20 `r18-workspace-delete` | `WorkspaceContextMenu.tsx`（或 `SessionWorkspaceTree.tsx`）含 `workspace-context-menu`、`role="menu"` / `role="menuitem"`、`Delete workspace`（或 `Remove workspace`）调用 `deleteWorkspace(`、`Move up`、`New session`、`Show in `、`Open on GitHub`、`Remove repository`、≥6 个 `<svg>` 且带 `aria-hidden="true"`、`Escape` / `ArrowDown` / `pointerdown`；`SessionWorkspaceTree.tsx` 有 `onContextMenu` 并接入菜单；`native.ts` 通过 `copilotDesktop?.revealItem|openPath` 不抛错；`workspaceStore.ts` 的 `deleteWorkspace` 走 `WORKSPACE_COMMANDS.remove|deleteWorkspace` |
| ③ 会话右键菜单每项图标 | 图 47 | `session context menu item icons` | R18-03 `r18-menu-icons` | `SessionContextMenu.tsx` 引用 `features/chats/icons`（或 `MenuItemIcon` 等）；图标 `viewBox="0 0 16 16"`、`aria-hidden`；Delete 保留 `text-danger hover:bg-danger-muted`；右侧子菜单箭头 `ChevronRightIcon` 保留；`role="menu"` / `role="menuitem"`、`Copy session ID`、`Create nested session` 项仍在 |
| ④ 上下文弹层间距/不截断 | 图 48 | `context popover spacing and complete labels` | R18-04 `r18-context-spacing` | `UsageSummary.tsx` 的 `ROW_CLASS` 不再是 `grid-cols-[6.5rem_1fr]`；breakdown 行无 `min-w-0 flex-1 truncate`，有 `whitespace-nowrap`；`System tools` / `MCP tools` / `Messages` / `Free space` / `Buffer` 标签完整；Tokens 区块 `↑`/`↓` 与 `Cache hit` 保留；`ConversationStatusBar.tsx` 的 `status-context-popover` 与 `POPOVER_WIDE_CLASS`（`w-`/`max-w`）存在 |
| ⑤ 仓库头部 Pulse 旁 ↑/↓ token 与聚合命令 | 图 49 | `repo header Pulse token arrows and aggregation command` | R18-05 `r18-token-arrows` / R18-17 `r18-token-backend` | `RepositoryHeader.tsx` 含 `repo-token-usage`、`↑`、`↓`、`Uploaded tokens`、`Downloaded tokens`、`tabular-nums`、`Pulse`，并调用 `repo_token_usage` / `REPOSITORY_COMMANDS.tokenUsage`；`shared/src/domain/repositories.ts` 含 `tokenUsage: 'repo_token_usage'`、`aggregateRepositoryTokenUsage` 返回 `inputTokens/outputTokens/sessionCount`；`backend/src/commands/repositories.ts` 注册 `REPOSITORY_COMMANDS.tokenUsage`；纯函数行为：只聚合匹配 `workspaceId` 的会话 |
| ⑥ 用户消息操作行时间/复制细节 | 图 50 | `user message actions time and copy details` | R18-06 `r18-message-details` | `MessageBubble.tsx` 的 `USER_ACTION_GUTTER_CLASS` 不再是 `absolute ... right-full`；`USER_ACTIONS_CLASS` 含 `justify-end`；`user-message-actions` 段内 `<MessageTimestamp` 在 `<CopyButton` 之前且时间带 `text-muted`/`text-body-small`；assistant 操作行 `assistant-message-actions` 保留；`MessageActions.tsx` 保留 `onEdit` |
| ⑦ 编辑消息 + 回退代码弹窗与后端命令 | 图 51 | `edit message with revert-code dialog and backend command` | R18-07 `r18-07-edit-message` / R18-15 `r18-edit-backend` / R18-19 `r18-edit-ui` | `shared/src/domain/sessions.ts` 含 `editMessage: 'session_edit_message'` 与 `revertCode`；`backend/src/commands/sessions.ts` 注册 `SESSION_COMMANDS.editMessage` 并处理 `revertCode|revert_code`；`backend/src/engine/index.ts` 保存 `fileSnapshots`/快照；`sessionStore.ts` 的 `editMessage` 调用 `SESSION_COMMANDS.editMessage` 并传 `message_id` 与 `revertCode`；`MessageBubble.tsx` / `ConversationTimeline.tsx` 含 `onEdit` 或 `EditMessageDialog`；`EditMessageDialog.tsx`（或编辑 UI 所在文件）含 `Edit message`、`Revert`、`Cancel`、`revertCode` 及保留/回退两个选项 |
| ⑧ 状态栏 Retry 已删除且错误行 Retry 保留 | 图 51 | `status bar Retry removed, error row Retry kept` | R18-08 `r18-remove-retry` | `ConversationStatusBar.tsx` 不含 `conversation-status-retry` / `showRetry` / `RETRYABLE_STATUSES`，保留 `onRetry?: () => void` 与 `conversation-status-stop`；用 `react-dom/server` 渲染 error/failed/stopped/cancelled/interrupted 五种状态（即使传 `onRetry`）均无 `>Retry<` 与 `conversation-status-retry`；`ConversationErrorRow.tsx` 保留 `conversation-error-retry-button`，`ConversationTimeline.tsx` 保留 `function RetryButton` |

### 当前合并状态（如实记录）

本任务分支 `feat/r18-10-integration` 基于 `1bb0fe4`（master）。编写本套件时各实现分支状态：

| 分组 | 生效条件（基于当前源码） | 在 `1bb0fe4` 上 | 分支/提交 | 探测合并后结果 |
|---|---|---|---|---|
| ① 自定义 headers | `llm.ts` 含 `ProviderHeaders` 且有 `headers?:`，`client.ts` 调用 `mergeRequestHeaders` | skip | `feat/r18-02-provider-headers` `fef8754` | 4 条通过 |
| ② 工作区菜单 | 存在 `WorkspaceContextMenu.tsx`，或 `SessionWorkspaceTree.tsx` 含 `workspace-context-menu`/`WorkspaceContextMenu` | skip | `feat/r18-01-workspace-menu`（未提交）、`feat/r18-20-workspace-delete`（未提交） | skip |
| ③ 会话菜单图标 | 存在 `chats/icons.tsx` 且含 `viewBox`，或 `SessionContextMenu.tsx` 引用图标组件且 ≥3 个 `<svg>` | skip | `feat/r18-03-session-menu-icons`（未提交） | skip |
| ④ 上下文间距 | `UsageSummary.tsx` 不再含 `grid-cols-[6.5rem_1fr]` 与 `min-w-0 flex-1 truncate`，且含 `System tools` | skip | `feat/r18-04-context-spacing`（未提交） | skip |
| ⑤ Pulse token 箭头 | `RepositoryHeader.tsx` 含 `repo-token-usage`/`Uploaded tokens`/`Downloaded tokens`，且 `repositories.ts` 含 `repo_token_usage` | skip（后端已有 `feat/r18-17-token-backend` `54490a7`，前端未提交） | `feat/r18-05-token-arrows`、`feat/r18-17-token-backend` | skip（缺前端） |
| ⑥ 消息操作行 | `MessageBubble.tsx` 不再含 `USER_ACTION_GUTTER_CLASS = '...right-full...'`，且 `<MessageTimestamp ... <CopyButton` | skip | `feat/r18-06-message-details`（未提交） | skip |
| ⑦ 编辑消息 | `sessions.ts` 含 `session_edit_message`、`commands/sessions.ts` 注册 `editMessage`、`sessionStore.ts` 有 `editMessage(`、且有 `EditMessageDialog.tsx` 或 `MessageBubble` 含 `onEdit`/`message-edit-button` | skip（后端分支 `feat/r18-15-edit-backend` `78a667b` 已提交；前端/store 未提交） | `feat/r18-07-edit-message`、`feat/r18-15-edit-backend`、`feat/r18-19-edit-ui` | skip（缺前端/store） |
| ⑧ 状态栏去 Retry | `ConversationStatusBar.tsx` 不含 `conversation-status-retry` 与 `showRetry` | skip | `feat/r18-08-remove-retry` `6d6944b`（PR #532） | 2 条通过 |

在基线 `1bb0fe4` 上运行 `npx vitest run tests/round18-integration.test.ts`：**1 passed / 17 skipped / 0 failed**（仅调试快照用例通过，8 个功能组全部跳过）。

探测性核对（临时 worktree 合并 `fef8754` + `6d6944b` + `54490a7` + `78a667b` 后运行同一文件，随后已删除该临时 worktree，不改本分支）：
**7 passed / 11 skipped**：① 自定义 headers 4 条通过、⑧ 状态栏去 Retry 2 条通过；⑤ 因前端 `RepositoryHeader.tsx` 未合并而跳过，⑦ 因 store/UI 未合并而跳过。
合并其余实现分支（R18-01/03/04/05/06/07/14/19/20）后，应全部 18 条通过；若命名有变化，按实际契约同步本套件并在本节更新结果。

## 逐项人工验收步骤

启动方式参考 `docs/qa/round9-auth/` 与 `docs/qa/round13/capture-round13.mjs`（headless Edge 1600×1000，配置一个 OpenAI 兼容 provider 与一个已有消息的会话）。
每项保留截图与偏差说明。

### ① 模型供应商自定义请求头（图 46）

1. 进入 Settings → Model providers → Add provider（或编辑已有 provider）。
2. 预期表单有 `Custom headers` 区域，含说明文字、`Add header` 按钮；点击后出现一行 `Name` / `Value` 两个输入框和 `Remove`。
3. 填写一个合法自定义头（如 `X-Tenant` = `acme`），保存；重新打开编辑该 provider，预期该行回显。
4. 校验：填非法头名（含空格）、空 value、`Host`、`Authorization`、`Content-Type` 时点保存，预期显示对应错误提示且不保存成功。
5. 行为：在 `list_provider_models`（Refresh catalog）与发送一条消息时抓包（或看本地 fake LLM 收到的请求头），预期自定义头已带上，而 `Content-Type`/`Authorization`/`x-api-key`/`anthropic-version` 仍为客户端默认值。
6. 截图要点：Custom headers 区域空态、添加两行、非法头错误提示、编辑回显。

### ② 工作区右键菜单含删除工作区与图标（图 46 / 图 47）

1. 在侧栏工作区/仓库组行右键（或键盘 ContextMenu/Shift+F10）。
2. 预期菜单出现，每项左侧有 16px 图标；按图 44 顺序包含 New session、Create from…、Show in Explorer、Open on GitHub、Settings、Hide、Customize…、Move up、Manage sessions、Remove repository、Delete workspace。
3. `Delete workspace` 为危险色（红），点击后调用 `deleteWorkspace`，成功后工作区从列表移除；失败时出现 toast 且列表回滚/不变；区分 `Remove repository`（仅移除列表记录）与 `Delete workspace`（按实现文档说明的语义）。
4. `Show in Explorer` / `Open folder` 在桌面端调用 `window.copilotDesktop.revealItem/openPath`，无桥时复制路径并 toast，不抛错；`Open on GitHub` 打开 `https://github.com/<owner>/<repo>`，无仓库时禁用。
5. 键盘：↑↓ 移动、Enter 执行、Esc 关闭、外点关闭；菜单不越出视口；子菜单（Create from…）可展开并有真实动作。
6. 截图要点：工作区右键菜单整体、图标列局部放大、Delete workspace hover、删除后侧栏变化、失败 toast。

### ③ 会话右键菜单每项图标（图 47）

1. 在会话列表任一会话行右键。
2. 预期每个菜单项（含 Copy ▸ / Open in… ▸ 子菜单内各项、Archive、Delete）文字左侧有 16px 图标，颜色跟随文本，Delete 图标为 danger 色；子菜单箭头在右侧。
3. 选中/悬停/键盘 ↑↓←→、Esc、外点关闭与 R17-02 行为一致，菜单宽度不跳动、无错位。
4. 截图要点：主菜单、Copy 子菜单、Open in… 子菜单、Delete 项。

### ④ 上下文弹层间距与不截断（图 48）

1. 打开有上下文用量的会话，点击状态栏右侧圆环打开 `status-context-popover`，展开 breakdown。
2. 预期：`Context` 标签与进度条/百分比列间距紧凑合理，无过大空隙；`System tools` / `MCP tools` / `Messages` / `Free space` / `Buffer` 标签完整显示（不出现 `System ...`/`Messag...`），百分比与 token 列右对齐。
3. 保留 Tokens 区块 `↑` 输入（cached）/`↓` 输出（reasoning）与 `Cache hit xx.x%`，hover/键盘高亮联动正常。
4. 截图要点：弹层整体（1600×1000）、breakdown 局部放大、与 round10 截图对比。

### ⑤ 仓库头部 Pulse 旁 ↑/↓ token（图 49）

1. 打开一个关联了工作区/会话且会话有 token 用量的仓库页面（`/repositories/<owner>/<repo>` 或对应仓库路由）。
2. 预期 Pulse 标签旁显示 `↑ <上传 token> ↓ <下载 token>`（格式化如 `12.3K`、`1.2M`），小号 muted、`tabular-nums`，不挤压 Pulse 与右侧 `+` 等按钮；hover 的 title 显示完整数字与 `Uploaded tokens` / `Downloaded tokens`。
3. 数据来源：`repo_token_usage` 聚合该仓库/工作区下所有会话的 `totalInputTokens`（↑ 上传/输入）与 `totalOutputTokens`（↓ 下载/输出）；无数据时按实现固定行为（显示 0 或隐藏）核对一致。
4. 发一条新消息后刷新或等待 `session_updated`，数值应更新。
5. 截图要点：仓库头部含 Pulse 的一行、局部放大箭头与数值、hover title。

### ⑥ 用户消息操作行时间与复制（图 50）

1. 在会话中查看用户消息气泡下方。
2. 预期操作行贴气泡右缘右对齐：时间在左、复制图标在右，间距 4–6px，字号 12px muted；非 hover 时隐藏/淡显，hover 或键盘聚焦显示；复制成功反馈（对勾/`Copied`）保留。
3. assistant 消息的操作行（复制 + 时间）不受影响；user 消息每条只有 1 个复制按钮。
4. 截图要点：hover 态用户消息下方局部放大、非 hover 态、复制成功态。

### ⑦ 编辑消息 + 回退代码弹窗（图 51）

1. hover 用户消息，点击操作行编辑按钮（铅笔）或双击气泡进入编辑：气泡变为可编辑 textarea，预填原文，带 Save / Cancel；Enter 保存、Esc 取消。
2. 点 Save 后弹出确认弹窗：标题 `Edit message`，说明编辑会删除该消息之后的对话并询问是否回退代码改动；按钮包含 Cancel、不回退（Edit without reverting / 保留改动）、回退并编辑（Revert code changes & edit）。
3. 选「不回退」：该用户消息文本更新，之后的消息被删除并重新运行，工作区文件保持当前内容。
4. 选「回退并编辑」：后端 `session_edit_message`（`revertCode: true`）根据快照/工具调用记录恢复文件（新建文件被删除、被修改文件写回旧内容），删除后续消息后重新运行；无法回退的文件在结果/提示中列出 warnings 且不阻塞。
5. 无后续工具改动的用户消息编辑：弹窗仍可正常确认，不误删其他文件。
6. 回归：复制、时间、重试（错误行）不受影响。
7. 截图要点：编辑态、确认弹窗（三个选项）、编辑后消息列表、回退前后文件内容对比（终端 `git diff --stat` 或文件内容）。

### ⑧ 状态栏 Retry 已删除且错误行 Retry 保留（图 51）

1. 触发一次失败（faulty provider 或断网）使会话进入 failed/error。
2. 预期底部状态栏仅显示状态点 + `Failed` 标签（以及运行中的 Stop 逻辑不变），不再出现 Retry 按钮。
3. 对话内的错误消息行仍有 `Try again` / Retry 按钮（`conversation-error-retry-button`），点击可重试；顶部发送错误条 `Retry` 保留。
4. 截图要点：failed 状态栏（无 Retry）、错误消息行（有 Retry）。

## 验证命令

```bash
# 本任务要求的定向套件
npx vitest run tests/round18-integration.test.ts

# 前端/后端类型检查（仓库锁定 TypeScript 5.x；全局 tsc 7.x 会因 baseUrl 报错）
npx tsc --noEmit -p frontend/tsconfig.json
npm run typecheck -w shared && npm run typecheck -w backend

# 各实现分支合并后建议一并执行
npx vitest run tests/round18-provider-headers.test.ts tests/round18-provider-backend.test.ts \
  tests/round18-session-menu-icons.test.ts tests/round18-context-spacing.test.ts \
  tests/round18-token-arrows.test.ts tests/round18-token-backend.test.ts \
  tests/round18-message-details.test.ts tests/round18-edit-message.test.ts \
  tests/round18-edit-backend.test.ts tests/round18-edit-ui.test.ts \
  tests/round18-remove-retry.test.ts tests/round18-workspace-menu.test.ts \
  tests/round18-workspace-delete.test.ts tests/round18-i18n.test.ts \
  tests/round18-conventions.test.ts tests/round18-regression.test.ts
```

注意：本仓库 `tests/*.ts` 需保持 LF；若 worktree 以 `core.autocrlf=true` 检出导致 CRLF，vitest 可能报
`Invalid or unexpected token`（见 `tests/README.md`）。本任务只新增 `tests/round18-integration.test.ts` 与
`docs/qa/round18/README.md`，未修改 `frontend/`、`backend/`、`shared/` 源码；截图与实测由 R18-14 及后续评审承担，
本文件未附实际截图。
