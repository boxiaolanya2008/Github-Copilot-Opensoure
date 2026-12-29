# 08 — Sessions / Chats list & Grid (research)

Source slice (read-only): `github-app-no-soure/files/github-exe-extracted/assets/`

| Asset | Size | Role |
|---|---:|---|
| `ChatsView-D3Xu1TvN.js` / `ChatsView-Bxe0P3Z6.js` | 18,594 B | Chat tab shell rendered under `/chats`, receives `ChatSessionSlot` context |
| `ChatSessionShell-DQaf0MOT.js` / `ChatSessionShell-CjiH0B3U.js` | 7,836 B | Resolves active/display session, title bar, slot provider |
| `ChatSessionSlot-Btw60JUV.js` | 202 B | Context holding `{ conversation, chat }` for `ChatsView` |
| `SessionGridView-C6fMpyig.js` | 21,379 B | `/grid`: multi-session grid, title bars, remove buttons, column spans |
| `sessionStatusModel-B2IFbxg5.js` | 8,500 B | Status priority, facts, trailing layout, status edge marks |
| `sessionInboxStore-34lQR2Z5.js` | 2,304 B | Inbox presentation timing + resolved items (`github-inbox-nudge`) |
| `sessionDisclosure-CTf4nkfc.js` | 1,199 B | Nested-session disclosure chevron (`aria-label`: Expand/Collapse nested sessions) |
| `chatTitleStyles-Cwhb2dch.js` | 13,866 B | Header title styles, `chat-header-title`, canvas split classes |
| `pendingWorkspaceSessionRequest-BAO1LAO5.js` | 1,253 B | Builds `create_session` payload from pending workspace request |
| `sidebarStore-B3Txerv4.js` | 125 B | Re-export shim of `useSidebarStore`, `CLI_SESSIONS_DAYS_OPTIONS` |
| `useChatSessionTitleMenu-C8P4-H4-.js` | 39,299 B | Session title menu (Copy session ID / Rename / Archive / Delete / …) and chats view routing |
| `useWorkspaceContextMenuConfig-B5bMS-ns.js` | 26,563 B | Session row context menu + bulk actions menu labels |
| `App-CadoFbyw.js` | 1,296,576 B | Sidebar Sessions section, row primitives (`SidebarListItem`), config menu, filters |
| `useWebSocketTransport-B_zITPWP.js` | 3,996,615 B | `SessionStore`, `SessionGridStore`, `SessionTreeCollapseStore`, `SidebarStore`, wire handlers |
| `router-CRF5z5Cx.js` | 209,729 B | Routes: `chats`, `chats/:chatId` → `ChatsView`; `grid` → `SessionGridView` |
| `status-badge-ORzj-SsT.js` | 44 B | Re-export shim |

## Original DOM / wording extraction

### Sidebar "Sessions" section (`App-CadoFbyw.js`)

- Container: `data-sidebar-session-list=""`, `class="relative flex flex-col"`.
- Header row: `class="group flex items-center pl-4 pr-3"`, `sr-only` `<h3 id="sidebar-sessions-heading">Sessions</h3>`,
  visible `Sessions` = `span.flex-1.text-caption.leading-caption.font-medium.text-muted`, configuration trigger
  `button[data-sidebar-session-configuration]`.
- Empty text: `No sessions`, `No sessions yet`, `No sessions found`, `No sessions match these filters`.
- Load error banner (`dce`): `Couldn't load sessions` / `Something went wrong loading your sessions.` /
  button `Try again` (`aria-label`: `Try again, reload sessions`, retrying: `Retrying…` / `Retrying, reloading sessions`).
- Section header (`C3` / `d7`): `li.group.mt-4.block.first:mt-0` → `section` → header button
  `group/section-disclosure group/section-disclosure-header flex min-w-0 w-full cursor-default items-center gap-1 rounded-small text-left text-caption leading-caption font-medium text-muted`.
  Pinned section label: `Pinned`.
- List: `ul.m-0.flex.list-none.flex-col.px-2.py-0`; empty rows: `li.px-2.py-2.text-body-ui.text-muted`.
- Quick-chat group (`__quick-chats__`) header exposes `New chat`, `Archive all chats`,
  `Delete older than 7 days`, and `No chats` when empty.

