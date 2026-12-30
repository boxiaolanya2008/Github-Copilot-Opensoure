# 54 — 会话 MCP 工具调用卡片与 Elicitation 对话框（R4-10）

原版依据（只读数据，`github-app-no-soure/files/github-exe-extracted/assets/`）：

- `useWebSocketTransport-B_zITPWP.js`
  - MCP 工具名解析 `fMn`（约偏移 3463820）：`mcp__server__tool`（`slice(5)` 后找第一个 `__`，`n > 0 && n < t.length - 2`，返回 `{ serverName: t.slice(0, n), toolName: t.slice(n + 2) }`）；`mcp.server.tool`（`slice(4)` 后找第一个 `.`，`n > 0 && n < t.length - 1`，返回 `{ serverName, toolName }`）。仅这两种前缀，其它返回 `null`。
  - MCP 标题构造 `B7`（约偏移 3862206，导出名 `on`）：
    - 入参 `{ mcpServerName, mcpServerDisplayName, mcpServerSource, mcpToolName, mcpPresentationSource, toolTitle, arguments, status }`。
    - 无 `mcpServerName` 且无 `mcpToolName` 返回 `null`。
    - `takeoff` 服务（`fa`：`serverName.toLowerCase() === 'takeoff'`）不显示 server 前缀，使用 `Rme` 特殊动作文案（`project_memory_set` → `Save memory` / `Saving memory` / `Saved memory`，`inbox_notes_list` → `Check "Needs you"` 等）。
    - 其它服务：`$Gn` 依次取 `mcpServerDisplayName` → Office 内置标签（`XGn`/`YGn`：`powerpoint-*` → `PowerPoint`、`word-agent-mcp` / `word-agent-ui-mcp` → `Word`、`excel-agent-mcp` / `excel-agent-ui-mcp` → `Excel`，仅当 `mcpServerSource` 为 `undefined`/`builtin`/`unknown`）→ `Sb(serverName)`（连接器注册表显示名）→ `ma(serverName)`（按 `[\s_-]+` 拆分后每个词首字母大写）。
    - 工具名：`mcpToolName` 存在且 `toolTitle` 非空、`toolTitle` 不以 `/${mcpToolName}` 结尾、且 `mcpPresentationSource === 'cloud' || toolTitle !== mcpToolName` 时用 `toolTitle`；否则 `ma(mcpToolName)`；没有 `mcpToolName` 时用字面量 `MCP tool`。
    - 组合：`server && tool ? \`${server} · ${tool}\` : server ?? tool`。
  - 会话传输对象在 `tool.execution_start/complete` 时把 `mcpServerName`、`mcpToolName`、`mcpServerSource` 复制到工具调用（`n9`，约偏移 3899800）。
