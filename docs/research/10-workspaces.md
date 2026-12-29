# Research 10 — Workspaces (worker-10 / task T10)

Source material: `github-app-no-soure/files/github-exe-extracted/assets/` (read-only data).
All identifiers in the reconstruction are redesigned with domain names; original minified symbol names are not copied.

## Source files surveyed

| Asset | Size | What it contributes |
|---|---:|---|
| `WorkspaceView-Chy-k-E3.js` | 839 KB | Workspace surface: tabs, right panel, right drawer, changes/files/browser/canvas/terminal/PR/issue/agent tabs, toolbar, layout props |
| `WorkspaceViewHost-n-qf4GE6.js` | 6 KB | Hosts all workspaces as `[data-workspace-view-slot]` layers, keeps active slot visible, disposes terminals with `dispose_terminal` |
| `WorkspaceRightDrawer-BJmf-12z.js` | 10 KB | Right-position drawer (`position: right`, `width: xlarge`), issue status/check icon helpers, PR/agent-merge host |
| `WorkspaceAgentConversationTab-BrgHzi-z.js` | 42 KB | Agent conversation tab: Chat / Changes / Go to file… / PR #n / Open pull request, archived/cloud notices |
| `WorkspaceDiffViewMenu-BXafEPsf.js` | 32 KB | Changes view file tree/list menu, path grouping, filter search, drafts vs files modes |
| `WorkspaceHoverPreviewCard-BkwXivgO.js` | 13 KB | Tab hover card with PR state, checks summary, Agent merge / Missing worktree / Online-Offline states |
| `WorkspacePrOverviewContent-BR9j1Nmo.js` | 9 KB | PR overview: base branch, origin ref, branch-update session, files/overview tabs |
| `useWorkspaceHoverPreviewDiffStats-DGMpE_Rc.js` | 3.5 KB | Hover preview diff stat presentation (insertions/deletions) and PR detail column list |
| `useWorkspaceContextMenuConfig-B5bMS-ns.js` | 27 KB | Workspace context-menu actions |
| `useWorkspaceRemoteHostPresentation-ClE0VVjx.js` | 34 KB | Remote host (SSH/WSL/Codespace) presentation for workspace header/branch chips |
| `useWorkspacePrRepositoryPath-CWOeyS83.js`, `useWorkspaceSessionActions-CkcKhc1-.js`, `workspaceAgentMergeBinding-CtiwF3IQ.js`, `pendingWorkspaceSessionRequest-BAO1LAO5.js`, `workspaceDraftCommand-jUIG0s9Y.js`, `splitWorkspaceContextMenuApps-D1E7GNPQ.js`, `normalize-workspace-type-B3pZQB2H.js` | small | PR repo path, session actions, agent-merge eligibility, pending session request payload, draft command, "Open in…" app split, environment/worktree choice normalizer |
| `workspace-DSZiS3dp.js` | 45 KB | Workspace/session schemas (`workspace id`, `chat id`, sessions list, model, thinking effort) |
| `RecentWorkspacesView-uTwt-1A8.js` | 84 KB | Recent sessions/workspaces table: columns, filters (environment/lifecycle/pinned/PR state/repo/type), sorting, "Chat (Disk) / Files (Disk) / Conversation (Disk)" disk usage labels |
| `rightPanelResize-OgYtOQmN.js`, `rightPanelOwnerContext-Btw60JUV.js` | small | Right-panel resize pointer lifecycle (`data-panel-resizing`), split-ratio → grid template helpers, owner context |
| `App-qt0aIhk0.css` (workspace section) | — | `.workspace-split-grid`, `--workspace-split-left`, `[data-right-pane-shell]` width from `--split-open-right: 38`, present-mode and sidebar-resize rules |
| `useWebSocketTransport-B_zITPWP.js` (WorkspaceStore fragment) | — | Store shape and actions: `workspaces`, `workspaceSummaries`, `activeWorkspaceId`, `tabByWorkspace`, `focusedActiveTabByWorkspace`, `tabOrderByWorkspace`, PR sync / changes / disk usage / unread maps |

## Findings

### Data model

- A workspace is keyed by `id` and belongs to a repository (`repositoryId`), has a display name, branch, display path, lifecycle status (`draft`, provisioning, ready, missing worktree, archived), creation time and optional PR linkage.
- Workspace types found in source: `worktree`, `local`, cloud sessions. The reconstructed backend table `workspaces` has columns `id, repo_id, name, branch, path, status, layout, created_at`; the layout is persisted as JSON in `layout`.
- The source store keeps many side maps beside the workspace list (git status, safety checks, PR sync, changes, unread, disk usage). These belong to the git/PR/session slices in this reconstruction and are not duplicated here.

### Tabs and panes

