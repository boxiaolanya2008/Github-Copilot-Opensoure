# 103 — Swarm 工具与 MCP 风格调用协议（调研）

任务：S18（worker `sw-mcp`）。范围：只新增 `docs/research/103-swarm-tools-mcp.md`、
`docs/subsystems/103-swarm-tools-mcp.md` 与 `tests/s18-swarm-mcp-docs.test.ts`，不改 `backend/`、`shared/`、
`frontend/` 源码。`backend/src/commands/context.ts` 不在本轮修改（原因见 §6）。

> 本文件描述的是 S01–S04 约定的 swarm 工具协议；上述分支已于 2027-01-01 合入 master（PR #574–#590）。
> 第 7 节逐条说明已落地与未落地的边界，不把尚未实现的限制写成已完成。

## 1. 参照对象：Claude Code 的 fleet / swarm 模式

| 特征 | Claude Code / 多代理编排中的表现 | 本实现的对应 |
|---|---|---|
| 多代理并行 | 一个主任务被拆成若干独立子任务，由子代理各自在独立上下文中执行 | `/swarm` 启动后主代理（root，depth 0，role `coordinator`）通过 `spawn_subagent` 派生子代理，每个子代理拥有独立 `sessionId` 与消息历史 |
| 主代理作为编排者 | 主代理不亲自做全部工作，而是规划、委派、汇总 | 主代理是唯一持有子代理控制工具的角色；子代理收到的任务来自 `prompt` 或 `send_agent_message` |
| MCP 工具用于与子代理通信 | 通过工具调用（而非共享内存）把指令投递给指定子代理，并取回状态 | `spawn_subagent` / `send_agent_message` / `list_agents` / `wait_agent` / `cancel_agent` 五个工具 |
| 用户可查看每个子代理会话 | 每个子代理有自己的对话记录，可单独打开 | 子代理运行在独立会话（`parentSessionId` + `swarmId` + `swarmAgentId`），前端 `SwarmPanel` 列出并可打开各自 chat |
| 关系图 | 用户能看到谁派生了谁、各自状态 | `buildSwarmGraph` 生成 `{ nodes, edges }`，前端 `SwarmGraph` 按 depth 分层渲染 |
| 斜杠触发 | `/fleet` 一类命令后跟任务文本 | `/swarm [数字] [--name 名称] 任务`（S06） |

原客户端侧已有同类入口：`shared/src/commands.ts` 的 `startFleet: 'start_fleet'` 与
`frontend/src/features/composer/slashCommands.ts` 的 `/fleet`（`Deploy Fleet`），本轮 `/swarm` 复用同一交互位置。

## 2. 工具清单与协议（工具名 / JSON 参数 / 返回文本）

五个工具名构成固定的 `SWARM_TOOL_NAMES`（`shared/src/domain/swarm.ts`、`backend/src/engine/swarmTools.ts`）：

```text
spawn_subagent      send_agent_message      list_agents      wait_agent      cancel_agent
```

参数使用 OpenAI / Anthropic 通用的 JSON Schema（`type: 'object'`、`properties`、`required`），snake_case 键名与
其余内置工具（`read_file`、`write_file`、`git_diff`）保持一致。

### 2.1 `spawn_subagent`

| 项 | 内容 |
|---|---|
| 用途 | 派生一个在独立会话中运行的新子代理，立即返回其 id 与会话 id，不阻塞主代理 |
| 参数 | `name`（必填，短名）、`prompt`（必填，任务说明）、`role`（可选，如 `researcher` / `implementer`）、`model_id`（可选，覆盖子代理模型） |
| 成功返回 | `Spawned agent <name> (<agentId>) session=<sessionId>`，`metadata: { agentId, sessionId }` |
| 失败返回 | `ok: false`，`error` 如 `spawn_subagent requires a "name" argument.` / `spawn_subagent requires a "prompt" argument.` |

```json
{ "name": "researcher", "role": "researcher", "prompt": "查清 auth 模块的调用方", "model_id": "p1::gpt-4o" }
```

### 2.2 `send_agent_message`

| 项 | 内容 |
|---|---|
| 用途 | 给已存在的子代理追加指令或追问；目标正在运行时进入该代理的队列，空闲时直接启动新一轮 |
| 参数 | `agent_id`（必填）、`message`（必填） |
| 成功返回 | `Sent message to agent <agentId>`，`metadata: { agentId }` |
| 失败返回 | `send_agent_message requires an "agent_id" argument.` / `send_agent_message requires a "message" argument.` |

```json
{ "agent_id": "agent_3f9c", "message": "先看 tests/ 下覆盖，再改实现" }
```

`fromAgentId` 取自当前工具调用上下文（主代理为 `null`，子代理为自身 id），调用方无需也无法伪造来源。

### 2.3 `list_agents`