### Session row (`SidebarListItem` `t6` + `L5` + `action-list` `Item`)

- Outer `<li>`: `group/ws flex min-w-0 items-center`, `data-session-id`, `data-testid="quick-chat-session-row"`,
  `data-bulk-selection-id`, `data-bulk-selection-kind="standalone"`, `data-bulk-selection-name`.
- Inner `<button>`: `data-sidebar-row`, `data-session-drag-handle`, `data-selected`,
  grid content class (`relative grid min-w-0 flex-1 cursor-default rounded-medium px-2 text-left text-default
  grid-cols-[1fr] has-data-leading-visual:grid-cols-[auto_1fr] has-data-trailing-visual:grid-cols-[1fr_auto]
  has-data-leading-visual:has-data-trailing-visual:grid-cols-[auto_1fr_auto]`,
  `data-[selected=true]:bg-control-transparent-selected`, `hover:bg-control-transparent-hover`,
  `focus-visible:outline-focus-default focus-visible:outline-2 focus-visible:-outline-offset-1`),
  content override `min-h-7 py-1`, inline `paddingLeft: 8 + depth*20` for nested rows.
- Leading visual (`data-leading-visual`): `flex size-5 shrink-0 items-center justify-center text-muted`;
  unread dot `data-agent-unread-dot`; nested disclosure absolute overlay with
  `group-hover/ws` / `group-focus-visible/ws` visibility (`sessionDisclosure`), label
  `Expand nested sessions` / `Collapse nested sessions`.
- Trailing visual (`data-trailing-visual`): own-window indicator `data-testid="sidebar-own-window-indicator"`
  + status edge `data-session-trailing-status` → `data-session-status-edge="status"`.
- Title fallback: `New session` (also `New chat` → normalized to `New session` in header); `Untitled chat` appears
  for quick chats without a title elsewhere.
- Detail row: `data-testid="session-detail-row" class="-mt-0.5 overflow-hidden whitespace-nowrap text-body-small text-muted"`.

### Session context menu (`useWorkspaceContextMenuConfig` + title menu)

Labels from source: `Open in new window`, `Resume session`, `Pin` / `Unpin`, `Show in <file manager>`,
`Share as secret gist…`, `Continue in cloud`, `Open pull request`, `Open in browser`,
`Continue in Project`, `Rename`, `Mark as read` / `Mark as unread`, `Copy session ID`, `Archive`,
`Delete`, `Discard draft session`, `Back to main window`, `Copy path`, `Restore`.
Bulk labels: `Pin N sessions`, `Unpin N sessions`, `Send message…`, `Mark as read`, `Mark as unread`,
`Open in grid`, `Move N sessions to section`, `Create new section`, `Archive N sessions`, `Delete N sessions`,
`Create nested session`, `Detach session`.
Menu popup width classes: `w-fit min-w-[220px] max-w-[320px]`; item class
`rounded-medium flex min-h-7 cursor-default px-2 py-1 outline-none select-none`.

### Sections config menu (`ace`)

- `Group by` options: `Repository` (grouped), `Last updated` (flat), `Status` (state), `Environment` (environment).
- `Sort by` options: `Last activity`, `Created`, `Status`, `Name (A-Z)`, `Name (Z-A)`.
- `Show` toggles: `Repository`, `Branch` (detailFields `project`, `branch`).
- `Filters` groups: `Status` (`Needs attention`, `Unread`, `Working`, `Done`),
  `PR` (`Draft`, `Open`, `Merged`, `Closed`, `No PR`), `Environment`, `Origin` (`Desktop`, `CLI`, `Automations`).
- Actions: `Reset filters`, `Collapse all` / `Expand all`, `Mark all as read`,
  bulk `Open in grid` / `Open the first 6 sessions in grid`.

### Status model (`sessionStatusModel-B2IFbxg5.js`)

