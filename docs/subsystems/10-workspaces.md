# Subsystem 10 — Workspaces

## Scope

Workspace metadata, tabbed layout (primary pane, right split panel, right drawer), and the workspace list/detail UI. Git changes, terminal I/O, sessions, and pull requests are provided by their own subsystems and embedded through tab content.

## Files

| Path | Role |
|---|---|
| `shared/src/domain/workspaces.ts` | Domain types, layout normalization, defaults, status/tab labels |
| `backend/src/commands/workspaces.ts` | RPC commands over the `workspaces` table |
| `frontend/src/stores/workspaceStore.ts` | Store, RPC actions, `workspaces.changed` event sync |
| `frontend/src/features/workspaces/**` | Tab bar, hover preview, tab content, right panel, drawer, PR overview, placeholders, CSS |
| `frontend/src/pages/WorkspacesPage.tsx` | Workspace list, filter/search, open/close/reopen |
| `frontend/src/pages/WorkspaceDetailPage.tsx` | Tabbed workspace layout editor and persistence |
| `frontend/src/features/workspaces/README.md` | Module overview |

## Data model

`Workspace` (mapped from table `workspaces`):

| Field | Column | Notes |
|---|---|---|
| `id` | `id` | `ws-<8 hex>` |
| `repositoryId` | `repo_id` | repository id or `owner/name` |
| `name` | `name` | repository name when the repository exists, else derived from `repoId` |
| `branch` | `branch` | requested branch or repository default (`main`) |
| `path` | `path` | `~/Copilot/workspaces/<owner>/<name>/<branch>` (owner omitted if unknown) |
| `status` | `status` | `WorkspaceStatus`: `draft`, `provisioning`, `ready`, `missing`, `archived`, `closed` |
| `layout` | `layout` | JSON `WorkspaceLayout`, normalized on read/write |
| `createdAt` | `created_at` | ISO timestamp |

`WorkspaceLayout`:

- `version: number` — currently `1`.
- `primary: { tabs: WorkspaceTab[]; activeTabId: string | null }`.
- `rightPanel: { open: boolean; tabs: WorkspaceTab[]; activeTabId: string | null; widthPercent: number }` — `widthPercent` clamped to 20–80, default 38.
- `rightDrawer: { open: boolean; kind: 'pullRequest' | 'agentMerge' | 'changes'; pullRequestNumber?; title?; agentMergeEnabled?: boolean }`.
- `tabOrder: string[]` — synced to include all tab ids from both panes.

`WorkspaceTab`: `id`, `kind` (`chat | agent | changes | files | terminal | browser | canvas | pullRequest | issue | artifact | insights`), `label`, optional `title`, `description`, `closable`, `pinned`, `preview`, `sessionId`, `terminalId`, `filePath`, `referenceNumber`, `canvasId`.

Helpers exported from the shared module: `createDefaultWorkspaceLayout`, `createWorkspaceTab`, `normalizeWorkspaceLayout`, `parseWorkspaceLayout`, `findWorkspaceTab`, `workspaceStatusLabel`, `workspaceStatusTone`, `workspaceTabKindLabel`, `workspaceTabKindGlyph`, `isWorkspaceClosed`, `isWorkspaceStatus`, `isWorkspaceTabKind`, `isWorkspaceDrawerKind`, `WORKSPACE_ADD_TAB_OPTIONS`.

Default layout: pinned Chat tab, pinned Changes tab, Files tab; Chat active; right panel closed with width 38%; drawer closed on `pullRequest`.

Normalization guarantees: invalid tab kinds, duplicate ids, dangling active ids, and out-of-range widths are repaired instead of failing; malformed JSON falls back to the default layout.

## Backend commands

`backend/src/commands/workspaces.ts` exports `registerCommands(registry, deps)` with `deps.db` (node:sqlite `DatabaseSync`).

| Method | Params | Result | Errors |
|---|---|---|---|
| `workspaces.list` | — | `Workspace[]` ordered active first, then newest | — |
| `workspaces.get` | `{ id }` | `Workspace` | `BAD_REQUEST` bad id, `NOT_FOUND` |
| `workspaces.open` | `{ repoId, branch? }` | `Workspace` (existing active workspace for same repo+branch returned) | `BAD_REQUEST` empty `repoId` |
| `workspaces.close` | `{ id }` | `Workspace` with `status: 'closed'` (idempotent) | `BAD_REQUEST`, `NOT_FOUND` |
| `workspaces.update` | `{ id, patch }` | updated `Workspace` | `BAD_REQUEST` invalid/empty patch, `NOT_FOUND` |
| `workspaces.saveLayout` | `{ id, layout }` | updated `Workspace` with normalized layout | `BAD_REQUEST` missing/non-object layout, `NOT_FOUND` |