| 项 | 内容 |
|---|---|
| 用途 | 查看当前 swarm 下全部子代理：名字、id、role、status、session、model |
| 参数 | 无（`{}`） |
| 返回文本 | 每行一个代理：`<name> (<id>) role=<role> status=<status> session=<sessionId> model=<modelId>`；空时 `No agents.` |
| metadata | `{ count }` |

### 2.4 `wait_agent`

| 项 | 内容 |
|---|---|
| 用途 | 阻塞等待某个子代理进入终态（`done` / `error` / `aborted`），用于主代理收集结果后再继续 |
| 参数 | `agent_id`（必填）、`timeout_ms`（可选，默认 `DEFAULT_WAIT_TIMEOUT_MS` = 60000，上限 `MAX_WAIT_TIMEOUT_MS` = 600000） |
| 成功返回 | `Agent <name> (<id>) status=<status> session=<sessionId>`，`metadata: { agentId, status }` |
| 超时返回 | `ok: true`，文本 `Agent <name> (<id>) still running after <timeout>ms (status=<status>)`，`metadata: { agentId, status, timedOut: true }` |
| 失败返回 | 未知代理 `Unknown agent: <id>`；上下文中止 `wait_agent was aborted.` |

轮询间隔 `WAIT_POLL_INTERVAL_MS` = 200ms，受 `context.signal` 中断。

### 2.5 `cancel_agent`

| 项 | 内容 |
|---|---|
| 用途 | 中止运行中的子代理（编排器释放资源或结果作废时使用） |
| 参数 | `agent_id`（必填） |
| 成功返回 | `Cancelled agent <agentId>`，`metadata: { agentId }` |
| 失败返回 | `cancel_agent requires an "agent_id" argument.` / 管理端不支持时 `Swarm manager does not support cancelling agents.` |

## 3. 与 MCP `tools/list` / `tools/call` 形态的对应

本实现不引入 MCP 传输层（stdio / HTTP），工具以进程内函数暴露，但形状与 MCP 一一对应，后续若包成 MCP Server 无需改语义。

| MCP 概念 | MCP 原形 | 本实现落点 |
|---|---|---|
| `tools/list` | `{ tools: [{ name, description, inputSchema }] }` | `TOOL_DEFINITIONS`（`backend/src/agent/tools.ts`，OpenAI `{ type:'function', function:{ name, description, parameters } }[]`）、`ANTHROPIC_TOOL_DEFINITIONS` / `toAnthropicTools()`（`{ name, description, input_schema }[]`）、`FALLBACK_TOOL_DEFINITIONS`（`backend/src/engine/toolsFallback.ts`，`LlmToolDefinition`） |
| `inputSchema` | JSON Schema 对象 | `parameters`（`JsonSchema`：`type:'object'`、`properties`、`required`、`additionalProperties:false`）；Anthropic 侧字段名 `input_schema` |
| `tools/call` | `{ name, arguments }` | `executeTool(name, args, context)`（`backend/src/agent/tools.ts`）与 `executeSwarmTool(name, args, context)` / `createSwarmToolExecutor(manager).execute`（`backend/src/engine/swarmTools.ts`）；引擎兜底 `executeFallbackTool` 也分发这五个名字 |
| `CallToolResult` | `{ content: [{ type:'text', text }], isError? }` | `ToolResult { ok, content?, error?, metadata? }`；`ok:false` 对应 `isError:true`，`error` 文本对应失败 text block，`metadata` 对应 `structuredContent` |
| 服务端推送进度 | notifications / progress token | 经 `session_event` / `SWARM_EVENTS`（`swarm_updated`、`swarm_agent_event`、`swarm_message`）广播给前端 |
| 工具发现范围 | 每个 server 的工具表 | 主代理与子代理的每轮请求都带上 `tools`；引擎 `MAX_TOOL_ROUNDS = 12` 轮内可连续调用 |

OpenAI 兼容线的线上形状（`backend/src/engine/llmClient.ts` 约 478 行）：

```json
{ "type": "function", "function": { "name": "spawn_subagent", "description": "...", "parameters": { "type": "object", "properties": {}, "required": [] } } }
```

Anthropic 线（同一文件约 707 行）：

```json
{ "name": "spawn_subagent", "description": "...", "input_schema": { "type": "object", "properties": {}, "required": [] } }
```

工具结果归一化：`normalizeToolResult`（`backend/src/engine/index.ts`）把 `{ ok, content, error, metadata }` 与
`{ ok, output }` 两种返回统一成 `ToolResult`，`ok:false` 时把 `error` 文本回传给模型。

## 4. 权限与安全边界

