# T30 — Agent Session Streaming Engine (Research)

Slice owner: worker-30. Scope: extract the conversation run state machine, message/tool-call event shapes, and
model catalog from the minified bundle, then implement `backend/src/engine/**`.

## Source assets inspected (`github-app-no-soure/files/github-exe-extracted/assets/`)

| Asset | Size | What it contains |
|---|---|---|
| `useConversationTaskOpener-Bff7rtj7.js` | 1.66 MB | Session conversation timeline/task progression, tool-call rendering (`toolName`, `toolCallId`, `arguments`, `result`, `status: running/failed`, `deferredToolOutput`), tool grouping by turn segments, background shell tasks, reasoning/plan blocks |
| `Conversation-DTjFx5aJ.js` | 269 KB | Conversation view shell, timeline item ordering and rendering |
| `sessionStatusModel-B2IFbxg5.js` | 8.5 KB | Session status badges, fact pills (`pull-request`, `location`, `schedule`, `workflow`, `own-window`, `pinned`) |
| `agentLoopDesign-qWkV0TbH.js` | 207 B | Context provider exposing the agent loop design variant (`current`) |
| `reasoningVisibilityStore-B0G3N629.js` | 778 B | Persisted `ReasoningVisibilityStore` (`isVisible`, `hasExpandedReasoning`) keyed by `reasoning-visibility` |
| `charterGoal-BnUiRCF7.js` | 7.3 KB | Charter/project overview grouping store (`ProjectOverviewGroupStore`) |
| `missionControlStatusDescription-jtCd_XAg.js` | 376 B | Remote sandbox status descriptions (`Unknown`, `Creating`, `Connecting`, `Shutting down`) |
| `model-provider-icons-BW2Q4Boi.js` | 4.6 KB | Provider → icon map (`openai`, `anthropic`, `azure`, `azure_foundry`, `ollama`, `foundry_local`, `winml`, `github_copilot`) and provider-name aliases |
| `useWebSocketTransport-B_zITPWP.js` | large | Canonical model ids, provider inference by prefix, billing multipliers, model label normalization |
| `model-icons/` | 26 SVG | Provider icon set: anthropic, azure, deepseek, foundry-local, github, google, microsoft, microsoft-foundry, moonshot, ollama, openai, windows, xai |

## Findings

### Tool-call shape
Tool entries carry `toolName`, `toolCallId`, `arguments`, `status` (`running` / `failed` / completed), `result`,
`error`, `deferredToolOutput` and optional `backgroundTask`. Tool names observed in the task opener include
`bash`, `read_bash`, `write_bash`, `stop_bash`, `powershell` variants, `view`, `show_file`, `semantic_code_search`,
`search`, `write`, and generic repo tools. For the reconstruction demo engine we use the readable subset
`search_repo`, `read_file`, `run_tests` with `role: 'tool'` + `kind: 'tool-call' | 'tool-result'`.

### Session lifecycle
The bundle drives sessions through statuses that the shared domain already normalized as `SessionStatus`
(`working`, `completed`, `failed`, `interrupted`, `idle`, ...). The reconstructed backend engine therefore keeps
`shared/src/domain/sessions.ts` as the single vocabulary for `sessions.status` and `sessions.updated`, while exposing
the stream-level run status `running | done | error | cancelled` on the `sessions.status` event required by the
backend contract.

### Models and providers
Provider inference mirrors the bundle rule set:
`claude-*` → anthropic, `gpt-*` / `o<N>` → openai, `gemini-*` → google, `grok-*` → xai, `kimi-*` / `moonshot-*` →
moonshot, `mai-*` → microsoft, `auto` → github. Concrete model ids found in the transport bundle include
`gpt-5.6-sol`, `gpt-5.6-sol-fast`, `gpt-5.6-terra`, `gpt-5.6-luna`, `gpt-5.5`, `gpt-5.4`, `gpt-5.3-codex`,
`gpt-5-mini`, `o6-s`, `claude-opus-5`, `claude-opus-4.8`, `claude-opus-4.7`, `claude-sonnet-4.6`,
`claude-haiku-4-5`, `gemini-3.6-flash`, `gemini-3.5-flash`, `gemini-4-neon`, `kimi-k3`; `grok-4` is included as the
xai demo entry. Model icons in `model-icons/` confirm the provider set.

### Reasoning visibility
`reasoningVisibilityStore` is a client-side persisted preference (`conversation.reasoning.collapsed` setting flips
`hasExpandedReasoning`). The backend does not need to persist it; the engine emits plain assistant deltas and leaves
reasoning UI state to the frontend store.

## Design decisions

- **Deterministic scripted replies**: no external LLM calls. `replyComposer.ts` classifies the prompt into
  `slash-command`, `greeting`, `plan`, `explain`, `implement`, `general`, detects CJK input for Chinese replies, and
  returns tool steps plus assistant messages with a target duration.
- **Single chained timer per run**: actions are precomputed with relative timestamps and executed one `setTimeout`
  at a time, so cancel/dispose only has to clear one timer and runs can never reorder messages.
- **Monotonic timestamps**: message `created_at` values are strictly increasing so `ORDER BY created_at` is stable.
- **Streaming + final sync**: each assistant message starts as an empty placeholder (`sessions.message`), grows via
  `sessions.delta` (80 ms per chunk, DB updated per chunk), and is rebroadcast with full content at the end so clients
  without delta handling still render the complete reply.
