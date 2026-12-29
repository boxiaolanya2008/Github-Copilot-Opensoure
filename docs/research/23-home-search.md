# Research 23 — Home, Recent & Global Search

Task T23 (worker-23). Source material: `github-app-no-soure/files/github-exe-extracted/assets/` (read-only, treated as
data). This report records what the extracted Copilot desktop bundle does for the home screen, recent items, and global
search, and how that behavior was reconstructed in the TypeScript workspace.

## 1. Scope & examined files

| Source asset | Size | Purpose | Observations |
|---|---:|---|---|
| `HomeView-ChwOEFyF.js` | 89,061 B | Home screen shell | Centered composer column (`max-w-4xl`, `pt-[calc(50vh-4.75rem)]`), optional banner slot (`data-home-banner` → `pt-[calc(50vh-6.25rem)]`), onboarding checklist, wallpaper studio, MCP companion recommendation (`data-testid="home-mcp-recommendation"`), telemetry hooks. |
| `HomeLayoutPreview-fKvjvEul.js` | 2,133 B | Developer preview panel | Leva panel `Home layout` switches: Composer (`live`/`default`/`minimal`), Banner (`live`/`none`/`promotion`/`prerelease`/`slack`), Onboarding progress (`live`/`show`/`hide`). Sample promotion: model `gpt-5.5`, 50% discount, ends `2099-07-20T23:59:59Z`. |
| `HomeSectionHeader-G6GCFODO.js` | 1,502 B | Section heading | Props `label`, `description`, `action`, `wrapActions`, `count`, `showZeroCount`, `headingId`, `headingRef`. Count only rendered when `showZeroCount` or `count > 0`. Heading is an `h2`; description is muted body text. |
| `HomePrereleaseNudgeBanner-CsrA6BTx.js` | 20,912 B | Featured banners | Banner supports `subject`, `headline`, `supportLine`, `incentive`, `primaryAction`, `onDismiss`, per-provider surface/border/mark CSS variables (`anthropic`, `openai`, `google`, `github`, `microsoft`, `deepseek`, `moonshot-ai`, `xai`). Variants: model promotion, prerelease channel nudge, Slack recommendation. |
| `useHomeBackgroundSource-CbMMx4TY.js` | 10,781 B | Home wallpaper | Store `HomeBackgroundStore`: `pendingImport`, `selectPreset`, `selectImage`, `addImage`, `removeImage`, `setMatchThemeToBackground`; settings keys `appearance.wallpaper.selection` (`{type:'preset', presetId}` / `{type:'image', path}`), `appearance.wallpaper.customImagePaths`, `appearance.wallpaper.matchTheme`; native commands `store_home_background`, `remove_home_background`; theme call `app.theme.set` with `palette: 'Home background'`. |
| `RecentWorkspacesView-uTwt-1A8.js` | 84,284 B | Recent workspaces view | Table/list of workspaces and sessions with selection, column widths, PR state labels (`Changes requested`, `Review required`, `Ready to merge`), open-in-app menu, empty states `No sessions yet`, `Try a different search or adjust your filters.`, `Sessions you open will appear here.`, `Show all sessions`, archived session notice. |
| `recentItemsStore-Bsp4cucf.js` | 669 B | Recent-items persistence | Store name `RecentItemsStore`, key `recent-items`, capacity `a = 50`. Entry key is `` `${kind}:${key}` `` with `{kind, key, openedAt}`. Actions: `recordOpen(kind, key, openedAt = Date.now())`, `remove(kind, key)`, `clear(kind?)`. Persisted with `{name, version: 1}` and `partialize` keeping `entries`. |
| `SearchResultsAnnouncer-C31XW7W4.js` | 1,395 B | Search a11y announcer | Renders a hidden sentinel plus `aria-live="polite" aria-atomic="true"` region; tracks last query + interaction key, ignores empty queries, announces only when results are ready. |
| `useAnnounce-Cage9cTm.js` | 567 B | Announcement hook | Calls aria-live dispatcher when message changes; options `assertive`, `element`, `enabled`, `onceKey`. |
| `quickOpenConnectedRepos-JLRLE9f.js` | 717 B | Quick-open repo index | Builds `{repos, repoSet, repoToProjectId, installedByRepoKey}` from repositories having `githubOwner` + `githubRepo`, keyed by `owner/repo`. |
| `overview-artwork-dark-DaRwgks9.png` | 281,733 B | Home overview artwork (dark) | Decorative overview image; not copied (asset ownership outside T23). |
| `overview-artwork-light-CUwZ5Vd9.png` | 198,164 B | Home overview artwork (light) | Decorative overview image; not copied. |

