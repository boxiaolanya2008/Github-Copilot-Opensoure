# S56 子系统 — 会话提问卡片（R6-04）

实现文件：`frontend/src/features/conversation/QuestionToolCard.tsx`。
调研记录：`docs/research/56-conv-questions.md`；前序记录：`docs/research/54-conv-questions.md`、`56-mcp-plan-cards.md`。
原版依据：`useConversationTaskOpener-Bff7rtj7.js`（`TQ`/`EQ`/`FQ`/`RQ`/`zQ`/`Fue`）、`mcpElicitation-DL28TcbS.js`、
`useWebSocketTransport-B_zITPWP.js`、`pendingDecisionItem-lY1Pcc3C.js`、`app-base.part*.css`。

## 1. 职责

- 渲染 `ask_user` 工具卡片：等待态交互提问表单、完成/跳过/取消/失败态的摘要与答案行。
- 只显示原版交互与文案，不显示状态标签、参数 JSON 等额外元数据。
- 不修改 `types.ts` / `index.ts` / `toolRegistry.tsx`。

## 2. 导出与契约

```ts
export interface QuestionToolCardProps {
  message: ConversationMessage;
  className?: string;
  onAnswer?: (answer: string | string[] | Record<string, unknown>) => void;
}
export function QuestionToolCard(props: QuestionToolCardProps): JSX.Element;
```

## 3. 状态机与文案

| phase | 触发 | 折叠行标题 | 内容 |
|---|---|---|---|
| `waiting` | `running`/`pending`/`streaming`/`waiting` 或无状态且无结果 | `Asking user:` / `Asking N questions` | 交互表单（选项、自由输入、`Skip`、`Next`/`Send`、多题导航） |
| `answered` | 结果解析出答案或本地提交 | `Asked user:` / `Asked N questions` | 摘要 + `Answer:` / `User skipped:` 行 |
| `skipped` | `[Skipped by user]` 或全部跳过 | 同上 | 摘要 + `User skipped:`（预览 `Skipped`） |
| `cancelled` | `User cancelled the request.` / status `cancelled` | 同上 | 摘要 + `Cancelled` |
| `failed` | status `failed`/`error` 或 `success === false` | `Failed asking user:` | 错误预览（`Question unavailable` 兜底） |
| `completed` | 无结果且不在运行 | `Asked user:` | 摘要（`Question unavailable` 兜底） |

- 折叠行右侧只保留箭头图标；不再渲染额外状态文字。
- 根：`div[data-testid="question-tool-card"][data-tool-name]`；内部 `tool-call-list-item`（`data-tool-call-list-item-key`、
  `data-tool-status`）。

## 4. 交互细节

- 选项：`data-decision-item`、`data-dispatch-choice`、`data-selected`、`aria-pressed`（多选）、`(Recommended)` 标注；
  字母快捷键 `a`–`z` 定位并选择，序号 `options.length + 1` 聚焦自由输入框。
- 自由输入：`textarea[data-question-input]`，`aria-invalid` 与 `question-input-error` 展示校验错误。
- 提交：单问题 `Send`；多问题 `Next`，最后进入 `Check your answers` 复习页后 `Send`；`data-review-row` 可回跳修改。
- 结果解析：`parseAnyResult` 支持字符串、JSON、`User responded: ` 前缀、`name=v` 多答案、`answers` 对象、
  `[Skipped by user]` / `[Not answered]` / 取消标记。

## 5. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`：通过。
- `npx vitest run tests/conversation-tools.test.ts`：18 passed / 15 skipped。
