# `shared/src/mock` — Deterministic seed data

Zero-dependency TypeScript factories that produce realistic GitHub Copilot desktop data for tests, the backend
seeder and the frontend demo mode. Every factory is pure and deterministic: timestamps are anchored to a fixed
epoch (`2026-12-29T09:00:00.000Z`) and any pseudo-random value comes from a seeded PRNG keyed on the record id.

## Usage

```ts
import { createSeedBundle, createPullRequestsMock } from '@copilot-rebuild/shared';

const bundle = createSeedBundle();
const prs = createPullRequestsMock();
```

`createSeedBundle()` returns every collection keyed by name (see `MockSeedBundle` in `types.ts`).

## Modules

| File | Factories / exports | Notes |
|---|---|---|
| `types.ts` | `Mock*` domain types, `MockSeedBundle` | All exported names carry a `Mock` prefix to avoid collisions with `shared/src/domain` |
| `helpers.ts` | fixed epoch, FNV-1a, seeded PRNG, time offsets | Internal only; not re-exported from `index.ts` |
| `accounts.ts` | `createAccountsMock` (2) | `octocat` (default) and `mona` |
| `repositories.ts` | `createRepositoriesMock` (3) | `octocat/hello-world`, `octocat/Spoon-Knife`, `1Titan/1t-code` |
| `sessions.ts` | `createSessionsMock` (5) | Each session embeds its messages (4–5 per session) |
| `workspaces.ts` | `createWorkspacesMock` (3) | One per repository, mixed clean/dirty states |
| `pullRequests.ts` | `createPullRequestsMock` (6) | Checks, inline comments, review decisions |
| `issues.ts` | `createIssuesMock` (8) | Labels, assignees, milestones |
| `workItems.ts` | `createWorkItemsMock` (10) | Aggregated My Work entries across repos |
| `inbox.ts` | `createInboxItemsMock` (8), `createNotificationsMock` (5) | Inbox references PR/issue numbers from fixtures |
| `extensions.ts` | `createExtensionCatalogMock`, `createMcpServersMock` (37), `createSkillsMock` (8), `createConnectorsMock` (26), `createExtensionsCatalogMock` | MCP/connector slugs and icons match `github-app-no-soure/.../mcp-icons`, `connector-icons`, `universe-connectors` |
| `workflows.ts` | `createWorkflowsMock` (3), `createWorkflowRunsMock` (4) | CI, nightly schedule, manual release |
| `cloudProjects.ts` | `createCloudProjectsMock` (4) | Agents, goals, environments |
| `spaces.ts` | `createSpacesMock` (3), `createCanvasesMock` (7) | Widgets and all seven canvas kinds |
| `flags.ts` | `createFeatureFlagsMock` (7) | Remote / local / override sources |
| `templates.ts` | `createTemplatesMock` (10) | Prompt, workflow, canvas, document templates |
| `models.ts` | `createModelsMock` (22) | Provider icon paths match `model-icons` |
| `stats.ts` | `createWeeklyStatsMock`, `createYearInReviewMock`, `createActivityFeedMock`, `createSecurityAlertsMock`, `createContributorsMock` | Weekly daily series, 2026 monthly series, alerts, contributors |
| `gists.ts` | `createGistsMock` (4) | Multi-file gist samples |
| `office.ts` | `createOfficeDocumentsMock` (3) | Word sections, Excel sheets/formulas, PowerPoint slides |
| `seed.ts` | `createSeedBundle` | Assembles every collection above |

## Invariants

- Fixed counts are part of the contract (accounts 2, repositories 3, sessions 5, workspaces 3, PRs 6, issues 8,
  workflows 3, spaces 3, models 22, MCP servers 37, connectors 26). Tests may assert them.
- Referential ids are stable: `repo-*`, `ws-*`, `sess-*`, `pr-*`, `issue-*`, `space-*`, `canvas-*`, `wf-*`.
- No imports outside this folder, so the module can be consumed by `shared`, `backend` and `frontend` alike.
- Formulae: `Weekly!B9:F9` sums rows 2–8; row values in `office.ts` are consistent with the formula targets.

See [docs/subsystems/38-mock-data.md](../../../docs/subsystems/38-mock-data.md) for the subsystem registry entry and
[docs/research/38-mock-data.md](../../../docs/research/38-mock-data.md) for source mapping.