Human-visible strings extracted from `HomeView` (used for copy and semantics):

- Quick-start prompts: `Connect a GitHub repository or folder`, `Ask Copilot to build, fix, or explain something`,
  `Open a terminal or browser`, `Run commands or preview your app`, `Create a pull request`,
  `Ship a session's changes for review`, `Turn on agent merge`, `Let Copilot get a pull request ready to merge`,
  `Create your own canvas`, `Build a custom canvas with /create-canvas`, `Customize the app`, `Connect your tools and add skills`.
- Checklist / banner copy: `Checklist hidden`, `You can restore it anytime from settings.`, `Open settings`,
  `Dismiss getting started checklist`, `Not completed.`, `Describe your wallpaper…`, `Generate wallpaper`,
  `No model promotion available`, `Model promotion unavailable for cloud sessions`.
- Error / toast copy: `Could not create session`, `Please check your connection and try again.`,
  `Preparing the repository timed out. Please try again.`, `Message sent, starting new chat`,
  `Could not detect installed MCP companion apps`, `Couldn't preview the wallpaper's theme`.

Telemetry event names observed in `HomeView`: `app_home_promotion_banner_viewed`,
`app_home_promotion_banner_clicked`, `app_home_promotion_banner_dismissed`,
`app_home_onboarding_checklist_shown`, `app_home_onboarding_checklist_dismissed`,
`app_home_onboarding_checklist_item_clicked`, `home_onboarding_checklist` (settings key).

## 2. Architecture & behavior

### 2.1 Source application

- The home screen is a single composed view: optional featured banner at the top, the centered prompt composer, an
  optional onboarding checklist below, and background wallpaper handling. Recent workspaces/sessions live in a separate
  `RecentWorkspacesView` with rich filtering, selection, PR status, and open-in-app actions.
- Recent-item ordering is a small persisted store (`recentItemsStore`): every open records `kind`, `key`, `openedAt`;
  entries are capped at 50 globally and keyed by `kind:key`.
- Global search surfaces in source are split across the command palette (`command-palette-Bl707qiR.js`), quick-open
  connected repos, and filterable result views. `SearchResultsAnnouncer` and `useAnnounce` provide screen-reader
  announcements for search result counts (`useAnnounceFilterCount`).

### 2.2 Reconstructed architecture (this workspace)

The reconstruction simplifies the desktop-only surfaces (3D scene, wallpaper studio, leva previews, inline composer)
into a navigable, data-driven dashboard that works against the reconstructed RPC backend:

- `shared/src/domain/search.ts` — pure domain types and helpers: `SearchResult`, `SearchGroup`,
  `SearchEntityKind`, `RecentItemRecord`, query normalization/tokenization, matching, scoring/ranking, grouping,
  highlight segment splitting, recent-item merge/sort/parse, and result-count copy.
- `frontend/src/features/search/searchSources.ts` — RPC adapters for `sessions.list`, `workspaces.list`, `repos.list`,
  `pulls.list`, `issues.list`, `app.bootstrap`. Each adapter normalizes tolerant response envelopes
  (`sessions.items.data`, `repositories.repos`, `pulls.pullRequests`, …) into typed summaries and maps them to
  `SearchResult`. Feed loaders use `Promise.allSettled` so one failing source never blocks the page; failures are
  reported per source in `SourceErrors`.
- `frontend/src/features/search/recentItemsStore.ts` — local store (via `@/lib/store`) mirroring the source
  recent-items behavior with `localStorage` persistence key `copilot-rebuild.recent-items` (stores
  `{version: 1, records: RecentItemRecord[]}`; parser also accepts a bare array).
- `frontend/src/features/search/useFeedResource.ts` + `useHomeFeed` / `useRecentFeed` / `useSearchFeed` — small
  loading state machine (`data`, `loading`, `reload`) guarding against unmounted updates.
