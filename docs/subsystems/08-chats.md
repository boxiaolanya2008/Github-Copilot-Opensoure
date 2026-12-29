# 08 — Sessions / Chats list & Grid (subsystem)

## Scope and files

Session list data, sidebar Sessions section, session row/status presentation, session grid and the session
list pages.

| File | Role |
|---|---|
| `shared/src/domain/sessions.ts` | Wire types, command/event names, status order/labels, legacy-record normalization |
| `backend/src/commands/sessions.ts` | Session CRUD, read states, pin, abort/fork, archive/restore commands |
| `frontend/src/stores/sessionStore.ts` | `SessionStore` state, RPC actions, server-event sync, grid selection, persisted sidebar prefs |
| `frontend/src/features/chats/sessionStatusModel.ts` | Status priority, facts, trailing layout/items, hover slot classes, indicator resolution |
| `frontend/src/features/chats/sessionPresentation.ts` | Titles, filter/sort/group projection, option/label tables, empty/error wording |
| `frontend/src/features/chats/StatusMark.tsx` | Status indicator (running spinner, needs input, merge ready, unread, interrupted, paused, failed, idle) |
| `frontend/src/features/chats/SessionRow.tsx` | `quick-chat-session-row` list item with inline rename, disclosure, trailing status, context menu |
| `frontend/src/features/chats/SessionContextMenu.tsx` | Row menu (Open in new window, Pin/Unpin, Copy session ID, Rename, Mark as read/unread, Archive/Restore, Delete) |
| `frontend/src/features/chats/SessionList.tsx` | `SessionsSection` / `SessionList` / `SessionSectionHeader`, config menu, filters, load-error banner, empty states |
| `frontend/src/features/chats/SessionGrid.tsx` | `SessionGrid`, `SessionGridCell`, titlebar, span/column calculation, cell body renderer registry |
| `frontend/src/features/chats/index.ts` | Public exports of the chats feature |
| `frontend/src/pages/ChatsPage.tsx` | Default export `/chats`: Sessions section as a full-height list view |
| `frontend/src/pages/GridPage.tsx` | Default export `/grid`: renders `SessionGrid`, redirects when < 2 sessions |

## Shared contract (`@shared/domain/sessions`)

Constants: `SESSION_COLLECTION = 'sessions'`, `SESSION_READ_STATES_KV_KEY = 'sessions:read-states'`,
`SESSION_READ_VISIBILITY_KV_KEY = 'sessions:read-visibility'`, `SESSION_COMMANDS`, `SESSION_EVENTS`,
`SESSION_STATUSES`, `SESSION_STATUS_PRIORITY` (`answer-required:0 … idle:9`), `SESSION_STATUS_LABELS`,
`SESSION_STATE_PILL_LABELS`.

Types: `SessionStatus`, `SessionExecutionLocation`, `SessionType`, `SessionUnreadSource`,
`SessionPullRequestFact`, `SessionRecord`, `SessionReadState`, `SessionReadStatesResponse`,
`SessionListResponse`, `CreateSessionParams/Response`, `RenameSessionResponse`, `ArchiveSessionResponse`,
`ForkSessionResponse`, `AbortSessionResponse`, `DeleteSessionResponse`, `SetSessionReadStateResponse`,
`SetSessionReadStatesResponse`, `GetSessionResponse`, `SessionStateResponse`.

Helpers: `isSessionStatus`, `isRecord`, `normalizeSessionRecord(raw)` (normalizes seeded legacy records:
`archived → archivedAt`, `unread → hasUnread`, derives missing `status` from `isRunning`/`wasInterrupted`/`hasUnread`,
defaults `cwd`, `sessionType`, `executionLocation`, `createdAt`, `updatedAt`), `sortSessionsByUpdatedAt`,
`isSessionArchived`.

## Backend commands (`backend/src/commands/sessions.ts`)

Storage: `records` collection `sessions` (via `backend/src/db.ts` `listRecords`/`getRecord`/`upsertRecord`);
read states in `kv` key `sessions:read-states` (`Record<session_id, SessionReadState>`); visibility in
`kv` key `sessions:read-visibility` (`string[]`). Registration skips command names already registered by
another module (`registry.has(type)` guard).

