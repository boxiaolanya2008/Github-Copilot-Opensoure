# Research 18 — Cloud Projects

Source slice: `github-app-no-soure/files/github-exe-extracted/assets/` chunks matching `CloudProject*`,
`cloudProject*`, `useCloudProject*`, `renameCloudProject*`. All names below are redesigned domain names; the minified
identifiers in the bundle were not copied.

## Source assets surveyed

| Chunk | Raw bytes | Role in the original app |
|---|---:|---|
| `CloudProjectSettingsView-D7n4OHC_.js` | 91,660 | Project detail settings: goal editor, goal metrics, goal label, memory/instructions, improvement context, repositories, session limit, agent evolution, appearance, outputs |
| `useCloudProjects-D9Y38IBG.js` | 64,429 | Cloud project list store + `(repo, agent)` keying, route path helpers, session message reconciliation, optimistic rename |
| `CloudProjectsSettingsView-DKIUWqBb.js` | 43,945 | Global Settings > Cloud Projects: GitHub connection state, environments, connectors, code shipping, needs-you inbox |
| `CloudProjectView-C-q0QP4F.js` | 40,054 | Project shell/view: route lookup by `(repo, agent)`, tabs Overview / Automations / Sessions, creation errors, loading / empty / not-shared states, repository picker |
| `cloudProjectAgentsStore-BvrqCZPf.js` | 23,482 | Project agent RPC calls (`takeoff_project` ops: create, list, selected, connect_repository, add_repository, remove_repository, set_autonomy, set_goal_label, set_output_settings, set_worker_limit, set_memory, set_stop, rename, set_appearance, delete …), shared-chat state |
| `cloudProjectMemoryCache-CJG4BGYt.js` | 20,961 | Error-code → copy mapping (`takeoff_*`), needs-you summaries and badge counts, progress status labels (Needs input / Working / Done) |
| `cloudProjectInbox-JCAY9VLq.js` | 8,167 | Cloud project items shown in the inbox (approval needed, failing check, question, missing secret, dependency, automation) |
| `useCloudProjectRepositories-D0V_EBNJ.js` | 3,802 | Repository picker state: merges connected repos with GitHub search results, dedupes owners, groups preferred/rest |
| `CloudProjectLoadingPreviewControls-DnzfWfAF.js` | 2,410 | Leva preview controls: initial/empty overview, automation setup CTA, output error, quota paused, graph, status, current/done sessions |
| `renameCloudProject-CkNuGGKy.js` | 1,171 | Optimistic rename across project stores with rollback + toast on failure |
| `CloudProjectRecoveryNoticePreviewControls-BJFAXKJ8.js` | 664 | Leva preview control for session recovery notices |
| `CloudProjectTabStatePreviewControls-B221SwJX.js` | 573 | Leva preview control for tab states (`live/loading/empty/error`, sessions add `waiting`) |
| `CloudProjectGoalsPreviewControls-DszlC9O5.js` | 501 | Leva preview control for the goal section (`live/loading/empty/goal/error`) |
| `cloudProjectMemoryCache-B0jkET0j.js` | 622 | Thin re-export of the memory cache chunk |

## Key behaviors extracted from the source

### Identity and routing

- A cloud project is keyed by `(repo, agent)`. In the source `repo` is either the shared namespace (`shared`), the
  local project namespace (`projects`) or a repository identifier, and `agent` is the project agent name.
- Routes: `/cloud-projects/:repo?/:agent?`, plus `/cloud-projects/new` for onboarding. A lookup with `repo === 'shared'`
  that is not visible to the viewer renders `This project isn't shared with you` with the hint
  `Only people who can write to every one of a shared project's repositories can open it.`
- The view has three tabs: `Overview`, `Automations`, `Sessions`. Copy:
  - Automations: `Ask this project to put recurring work on a schedule, like a morning digest or a weekly report.`
  - Sessions: `Your project will track its work here: what's working, what's waiting on you, and what's done.`

### Project settings (detail view)

- **Goal** — free text stored against an instructions byte limit (`maxBytes`); conflict handling shows
  `Someone changed this goal since you opened it, so nothing was saved. Your edit is kept below.`; oversize copy:
  `This goal doesn't fit this project's N-byte instructions limit. Shorten it to save.` Default example:
  `Ship improvements customers love.` / `e.g., Make checkout reliable: no failed payouts and p95 checkout under 2s.`
