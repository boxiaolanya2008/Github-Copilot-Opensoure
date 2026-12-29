# Subsystem 41 — LLM Providers & API Keys (feat-07)

Real OpenAI-compatible and Anthropic clients, provider storage in SQLite, provider RPC commands and the Model providers settings UI. No built-in API keys and no mock/seed providers. Bundle comparison and remaining gaps: [../research/41-llm-providers.md](../research/41-llm-providers.md).

## Files

| Path | Role |
|---|---|
| `shared/src/domain/llm.ts` | Types, `MODEL_PROVIDER_COMMANDS`, `MODEL_PROVIDER_EVENTS`, `MODEL_ID_SEPARATOR` (`::`), `encodeModelId` / `parseModelId`, `DEFAULT_PROVIDER_BASE_URLS`, `LLM_PROVIDER_LABELS` (`OpenAI` / `Anthropic`), `LLM_PROVIDER_DESCRIPTIONS`, `NO_MODEL_PROVIDER_MESSAGE`, `LlmRequestError`, chat/tool/stream message types, `maskApiKey`, `parseModelListInput` |
| `backend/src/llm/client.ts` | `streamChat`, `fetchProviderModels`, `testProviderConnection`, `readSseStream` (OpenAI-compatible + Anthropic, SSE and JSON fallback) |
| `backend/src/llm/storage.ts` | Provider records (`records` collection `model_providers`), summaries with masked key, `resolveProviderForModel` (empty/omitted id resolves the active/Auto target), `resolveActiveModelTarget`, active model in `kv['active_model']` |
| `backend/src/llm/index.ts` | Barrel for the two modules above |
| `backend/src/commands/providers.ts` | Registers provider commands with `registry.has` guards |
| `frontend/src/features/modelProviders/index.tsx` | `ModelProvidersSettings`, `ModelProvidersSettingsPanel` |
| `backend/test/llm-client.test.ts` | Vitest suite with local fake HTTP SSE servers |
| `backend/test/providers-smoke.ts` | tsx smoke script for provider storage and commands |

## Storage

`records` collection `model_providers`, one JSON document per provider:

```ts
{ id, name, kind: 'openai' | 'anthropic', baseUrl, apiKey, models: string[], enabled, createdAt, updatedAt }
```

`kv['active_model']` stores the selected model id (`providerId::model`) or `null` for Auto. `apiKey` is only returned to the backend; list/upsert responses expose `hasApiKey` and `apiKeyMasked` only. On `upsert_model_provider`, omitting `apiKey` (or passing an empty string) keeps the stored key; `clearApiKey: true` clears it.

## Commands (flat WS envelope, snake_case)

All responses include the REST-style fields below; requests with `request_id` also receive the corresponding legacy server event (`model_providers_list`, `models_list`, `session_models_list`, `provider_models_list`, `provider_test_result`, `provider_catalog_result`).

| Command | Params | Result |
|---|---|---|
| `list_model_providers` | — | `{ providers: ModelProviderSummary[] }` |
| `upsert_model_provider` | `{ id?, name?, kind?, baseUrl?\|base_url?, apiKey?\|api_key?, models?, enabled?, clearApiKey? }` or nested `provider` | `{ provider: ModelProviderSummary }`; broadcasts `model_provider_upserted` |
| `delete_model_provider` | `{ id }` (also `provider_id`) | `{ deleted: true, provider_id }`; clears active model if it pointed at this provider; broadcasts `model_provider_deleted` |
| `test_model_provider` | `{ id }` | `{ provider_id, ok, status: 'ok'\|'error', message, latency_ms, models? }` (real `GET /models`) |
| `list_provider_models` | `{ id? , kind?, baseUrl?, apiKey? }` | `{ provider_id, models: string[], source: 'remote'\|'saved', error? }`; on network error falls back to saved models when the provider exists, otherwise throws `llm_request_failed`. Overrides allow fetching for an unsaved form. |
| `list_models` | — | `{ models: LlmModelInfo[], copilot_models_unavailable: false, auto_tiers: null, provider_models_incomplete: false }` |
| `list_session_models` | `{ session_id? }` | `{ session_id, models, quota_snapshots: [], auto_tiers: null, auto_tiers_error: null, copilot_models_unavailable: false }` |
| `list_provider_catalog` | `{ provider_id? }` | `{ models, provider_id }` |
| `set_active_model` | `{ modelId \| model_id }` (`null`/`''`/`'auto'` = Auto) | `{ modelId, auto }`; validates provider/model; broadcasts `active_model_changed` |
| `get_active_model` | — | `{ modelId, auto }` |

`LlmModelInfo = { id: 'providerId::model', model, providerId, providerName, kind, displayName }`. Only enabled providers contribute to `list_models` / `list_session_models` / `list_provider_catalog`.

## streamChat contract (for chat / agent workers)

```ts
streamChat({ provider, model, messages, tools?, signal?, maxTokens?, temperature?, onDelta?, onToolCall?, onDone?, onError? })
```

