# Subsystem 23 — Home, Recent & Global Search

Status: implemented (T23, worker-23). Research notes: [docs/research/23-home-search.md](../research/23-home-search.md).

## Overview

This subsystem provides the landing surfaces of the reconstructed Copilot desktop app:

- `/` — `HomePage`: hero, dismissible tip banner, quick action cards, recent sessions/workspaces/repositories.
- `/recent` — `RecentPage`: one recency-ordered feed of projects (workspaces), sessions, and repositories with type
  tabs, text filter, and history controls.
- `/search` — `SearchPage`: global search over sessions, projects, repositories, pull requests, and issues from the
  URL query `?q=`, with match highlighting, grouping, result counts, and accessible announcements. Empty queries show
  recent searches and recent items.

All three pages are read-only consumers of existing RPC endpoints; they degrade per section/source when a request
fails and never throw on partial data.

## Files

| Path | Responsibility |
|---|---|
| `shared/src/domain/search.ts` | `SearchResult`, `SearchGroup`, `RecentItemRecord` types; query normalization/tokenization, scoring/ranking, grouping, highlight segments, count formatting, recent-item merge/sort/parse helpers. |
| `frontend/src/features/search/searchSources.ts` | RPC adapters (`sessions.list`, `workspaces.list`, `repos.list`, `pulls.list`, `issues.list`, `app.bootstrap`), tolerant normalizers, `Promise.allSettled` feed loaders (`loadHomeFeed`, `loadRecentFeed`, `loadSearchFeed`), href builders, `SearchResult` mappers. |
| `frontend/src/features/search/recentItemsStore.ts` | Persisted recent-item store (`recentItemsStore`, `useRecentItems`, `openedAtLookup`); storage key `copilot-rebuild.recent-items`, max 50 records. |
| `frontend/src/features/search/useFeedResource.ts` | Generic async feed hook (`data`, `loading`, `reload`). |
| `frontend/src/features/search/useHomeFeed.ts` / `useRecentFeed.ts` / `useSearchFeed.ts` | Page-specific feed hooks. |
| `frontend/src/features/search/formatting.ts` | Status tone/label normalization and safe relative-time formatting. |
| `frontend/src/features/search/SearchResultRow.tsx`, `HighlightedText.tsx` | Shared result row and match highlighting. |
| `frontend/src/features/search/SearchResultsAnnouncer.tsx` | Public live region for result-count announcements. |
| `frontend/src/features/search/SourceNotice.tsx` | Partial source failure banner with retry action. |
| `frontend/src/features/search/search.css` | Styles for search/recent pages, result rows, empty/error/loading states, source notice. |
| `frontend/src/features/home/HomeHero.tsx` | Welcome hero with greeting, primary actions, and entity counts. |
| `frontend/src/features/home/HomeBanner.tsx` | Dismissible tip banner (persisted dismissal). |
| `frontend/src/features/home/HomeQuickActions.tsx` | Six quick-action cards mapped to existing routes. |
| `frontend/src/features/home/HomeSectionHeader.tsx` | Section title with optional count, description, and action. |
| `frontend/src/features/home/HomeRecentSections.tsx` | Recent sessions, workspaces, repositories lists with loading/error/empty states. |
| `frontend/src/features/home/useHomeFeed.ts` | Home feed hook. |
| `frontend/src/features/home/home.css` | Home styles and skeleton animation. |
| `frontend/src/features/home/index.ts` | Feature barrel export. |
| `frontend/src/pages/HomePage.tsx` | Route `/` page composition. |
| `frontend/src/pages/RecentPage.tsx` | Route `/recent` page. |
| `frontend/src/pages/SearchPage.tsx` | Route `/search` page. |

## Contracts

### RPC consumed

| Method | Params | Used fields |
|---|---|---|
| `app.bootstrap` | none | `account`, `accounts`, `onboarding.completed`, `recentItems` |
| `sessions.list` | none | `id`, `title`, `model`, `status`, `workspaceId`, `repoId`, `messageCount`, `createdAt`, `updatedAt` |
| `workspaces.list` | none | `id`, `name`, `branch`, `path`, `status`, `repoId`, `createdAt`, `updatedAt` |
| `repos.list` | none | `id`, `owner`, `name`, `fullName`, `description`, `private`, `language`, `stars`, `defaultBranch`, `updatedAt` |
| `pulls.list` | none | `id`, `number`, `title`, `state`, `author`, `repo`, `draft`, `headRef`, `baseRef`, `createdAt`, `updatedAt` |
| `issues.list` | none | `id`, `number`, `title`, `state`, `author`, `repo`, `labels`, `createdAt`, `updatedAt` |