| Command | Params | Returns | Broadcasts |
|---|---|---|---|
| `list_general_chat_sessions` | `include_archived?`, `session_type?` | `{ sessions, states }` (pinned first, then `updatedAt` desc; read states applied to `hasUnread`) | — |
| `list_sessions` | same | same | — |
| `get_session` | `session_id` (`chatId`/`id` accepted) | `{ session }` or `{ session: null }` | — |
| `get_session_state` | `session_id` | `{ session_id, status, is_running, runtime_connected, session }` | — |
| `list_session_messages` / `get_session_messages` | `session_id` (`sessionId`/`chatId`/`id` accepted) | `{ session_id, messages: SessionMessageRecord[] }` from collections `messages` + `session_messages`, sorted `createdAt`/`id`, deduped by id | — |
| `create_session` | `cwd`, `title?`, `session_type?`, `workspace_id?`, `repository_id?`, `model?`, `model_id?`, `execution_location?`, `request_id?`/`client_request_id?` | `{ session_id, session }` (uuid, `status: 'idle'`, `hasUnread: false`) | `session_created` (+ `session_event` `session.created`) |
| `delete_session` | `session_id` | `{ session_id, deleted }` (removes record + read state + visibility, clears fork parent) | `session_deleted`, `session_deletion_succeeded` |
| `rename_session` | `session_id`, `title` (trimmed, empty → error `Rename needs a name`) | `{ session_id, title, session }` | `session_renamed`, `session_event` `session.title_changed` |
| `archive_session` | `session_id`, `archive?` / `restore?` | `{ session_id, archived, session }` | `session_archived` / `session_restored`, `session_event` |
| `restore_session` | `session_id` | `{ session_id, archived: false, session }` | `session_restored`, `session_event` |
| `fork_session` | `session_id`, `title?` | `{ session_id, forked_from_session_id, session }` (new id, `forkedFromSessionId`, `parentSessionId`, idle/unpinned/not archived) | `session_created` (+ `session_event`) |
| `abort_session` | `session_id` | `{ session_id, aborted: true }` (sets `isRunning:false`, `status:'interrupted'`, `wasInterrupted:true`, `interruptionReason:'Aborted'`) | `session_updated`, `session_event` `session.aborted` |
| `get_session_read_states` | — | `{ states: SessionReadState[] }` (default `is_read = !hasUnread` for sessions without a stored state) | — |
| `set_session_read_state` | `session_id`, `is_read`, `host_id?` | `{ session_id, is_read }` | `session_read_state_set` |
| `set_session_read_states` | `states: [{ session_id, is_read, host_id? }]` | `{ states }` | `session_read_state_set` per state |
| `set_session_read_visibility` | `session_ids: string[]`, `republished?` | `{ session_ids, republished }` | — |
| `set_session_pinned` | `session_id`, `pinned` | `{ session_id, pinned, session }` | `session_updated` |
| `mark_all_sessions_read` | — | `{ states }` | `session_read_states` |

Error codes: `invalid_params`, `session_not_found`. All messages are original wording where present.

Frontend also consumes (`frontend/src/stores/sessionStore.ts` `onServerEvent`):
`general_chat_sessions_list` (`{ sessions, states? }`), `general_chat_sessions_changed` (refresh),
`session_created`, `session_updated`, `session_renamed`, `session_archived`, `session_restored`,
`session_deleted`, `session_deletion_succeeded`, `session_read_states`, `session_read_state_set`,
`session_event` (`session.title_changed`, `session.archived`, `session.restored`, `session.aborted`).
Socket `open` triggers a forced refresh.

## Frontend store (`frontend/src/stores/sessionStore.ts`)

`sessionStore = createStore<SessionStoreState>(initialState, 'SessionStore')`. State:
`sessions: Map<string, SessionRecordState>`, `activeSessionId`, `loaded`, `loading`, `loadError`, `lastLoadedAt`,
`readStates: Map<string, SessionReadState>`, `repositoryNames: Record<repositoryId, name>` (loaded via
`list_repositories` in parallel with the session list), `viewMode` (`grouped|flat|state|environment`, default
`grouped`), `sortMode`
(`activity|creation|status|alphabetically-asc|alphabetically-desc`), `statusFilters`, `pullRequestFilters`,
`environmentFilters`, `sourceFilters`, `detailFields` (`project|branch`), `hiddenSessionIds`, `collapsedIds`
(per-session nested collapse), `collapsedSectionIds`, `gridSelectedIds`, `pendingNavigationPath`,
`editingSessionId`, `renameBlurGuardId`.

