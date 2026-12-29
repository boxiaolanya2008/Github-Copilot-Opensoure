# Subsystem 08 — Chats & Sessions

Status: implemented (T08, worker-08). Related research: [research/08-chats.md](../research/08-chats.md).
Note: `docs/INDEX.md` currently lists chats under S07; this document is the T08 slice contract document.

## Purpose

Owns the session/chat domain end to end: shared session and message contracts, backend CRUD and turn orchestration
commands, the frontend session store with real-time event subscriptions, and the chat pages (`/chats`, `/chats/:chatId`,
`/new`, `/grid`).

## Files

| File | Responsibility |
|---|---|
| `shared/src/domain/sessions.ts` | Session status model, `Session`/`Message`/`SessionAttachment`/`SessionFact` types, model options, empty hints, slash commands, title helpers, RPC params/results, event names and payloads |
| `backend/src/commands/sessions.ts` | `registerCommands(registry, deps)` for `sessions.*`; SQLite CRUD on `sessions`/`messages`; CRUD broadcasts; delegates `sendMessage`/`cancel` to `backend/src/engine` |
| `frontend/src/stores/sessionStore.ts` | `sessionStore`, `useSessionStore`, actions (`loadSessions`, `loadSession`, `createSession`, `updateSession`, `deleteSession`, `sendMessage`, `cancelSession`, `setFilter`, `resetFilter`, `clearSessionError`), filters, event subscriptions |
| `frontend/src/features/chats/SessionStatusBadge.tsx` | Status pill with tone and dot |
| `frontend/src/features/chats/SessionRow.tsx` | Session list row (title, status, model, time, id, message count, workspace, Stop/Delete) |
| `frontend/src/features/chats/SessionList.tsx` | List with loading skeleton / error+retry / empty states |
| `frontend/src/features/chats/SessionGrid.tsx` | Responsive grid cards with Open and Remove from grid |
| `frontend/src/features/chats/chats.css` | `chats-*` styles using shared CSS tokens |
| `frontend/src/pages/ChatsPage.tsx` | `/chats` — search, status filter, refresh, list, delete/cancel |
| `frontend/src/pages/ChatDetailPage.tsx` | `/chats/:chatId` — sidebar list, editable title, status, model select, Stop/Delete, `ConversationTimeline` + `MessageComposer`, loading/error/empty states |
| `frontend/src/pages/NewSessionPage.tsx` | `/new` — title/model/workspace/first prompt, creates session (and sends first prompt) |
| `frontend/src/pages/GridPage.tsx` | `/grid` — summary pills, grid, hidden-from-grid persistence, restore |

## Backend contract

`backend/src/commands/sessions.ts` exports `registerCommands(registry, deps)`. `deps` comes from
`backend/src/index.ts` as `{ db, bus }` (`node:sqlite` `DatabaseSync` and `EventBus`), with optional `engine`.

| Method | Params | Result | Broadcasts |
|---|---|---|---|
| `sessions.list` | `{ filter?: { query?, status?, workspaceId? } }` | `{ sessions }` | — |
| `sessions.get` | `{ id }` | `{ session, messages }` | — |
| `sessions.create` | `{ title?, model?, workspaceId?, repoId? }` | `{ session }` (default title `New session`, model `gpt-5.6-sol`) | `sessions.updated` |
| `sessions.update` | `{ id, patch }` | `{ session }` | `sessions.updated` |
| `sessions.delete` | `{ id }` | `{ id, deleted: true }` | `sessions.deleted` |
| `sessions.sendMessage` | `{ sessionId, text, attachments? }` | `{ session, userMessage, assistantMessage: null }` | via engine: `sessions.message`, `sessions.updated`, `sessions.status`, `sessions.delta` |
| `sessions.cancel` | `{ sessionId }` | `{ session }` | via engine: `sessions.updated`, `sessions.status`, `sessions.message` |
| `sessions.models` | — | `{ models: SessionModelOption[] }` from `engine.listModels()` | — |

Errors use `RpcError` codes: `BAD_REQUEST` (missing id/sessionId/text), `NOT_FOUND` (unknown session), `CONFLICT`
(from engine when a run is already active).