| 边界 | 常量 / 机制 | 状态 |
|---|---|---|
| 递归深度上限 | `SWARM_MAX_DEPTH = 4`（`shared/src/domain/swarm.ts`）；`normalizeSwarmAgent` 把 `depth` 夹在 `0..SWARM_MAX_DEPTH` | 常量与归一化已定义；`SwarmManager.spawnAgent` 目前按父节点 `depth + 1` 写入，尚未在超限时拒绝 |
| 单次等待上限 | `MAX_WAIT_TIMEOUT_MS = 600_000`、`DEFAULT_WAIT_TIMEOUT_MS = 60_000`、`WAIT_POLL_INTERVAL_MS = 200`（`backend/src/engine/swarmTools.ts`） | 已生效，`timeout_ms` 被 `Math.min(Math.max(x, 0), MAX_WAIT_TIMEOUT_MS)` 夹取 |
| 工具输出上限 | `MAX_TOOL_OUTPUT_CHARS = 20_000`（`toolsFallback.ts` / `tools.ts`） | 已生效 |
| 单轮工具调用轮数 | `MAX_TOOL_ROUNDS = 12`（`backend/src/engine/index.ts`） | 已生效；用完 12 轮后引擎追加一次不带 `tools` 的最终汇总调用，避免死循环同时不再因轮次耗尽直接报错 |
| 子代理数量上限 | 建议常量 `SWARM_MAX_AGENTS`（含 root，默认 16） | **未实现**：S02 的 `SwarmManager.spawnAgent` 未计数拒绝，`SwarmStartParams.maxAgents` 字段仅声明未使用 |
| 消息大小上限 | 建议常量 `SWARM_MAX_MESSAGE_CHARS`（如 20000） | **未实现**：`sendMessage` 只做非空校验；仅 `lastMessage` 落库时被 `slice(0, 500)` 截断 |
| 会话权限控制 | 所有工具与内置工具走同一 `executeTool` / `ToolContext` 路径；是否允许调用应由会话权限模式（`manual` / `assisted` / `allow-all`）决定 | **未实现**：当前引擎不按会话权限拦截任何工具调用，swarm 工具也没有单独的门控 |
| 绝对路径与工作区隔离 | 文件类工具受 `resolveInsideWorkspace` 约束 | 已生效；swarm 工具不直接读写文件，子代理经各自 `sessionId` 继承父会话的 `workspaceId` |

安全边界的设计原则：子代理不能越权授予自己权限，所有子代理都继承派生时父会话的工作区与模型配置；
`send_agent_message` / `cancel_agent` / `list_agents` / `wait_agent` 的目标必须属于同一 swarm（`agent.swarmId !== swarmId` 时返回 `Agent not found`）；
工具参数一律做类型与存在性校验，错误以 `ok:false` 文本返回而不是抛出到模型。

## 5. 能力对不上的地方（如实记录）

- 没有 MCP 资源与提示模板（resources / prompts）的对应物，只有工具。
- 没有跨进程的 MCP Server 注册与鉴权；`extension_mcp_servers` 里配置的是外部 MCP Server，与 swarm 工具是两套东西，未打通。
- `wait_agent` 采用 200ms 轮询而非事件订阅，`timeout_ms` 为 0 时立即返回当前状态（供测试与短轮询使用）。
- 子代理的 `model_id` 仅写入 agent 记录并传给 `engine.startRun`，未做该模型是否存在的预校验。

## 6. 上下文工具计数（`backend/src/commands/context.ts`）

`readTools(params)` 在请求未显式携带 `tools` 时返回 `FALLBACK_TOOL_DEFINITIONS`，`computeContextUsage` 以
`estimateToolTokens` 逐条估算并计入 `breakdown.tools` → `toolDefinitionsTokens`。S04 会把五个 swarm 工具加入
`FALLBACK_TOOL_DEFINITIONS`，因此 UI 的工具计数在合并后自动包含它们，无需在 `context.ts` 重复声明；重复声明
反而会在 S04 合并后造成同一条工具被计两次。本轮不改 `context.ts`。

## 7. 落地状态与验证

| 产物 | 位置 | 状态 |
|---|---|---|
| 工具名常量 `SWARM_TOOL_NAMES` | `shared/src/domain/swarm.ts`（S01）、`backend/src/engine/swarmTools.ts`（S04） | 已在 master |
| 执行器 `createSwarmToolExecutor` / `executeSwarmTool` / `setSwarmToolHandler` | `backend/src/engine/swarmTools.ts` | 已在 master |
| 工具定义 | `backend/src/engine/toolsFallback.ts`、`backend/src/agent/tools.ts` | 已在 master |
| 深度上限 `SWARM_MAX_DEPTH` | `shared/src/domain/swarm.ts` | 已在 master（常量与归一化；超限拒绝未实现） |
| 等待上限 `DEFAULT_WAIT_TIMEOUT_MS` / `MAX_WAIT_TIMEOUT_MS` | `backend/src/engine/swarmTools.ts` | 已在 master |
| 引擎轮数上限 `MAX_TOOL_ROUNDS`、输出上限 `MAX_TOOL_OUTPUT_CHARS` | `backend/src/engine/index.ts`、`backend/src/engine/toolsFallback.ts` | 已在 master |

```bash
npx vitest run tests/s18-swarm-mcp-docs.test.ts
npx tsc --noEmit -p frontend/tsconfig.json
```