Persistence: preference fields above (except grid/editing) are saved to `localStorage` under
`github-sidebar-session-prefs` and validated on load.

Actions (`sessionActions`):
- Loading: `loadSessions(force?)` (calls `list_general_chat_sessions` and `list_repositories` in parallel, 8 s
  timeout, dedupes concurrent calls and throttles refreshes within 1 s), `refreshSessions()`.
- CRUD: `createSession(params)`, `renameSession(id, title)`, `deleteSession(id)` (optimistic + rollback),
  `archiveSession(id, archived=true)`, `restoreSession(id)`, `forkSession(id, extras?)`, `abortSession(id)`,
  `setSessionPinned(id, pinned)`.
- Read state: `setSessionReadState(id, isRead)`, `setSessionReadStateLocal`, `markSessionAsRead(id)`,
  `markSessionAsUnread(id)`, `markAllSessionsRead()`, `applyReadStates(states)`.
- Selection: `setActiveSession(id|null)`, `openSession(id)` (sets active + marks read).
- Row editing: `setEditingSession(id|null)`, `setRenameBlurGuard(id|null)`.
- View/filter: `setViewMode`, `setSortMode`, `toggleStatusFilter`, `togglePullRequestFilter`,
  `toggleEnvironmentFilter`, `toggleSourceFilter`, `toggleDetailField`, `resetFilters`.
- Sections/nesting: `toggleSessionCollapsed(id)`, `setSessionsCollapsed(ids, collapsed)`,
  `toggleSectionCollapsed(id)`, `setSectionsCollapsed(ids, collapsed)`, `hideSession(id)`, `unhideSession(id)`.
- Grid: `addGridSession(id)` (max 6, keeps last five), `removeGridSession(id)`, `replaceGridSession(oldId, nextId)`,
  `setGridSelection(ids)`, `openSessionsInGrid(ids)`, `clearGridForNavigation(path)`, `clearGridSelection()`.
- Local utilities: `upsertSession`, `updateSessionLocal`, `removeSessionLocal`.

Hooks/selectors: `useSessionStore(selector)`, `selectVisibleSessions(state)`, `getSession(id)`,
`getActiveSession()`, `getFilterState(state)`, `hasActiveSessionFilters` re-export.

## Feature components

- `SessionsSection({ onSelectSession?, onNewSession?, onOpenInGrid?, onArchiveSession?, onDeleteSession?, className?,
  showHeader?=true, showNewSessionButton?=false, emptyMessage? })` — renders the original sidebar Sessions
  section markup (`data-sidebar-session-list`, sr-only `Sessions` heading, config trigger
  `data-testid="sidebar-session-configuration"`, optional `data-testid="sidebar-new-session"` button), load error
  banner, Pinned section, view-mode sections or flat rows, empty message. It calls `loadSessions()` on mount and
  reads all session UI state from `sessionStore`. The config menu item `Open in grid` calls `openSessionsInGrid(ids)`
  and then `onOpenInGrid` (or a history push to `/grid` when omitted). `redo-01` can mount it directly in the sidebar; pass
  `onSelectSession` that calls `sessionActions.openSession(id)` and navigates to `/chats/:id`.
- `SessionList` — alias of `SessionsSection`.
- `SessionRow` — `li.group/ws[data-testid="quick-chat-session-row"]` + `button[data-sidebar-row]`; double-click or
  F2 renames inline (`renameSession`, empty title blocked); right-click / ContextMenu / Shift+F10 opens
  `SessionContextMenu`; Enter selects; ArrowLeft/Right collapse/expand nested rows; Ctrl/Meta/Shift+Delete deletes.
- `StatusMark({ status, unread?, plain?, showIdleStatusLabel?, className? })` — indicator SVG with
  `data-session-status-mark=<status>` / `data-indicator-kind=<kind>` and aria-label from `getStatusAnnouncementLabel`.