Status vocabulary: `answer-required`, `failed`, `interrupted`, `paused`, `working`, `loading`, `completed`,
`merge-ready`, `agent-merge-updates`, `idle`. Priority order follows the reconstructed `sessionStatusModel`.

### Persistence

Tables `sessions` and `messages` are defined in `backend/src/db.ts`. The chat subsystem never mutates schema. Message
attachments are not a column; the engine stores `[Attachment: name]` lines in content while events carry structured
attachments.

## Frontend contract

`sessionStore` state:

- `sessions: Session[]` — sorted by `updatedAt DESC`
- `messagesBySession: Record<string, Message[]>`
- `loadedSessionIds: Record<string, boolean>`
- `activeSessionId: string | null`
- `filter: { query, status, workspaceId }`
- `listLoading`, `detailLoading`, `error`, `detailError`, `listRequested`
- `sendingSessionIds`, `streamingSessionIds`, `cancellingSessionIds`, `deletingSessionIds`

Event subscriptions (installed at module load):

- `sessions.message` → upsert message by id, bump local message count
- `sessions.updated` → upsert session into list and re-sort
- `sessions.deleted` → remove session, messages and streaming state
- `sessions.status` → toggle `streamingSessionIds` (`running` on, everything else off)
- `sessions.delta` → append delta to matching message content
- `loadModels()` → `sessions.models`, falls back to `SESSION_MODEL_OPTIONS` when offline
- transport reconnect (`online`) → refresh list if previously requested and refresh the active session

Pages consume the store with primitive/stable selectors (`useSessionStore(s => s.sessions)` etc.) and derive filtered
lists with `filterSessions` inside `useMemo` to avoid snapshot churn.

`ChatDetailPage` integrates `features/conversation` (`ConversationTimeline`) and `features/composer`
(`MessageComposer`) owned by worker-09. Messages are adapted to `TimelineMessage`: tool messages become tool cards,
`status` messages become system cards, `error` messages carry `status: 'failed'`, attachments map to
`TimelineAttachment`. Empty state shows scratch-pad hints from `SESSION_EMPTY_HINTS` and slash-command chips.

## Routes & UI states

- `/chats` — toolbar (search, status select, clear, refresh, `Grid view`, `＋ New session`), list with loading
  skeleton, empty (no sessions vs. no filter matches), error + retry, inline error while items exist.
- `/chats/:chatId` — left compact session list with active highlight; header with back link, inline rename, status
  badge, model select, updated time, Rename/Stop/Delete; body with loading skeleton, error + retry, not-found state,
  timeline; footer composer with streaming stop.
- `/new` — optional title, model, workspace select (best-effort `workspaces.list`), first prompt; creates session,
  sends prompt if provided, navigates to `/chats/:id`.
- `/grid` — summary pills (Total / Running / Completed / Needs attention), grid cards, hidden sessions stored in
  `localStorage` key `copilot-rebuild.chats.gridHidden`, restore action, loading/error/empty states.

## Dependencies

- `shared/src/domain/sessions.ts` exported through `shared/src/index.ts`.
- `backend/src/registry.ts` (`CommandContext`, `CommandRegistry`), `backend/src/engine` (`createAgentEngine`,
  `AgentEngine`), `backend/src/events.ts` (`EventBus.broadcast`).
- `frontend/src/lib/transport.ts` (`invoke`, `subscribe`, `subscribeTransportStatus`), `frontend/src/lib/store.ts`
  (`createStore`, `useStore`), `frontend/src/lib/utils.ts` (`timeAgo`, `formatDateTime`, `truncate`).
- `frontend/src/features/conversation` and `frontend/src/features/composer` (worker-09).
- `frontend/src/features/chats/README.md` describes the chat UI components.

## Verification

- `npx tsc --noEmit -p shared`
- `npx tsc --noEmit -p backend` (filter `commands/sessions`)
- `npx tsc --noEmit -p frontend` (filter `sessionStore`, `features/chats`, chat pages)
- Backend smoke: in-memory DB + `CommandRegistry` dispatch create → sendMessage → get → cancel/delete, verifying
  broadcasts `sessions.message`, `sessions.updated`, `sessions.status`, `sessions.delta`, `sessions.deleted`.
