# Round 18 回归测试核对（R18-18）

基线：`feat/r18-18-regression` 指向 master `1bb0fe4`（2026-12-30 23:51:18 +0800），运行时间 2026-12-31 00:16–00:19 +0800。
本文件只记录 master 当前状态的测试/typecheck 结果与第十八轮 8 项功能的合并缺口，不改产品源码。

## 1. 环境说明

- 新建的 git worktree 默认没有 `node_modules`；首次 `npm run typecheck` 在 backend workspace 报
  `error TS2688: Cannot find type definition file for 'node'`（共享的 `node_modules` 在主工作树
  `D:/31702/github-copilot-opensoure/node_modules`）。把主工作树 `node_modules` 以 junction 挂到本 worktree 后重跑，
  shared / backend / frontend 三个 workspace 均 exit 0。这是 worktree 环境问题，与 master 源码无关。
- 未改动任何 `frontend/`、`backend/`、`shared/` 文件。

## 2. 命令与结果

| 命令 | 结果 |
|---|---|
| `npm run typecheck`（shared → backend → frontend） | 全部 exit 0（挂 junction 后；首次因缺 `node_modules/@types/node` 失败） |
| `npx vitest run tests/conversation-*.test.ts tests/r9*.test.ts tests/round10-*.test.ts tests/round13-*.test.ts tests/round17-*.test.ts tests/login-gate-flow.test.ts tests/github-oauth-flow.test.ts tests/r7-conventions.test.ts tests/r8-conventions.test.ts` | **47 files passed，647 tests passed，18 skipped**（conversation-components 2、conversation-tools 15、round10-integration 1），耗时 5.55s，exit 0 |

说明：`tests/round18-*.test.ts` 在 master 上尚未存在（所有 r18 分支未合并），所以没有纳入上面的通配运行；本任务新增的
`tests/round18-regression.test.ts` 单独运行见 §4。

## 3. 第十八轮 8 项功能在 master 的状态

核对时 master = `1bb0fe4`。`git branch --list 'feat/r18-*'` 中只有 `feat/r18-08-remove-retry` 有提交
（`6d6944b`，已 push 到 origin），其余 19 个 r18 分支（01–07、09–20）都还在基线 `1bb0fe4`，没有提交；
origin 上也没有它们的 ref。因此 master 上只有 R18-08 的改动存在于未合并分支中，其余 7 项均未落地。

| 项 | 需求 | 归属 | master 状态 | 证据 |
|---|---|---|---|---|
| R18-01 | 工作区右键菜单加入 Delete workspace + 菜单项图标 | r18-workspace-menu / r18-workspace-delete | 待合并 | `frontend/src/features/workspaces/WorkspaceContextMenu.tsx` 不存在；`SessionWorkspaceTree.tsx` 无 Delete workspace；`WorkspaceView.tsx` 只有已归档工作区的 Delete（调用 `deleteWorkspace`） |
| R18-02 | 模型供应商自定义请求头 | r18-provider-headers / r18-provider-backend | 待合并 | `shared/src/domain/llm.ts` 与 `frontend/src/features/modelProviders/index.tsx` 无 `headers`/Custom headers；`backend/src/llm/client.ts` 的 `buildHeaders`/`buildModelListHeaders` 未合并 provider.headers |
| R18-03 | 会话右键菜单每项加 16px 图标 | r18-menu-icons | 待合并 | `frontend/src/features/chats/SessionContextMenu.tsx` 只有子菜单箭头 `ChevronRightIcon`，菜单项文字左侧无图标 |
| R18-04 | 上下文弹层间距/标签不被截断 | r18-context-spacing | 待合并 | `UsageSummary.tsx` 仍为 `ROW_CLASS = 'grid grid-cols-[6.5rem_1fr] items-start gap-x-3'`，breakdown 标签仍 `min-w-0 flex-1 truncate` |
| R18-05 | 仓库头部 Pulse 旁 ↑/↓ token 数值 | r18-token-arrows / r18-token-backend | 待合并 | `RepositoryHeader.tsx` 只有 Pulse 标签，无 token 数值；shared/backend 无 `repo_token_usage` 命令 |
| R18-06 | 用户消息下方时间与复制图标位置/对齐 | r18-message-details | 待合并 | `MessageBubble.tsx` 的 `USER_ACTION_GUTTER_CLASS` 仍为 `absolute ... right-full mr-2`（时间浮在气泡左侧），不是右对齐操作行 |
| R18-07 | 编辑对话 + 回退代码确认弹窗 | r18-edit-message / r18-edit-backend / r18-edit-ui | 待合并 | `MessageActions.tsx` 有 `onEdit` prop 但 `MessageBubble.tsx` 未传；`backend/src/commands/sessions.ts` 无 `session_edit_message`；`sessionStore.ts` 无 `editMessage` |
| R18-08 | 删除状态栏 Retry（错误行 Retry 保留） | r18-remove-retry | 分支已提交未合并 | 分支 `feat/r18-08-remove-retry` `6d6944b`（Issue #531，PR #532）；master `ConversationStatusBar.tsx` 仍含 `showRetry` / `conversation-status-retry`。错误行 `ConversationErrorRow.tsx` 的 `conversation-error-retry-button` 在 master 与分支都存在 |

## 4. 新增 `tests/round18-regression.test.ts`

按 8 项分别探测 master 源码契约；未合并的组用 `describe.skipIf` 整组跳过，合并后自动生效；已合并且断言不满足会直接失败。

| 分组 | 生效条件 | master 基线 |
|---|---|---|
| R18-02 provider custom headers | `shared/src/domain/llm.ts` 有 headers 字段且 `backend/src/llm/client.ts` 使用 provider.headers | skip |
| R18-01 workspace Delete workspace | 存在 `WorkspaceContextMenu.tsx` 或 `SessionWorkspaceTree.tsx` 含 Delete workspace | skip |
| R18-03 session menu icons | `SessionContextMenu.tsx` 含菜单项图标组件/`<svg>` | skip |
| R18-04 context popover spacing | `UsageSummary.tsx` 的 `ROW_CLASS` 不再是 `6.5rem`，且 breakdown 标签不再 truncate | skip |
| R18-05 repo header token arrows | `RepositoryHeader.tsx` 含 `repo-token-usage`/Uploaded tokens/Downloaded tokens，且 shared 有 `repo_token_usage` | skip |
| R18-06 user message time + copy | 时间 gutter 改为相对定位且时间渲染在 CopyButton 之前 | skip |
| R18-07 edit message | `session_edit_message` 命令 + store `editMessage` + `MessageBubble.tsx` 编辑入口 | skip |
| R18-08 status bar Retry removed | `ConversationStatusBar.tsx` 不含 `showRetry`/`conversation-status-retry`，错误行保留 Retry | skip |

本文件在写本 md 之前运行一次，预期只有「文档存在」用例失败（`docs/qa/round18/regression.md` 尚未创建）；写入本文件后复跑结果为
2 passed / 8 skipped（8 个功能组全部 skip，因为 master 上 8 项都还没有落地实现）。

## 5. 结论与缺口

- 回归基线：master 现有 47 个测试文件 / 647 条用例全绿，18 条 skipped（既有 skip，非本轮引入），三个 workspace typecheck 通过。
- 第十八轮 8 项需求在 master 全部未合并（R18-08 仅在分支 `feat/r18-08-remove-retry` 6d6944b 上）。合并后需复跑
  `tests/round18-*.test.ts` 与本套件，并把上表状态更新。
- 已通知对应 worker 与 @指挥官（见 board #485 附近）。
