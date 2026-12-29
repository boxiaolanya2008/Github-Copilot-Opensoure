# Workspaces Feature Module

UI building blocks for the workspace tabbed desktop surface. Pages live in `frontend/src/pages/WorkspacesPage.tsx` and `WorkspaceDetailPage.tsx`; state lives in `frontend/src/stores/workspaceStore.ts`.

## Components

- `WorkspaceTabBar` — primary or right-panel tab list with roving arrow-key focus, close buttons, an Add tab menu, and delayed hover previews rendered through a portal.
- `WorkspaceHoverPreviewCard` — tab hover card with kind, title, description, file path, and optional diff stats.
- `WorkspaceTabContent` — dispatches a tab kind to Chat/Agent conversation, `@/features/diff` Git workspace panel, `@/features/terminal` terminal pane, or the placeholder panels.
- `WorkspaceRightPanel` — split pane with its own tabs and close control.
- `WorkspaceRightDrawer` — right-edge dialog hosting pull request overview and Agent merge controls.
- `WorkspacePrOverviewContent` — linked PR summary, checks, branch update, and merge actions.
- `WorkspaceAgentConversationTab` — local conversation preview with a composer.
- `WorkspaceStatusBadge` — workspace lifecycle status pill.
- `WorkspacePlaceholders` — placeholders for Files, Browser, Canvas/Artifact, and reference tabs.
- `workspaceTabs.ts` — tab factories and list helpers built on `@shared/domain/workspaces`.
- `workspaces.css` — `ws-` prefixed styles built on the design tokens.
