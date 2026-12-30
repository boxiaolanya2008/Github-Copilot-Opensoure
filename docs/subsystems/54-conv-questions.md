# Subsystem 54 · 向用户提问 / 选择工具卡片（ask_user / question，R4-22）

Owner: w4-conv-questions (R4-22)

## 1. 职责与文件

| 路径 | 职责 |
|---|---|
| `frontend/src/features/conversation/QuestionToolCard.tsx` | 还原 `ask_user` / question 工具卡片：运行中交互作答、已完成/已跳过/已取消/失败状态展示、结果解析与必填/范围校验 |
| `docs/research/54-conv-questions.md` | 原版依据、逐字文案、DOM 类名、数据协议与差异清单 |
| `docs/subsystems/54-conv-questions.md` | 本注册文档 |

## 2. 导出契约

```ts
export function QuestionToolCard(props: {
  message: ConversationMessage;
  className?: string;
  onAnswer?: (answer: string | string[] | Record<string, unknown>) => void;
}): JSX.Element
```

- `message` 使用 `features/conversation/types.ts` 的 `ConversationMessage`：读取 `id`、`toolName`、`status`、`success`、
  `arguments`（缺省时回退 `content`）与 `result`。
- `onAnswer` 提交载荷：
  - 单问题：单选/文本为 `string`，多选为 `string[]`，跳过为 `"[Skipped by user]"`。
  - 多问题：`Record<questionName, string | string[] | null>`，跳过或未填为 `null`。
- 仅依赖 `components/ui/Button` 与 `conversation/icons.tsx` 现有导出，不依赖其他 worker 新文件。

## 3. 状态模型

`phase` 取值与显示：

| phase | 条件 | 卡片展示 |
|---|---|---|
| `waiting` | `status` 为 `running`/`pending`/`streaming`/`waiting`，或无 status/result/success 的裸调用 | 标题 `Asking user:` / `Asking N questions`；展开为交互表单（`Skip` + `Next`/`Send`） |
| `answered` | 解析到结果且存在有效答案，或本地刚提交 | `Asked user:` / `Asked N questions`；`Choices`/`Questions` 列表 + `Answer: <preview>` |
| `skipped` | `result` 为 `[Skipped by user]` 或全部答案为空 | 同上 + `User skipped: Skipped` |
| `cancelled` | `status` 为 `cancelled`/`interrupted`/`aborted`，或结果 `User cancelled the request.` / `{outcome:'cancelled'}` | `Cancelled` 行 |
| `failed` | `status` 为 `failed`/`error` 或 `success === false` | `Failed asking user:`（danger 样式） |
| `completed` | 已完成但无结果文本 | `Asked user:` + 问题/选项摘要，无答案行 |

本地提交状态 `submitted` 在 `onAnswer` 回调后立即生效，若外部随后写入 `message.result` 则以解析结果为准；
`message.id` 变化时重置交互状态。

## 4. 请求解析（`arguments`）

按顺序尝试，兼容多种形状：

1. `{ message, requestedSchema | inputSchema | schema }` 或裸 schema `{ properties, required }`。
2. `{ questions: [...] }`；每题兼容 `question|text|prompt|title|label|header`、`id|name|key`、
   `options|choices|suggestions|values|items|enum`、`multiple|multiSelect|multi|kind:multi|type:array`、
   `allowOther|allowFreeform|allowCustom|other`、`required`、`minItems/maxItems/minLength/maxLength/pattern/format/minimum/maximum`。
3. `question` 为字符串/对象/数组，或顶层 `options`/`choices`/`suggestions` + `prompt|message|title`。
4. 嵌套 `arguments`/`input`/`params`/`payload`；JSON 字符串自动解码。
5. 纯文本回退为单个自由文本问题；完全无问题数据时显示 `Question unavailable` / `Question pending`。

Schema 字段类型映射：

