# features/conversation

Session detail transcript renderer aligned with the original bundle chunks
`assets/Conversation-DTjFx5aJ.js`, `ConversationLoadingRow-DKNSjd_p.js`,
`ConversationLoadingIndicator-DrloV1An.js`, `ChatSessionSlot-Btw60JUV.js`,
`ChatSessionShell-DQaf0MOT.js` and `useConversationTaskOpener-Bff7rtj7.js`,
wired to real `session_event` streaming through `features/chats/chatEvents.ts`.

- `ConversationTimeline.tsx` — transcript list (`w-full pt-[10px] pb-6`, `[data-conversation-row-layout]`,
  `conversation-recent-activity`), loading state (`Resuming session`), error state with `Retry`,
  error banner/retry button when messages exist or the last row failed, empty state with the original
  copilot mark and rotating `session-hint-text` hints (`DEFAULT_EMPTY_HINTS`), and the
  "Show N earlier tool calls" collapse for the earliest tool calls.
- `MessageBubble.tsx` — user bubble (`rounded-large bg-muted px-3 py-2.5`, right aligned) and
  assistant markdown row (`py-2`, `data-assistant-message-id`); hover/focus action rows with
  `Pending` / timestamps and copy buttons (`Copy user message` / `Copy assistant message`);
  `Working` streaming placeholder and `Incomplete response` for interrupted/cancelled responses.
- `ThoughtRow.tsx` — collapsible reasoning row (`Thinking` / `Thought for Ns`, active summary after `·`,
  `assistant-reasoning-toggle` / `assistant-reasoning-body`, `data-disclosure-row-button`).
- `ToolCallRow.tsx` — collapsible tool call card dispatched to the original test ids
  `bash-tool-call`, `view-tool-call`, `edit-tool-call`, `search-tool-call`, `generic-tool-call`;
  labels `Bash`, `View <file>`, `Create/Edit <file>`, `Searched <pattern>`, humanized tool name;
  status chip, `$ ` command or argument JSON, `Output` section with `No output` / `No content` /
  `No error details` / `Running...` placeholders; auto-expands on failure.
- `ModelChangeRow.tsx` — system row (`model-change-notice`, `system-error-row`, `system-notice-row`).
- `conversationApi.ts` — tolerant session/message loading over `wsInvoke` plus `session_event` incremental reducer,
  handling both original event names (`user.message`, `assistant.message_delta`, `tool.execution_start`,
  `tool.execution_complete`, `assistant.message`, `session.error`, `session.idle`, `session.abort`,
  `session.model_change`) and the RUNTIME-SPEC aliases (`message_delta`, `message_completed`, `tool_call`,
  `tool_result`, `status`, `error`), with flat or `data`-wrapped payloads; model change notices follow the
  original `tCe` wording branches.
- `MarkdownLite.tsx` — compact safe markdown renderer used by bubbles and reasoning bodies.
- `format.ts` — timestamp, thought duration and tool label helpers.
- `icons.tsx` — inline icons (copilot mark, thought balloon, terminal, file, search, tool, model, chevron, copy, arrow down).

See `docs/research/09-conversation.md` and `docs/subsystems/09-conversation.md`.
