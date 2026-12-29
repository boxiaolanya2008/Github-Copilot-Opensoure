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
