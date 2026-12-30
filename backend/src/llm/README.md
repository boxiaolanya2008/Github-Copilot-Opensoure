# backend/src/llm

Real LLM provider client and storage for the OpenAI-compatible and Anthropic APIs. No built-in keys, no canned responses.

- `client.ts`: `streamChat`, `fetchProviderModels`, `testProviderConnection`, `readSseStream`, `advanceToolArgumentText`. OpenAI uses `POST {baseUrl}/chat/completions` (`stream: true` SSE, `delta.content` / `delta.tool_calls`, JSON fallback when the server ignores streaming) and `GET {baseUrl}/models`. Anthropic uses `POST {baseUrl}/v1/messages` (SSE `content_block_delta` / `tool_use` / `input_json_delta`, JSON fallback) and `GET {baseUrl}/v1/models`. `anthropicUrl` does not duplicate `/v1` when `baseUrl` already ends with it. `StreamChatOptions.onToolCallDelta` receives each `function.arguments` / `input_json_delta.partial_json` fragment as `ToolCallStreamDelta` (`index`, `id`, `name`, `argumentsDelta`, `arguments`, optional `contentField` / `contentDelta` decoded from `content` / `new_string` / `new_str` / `file_text` / `text` / `old_string`); final `onToolCall` / `LlmToolCall` stays unchanged.
- `storage.ts`: provider records in SQLite `records` collection `model_providers`, `toModelProviderSummary` (masked API key), `resolveProviderForModel(db, 'providerId::model')`, `resolveActiveModelTarget(db)`, `getActiveModelId` / `setActiveModelId` backed by `kv['active_model']`.
- `index.ts`: barrel re-exporting both modules plus the shared domain types.

Consumers (`backend/src/commands/providers.ts`, `backend/src/commands/sessions.ts`) should rely on the `index.ts` barrel. `client.ts` has no SQLite dependency so it can be unit-tested with `vitest`; provider storage/command smoke tests run with `npx tsx backend/test/providers-smoke.ts`.
