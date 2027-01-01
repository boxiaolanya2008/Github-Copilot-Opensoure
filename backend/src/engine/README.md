# backend/src/engine

In-process agent run engine for the Copilot desktop reconstruction. It drives real LLM streaming
(OpenAI-compatible and Anthropic) and executes workspace-confined tool calls, broadcasting
`session_event` frames and persisting messages in SQLite.

- [index.ts](index.ts) exports `createAgentEngine({ db, broadcast, onRunStateChange? })`, the `AgentEngine`
  contract (`startRun` / `cancelRun` / `isRunning` / `listModels` / `updatePlan` / `setTodos` / `dispose`),
  `AgentEngineError`, and the stored-message/event types. `startRun` is synchronous and runs the multi-round tool
  loop (max 12 rounds) asynchronously; `cancelRun` aborts the upstream fetch with an `AbortController` and persists
  partial text as `interrupted`.
- [sessionEvents.ts](sessionEvents.ts) holds the pure `session_event` envelope builders (reasoning, tool lifecycle,
  plan/todos, model change, usage, turn end/abort, error, idle).
- [llmClient.ts](llmClient.ts) reads provider records from `records` collection `model_providers`
  (`{ id, name, kind: 'openai' | 'anthropic', baseUrl, apiKey, models, enabled }` per RUNTIME-SPEC §3), resolves
  `providerId::model` (active model from `kv['active_model']`, else first available), and implements SSE streaming:
  OpenAI-compatible `POST {baseUrl}/chat/completions` (delta content, reasoning content, `tool_calls`, `usage`) and
  Anthropic `POST {baseUrl}/v1/messages` (`text_delta`, `thinking_delta`, `input_json_delta`, `tool_use`, usage).
  `StreamChatOptions.onToolCallDelta` fires for every tool argument fragment (`ToolCallStreamDelta`, with
  `contentField` / `contentDelta` for `content` / `new_string` / `new_str` / `file_text` / `text` / `old_string`).
  `StreamChatOptions.sessionId` (set to `run.sessionId`) is forwarded as the `x-opencode-session: ses_<sessionId>`
  header when the provider base URL is `opencode.ai` (OpenCode Go rejects requests without it); other hosts are unchanged.
  When `backend/src/llm/index.ts` exports `resolveProviderForModel`, it is preferred via dynamic import; streaming
  stays in this module so the engine owns abort and round handling.
- [toolsFallback.ts](toolsFallback.ts) is the minimal workspace-confined fallback tool executor (`read_file`,
  `write_file`, `list_dir`, `search_files`, `run_command`, `git_status`, `git_diff`). The engine dynamically
  imports `backend/src/agent/tools.ts` (`TOOL_DEFINITIONS`, `executeTool(name, args, ctx)`) and falls back to
  this module only when that import fails.
- Messages are upserted into `records` collection `messages`; events are broadcast as
  `{ type: 'session_event', session_id, event }` where `event.type` is the shared alias (`user_message`,
  `message_delta`, `message_completed`, `reasoning_delta`, `reasoning`, `tool_call`, `tool_call_delta`, `tool_update`,
  `tool_result`, `plan_update`, `todos_update`, `model_change`, `usage`, `status`, `error`) and `event.source_type` keeps
  the original dot name (`assistant.reasoning_delta`, `assistant.tool_call_delta`, `tool.execution_update`, ...). Delta
  events carry `ephemeral: true`. `tool_call_delta` (`assistant.tool_call_delta`) is broadcast while tool arguments are
  streaming, before `tool.execution_start` (details: `docs/subsystems/74-streaming-tool-args.md`).
  Model-call failures emit `session.error` with `errorType: 'model_call'`, `code`, `message`, `retryable`. Full
  contract: `docs/subsystems/54-conv-events.md` and `docs/subsystems/31-agent-engine.md`.

Run typecheck with `npx tsc --noEmit -p backend`.
