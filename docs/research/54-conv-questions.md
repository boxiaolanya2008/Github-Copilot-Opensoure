# 54 — 向用户提问 / 选择（ask_user / question）工具卡片

本文件记录 R4-22 对原版 `ask_user` 工具（以及同源的交互式提问面板）的重建依据：原版 bundle 中实际渲染的
工具卡片、交互选项、按钮文案、校验规则与 CSS 类名，并列出重建实现与原版之间的差异。

## 1. 原版依据（只读数据）

素材目录：`github-app-no-soure/files/github-exe-extracted/assets/`。

| 文件 | 角色 | 关键符号 / 字符串 |
|---|---|---|
| `useConversationTaskOpener-Bff7rtj7.js` | ask_user 工具卡片与交互提问面板的完整实现 | 工具卡片入口 `TQ`（`nle.ask_user`）、外壳 `EQ`、摘要卡片 `FQ`、答案行 `RQ`；交互面板 `Fue`（`Pue/Fue`）、题目块 `Due`、选项按钮 `C4`、自由输入 `Eue`、辅助按钮 `s4`（`Vg`/Button）、完成检查 `kue` |
| `pendingDecisionItem-lY1Pcc3C.js` | 选项按钮通用类名与序号徽标 | 选项行基类 `flex min-h-8 w-full items-start gap-2 rounded-medium px-3 py-1.5 text-left text-body-medium leading-body-medium ...`、`data-decision-item`、`data-pending-decision-letter` |
| `mcpElicitation-DL28TcbS.js` | requestedSchema → 字段、答案归一化与校验 | `N`（schema 解析）、`F`（默认值）、`ce`（校验）、`le`（输出答案）、`R`/`L`/`I`（自由输入与空值判断）；错误文案 `Required.`、`Select one of the options.`、`Select at least N.`、`Select at most N.`、`Must be at least N characters.`、`Must match the requested pattern.`、`Enter a valid email address.`、`Enter a valid URL.`、`Enter a valid date.`、`Enter a valid date and time.`、`Enter a whole number.`、`Enter a valid number.`、`Must be at least N.`、`Must be at most N.`；自由输入哨兵前缀 `__copilot_elicitation_other__:` |
| `ConversationLoadingRow-DKNSjd_p.js` | 工具调用分类与标签 | `ask_user` / `relay_session_input` 归类为 `question`；运行中显示 `Ask "<问题>"`；结果状态 `answered_here` / `answered_in_session` / `withdrawn` / `undelivered` / `cancelled` |
| `Conversation-DTjFx5aJ.js` | 工具卡片调度 | 工具调用按名称分发到 `useConversationTaskOpener` 中的 `ask_user` 组件 |
| `useWebSocketTransport-B_zITPWP.js` | 会话事件与结果协议 | `[Skipped by user]`、`[Not answered]`、`User responded: ...`、`User cancelled the request.`、`The user is not available to respond and will review your work later.`、`human_response.recorded` 的 `responseKind: ask_user` |

原版中 `ask_user` 有两层 UI：

1. **工具卡片（对话流内）**：`TQ → EQ → FQ/RQ`。运行中显示 `Asking user:`（多问为 `Asking N questions`）和问题摘要；
   完成后显示 `Asked user:` / `Asked N questions`，展开后列出选项（`Choices`）和逐题答案（`Questions`），并显示
   `Answer: ...`、`User skipped: Skipped`、`Cancelled` 等答案行；失败显示 `Failed asking user:`。
2. **交互提问面板**：`Fue → Due (C4/Eue) + kue`。用户实际作答的位置，包含单选/多选按钮、自由文本输入、`Skip`、
   `Next`/`Send`、`Check your answers` 复习页、选项序号快捷键、方向键导航、`Ctrl/Cmd+Enter` 提交、校验错误提示。

重建的 `QuestionToolCard` 将两者合并为同一张可折叠卡片：`waiting` 状态渲染交互面板，其余状态渲染原版摘要卡片与答案行。

## 2. 原版文案（逐字）

### 2.1 工具卡片摘要（`EQ` / `FQ`）

