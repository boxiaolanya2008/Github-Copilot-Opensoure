# Research 08 — Chats, Sessions & Conversation Shell

Scope: session/chat views, session shell, session grid, session status model, session facts, title/perf helpers,
session inbox nudge store, session debug logs, and related session settings from the extracted bundle
`github-app-no-soure/files/github-exe-extracted/assets/`. All source files were treated as read-only data.

## 1. Scope & examined files

| Chunk | Bytes | Role | Key exports / observations |
|---|---:|---|---|
| `ChatsView-Bxe0P3Z6.js` | 67 | Re-export shim | re-exports `ChatsView` from `ChatsView-D3Xu1TvN.js` |
| `ChatsView-D3Xu1TvN.js` | 18,594 | Workspace chat view with tab shell | multi-tab pane (`Ae` tab component), tab kinds for terminal, browser, files, my work, library, canvas, workflow run, issue/PR detail, branch run; tab add actions (`onAddTerminal`, `onAddBrowser`, `onAddMyWork`, `onAddAgents`, `onAddLibrary`, `onPlaceTab`) |
| `ChatSessionShell-CjiH0B3U.js` | 81 | Re-export shim | re-exports `ChatSessionShell` |
| `ChatSessionShell-DQaf0MOT.js` | 7,836 | Session page shell | variants `chats` / `home`; title normalization (`New chat` → `New session`); scratch-pad hints; My Copilot header; active-session sync; session slot provider |
| `ChatSessionSlot-Btw60JUV.js` | 202 | Session slot context | provides `{ conversation, chat: { rightPanelOwnerId, focusKey, emptyStateContent, mainContentTabsTitle } }` |
| `ChatPanel-CQdhw6-p.js` | 1,075 | Chat panel policy wrapper | `contentKind: chat`; full-height labels; add-menu action policy (`onAddSideChat`, `onAddFiles`, `onAddMyWork`, `onAddInsights`, `onAddPlan`, `onAddLibrary`) |
| `ChatPanelResizeHandle-BcqwgMXG.js` | 6,370 | Panel resize handle | drag-resize helpers for chat panels |
| `Conversation-DTjFx5aJ.js` | 269,263 | Conversation renderer | message rows/turn segments, tool-call folding, streaming rows, retry/resume, reasoning blocks, markdown media layout, cross-session forwarding |
| `SessionGridView-C6fMpyig.js` | 21,379 | Session grid view | responsive 1–6 column grid, remove-from-grid, grid focus state (`grid` / `row` / `none`), per-session workspace tabs, run controls, open-in menus, Create PR action |
| `SessionsSettingsView-CXUZDQcI.js` | 65,256 | Settings view (session behavior only) | Instructions, Agent merge instructions (Common / Review feedback / Conflicts / Assisted approval), Preferred model (Latest used / Preferred model / Global storage / Inside repository / Next to repository / Custom), Keep awake, extension consent rows |
| `StandaloneSessionPanel-GTsDDDHt.js` | 140,265 | Standalone session panel host | panel layout, pinned tabs, collapse on last tab close, `showMyCopilotTabs` variant |
| `sessionStatusModel-B2IFbxg5.js` | 8,500 | Status priority & facts model | status priority map, surface layout (`sidebar-row`, `palette`, `recent`), facts (pull-request, location, schedule, workflow, own-window, pinned) |
| `chatFacts-DSDVVmI0.js` | 663 | Re-export barrel | `PENDING`, `chatFacts`, `compactingAlone`, `hasActiveWork`, `installChatFacts`, `isPending`, `settled`, `turnOrCompacting`, `turnRuns`, `turnWorking`, `turnWorks`, `useChatFact(s)`, `useChatList(s)`, `useSessionActivities` |
| `chatTitleStyles-Cwhb2dch.js` | 13,866 | Chat title bar + perf probes | title/pirate actions, `[chat-responsiveness]` logging events (`composer_pointer_to_paint`, `switch_to_paint`, `event_loop_lag`) |
| `sessionDebugLogs-CqUKKMlJ.js` | 134 | Re-export shim | re-exports debug log helpers |
| `sessionDebugLogs-uzOhVcA9.js` | 12,721 | `/collect-debug-logs` command | usage help, path/sandbox parsing, secret gist upload copy, copy/open path actions |
| `sessionDisclosure-CTf4nkfc.js` | 1,199 | Nested session disclosure | labels `Expand nested sessions` / `Collapse nested sessions` |
| `sessionInboxStore-34lQR2Z5.js` | 2,304 | Session inbox nudge store | persisted key `github-inbox-nudge` v3; `presentations`, `resolvedItems` (cap 50), `reportedRunIds`, `lastInteractionAt` |
| `useConversationTaskOpener-Bff7rtj7.js` | 1,664,933 | Task opener aggregator (shared by many views) | conversation task lifecycle, pending-question/decision navigation, agent-loop UI state; only surface-level mapping done |
| `useConversationTaskOpener-Fs_o9AXK.css` | 1,461 | Shimmer / folded text CSS | rail-sweep shimmer keyframes, folded gradient mask |