- Tabs are stored per workspace in `tabByWorkspace`, active focus in `focusedActiveTabByWorkspace`, order in `tabOrderByWorkspace`. Tabs can be pinned and restored (`restorePinnedTab`), previewed, and have context actions: Close tab, Close other tabs, Close tabs to the right.
- Tab kinds observed: Chat, Agent, Changes, Files, Terminal, Browser, Canvas, Pull request, Issue, Artifact, Insights. Default tabs are auto-created (`autoCreateDefaultTabs`) — Chat and Changes are pinned; Files is the default file browser tab.
- Secondary pane ("right panel") has its own tabs, active tab, open state and split ratio (`rightPanelActiveTab`, `rightPanelSplitRatio`, `isRightPanelOpen`, `rightPanelIsAvailable`, `minimalTabBar`). It can also be disabled (`disableResize`) and hidden for inactive workspaces.
- The add menu is split by pane (`right_panel_add_menu` telemetry entry point) and offers terminal, browser, files, canvas discovery/creation, and secondary-split actions (`requestSplit`, `addTerminal`, `addBrowser`, `addFilesTab`).
- Layout CSS: `.workspace-split-grid` uses `grid-template-columns: minmax(0, var(--workspace-split-left)) minmax(0, calc(100% - var(--workspace-split-left)))`, default right pane width 38% of available width (`--split-open-right: 38`), with present-mode and sidebar-collapsed overrides.
- Tab hover preview shows the tab title, kind, a description, and optional diff stats (`+insertions -deletions`). Source `WorkspaceHoverPreviewCard` additionally surfaces PR state, checks passed/failed/pending, Agent merge, Missing worktree, Online/Offline.
- Agent tabs (`WorkspaceAgentConversationTab`) render Chat / Changes / Go to file…, the linked PR pill (`PR #n`), Open pull request, and notices "Archived sessions do not expose local workspace files" / "Cloud sessions do not expose local workspace files".

### Right drawer and PR overview

- `WorkspaceRightDrawer` is a modal right-position drawer (`width: xlarge`, `position: right`), wrapping PR/issue status surfaces. It includes check-state icons for cancelled/skipped/failure/action_required/pending/success and issue status editing via `issue_status_options` / `set_issue_status`.
- In `WorkspaceView`, the drawer hosts Agent merge (`agentMergeEnabled`, `agentMergeCompletionPreferences`, `drawerOpen`, `finalFocus`, `inactiveReason`).
- `WorkspacePrOverviewContent` covers branch update flows (base branch `origin/<base>`, `branch-update`, unavailable/error states: "Pull request details are unavailable.", "A branch update session could not be started. Try again.").

### View host

- `WorkspaceViewHost` keeps one slot per workspace (`data-workspace-view-slot`, `data-active`), hides inactive slots with `hidden`/`pointer-events-none`, and renders terminals in a right-panel terminal host that disposes stale terminal sessions via `dispose_terminal`.

### Diff view menu

- The changes menu operates on a file tree/list: folders vs files, grouped paths, filters ("Drafts aren't in the list. Folders shows every file."), scope labels (Uncommitted, Branch changes, Last commit), and diff refresh states ("Building diff…", "Diff outdated", "Changes loaded.").

## Reconstruction decisions

| Source concept | Reconstructed name |
|---|---|
| workspace record / summary | `Workspace` (`shared/src/domain/workspaces.ts`) |
| workspace lifecycle status | `WorkspaceStatus` (`draft`, `provisioning`, `ready`, `missing`, `archived`, `closed`) |
| primary/secondary pane tabs | `WorkspaceTab`, `WorkspaceTabKind`, `WorkspacePaneState` |
| right split pane | `WorkspaceRightPanelState` (`open`, `tabs`, `activeTabId`, `widthPercent`) |
| right drawer | `WorkspaceRightDrawerState` (`open`, `kind`, `pullRequestNumber`, `title`, `agentMergeEnabled`) |
| persisted workspace layout | `WorkspaceLayout` (`version`, `primary`, `rightPanel`, `rightDrawer`, `tabOrder`) |
| tab order store map | `layout.tabOrder` + ordered `primary.tabs` |
| hover preview diff stats | `WorkspaceDiffStats` → `WorkspaceHoverPreviewCard` |
| right-panel resize helpers | `WorkspaceDetailPage` pointer drag + keyboard separator, `MIN/MAX_RIGHT_PANEL_WIDTH_PERCENT` |
| add-tab menu items | `WORKSPACE_ADD_TAB_OPTIONS`, `createTabForKind` |
| default tabs | `createDefaultWorkspaceLayout()` → Chat (pinned), Changes (pinned), Files |

## Deliberate gaps in this slice

- No real worktree/checkout creation: `workspaces.open` creates/resumes a metadata workspace and a default layout. Git checkout and worktree files live in the git slice.
- Chat/Agent tab is a local conversation preview; real streaming belongs to sessions/engine slices.
- Changes and Terminal tabs integrate the real `@/features/diff` (`GitWorkspacePanel`) and `@/features/terminal` (`TerminalPane`) modules when present; Files, Browser, Canvas/Artifact, and reference tabs are placeholders.
- PR overview and Agent merge controls are presentational; PR data is owned by the pull-request slice.
- `recent workspaces` table lives in the home/search slice; this slice exposes the canonical workspace list.
