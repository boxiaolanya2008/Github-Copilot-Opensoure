# Subsystem 54 — 会话 MCP 工具调用卡片与 Elicitation 对话框（R4-10）

第四轮 R4-10：为会话时间线提供 MCP 工具调用卡片 `McpToolCard` 与 MCP elicitation 交互对话框 `McpElicitationDialog`。对应原版
`useConversationTaskOpener-Bff7rtj7.js`、`useWebSocketTransport-B_zITPWP.js`、`mcpElicitation-DL28TcbS.js`、
`pendingDecisionItem-lY1Pcc3C.js`、`ConversationLoadingRow-DKNSjd_p.js`（依据与差异见 `docs/research/54-conv-tool-mcp.md`）。

## 文件

| 路径 | 作用 |
|---|---|
| `frontend/src/features/conversation/McpToolCard.tsx` | MCP 工具调用卡片（`ToolCardProps`、`McpToolCard`、`parseMcpToolName`） |
| `frontend/src/features/conversation/McpElicitationDialog.tsx` | MCP elicitation 模态对话框（`McpElicitationDialogProps`、`McpElicitationRequest`、`McpElicitationDialog`） |
| `docs/research/54-conv-tool-mcp.md` | 原版依据、文案/行为对照与差异 |
| `docs/subsystems/54-conv-tool-mcp.md` | 本文档 |

## 依赖

- `react` / `react-dom`（`createPortal`）；`./icons` 的 `ChevronRightIcon`；`./format` 的 `formatTimestamp`；`./types` 的 `ConversationMessage`。不依赖其他 worker 新文件。

## `McpToolCard`

```tsx
import { McpToolCard } from '@/features/conversation/McpToolCard';

<McpToolCard message={message} className="…" />
```

| Prop | 类型 | 说明 |
|---|---|---|
| `message` | `ConversationMessage`（`ToolCardProps['message']`） | 工具调用消息；`toolName`、`arguments`/`content`、`result`、`status`、`success`、`createdAt`、`toolCallId` |
| `className` | `string?` | 外层附加类 |

`ToolCardProps` 由本文件导出，字段与 `ConversationMessage` 一致；消息上可选的 MCP 字段（`mcpServerName`、`mcpConfigServerName`、
`mcpServerDisplayName`、`mcpToolName`、`mcpServerSource`、`mcpPresentationSource`、`toolTitle`、`progressMessage`、
`ahpInvocationMessage`、`derivedDisplayResult`）在本地扩展类型中读取，不修改 `types.ts`。

识别 MCP 工具（`parseMcpToolName` 与字段检测，原版 `fMn`）：

- `mcp__<server>__<tool>`：`slice(5)` 后第一个 `__`，要求 `0 < n < 剩余长度 - 2`。
- `mcp.<server>.<tool>`：`slice(4)` 后第一个 `.`，要求 `0 < n < 剩余长度 - 1`。
- 或消息带 `mcpServerName` / `mcpConfigServerName` / `mcpToolName`。
- 非 MCP 消息返回 `null`（`ToolCallRow` 继续负责通用工具）。

标题（原版 `B7`）：`server · tool`。

- server：`mcpServerDisplayName` → Office 内置标签（`powerpoint*` → `PowerPoint`、`word-agent*` → `Word`、`excel-agent*` → `Excel`，仅当 source 缺省/`builtin`/`unknown`）→ 标识符按 `[\s_-]+` 拆分首字母大写；`takeoff` 服务省略 server 前缀。
- tool：`mcpToolName` 存在且 `toolTitle` 非空、不以 `/<tool>` 结尾且（source 为 `cloud` 或 `toolTitle !== tool`）→ `toolTitle`；否则 `mcpToolName` 首字母大写词组；没有工具名 → `MCP tool`。

渲染与行为：

