# Cloud Projects feature module

React components, store and styles for the Cloud Projects route (`/cloud-projects/:repo?/:agent?`).

- `store.ts` — `cloudProjectsStore` with `loadCloudProjects`, `createCloudProject`, `updateCloudProject`,
  `deleteCloudProject`, notice handling and `cloudProjects.changed` event sync.
- `CloudProjectList.tsx` — sidebar list with search and loading/error/empty states.
- `CloudProjectCreateDialog.tsx` — modal form for creating a project.
- `CloudProjectDetail.tsx` — detail view with Overview / Automations / Sessions tabs.
- `CloudProjectGoalsSection.tsx` — goal editor and goal metrics CRUD.
- `CloudProjectSettingsSection.tsx` — project settings form and delete confirmation.
- `CloudProjectPreviewNotice.tsx` — recovery banner and preview state blocks.
- `cloudProjects.css` — styles scoped by the `cloud-projects-` prefix.

Contracts live in `shared/src/domain/cloudProjects.ts`; RPC handlers live in
`backend/src/commands/cloudProjects.ts`. See `docs/subsystems/18-cloud-projects.md` for the full subsystem document.
