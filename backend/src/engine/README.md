# backend/src/engine

In-process agent run engine for the Copilot desktop reconstruction. It drives real LLM streaming
(OpenAI-compatible and Anthropic) and executes workspace-confined tool calls, broadcasting
`session_event` frames and persisting messages in SQLite.

- [index.ts](index.ts) exports `createAgentEngine({ db, broadcast, onRunStateChange? })`, the `AgentEngine`
  contract (`startRun` / `cancelRun` / `isRunning` / `listModels` / `dispose`), `AgentEngineError`, and the
  stored-message/event types. `startRun` is synchronous and runs the multi-round tool loop (max 12 rounds)
  asynchronously; `cancelRun` aborts the upstream fetch with an `AbortController` and persists partial text as
  `interrupted`.
- [llmClient.ts](llmClient.ts) reads provider records from `records` collection `model_providers`
  (`{ id, name, kind: 'openai' | 'anthropic', baseUrl, apiKey, models, enabled }` per RUNTIME-SPEC §3), resolves
  `providerId::model` (active model from `kv['active_model']`, else first available), and implements SSE streaming:
  OpenAI-compatible `POST {baseUrl}/chat/completions` (delta content + `tool_calls`) and Anthropic
  `POST {baseUrl}/v1/messages` (`text_delta`, `input_json_delta`, `tool_use`). When `backend/src/llm/index.ts`
  exports `resolveProviderForModel`, it is preferred via dynamic import; streaming stays in this module
  so the engine owns abort and round handling.
- [toolsFallback.ts](toolsFallback.ts) is the minimal workspace-confined fallback tool executor (`read_file`,
  `write_file`, `list_dir`, `search_files`, `run_command`, `git_status`, `git_diff`). The engine dynamically
  imports `backend/src/agent/tools.ts` (`TOOL_DEFINITIONS`, `executeTool(name, args, ctx)`) and falls back to
  this module only when that import fails.
- Messages are upserted into `records` collection `messages`; events are broadcast as
  `{ type: 'session_event', session_id, event }` where `event.type` is the RUNTIME-SPEC name
  (`user_message`, `message_delta`, `message_completed`, `tool_call`, `tool_result`, `status`, `error`),
  `event.source_type` keeps the original dot name (`assistant.message_delta`, ...), and delta events carry
  `ephemeral: true`. Model-call failures emit `session.error` with `errorType: 'model_call'`. Full contract is
  documented in `docs/subsystems/31-agent-engine.md`.

Run typecheck with `npx tsc --noEmit -p backend`.
