# features/workflows

Automations (workflows) UI: local automations backed by `workflows_*` / `automation_grouping` / `get_project_templates` WS commands, plus the cloud UI views for `/cloud-projects`, `/cloud/:workflowId/:runId?`, `/takeoff`, `/dreaming`, `/projects/:projectId`.

## Local automation files

- `WorkflowsGallery` (`/workflows`) — local automations list, filters, groups, cloud section; root `data-testid="workflow-gallery"`, new action `data-new-automation-action`.
- `WorkflowDialog` — create/edit automation form (steps, workspace, interval/CRON, write-access requirement, delete confirmation); accepts `preset` for template prefill.
- `WorkflowRunView` (`/workflows/:workflowId`, `/workflows/:workflowId/runs/:runId?`) — run list and run detail (`data-testid="workflow-run-canvas-split-container"`).
- `TemplatesContent` (`/templates`) — bundle breadcrumb `Automations / Templates` and built-in automation template cards (`data-testid="gallery-card"`), prefilling the dialog.
- `workflowStore` / `workflowApi` — local store, WS wrappers and realtime `workflow_run_*` event subscription.

## Cloud UI files

Current baseline (`1fc4cc8`) views render `CloudNotConnected`; R2-14..R2-21 replace them with real cloud views gated by `CloudConnectionGate` (see `docs/research/44-cloud-ui.md` and `docs/subsystems/44-cloud-ui.md`).

| File | Route / role | Status |
|---|---|---|
| `CloudNotConnected.tsx` | Shared fallback; R2-21 keeps a compatible export that routes to `/sign-in` via `CloudConnectionGate` | placeholder on baseline |
| `CloudProjectsView.tsx` | `/cloud-projects/:repo?/:agent?` — project list, search/filter, create, empty/loading/error states | R2-15 |
| `CloudWorkflowView.tsx` | `/cloud/:workflowId/:runId?` — workflow meta, run history, run timeline/logs/status, start run | R2-16 |
| `TakeoffProjectView.tsx` | `/takeoff/:projectId?` — project list/detail, stages, actions | R2-17 |
| `DreamRunView.tsx` | `/dreaming/:accountId/:scope/:runId` — run list/detail, scope/status, logs, start run | R2-18 |
| `ProjectShellView.tsx` | `/projects/:projectId` — project header, tabs/overview, sessions/workflows/runs blocks | R2-19 |

Related cloud files outside this folder:

- `frontend/src/features/softwareFactories/SoftwareFactoryView.tsx` — `/software-factories/*` (R2-20).
- `frontend/src/stores/cloudStore.ts` — cloud state and `cloud_*` command actions (R2-14).
- `frontend/src/features/cloud/**` — `CloudConnectionGate`, `CloudEmptyState`, `CloudLoading`, `CloudError`, `CloudCard` (R2-14).
- `frontend/src/features/cloudAuth/**` — `CloudBrowserLogin` and `myapp://auth` deep-link parsing (R2-12).

## Dependencies

- Shared contracts: `@shared/domain/cloud` (`CLOUD_COMMANDS`, `CLOUD_EVENTS`, `CLOUD_ERROR_CODES`, cloud record types, `{items, source}` / `{item, source}` results) and `@shared/domain/workflows`.
- Cloud state/gate: `useCloudStore` / `cloudStore` from `@/stores/cloudStore`; `CloudConnectionGate` and state components from `@/features/cloud`.
- Protocol: `wsInvoke` from `@/protocol/client` for local and `cloud_*` commands (backend proxies kcool.work and falls back to local SQLite with `source: 'local'`).
- Auth redirect: unauthenticated cloud views guide to `/sign-in` (R2-05 page, R2-07 route).

See `docs/subsystems/19-workflows.md` for local automation and `docs/subsystems/44-cloud-ui.md` / `docs/research/44-cloud-ui.md` for the cloud UI subsystem.
