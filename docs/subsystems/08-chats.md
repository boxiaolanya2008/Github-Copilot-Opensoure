# 08 — Sessions / Chats list & Grid (subsystem)

## Scope and files

Session list data, sidebar Sessions section, session row/status presentation, session grid and the session
list pages.

| File | Role |
|---|---|
| `shared/src/domain/sessions.ts` | Wire types, command/event names, status order/labels, legacy-record normalization |
| `backend/src/commands/sessions.ts` | Session CRUD, read states, pin, abort/fork, archive/restore, `send_message`, `update_session`, model catalog commands |
| `backend/src/engine/index.ts` | Real streaming agent engine (`createAgentEngine`): provider/LLM streaming, tool loop, cancellation, session events |
| `backend/src/engine/llmClient.ts` | Provider records (`records` `model_providers`), model resolution (`providerId::model`), OpenAI-compatible & Anthropic SSE stream clients |
| `backend/src/engine/toolsFallback.ts` | Minimal workspace-confined tool executor used only when `backend/src/agent/tools.ts` is unavailable |
| `frontend/src/stores/sessionStore.ts` | `SessionStore` state, RPC actions, server-event sync (incl. live chat messages), grid selection, persisted sidebar prefs |
| `frontend/src/features/chats/chatEvents.ts` | Message normalization and `session_event` reducer for streaming deltas, tool calls, status and errors |
| `frontend/src/features/chats/sessionStatusModel.ts` | Status priority, facts, trailing layout/items, hover slot classes, indicator resolution |
| `frontend/src/features/chats/sessionPresentation.ts` | Titles, filter/sort/group projection, option/label tables, empty/error wording |
| `frontend/src/features/chats/StatusMark.tsx` | Status indicator (running spinner, needs input, merge ready, unread, interrupted, paused, failed, idle) |
| `frontend/src/features/chats/SessionRow.tsx` | `quick-chat-session-row` list item with inline rename, disclosure, trailing status, context menu |
| `frontend/src/features/chats/SessionContextMenu.tsx` | Row menu (Open in new window, Pin/Unpin, Copy session ID, Rename, Mark as read/unread, Archive/Restore, Delete) |
| `frontend/src/features/chats/SessionList.tsx` | `SessionsSection` / `SessionList` / `SessionSectionHeader`, config menu, filters, load-error banner, empty states |
| `frontend/src/features/chats/SessionGrid.tsx` | `SessionGrid`, `SessionGridCell`, titlebar, span/column calculation, cell body renderer registry |
| `frontend/src/features/chats/index.ts` | Public exports of the chats feature |
| `frontend/src/pages/ChatsPage.tsx` | Default export `/chats`: Sessions section as a full-height list view |
| `frontend/src/pages/ChatDetailPage.tsx` | Default export `/chats/:chatId`: real streaming conversation, provider notice, stop/retry |
| `frontend/src/pages/GridPage.tsx` | Default export `/grid`: renders `SessionGrid`, redirects when < 2 sessions |

## Shared contract (`@shared/domain/sessions`)

Constants: `SESSION_COLLECTION = 'sessions'`, `SESSION_READ_STATES_KV_KEY = 'sessions:read-states'`,
`SESSION_READ_VISIBILITY_KV_KEY = 'sessions:read-visibility'`, `SESSION_COMMANDS`, `SESSION_EVENTS`,
`SESSION_STATUSES`, `SESSION_STATUS_PRIORITY` (`answer-required:0 … idle:9`), `SESSION_STATUS_LABELS`,
`SESSION_STATE_PILL_LABELS`.