Priority order: `answer-required` 0, `failed` 1, `interrupted` 2, `paused` 3, `working` 4, `loading` 5,
`completed` 6, `merge-ready` 7, `agent-merge-updates` 8, `idle` 9.
`withWorkingPriority` promotes to `working` when working outranks the given status.
Effective status: `loading → working`; `merge-ready → completed` only when unread; `agent-merge-updates` and `idle`
render nothing; `answer-required/failed/interrupted/paused/working/completed` render themselves.
Facts order: `pull-request`, `location`, `schedule`, `workflow`, `own-window`, `pinned`.
Surfaces: `folder`, `tab`, `sidebar-row`, `working-list`, `palette`, `recent`, plus `grid`.
Hover slots: `sidebar-row → label`, `working-list → actions`, `palette/recent → null`.
Width threshold 240 px; wide shows 2 facts, narrow 1.
Hover slot CSS classes (`ws`, `composer-list-row`, `side-chat-row`, `task-row`, `shell-row`) are copied verbatim
into `SESSION_TRAILING_SLOT_CLASSES`.
Status labels: state pills (`Idle`, `Working`, `Failed`, `Done`, `Agent merge`, `Needs input`,
`Ready to merge`, `Interrupted`, `Paused`, `Loading`); announcements (`Unread result`, `Working`, `Failed`,
`Needs input`, `Interrupted`, `Paused`, `Loading`, `Idle`); indicators
(`running`, `needs_input`, `merge_ready`, `unread`, `interrupted`, `paused`, `failed`, `idle`).

### SessionGridView (`SessionGridView-C6fMpyig.js`)

- Root: `data-testid="session-grid"`, `class="flex h-full min-h-0 flex-col overflow-hidden bg-default"`;
  `<h1 class="sr-only"><count> sessions</h1>`; scroll wrapper `min-h-0 flex-1 overflow-y-auto overflow-x-hidden`;
  grid `-ml-px -mt-px grid h-full` `data-testid="session-grid-cells"` with
  `gridTemplateColumns: repeat(60, minmax(0, 1fr))`, `gridAutoRows: minmax(320px, 1fr)`.
- Columns: `min(6, sessionCount, max(1, floor(width / 360)))`; spans computed on 60 tracks:
  base `60 / columns`, last `count % columns` cells get `60 / remainder`.
- Cell: `data-testid="session-grid-cell"`, `data-session-id`, `data-session-grid-id`,
  `flex min-h-0 min-w-0 flex-col overflow-hidden border-l border-t border-muted bg-default`, `gridColumn: span N`.
- Titlebar: `data-testid="session-grid-cell-titlebar"`, `flex h-11 shrink-0 items-center border-b border-muted pr-1.5`
  + `pl-[var(--content-leading-inset)]` for the first column / `pl-3` otherwise, `data-content-leading-inset`,
  `data-window-caption-padding`; `<h2 class="min-w-0 flex-1 truncate pr-2 text-body-medium font-medium text-default" data-tauri-drag-region>`;
  remove button `id="session-grid-remove-<encodeURIComponent(id)>"`, `aria-label="Remove <name> from grid. Session <position> of <count>."`,
  description `Remove from grid`.
- Remove with remaining ≥ 2 keeps grid and focuses neighbor remove button; otherwise sets selection to the remaining
  list (1 → `/chats/:id`, 0 → `/` or pending navigation path).
- Grid state (`SessionGridStore`): `selectedWorkspaceIds` max 6, add keeps last 6 (`[...slice(-5), id]`),
  `pendingNavigationPath` cleared on add/remove/replace/set; `clearForNavigation(path)` keeps the path only when ≥ 2
  were selected.

### Wire contract discovered in transport

- `list_general_chat_sessions` → response/event `general_chat_sessions_list` with `sessions: [...]`.
  On change the server sends `general_chat_sessions_changed`, triggering a refresh.
- `session_created` `{ session_id, session, workspace_id?, request_id? }`;
  `session_deleted` `{ session_id, deletion_pending? }`; `session_deletion_succeeded` `{ session_id }`.
- `get_session_read_states` → `session_read_states` `{ request_id, states: [{ session_id, is_read, host_id?, updated_at? }] }`;
  `set_session_read_state` `{ session_id, is_read }` → `session_read_state_set` `{ session_id, request_id, error? }`;
  `set_session_read_visibility` `{ session_ids, republished? }`.
- `get_session_state` `{ session_id }`, `session_event` `{ session_id, event: { type, data? } }`,
  `session_history` / `session_history_chunk` (owned by redo-09/31).