- `SessionGrid({ sessionIds, onCloseCell, className? })` — grid of session cells, 60-track columns with spans
  from `computeGridColumnSpans`, column count from `computeGridColumnCount(width, count)` (360 px threshold, max 6),
  titlebar (`data-testid="session-grid-cell-titlebar"`), remove button (`id=getGridRemoveButtonId(id)`,
  `aria-label="Remove <name> from grid. Session <position> of <count>."`). Cell body defaults to a compact preview;
  redo-09 can plug the real conversation with
  `registerSessionGridCellBody((session, { isFocused }) => <Conversation ... />)`.
- `SessionSectionHeader({ label, headingId, expanded, onToggle })` — shared disclosure header; repository groups
  in `grouped` mode render the original folder-icon group row (`data-testid="repository-group-row"`, folder icon
  switches to chevron on hover) using resolved repository names.
- `sessionPresentation.ts` projection: `projectSessions(sessions, viewMode, sortMode, filters)` filters archived
  and hidden external ids, extracts Pinned (`pinnedOrder` then `updatedAt`), groups the rest:
  `grouped` by `repositoryId ?? workspaceId ?? 'No repository'` (label from `repositoryNames`), `state` (`Needs attention`, `Working`, `Unread`,
  `Idle`), `environment` (`Local`, `Cloud`, raw location), `flat` single `Sessions` section.
  Filters: status (`needs-attention`, `unread`, `working`, `done`), PR (`draft|open|merged|closed|none`),
  environment (`local|cloud`), origin (`desktop|cli|automation`). Empty messages:
  `No sessions yet` / `No sessions match these filters`.

## Pages and routing

- `/chats` → `ChatsPage` (default export): full-height scroll area containing `SessionsSection` with header and
  `New session` button (`/new`); row click calls `sessionActions.openSession(id)` and navigates to
  `/chats/${encodeURIComponent(id)}`. Archive/Delete menu actions call the store actions.
- `/grid` → `GridPage` (default export): reads `gridSelectedIds` + `sessions`; waits for `loaded`; when fewer than
  2 valid sessions exist, `<Navigate replace>` to `pendingNavigationPath ?? (/chats/:id | '/')`; otherwise renders
  `SessionGrid`. Removing a cell with ≥ 2 remaining keeps grid selection and focuses the next remove button;
  otherwise `setGridSelection(remaining)` triggers the redirect. All grid sessions are marked read when focused.

## Verification

- `npx tsc -p shared/tsconfig.json --noEmit` — no errors in `domain/sessions.ts` (one pre-existing unrelated error
  in `domain/flags.ts`).
- `npx tsc -p backend/tsconfig.json --noEmit` — no errors in `commands/sessions.ts`.
- `npx tsc -p frontend/tsconfig.json --noEmit` — no errors in `features/chats/**`, `stores/sessionStore.ts`,
  `pages/ChatsPage.tsx`, `pages/GridPage.tsx`.
- WS smoke (backend on test port with `:memory:` DB): `list_general_chat_sessions` returns 4 seeded sessions +
  states; `create_session` → `get_session` → `rename_session` (empty title error `Rename needs a name`) →
  `archive_session` → `restore_session` → `fork_session` → `abort_session` → `set_session_read_state` →
  `get_session_read_states` → `set_session_pinned` → `list_sessions` → `delete_session` → `get_session` null;
  events emitted: `session_created`, `session_event`, `session_renamed`, `session_archived`, `session_restored`,
  `session_updated`, `session_read_state_set`, `session_deleted`, `session_deletion_succeeded`.

## Known limits / integration

- Row context menu `Resume session`, `Share as secret gist…`, `Continue in Project/cloud`, copy submenu and bulk
  action menu are not implemented (no owning backend in this slice); original labels are documented in
  `docs/research/08-chats.md`.
- Drag-and-drop reordering, nested fork trees and workspace rows in the sidebar are out of scope (redo-01/11).
- `session_created` etc. are broadcast to all sockets; `wsInvoke` responses use the standard flat envelope; the
  read-state command returns its result both as command data and through `session_read_state_set` broadcasts.
- `GridPage` only lays out standalone sessions; workspace grid cells depend on redo-11 (`workspaces` state).
