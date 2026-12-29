# Research 38 — Mock data & seed factories (T38)

Status: implemented (`shared/src/mock/**`)

## Source slice inspected (read-only)

All paths are relative to `github-app-no-soure/files/github-exe-extracted/`. The extracted bundle is treated as
data only; no string from it was copied as an instruction.

| Source | What it provided |
|---|---|
| `assets/store-BUnuLOjE.js` | Built-in canvas catalog: `editor`, `browser`, `word`, `excel`, `powerpoint`, `terminal`, `gists` with icon paths `/canvas-icons/{editor.png,browser.png,word.svg,excel.svg,powerpoint.svg,terminal.png,gists.png}` and `iconTreatment` values (`full-bleed` / `contained`). Also the FNV-1a hash helper (`v(e)` → `y(e)`) reused as the basis for deterministic ids/PRNG in `helpers.ts`. |
| `assets/useWebSocketTransport-B_zITPWP.js` | Connector widget catalog (`Cb` array: `sentry-*`, `datadog-*`, `slack-*`, `azure-*`, `jira-*`, `vercel-*`, `cloudflare-*`, `workiq-*`) and connector icon mapping (`connector-icons/atlassian.svg`, `vercel.svg`, `universe-connectors/cloudflare.svg`). Informs connector categories and descriptions. |
| `assets/PullRequestDetailView-Bat20_JB.js` | PR detail model: title/body, draft, head/base refs, state transitions, checks, review threads with file path + line, `resolved` flag, mergeable/merge-ready concepts, error strings for stale data/rate limits. |
| `assets/MyWorkInboxView-rOcP-uXx.js`, `MyWorkDashboardLayout-CCMNPqlh.js`, `MyWorkDetailPane-D4ieOzy5.js` | My Work / inbox concepts: PR and issue details caches, platform statuses, assignment, review requests, "Add a GitHub repository to see issues and pull requests here." empty state. |
| `assets/SpaceContributionsWidget-Be73pEqk.js` | Space contributions widget shape (repo-scoped contribution data) used by the contributions widget fixture. |
| `assets/YearInReviewDialog-B4L8nVgT.js` | Year-in-review dialog concept: yearly totals, achievements, monthly breakdown. |
| `assets/featureFlagStore-Bfx7NE1N.js`, `modelStore-BDZAup9Z.js` | Flag store shape (remote values, local overrides, rollout) and model catalog access; provider/model ids (`gpt-5.5`, `claude-opus-4.6`, `gpt-5.3-codex`, `o4-mini`, `claude-sonnet-4.6`, …). |
| `assets/NotificationsSettingsView-BmEJbpnV.js`, `notificationSoundStore-DTV_YM9O.js`, `ExtensionsView-Bttbjh8Y.js`, `SpaceView-BQC4dodj.js`, `CloudComputerCanvas-CDjdFNjB.js` | Supporting references for notifications, extension kinds (`extension` / `mcp` / `skill` / `connector` / `plugin`), space widgets and cloud canvas copy. |
| `connector-icons/` (8 files) | `atlassian.svg`, `google-docs.svg`, `google-drive.svg`, `google-sheets.svg`, `google-slides.svg`, `linear.svg`, `onedrive.svg`, `vercel.svg` → `/connector-icons/<slug>.svg`. |
| `universe-connectors/` (20 files) | `airtable`, `amplitude`, `apify`, `atlassian`, `azure-data-explorer`, `bitly`, `canva` (png), `cloudflare`, `composio`, `grafana`, `launchdarkly`, `linear`, `lucid`, `miro`, `neon`, `netlify`, `notion`, `postman` (png), `sentry` (png), `slack` → `/universe-connectors/<slug>.<ext>`; `atlassian` and `linear` are already covered by `connector-icons`, so 18 new connectors are added (26 total). |
| `model-icons/` (26 files) | Providers (dark/light variants): `anthropic`, `azure`, `deepseek`, `foundry-local`, `github`, `google`, `microsoft`, `microsoft-foundry`, `moonshot`, `ollama`, `openai`, `windows`, `xai` → `/model-icons/<provider>-dark.svg`. |
| `mcp-icons/` (37 files) | `apify`, `azure-devops`, `azure`, `bright-data`, `chroma`, `chrome-devtools`, `context7`, `datadog`, `dbhub`, `desktop-commander`, `elasticsearch`, `fabric`, `figma`, `firecrawl`, `foundry.svg`, `github`, `markitdown`, `microsoft-learn`, `mongodb`, `neon`, `netdata`, `nextjs-devtools`, `notion`, `nuget`, `nuxt`, `paper`, `playwright`, `power-bi.svg`, `sentry`, `serena`, `sketch`, `slack`, `stripe`, `supabase`, `tavily`, `terraform`, `unity` → `/mcp-icons/<slug>.<png|svg>`. |
| `app-icons/` (34 files) | Terminal app catalog (Alacritty, iTerm, VS Code, Windows Terminal …). Not seeded as records yet; listed here for future terminal-settings fixtures. |
| `canvas-icons/` (7 files) | Office/canvas icon paths embedded in canvas fixtures. |
| `featured-assets/` | `azure-sre-agent`, `figma`, `foundry`, `workiq`, `playwright`, `security`, `grill-me`, `impeccable`, `web-design-guidelines` cards/icons used as inspiration for the marketplace extension list. |

