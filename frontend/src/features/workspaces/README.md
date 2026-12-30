# Workspaces feature

Workspace view backed by real local folders and `git` (see `docs/subsystems/11-workspaces.md`).

- `WorkspaceView.tsx` — `/workspaces/:id` view: header, section tabs (Files / Changes / Terminal / PR),
  branch menu (list / checkout / create), `Session actions` menu (Rename / Refresh / Archive / Restore / Delete)
  and right-hand `Workspace` / `Pull request` drawers.
- `WorkspaceFilesPane.tsx` — real directory tree (`workspaces.list_files`), recursive search, create file/folder,
  delete file and `CodeFileViewer` read/edit/save via `workspaces.read_file` / `write_file`.
- `WorkspaceChangesPane.tsx` — `git status` changes, unified diff per file, commit box, discard single file.
- `WorkspaceOpenDialogs.tsx` — `OpenFolderDialog` (path input + folder browser from `workspaces.pickDirectory`)
  and `OpenGithubRepoDialog` (clone `owner/name` into `~/.copilot-rebuild/workspaces/<owner>__<repo>`).
- `WorkspaceDiffViewMenu.tsx`, `WorkspaceHeader.tsx`, `WorkspaceRightDrawer.tsx`, `WorkspacePrOverviewContent.tsx`,
  `WorkspaceHoverPreviewCard.tsx`, `WorkspaceAgentConversationTab.tsx`, `WorkspaceIcon.tsx` — supporting UI.

## Round 9 (S95)

- `WorkspaceAgentConversationTab.tsx` and `WorkspaceFilesPane.tsx` scroll containers keep wheel position and render
  the session/file lists without duplicated copy controls; covered by `tests/r9b-chats-workspaces.test.ts`.
- See `docs/research/95-r9b-conversation-composer.md` and `docs/subsystems/95-r9b-conversation-composer.md`.

Store: `frontend/src/stores/workspaceStore.ts`.
Protocol: `shared/src/domain/workspaces.ts`, backend `backend/src/commands/workspaces.ts` +
`backend/src/workspace/{fs,git}.ts`.