`patch` accepts `name`, `branch`, `path`, `status`, `layout`. All mutating commands broadcast the event `workspaces.changed` with `{ type: 'opened' | 'closed' | 'updated' | 'layout', workspace }`.

## Frontend store

`frontend/src/stores/workspaceStore.ts` uses `createStore`/`useStore` from `@/lib/store` and `invoke`/`subscribe` from `@/lib/transport`.

State: `workspaces`, `listLoading`, `listLoaded`, `listError`, `detail`, `detailLoading`, `detailError`, `mutating`, `layoutSaving`, `savedLayoutAt`, `actionError`.

Exports: `workspaceStore`, `useWorkspaceStore`, `loadWorkspaces({ force? })`, `loadWorkspace(id)`, `openWorkspace(params)`, `closeWorkspace(id)`, `updateWorkspace(id, patch)`, `saveWorkspaceLayout(id, layout)`.

A module-level `workspaces.changed` subscription upserts changed workspaces into the list and keeps the open detail in sync.

## Pages and components

`WorkspacesPage` (`/workspaces`):

- Header with Refresh; Open workspace form (`Repository`, `Branch`); filter tabs All / Active / Closed with counts; search over name/branch/repository id.
- Three states: loading skeleton, error with Retry, empty states (no workspaces, no filter matches). Action failures surface `actionError`.
- Each card shows name, status badge, branch/repository chips, path, creation date/time-ago, Open link, Close/Reopen action.

`WorkspaceDetailPage` (`/workspaces/:workspaceId`):

- Loads the workspace, keeps a local `draftLayout`, and compares it with the saved layout for dirty state.
- Header: back link, name, status badge, branch/repository/path, buttons for Show/Hide right panel, PR overview drawer, Close/Reopen workspace, Reset layout, Save layout. Status line shows saved/dirty/error state.
- Primary pane: `WorkspaceTabBar` (select, close closable tabs, Add tab menu, arrow-key navigation, delayed hover preview via portal) and `WorkspaceTabContent`.
- Right panel: own `WorkspaceTabBar` + content + close button; split resizer (pointer drag and ArrowLeft/ArrowRight, 20–80% width) updates `rightPanel.widthPercent`.
- Right drawer: `WorkspaceRightDrawer` overlay; Escape or backdrop closes; switcher between Pull request and Agent merge; agent-merge checkbox persisted into layout on save.
- Tab rendering: `chat`/`agent` → `WorkspaceAgentConversationTab`; `changes` → `GitWorkspacePanel` from `@/features/diff`; `terminal` → `TerminalPane` from `@/features/terminal`; `files`, `browser`, `canvas`/`artifact`, `pullRequest`, `issue`, `insights` → placeholders.
- Closing a closable tab selects the neighbor tab; closing non-closable tabs is ignored. `tabOrder` is kept in sync on every mutation.
- Save calls `workspaces.saveLayout`; Reset restores the persisted layout; loading/error/not-found states are handled.

## Styling

`frontend/src/features/workspaces/workspaces.css` uses `ws-` prefixed classes and design tokens from `frontend/src/styles/tokens.css` (light/dark themes). Key layout classes: `ws-split-grid`, `ws-pane`, `ws-right-pane`, `ws-split-resizer`, `ws-tabbar`, `ws-tab`, `ws-hover-preview`, `ws-drawer-backdrop`, `ws-drawer`, `ws-open-form`, `ws-list`, `ws-card`.

## Verification

- `npx tsc --noEmit -p shared` — no errors.
- `npx tsc --noEmit -p backend` — no errors in `backend/src/commands/workspaces.ts`.
- `npx tsc --noEmit -p frontend` — no errors in `stores/workspaceStore.ts`, `pages/WorkspacesPage.tsx`, `pages/WorkspaceDetailPage.tsx`, or `features/workspaces/**`.
- In-memory smoke test of the command module: list empty → open (repo path/name from repositories row) → idempotent open → branch workspace → get → update name/status → saveLayout (width clamped 250→80, tabs/tabOrder/drawer persisted) → close → reopen via update → `NOT_FOUND`/`BAD_REQUEST` paths → 6 `workspaces.changed` broadcasts.

## Known limitations

- `workspaces.open` does not create a real worktree; `path` is metadata only. The Worktree/Git subsystem owns checkout.
- `WorkspaceLayout` versioning is fixed at 1 with tolerant normalization; there are no migrations yet.
- Files/Browser/Canvas/PR/Issue tabs are placeholders and do not fetch data.
- PR overview drawer and Agent merge are presentational.
- Tab hover preview uses diff stats support in the card, but pages currently do not supply stats; git slice can wire live stats later.
