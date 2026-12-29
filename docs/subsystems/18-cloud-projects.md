# S18 — Cloud Projects

Status: implemented (T18). Owns the cloud project lifecycle: list, detail, goals, goal metrics, settings and
loading / empty / error / recovery preview states. Source research is in
[research/18-cloud-projects.md](../research/18-cloud-projects.md).

## Files

| Path | Responsibility |
|---|---|
| `shared/src/domain/cloudProjects.ts` | Types, patch contracts, RPC params/results, constants, option metadata, default builders, validation helpers |
| `backend/src/commands/cloudProjects.ts` | RPC command registration and SQLite persistence for `cloud_projects` |
| `frontend/src/features/cloudProjects/store.ts` | `cloudProjectsStore` (`createStore`/`useStore`), load + create/update/delete actions, change-event sync |
| `frontend/src/features/cloudProjects/CloudProjectList.tsx` | Left sidebar: search, list, loading/error/empty states |
| `frontend/src/features/cloudProjects/CloudProjectCreateDialog.tsx` | Create dialog (name, repo, agent, autonomy, goal) |
| `frontend/src/features/cloudProjects/CloudProjectDetail.tsx` | Right detail: header, Overview / Automations / Sessions tabs, recovery banner, goals, settings |
| `frontend/src/features/cloudProjects/CloudProjectGoalsSection.tsx` | Goal text editor with byte limit, goal metrics CRUD |
| `frontend/src/features/cloudProjects/CloudProjectSettingsSection.tsx` | Name/description, repositories, agent/autonomy/session limit/instructions, goal label, appearance, outputs, preview states, delete |
| `frontend/src/features/cloudProjects/CloudProjectPreviewNotice.tsx` | Recovery notice banner and loading/empty/error/waiting/goal-summary preview blocks |
| `frontend/src/features/cloudProjects/cloudProjects.css` | Feature-scoped styles prefixed `cloud-projects-` |
| `frontend/src/pages/CloudProjectsPage.tsx` | Route `/cloud-projects/:repo?/:agent?` — layout, selection, navigation, toast |

## Persistence

Table (pre-created in `backend/src/db.ts`):

```sql
cloud_projects(id TEXT PRIMARY KEY, repo TEXT, agent TEXT, goals TEXT, settings TEXT)
```

- `id` is `cloudProjectId(repo, agent)` = `"<repo>/<agent>"`; `(repo, agent)` is unique by construction.
- `goals` JSON matches `CloudProjectGoals` (text, maxBytes, updatedAt, updatedBy, metrics).
- `settings` JSON matches `CloudProjectSettings` (name, description, repositories, autonomy, instruction, workerLimit,
  goalLabel, appearance, output, previews, createdAt, updatedAt).
- Demo seeding runs once on the first cloud-projects RPC; the marker `cloudProjects.seeded` is stored in the
  `settings` key/value table so deleting every project does not resurrect demo data. Demo repositories are read
  from the `repositories` table when it has rows, otherwise fall back to `octocat/hello-world`,
  `octocat/spoon-knife`, `octocat/linguist`.

## RPC contract (`backend/src/commands/cloudProjects.ts`)

`registerCommands(registry, deps)` where `deps = { db: DatabaseSync, bus?: EventBus }`.

| Method | Params | Result | Errors |
|---|---|---|---|
| `cloudProjects.list` | none | `{ projects: CloudProject[] }` sorted by repo, agent | — |
| `cloudProjects.get` | `{ id }` | `{ project }` | `BAD_REQUEST`, `NOT_FOUND` |
| `cloudProjects.create` | `{ repo, agent, goals?, settings? }` | `{ project }` | `BAD_REQUEST`, `CONFLICT` |
| `cloudProjects.update` | `{ id, patch }` | `{ project }` | `BAD_REQUEST`, `NOT_FOUND`, `CONFLICT` |
| `cloudProjects.delete` | `{ id }` | `{ id, deleted: true }` | `BAD_REQUEST`, `NOT_FOUND` |

Validation rules:

- `repo`: `owner/name` or plain name (`[A-Za-z0-9_.-]`, optional single `/`), required.
- `agent`: required on create, defaults to `copilot`; `[A-Za-z0-9][A-Za-z0-9_.-]{0,39}`.
- `goals.text`: UTF-8 byte length ≤ `goals.maxBytes` (default 8000).
- `goals.metrics`: ≤ 8 entries; `success_rate` target 0–100; all targets 0–1,000,000,000; window `day|week`;
  unit derived from metric kind.
- `settings.name`: 1–80 chars; `description` ≤ 280; `instruction` ≤ 20000; `goalLabel` ≤ 50 (empty resets to
  `copilot`); `workerLimit` integer 1–50; `repositories` unique, valid repo names, ≤ 50; autonomy ∈
  `self_manage|propose|manual`; previews must use known state values.
- Renaming `agent`/`repo` moves the row to the new id and swaps the primary repository in `settings.repositories`.
- Every mutation broadcasts `cloudProjects.changed` with `{ action, id, project? }`; the frontend store upserts or
  removes without refetching.

## Frontend behavior

- Route `/cloud-projects/:repo?/:agent?`; links encode repo and agent with `encodeURIComponent` via
  `cloudProjectRoute`. With no params the page replaces the URL with the first project once loaded.
- Unknown project renders `This project isn't available` with a shortcut to the first project and New project;
  `repo === 'shared'` uses the shared-project copy from the source view.
- List states: loading skeletons, error with retry, empty (first project CTA), search-no-match, populated.
- Detail states: loading/empty/error/waiting preview blocks driven by `settings.previews`; recovery banner rendered from
  `previews.recoveryNotice` with copy/tone per notice; `goal` preview state renders a goal summary card.
- Goal section tracks dirty state, byte counter, max-bytes validation, and metric add/edit/remove (form validation
  mirrors backend). Settings section validates all fields client-side before calling `update`; reset restores the
  persisted project; delete requires an inline confirmation.
- Notices (success/error) appear as a toast stack and auto-dismiss after 5 seconds.

## Verification

- `npx tsc --noEmit -p shared/tsconfig.json` — no errors in `cloudProjects.ts`.
- `npx tsc --noEmit -p backend/tsconfig.json` — no errors in `commands/cloudProjects.ts`.
- `npx tsc --noEmit -p frontend/tsconfig.json` — no errors in `features/cloudProjects/*` or `pages/CloudProjectsPage.tsx`.
- Command smoke test against in-memory SQLite verified: lazy seeding, create, get, update (goal + metric + worker
  limit), validation errors (`BAD_REQUEST`), duplicate conflict (`CONFLICT`), rename moving id, delete, `NOT_FOUND`.

## Known limits

- No live cloud sandbox/session data source; Sessions and Automations tabs show preview-state content.
- Settings > Cloud Projects (account GitHub connection, environments, connectors) is not part of this subsystem.
