# S103 子系统：Swarm 工具与 MCP 风格调用协议（S18）

调研记录：`docs/research/103-swarm-tools-mcp.md`。登记 slug：`swarm-tools-mcp`。

## 1. 所属文件

| 文件 | 职责 | 状态 |
|---|---|---|
| `shared/src/domain/swarm.ts` | `SWARM_TOOL_NAMES`、`SwarmToolName`、`SWARM_MAX_DEPTH`、`SWARM_COMMANDS`、`SWARM_EVENTS`、`SwarmAgentRecord` / `SwarmRecord` / `SwarmMessage`、`buildSwarmGraph` | 已在 master |
| `backend/src/engine/swarmTools.ts` | `createSwarmToolExecutor(managerLike)`、`executeSwarmTool`、`setSwarmToolHandler`、`invokeSwarmToolHandler`、`SWARM_TOOL_EXECUTOR`、`SwarmManagerLike`；`DEFAULT_WAIT_TIMEOUT_MS` / `MAX_WAIT_TIMEOUT_MS` / `WAIT_POLL_INTERVAL_MS` | 已在 master |
| `backend/src/engine/toolsFallback.ts` | `FALLBACK_TOOL_DEFINITIONS` 增加五个工具定义；`executeFallbackTool` 把五个工具名路由到 `executeSwarmTool`；`MAX_TOOL_OUTPUT_CHARS` | 已在 master |
| `backend/src/agent/tools.ts` | `TOOL_SPECS` / `TOOL_NAMES` / `TOOL_DEFINITIONS` / `ANTHROPIC_TOOL_DEFINITIONS` 增加五个工具（OpenAI 与 Anthropic 两种 schema） | 已在 master |
| `backend/src/engine/index.ts` | `normalizeToolResult` 把 `ToolResult` / `{ ok, output }` 统一归一化；工具循环 `MAX_TOOL_ROUNDS = 12` | 已在 master |
| `backend/src/engine/llmClient.ts` | OpenAI `body.tools[].function.{name,description,parameters}`、Anthropic `body.tools[].{name,description,input_schema}` 的线上映射 | 已在 master |
| `backend/src/commands/context.ts` | `readTools` 在未带 `tools` 时使用 `FALLBACK_TOOL_DEFINITIONS` 估算 `toolDefinitionsTokens` | 不在本轮修改 |
| `tests/s18-swarm-mcp-docs.test.ts` | 文档与常量名断言 | 本任务新增 |

## 2. 契约

- 工具名：`spawn_subagent`、`send_agent_message`、`list_agents`、`wait_agent`、`cancel_agent`（固定五项，内部工具名 snake_case，与内置工具一致）。
- `spawn_subagent`：`{ name, prompt, role?, model_id? }`，返回文本 `Spawned agent <name> (<agentId>) session=<sessionId>`，`metadata.agentId` / `metadata.sessionId`。
- `send_agent_message`：`{ agent_id, message }`，返回 `Sent message to agent <agentId>`；目标在运行时会排队。
- `list_agents`：`{}`，返回每行 `<name> (<id>) role=<role> status=<status> session=<sessionId> model=<modelId>`，空时 `No agents.`。
- `wait_agent`：`{ agent_id, timeout_ms? }`，终态返回 `status=...`，超时返回 `still running after <ms>ms` 且 `metadata.timedOut = true`；`timeout_ms` 被夹在 `0..MAX_WAIT_TIMEOUT_MS`。
- `cancel_agent`：`{ agent_id }`，返回 `Cancelled agent <agentId>`。
- 结果形状 `ToolResult { ok, content?, error?, metadata? }`；失败时 `ok:false` 且 `error` 为可读文本，不向模型抛异常。
- 与 MCP 对应：`tools/list` ↔ `TOOL_DEFINITIONS` / `ANTHROPIC_TOOL_DEFINITIONS` / `FALLBACK_TOOL_DEFINITIONS`；`inputSchema` ↔ `parameters` / `input_schema`；`tools/call` ↔ `executeTool` / `executeSwarmTool`；`CallToolResult` ↔ `ToolResult`（`ok:false` ↔ `isError:true`）。

## 3. 行为与安全边界

- 执行器对 `managerLike` 做鸭子类型依赖（`spawnAgent`、`sendMessage`、`listAgents`、`cancelAgent` / `abortAgent`、`getAgent`），未注入 manager 时返回 `Swarm tools are unavailable: no swarm manager is attached to this session.`。
- 参数校验失败返回 `ok:false`：`spawn_subagent requires a "name" argument.`、`spawn_subagent requires a "prompt" argument.`、`send_agent_message requires an "agent_id" argument.`、`send_agent_message requires a "message" argument.`、`wait_agent requires an "agent_id" argument.`、`cancel_agent requires an "agent_id" argument.`。
- `fromAgentId` 与 `swarmId` 由 `ToolContext.swarm` 注入，工具参数不接受调用方自填的来源 id。
- 上限常量：`SWARM_MAX_DEPTH = 4`（共享）、`DEFAULT_WAIT_TIMEOUT_MS = 60_000`、`MAX_WAIT_TIMEOUT_MS = 600_000`、`WAIT_POLL_INTERVAL_MS = 200`、`MAX_TOOL_ROUNDS = 12`（用尽后做一次无 tools 的最终汇总）、`MAX_TOOL_OUTPUT_CHARS = 20_000`。
- 未实现的上限（需后续 worker 补）：子代理数量上限（建议 `SWARM_MAX_AGENTS`）、消息大小上限（建议 `SWARM_MAX_MESSAGE_CHARS`）、按会话权限模式拦截 swarm 工具调用。

## 4. 验证

```bash
npx vitest run tests/s18-swarm-mcp-docs.test.ts
npx tsc --noEmit -p frontend/tsconfig.json
```

## 5. 未覆盖

- 未将 swarm 工具包成真正的 MCP Server（无 `tools/list` / `tools/call` 的 JSON-RPC 传输），只保证 schema 与结果形状对应。
- S01–S04 已合入 master（2027-01-01）；工具定义、执行器与 `SWARM_MAX_DEPTH` 以 master 代码为准。
