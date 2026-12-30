# 62 上下文窗口用量

会话上下文窗口用量计算（tokens、剩余空间、百分比、分段 breakdown、compact 阈值）与后端命令面。前端在 Composer 底部或 `/context` 对话框消费，不放到侧栏。

## 文件

| 文件 | 说明 |
|---|---|
| `shared/src/domain/context.ts` | 命令/事件常量、快照与输入类型、纯函数 `computeContextUsage` / `resolveModelContextWindow` / `estimateTokens` / `estimateAttachmentTokens`、原版事件构造 `toSessionUsageInfoData` / `toSessionUsageInfoEvent` / `toSessionContextInfoEvent` |
| `backend/src/commands/context.ts` | `registerCommands(registry, deps)`，按 `backend/src/index.ts` 文件名顺序自动加载 |
| `backend/test/context-usage.test.ts` | 单元测试与命令测试 |
| `docs/research/62-context.md` | 原版 bundle 字段依据与实现决策 |

## 命令协议

所有别名注册到同一处理器，请求参数与响应相同（由 `server.ts` 包装为 `{ request_id, data }`）：

- `get_session_usage`（主命令）
- `get_context_usage`
- `session_context`
- `session_usage`

请求参数（全部可选）：

| 参数 | 类型 | 说明 |
|---|---|---|
| `session_id` | string | 会话 id；也接受 `sessionId` / `chat_id` / `chatId` / `id`。省略时返回空会话（按当前模型估算） |
| `model` / `model_id` | string | 覆盖模型；否则会话 `modelId` → 活跃模型 → 默认模型 |
| `context_window` | number | 显式覆盖上下文窗口上限 |
| `system_prompt` | string | 覆盖系统提示词估算 |
| `tools` | array | 工具定义（对象或字符串）；省略时使用内置 `FALLBACK_TOOL_DEFINITIONS` |
| `attachments` | array | 请求级附件，计入 `breakdown.files` |
| `observed` / `usage_info` | object | 原版 `session.usage_info` 形状的观测值（`tokenLimit`、`currentTokens`、`systemTokens`、`conversationTokens`、`toolDefinitionsTokens`、`bufferTokens` 等） |
| `buffer_tokens` | number | 预留 buffer，从 `free` 扣除 |
| `compact_threshold_percentage` / `compact_threshold` | number | 压缩阈值百分比；`<=1` 视为比例（0.8 = 80%） |

响应 `ContextUsageSnapshot`：

```ts
interface ContextUsageSnapshot {
  version: 1;
  session_id: string | null;
  model: string | null;
  contextWindow: number;        // 生效上限（别名 inputTokenLimit / limit）
  limit: number;
  inputTokenLimit: number;
  used: number;                 // 已用 tokens（别名 currentTokens）
  currentTokens: number;
  remaining: number;            // max(limit - used, 0)
  percentage: number;           // 0–100，两位小数
  compactThreshold: number;     // tokens，默认 80% of limit
  compactThresholdPercentage: number;
  warningThreshold: number;     // tokens，默认 75% of limit
  status: 'ok' | 'warning' | 'compact' | 'exceeded';
  shouldCompact: boolean;
  breakdown: { system: number; tools: number; messages: number; files: number; free: number; buffer?: number };
  bufferTokens?: number;
  tokenUsage: null | {
    totalInputTokens: number;
    totalOutputTokens: number;
    totalCachedTokens: number;
    totalCacheReadTokens?: number;
    totalCacheWriteTokens?: number;
    totalReasoningTokens: number;
  };
  source: 'observed' | 'estimated';
  updatedAt: string;
}
```

## 计算规则

- 窗口上限解析顺序：`params.context_window` → 会话 `contextWindow.tokenLimit/inputTokenLimit` → 会话 `contextWindow` 数值 → provider 配置 `context_window` / `contextWindow` / `max_context_window_tokens` / `limits.*` → 模型名启发式 → `128000`。
- 模型名启发式：`gemini-1.5/2/3` 1,048,576；`gpt-4.1` 1,047,576；`gpt-4o` / `gpt-4-turbo` / `gpt-4.5` 128,000；`gpt-4-32k` 32,768；`gpt-4` / `gpt-3.5` 8,192；`claude` 200,000；`o1/o3/o4` 200,000；`deepseek` / `qwen` / `llama` / `mistral` / `mixtral` / `command-r` 128,000；其余 128,000。
- 估算：4 字符 = 1 token；每条消息额外 4 token 开销，工具结果额外 8 token；工具消息的 `content` 与 `arguments` 只计一次；附件按 `size` / `bytes` / `byteLength` 或文本内容估算。
- 消息来源：`messages` 与 `session_messages` 两个 collection 中 `sessionId`/`session_id` 匹配的记录，按 id 去重、按 `createdAt` 排序。
- 观测值优先：会话 `contextWindow`（原版 `session.usage_info` / `session_context_info` 写入形状）或请求 `observed` 给出 `currentTokens` / 分类 tokens 时使用观测值并标记 `source:"observed"`；`currentTokens` 大于分类和时差额归入 `messages`。
- 阈值：默认警告 75%、压缩 80%；`used >= limit` → `exceeded`，`>= compactThreshold` → `compact`，`>= warningThreshold` → `warning`，否则 `ok`。`shouldCompact = used >= compactThreshold`。

## 前端约定

- 推荐调用 `get_session_usage`（或别名）传 `{ session_id }`，读取 `used/currentTokens`、`limit/contextWindow/inputTokenLimit`、`percentage`、`breakdown`、`status`、`shouldCompact`、`compactThreshold`。
- `breakdown` 五类对应分段条：`system`（System prompt）、`tools`（工具定义，原版 System tools + MCP tools）、`messages`（Messages）、`files`（附件）、`free`（Free space）；存在 `buffer` 时单独展示。
- 前端 `ConversationUsage`（`frontend/src/features/conversation/UsageSummary.tsx`）字段可直接映射：`contextTokens ← used`、`contextLimit/contextWindow ← limit`、`systemTokens ← breakdown.system`、`toolDefinitionsTokens ← breakdown.tools`、`conversationTokens ← breakdown.messages`、`bufferTokens ← breakdown.buffer`、`inputTokenLimit ← inputTokenLimit`、`percentage ← percentage`、`inputTokens ← tokenUsage.totalInputTokens`、`outputTokens ← tokenUsage.totalOutputTokens`、`cachedTokens ← tokenUsage.totalCachedTokens`、`reasoningTokens ← tokenUsage.totalReasoningTokens`。
- 事件形状与 `shared/src/domain/context.ts` 对齐：`session.usage_info`（`data:{tokenLimit, currentTokens, systemTokens, conversationTokens, toolDefinitionsTokens, bufferTokens?}`）与 `session_context_info`（`{session_id, context_window:{tokenLimit, inputTokenLimit, currentTokens, ...}}`），可用 `toSessionUsageInfoEvent` / `toSessionContextInfoEvent` 构造。

## 存储

不新增 collection / KV。读取 `sessions`、`messages`、`session_messages`、`model_providers` 与 KV `active_model`。

## 验证

- `npx tsc --noEmit -p shared/tsconfig.json && npx tsc --noEmit -p backend/tsconfig.json`
- `npx vitest run backend/test/context-usage.test.ts`
