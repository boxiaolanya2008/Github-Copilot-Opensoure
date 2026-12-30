# Subsystem 60 — Sidebar Data (Workspace-Grouped Sessions)

Owner: w6-sidebar-data (R6-08)
Scope: `frontend/src/stores/sessionStore.ts`, `frontend/src/stores/workspaceStore.ts`, `frontend/src/shell/useSidebarData.ts`,
`backend/src/commands/sessions.ts`, `backend/src/commands/workspaces.ts`, `shared/src/domain/sessions.ts`,
`shared/src/domain/workspaces.ts`, `docs/research/60-sidebar-data.md`, `docs/subsystems/60-sidebar-data.md`.

## Purpose

Provide the sidebar/session data layer: every session carries its `workspaceId` and derived workspace
name/path, the frontend exposes sessions grouped by workspace, creating a session inside a workspace
switches to it, and `list_workspaces` returns session summaries. Original bundle evidence and RPC details
are in `docs/research/60-sidebar-data.md`.

## Owned files and contracts

| File | Role |
|---|---|
| `shared/src/domain/sessions.ts` | `SESSION_COMMANDS.startSession`; `SessionRecord.workspaceName/workspacePath`; camel/snake normalization |
| `shared/src/domain/workspaces.ts` | `WorkspaceSessionSummary`; `WorkspaceListResult.sessions`; `WorkspaceAndChatsResult.chats`; `WorkspaceSummary.sessionIds/sessionCount/latestSession`; `WorkspaceGetResult.session` |
| `backend/src/commands/sessions.ts` | `create_session`/`start_session`/`sessions.create` persist `workspace_id`, resolve workspace, default `cwd` to workspace path, reject unknown workspace with `workspace_not_found`; list/get enrich sessions with workspace name/path and support `workspace_id` filter |
| `backend/src/commands/workspaces.ts` | `list_workspaces` returns `{ workspaces, sessions }` with per-workspace session summaries; `list_workspaces_and_chats` fills `chats`; `list_managed_chat_sessions` returns linked sessions; `get_workspace` returns latest session summary |
| `frontend/src/stores/sessionStore.ts` | `workspaces` map (`{ id, name, path }`), `activeWorkspaceId`, `SessionRecordState.workspace`; `createSessionInWorkspace`, `switchWorkspace`, `setActiveWorkspace`; selectors `selectWorkspaceSessionGroups`, `selectSessionsByWorkspace` |
| `frontend/src/stores/workspaceStore.ts` | `sessionsByWorkspace` populated from `list_workspaces_and_chats`; `sessionsForWorkspace`, `selectSessionsByWorkspace`; cleanup on workspace removal |
| `frontend/src/shell/useSidebarData.ts` | Exposes `workspaceGroups` and `sessionsByWorkspace`; loads `list_general_chat_sessions` alongside workspaces/accounts/repositories; refreshes on session events |

## Behavior

- Sessions bound to a workspace appear under that workspace with `workspaceName`/`workspacePath` refreshed from the
  current workspace record even after rename; unlinked sessions are kept separate (`__no_workspace__` in sidebar data).
- `createSessionInWorkspace(workspaceId, params)` calls `create_session` with `workspace_id`, then selects the new
  session and sets `activeWorkspaceId`.
- `switchWorkspace(workspaceId)` sets `activeWorkspaceId` and selects the workspace's latest non-archived session.
- Existing commands and response fields remain backward compatible (`workspaceNames`, `groups`, `chats`, `session: null`
  shape accepted by old callers; `list_workspaces` still returns `workspaces`).

## Verification

```bash
npx tsc --noEmit -p shared/tsconfig.json
npx tsc --noEmit -p backend/tsconfig.json
npx tsc --noEmit -p frontend/tsconfig.json
npx vitest run tests/protocol.test.ts backend/test/protocol.test.ts
```

Result: all three typechecks pass; 26/26 tests pass.