Related chunks referenced from imports (not owned here): `ConversationLoadingIndicator-*`, `ConversationLoadingRow-*`,
`session-recovery-dialog-*`, `pendingWorkspaceSessionRequest-*`, `useChatSessionTitleMenu-*`, `composer-*` (worker-09),
`Store` layer (worker-05), `store-BUnuLOjE.js` session entity definitions (worker-05/29).

## 2. Architecture & behavior

### Session shell
- `ChatSessionShell` renders either the `home` variant (My Copilot header, title `My Copilot`) or the `chats` variant
  (session title from title menu, metadata, right panel owner).
- Title resolution: empty title falls back to `New session`; legacy `New chat` is mapped to `New session` when a real
  session id exists.
- Empty scratch-pad state cycles through a fixed list of onboarding hints (see §3).
- Shell keeps the active session in sync with the route/workspace session and opens the right panel on demand.
- The slot context (`ChatSessionSlot`) passes conversation + chat panel metadata to children.
- `ChatPanel` wraps `StandaloneSessionPanel` with a chat policy: `contentKind: 'chat'`, collapse on last tab close
  disabled, labels for resize/tabs/heading, and an add-menu policy that includes session references and side chats.

### Session status model
Statuses are ordered by urgency (lower number wins when combining):

| Status | Priority | Meaning |
|---|---:|---|
| `answer-required` | 0 | Session is waiting for the user to answer or approve |
| `failed` | 1 | Turn failed |
| `interrupted` | 2 | Turn cancelled/interrupted |
| `paused` | 3 | Agent paused |
| `working` | 4 | Agent running a turn |
| `loading` | 5 | Session/history loading |
| `completed` | 6 | Last turn finished |
| `merge-ready` | 7 | Associated PR is merge ready |
| `agent-merge-updates` | 8 | Agent merge produced new activity |
| `idle` | 9 | Nothing running |

- Unread sessions are presented as `answer-required` on list surfaces.
- Facts are attached to rows for pull requests (state, mergeReady, agentMerge), location category, schedule, workflow,
  own window, and pinned.
- Sidebar rows use width threshold 240px: wide surfaces show up to 2 facts, narrow show 1; hover swaps the inner
  content and restores facts on blur.

### Session grid
- Grid columns are computed from container width (clamped 1–6 columns) with `ResizeObserver`.
- Each cell hosts a session panel with its workspace tabs; users can remove a session from the grid without deleting
  it.
- Focus tracking distinguishes focused grid cell vs. row vs. none.

### Conversation rendering
- The 269KB `Conversation` chunk owns the timeline: user/assistant/tool/system rows, turn segments, tool-call folding,
  reasoning blocks, streaming placeholders and retry/resume flows.
- Row renderability rules hide internal metadata-only messages and system prompts; GitHub references, inspected
  elements and attachments are rendered inline.
- Loading rows are provided by `ConversationLoadingIndicator` / `ConversationLoadingRow`.

### Debug logs
- `/collect-debug-logs` supports three modes: default archive revealed in Finder/Explorer, `file [path]` at a
  destination, and `gist` (secret gist upload).
- Validates relative paths against a writable working directory; explains absolute paths when no cwd exists.

### Session inbox nudge store
- Persists resolved inbox items (`resolvedItems`, max 50), presentation timeline per session, reported run ids, and
  last interaction timestamp.
- v3 migration drops `elicitation` items, keeps only items with `report`, and normalizes missing maps.

## 3. UI, routes & user-visible copy

| Route | Screen | Copy / behavior |
|---|---|---|
| `/chats` | Session list | Header `Sessions`; search by title/model/id; status filter; `Grid view`; `＋ New session`; empty and error states |
| `/chats/:chatId` | Session shell | Session sidebar, editable title, status badge, model select, `Rename`, `Stop`, `Delete`, conversation timeline, composer |
| `/new` | New session | Title (optional), model, workspace, first prompt; creates session then opens `/chats/:id` |
| `/grid` | Session grid | `Session grid`; summary pills; hidden-from-grid list in localStorage; restore; cards link to `/chats/:id` |

