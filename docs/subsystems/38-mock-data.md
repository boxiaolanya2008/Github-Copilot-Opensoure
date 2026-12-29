# S38 — Mock Data & Seed Factories

Status: implemented (reconstructed)

## Scope

Deterministic, dependency-free fixture factories under `shared/src/mock/` that provide realistic seed data for
every major domain of the reconstructed Copilot desktop app: accounts, repositories, sessions/messages, workspaces,
pull requests, issues, My Work, inbox/notifications, extensions/MCP/skills/connectors, workflows/runs, cloud
projects, spaces/canvases, feature flags, templates, models, weekly stats, year in review, activity feed, security
alerts, contributors, gists and office document samples.

## Module map

| Path | Responsibility |
|---|---|
| `shared/src/mock/types.ts` | All `Mock*` domain interfaces and `MockSeedBundle`. Prefixed to avoid `export *` clashes with `shared/src/domain`. |
| `shared/src/mock/helpers.ts` | `MOCK_EPOCH` (`2026-12-29T09:00:00.000Z`), `hoursAgo`, `daysAgo`, `daysFromNow`, FNV-1a (`fnv1a`), mulberry32 PRNG (`createSeededRandom`), `between`, `titleCaseSlug`, `avatarUrl`, `commitSha`. Internal only. |
| `shared/src/mock/accounts.ts` | `createAccountsMock` → 2 accounts (`octocat` default, `mona`). |
| `shared/src/mock/repositories.ts` | `createRepositoriesMock` → 3 repos (`octocat/hello-world`, `octocat/Spoon-Knife`, `1Titan/1t-code`). |
| `shared/src/mock/sessions.ts` | `createSessionsMock` → 5 sessions (statuses: working, answer-required, completed, paused, failed) with embedded messages. |
| `shared/src/mock/workspaces.ts` | `createWorkspacesMock` → 3 workspaces, one per repo, with git status/ahead-behind/layout. |
| `shared/src/mock/pullRequests.ts` | `createPullRequestsMock` → 6 PRs across repos with checks and inline review comments. |
| `shared/src/mock/issues.ts` | `createIssuesMock` → 8 issues with labels, assignees, milestones. |
| `shared/src/mock/workItems.ts` | `createWorkItemsMock` → 10 My Work entries mixing PR review, issues, todos, security. |
| `shared/src/mock/inbox.ts` | `createInboxItemsMock` (8) and `createNotificationsMock` (5). |
| `shared/src/mock/extensions.ts` | `createExtensionCatalogMock` (8), `createMcpServersMock` (37), `createSkillsMock` (8), `createConnectorsMock` (26), `createExtensionsCatalogMock` (combined), `connectorDisplayName`. Slugs/icons mirror extracted asset directories. |
| `shared/src/mock/workflows.ts` | `createWorkflowsMock` (3: PR CI, nightly schedule, manual release) and `createWorkflowRunsMock` (4 runs with logs). |
| `shared/src/mock/cloudProjects.ts` | `createCloudProjectsMock` → 4 cloud projects with agent, goals and settings. |
| `shared/src/mock/spaces.ts` | `createSpacesMock` (3 spaces with widgets) and `createCanvasesMock` (7 canvases, one per built-in kind). |
| `shared/src/mock/flags.ts` | `createFeatureFlagsMock` → 7 flags with rollout and source. |
| `shared/src/mock/templates.ts` | `createTemplatesMock` → 10 templates (prompt/workflow/canvas/document). |
| `shared/src/mock/models.ts` | `createModelsMock` → 22 models across 13 provider icon sets. |
| `shared/src/mock/stats.ts` | `createWeeklyStatsMock`, `createYearInReviewMock`, `createActivityFeedMock` (14), `createSecurityAlertsMock` (5), `createContributorsMock` (8). |
| `shared/src/mock/gists.ts` | `createGistsMock` → 4 gists with file contents. |
| `shared/src/mock/office.ts` | `createOfficeDocumentsMock` → 1 Word doc, 1 Excel workbook (2 sheets + formulas), 1 PowerPoint deck (3 slides). |
| `shared/src/mock/seed.ts` | `createSeedBundle(): MockSeedBundle` assembling every factory output. |
| `shared/src/mock/index.ts` | Public barrel; re-exported by `shared/src/index.ts`. |

## `MockSeedBundle` keys

`accounts, repositories, sessions, workspaces, pullRequests, issues, workItems, inboxItems, notifications,
extensions, mcpServers, skills, connectors, workflows, workflowRuns, cloudProjects, spaces, canvases, flags,
templates, models, weeklyStats, yearInReview, activityFeed, securityAlerts, contributors, gists, officeDocuments`.

## Contracts & invariants

- **Determinism:** every factory is pure; two calls to `createSeedBundle()` produce byte-identical JSON. No
  `Date.now()` / `Math.random()` / network / filesystem access.
- **Fixed counts:** accounts 2, repositories 3, sessions 5 (20 messages total), workspaces 3, pullRequests 6,
  issues 8, workItems 10, inboxItems 8, notifications 5, extensions 8, mcpServers 37, skills 8, connectors 26,
  workflows 3, workflowRuns 4, cloudProjects 4, spaces 3, canvases 7, flags 7, templates 10, models 22,
  activityFeed 14, securityAlerts 5, contributors 8, gists 4, officeDocuments 3.
- **Stable ids:** `acc-*`, `repo-*`, `sess-*`, `ws-*`, `pr-*`, `issue-*`, `wi-*`, `inbox-*`, `notif-*`, `ext-*`,
  `mcp-*`, `skill-*`, `conn-*`, `wf-*`, `run-*`, `cp-*`, `space-*`, `canvas-*`, `gist-*`, `doc-*`, `sheet-*`,
  `deck-*`.
- **Fresh objects:** factories construct new literals on each call; label/assignee arrays are copied so callers can
  mutate results without affecting later calls.
- **Asset alignment:** connector icon paths (`/connector-icons/*`, `/universe-connectors/*`), MCP icons
  (`/mcp-icons/*`), model icons (`/model-icons/<provider>-dark.svg`), canvas icons (`/canvas-icons/*`) and
  featured extension icons (`/featured-assets/*`) point at files present in
  `github-app-no-soure/files/github-exe-extracted/`.
- **Internal consistency:** Excel sample rows sum to their `Weekly!B9:G9` formulas; PR/issue numbers mentioned in
  inbox items, notifications, work items and activity feed match fixture titles; workspace `repoId`s reference
  existing repositories.

## Usage

```ts
import { createSeedBundle, createPullRequestsMock } from '@copilot-rebuild/shared';

const seed = createSeedBundle();
```

Backend seeding (`backend/src/seed.ts`) may map these collections onto its SQLite tables; frontend demo/storybook
code may import individual factories to keep bundle size small.

## Verification

- `npx tsc --noEmit -p shared` passes.
- Runtime smoke check: `createSeedBundle()` returns the counts above and `JSON.stringify` equality holds across two
  calls.

## Related

- Source mapping and asset-slice notes: [research/38-mock-data.md](../research/38-mock-data.md)
- Module README: [shared/src/mock/README.md](../../shared/src/mock/README.md)
- Registry index row for S38 to be added to [docs/INDEX.md](../INDEX.md) by the coordinator (outside T38 write scope).