- `data-testid="mcp-tool-call"`，`data-tool-name`、`data-tool-status`、`data-mcp-server`、`data-mcp-tool`、`data-tool-call-list-item-key`、`data-a11y-announcement-id`；触发按钮 `data-disclosure-row-button` + `aria-expanded`，`aria-expanded` 失败时自动展开。
- 图标：正常内联 MCP 插头图标（`text-muted`）；`failed` 使用危险色错误图标。
- 状态 chip（`data-testid="tool-call-status"`）：运行中 spinner + `Running`，失败 `Failed`，取消/中断 `Cancelled`，否则 `Completed`；运行中标题后显示 `…`。
- 参数摘要：折叠时在标题后显示 `query`/`title`/`body` 或首个标量参数的截断预览（`max-w-[250px] font-mono text-code-inline text-disabled`）。
- 折叠时可显示错误预览（`data-testid="tool-call-error-preview"`，`text-danger`）。
- 展开面板 `data-testid="tool-call-output"`：头部工具全名 + 状态；`Progress`（运行中且有 `progressMessage`/`ahpInvocationMessage`，`data-testid="tool-call-progress"`）；`Arguments`（JSON 或原始字符串，`tool-call-arguments`）；`Output`（`tool-call-result`，错误 `tool-call-error`），空态逐字 `Running...` / `No error details` / `No output`。
- 失败错误先移除 `/^MCP server '[^']+':\s*/i` 与 `/^MCP request failed:\s*/i` 前缀（原版 `Dz`），无内容时回落 `No error details`。

## `McpElicitationDialog`

```tsx
import { McpElicitationDialog } from '@/features/conversation/McpElicitationDialog';

<McpElicitationDialog
  open={open}
  request={{ id, serverName, message, requestedSchema, url, mode }}
  onAccept={(payload) => sendDecision('accept', payload)}
  onDecline={() => sendDecision('decline')}
  onCancel={() => sendDecision('cancel')}
/>
```

| Prop | 类型 | 说明 |
|---|---|---|
| `open` | `boolean` | 为 `false`、`request` 为空或非浏览器环境时不渲染 |
| `request` | `McpElicitationRequest \| null` | `{ id?, serverName?, message, requestedSchema?, url?, mode?, elicitationSource?, queuedCount? }` |
| `onAccept` | `(payload: unknown) => void \| Promise<void>` | 表单模式 payload 为字段值对象；URL 模式为 `{ url }`；返回 Promise 时进入提交状态，reject 显示错误 |
| `onDecline` | `() => void` | `Decline` 按钮 |
| `onCancel` | `() => void` | `Cancel`、`Escape`、点击遮罩 |
| `onOpenUrl` | `(url: string) => void \| Promise<void>` | 可选；URL 模式主按钮打开动作，缺省 `window.open(url, '_blank', 'noopener,noreferrer')`；抛错显示消息 |
| `pending` | `boolean` | 外部待处理状态；为 true 时禁用字段/按钮并显示斜体 `Response sent` |
| `className` | `string?` | 面板附加类 |

模式判定（原版 `IX`）：`request.mode === 'url' || (request.url && !request.requestedSchema)` → URL 模式；否则表单模式。

对话框外壳（原版为会话内嵌 `PromptFrame`，按契约改为模态）：

- `createPortal` 到 `document.body`；全屏层 `fixed inset-0 z-dialog` + 遮罩 `bg-black/40`（`mousedown` 取消，busy 时忽略）。
- 面板 `role="dialog"`、`aria-modal="true"`、`aria-labelledby`（标题）、`aria-describedby`（消息）、`tabIndex={-1}`、`data-testid="elicitation-prompt"`、`max-h-[70vh]`。
- 打开时 `requestAnimationFrame` 聚焦面板内首个可聚焦元素；`Tab`/`Shift+Tab` 焦点陷阱；卸载时把焦点还给打开前的元素；`Escape` 取消（document 级监听 + 面板级处理，避免重复触发）；busy 时阻止取消/关闭。
- 标题：`__copilot_agent__` → `Copilot`；serverName/elicitationSource 非空 → `${name} needs information`（表单）/ `${name} wants you to visit`（URL）；空 → `Input requested` / `Open this link?`；`queuedCount > 0` 追加 ` · N more waiting`。
- 标题 `h3`：`text-caption leading-caption font-medium text-muted`，头部 `pt-2.5 pr-2 pb-1 pl-4`。

表单模式：