Source copy preserved:
- `New session`, `My Copilot`, `Toggle panel`, `Remove from grid`, `Create PR`, `New project`, `Overview`
- Scratch-pad hints: `This session is your scratch pad. Try things here.`, `Sessions are a good place to think out loud.`,
  `Type / to explore session commands.`, `Pick a repository in the composer to reference its files with @.`,
  `Drop a document into a session to get a summary or analysis.`, `Need to write something? Describe it and iterate
  from there.`, `Paste your bullet points and turn them into something polished.`, `Paste some code to get help
  debugging, refactoring, or adding tests.`, `Paste JSON and get types, a schema, or sample data back.`,
  `Feeling stuck? Describe the problem and work through it together.`
- Chief-of-staff hint: `I'm your chief-of-staff. I can help you stay organized.`
- Nested sessions: `Expand nested sessions`, `Collapse nested sessions`
- Debug logs: `/collect-debug-logs - Save a debug log archive for the current session and reveal it in Finder/File Explorer`,
  `/collect-debug-logs file [path] - Save a debug log archive at the specified path and reveal it`,
  `/collect-debug-logs gist - Upload the current session debug logs to a secret GitHub gist`
- Session settings: `Instructions`, `Preferences that apply to every session across all repositories. Copilot may also
  load instructions from files on this machine.`, `Preferred model`, `Latest used`, `Global storage`,
  `Inside repository`, `Next to repository`, `Custom`, `Keep awake`, `Agent merge instructions`, `Common`,
  `Review feedback`, `Conflicts`, `Assisted approval`

## 4. State & persistence

| Store / key | Shape | Notes |
|---|---|---|
| `SessionInboxStore` (`github-inbox-nudge`, v3) | `{ lastInteractionAt, resolvedItems[≤50], presentations, reportedRunIds }` | persisted via store middleware; migrations v2/v3 |
| Rebuilt `sessionStore` (in-memory) | sessions, messagesBySession, loadedSessionIds, activeSessionId, filter, listLoading, detailLoading, sendingSessionIds, streamingSessionIds, cancellingSessionIds, deletingSessionIds, error, detailError | backed by `sessions.*` RPC; updated by `sessions.*` events |
| Grid hidden list (`localStorage`) | `copilot-rebuild.chats.gridHidden` → `string[]` | sessions removed from `/grid` without deletion |
| Backend SQLite | `sessions(id, title, model, status, workspace_id, repo_id, created_at, updated_at)`, `messages(id, session_id, role, content, kind, tool_name, created_at)` | schema from `backend/src/db.ts` |

## 5. RPC / events

Backend commands (`backend/src/commands/sessions.ts`, re-exported types in `shared/src/domain/sessions.ts`):

| Method | Params | Result |
|---|---|---|
| `sessions.list` | `{ filter?: { query?, status?, workspaceId? } }` | `{ sessions: Session[] }` ordered by `updated_at DESC` |
| `sessions.get` | `{ id }` | `{ session, messages }` ordered oldest first |
| `sessions.create` | `{ title?, model?, workspaceId?, repoId? }` | `{ session }` (default title `New session`, model `gpt-5.6-sol`) |
| `sessions.update` | `{ id, patch: { title?, model?, status?, workspaceId?, repoId? } }` | `{ session }` |
| `sessions.delete` | `{ id }` | `{ id, deleted: true }` |
| `sessions.sendMessage` | `{ sessionId, text, attachments? }` | `{ session, userMessage, assistantMessage: null }` — delegates to `backend/src/engine` `startRun` |
| `sessions.cancel` | `{ sessionId }` | `{ session }` — delegates to engine `cancelRun` |
| `sessions.models` | — | `{ models: SessionModelOption[] }` — delegates to engine `listModels` |

Server → client events:

| Event | Payload | Producer |
|---|---|---|
| `sessions.message` | `{ sessionId, message }` | user message, placeholder, tool messages, finalized assistant messages |
| `sessions.updated` | `{ session }` | create/update/status transitions/delete-cancel |
| `sessions.deleted` | `{ id }` | `sessions.delete` |
| `sessions.status` | `{ sessionId, status: 'running'\|'done'\|'error'\|'cancelled' }` | engine run lifecycle |
| `sessions.delta` | `{ sessionId, messageId, delta }` | engine streaming chunks |

## 6. Data schemas (rebuilt domain types)