- 运行中：`Asking user:`；多问题：`Asking ${n} questions`；无问题时的问题占位：`Question pending`
- 已完成：`Asked user:`；多问题：`Asked ${n} questions`；问题缺失：`Question unavailable`
- 失败：`Failed asking user:`
- 答案行标签：`Answer:`、`User skipped:`（预览 `Skipped`）、`Cancelled`（`yQ.cancelled`）、
  `No response. Stopping processing until user replies.`
- 列表 aria-label：`Choices`（带 `1. 2.` 序号）、`Questions`
- 答案缺失标签：`Skipped`；跨会话代答（`answered_by` envelope）时为 `Not answered`
- 结果文本前缀：`User responded: `；跳过标记 `[Skipped by user]`；未回答标记 `[Not answered]`；
  取消文本 `User cancelled the request.`

### 2.2 交互提问面板（`Fue` / `Due` / `C4` / `Eue` / `kue`）

- 题目无障碍文本：`Question ${i+1} of ${n}:` / `Question:`
- 多选提示（sr-only）：`Pick any`
- 选项按钮：`data-decision-item`、`data-dispatch-choice={label}`、单选无 `aria-pressed`、多选 `aria-pressed`
- 自由文本占位：`Or type your own answer…`（选项多于 1 项时）、`Type your answer…`、`Type a whole number…`、
  `Type a number…`；自定义输入 aria-label：`${pos}. Type your answer`
- 空选项提示：`No answer options were provided. You can skip this question.`
- 按钮：`Skip`（`data-testid="cancel-user-input"`、`data-user-input-skip`）、`Next` / `Send`
  （`data-testid="continue-user-input"`，复习页 `data-review-send`）；发送后 `Response sent`；排队提示
  `${n} more waiting`
- 复习页：`Check your answers`、每行 `data-review-row`、答案缺失显示 `Skipped`、sr-only `Change`
- 侧栏操作：`Ask in Side chat`、`Answer later`（`Escape`）
- 校验错误样式：`px-2 pt-1 text-body-medium leading-body-ui text-danger`
- 选项按钮类（`pendingDecisionItem`）：`flex min-h-8 w-full items-start gap-2 rounded-medium px-3 py-1.5 text-left
  text-body-medium leading-body-medium text-default hover:bg-muted focus:bg-muted focus:outline-none`，
  选中项加 `font-medium`，禁用 `aria-disabled` 加 `cursor-not-allowed opacity-50`。
- 键盘：`ArrowUp`/`ArrowDown` 在选项间移动焦点；数字键 `1..9` 选择对应选项（超出选项数且允许自由输入时聚焦输入框）；
  `Ctrl/Cmd+Enter` 提交/下一步；文本框中 `Enter` 提交（`Shift+Enter` 不提交）；`Escape` 触发 Answer later。

## 3. 原版数据结构与解析

- `arguments` 来源 `ed()`：`{ message, requestedSchema }`（`ask_user` 结构化提问）；旧形状 `Ute()` 读取 `choices`。
- `requestedSchema` 经 `bE(..., { allowFreeformByDefault: true })` 解析：属性按 `x-copilot-field-order` 排序；
  `enum`/`x-openai-suggestions` 生成选项；`items.enum` 生成多选；`type: boolean` 生成 `Yes` / `No`；
  `x-copilot-allow-freeform` 为布尔覆盖，`suggested` 或默认值允许自由输入；`required` 来自 schema 数组。
- 结果格式：`User responded: <答案>`（单问题）或 `User responded: name1=v1, name2=v2`（多问题）；
  选项值映射回选项标签；空值、`[Skipped by user]`、`[Not answered]` 视为未回答。

## 4. 重建实现映射

文件：`frontend/src/features/conversation/QuestionToolCard.tsx`。

| 原版 | 重建 |
|---|---|
| `xZ` / `bZ` / `bE` | `parseRequest`、`parseRequestedSchema`、`questionFromSchemaField` |
| `wZ` / `OZ` / `TZ` | `parseAnyResult`、`parseTextResult`、`parseObjectResult`、`parseAnswersRecord`、`parseRespondedBody` |
| `EQ` 状态分支 | `phase`（`waiting` / `answered` / `skipped` / `cancelled` / `failed` / `completed`） |
| `FQ` / `IQ` / `RQ` | `StaticQuestionSummary`、`QuestionAnswerRow` |
| `Fue` / `Due` / `C4` / `Eue` / `kue` | 组件内交互状态（`selected` / `customText` / `skipped` / `step` / `error`）、选项按钮、自由输入行、复习列表 |
| `mcpElicitation.ce` | `validateDraft`（同一组错误文案） |

