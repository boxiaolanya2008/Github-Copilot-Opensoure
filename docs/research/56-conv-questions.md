# 56 — 会话提问卡片原版核对（R6-04）

本文记录 `frontend/src/features/conversation/QuestionToolCard.tsx` 对照原版 bundle 的收敛结果。
原版素材目录：`github-app-no-soure/files/github-exe-extracted/assets/`（只读）。

## 1. 原版文件清单与依据

| 文件 | 关键符号 | 用途 |
|---|---|---|
| `useConversationTaskOpener-Bff7rtj7.js` | `TQ`/`EQ`（`ask_user` 工具卡片）、`FQ`（摘要卡片）、`IQ`（选项列表）、`RQ`（答案行）、`zQ`（状态行）、`Fue`/`Due`/`C4`/`Eue`/`kue`（交互提问面板）、`un`（折叠行） | 标题、状态、选项、答案行与交互逻辑 |
| `mcpElicitation-DL28TcbS.js` | `N`（requestedSchema → 字段）、`F`（默认值）、`ce`（校验）、`le`（输出答案）、`R`/`L`/`I`（自由输入）、`__copilot_elicitation_other__:` | schema 解析、校验文案、自由输入哨兵 |
| `useWebSocketTransport-B_zITPWP.js` | `ask_user`、`[Skipped by user]`、`[Not answered]`、`User responded: `、`User cancelled the request.`、`human_response.recorded` | 结果协议与文本标记 |
| `Conversation-DTjFx5aJ.js` | 工具调用按 `toolName` 分发 | 卡片宿主 |
| `pendingDecisionItem-lY1Pcc3C.js` | `data-decision-item`、`data-pending-decision-letter`、选项按钮基类 | 选项按钮样式 |
| `app-base.part*.css`、`conversation-task-opener.css` | `text-body-ui`、`text-body-medium`、`text-muted`、`text-disabled`、`text-danger`、`rounded-medium`、`hover:bg-muted` 等 | 卡片与表单 token |

## 2. 原版逐字文案

- 运行中：`Asking user:` / `Asking ${n} questions`；问题占位 `Question pending`。
- 已完成：`Asked user:` / `Asked ${n} questions`；问题缺失 `Question unavailable`。
- 失败：`Failed asking user:`。
- 答案行：`Answer:`、`User skipped:`（预览 `Skipped`）、`Cancelled`、`No response. Stopping processing until user replies.`。
- 列表 aria-label：`Choices`（`1. 2.` 序号）、`Questions`；缺失答案 `Skipped` / `Not answered`。
- 交互面板：`Skip`（`cancel-user-input`）、`Next` / `Send`（`continue-user-input`）、复习页 `Check your answers`、
  选项 `(Recommended)`、空选项提示 `No answer options were provided. You can skip this question.`、
  自由输入占位 `Type your answer…` / `Or type your own answer…` / `Type a whole number…` / `Type a number…`。
- 校验错误（`mcpElicitation.ce`）：`Required.`、`Select one of the options.`、`Select at least N.`、`Select at most N.`、
  `Enter a valid number.`、`Enter a whole number.`、`Must be at least N.`、`Must be at most N.`、
  `Must be at least N characters.`、`Must be at most N characters.`、`Must match the requested pattern.`、
  `Enter a valid email address.`、`Enter a valid URL.`、`Enter a valid date.`、`Enter a valid date and time.`。

## 3. R6-04 重建实现与清理

- 只显示原版交互与文案：折叠行（图标 + `Asking/Asked user:` 标签 + 问题预览 + 箭头）、等待态交互表单、完成态摘要与答案行。
- **移除**：
  - 折叠行右侧额外状态文字 `Waiting` / `Answered` / `Skipped` / `Cancelled` / `Failed`（`data-testid="question-status"`）及 `statusLabel`；
  - 根节点额外 `data-question-state` 属性。
  - 不渲染任何参数 JSON：`parseRequest` 仅把 `arguments` 解析为问题文本与选项，结果只显示答案摘要。
- 保留：`question-tool-card`、`tool-call-list-item`、`tool-call-list-item-key`、`question-interactive-form`、
  `user-input-question`、`user-input-hint`、`user-input-choices`、`user-input-freeform-row`、`question-input-error`、
  `cancel-user-input`、`continue-user-input`、`question-summary`、`question-answer-row` 等 testid；
  导出 `QuestionToolCard`、`QuestionToolCardProps` 与 `onAnswer` 回调契约。
- 交互：选项 `a`–`z` 快捷键、`ArrowLeft`/`ArrowRight` 切题、`ArrowUp`/`ArrowDown` 移动焦点、`Ctrl/Cmd+Enter` 提交、
  多问题 `N of M` / `Review` 步骤导航、`(recommended)` 后缀渲染为 `(Recommended)`。

## 4. 与原版的差异

1. 原版交互面板位于 Composer（`Fue`），工具卡片只显示摘要；重建按任务要求把交互面板嵌入卡片内部。
2. 重建统一以 `Next`/`Send` 或 `Ctrl/Cmd+Enter` 提交；原版单选可能自动提交。
3. 未实现图片作答、富文本问题链接、`Copy question` 按钮与跨会话 `answered_by` envelope 解析。
4. 重建新增 `data-tool-name` 属性与交互表单的本地提交状态，用于宿主集成；不新增可见元数据。

## 5. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`：0 退出码。
- `npx vitest run tests/conversation-tools.test.ts`：18 passed / 15 skipped。