- `SessionStatus` union + `SESSION_STATUS_PRIORITY` / `SESSION_STATUS_LABELS` / `SESSION_STATUS_TONES`.
- `Session { id, title, model, status, workspaceId, repoId, messageCount?, createdAt, updatedAt }`.
- `Message { id, sessionId, role: user|assistant|tool|system, content, kind: text|tool-call|tool-result|status|plan|error, toolName, createdAt, attachments? }`.
- `SessionAttachment { id, name, kind: file|image|paste|reference, size?, path? }`.
- `SessionFact` discriminated union mirroring `pull-request`, `location`, `schedule`, `workflow`, `own-window`, `pinned`.
- `SessionModelOption` + `SESSION_MODEL_OPTIONS`, `SESSION_EMPTY_HINTS`, `SESSION_SLASH_COMMANDS`.
- Helpers: `isKnownSessionStatus`, `sessionStatusLabel`, `sessionStatusTone`, `isSessionActive`, `isSessionRunning`,
  `combineSessionStatuses`, `normalizeSessionTitle`, `sessionDisplayTitle`, `deriveSessionTitle`, `messageRoleLabel`.

## 7. Styling

- Source uses Tailwind utility classes in minified chunks (`flex min-h-0 flex-1 flex-col`, `rounded-medium`, etc.) and
  design tokens (`--text-color-muted`, `--text-color-white`, `--shimmer-*`).
- Rebuilt UI uses `chats-*` CSS classes in `frontend/src/features/chats/chats.css` built on the workspace tokens
  (`--bg`, `--bg-subtle`, `--bg-elevated`, `--border`, `--fg-muted`, `--accent`, `--danger`, `--success`,
  `--warning`, `--purple`, `--radius-sm/md`, `--space-*`, `--text-*`).
- Conversation and composer styling comes from peer modules `features/conversation/conversation.css` and
  `features/composer/composer.css`.

## 8. Rename map (source → rebuilt)

| Source symbol / chunk | Rebuilt name |
|---|---|
| `ChatsView` (`ChatsView-D3Xu1TvN`) | `ChatsPage` + `features/chats/SessionList` |
| `ChatSessionShell` | `ChatDetailPage` shell layout + `chats-shell` / `chats-thread` classes |
| `ChatSessionSlot` context | `features/conversation` + `features/composer` composition inside `ChatDetailPage` |
| `ChatPanel` policy | `ChatDetailPage` header/title/actions |
| `SessionGridView` | `GridPage` + `features/chats/SessionGrid` |
| `sessionStatusModel` priority map | `SESSION_STATUS_PRIORITY`, `SessionStatus`, `SessionStatusBadge` |
| `sessionStatusModel` facts | `SessionFact` union, `SessionPullRequestFact` |
| `sessionInboxStore` | backend message persistence + `sessionStore` message map |
| `f`/`_t` session store (`store-BUnuLOjE`) | `sessionStore` in `frontend/src/stores/sessionStore.ts` |
| `sessionDebugLogs` | documented gap (not implemented) |
| `se(e,t)` title fallback | `sessionDisplayTitle(title)` |
| `N` scratch-pad hints | `SESSION_EMPTY_HINTS` |
| `useConversationTaskOpener` | engine run lifecycle (`startRun`/`cancelRun`) + `sessions.*` events |

## 9. Proposed implementation tasks (mapped to T08, delivered)

- T08-1 shared session domain: statuses, schemas, RPC/event contracts, helpers — `shared/src/domain/sessions.ts`.
- T08-2 backend session commands: CRUD + engine-backed send/cancel + event broadcasts — `backend/src/commands/sessions.ts`.
- T08-3 frontend session store: loading, CRUD, sending, cancelling, streaming deltas, event subscriptions,
  reconnect refresh — `frontend/src/stores/sessionStore.ts`.
- T08-4 chat UI components: status badge, session row/list, grid — `frontend/src/features/chats/**`.
- T08-5 pages: `ChatsPage`, `ChatDetailPage` (uses `features/conversation` + `features/composer`),
  `NewSessionPage`, `GridPage`.
- T08-6 documentation and subsystem registry entry — this file + `docs/subsystems/08-chats.md`.

## 10. Gaps & unknowns

- The source multi-pane workspace tab shell (terminal/browser/canvas tabs inside a session) is simplified: the
  reconstructed `/chats/:chatId` renders a session sidebar + single conversation thread. Pane-level tabs belong to
  workspaces/canvas subsystems.
- `useConversationTaskOpener` (1.66MB) was inspected only at its surface (task opening, pending decision navigation);
  its full tab-opener integration is not ported.
- Session facts (PR badge, location, schedule, workflow, pinned) are modeled in shared types and badge priority, but
  are not yet rendered as separate fact slots in list rows.
- `/collect-debug-logs` and gist upload are documented but not implemented (no native backend archive/gist service).
- Attachments are sent with `sessions.sendMessage`; the engine persists them as `[Attachment: name]` lines in message
  content because the `messages` table has no attachments column. Structured attachments are only carried in events.
- Session settings (instructions, agent merge, preferred model, keep awake) live in the settings subsystem and are not
  duplicated here.
- `SessionInboxStore` nudge animations are not reproduced; only inbox item persistence is covered by other subsystems.
