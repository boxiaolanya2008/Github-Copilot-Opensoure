# 62 上下文窗口用量（R6-11 原版核对）

用户反馈 #15：会话上下文用量无法查看。原版通过会话运行时的 `session.usage_info` / `session_context_info` 事件维护 `contextWindow`，在 Composer 底部 `UsageSummary` 中展示百分比、分段条形图与 `/context` 命令对话框；后端命令面需要提供按会话统计的用量数据，前端不把入口放在侧栏。

## 1. 原版依据

只读反编译目录：`github-app-no-soure/files/github-exe-extracted/assets`（字节偏移由 `grep -boF` 得到）。

| 文件 | 偏移 | 符号 / 字符串 | 说明 |
|---|---|---|---|
| `useWebSocketTransport-B_zITPWP.js` | 2189834 | `id:"context",command:"/context",label:"Show context usage",description:"Display the current session's context window usage information."` | 客户端命令 `/context`，`action:"deterministic"`，`keywords:["context","usage","tokens","window"]` |
| `composer-DIv7Hazy.js` | 47457–47553 | `case"context"` → `T("session.context.show",{sessionId:r})`；无会话时提示 `No active session` / `Context usage is available once you start a conversation.` | `/context` 客户端行为与缺失会话提示 |
| `useWebSocketTransport-B_zITPWP.js` | 3435109 | `case"session_context_info": X.getState().applySessionContextWindow(e.session_id, e.context_window)` | 顶层服务端事件，载荷 `{session_id, context_window}` |
| `useWebSocketTransport-B_zITPWP.js` | 3533095 | `applySessionContextWindow:(t,n)=>{...r.contextWindow={...r.contextWindow,...n}}` | 合并 `context_window` 到会话 |
| `useWebSocketTransport-B_zITPWP.js` | 3550187 | `case"session.usage_info"` | 会话事件，`data:{tokenLimit, currentTokens, systemTokens, conversationTokens, toolDefinitionsTokens, mcpToolsTokens, bufferTokens}`；`tokenLimit` 同时写入 `inputTokenLimit` |
| `composer-DIv7Hazy.js` | 156980 | `var Nh = [...]` | 分段条定义：`system`(System prompt) / `system-tools` / `mcp-tools` / `messages` / `free-space` / `buffer`；`free-space = max(limit - currentTokens - buffer - max(limit - inputTokenLimit, 0), 0)`，`buffer = bufferTokens + max(limit - inputTokenLimit, 0)` |
| `composer-DIv7Hazy.js` | 158056 | `function Fh(...)` | UsageSummary 属性：`tokenUsage, contextWindow, contextTokenLimit, aiCreditUsage, ...`；显示 `Context`、`% of context`、`(limit)` 与 token 总计 |
| `composer-DIv7Hazy.js` | 31017 / 31105 | `function Rl(...)` / `function zl(...)` | 由 `modelConfig` + `availableModels` 计算 context limit 与 `promptTokenLimit` / `outputTokenLimit` |
| `composer-DIv7Hazy.js` | 206910 / 30474 / 31683 | `function Sg(...)`, `max_context_window_tokens` | 模型能力上限 `capabilities.limits.max_context_window_tokens`，tokenPrices `maxPromptTokens` / `longContext.maxPromptTokens` |
| `useWebSocketTransport-B_zITPWP.js` | 639446 / 287927 | `function Sg(...)`, `HSe(e,t,n)` | `HSe` 判断 `.longContext.maxPromptTokens > maxPromptTokens` 时忽略默认 tier；模型上下文窗口来自 `capabilities.limits.max_context_window_tokens` |
| `useWebSocketTransport-B_zITPWP.js` | 3623776（周边） | `r2` / `i2` / `s2` / `GSn` | `tokenUsage` 形状：`totalInputTokens`, `totalOutputTokens`, `totalCachedTokens`, `totalCacheReadTokens`, `totalCacheWriteTokens`, `totalReasoningTokens`；兼容 snake_case 与 camelCase，`totalCachedTokens` 通常为 cacheRead + cacheWrite |
| `App-CadoFbyw.js` | 41679 周边 | `MV(e,t)`、`contextUsageLabel` | 诊断/上下文快照：`scope:"session"`, `context:{source:"observed_session_context", current_tokens, prompt_token_capacity}`；Composer 标签 `${format(currentTokens)} / ${format(contextTokenLimit)}` |