Types: `SessionStatus`, `SessionExecutionLocation`, `SessionType`, `SessionUnreadSource`,
`SessionPullRequestFact`, `SessionRecord`, `SessionReadState`, `SessionReadStatesResponse`,
`SessionListResponse`, `CreateSessionParams/Response`, `UpdateSessionParams/Response`, `SendMessageParams/Response`,
`SessionMessageRecord`, `SessionMessagesResponse`, `SessionModelInfo`, `SessionsModelsResponse`,
`RenameSessionResponse`, `ArchiveSessionResponse`,
`ForkSessionResponse`, `AbortSessionResponse`, `DeleteSessionResponse`, `ResumeSessionParams/Response`,
`SetSessionModeParams/Response`, `SetSessionReadStateResponse`,
`SetSessionReadStatesResponse`, `GetSessionResponse`, `SessionStateResponse`, `ChatEventType`.
`NO_MODEL_PROVIDER_MESSAGE = 'No model provider configured. Add an API key in Settings → Model providers.'`.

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
| `create_session` / `sessions.create` | `cwd`, `title?`, `prompt?`, `session_type?`, `workspace_id?`, `repository_id?`, `model?`, `model_id?`, `attachments?`, `execution_location?`, `request_id?`/`client_request_id?` | `{ session_id, session }` (uuid, `status: 'idle'`, `hasUnread: false`; default `modelId` = active model or first model of an enabled provider with an API key; when `prompt` is present the title derives from it and the engine starts a run) | `session_created` (+ `session_event` `session.created`, then real engine events) |
| `update_session` / `sessions.update` | `session_id`, `title?`, `model`/`model_id?`, `workspaceId?`, `cwd?`, `pinned?`, `archived?` | `{ session_id, session }` | `session_updated` (+ `session.title_changed`) |
| `send_message` / `sessions.send_message` | `session_id`, `text`/`content`, `model`/`model_id?`, `workspaceId?`, `attachments?`, `mode?` | `{ session_id, run_id, user_message_id, assistant_message_id, model_id, model, status: 'running' }`; resolves requested/session/active/first model; throws `no_model_provider` with `NO_MODEL_PROVIDER_MESSAGE` or `invalid_model` when unusable; clears trailing error messages before a retry; starts a real LLM run via the engine | `session_updated` (`working`), `session_event` frames, `session_updated` on completion/failure/abort |
| `sessions.models` / `sessions.active_model` | — | `{ models: [{ id, name, provider, description }], active_model }` / `{ model_id }` from enabled providers with API keys | — |
| `sessions.list` / `sessions.get` / `sessions.delete` / `sessions.abort` / `sessions.list_messages` | aliases of their snake_case counterparts (`list_messages`, `get_session_history` also registered for history) | same | same |
| `delete_session` / `remove_session` / `sessions.delete` | `session_id` | `{ session_id, deleted }` (cancels an active run, removes record + read state + visibility, clears fork parent) | `session_deleted`, `session_deletion_succeeded`, `general_chat_sessions_changed` |
| `rename_session` | `session_id`, `title` (trimmed, empty → error `Rename needs a name`) | `{ session_id, title, session }` | `session_renamed`, `session_event` `session.title_changed` |
| `archive_session` | `session_id`, `archive?` / `restore?` | `{ session_id, archived, session }` | `session_archived` / `session_restored`, `session_event` |
| `restore_session` | `session_id` | `{ session_id, archived: false, session }` | `session_restored`, `session_event` |
| `fork_session` | `session_id`, `title?` | `{ session_id, forked_from_session_id, session }` (new id, `forkedFromSessionId`, `parentSessionId`, idle/unpinned/not archived; copies messages) | `session_created` (+ `session_event`) |
| `abort_session` / `sessions.abort` | `session_id` | `{ session_id, aborted: true }`; cancels the active engine run (AbortController aborts the upstream LLM request; partial assistant message persisted `interrupted`, running tool messages `cancelled`) and sets `isRunning:false`, `status:'interrupted'` | `session_updated`, `session_event` status `aborted` + `idle { interrupted: true }`, `session.aborted` |
| `resume_session` | `session_id`, `include_history?`, `request_id?` | `{ session_id, session, request_id? }`; clears `isLoading`/`isRunning`, and resets an interrupted session back to `idle` (`wasInterrupted:false`) | `session_resumed` (`{ session_id, session, request_id? }`), `session_updated` |
| `set_session_mode` | `session_id`, `mode` (empty → error `mode is required`) | `{ session_id, mode, session }` (`currentMode` patched) | `session_mode_changed` (`{ session_id, mode, session }`) |
| `get_session_read_states` | — | `{ states: SessionReadState[] }` (default `is_read = !hasUnread` for sessions without a stored state) | — |
| `set_session_read_state` | `session_id`, `is_read`, `host_id?` | `{ session_id, is_read }` | `session_read_state_set` |
| `set_session_read_states` | `states: [{ session_id, is_read, host_id? }]` | `{ states }` | `session_read_state_set` per state |
| `set_session_read_visibility` | `session_ids: string[]`, `republished?` | `{ session_ids, republished }` | — |
| `set_session_pinned` | `session_id`, `pinned` | `{ session_id, pinned, session }` | `session_updated` |
| `mark_all_sessions_read` | — | `{ states }` | `session_read_states` |