兼容的 `arguments` 形状：

- `{ message, requestedSchema }`、`{ message, inputSchema }`、`{ message, schema }`、裸 JSON Schema（含 `properties`）
- `{ questions: [...] }`（`question`/`text`/`prompt`/`title`/`label`/`header` 均可作文本；`id`/`name`/`key` 作字段名）
- `{ question: "..." | {...} | [...] , options?: [...] }`
- `{ prompt/message/title, options/choices/suggestions, multiple/multiSelect, allowOther/allowFreeform, required }`
- JSON 字符串形式的 `arguments`；嵌套在 `arguments`/`input`/`params`/`payload` 下的载荷
- 选项可为字符串、数字、布尔或 `{ label, value, description }` / `{ const, title }` 对象
- `result` 可为：字符串、JSON 字符串、`{ content | result | text | output | message | answer | response }`、
  `{ answers: { ... } }`、与问题同名的键值对象、数组、`{ outcome: 'cancelled' }` / `{ cancelled: true }`

## 5. 与原版的差异（未还原项）

1. **提问面板位置**：原版交互面板位于 Composer 区域（`Fue`），工具卡片本身只显示摘要；重建按 R4-22 要求把交互面板
   嵌入工具卡片内部，供 `onAnswer` 回调直接提交。
2. **提交时机**：原版单问题单选时点击选项即自动提交、多问题单选自动进入下一题；重建统一改为点击 `Next`/`Send`
   或 `Ctrl/Cmd+Enter` 提交，避免误解与回调抖动。
3. **取消 / Answer later**：原版交互面板的取消通过 `Escape` → `Answer later`（挂起）或外层状态处理，没有 `Cancel`
   按钮；重建保留原版 `Skip`、`Next`/`Send` 文案，不提供 `Cancel` 按钮；取消状态来自 `result`/`status`（展示原版
   `Cancelled` / `User cancelled the request.`）。
4. **`answered_by` 跨会话代答**：原版 `OZ` 解析 `_*answered_by=<cross_session_message>` envelope 并在答案列表显示
   `Not answered`；重建只识别 `[Not answered]` 标记与空答案，不解析跨会话 envelope 正文。
5. **图片作答**：原版 `ask_user` 支持图片附件作答（`ask_user-image-field`、`ask-user-image-answer`）；重建卡片不包含
   图片上传/展示。
6. **富文本问题**：原版用 `Jf` 渲染问题中的文件链接与会话链接（`workspaceFileLinks` / `artifactFileLinks`）；重建按
   纯文本换行展示。
7. **问题展开/折叠与复制**：原版 `FQ` 默认折叠并带复制题目按钮（`Copy question`）；重建默认展开、提供折叠按钮，
   未加入复制题目按钮。
8. **状态标片**：原版没有独立的 status chip，靠 `Asking user:` / `Asked user:` / `Failed asking user:` 与答案行区分；
   重建额外显示小号状态文字（`Waiting` / `Answered` / `Skipped` / `Cancelled` / `Failed`）便于识别。
9. **图标**：原版使用内部 `Dm` / `Nm` / `Ah` 图标；按任务约束只使用 `icons.tsx` 现有导出（`ToolIcon`、
   `ThoughtBalloonIcon`、`ChevronRightIcon`）。
10. **集成**：本任务 `files_owned` 仅含新组件与本文档，`index.ts` 与 `ConversationTimeline.tsx` 的按 `toolName === 'ask_user'`
    分发由后续集成步骤接入。

## 6. 验证

```bash
npx tsc --noEmit -p frontend/tsconfig.json
```

临时 SSR 冒烟（渲染后删除，不入库）覆盖：结构化 schema 单选（waiting）、多问题 `answers` 对象（answered）、
布尔 schema + `User responded: Yes`、`[Skipped by user]`、失败状态、`User responded: pick=a, note=hello`、
`User cancelled the request.`、带 `allowOther` 的两问题交互表单，均渲染出预期的状态、文案与 `data-testid`。
