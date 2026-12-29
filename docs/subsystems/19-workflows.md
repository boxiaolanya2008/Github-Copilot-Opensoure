# S19 — Workflows, Automations, Software Factories, Takeoff & Dreaming

Status: implemented (T19 / worker-19). Research notes: [research/19-workflows.md](../research/19-workflows.md).

## Shared contract (`shared/src/domain/workflows.ts`)

- `WORKFLOW_RPC` — canonical RPC method names:
  - `workflows.list({ query?, enabled? })` → `{ workflows: Workflow[] }`
  - `workflows.get({ id })` → `{ workflow, runs }`
  - `workflows.create({ name, description?, trigger?, steps? })` → `{ workflow }`
  - `workflows.update({ id, patch })` → `{ workflow }`
  - `workflows.delete({ id })` → `{ id, deleted }`
  - `workflows.runs({ workflowId?, limit? })` → `{ runs: WorkflowRun[] }` (without `workflowId` returns all runs)
  - `workflows.runNow({ workflowId })` → `{ workflow, run }`
  - `templates.list()` → `{ templates: WorkflowTemplate[] }`
  - `automations.list()` → `{ automations, groups, counts }`
  - `factories.list()` / `factories.create(params)` / `factories.update({ id, patch })`
  - `dreaming.get({ accountId, scope, runId? })` → `{ run, runs, personalRuns, repositoryRuns, memoryDetailsAvailable }`
  - `projectProfile.list()` / `projectProfile.get({ projectId })` / `projectProfile.update({ projectId, patch })`
- `WORKFLOW_EVENT_NAMES` — `workflows.runUpdated` (`{ workflowId, run }`) and `workflows.changed`
  (`{ reason: 'created' | 'updated' | 'deleted', workflowId }`).
- Data types: `Workflow`, `WorkflowTrigger`, `WorkflowStep`, `WorkflowRun`, `WorkflowRunLogEntry`,
  `WorkflowTemplate`, `AutomationSummary`, `AutomationGroup`, `AutomationCounts`, `SoftwareFactory`, `FactoryDraft`,
  `FactoryStage`, `ProjectProfile`, `ProjectAutonomyOverride`, `DreamingRun`, `MemoryChange`.
- Helpers: `normalizeWorkflowTrigger`, `normalizeWorkflowSteps`, `createDefaultWorkflowSteps`,
  `describeWorkflowTrigger`, `describeWorkflowTriggerKind`, `normalizeFactoryStages`, `createDefaultFactoryStages`,
  `resolveEffectiveAutonomy`, `resolveEffectiveCodeShipping`, `byteLength`, `normalizeDreamingScope`,
  `dreamingRunPath`, label/tone maps for run status, automation status, autonomy, code shipping, factory status,
  stage status, dreaming status, memory change kinds.
- Trigger kinds: `manual | hourly | daily | weekly | repository-event` (schedule fields `hour`, `minute`,
  `dayOfWeek`; event field `event`). Step kinds: `prompt | tool | check | notify` (optional `tool` for `tool`).
- Run statuses: `queued | running | succeeded | failed | cancelled | blocked | timed_out`. Run triggers: `manual |
  scheduled | catch-up`.

## Backend (`backend/src/commands/workflows.ts`)

- Exports `registerCommands(registry, deps)` with `deps.db` (`node:sqlite` `DatabaseSync`).
- Schema: uses pre-existing `workflows` and `workflow_runs` tables from `backend/src/db.ts`; creates module-owned
  tables `software_factories` and `project_profiles` with `CREATE TABLE IF NOT EXISTS`.
- Run log persistence: `workflow_runs.log` stores JSON `{ trigger, summary, error, entries: WorkflowRunLogEntry[] }`;
  legacy array logs (from `seed.ts`) are also parsed.
- Seeding: `seedWorkflowData` is gated by `settings['workflows.demoSeeded']` and uses `INSERT OR IGNORE`, adding
  `wf-weekly-triage`, `wf-pr-review`, `wf-docs-sync`, `cloud-release-notes`, `cloud-security-sweep` and seeded runs
  without clobbering `seed.ts` rows (`wf-1`, `wf-2`). `seedFactoryData` seeds three factories (one draft) when empty.
  `seedProjectProfileData` seeds `proj-desktop-app`, `proj-docs-site`, `proj-infra` when empty.
- `workflows.runNow`: requires existing, enabled workflow (disabled → `CONFLICT`); simulates a deterministic run
  (a `check` step whose detail contains `fail`, `error`, or `broken` fails the run, everything else succeeds) with
  per-step log entries, duration, summary, updates `workflows.last_run_at`, persists to `workflow_runs`, broadcasts
  `workflows.runUpdated` and `workflows.changed`, and returns the finished run.
- `automations.list`: derives summaries from workflows + runs; clouds are ids prefixed `cloud-` (source `cloud`,
  ownership `shared`, repository `octocat/copilot-desktop`); local ones are `personal`. Status: disabled when
  `enabled = 0`, `needs-input` when latest run is `blocked`, otherwise `active`. Groups are derived by membership:
  Cloud automations, Repository events, Scheduled automations, Manual runs; group status `attention` when a member's
  latest run failed or blocked.