Error codes: `invalid_params`, `session_not_found`, `no_model_provider`, `invalid_model`. All messages are original
wording where present. Messages are persisted by the engine into `records` collection `messages` as
`{ id, sessionId, role, content, kind, toolName?, toolCallId?, arguments?, result?, success?, status?, modelId?, attachments?, createdAt }`;
`list_session_messages` reads that collection (plus legacy `session_messages`). No demo sessions/messages are seeded.

## Real streaming engine (`backend/src/engine/**`)

`backend/src/commands/sessions.ts` creates one `createAgentEngine({ db, broadcast, onRunStateChange })` instance.
`startRun(sessionId, text, options?)` stays synchronous and returns `{ runId, userMessageId, assistantMessageId, modelId }`,
then runs asynchronously:

1. Resolve provider/model from `records` collection `model_providers` (fields per RUNTIME-SPEC §3, `providerId::model` ids;
   `resolveProviderForModel` from `backend/src/llm/index.ts` is preferred via safe dynamic import when present).
   Missing provider or unknown model writes an error assistant message (`kind:'error', status:'error'`) and broadcasts
   `error` + status `idle` — never a fake reply.
2. Load session history from `messages` (user/assistant text turns, last 40) plus a system prompt and stream with
   `stream: true`: OpenAI-compatible `POST {baseUrl}/chat/completions` SSE (delta content + `tool_calls`) and Anthropic
   `POST {baseUrl}/v1/messages` SSE (`content_block_delta` text/`input_json_delta`, `tool_use`).
3. Persist assistant messages per round: streaming deltas update the message row and broadcast `message_delta`; each
   round's final text is persisted `complete` and broadcast as `message_completed`.
4. Tool loop: tool definitions/execution come from `backend/src/agent/tools.ts` (`TOOL_DEFINITIONS`,
   `executeTool(name, args, { workspacePath, workspaceId, db, signal })`) via dynamic import with a minimal local fallback
   (`backend/src/engine/toolsFallback.ts`: `read_file`, `write_file`, `list_dir`, `search_files`, `run_command`,
   `git_status`, `git_diff`, confined to the workspace path). Workspace root is resolved from the session's `workspaceId`
   (`records` `workspaces`) or `cwd`. Tool messages persist as `role:'tool', kind:'tool_call', status:'running'|'complete'|'failed'`
   and stream as `tool_call` / `tool_result`. Maximum 12 tool rounds; exceeding it emits an error.
5. Cancellation via `AbortController` aborts the upstream fetch; partial text is persisted `interrupted`, running tool
   messages `cancelled`, and status `aborted` + `idle { interrupted: true }` is emitted.
6. `onRunStateChange` patches the session record (`working` / `completed` / `failed` / `interrupted`) and broadcasts
   `session_updated`.

`session_event` envelope: `{ type:'session_event', session_id, event: { id, type, source_type, timestamp, kind, data } }`.
`event.type` uses the RUNTIME-SPEC names (`user_message`, `message_delta`, `message_completed`, `tool_call`,
`tool_result`, `status`, `error`); `event.source_type` retains the original dot name (`user.message`,
`assistant.turn_start`, `assistant.message_delta`, `assistant.message`, `tool.execution_start`,
`tool.execution_complete`, `assistant.turn_end`, `session.abort`, `session.error`, `session.idle`). `status` data carries
`phase: 'turn_start' | 'turn_end' | 'aborted' | 'idle'`; `idle` may carry `interrupted: true`. The first text round uses
the reserved `assistantMessageId`, later rounds get fresh `msg_<uuid>` ids. Tool call data: `{ toolCallId, toolName,
arguments, turnId }`; tool result data: `{ toolCallId, toolName, turnId, success, result: { content, error? }, error? }`.