- `provider`: `{ id, name, kind, baseUrl, apiKey }`; `messages`: `LlmChatMessage[]` (`system | user | assistant | tool`, with `toolCalls` on assistant and `toolCallId` on tool); `tools`: `LlmToolDefinition[]` (`name, description?, parameters?` JSON schema).
- Resolves with `LlmStreamResult { text, toolCalls: [{ id, name, arguments }], finishReason, usage?: { inputTokens?, outputTokens? } }` and invokes `onDone(result)`. `arguments` is the raw JSON string (defaults to `'{}'`).
- Rejects with `LlmRequestError` (has `code`, optional `status`) and invokes `onError(error)` on failure. HTTP errors are formatted like `OpenAI chat request failed (401): <provider message>`.
- Aborting via `signal` rejects with `code: 'llm_aborted'` and does not call `onError`.
- OpenAI: `POST {baseUrl}/chat/completions`, `Authorization: Bearer <key>` when key present, SSE `delta.content` / `delta.tool_calls` fragments merged by `index`, `[DONE]`, usage from `usage` chunk. Anthropic: `POST {baseUrl}/v1/messages`, `x-api-key` + `anthropic-version: 2023-06-01`, system messages hoisted to `system`, `tool` messages converted to `tool_result` blocks, SSE `content_block_start` / `text_delta` / `input_json_delta` / `content_block_stop` / `message_delta`.
- `resolveActiveModelTarget(db)` returns `{ provider, model, modelId }` for the active model or Auto fallback; `null` when no enabled provider has a model. Use `NO_MODEL_PROVIDER_MESSAGE` (`No model provider configured. Add an API key in Settings → Model providers.`) when null.

## Frontend

`frontend/src/features/modelProviders/index.tsx` exports `ModelProvidersSettings` (wrapped in `SettingsSection`s `model-providers-providers` / `model-providers-models`) and `ModelProvidersSettingsPanel` (unwrapped). It lists providers, edits/creates them with display name, kind (`OpenAI` / `Anthropic`), base URL, password API key input, models textarea, Refresh catalog (`list_provider_models`), Add provider / Save changes, Test connection (`Connected` / `Failed`), enable/disable, Delete with an inline Cancel / Remove confirmation, and selects the active model (Auto or specific model). Errors and successes render via `InlineBanner`.

Copy aligned with bundle `ModelProvidersSettingsView-DLdCJG2h.js`: `Loading model providers`, `Access models from other providers with your own API keys. Keys stay private and go straight to the provider.`, `Display name`, `Base URL` hints (`Include the OpenAI-compatible root, e.g. "https://api.openai.com/v1" or "https://api.together.xyz/v1".` / `Anthropic API root, e.g. "https://api.anthropic.com".`), `Refresh catalog` / `Refreshing…`, `Sync from the endpoint or add one by ID.`, `Saving provider. Please wait.`, `Save changes`, `Add provider`, `Model provider added.`, `Testing…`, `Connected`, `Failed`, `No models configured`, `None`, `Enter a display name.`, `Enter a base URL.`, `Enter a valid URL starting with http:// or https://.`. API key storage hints explicitly say local SQLite (the bundle claims OS keychain; our storage is `records`).

## Integration note

`backend/src/commands/core.ts` previously registered the same model commands with a fake `BUILTIN_MODELS` catalog and `core:model_providers` kv seed, shadowing `providers.ts` because command modules load alphabetically. With coordinator approval (#710), the old provider/model registrations and fake catalog were removed from `core.ts`, which now only registers `ping`, `version` and `get_server_info`. `providers.ts` with its `registry.has` guards is the single owner of the model command surface.

## Verification

- `npx tsc --noEmit -p shared`, `-p backend`, `-p frontend`: no errors in subsystem files.
- `npx vitest run backend/test/llm-client.test.ts`: 9 tests pass (OpenAI SSE deltas/tool_calls/usage, JSON fallback, HTTP error message, abort, Anthropic SSE text/tool_use/usage, `/v1` base URL handling, stream error event, model listing for both kinds).
- `npx tsx backend/test/providers-smoke.ts`: 5/5 groups pass (core loaded first then providers, upsert/list/masking/edit key preservation, active model/resolution/delete cleanup, remote list/fallback/connection test, Anthropic defaults).
- Real backend WS smoke (`PORT=7891`, temp DB): `ping`, `list_model_providers` (empty), `upsert_model_provider` (masked key), `list_models` (real `providerId::model` ids), `set_active_model`/`get_active_model`, `test_model_provider` (real connection failure to `127.0.0.1:1` → `ok:false` with readable error), `delete_model_provider` all returned the expected payloads.
- T27 re-check: `npx vitest run backend/test/llm-client.test.ts tests/llm-stream.test.ts` and `npx tsc --noEmit` for shared/backend/frontend pass; see `docs/research/41-llm-providers.md` for the bundle comparison table and unimplemented original features (9 provider kinds, per-model metadata commands, OS keychain, Azure/Ollama/Foundry Local/Windows ML/GitHub Copilot/Custom endpoints, provider model upsert/delete commands).