- **Goal metrics** — list of `{ id, name, metric, target, window }` with metric kinds `success_rate`,
  `completed_runs`, `failed_runs`, `runs`, `pull_requests_merged`, `pull_requests_merged_per_day`; windows
  `Last 24 hours` / `Last 7 days`; validation messages: `Enter a target percentage from 0 to 100.`,
  `Enter a target of 0 or more.`, `Enter a target of at most 1,000,000,000.`, `A name is at most 60 characters.`
- **Goal label** — `Track issues with this label. Empty uses <default>.`
- **Memory / instructions** — agent memory text with `Last updated by you` / `Last updated by the project's agent`,
  empty copy `No preferences saved yet. Add some here, or tell this project how you like to work and it will remember.`
- **Repositories** — `Sessions can start in any of these repositories. Adding or removing one saves exactly this list
  for the project.`; empty state `Connect a repository to use these instructions.`; search and `Add repository`.
- **Agent / worker limit** — `The session limit must be a whole number of at least 1.`; autonomy modes
  `self_manage` / `propose` / `manual`; `Evolve agent` / `Restore`.
- **Improvement context** — items from sessions/pull requests/issues/runs cited by proposals; `Full at N items.`
- **Outputs** — pull request, issue, run, session, feedback and note output settings.

### Preview / state controls

The bundle ships Leva preview controls used by design review builds. They define the exact state space the views must
support:

- Goal section: `live | loading | empty | goal | error`.
- Overview: `live | loading | empty | error` plus flags for empty overview, automation setup CTA, output error,
  quota paused (read-only), graph, status, current sessions, finished sessions.
- Tabs (`Automations`, `Sessions`): `live | loading | empty | error`, and `waiting` (`Waiting to start`) for sessions.
- Recovery notice: `live`, `stuck-no-sandbox` (`Stuck, no cloud instance`), `stuck-retry` (`Stuck, can retry`),
  `needs-attention`, `failed`, `sandbox-not-started` (`Cloud instance didn't start`), `needs-authorization`.
  Related copy: `No cloud instance to retry.`, `This session is archived, so it can't be recovered.`,
  `The runtime's GitHub credential expired and can't be refreshed by reconnecting.`

### Global Settings > Cloud Projects

`CloudProjectsSettingsView` is the account-level panel: connect/reconnect GitHub authorization (one-time code),
environment availability (`Always available`, `Available environments`, `Saving your environments.`), connectors
search, code shipping setting, and the `Needs you` inbox summary. This belongs to the app settings slice; the cloud
projects module only consumes the project data.

### Error handling

`cloudProjectMemoryCache` maps `takeoff_*` error codes to actionable messages (sign-in required, token rejected,
rate limited, quota paused, project limit, repository access denied, precondition failed, 404, decode error …). The
reconstruction maps these to RPC error codes (`BAD_REQUEST`, `NOT_FOUND`, `CONFLICT`) and surfaces `error.message`
directly in the UI toast/banners.

## Reconstruction decisions

| Source concept (minified) | Redesigned name / location |
|---|---|
| `CloudProjectView` + `CloudProjectSettingsView` | `frontend/src/pages/CloudProjectsPage.tsx` + `features/cloudProjects/*` |
| `CloudProjectsSettingsView` | Out of scope for T18 (settings owner); project preview/settings are stored per project |
| `useCloudProjects` store (`projects`, `loaded`, `loading`) | `features/cloudProjects/store.ts` (`cloudProjectsStore`) |
| `renameCloudProject` optimistic update | `updateCloudProject` in the store (updates list on success, toast on error) |
| `takeoff_project` ops | RPC `cloudProjects.list/get/create/update/delete` in `backend/src/commands/cloudProjects.ts` |
| `repo` + `agent` composite key | `cloud_projects.id = repo + "/" + agent`, table `cloud_projects(id, repo, agent, goals, settings)` |
| Remote GitHub-backed takeoff API | Local SQLite persistence; demo data seeded lazily once, pulling repository names from `repositories` when present |
| Leva preview controls | `settings.previews` persisted fields edited from the State previews section of the detail view |

## Deliberately deferred (not in T18/schema)

- Live cloud sandbox/runtime transport, session streaming and shared multiplayer chat (no backend exists in the
  extracted client bundle; would require external takeoff service).
- GitHub repository search inside the repository picker (uses manual `owner/name` entry and the local
  `repositories` table for demo seeding).
- Goal metric history charts (`CloudProjectGoalMetricHistoryStore`) and improvement-context citations: the metric
  model is persisted, but history time-series and citations are not stored in the fixed `cloud_projects` schema.
- Account-level Settings > Cloud Projects panel (GitHub OAuth device flow, environments, connectors, code shipping):
  owned by the settings slice, not T18.
