# features/conversation

Session detail transcript renderer reconstructed from the original bundle chunk
`assets/Conversation-DTjFx5aJ.js`, `ConversationLoadingRow-DKNSjd_p.js` and
`useConversationTaskOpener-Bff7rtj7.js`.

- `ConversationTimeline.tsx` — transcript list row layout (`[data-conversation-row-layout]`),
  empty/loading/error states, "Show N earlier tool calls" collapse for the earliest tool calls.
- `MessageBubble.tsx` — user bubble (`rounded-large bg-muted px-3 py-2.5`, right aligned) and
  assistant markdown row (`py-2`, `data-assistant-message-id`), with right-aligned timestamps and copy actions.
- `ThoughtRow.tsx` — collapsible reasoning row (`Thinking` / `Thought for Ns`, `assistant-reasoning-toggle` / `assistant-reasoning-body`).
- `ToolCallRow.tsx` — collapsible tool call row (`tool-call-list-item`, `data-disclosure-row-button`) with output panel.
- `ModelChangeRow.tsx` — system row (`Model changed to ...` / `Model changed from ... to ...`).
- `conversationApi.ts` — tolerant session/message loading over `wsInvoke` plus `session_event` incremental reducer.
- `MarkdownLite.tsx` — compact safe markdown renderer used by bubbles and reasoning bodies.
- `format.ts` — timestamp, thought duration and tool label helpers.
- `icons.tsx` — inline icons (thought balloon, terminal, file, search, tool, model).

See `docs/research/09-conversation.md` and `docs/subsystems/09-conversation.md`.