Frontend also consumes (`frontend/src/stores/sessionStore.ts` `onServerEvent`):
`general_chat_sessions_list` (`{ sessions, states? }`), `general_chat_sessions_changed` (refresh),
`session_created`, `session_updated`, `session_renamed`, `session_archived`, `session_restored`,
`session_deleted`, `session_deletion_succeeded`, `session_read_states`, `session_read_state_set`,
`session_resumed`, `session_mode_changed`, `session_title_updated`, `session_metadata_updated`,
`session_working_directory_changed`, `session_event` (`session.title_changed`, `session.archived`,
`session.restored`, `session.aborted`). Socket `open` triggers a forced refresh.
List-affecting backend mutations (`create_session`, `delete_session`, `rename_session`, `archive_session`,
`restore_session`, `fork_session`) broadcast `general_chat_sessions_changed` so all clients refresh.
Request/response events matching the bundle: `get_session_read_states` with a string `request_id` replies to the
caller via `ctx.send` with `{ type: 'session_read_states', request_id, states }` while still returning `{ states }`
as command data; `set_session_read_state` broadcasts `{ type: 'session_read_state_set', session_id, is_read }` and,
when given `request_id`, sends the requester `{ type: 'session_read_state_set', session_id, request_id, is_read }`.
`rename_session` broadcasts `session_title_updated { session_id, title }` and
`session_metadata_updated { session_id, title, updated_at }` (and sends `session_rename_error { session_id, message }`
to the caller on failure); `update_session` broadcasts `session_title_updated` / `session_metadata_updated` for a
title change and `session_working_directory_changed { session_id, cwd }` for `cwd`.

## Frontend store (`frontend/src/stores/sessionStore.ts`)

`sessionStore = createStore<SessionStoreState>(initialState, 'SessionStore')`. State:
`sessions: Map<string, SessionRecordState>`, `activeSessionId`, `loaded`, `loading`, `loadError`, `lastLoadedAt`,
`readStates: Map<string, SessionReadState>`, `repositoryNames: Record<repositoryId, name>` (loaded via
`list_repositories` in parallel with the session list), `workspaceNames: Record<workspaceId, name>` (loaded via
`list_workspaces`, used for grouped session labels when a session has no `repositoryId`), `viewMode` (`grouped|flat|state|environment`, default
`grouped`), `sortMode`
(`activity|creation|status|alphabetically-asc|alphabetically-desc`), `statusFilters`, `pullRequestFilters`,
`environmentFilters`, `sourceFilters`, `detailFields` (`project|branch`), `hiddenSessionIds`, `collapsedIds`
(per-session nested collapse), `collapsedSectionIds`, `gridSelectedIds`, `pendingNavigationPath`,
`editingSessionId`, `renameBlurGuardId`, and real chat state:
`messagesBySession: Map<sessionId, ChatMessage[]>`, `messagesLoaded`, `messagesLoading`, `messagesError`,
`runningSessions`, `sendErrors`, `lastUserMessage`, `models: SessionModelInfo[]` (from `sessions.models`),
`activeModelId`, `modelsLoaded`.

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
- Real chat: `loadSession(id)`, `loadSessionMessages(id, force?)`, `sendMessage(id, text, { modelId?, mode?,
  workspaceId?, attachments? })` (stores `sendErrors`/`lastUserMessage`, returns `{ ok, error? }`),
  `retryLastMessage(id)` (drops trailing error bubbles and resends last user text), `abortRun(id)` (= `abortSession`,
  settles streaming/tool rows locally), `loadModels(force?)`, `applyChatEventToSession(id, event)`.
  `features/chats/chatEvents.ts` holds `normalizeStoredMessages` and the `applyChatEvent` reducer (handles both spec
  names and legacy dot names: deltas, tool cards, status transitions, errors, title changes). Provider events
  (`model_provider_upserted`, `model_provider_deleted`, `active_model_changed`) refresh models; `status idle` triggers a
  forced message reload to reconcile with persisted state.

Hooks/selectors: `useSessionStore(selector)`, `selectVisibleSessions(state)`, `getSession(id)`,
`getActiveSession()`, `getFilterState(state)`, `hasActiveSessionFilters` re-export.

