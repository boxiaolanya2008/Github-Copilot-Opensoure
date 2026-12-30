# frontend/src/features/chats

Session list/grid UI and live chat message handling for the chats domain.

- `sessionPresentation.ts` / `sessionStatusModel.ts` — title formatting, filters/sorting/grouping, status
  priority and indicator resolution.
- `SessionList.tsx`, `SessionRow.tsx`, `SessionContextMenu.tsx`, `StatusMark.tsx`, `SessionGrid.tsx` —
  sidebar Sessions section, rows, context menu, status marks and multi-session grid.
- `chatEvents.ts` — `normalizeStoredMessages(payload, sessionId)` for `list_session_messages` responses and
  `applyChatEvent(messages, sessionId, event)` reducer for `session_event` frames (spec names and legacy dot
  names: user message, deltas, completed message, tool call/result, status phases, error, title change).
- Consumed by `frontend/src/stores/sessionStore.ts` (real message loading, sending, abort, retry, model list) and
  `frontend/src/pages/ChatDetailPage.tsx` (streaming conversation view).

## Round 9 (S95)

- Session list/grid scroll containers keep the user's wheel position (no reset to top on re-render) and list rows
  render a single timestamp/action without duplicated copy controls; covered by `tests/r9b-chats-workspaces.test.ts`.
- See `docs/research/95-r9b-conversation-composer.md` and `docs/subsystems/95-r9b-conversation-composer.md`.
