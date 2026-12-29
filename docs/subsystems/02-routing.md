# S02 — Routing & navigation

Implementation of routing, guarded navigation, command palette, keybindings, breadcrumbs and deep-link helpers,
reconstructed from `router-CRF5z5Cx.js` and the navigation chunks listed in
[docs/research/02-routing.md](../research/02-routing.md).

## Files

| Path | Responsibility |
|---|---|
| `frontend/src/router/routes.tsx` | `AppRoutes`: full SPEC route table, nested `/:owner/:repo` layout, `/settings` mounts, onboarding guard layout, NotFound fallback, `NavigationProvider` wrapper |
| `frontend/src/router/nav.ts` | `NAV_SECTIONS` sidebar model (Work / Code / Automate / Insights / Settings sections, labels, glyphs, search keywords) + `isNavItemActive`, `findActiveNavItem`, `findNavItemByTo`; drives both the sidebar and the palette's Navigation group |
| `frontend/src/features/navigation/NavigationProvider.tsx` | Mounts command handlers, global shortcut listener, command palette, outlet services and navigation UI context |
| `frontend/src/features/navigation/CommandPalette.tsx` | Ctrl/Cmd+K dialog: navigation, commands, sessions, repositories; fuzzy filtering; keyboard + ARIA combobox/listbox |
| `frontend/src/features/navigation/keybindingsStore.ts` | Chord parsing/matching/formatting; override store persisted to `copilot-rebuild.keybindings` |
| `frontend/src/features/navigation/shortcutCommands.ts` | Command catalog and default bindings |
| `frontend/src/features/navigation/commandRegistry.ts` | Runtime handler registry (`registerCommandHandler`, `runCommand`, `hasCommandHandler`, `useCommandRegistryVersion`) |
| `frontend/src/features/navigation/useCommandShortcuts.ts` | Capture + bubble keydown dispatch honoring editable targets, `inFormFields`, `repeats` |
| `frontend/src/features/navigation/GuardedNavigate.tsx` | Self-redirect protection and `OnboardingGuard` layout (redirects un-onboarded visitors to `/onboarding`) |
| `frontend/src/features/navigation/onboarding.ts` | Onboarding state from `copilot-rebuild.onboarded` / `appStore.bootstrap.onboarding.completed`; `markOnboarded` |
| `frontend/src/features/navigation/NotFoundView.tsx` | 404 fallback ("Page not found" / "The page you're looking for doesn't exist." / "Go home") |
| `frontend/src/features/navigation/Breadcrumbs.tsx` | `Breadcrumbs`, `BreadcrumbItem`, `BreadcrumbSeparator`, `deriveBreadcrumbTrail`, `useBreadcrumbs`, `AutoBreadcrumbs` |
| `frontend/src/features/navigation/AppOutletContext.tsx` | `AppOutletContextProvider`, `useAppOutletContext`, `useRequiredAppOutletContext` |
| `frontend/src/features/navigation/f6Nav.ts` | `data-f6-nav` landmark collection, `moveFocusNav(direction)`, focus ring overlay |
| `frontend/src/features/navigation/navigationUiStore.ts` | Sidebar visibility store persisted to `copilot-rebuild.sidebarVisible` |
| `frontend/src/features/navigation/paths.ts` | Deep-link builders and workspace file-path resolution |
| `frontend/src/features/navigation/recentRepositories.ts` | Recently visited `/:owner/:repo` entries (`copilot-rebuild.recentRepositories`) |
| `frontend/src/features/navigation/activeAgentWorkspaces.ts` | Active agent workspace summaries from sessions/workspaces |
| `frontend/src/features/navigation/workflowNavigation.ts` | Workflow run reason labels and run target path resolution |
| `frontend/src/features/navigation/menuShortcutClaims.ts` | Menu-scoped shortcut claim scopes |
| `frontend/src/features/navigation/navigation.css` | Scoped styles (`nav-*`, `data-f6-nav-ring`) |
| `frontend/src/features/navigation/index.ts` | Public barrel |
| `frontend/src/features/navigation/README.md`, `frontend/src/router/README.md` | Module READMEs |