## Feature components

- `SessionsSection({ onSelectSession?, onNewSession?, onOpenInGrid?, onArchiveSession?, onDeleteSession?, className?,
  showHeader?=true, showNewSessionButton?=false, emptyMessage? })` — renders the original sidebar Sessions
  section markup (`data-sidebar-session-list`, sr-only `Sessions` heading, config trigger
  `data-testid="sidebar-session-configuration"`, optional `data-testid="sidebar-new-session"` button), load error
  banner, Pinned section, view-mode sections or flat rows, empty message. It calls `loadSessions()` on mount and
  reads all session UI state from `sessionStore`. The config menu mirrors the bundle: when more than one session is
  visible it offers `Open in grid` (or `Open the first 6 sessions in grid` when more than 6), which calls
  `openSessionsInGrid(ids)` and then `onOpenInGrid` (or a history push to `/grid` when omitted); when sections exist
  it offers `Collapse all` / `Expand all` (toggles every visible section id); then `Mark all as read`. `redo-01` can
  mount it directly in the sidebar; pass `onSelectSession` that calls `sessionActions.openSession(id)` and navigates
  to `/chats/:id`.
- `SessionList` — alias of `SessionsSection`.
- `SessionRow` — `li.group/ws[data-testid="quick-chat-session-row"]` + `button[data-sidebar-row]`; double-click or
  F2 renames inline (`renameSession`, empty title blocked); right-click / ContextMenu / Shift+F10 opens
  `SessionContextMenu`; Enter selects; ArrowLeft/Right collapse/expand nested rows; Ctrl/Meta/Shift+Delete deletes.
- `StatusMark({ status, unread?, plain?, showIdleStatusLabel?, className? })` — indicator SVG with
  `data-session-status-mark=<status>` / `data-indicator-kind=<kind>` and aria-label from `getStatusAnnouncementLabel`.
- `SessionGrid({ sessionIds, onCloseCell, className? })` — grid of session cells, 60-track columns with spans
  from `computeGridColumnSpans`, column count from `computeGridColumnCount(width, count)` (360 px threshold, max 6),
  titlebar (`data-testid="session-grid-cell-titlebar"`), cell attributes `data-workspace-id`, `data-session-id`,
  `data-session-grid-id`, remove button (`id=getGridRemoveButtonId(id)`,
  `aria-label="Remove <name> from grid. Session <position> of <count>."`). Cell body defaults to a compact preview;
  redo-09 can plug the real conversation with
  `registerSessionGridCellBody((session, { isFocused }) => <Conversation ... />)`.
- `SessionSectionHeader({ label, headingId, expanded, onToggle })` — shared disclosure header; repository groups
  in `grouped` mode render the original folder-icon group row (`data-testid="repository-group-row"`, folder icon
  switches to chevron on hover) using resolved repository names.
- `sessionPresentation.ts` projection: `projectSessions(sessions, viewMode, sortMode, filters)` filters archived
  and hidden external ids, extracts Pinned (`pinnedOrder` then `updatedAt`), groups the rest:
  `grouped` by `repositoryId ?? workspaceId ?? 'No repository'` (label from `repositoryNames` for repository ids,
  `workspaceNames` for workspace ids, falling back to the raw key), `state` (`Needs attention`, `Working`, `Unread`,
  `Idle`), `environment` (`Local`, `Cloud`, raw location), `flat` single `Sessions` section.
  Filters: status (`needs-attention`, `unread`, `working`, `done`), PR (`draft|open|merged|closed|none`),
  environment (`local|cloud`), origin (`desktop|cli|automation`). Empty messages:
  `No sessions yet` / `No sessions match these filters`.

## Pages and routing

- `/chats` → `ChatsPage` (default export): full-height scroll area containing `SessionsSection` with header and
  `New session` button (`/new`); row click calls `sessionActions.openSession(id)` and navigates to
  `/chats/${encodeURIComponent(id)}`. Archive/Delete menu actions call the store actions. Lists real persisted
  sessions only (`No sessions yet` empty state).