- Session messages for `ChatDetailPage`: `list_session_messages` / `get_session_messages` (`{ session_id }` →
  `{ session_id, messages: [...] }`), reading both `messages` (engine `StoredMessage` rows) and `session_messages`
  (seed rows), normalized to `{ id, sessionId, role, content, kind, toolName?, toolCallId?, arguments?, result?,
  success?, status?, modelId?, attachments?, createdAt }`, sorted by `createdAt` then `id`, deduplicated by `id`.
- Other command names in bundle: `create_session`, `delete_session`, `rename_session`, `archive_session`,
  `restore_session`, `fork_session`, `abort_session`, `resume_session`, `set_session_mode`, `list_sessions`.
- Store names: `SessionStore`, `SessionGridStore`, `SessionGroupStore`, `SessionTreeCollapseStore`
  (`github` key `session-tree-collapse`), `SidebarStore`, `SidebarHiddenStandaloneSessionsStore` (`sidebar-hidden-chats`),
  `SessionInboxStore` (`github-inbox-nudge`, v3).

## Mapping: minified → rebuilt domain names

| Original minified | Rebuilt name | Notes |
|---|---|---|
| `A` status rank map | `SESSION_STATUS_PRIORITY` (`shared/src/domain/sessions.ts`) | same order 0..9 |
| `j`/`M` | `getSessionStatusPriority` / `applyWorkingPriority` | `sessionStatusModel.ts` |
| `F`/`L`/`I`/`R`/`z`/`H` | `effectiveSessionStatus` / `statusFromStatusLights` / `pickHighestPriorityStatus` / `pickHighestPriorityLight` / `aggregateSessionStatus` / `resolveSessionStatusMark` | 1:1 port |
| `B`/`V` | `buildPullRequestFact` / `buildSessionFacts` | fact order preserved |
| `U`/`W` | `resolveSessionTrailingLayout` / `resolveTrailingItems` | surfaces + width caps |
| `x` hover slot classes | `SESSION_TRAILING_SLOT_CLASSES` | verbatim classes |
| `N`/`P` | `HOVER_SLOT_DEFAULTS` / `SESSION_SURFACE_FACT_LIMIT` | label/actions slot, 2/1 facts |
| `E3` / `BE` | `buildRowTrailingState` equivalent (`SessionRow` + `StatusMark`) | uses `resolveSessionStatusMark` |
| `oq` / `KW` / `qW` / `Vce` | `resolveStatusIndicator` / `getStatusBadgeLabel` / `getStatusAnnouncementLabel` / `SESSION_STATE_PILL_LABELS` | wording verbatim |
| `t5` / `L5` / `t6` | `SessionRow` | `SidebarListItem` DOM contract + context menu |
| `O7` / `K5` / `cle` / `d7` | `SessionsSection` / `SessionList` / `SessionSectionHeader` | sidebar Sessions section and flat grouping |
| `ace` | `SessionsConfigMenu` | view/sort/show/filters/actions |
| `SessionGridView` `Le` / `ye` / `De` / `ve` | `SessionGrid` / `SessionGridCell` / `SessionGridCellTitlebar` | grid layout and remove controls |
| `Ae` | `computeGridColumnSpans` | 60-track spans |
| `Ne` | `computeGridColumnCount` / `useGridColumnCount` | width / 360 threshold |
| `Lw` (SessionGridStore) | `sessionStore.gridSelectedIds` + grid actions | max 6, final five kept on add |
| `X` (SessionStore) | `sessionStore` (`frontend/src/stores/sessionStore.ts`) | `Map` of sessions + read states |
| `Fht`/`m` delete_session send | `sessionActions.deleteSession` | optimistic remove + rollback |
| `Tkn` rename | `sessionActions.renameSession` | optimistic title + rollback |

## Deliberate adaptations (documented)

- `/chats` in the original renders `ChatSessionShell`/`ChatsView` (a chat shell) and redirects to `/` when no
  session fits. Per `docs/SPEC.md` routing table, this project's `/chats` route is `ChatsPage` (redo-08) and
  `/chats/:chatId` is `ChatDetailPage` (redo-09). `ChatsPage` therefore renders the original sidebar Sessions
  section DOM as a standalone list view; row click navigates to `/chats/:chatId`. `ChatsView`/`ChatSessionShell`
  tab shell belongs to redo-09's conversation surface.