- `frontend/src/features/home/*` — `HomeHero`, `HomeBanner`, `HomeQuickActions`, `HomeSectionHeader`,
  `HomeRecentSections`, `useHomeFeed`, and `home.css`.
- `frontend/src/features/search/*` — `SearchResultRow`, `HighlightedText`, `SearchResultsAnnouncer`, `SourceNotice`,
  `formatting.ts`, and `search.css`.
- `frontend/src/pages/HomePage.tsx`, `RecentPage.tsx`, `SearchPage.tsx` — route pages mounted at `/`, `/recent`,
  `/search` by `frontend/src/router/routes.tsx`.

### 2.3 Page flows

- **HomePage (`/`)**: loads `sessions.list`, `workspaces.list`, `repos.list`, `app.bootstrap` in parallel. Renders a
  dismissible tip banner, hero (greeting from bootstrap account, counts, primary actions `Start new session` → `/new`
  and `Open a repository` → first repo route or `/workspaces`), six quick-action cards, and three recent sections
  (sessions, workspaces, repositories) sorted by effective recency `max(updatedAt, openedAt)`. Each section has its
  own loading skeleton, error (with retry), and empty state. Clicking an item records it in the recent-items store.
- **RecentPage (`/recent`)**: aggregates sessions, workspaces (shown as Projects), and repositories into one list
  ordered by effective recency. Supports type filter tabs (`All`, `Sessions`, `Projects`, `Repositories`) with live
  counts, local text filter, refresh button, clear-history action, and links to `/search`, `/new`, `/workspaces`.
- **SearchPage (`/search`)**: reads `?q=` from the URL (typing updates it with `replace: true`). Loads sessions,
  workspaces, repositories, pull requests, and issues in parallel; builds one `SearchResult[]`. With a non-empty
  query it ranks results with `filterAndRankSearchResults`, shows grouped results by kind with per-kind tabs and match
  highlighting, and announces counts through a polite live region. With an empty query it shows recent searches
  (from recent-items store, kind `search`) and recent items (previously opened items first, then most recently updated
  items, capped at 18). Pressing `/` outside inputs focuses the search field; `Escape` clears it.

## 3. UI, routes & user-visible copy

| Route | Page | Key copy |
|---|---|---|
| `/` | `HomePage` | Eyebrow `Welcome back, {name}` / `Welcome to Copilot`; title `What will you build today?`; subtitle `Ask Copilot to build, fix, or explain something — start a new session or jump straight into a repository.`; buttons `Start new session`, `Open a repository`, `Search everything`. Banner: `Tip` / `Find anything with global search` / `Search sessions, repositories, pull requests, issues, and projects from one place.` / `Open search`. |
| `/` | Quick actions | `Start a new session` (`Ask Copilot to build, fix, or explain something.`), `Search everything`, `Open a workspace` (`Open a terminal or browser, run commands or preview your app.`), `Create a pull request` (`Ship a session's changes for review.`), `Create your own canvas`, `Customize the app` (`Connect your tools and add skills and extensions.`). |
| `/` | Recent sections | Section titles `Quick actions`, `Recent sessions`, `Recent workspaces`, `Recent repositories`; links `View all`; empty copy `No sessions yet`, `No workspaces yet`, `No repositories yet`; error copy `Could not load sessions/workspaces/repositories` with `Retry`. |
| `/recent` | `RecentPage` | Title `Recent`; subtitle `Projects, sessions, and repositories you have been working in.`; `Search all`, `Refresh`, `Filter recent items…`, tabs `All` / `Sessions` / `Projects` / `Repositories`; empty `Nothing here yet`; filtered empty `No matching recent items`; `Clear filters`, `Clear history`. |
| `/search` | `SearchPage` | Title `Search`; subtitle `Find sessions, repositories, pull requests, issues, and projects in one place.`; placeholder `Search sessions, repositories, pull requests, issues…`; `Recent`, `Recent searches`, tabs `All` / `Sessions` / `Pull requests` / `Issues` / `Repositories` / `Projects`; empty `No results for “{q}”`, `Nothing to show yet`. |

Navigation targets used by the three pages all exist in the baseline route table: `/`, `/new`, `/chats`, `/chats/:chatId`,
`/workspaces`, `/workspaces/:workspaceId`, `/pulls`, `/pulls/:number`, `/issues`, `/issues/:number`, `/spaces`,
`/extensions`, `/recent`, `/search`, and `/:owner/:repo`.