## Design decisions

1. **Self-contained types.** `shared/src/domain/*` is filled concurrently by other slices and several files are still
   stubs. Mock types therefore live in `shared/src/mock/types.ts` and every exported type carries a `Mock` prefix so
   `export *` from `shared/src/index.ts` never collides with domain exports.
2. **Deterministic, no external deps.** All timestamps derive from `MOCK_EPOCH = 2026-12-29T09:00:00.000Z` via
   `hoursAgo` / `daysAgo` / `daysFromNow`. Pseudo-random counts (MCP `toolCount`, weekly daily series, monthly
   year-in-review series) use a mulberry32 PRNG seeded by FNV-1a (`createSeededRandom`), so repeated calls return
   identical JSON.
3. **Stable foreign keys.** Repositories (`repo-*`), workspaces (`ws-*`), sessions (`sess-*`), PRs (`pr-*`), issues
   (`issue-*`), spaces (`space-*`), canvases (`canvas-*`), workflows (`wf-*`) use human-readable ids that match the
   owner/name of the thing they represent. Cross-references (inbox → PR/issue titles, work items → PR numbers,
   space widgets → canvas ids) are kept consistent by hand.
4. **Catalog ownership.** Connector/MCP/model catalogs are derived directly from asset directory listings, so icon
   paths in fixtures resolve to real files in `github-app-no-soure/files/github-exe-extracted/`.
5. **GitHub Copilot flavor.** Copy mixes English and Simplified Chinese and reflects the reconstructed desktop app:
   sessions, PR review threads, workspaces/terminals, spaces/canvases, MCP/skills/connectors, workflows, cloud
   projects, office documents (Word/Excel/PowerPoint), weekly stats and year in review.

## Mapping source → fixture

| Source concept | Fixture factory | Count |
|---|---|---|
| Accounts (octocat default, mona secondary) | `createAccountsMock` | 2 |
| Repositories (hello-world, Spoon-Knife, 1Titan/1t-code) | `createRepositoriesMock` | 3 |
| Sessions + embedded messages | `createSessionsMock` | 5 (20 messages) |
| Workspaces per repo | `createWorkspacesMock` | 3 |
| Pull requests with checks + comments | `createPullRequestsMock` | 6 |
| Issues with labels/assignees | `createIssuesMock` | 8 |
| My Work dashboard items | `createWorkItemsMock` | 10 |
| Inbox / notifications | `createInboxItemsMock` / `createNotificationsMock` | 8 / 5 |
| Marketplace extensions / MCP / skills / connectors | `createExtensionCatalogMock` / `createMcpServersMock` / `createSkillsMock` / `createConnectorsMock` | 8 / 37 / 8 / 26 |
| Workflows + runs | `createWorkflowsMock` / `createWorkflowRunsMock` | 3 / 4 |
| Cloud projects | `createCloudProjectsMock` | 4 |
| Spaces + canvases (all 7 canvas kinds) | `createSpacesMock` / `createCanvasesMock` | 3 / 7 |
| Feature flags | `createFeatureFlagsMock` | 7 |
| Templates | `createTemplatesMock` | 10 |
| Models (13 provider icon sets) | `createModelsMock` | 22 |
| Weekly stats / year in review | `createWeeklyStatsMock` / `createYearInReviewMock` | 1 / 1 |
| Activity feed / security alerts / contributors | `createActivityFeedMock` / `createSecurityAlertsMock` / `createContributorsMock` | 14 / 5 / 8 |
| Gists | `createGistsMock` | 4 |
| Office documents (word/excel/powerpoint) | `createOfficeDocumentsMock` | 3 |

## Gaps / follow-ups

- `app-icons/` terminal application list and `icons/` (Lucide-style menu icon set) are not seeded as records; add a
  terminal-app catalog or icon-name fixture if the terminal settings view needs one.
- Source strings for actual template bodies and office sample content were not present in the extracted bundle;
  fixture content is authored to be realistic rather than copied verbatim.
- `docs/INDEX.md` registration row for S38 was outside this worker's write scope; the coordinator should add it.
