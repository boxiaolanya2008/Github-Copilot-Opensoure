# backend/src/engine

In-process agent run engine for the Copilot desktop reconstruction. It simulates the original
`session_event` stream (user message, turn boundaries, tool execution, streaming assistant deltas,
turn completion and idle) without calling a real model.

- [index.ts](index.ts) exports `createAgentEngine({ db, broadcast })`, the `AgentEngine` contract,
  `AGENT_MODELS`, `DEFAULT_AGENT_MODEL` and the stored-message/event types.
- Messages are upserted into the SQLite `records` table under collection `messages`
  (`{ id, sessionId, role, content, kind, toolName?, ... }`).
- Events are broadcast as `{ type: 'session_event', session_id, event }`; see
  `docs/subsystems/31-agent-engine.md` for the full event catalog.

Run typecheck with `npx tsc --noEmit -p backend`.