## Route contract

`AppRoutes` renders:

- `/onboarding` outside the guard and outside the provider's shell layout decisions.
- A layout `<Route element={<OnboardingGuard />}>` containing every page route from the baseline route table. The
  guard renders `<Outlet />` when onboarded and otherwise `<GuardedNavigate to="/onboarding" replace
  state={{returnTo}} />`.
- `/:owner/:repo` layout with children `index` (RepoCodePage), `code/*`, `commits`, `commits/:sha`, `pulls`,
  `pulls/:number/*`, `issues`, `issues/:number`, `security`, `pulse`, `groups/:groupId`.
- `/settings` and `/settings/account` rendering `SettingsPage` from `@/features/settings` (requested by the settings
  slice; deep-link section handled inside that page via `?section=` or `#/settings/<section>`).
- `*` outside the guard rendering `NotFoundView`.

All page components are default imports from `frontend/src/pages/*.tsx` and remain owned by their respective slices.

## Onboarding guard semantics

`isOnboarded()` returns true when either `localStorage['copilot-rebuild.onboarded'] === 'true'` or
`appStore.bootstrap.onboarding.completed === true` (falling back to `bootstrap.settings['onboarding.completed']`).
It returns false only when a source explicitly says false; with no data it defaults to true, matching the backend
`app.bootstrap` default (`onboarding.completed !== false`) and avoiding a redirect loop for fresh installations.
`useIsOnboarded` re-renders on `appStore` bootstrap changes and on `markOnboarded()` notifications.

`GuardedNavigate` compares the resolved target (`useResolvedPath`) with `useLocation()`; if pathname, search and hash
match, it renders the self-redirect error state instead of navigating, so a misconfigured redirect cannot loop.

## Command palette

- Opened by `app.quick-open` (`mod+k`, `mod+shift+p`) or `useNavigationUi().openCommandPalette(seed?)`.
- Groups in order: Navigation (from `NAV_SECTIONS`), Commands (catalog entries whose handler is currently registered
  and `showsInPalette !== false`), Sessions (`invoke('sessions.list', {filter:{}})` → `/chats/:id`), Repositories
  (recent localStorage entries merged with best-effort `invoke('repositories.list')`, normalized from
  `githubOwner/githubRepo`, `owner/name`, or `fullName` → `/:owner/:repo`).
- Filtering: direct substring rank first, subsequence fallback (`fuzzyMatchScore`), stable order per group; empty
  query applies group limits (navigation 8, commands 6, sessions 6, repositories 5).
- Keyboard inside the dialog: ArrowUp/ArrowDown wrap, Enter runs active entry, Escape closes; click selects; mouse
  move updates highlight; active option scrolls into view. Input exposes combobox/listbox ARIA attributes.
- Selecting an entry closes the palette first, then runs the entry action (navigation or command).

## Keybindings & shortcuts

- Override storage: JSON object `{ [commandId]: string[] }` of normalized chords at
  `localStorage['copilot-rebuild.keybindings']`. Empty override means command has no bindings; missing key falls back
  to `defaultBindings`.
- Chord normalization: lowercase modifiers mapped `mod|cmd|command → mod`, `ctrl|control → ctrl`,
  `alt|option → alt`, `shift`, `meta|win|super → meta`; canonical string order `mod+ctrl+alt+shift+meta+key`.
  `mod` matches Meta on macOS and Ctrl elsewhere. Matching also accepts `event.code` tokens for punctuation
  (`BracketLeft → [`, `BracketRight → ]`, etc.) so shifted shortcuts work across layouts.
