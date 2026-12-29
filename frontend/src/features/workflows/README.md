# features/workflows

Shared frontend building blocks for automations, workflow runs, templates, cloud workflows, and dreaming runs.

- `api.ts` — typed wrappers for `workflows.*`, `templates.list`, `automations.list`, `dreaming.get`, factory and
  project-profile RPC methods, plus `workflows.runUpdated` / `workflows.changed` subscriptions.
- `useRpc.ts` — `useRpc(load, deps, options)` hook returning `{ data, loading, error, reload }`.
- `format.ts` — duration, timestamp, clock time, and byte-counter formatting helpers.
- `components/` — badges (`RunStatusBadge`, `TriggerBadge`, `RunTriggerBadge`, `AutomationStatusBadge`,
  `DreamingStatusBadge`), `WorkflowEditorDialog`, `WorkflowRunsList`, `RunTimeline`, `ConfirmDialog`,
  `DreamingRunList`, `MemoryChangeList`.
- `workflows.css` — `wf-*` layout and component styles built on the shared design tokens.

Consumed by `WorkflowsPage`, `WorkflowRunPage`, `CloudWorkflowPage`, `TemplatesPage`, `DreamingPage`, `ProjectPage`,
`TakeoffPage`, and `SoftwareFactoriesPage`.