- `templates.list`: 8 entries (6 templates, 2 skills with repository + `.github/skills/.../SKILL.md` or
  `.claude/skills/.../SKILL.md` paths).
- `factories.create` / `factories.update`: validate name, coerce stage list, default autonomy `manual`, code shipping
  `draft-pr`, status `draft`; `factories.list` returns `{ factories, drafts }` where drafts map factories with
  status `draft`.
- `projectProfile.get/update`: instructions limited to 2,000 bytes (`BAD_REQUEST` with byte message); memory toggle,
  autonomy, code shipping, and per-repository overrides (`{ [owner/repo]: { autonomy?, codeShipping? } }`).
- `dreaming.get`: deterministic per account + scope; 4 demo runs per scope (`succeeded`, `no-changes`, `failed`,
  `succeeded`) with timeline events, memory mutations (`added`/`updated`/`removed`, before/after text), PR numbers for
  repository scope; `run` is `null` when an unknown `runId` is requested.

## Frontend

Feature modules:
- `frontend/src/features/workflows/api.ts` — typed wrappers around `invoke` + event subscriptions.
- `frontend/src/features/workflows/useRpc.ts` — loading/error/reload hook used by all pages.
- `frontend/src/features/workflows/format.ts` — duration/time/byte formatters.
- `frontend/src/features/workflows/components/` — `WorkflowBadges`, `WorkflowEditorDialog`, `WorkflowRunsList`,
  `RunTimeline`, `ConfirmDialog`, `DreamingRunList`, `MemoryChangeList`.
- `frontend/src/features/softwareFactories/` — `AutonomyPicker`, `FactoryBadges`, `DraftEditor`.
- Styles: `frontend/src/features/workflows/workflows.css` (`wf-*`), `frontend/src/features/softwareFactories/softwareFactories.css`
  (`sf-*`), built on the shared CSS tokens and `@/components/ui`.

Pages and routes:
- `WorkflowsPage` (`/workflows`, `/workflows/:workflowId`) — tabs Automations / Groups / Runs / Dreaming driven by
  `?view=`; search + source filter; detail with steps, recent runs, Run now / Edit / Enable-Disable / Delete / Cloud
  view; create/edit dialog; live refresh via `workflows.runUpdated` and `workflows.changed`.
- `WorkflowRunPage` (`/workflow-runs/:runId?workflowId=`) — run summary, timeline, per-step outcome, Run automation
  again; subscribes to `workflows.runUpdated` to update live; loading / error / not-found states.
- `CloudWorkflowPage` (`/cloud/:workflowId`, `/cloud/:workflowId/:runId`) — cloud metadata (repository, ownership,
  runs on GitHub), runs list, selected run timeline, Run automation / Refresh / Enable-Disable / Copy link / Delete;
  not-found state for unknown cloud automations.
- `TemplatesPage` (`/templates`) — search, source and category filters, Templates and "Your skills" sections, "Use
  template" creates a workflow and opens it.
- `SoftwareFactoriesPage` (`/software-factories`, `/software-factories/factories`, `/software-factories/new`,
  `/software-factories/drafts/:draftId`, `/software-factories/:automationId/*`) — Factories / Automation groups /
  Drafts tabs, create form, factory detail with autonomy picker, code shipping, activate/pause/draft, stages; draft
  editor; automation/group detail.
- `ProjectPage` (`/projects/:projectId`) — profile identity dialog, instructions editor with 2,000-byte counter and
  memory switch, autonomy + code shipping + per-repository overrides, matching project automations.
- `TakeoffPage` (`/takeoff/:projectId?`) — project selector, "Needs you" banner for `needs-input` automations, account
  default / project level / repository overrides for autonomy and code shipping, project automations.
- `DreamingPage` (`/dreaming/:accountId/:scope/:runId`) — run overview, timeline, memory change list, failure banner,
  PR link, recent runs sidebar, unavailable run state.

All pages implement loading, empty, and error states and perform real RPC reads/writes.

## Verification

- `npx tsc --noEmit -p shared/tsconfig.json` — no errors in `shared/src/domain/workflows.ts`.
- `npx tsc --noEmit -p backend/tsconfig.json` — no errors in `backend/src/commands/workflows.ts`.
- `npx tsc --noEmit -p frontend/tsconfig.json` — no errors in `frontend/src/features/workflows/**`,
  `frontend/src/features/softwareFactories/**`, and the eight owned pages.
- `npx vite build --config frontend/vite.config.ts frontend` — production build succeeds.
- Backend smoke test against `CommandRegistry` + in-memory SQLite exercised all 16 registered methods (list/get/
  create/update/runNow/failure simulation/disabled conflict/delete, templates, automations, factories, project
  profiles, byte-limit rejection, dreaming personal/repository/unknown run).
- Full WebSocket bootstrap test (`bootstrap()` + WS client with token) verified `workflows.list`, `workflows.runNow`
  (event `workflows.runUpdated` received), `workflows.runs`, `automations.list`, `templates.list`, `factories.list`,
  `dreaming.get`, `projectProfile.get`, and `NOT_FOUND` error on unknown workflow.
