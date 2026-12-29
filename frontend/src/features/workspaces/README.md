# Workspaces feature

Faithful reconstruction of the original Copilot desktop workspace view
(`WorkspaceView-*`, `WorkspaceViewHost-*`, `WorkspaceRightDrawer-*`,
`WorkspaceDiffViewMenu-*`, `WorkspaceHoverPreviewCard-*`,
`WorkspacePrOverviewContent-*`, `WorkspaceAgentConversationTab-*`).

- `WorkspaceView.tsx` — split layout (`workspace-split-grid`), header (`workspace-header`),
  branch toolbar (`workspace-agent-tab-toolbar`), left conversation pane and right panel.
- `WorkspaceRightPanel.tsx` — right panel tab shell (`Workspace tabs`) with Changes, Terminal,
  Files, PR tabs and the `Add to panel` menu.
- `WorkspaceChangesPane.tsx` / `WorkspaceDiffViewMenu.tsx` — Changes surface and changed-file tree.
- `WorkspaceFilesPane.tsx` — Session files tree.
- `WorkspacePrOverviewContent.tsx` — PR overview tab content.
- `WorkspaceHoverPreviewCard.tsx` — session hover preview card.
- `WorkspaceRightDrawer.tsx` — right-positioned drawer built on the shared Dialog.
- `WorkspaceAgentConversationTab.tsx` — Chat / Changes / PR agent view switcher.

Store: `frontend/src/stores/workspaceStore.ts`.
Protocol: `shared/src/domain/workspaces.ts`, backend `backend/src/commands/workspaces.ts`.