## 4. State & persistence

| State | Location | Notes |
|---|---|---|
| Recent item records | `localStorage['copilot-rebuild.recent-items']` | JSON `{version: 1, records: [{kind, key, openedAt}]}`; max 50; kinds `session`, `workspace`, `repository`, `pull-request`, `issue`, `search`. Source used store name `recent-items` with `{entries}` keyed by `kind:key`; the reconstruction stores an array and derives the same `kind:key` key via `recentItemId`. |
| Tip banner dismissal | `localStorage['copilot-rebuild.home.banner-dismissed']` | `'1'` hides `HomeBanner` permanently. |
| Search query | URL query `?q=` | Single source of truth for the active query; input mirrors it. |
| Search filters | Component state (`activeTab`) | Not persisted; resets when the page unmounts. |
| Loaded feeds | Hook state (`data`, `loading`, `reload`) | Fetched on mount and on explicit retry; not cached globally. |
| Effective recency | Derived | `recentItemRank(result, openedAt)` = `max(Date.parse(updatedAt), openedAt)`. |

## 5. RPC / native commands

Consumed by the reconstruction (all via `invoke` from `@/lib/transport`):

| Method | Caller | Expected data | Tolerant shapes accepted |
|---|---|---|---|
| `app.bootstrap` | Home | account(s), onboarding, recentItems | `account.login/name/host`, `accounts[]`, `onboarding.completed` |
| `sessions.list` | Home, Recent, Search | sessions | top-level array or `{sessions}` / `{items}` / `{data}` |
| `workspaces.list` | Home, Recent, Search | workspaces | top-level array or `{workspaces}` / `{items}` / `{data}` |
| `repos.list` | Home, Recent, Search | repositories | top-level array or `{repositories}` / `{repos}` / `{items}` / `{data}` |
| `pulls.list` | Search | pull requests | top-level array or `{pulls}` / `{pullRequests}` / `{items}` / `{data}` |
| `issues.list` | Search | issues | top-level array or `{issues}` / `{items}` / `{data}` |

Source-only commands/events not reconstructed here (outside T23 backend contracts): `store_home_background`,
`remove_home_background`, `app.theme.set` with `palette: 'Home background'`, prerelease channel switching,
MCP companion detection, `app_home_*` telemetry events (telemetry owned by T28).

## 6. Data schemas & types

Shared domain (`shared/src/domain/search.ts`):

- `SEARCH_ENTITY_KINDS = ['session', 'workspace', 'repository', 'pull-request', 'issue']`
- `SearchResult { id, key, kind, title, subtitle, description, href, updatedAt, keywords[], status? }` where
  `id = recentItemId(kind, key)` (`kind:key`).
- `SearchGroup { kind, label, glyph, items }`, `HighlightSegment { text, matched }`,
  `RecentItemRecord { kind: RecentItemKind, key, openedAt }`, `RecentItemKind = SearchEntityKind | 'search'`.
- Helpers: `normalizeSearchQuery`, `tokenizeSearchQuery`, `matchesSearchQuery`, `scoreSearchResult`,
  `filterAndRankSearchResults`, `groupSearchResults`, `highlightSegments`, `formatSearchResultCount`,
  `formatResultCountBadge`, `recentItemId`, `recentItemRank`, `sortRecentItemRecords`, `mergeRecentItemRecords`,
  `parseRecentItemRecords`.

Frontend summaries (`searchSources.ts`): `SessionSummary`, `WorkspaceSummary`, `RepositorySummary`,
`PullRequestSummary`, `IssueSummary`, `AccountSummary`, `BootstrapSummary`, `HomeFeed`, `RecentFeed`, `SearchFeed`,
`SourceErrors`.

## 7. Styling notes

- Uses the shared design tokens from `frontend/src/styles/tokens.css` (`--bg`, `--bg-subtle`, `--bg-muted`, `--bg-hover`,
  `--border`, `--border-muted`, `--fg`, `--fg-muted`, `--fg-subtle`, `--accent`, `--accent-soft`, `--success-soft`,
  `--warning-soft`, `--danger-soft`, `--radius-*`, `--text-*`) with fallbacks for optional tokens.