`Conversation-DTjFx5aJ.js`、`useConversationPaneController-B2rbSLZY.js`、`chatFacts-DSDVVmI0.js`、`sessionStatusModel-B2IFbxg5.js` 中未找到 context window / token usage 计算逻辑；它们只消费会话状态与 `compactionInProgress`。`/compact` 命令在 `useWebSocketTransport-B_zITPWP.js` 的会话命令表定义（`Compact conversation`，`send_message` + `host_command:{name:"compact", focus}`）。

## 2. 原版字段汇总

- 会话上下文窗口 `session.contextWindow`：`tokenLimit`, `inputTokenLimit`, `outputTokenLimit`, `currentTokens`, `systemTokens`, `conversationTokens`, `toolDefinitionsTokens`, `mcpToolsTokens`, `bufferTokens`。
- 模型能力：`capabilities.limits.max_context_window_tokens`、`max_prompt_tokens`、`max_output_tokens`；按 tier 选择 `billing.tokenPrices.longContext.maxPromptTokens`。
- 会话 token 用量 `session.tokenUsage`：`totalInputTokens` / `totalOutputTokens` / `totalCachedTokens` / `totalCacheReadTokens` / `totalCacheWriteTokens` / `totalReasoningTokens`（snake_case 兼容）。
- `/context` 为纯客户端命令，原版通过 `session.context.show` 打开当前会话的上下文详情；服务端数据来源为 `session.usage_info` 事件与 `session_context_info` 事件。

## 3. 重建实现决策

- 原版没有名为 `get_session_usage` 的 RPC 命令（`/context` 走本地会话 store）。重建后端新增命令面，主命令 `get_session_usage`，别名 `get_context_usage` / `session_context` / `session_usage`，按会话消息与已存储的 `session.contextWindow` / `tokenUsage` 统计，返回统一快照。
- 原版分段包含 system-tools / mcp-tools / buffer；本轮要求 breakdown 以 `system / tools / messages / files / free` 五类为主：
  - `tools` 合并工具定义（含 MCP 工具定义，原版 `toolDefinitionsTokens`）；
  - `files` 统计消息与请求附件（附件字节按 4 字符/token 估算）；
  - `buffer` 仅在预留 buffer 时输出到 `breakdown.buffer` 与 `bufferTokens`，并从 `free` 中扣除（对齐原版 free-space 公式）；
  - `free = max(limit - used - buffer, 0)`。
- 上下文窗口优先级：显式参数 `context_window` > 会话已观测 `contextWindow.tokenLimit/inputTokenLimit` > 会话 `contextWindow` 数值 > provider 配置（`context_window` / `contextWindow` / `max_context_window_tokens` / `limits.*`）> 模型名启发式 > 默认 `128000`。
- 模型名启发式：`gemini-1.5/2/3` 1,048,576；`gpt-4.1` 1,047,576；`gpt-4o`/`gpt-4-turbo`/`gpt-4.5` 128,000；`gpt-4-32k` 32,768；`gpt-4`/`gpt-3.5` 8,192；`claude` 200,000；`o1/o3/o4` 200,000；`deepseek/qwen/llama/mistral/mixtral/command-r` 128,000；其余 128,000。
- 压缩阈值默认 80%（`compactThreshold = round(limit * 80%)`），警告阈值默认 75%；`used >= limit` 为 `exceeded`，`>= compactThreshold` 为 `compact`，`>= warningThreshold` 为 `warning`，否则 `ok`。
- 没有模型用量事件落库时，用量单位为估算（`source:"estimated"`），字符/token = 4；若会话带有 `contextWindow` 观测值（原版 `session.usage_info` 写入的形状），直接使用观测值并标记 `source:"observed"`。

## 4. 文件清单

| 文件 | 说明 |
|---|---|
| `shared/src/domain/context.ts` | 命令/事件常量、类型、`computeContextUsage`、`resolveModelContextWindow`、token 估算、原版事件构造 |
| `backend/src/commands/context.ts` | `registerCommands` 自动加载，注册四个命令别名，从 SQLite 读取会话/消息/provider 并组装快照 |
| `backend/test/context-usage.test.ts` | 纯函数、阈值/状态、观测值、事件构造、命令别名与会话统计测试 |
| `docs/subsystems/62-context.md` | 子系统契约文档 |
| `docs/research/62-context.md` | 本文档 |
