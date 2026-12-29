# features/workflows

Automations (workflows) UI backed by `workflows_*` / `automation_grouping` / `get_project_templates` WS commands.

- `WorkflowsGallery` (`/workflows`) — local automations list, filters, groups, cloud Not connected state; root `data-testid="workflow-gallery"`, new action `data-new-automation-action`.
- `WorkflowDialog` — create/edit automation form (steps, workspace, interval/CRON, write-access requirement, delete confirmation); accepts `preset` for template prefill.
- `WorkflowRunView` (`/workflows/:workflowId`, `/workflows/:workflowId/runs/:runId?`) — run list and run detail (`data-testid="workflow-run-canvas-split-container"`).
- `TemplatesContent` (`/templates`) — bundle breadcrumb `Automations / Templates` and built-in automation template cards (`data-testid="gallery-card"`), prefilling the dialog.
- `CloudNotConnected`, `CloudProjectsView`, `CloudWorkflowView`, `ProjectShellView`, `TakeoffProjectView`, `DreamRunView` — honest Not connected states for cloud-only features.
- `workflowStore` / `workflowApi` — store, WS wrappers and realtime `workflow_run_*` event subscription.

See `docs/subsystems/19-workflows.md` and `docs/research/19-workflows.md`.