- Display: macOS glyphs `⌘⌃⌥⇧` concatenated; other platforms `Ctrl+Alt+Shift+Key`.
- Dispatcher: `useCommandShortcuts({ contexts: ['global'] })` attaches capture (document) and bubble (window)
  listeners; skips `defaultPrevented`, IME composition, editable targets when `inFormFields` is false, and repeats
  unless `repeats` is true; calls `runCommand(id, {source:'shortcut', event})`.
- Built-in handlers registered by `NavigationProvider`:
  `app.quick-open`, `navigation.history.back/forward`, `navigation.sidebar.toggle`, `navigation.landmark.next/previous`
  (F6 / Shift+F6), `workspace.create` (`/new`), `navigation.session.previous/next` (cycles sessions from
  `sessions.list` by `updatedAt`, navigating to `/chats/:id`).
- Store API: `setCommandBindings`, `resetCommandBindings`, `resetAllKeybindings`, `replaceAllKeybindings`,
  `getCommandBindings`, `useCommandBindings`, `useKeybindingOverrides`; cross-tab sync via `storage` event.

## Navigation UI store & outlet services

- `useNavigationUi()` → `{sidebarVisible, toggleSidebar, isCommandPaletteOpen, openCommandPalette, closeCommandPalette}`.
  The shell (`App.tsx`) may consume `useSidebarVisible`/`toggleSidebar`; when it does not, the store still persists
  the toggle state and the command executes without error.
- `useAppOutletContext()` / `useRequiredAppOutletContext()` expose `{invoke, navigate, openCommandPalette}` provider
  services; required accessor throws the source error message when unmounted.

## Breadcrumbs

- `Breadcrumbs` supports `items` (auto-rendered list of `BreadcrumbItem` + `BreadcrumbSeparator`) or `children`
  (raw source-like composition); `variant="view-header"` maps to the compact view-header style.
- `deriveBreadcrumbTrail(pathname)` produces `Home` then section labels for known top-level segments or
  `owner / repo / section...` for repository layout paths; dynamic segments (issue/pull number, short commit sha,
  UUIDs) are humanized; `labelOverrides` maps path or `parent:segment` keys to custom labels. Used by `AutoBreadcrumbs`
  and `useBreadcrumbs`.

## F6 navigation

`collectFocusNavElements` honors `data-f6-nav`, visibility rules, `:disabled`, inert/aria-hidden ancestors, and
`data-f6-nav-order="before-parent"`. `moveFocusNav(±1)` skips when a modal/dialog focus trap is open, wraps around,
prefers `data-f6-focus-target`, and renders a fixed ring (`data-f6-nav-ring`) for `tabindex="-1"` landmarks.

## Deep links & path utilities

`paths.ts` provides builders for all SPEC routes plus source-derived routes: owner profile, repository project
sections, GitHub repository sections, repository work items, cloud projects/agents/sessions, cloud workflows, software
factory tabs (`overview|runs|configuration|results|improvement|assessment`), workflow runs, dreaming, dashboards,
groups, preview repositories, app canvases, canvas windows, my-copilot. `resolveWorkspaceRelativePath(root, input)`
mirrors the source workspace-path resolver (Windows drive/UNC handling, `./` stripping, `..` rejection,
case-insensitive prefix comparison on Windows).

## Verification

- `npx tsc --noEmit -p frontend` filtered to `features/navigation/**` and `router/**` (excluding missing `pages/`
  modules owned by other slices): 0 errors.
- At verification time `frontend/src/pages` lacked nine files still being authored by other workers
  (`OnboardingPage`, `TemplatesPage`, `WorkflowsPage`, `WorkflowRunPage`, `CloudWorkflowPage`,
  `SoftwareFactoriesPage`, `ProjectPage`, `TakeoffPage`, `DreamingPage`), so `routes.tsx` reports TS2307 for those
  imports until they land. No route path or import name was changed from the baseline.
- `docs/INDEX.md` S02 status was not edited (not in this slice's write scope).
