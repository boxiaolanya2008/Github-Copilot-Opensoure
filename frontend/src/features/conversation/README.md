# features/conversation

Session detail transcript renderer reconstructed from the original bundle chunk
`assets/Conversation-DTjFx5aJ.js`, `ConversationLoadingRow-DKNSjd_p.js` and
`useConversationTaskOpener-Bff7rtj7.js`, wired to real `session_event` streaming.

- `ConversationTimeline.tsx` — transcript list row layout (`[data-conversation-row-layout]`),
  loading state, empty state (welcome title, description and suggestion chips with `onSuggestionSelect`),
  error state with `Retry`, error banner/retry button when messages exist or the last row failed,
  "Show N earlier tool calls" collapse for the earliest tool calls.
- `MessageBubble.tsx` — user bubble (`rounded-large bg-muted px-3 py-2.5`, right aligned) and
  assistant markdown row (`py-2`, `data-assistant-message-id`), streaming placeholder (`Working…`),
  error/interrupted status rendering, right-aligned timestamps and copy actions.
- `ThoughtRow.tsx` — collapsible reasoning row (`Thinking` / `Thought for Ns`, `assistant-reasoning-toggle` / `assistant-reasoning-body`).
- `ToolCallRow.tsx` — collapsible tool call card: tool name, derived label, running/completed/failed status chip,
  arguments JSON, collapsible result, error text (`tool-call-error`), auto-expands on failure.
- `ModelChangeRow.tsx` — system row (`Model changed to ...` / `Model changed from ... to ...`).
- `conversationApi.ts` — tolerant session/message loading over `wsInvoke` plus `session_event` incremental reducer.
  Handles both the original event names (`user.message`, `assistant.message_delta`, `tool.execution_start`,
  `tool.execution_complete`, `assistant.message`, `session.error`, `session.idle`, `session.abort`) and the
  RUNTIME-SPEC aliases (`message_delta`, `message_completed`, `tool_call`, `tool_result`, `status`, `error`),
  with flat or `data`-wrapped payloads.
- `MarkdownLite.tsx` — compact safe markdown renderer used by bubbles and reasoning bodies.
- `format.ts` — timestamp, thought duration and tool label helpers.
- `icons.tsx` — inline icons (thought balloon, terminal, file, search, tool, model).

See `docs/research/09-conversation.md` and `docs/subsystems/09-conversation.md`.