List responses may be a bare array or an object wrapping the array under a domain key (`sessions`, `workspaces`,
`repositories`/`repos`, `pulls`/`pullRequests`, `issues`, `items`, `data`). Missing fields receive safe defaults so a
minimal backend seed never breaks rendering.

### Routes & links produced

- Entity links: session → `/chats/:id`, workspace → `/workspaces/:id`, repository → `/:owner/:repo`,
  pull request → `/pulls/:number`, issue → `/issues/:number`.
- Quick links: `/new`, `/chats`, `/workspaces`, `/pulls`, `/spaces`, `/extensions`, `/recent`, `/search`.

### Persistence

- `copilot-rebuild.recent-items`: JSON `{ version: 1, records: RecentItemRecord[] }`, cap 50, kinds
  `session | workspace | repository | pull-request | issue | search`. Malformed data is ignored.
- `copilot-rebuild.home.banner-dismissed`: `'1'` after dismissing the Home tip banner.
- Search query lives in the `?q=` URL parameter; typing replaces the history entry.

## Data flow

```mermaid
flowchart LR
  RPC[(WebSocket RPC)] --> SRC[searchSources.load*Feed]
  SRC --> HOME[HomePage / useHomeFeed]
  SRC --> REC[RecentPage / useRecentFeed]
  SRC --> SEARCH[SearchPage / useSearchFeed]
  SRC --> DOMAIN[shared/domain/search helpers]
  DOMAIN --> SEARCH
  DOMAIN --> REC
  LS[(localStorage recent-items)] <--> STORE[recentItemsStore]
  STORE --> HOME
  STORE --> REC
  STORE --> SEARCH
  URL[URL ?q=] <--> SEARCH
```

## States & edge cases

| Situation | Home | Recent | Search |
|---|---|---|---|
| Initial load | Hero + quick actions render immediately; recent sections show skeleton rows. | Skeleton rows. | Search box and tabs render; skeleton rows below. |
| All sources fail | Each recent section shows inline error with `Retry`. | Error panel with deduplicated details and `Try again`. | Error panel with `Try again`. |
| Some sources fail | Affected section shows inline error; healthy sections render. | `SourceNotice` listing failed sources + results from healthy sources. | `SourceNotice` + results from healthy sources. |
| No data | Per-section empty states with links to `/new` or `/workspaces`. | Empty state with `Start a session` / `Open workspaces`. | `Nothing to show yet` with links to `/new`, `/workspaces`. |
| Zero matches | n/a | `No matching recent items` + `Clear filters`. | `No results for “{q}”` + `Clear search` / `Browse recent`. |
| Type tab has no entries | n/a | `No matching recent items` / `Nothing in this category yet`. | `No {type} for “{q}”` with `Show all results`; empty-query `No {type} yet` with `Show all`. |
| Empty query | n/a | n/a | Recent searches chips + recent items (opened first, then recency order, ≤ 18). |

## Accessibility

- Search has a `role="search"` form, labelled input, and a polite `role="status"` live region (`SearchResultsAnnouncer`)
  that announces `N results for “query”` once data is ready.
- Type filters are `<button aria-pressed>` inside labelled button groups.
- Match highlights use `<mark>`; all interactive rows are links with visible `:focus-visible` outlines.
- `/` focuses search from anywhere outside form fields; `Escape` clears the query.
- Reduced-motion preference disables shimmer/transition effects.

## Naming conventions

- Domain types/helpers use `Search*` / `RecentItem*` prefixes in `shared/src/domain/search.ts`.
- Frontend source adapters are named `fetch*Summaries` / `load*Feed` and `*ToSearchResult`.
- CSS classes are prefixed `home-`, `search-`, `recent-`; no minified identifiers or source utility strings are reused.

## Verification

- `npx tsc --noEmit -p shared` — passes.
- `npx tsc --noEmit -p frontend` — no errors in T23 files (remaining errors belong to other workers' modules).
- Manual check: with the backend running (`app.bootstrap`, `sessions.list`, `workspaces.list`, `repos.list`,
  `pulls.list`, `issues.list`), all three routes render and link to entity detail routes; with the backend offline all
  three render their error/empty states without crashing.

## Related subsystems

- S02 Routing & navigation (route table, command palette), S03 Design system & theming (tokens), S04 State stores
  (store primitives), S07 Chats & sessions (`sessions.list`), S08 Workspaces (`workspaces.list`), S10 Pull requests
  (`pulls.list`), S11 Work items (`issues.list`), S12 Repositories (`repos.list`), S05 Transport (WebSocket `invoke`).