- `/chats/:chatId` → `ChatDetailPage` (default export): loads session/messages/models on mount, renders
  `ConversationTimeline` with live streaming deltas and tool cards from the store, shows Stop while running, a
  no-provider notice with `Open Settings → Model providers` (stores `copilot:settings:active-tab=model-providers`,
  navigates `/settings`, dispatches `copilot:open-settings-tab`), send-error banner with Retry, and sends
  `location.state.initialPrompt` once (skipped when `create_session` already started the run). The page root is a
  flex row: main conversation column plus `RightPanel({ sessionId })`; the header toggle is
  `RightPanelToggle({ tab: 'changes', testId: 'conversation-panel-toggle' })` from `@/features/rightPanel`
  (owned by feat-12, subsystem `docs/subsystems/12-right-panel.md`).
- `/grid` → `GridPage` (default export): reads `gridSelectedIds` + `sessions`; waits for `loaded`; when fewer than
  2 valid sessions exist, `<Navigate replace>` to `pendingNavigationPath ?? (/chats/:id | '/')`; otherwise renders
  `SessionGrid`. Removing a cell with ≥ 2 remaining keeps grid selection; like the bundle, focus moves to the
  neighbour (previous, else next) remove button only when the removed cell's remove button held focus; otherwise
  `setGridSelection(remaining)` triggers the redirect. All grid sessions are marked read when focused.

## Verification

- `npx tsc -p shared/tsconfig.json --noEmit` — no errors in `domain/sessions.ts` (one pre-existing unrelated error
  in `domain/flags.ts`).
- `npx tsc -p backend/tsconfig.json --noEmit` — no errors in `commands/sessions.ts`.
- `npx tsc -p frontend/tsconfig.json --noEmit` — no errors in `features/chats/**`, `stores/sessionStore.ts`,
  `pages/ChatsPage.tsx`, `pages/GridPage.tsx`.
- Fake LLM SSE smoke (`:memory:` DB, OpenAI-compatible SSE): `sessions.models` lists provider models and active model;
  `send_message` streams `user_message` → status `turn_start` → `message_delta` × 4 → `message_completed` → status
  `turn_end` → `idle`, persists user + assistant messages (`status: complete`) and sets session `completed`; a tool
  round calls `read_file` against the workspace, emits `tool_call` / `tool_result` with file content, persists the tool
  message and completes in 2 LLM rounds; a 401 API error emits `error` + `idle` and persists an error message;
  `abort_session` during streaming emits `aborted` + `idle { interrupted: true }` and persists partial text as
  `interrupted`; no-provider DB rejects `send_message` with `no_model_provider`, `sessions.models` is empty, and
  `create_session({ prompt })` persists an error message without any fake reply. Anthropic SSE adapter smoke passed
  (tool_use + text_delta, 2 calls).
- Real backend WS E2E: fresh DB returns 0 sessions; `upsert_model_provider` → `set_active_model` → `sessions.models`
  → `send_message` streams frames; frontend `applyChatEvent` fold matches persisted messages; session list shows
  `completed`.
- Headless Edge UI E2E: `/chats/:id` renders header title, sends a message via composer, streams `UI response!` into
  the timeline; deleting the provider reload triggers the no-provider notice, send error banner with Retry and
  settings shortcut; `/chats` lists the real session.
- `npm run build` succeeds; `tsc --noEmit` has no errors in owned files.

## Known limits / integration

- Row context menu `Resume session`, `Share as secret gist…`, `Continue in Project/cloud`, copy submenu and bulk
  action menu are not implemented (no owning backend in this slice); original labels are documented in
  `docs/research/08-chats.md`.
- Drag-and-drop reordering, nested fork trees and workspace rows in the sidebar are out of scope (redo-01/11).
- `session_created` etc. are broadcast to all sockets; `wsInvoke` responses use the standard flat envelope; the
  read-state command returns its result both as command data and through `session_read_state_set` broadcasts.
- `GridPage` only lays out standalone sessions; workspace grid cells depend on redo-11 (`workspaces` state).
- The bundle grid entry ids are `command-<sessionId>` for standalone sessions and raw workspace ids; the rebuild
  stores plain session ids in `gridSelectedIds`.
- Grid cell titlebar in the bundle also hosts execution-location badge, Run/Stop (workflow triggers) and open-in
  menu actions; those depend on workflow/workspace state outside this slice and are not rendered.