- Class prefix scheme: `home-*` for home components, `search-*` for search components and shared result rows,
  `recent-*` for the recent page shell. Source Tailwind utility classes (e.g. `max-w-4xl`, `pt-[calc(50vh-4.75rem)]`)
  were replaced by these semantic classes.
- Result rows use `mark.search-highlight` for matched segments, status pills with tone modifiers
  (`search-status--success|danger|warning|accent|neutral`, `home-badge--*`).
- Responsive: home columns collapse at 860px; padding tightens at 640px; shimmer skeletons disabled under
  `prefers-reduced-motion: reduce`.

## 8. Rename map

| Source identifier / chunk | Reconstructed identifier / file |
|---|---|
| `HomeView` (default view) | `HomePage` in `frontend/src/pages/HomePage.tsx`, pieces in `frontend/src/features/home/` |
| `HomeSectionHeader` local `a` (`t` export) | `HomeSectionHeader` (`HomeSectionHeader.tsx`) |
| `HomePrereleaseNudgeBanner` + banner variants | generalized `HomeBanner` (`HomeBanner.tsx`) |
| `HomeLayoutPreview` `d` / `HomeLayoutPreviewBanner` | not implemented (dev-only leva panel) |
| `useHomeBackgroundSource` `F`, `HomeBackgroundStore` `O` | not implemented; hero background is CSS-only |
| `RecentWorkspacesView` | `RecentPage` + `SearchResultRow` + `recentItemsStore` |
| `recentItemsStore` `s` (`RecentItemsStore`) | `recentItemsStore` / `useRecentItems` / `openedAtLookup` in `features/search/recentItemsStore.ts` |
| `SearchResultsAnnouncer` `c` | `SearchResultsAnnouncer` in `features/search/SearchResultsAnnouncer.tsx` |
| `useAnnounce` `o` | folded into `SearchResultsAnnouncer` (no global toast live region needed) |
| `quickOpenConnectedRepos` `n`/`t` | `normalizeRepository`, `repositoryHref`, `fetchRepositorySummaries` in `features/search/searchSources.ts` |
| `SearchResult` (local filter results) | `SearchResult` in `shared/src/domain/search.ts` |
| Tailwind utility classes | `home-*`, `search-*`, `recent-*` classes in `home.css` / `search.css` |

## 9. Proposed implementation tasks (T23) and status

| Task | Description | Status |
|---|---|---|
| T23-1 | `shared/src/domain/search.ts` types, ranking, highlighting, recent-item helpers | done |
| T23-2 | RPC source adapters with tolerant normalization and `Promise.allSettled` feeds | done (`features/search/searchSources.ts`) |
| T23-3 | Persisted recent-items store mirroring source semantics | done (`features/search/recentItemsStore.ts`) |
| T23-4 | HomePage hero, banner, quick actions, recent sections with three-state per section | done |
| T23-5 | RecentPage aggregate list with type filters, text filter, recency ordering | done |
| T23-6 | SearchPage `?q=` global search, grouped results, highlighting, announcer, recent items | done |
| T23-7 | Research report and subsystem documentation | done |

## 10. Gaps & unknowns

- HomePage does **not** embed the prompt composer or create sessions inline (those belong to T08/T09); the hero links
  to `/new` instead.
- Wallpaper studio, 3D Invertocat scene, wallpaper theme extraction, promotion/prerelease/Slack banner flows, and
  onboarding checklist state are not reconstructed; only a generic dismissible tip banner is present. The source
  `app_home_*` telemetry events are not emitted (T28 owns telemetry).
- `overview-artwork-*` images were intentionally not copied into `frontend/public`; the hero uses a CSS radial
  highlight and glyph mark.
- `pulls.list` / `issues.list` / `workspaces.list` / `repos.list` response envelopes are normalized defensively
  because their backend command modules (T10/T14/T15/T16) are implemented in parallel; the adapters accept arrays and
  common wrapper keys.
- Repository/PR/issue links assume the global routes (`/:owner/:repo`, `/pulls/:number`, `/issues/:number`); if a PR
  belongs to a nested repo route, search still navigates to the global PR detail route.
- The recent-items store keeps a single browser-local list (no cross-window sync like the desktop app).