- `enum` / `options` / `oneOf` / `anyOf` / `x-openai-suggestions` → 选项；`type: array` / `items.enum` → 多选。
- `type: boolean` → `Yes` / `No` 选项。
- `type: integer` / `number` → 数字/整数输入（`inputMode` 语义在提示文案体现）。
- 其余 → 自由文本；`x-copilot-allow-freeform` 布尔值覆盖默认；`x-openai-suggestions` 默认允许自由输入。
- `x-copilot-field-order` 决定字段顺序；`required` 数组标记必填。

## 5. 结果解析（`result`）

- 字符串：`[Skipped by user]`、`[Not answered]`、`User cancelled the request.`、`User responded: ...`、
  任意纯文本答案。
- `User responded:` 多问题按 `${name}=` 分段（逗号 + 空格分隔），按问题顺序对齐；单问题剥离可选的 `${name}=` 前缀。
- 对象：`answers` 映射/数组、与问题同名的键值对象、`content`/`result`/`text`/`output`/`message`/`answer`/`response`
  嵌套或字符串、`outcome`/`action`/`status`/`cancelled` 判定取消。
- 选项值映射回选项标签展示；`__copilot_elicitation_other__:` 前缀的答案剥离前缀展示。

## 6. 交互与校验

- 选项：按钮 `data-decision-item`、`data-dispatch-choice`、`data-selected`；多选带 `aria-pressed`；单选点击清空自定义
  输入，多选自定义文本追加为额外答案。
- 自由输入：`user-input-freeform-row` 中的单行自适应 `textarea`，`data-typed-question`（无选项时）、`aria-label`、
  `aria-invalid`、`aria-describedby` 指向错误或提示。
- 按钮：`Skip`（`data-testid="cancel-user-input"`）、`Next`/`Send`（`data-testid="continue-user-input"`，复习页
  `data-review-send`）；多问题流程为逐题 `Next` → `Check your answers` 复习页（可点击行返回修改）→ `Send`。
- 校验文案与原版一致：`Required.`、`Select one of the options.`、`Select at least N.`、`Select at most N.`、
  `Must be at least N characters.`、`Must be at most N characters.`、`Must match the requested pattern.`、
  `Enter a valid email address.`、`Enter a valid URL.`、`Enter a valid date.`、`Enter a valid date and time.`、
  `Enter a valid number.`、`Enter a whole number.`、`Must be at least N.`、`Must be at most N.`；错误显示为
  `role="alert"` 的 `text-danger` 文本，不阻止非必填空答案（发送时按跳过/未回答处理）。
- 键盘：`ArrowUp/ArrowDown` 在选项/复习行间循环焦点；数字 `1..9` 选择对应选项（或聚焦自定义输入）；
  `Ctrl/Cmd+Enter` 提交/下一步；文本框中 `Enter` 提交、`Shift+Enter` 换行。

## 7. 样式与可访问性

- 复用 `ToolCallRow` 的触发行类与 `ChevronRightIcon` 旋转指示；选项/自由输入/错误/答案行沿用原版 Tailwind 类名
  （见研究文档 §2）；按钮复用 `components/ui/Button` 的 `small` + `default`/`primary` 变体，保留原版
  `data-testid` 与 `data-*` 属性。
- 卡片根节点：`data-testid="question-tool-card"`、`data-question-state`、`data-tool-name`；状态文字
  `data-testid="question-status"`；交互表单 `data-testid="question-interactive-form"`；静态摘要
  `data-testid="question-summary"`。

## 8. 已知差异与集成

- 交互面板从原版 Composer 区域移入工具卡片内部；提交改为显式 `Next`/`Send`（原版单问题单选即自动提交）。
- 未实现：图片附件作答、富文本问题中的文件/会话链接、`answered_by` 跨会话 envelope 解析、复制题目按钮。
- 本任务未修改 `index.ts` 与 `ConversationTimeline.tsx`；接入方式为按 `message.toolName === 'ask_user'`（或
  `relay_session_input`/`question`）渲染 `<QuestionToolCard message={message} onAnswer={...} />`。

## 9. 验证

```bash
npx tsc --noEmit -p frontend/tsconfig.json
```

原版依据与逐字文案见 `docs/research/54-conv-questions.md`。