- schema 解析（原版 `N`）：`properties`、`required`、`x-copilot-field-order` 排序；`title`/`description`/`default`；枚举来自 `enum`(+`enumNames`)、`oneOf[].const`、`items.enum`、`items.anyOf[].const`、`x-openai-suggestions`（suggested 强制 `allowFreeform`）；`x-copilot-allow-freeform`、`x-copilot-allow-unset`；约束 `minLength/maxLength/pattern/format`、`minimum/maximum`、`minItems/maxItems`、`items` 约束；`elicitationSource === '__copilot_agent__'` 时 `allowFreeformByDefault = true`。
- 默认值（原版 `F`）：boolean 取 default 或（非 allowUnset 时）`false`；multi_enum 映射选项 id/自定义 other；enum 匹配选项或 other；其它 `String(default) ?? ''`。
- 自定义答案以 `__copilot_elicitation_other__:` 前缀存放在字段值内（与选项 id 区分）。
- 字段渲染（原版 `BX`）：boolean 复选框 / `allowUnset` 下拉（`No answer`、`Yes`、`No`）；enum 下拉（占位 `Select an option`）+ `allowFreeform` 输入（占位 `Or type your own answer…`，`aria-label="${label} custom answer"`）；multi_enum 复选框组 + `Add another answer…` 输入 + `Add another answer` 按钮；`string` 的 `date`（`<input type="date">`，占位 `Select a date`）、`date-time`（日期 + `<input type="time" step="1">` + `Time zone: …`）；number/integer `type=number`（integer `step=1`，带 min/max）；email `type=email`；uri `type=url`。标签 `label`（必填追加 ` *`，内联 enum 不加）、说明 `text-body-small text-muted`、错误 `text-body-small text-danger`。
- 单字段且为 enum 时为内联选择列表：`data-decision-item` 按钮（`data-dispatch-choice`、`data-selected`），序号 1..N；点击立即校验并提交；数字键 1..N 选择并提交，`allowFreeform` 时 N+1 聚焦自由输入（`Or type your own answer…`）；字段标签与消息规范化后相同则复用消息作为标签。
- 消息区 `data-testid="elicitation-message"`（`max-h-[30vh]`，`data-selectable`）；`request.url` 存在时显示 `Context URL`（合法 http(s) 带 ` · host`，否则 `Only http(s) context URLs are supported.`）。
- 字段区 `data-testid="elicitation-fields"`（`form noValidate`）。
- 校验错误文案逐字同原版：`Required.`、`Must be at least N characters.`、`Must be at most N characters.`、`Must match the requested pattern.`、`Enter a valid email address.`、`Enter a valid URL.`、`Enter a valid date.`、`Enter a valid date and time.`、`Enter a valid number.`、`Enter a whole number.`、`Must be at least N.`、`Must be at most N.`、`Select one of the options.`、`Select at least N.`、`Select at most N.`。首次提交后显示，修改字段即清除该字段错误。
- 载荷（原版 `le`）：空的可选字段省略；boolean 仅布尔值；数字转 `Number`；enum/multi_enum 还原选项原值或自定义文本；字符串原样。
- 按钮：`Cancel`（`aria-label="Cancel, Escape"`、`data-testid="cancel-elicitation"`）、`Decline`（`decline-elicitation`）、`Accept`（`type=submit`、`aria-label="Accept, Enter"`、`accept-elicitation`）；提交中或 `pending`/已接受时显示斜体 `Response sent`；`onAccept` reject 时在按钮上方显示 `role="alert"` 错误文本。

URL 模式：

- 消息区 `data-testid="elicitation-message"`（`max-h-[40vh]`）：消息文本 + 域信息卡（`rounded-medium border border-muted bg-muted p-3`）：`Domain`（主机名或 `Unsafe URL`）、`Full URL`、非法 URL 显示 `Only http(s) URLs can be opened.`、风险提示（含用户名/密码或 `xn--` 主机名，文案同原版）、打开失败消息（缺省 `Failed to open the URL.`）、`onAccept` reject 错误。
- 按钮组 `role="group"`：`Cancel`、`Decline`、`Open and continue`（`data-testid="open-elicitation-url"`，非 http(s) 禁用，`title="Only http(s) URLs can be opened."`）；`pending`/提交中显示 `Response sent`。
- 点击 `Open and continue`：校验 http(s) → `onOpenUrl` 或 `window.open` → 成功后 `onAccept({ url })`；抛错显示错误并可重试（尝试序号防止旧请求覆盖新状态）。

## 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`（通过）。
- 临时 SSR 冒烟验证（已删除，不入库）：`McpToolCard` 对 `mcp__github__search_issues` 输出 `Github · Search Issues` 与状态 `Completed`；失败消息清理 `MCP server 'srv': ` 前缀并输出 `Failed`；非 MCP 消息输出空。
- 未新增自动化测试（任务 files_owned 不含 `tests/`）；`McpElicitationDialog` 依赖 DOM 交互，当前 vitest 环境为 `node` 且无 jsdom/happy-dom，未在浏览器中实测。