- The original row context menu is wired to `session.delete` / `session.archive` command actions with
  confirmation dialogs; the rebuild calls the wire commands `delete_session` / `archive_session` directly and
  keeps the original menu labels/classes. `Resume session` is omitted in the row menu (no resume backend in this
  slice); `Restore` replaces `Archive` for archived rows.
- Sidebar config submenus (original uses nested floating menus) are flattened into one popup with the same
  labels and option groups.
- Sidebar workspace/repository rows, custom groups and drag-and-drop reordering belong to redo-11 / redo-01;
  this slice implements standalone session rows, the Pinned section, view/sort/filter projection and the grid.
- `SessionInboxStore` (presentation timing, resolved inbox items) is not used by the session list; no consumer
  in this slice.

## T12 bundle cross-check and gaps closed

Re-grepped `SessionGridView-C6fMpyig.js`, `ChatsView-D3Xu1TvN.js`, `ChatSessionShell-DQaf0MOT.js`,
`useWorkspaceContextMenuConfig-B5bMS-ns.js`, `App-CadoFbyw.js`, `useWebSocketTransport-B_zITPWP.js`, `run-DkIZtJt9.js`
and `composer-DIv7Hazy.js`.

- Grid cell (`ye` in `SessionGridView`): root attributes are `data-testid="session-grid-cell"`,
  `data-workspace-id=<sessionId>` (standalone), `data-session-id`, `data-session-grid-id=<gridId>`,
  `data-testid="session-grid-cell-titlebar"` titlebar with `leading` slot. Grid entry ids are
  `command-<sessionId>` for standalone sessions and raw workspace ids (`Fw` parse); `SessionGridStore.selectedWorkspaceIds`
  holds them (max 6). Removal in the grid component: when ≥ 2 remain, only if the remove button of the removed cell had
  focus does it queue `selectedWorkspaceIds[t-1] ?? selectedWorkspaceIds[t+1]` and focus that remove button after
  layout (`document.getElementById("session-grid-remove-<encodeURIComponent(id)>")`).
- Config menu (`App-CadoFbyw.js`): `Open in grid` is rendered only when more than one session is visible and switches
  its label to `Open the first 6 sessions in grid` when count > 6; `Collapse all` / `Expand all` is rendered when
  collapsible sections exist (`allGroupsExpanded` chooses label; clicking collapses/expands every section);
  `Mark all as read` always present. Empty sessions text in the sidebar list is
  `div.pl-4.pr-3.pt-2.pb-4.text-body-ui.text-muted` with `No sessions found` (filtered/search) or `No sessions yet`.
- Extra wire commands found in transport/composer: `resume_session` (`{ session_id, include_history, request_id?,
  defer_older_history?, explicit_local_retry?, retry_parked_results?, continue_without_agent? }`, answered by
  `session_resumed` / `session_resume_failed` / `session_resume_cancelled` frames with `request_id` + `session_id`),
  `set_session_mode` (`{ session_id, mode }`, broadcast/event `session_mode_changed`), `remove_session` (listed in
  agent tool permission sets beside `delete_session`). `fork_session` accepts `to_event_id?`; `archive_session` and
  `restore_session` take `{ session_id }`; `delete_session` takes `{ session_id }` and is sent optimistically
  (`Fht` removes the session locally before the server ack). `general_chat_sessions_changed` is the server-side
  refresh signal for the list.
- Rebuild fixes: `SESSION_COMMANDS.resumeSession` / `setSessionMode` / `removeSession` and `SESSION_EVENTS.resumed` /
  `modeChanged` added; backend handlers + `general_chat_sessions_changed` broadcasts on list-affecting mutations;
  `SessionGrid` cell attributes and remove-focus-neighbour behaviour; config menu dynamic grid label +
  `Collapse all` / `Expand all`; empty-state class aligned with `App`.
- Still adapted (not in this slice): workspace grid cells, grid titlebar execution badge / Run-Stop triggers /
  open-in menu, `/chats` shell (`ChatsView`/`ChatSessionShell` is redo-09's conversation surface per SPEC routes).