- `useConversationTaskOpener-Bff7rtj7.js`
  - 通用工具行 `Az`（约偏移 360355）：`data-testid="generic-tool-call"`、`data-a11y-chat-announcement`、`data-disclosure-row-button`、`data-streaming`；标题 = `gw(n)`（参数 `title` 优先）`?? ahpDisplayName ?? iu(...)`；失败时使用危险色错误图标 `Ah`，否则 `QD` 图标组件。
  - 图标 `ZD` / `QD`（约偏移 52609 / 55464）：失败 → `Ah`（`text-danger`）；有 `mcpServerName` 或 MCP 工具名（`Jie`）时显示服务器图标 `Zie`（`mcpServerIcon`）；`computer-use`/`browser-use` 内置用专用图标；Office MCP 服务在 `QD` 内也走服务器图标；普通工具按工具名映射图标，默认 `ToolIcon`。`inbox_notes_list/ack`（takeoff）使用 `Wm`。
  - 展开明细 `jz`（约偏移 365000）：`Progress`（仅运行中且有进度文本时，`progressMessage?.trim() || ahpInvocationMessage?.trim()`）、`Arguments`（`rz`：标签 `Arguments`，JSON 或纯文本 `<pre>`）、`Output`（`Output` + 错误/输出，原始按钮文案 `Raw ${displayName} output`）；空态 `Running...` / `No error details` / `No output`。失败错误取 `error`，否则 `derivedDisplayResult ?? result`。
  - 进度文本来源 `ConversationLoadingRow-DKNSjd_p.js` 的 `st`（约偏移 17600）：仅 `status === 'running'` 时取 `progressMessage?.trim() || ahpInvocationMessage?.trim()`。
  - 错误前缀清理 `Dz`（约偏移 359764）：去除 `/^MCP server '[^']+':\s*/i` 与 `/^MCP request failed:\s*/i` 前缀后再 trim；无内容时回落 `No error details`。
  - 参数摘要 `Hj`（约偏移 209260）：优先 `query`、`title`、`body`，再 `canvasId`，否则首个字符串/数字/布尔参数，格式 `${key}: ${value}`。
  - MCP elicitation 对话框（同 chunk）：
    - 入口 `IX`（约偏移 635900）：`request.mode === 'url' || (request.url && !request.requestedSchema)` → URL 模式 `QX`；否则表单模式 `LX`；带 `dY(request)` 特殊设置流程时走仓库设置面板（本任务不复刻该专用面板）。
    - 外框 `ZT` = `pendingDecisionItem-lY1Pcc3C.js` 导出的 `PromptFrame`：`div`，`data-pending-decision-prompt-frame`，`data-testid` 由调用方传入 `elicitation-prompt`，类 `mb-3 max-h-[70vh]`。原版是会话底部待决决策区（非模态）内的卡片，不是 portal 模态框；`useConversationTaskOpener` 在会话尾部渲染 `FX -> IX -> LX/QX`。
    - 标题：`hE(source)`：`__copilot_agent__` → `Copilot`，其它非空字符串原样，空 → `Input requested`（表单）/ `Open this link?`（URL）；非空 → `${source} needs information` / `${source} wants you to visit`；有排队时 `${title} · ${n} more waiting`（`YX`）。
    - 表单 `LX`：`bE(requestedSchema, { allowFreeformByDefault: source === '__copilot_agent__' })` 解析；`useState` 默认值来自 `F`（`mcpElicitation` 导出 `c`）；提交时 `ce` 校验，无错误才 `le` 生成 payload 并 `accept`；Escape → `cancel`；按钮 `Cancel`（`data-testid="cancel-elicitation"`，`aria-label="Cancel, Escape"`）、`Decline`（`deny-elicitation`）、`Accept`（`accept-elicitation`，`aria-label="Accept, Enter"`，`type=submit`）；发送中/待发送显示斜体 `Response sent`。
    - 表单正文：消息区 `elicitation-message`（`max-h-[30vh]`），原文不渲染链接；若 `request.url` 存在显示 `Context URL`（合法 http(s) 时附 ` · ${hostname}`，否则 `Only http(s) context URLs are supported.`）；字段区 `elicitation-fields`（`form noValidate`）。
    - 单字段且为 enum 时使用内联选择列表：每个选项 `data-decision-item` 按钮（`data-dispatch-choice`、`data-selected`），序号 1..N 支持数字键选择并立即提交；`allowFreeform` 时最后一项为自由输入（`Or type your own answer…`，数字键 N+1 聚焦）；字段标签与消息相同（规范化空白后）时以内联标签复用消息文本。
    - 字段渲染 `BX`（约偏移 645367）：
      - `boolean`：普通复选框；`x-copilot-allow-unset` 时为下拉 `No answer` / `Yes` / `No`。
      - `enum`：下拉占位 `Select an option`，选项含 label/description；`allowFreeform` 时附加输入 `Or type your own answer…`（`aria-label="${label} custom answer"`）。
      - `multi_enum`：复选框组；`allowFreeform` 时附加 `Add another answer…` 输入与 `Add another answer` 按钮。
      - `string` + `format: date`：日期选择（占位 `Select a date`）；`date-time`：日期 + 时间（`<input type="time" step="1">`）+ `Time zone: ${zone}`（固定偏移显示 `UTC±HH:MM`，否则本地时区）。
      - 数字/整数：`type=number`，整数 `step=1`，带 `min`/`max`；email → `type=email`，uri → `type=url`。
      - 标签 `${label}${required ? ' *' : ''}`（内联 enum 不加星号）；说明 `text-body-small text-muted`，错误 `text-body-small text-danger`。
    - URL 模式 `QX`：标题见上；消息区 `elicitation-message`（`max-h-[40vh]`）；域信息卡 `Domain`（主机名或 `Unsafe URL`）、`Full URL`、非法时 `Only http(s) URLs can be opened.`、风险提示 `XX(url)`：含用户名/密码 → `This link goes to ${hostname} and may not be the site it looks like. The text before "@" is not part of the domain.`；主机名有 `xn--` 标签 → `${hostname} uses international characters and may not be the site it looks like.`；打开失败显示错误消息，缺省 `Failed to open the URL.`。按钮 `Cancel` / `Decline` / 主按钮 `Open and continue`（`data-testid="open-elicitation-url"`，非 http(s) 禁用，tooltip `Only http(s) URLs can be opened.`）。
    - 提交动作 `cY`/`dn`/`ec`：`answerAsFollowUp` 时改写为一条用户消息并带 `My response: ...`；普通路径调用会话决策存储的 `dn(sessionId, requestId, 'accept'|'decline'|'cancel', payload)`。本组件以 `onAccept/onDecline/onCancel` 回调替代存储调用。
