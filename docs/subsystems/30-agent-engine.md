# S30 — Backend Agent Session Streaming Engine

Location: `backend/src/engine/` (`index.ts`, `replyComposer.ts`, `models.ts`). Owner: worker-30. Plan task: T30.

## Purpose

Runs a session turn end to end on the backend: persists messages, drives the run state machine, streams assistant
increments, and broadcasts session events over the RPC event bus. Designed to be called from `backend/src/commands`
(worker-08's `sessions.sendMessage` / `sessions.cancel` / model listing commands).

## Public API

```ts
import type { DatabaseSync } from 'node:sqlite';

export interface EngineDeps {
  db: DatabaseSync;
  broadcast: (method: string, params?: unknown) => void;
}

export function createAgentEngine(deps: EngineDeps): AgentEngine;
```

`AgentEngine`:

| Method | Behavior |
|---|---|
| `startRun(sessionId, userText, options?)` | Validates input, writes the user message, sets the session running, schedules the streamed reply. Returns `{ session, userMessage, assistantMessage: null }`. Throws `RpcError` (`BAD_REQUEST` empty text, `NOT_FOUND` unknown session, `CONFLICT` already running) before any write. |
| `cancelRun(sessionId)` | Clears the run timer, keeps partial assistant text, fills an empty placeholder with a cancelled notice, sets status `cancelled`. Returns `false` if nothing is running. |
| `isRunning(sessionId)` | Whether an active run exists for the session. |
| `listModels()` | Returns a copy of the demo model catalog (`id`, `name`, `provider`, `description`). |
| `dispose()` | Clears all timers and drops active runs silently (shutdown / tests). |

`StartRunOptions`: `{ model?: string; attachments?: SessionAttachment[] }`. `model` overrides only the model used in
reply context; the session row keeps its own model. Attachments are appended to the stored user content as
`[Attachment: name]` lines and echoed on the broadcast user message.

## Events broadcast

| Event | Payload | When |
|---|---|---|
| `sessions.message` | `{ sessionId, message }` | User message; each tool-call and tool-result; assistant placeholder (`content: ''`); final full assistant message after streaming. |
| `sessions.status` | `{ sessionId, status: 'running' \| 'done' \| 'error' \| 'cancelled' }` | Status transitions of a run. |
| `sessions.delta` | `{ sessionId, messageId, delta }` | Incremental assistant text, one chunk every 80 ms. Concatenating deltas for a `messageId` equals the final message content. |
| `sessions.updated` | `{ session }` | Beside every `sessions.status`, carrying the shared `Session` snapshot (status mapped below, `messageCount` refreshed, `updatedAt` bumped). |

## Persistence

Tables touched: `messages` (insert user/tool/assistant rows, update streamed assistant content per chunk) and
`sessions` (`status`, `updated_at`). Message ids use `msg-<12 hex>`, `created_at` is strictly monotonic, and
`sessions.status` uses the shared `SessionStatus` values so `sessions.list` / `sessions.get` report valid statuses:

| Run status (`sessions.status`) | `sessions.status` column | Shared `SessionStatus` |
|---|---|---|
| `running` | `working` | `working` |
| `done` | `completed` | `completed` |
| `error` | `failed` | `failed` |
| `cancelled` | `interrupted` | `interrupted` |

There is no separate assistant content column; deltas update `messages.content` in place.

## Reply script (`replyComposer.ts`)

`composeReplyPlan(userText, { sessionId, model, status })` returns `{ intent, language, tools, messages, durationMs }`.

| Intent | Trigger | Tools | Output |
|---|---|---|---|
| `slash-command` | leading `/` (`/status`, `/compact`, `/clear`) | none | `status` message, 1.5 s |
| `greeting` | short greeting (`hi`, `hello`, `你好`, ...) | none | 1 text message, ~1.7 s |
| `plan` | plan/todo/roadmap/计划/待办/... | `search_repo` | `plan` checklist message + text follow-up, ~2.8 s |
| `explain` | explain/what/how/解释/说明/... | `search_repo`, `read_file` | structured explanation, ~3.0 s |
| `implement` | fix/bug/test/refactor/修复/重构/... | `search_repo`, `read_file`, `run_tests` | change summary with code block, ~3.4 s |
| `general` | everything else | `search_repo` | findings + next step, ~2.5 s |

Chinese input (CJK characters) produces Chinese output. Reply content embeds the clipped user prompt and current
model so each turn is visibly responsive to its input.

## Timing model

Actions are scheduled as relative timestamps: tool-call/result pairs at 140 ms + i·240 ms (result +110 ms), streaming
starts after tools + 180 ms. Available time is split into 80 ms chunks proportional to message length; each message
finalizes 60 ms after its last chunk and the next begins 180 ms later. Total run time is clamped to 1500–4000 ms.
One chained `setTimeout` (unref'd) drives the timeline, so `cancelRun` / `dispose` only clear a single timer.

## Errors

An exception inside an action triggers `failRun`: timers stop, an assistant message with `kind: 'error'` is written
and broadcast, and status `error` is applied (best effort if the session row vanished). `cancelRun` on a session
whose row was deleted stops the run without throwing.

## Integration notes for `backend/src/commands`

- `sessions.sendMessage`: call `engine.startRun(sessionId, text, { attachments })` and return its result
  (`{ session, userMessage, assistantMessage: null }`) as `SessionsSendMessageResult`; do not insert the user message
  again.
- `sessions.cancel`: call `engine.cancelRun(sessionId)` and return `{ session }` from a fresh `sessions` row read;
  if nothing was running, return the unchanged session.
- Model picker command: return `engine.listModels()`.

## Verification

- `npx tsc --noEmit` in `backend/`: no errors in `src/engine/**` (remaining errors belong to other command modules
  under concurrent construction).
- Temporary smoke script (removed after run) with an in-memory SQLite DB across `hello`, explain, plan, fix and a
  Chinese prompt: run durations 1.52 s, 2.80 s, 2.82 s, 3.13 s, 2.63 s; event sequences
  `running → done`; DB status `completed`; delta concatenation matched final message content; `cancelRun` at 900 ms
  produced `running → cancelled`, DB status `interrupted`, kept partial assistant text; `dispose` left
  `isRunning === false`; `listModels()` returned 20 entries.