- `mcpElicitation-DL28TcbS.js`（完整逻辑模块）：
  - schema 解析 `N`（导出 `p`）：`properties`、`required`、`x-copilot-field-order` 排序；字段属性 `title`→label（缺省用字段名）、`description`、`default`；引用解析 `k`/`re`/`A`/`ie`：`enum`/`enumNames`、`oneOf[].const`、`items.enum`、`items.anyOf[].const`、`x-openai-suggestions`（suggested → `allowFreeform = true`）；`x-copilot-allow-freeform`、`x-copilot-allow-unset`；约束 `minLength/maxLength/pattern/format`、`minimum/maximum`、`minItems/maxItems`、`items` 约束。
  - 默认值 `F`（导出 `c`）：boolean 默认取 `default`，否则非 `allowUnset` 时 `false`；multi_enum 默认数组映射为选项 id 或 `makeOther`；enum 匹配选项值或自由输入 other；其它 `String(default)` 或 `""`。
  - 自定义答案前缀 `__copilot_elicitation_other__:`（`p`/`f`/`d`）。
  - 校验 `ce`（导出 `m`）逐字错误文案：`Required.`、`Must be at least N characters.`、`Must be at most N characters.`、`Must match the requested pattern.`、`Enter a valid email address.`、`Enter a valid URL.`、`Enter a valid date.`、`Enter a valid date and time.`、`Enter a valid number.`、`Enter a whole number.`、`Must be at least N.`、`Must be at most N.`、`Select one of the options.`、`Select at least N.`、`Select at most N.`。
  - 载荷构造 `le`（导出 `r`）：跳过空的可选字段；boolean 仅布尔值；number/integer 转 `Number`；enum/multi_enum 还原为选项原值或自定义文本；字符串原样。
  - 日期/时间工具：UTC 日期类、`yyyy-mm-dd`、`YYYY-MM-DDTHH:mm:ss(.sss)?(Z|±HH:MM)`、时间 `HH:mm(:ss)?`、`date`/`date-time` 校验与组合。
- `mcpActions-JHeM3-7p.js`：MCP 服务器配置启停/重连等菜单动作，与工具卡片/elicitation 无直接 UI 关系。
- `McpAppCanvas-*.js` / `McpAppLaunchCanvas-*.js`：MCP App 画布（iframe 视图/启动），属于 MCP App 视图，不在本任务范围。

## 与原版的差异（有意为之）

1. 原版 elicitation 卡片内嵌在会话底部待决决策区（`PromptFrame`，`role="group"`），无遮罩、无 portal。本任务契约要求 `McpElicitationDialog` 为模态对话框，因此实现为 `createPortal(document.body)` + 遮罩 `bg-black/40` + `role="dialog"`/`aria-modal="true"` + 焦点移入/焦点陷阱/关闭恢复焦点 + `Escape` 取消 + 点击遮罩取消；内部标题、消息区、字段、按钮文案与 `data-testid` 保持原版。
2. 原版依赖会话 store（`dn(sessionId, requestId, decision, payload)`、草稿/自定义答案持久化、`followUpSendPending`/`deliveryAttempt` 重试状态）。本组件自包含，通过 `onAccept(payload)` / `onDecline()` / `onCancel()` / 可选 `pending` 暴露结果；`onAccept` 返回 Promise 时显示提交中状态，reject 时以 `role="alert"` 危险文本显示错误（原版错误由 store/发送路径处理）。
3. URL 模式打开动作：原版调用平台 `openExternal(url)` 后再 `accept`；本组件可选 `onOpenUrl(url)` 注入，缺省 `window.open(url, '_blank', 'noopener,noreferrer')`，成功后调用 `onAccept({ url })`（原版无 payload，本组件附带 URL 供调用方使用）。
4. 原版 `McpToolCard` 相关行为分散在 `Az`/`jz`/`QD`/`B7`/`st` 中；本组件合并为 `{ message, className }` 单卡片：MCP 工具名（`mcp__` / `mcp.`）或消息上的 `mcpServerName`/`mcpToolName` 字段识别 MCP；非 MCP 消息返回 `null`（由通用 `ToolCallRow` 渲染）。原版 takeoff 特化动作文案、连接器注册表显示名（`Sb`）、`ahpDisplayName` 与子代理/Office 画布卡片未复刻；Office 服务显示名映射已保留。
5. 原版进度文案有字形动画（`Gl`）；本组件用旋转 spinner + 静态进度文本（`progressMessage` / `ahpInvocationMessage`）。
6. 原版日期/日期时间选择使用自定义日历组件；本组件使用原生 `<input type="date">` / `<input type="time" step="1">`，时间 `T` 前缀、时区显示与校验文案保留；`fixedUtcOffset` 的往返换算未实现（固定偏移仅用于显示 `UTC±HH:MM`）。
7. 原版 MCP 图标使用服务器图标/连接器图标/Office 图标；本组件使用内联 MCP 插头图标，失败态为危险色错误图标。
8. 原版 `multi_enum` 自定义答案数量上限、枚举 `option` 描述下拉渲染简化为原生 `<select>` + 文本（描述在用下拉时不可见，但在内联列表和复选框中保留）。
