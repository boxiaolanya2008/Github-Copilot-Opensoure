# 02 — Routing, navigation, command palette & shortcuts

Research on the routing and navigation slice of the compressed Copilot desktop bundle
(`github-app-no-soure/files/github-exe-extracted/assets/`). All source files are treated as data.

## 1. Scope & examined files

| Chunk | Size | Role | Key exports (minified) |
|---|---|---|---|
| `router-CRF5z5Cx.js` | 210 KB | Full route tree, window routes, route loaders, prefetch, router instance | `Eo` (router), `AppRoutes` tree `bo`, `prefetchRouteModules`, `preloadInitialWorkspaceView`, `Qa` shell/onboarding switch, `$a` error element, `Nn` GuardedNavigate |
| `GuardedNavigate-RGupWIV9.js` | 1.2 KB | Self-redirect-protected `Navigate` | `t` = `GuardedNavigate`, self-redirect error view with "Go home" |
| `breadcrumbs-DNRtwLbh.js` | 1.8 KB | Breadcrumb nav primitives | `n` = `Breadcrumbs`, `t` = `BreadcrumbItem`, `r` = `BreadcrumbSeparator` |
| `f6Nav-BKRDvvmM.js` | 2.7 KB | F6 landmark focus cycling + focus ring overlay | attributes `data-f6-nav`, `data-f6-nav-order`, `data-f6-focus-target`, `data-f6-nav-focused`, `data-f6-nav-ring`; `collectFocusNavElements`, `moveFocusNav` |
| `keybindingsStore-CNX6V6q-.js` | 1.9 KB | Keybinding override persistence and hooks | `getOverrides`, `set`, `steal`, `clear`, `reset`, `resetAll`, `replaceAll`, `useKeybindings` |
| `menu-shortcut-claims-WTNi9ksH.js` | 0.6 KB | Reserved shortcuts and nested menu claim scopes | `RESERVED_MENU_SHORTCUTS = ['navigation.sidebar.toggle','undo','redo']` |
| `useCommandShortcuts-CUJl6CaE.js` | 2.6 KB | Global capture/bubble keydown dispatch to commands | `useCommandShortcuts`, `isCommandShortcut`, `findMatchingCommandAtTarget` |
| `useCommand-F9EoTW1H.js` | 1.5 KB | Command state subscription + invocation helper | `useCommandState`, `useCommand` (returns `{run, available, reason, label, hintKeys, commandProps}`) |
| `command-palette-Bl707qiR.js` | 26 KB | Modal quick-open/palette UI with page stack, fuzzy search, groups | `CommandPalette` component, group filtering/ranking |
| `commandMenuItems-CBuoJ7TI.js` | 0.9 KB | Context-menu / button-group adapters for command items | `getCommandMenuProps` |
| `paletteItems-By0c6JeL.js` | 1.9 KB | Builds palette rows from command registry + dynamic `choose` pages | `getCommandPaletteItem`, `getCommandPaletteItems` |
| `quickOpenConnectedRepos-JLRgLE9f.js` | 0.7 KB | Connected repository index | `{repos, repoSet, repoToProjectId, installedByRepoKey}` |
| `workspaceFilePath-BPEYPv2X.js` | 1.2 KB | Workspace-relative path resolution | `joinRoot`, `normalizeRelative`, `isAbsolute`, `resolvePath` |
| `ownerPaths-XFSF-lhi.js` | 0.2 KB | Owner profile route | `owners/github/:accountId/:owner`, builder `/owners/github/{accountId}/{owner}` |
| `softwareFactoryPaths-C8FLt9g_.js` | 0.9 KB | Software factory deep links | base/overview/runs/configuration patterns, `results|improvement|assessment` mapping |
| `appCanvasPaths-Dz5gpmJ8.js` | 30 KB | Canvas route constants + markdown/clipboard helpers | `/app-canvases/:instanceId`, `/app-canvases/builtin/:instanceId`, `/canvas-window/:instanceId`, `isCanvasWindowPath`, heading id, canvas builder |
| `AppOutletContextProvider-kUeLIbZE.js` | 1.1 KB | Outlet services context provider + widget resolution | `AppOutletContextProvider`, `resolveOutletWidgets` |
| `useAppOutletContext-YmsND6Wc.js` | 3.7 KB | Optional/required app-services accessors | `useAppOutletContext`, `useRequiredAppOutletContext` |
| `useActiveAgentWorkspaces-*.js` | 0.2 KB + 6 KB | Active agent workspace derivation | `useActiveAgentWorkspaces`, `getActiveAgentWorkspaces`, `hasActiveAgentWorkspaces` |

Deep-link catalog embedded in `useWebSocketTransport-B_zITPWP.js` (~2.41 MB offset) was also sampled; it lists 44
route descriptors with `id`, `path`, `internalPath`, `label`, `description`.

## 2. Architecture & behavior

### Router

- React Router data router (`createBrowserRouter` equivalent): `Eo = createBrowserRouter(bo)` with `bo` one root
  route containing all windows and the shell. Exports `router`, `prefetchRouteModules()` (walks lazy routes with
  `requestIdleCallback` timeout 2000 ms / fallback 50 ms) and `preloadInitialWorkspaceView()`.
- Root route: `element: <qn/>`, `errorElement: <$a/>`, `HydrateFallback: () => null`.
  `$a` treats `status === 404` as title "Page not found" / description "The page you're looking for doesn't exist."
  (other errors: "Something went wrong" + error message) and offers "Go home" (`navigate('/')`).
- `qn` renders a global overlay root plus the router outlet; `Qa` chooses `Sa` (auth) for `/onboarding`, otherwise
  `Ke` (shell). Onboarding and shell are switched by pathname, not by a global redirect.

### Secondary window routes (top level of `bo`)

- Project window (`l.slice(1)`), session window (`c.slice(1)`), canvas window (`Xt` = `/canvas-window/:instanceId` —
  inferred from `appCanvasPaths` `Hn`) each render `AppLayout` with `chromeVisible:false`, `startupWork` =
  `window` / `none` and an index child (`ProjectWindowView`, `SessionWindowView`, `AppCanvasWindowView`).
- Child routes are cached lazy imports with `startupWork` tuning.

### Shell layout route (`Qa`)

Children of the shell route include, in declaration order:

| Path | Lazy component | Notes |
|---|---|---|
| `/onboarding` | (auth flow) | rendered by `Qa` branch |
| `/` (index) | `HomeView` | `startupWork: window` layout |
| `/new` | `HomeView` | same view as home |
| `/spaces/:spaceId?` | `SpaceView` | loader redirects to last visited space (`lastSpaceId`) when no `spaceId` and not navigating history |
| `/security` | `SecurityView` | telemetry deferred |
| `/takeoff/:projectId?` | route loader only | redirects to project path when `projectId` present |
| `/cloud-projects/:repo?/:agent?` | `CloudProjectView` | repo/agent segments optional |
| `/my-copilot` | `MyCopilotRoute` | feature-flag gated (`my_copilot_home`) |
| `/grid` | `SessionGridView` | |
| `/health` | `HealthCheckView` | |
| `/health`-family (`Zt`) | `AppBuiltinCanvasView` | inferred `/app-canvases/builtin/:instanceId` |
| `/app-canvases/:instanceId` (`Yt`) | `AppCanvasView` | loader prefetches lazy chunk, rethrows cached error |
| `ze` / `Xe` / `We` | `ProcessDiagnosticsView`, `WebViewDiagnosticsView`, `PlatformDataDiagnosticsView` | inferred `/process-diagnostics`, `/webview-diagnostics`, `/platform-data-diagnostics` |
| `chats` layout (`Yn`) | `ChatSessionShell` | children `chats`, `chats/:chatId` (lazy `ChatsView`) |
| `/projects/:projectId` (`Xn`) | `ProjectShell` | |
| `/issues` layout | `RepositoryWorkItemsRoute` | `itemType: 'issue'`, loader redirects legacy paths (`/mywork/issue/...` → `/:owner/:repo/issues/:number`), child `:owner/:repo/:number` → `RepositoryWorkItemDetailRoute` |
| `/pulls` layout | `RepositoryWorkItemsRoute` | `itemType: 'pr'`, loader redirects `/mywork/pr/...` → `/:owner/:repo/pulls/:number/*`, child `:owner/:repo/:number/*` |
| `/mywork/*`, `/inbox/*` | `LegacyMyWorkRedirect` | redirects to `/issues` or `/pulls` |
| `/workflows` layout | `WorkflowsView` | children: index + `new` (`WorkflowGalleryRoute`), `dreaming/:accountId/:scope/:runId` (`DreamRunRoute`), `cloud/:workflowId/:runId` (`CloudWorkflowRoute`), `cloud/:workflowId` (`AutomationDetailRoute`), `groups/:owner/:repo/:groupId` (`AutomationGroupRoute`), `:taskId/:runId` (`WorkflowRunRoute`), `:taskId` (`AutomationDetailRoute`), `templates` (`WorkflowTemplatesRoute`) |
| `/recent` | `RecentWorkspacesView` | |
| `/software-factories`, `.../factories`, `.../new`, `.../drafts/:draftId` | loader `ce` | redirects to canonical factory route |
| `/software-factories/:automationId/*` | loader `Ee` | canonicalizes to `softwareFactoryPath(id, search)` |
| `/extensions` | `ExtensionsView` | |
| `owners/github/:accountId/:owner` (`Qt`) | `OwnerPage` | relative path constant from `ownerPaths` |
| remote repository layout (`oo`, path `D`) | `RemoteRepositoryLayout` | children from `ao()` |
| local repository layout (`so`, path `ke`) | `RepositoryLayout` | children from `ao()` |
| `te` | `ProviderRepositoryPage` | provider repository route (`/repositories/github/:accountId/:owner/:repo` family inferred) |
| `/activity` | loader | redirects to `/` |
| `/workspaces` | `GuardedNavigate to="/" replace` | legacy redirect |
| `/workspaces/:workspaceId` | `element: null` | workspace session handled by workspace view host |

Repository layout children (`ao()`):

| Child | Component | Notes |
|---|---|---|
| index | `GuardedNavigate to="code" replace` (local) or `eo` redirect | defaults to code view |
| `code/*` | `RepositoryCodeRoute` | |
| `commits` | `RepositoryCommitsRoute` | |
| `commits/:sha` | `RepositoryCommitRoute` | |
| `pulse` | `RepositoryPulseRoute` + children | index pulse, `issues/:number`, `pulls/:number/*` |
| `dashboards/:dashboardTabId` | same children (`ro()`) | repository-scoped work-item detail |
| `issues` / `:number` | `RepositoryWorkItemsRoute` / `RepositoryWorkItemDetailRoute` | added via `io()` |
| `pulls` / `:number/*` | same with `itemType:'pr'` | added via `io()` |

### Guards & redirects

- `GuardedNavigate` resolves `to` with `useResolvedPath` and compares to the current URL. Same URL → renders error
  state: title "Something went wrong", description "This page tried to redirect to itself. Go home to continue.",
  action "Go home" (`navigate('/', {replace:true})`). Otherwise renders the controlled `Navigate`.
- Shell `Qa` swaps onboarding/auth view for `/onboarding`; no global redirect in source (rebuilt app adds the
  onboarding guard per task brief, see subsystem doc).
- `router` exposes `navigate(to, options)` and current pathname to the shell/service layer.

### Deep-link catalog (from transport bundle)

44 descriptors, grouped: home, account-settings, customize, chat-new, chats, inbox, repository-issues/pulls,
issue/pull detail, automations/new/run/task, workflows/new/run/task, recent, session restart/detail, cloud projects
(list/project/session/agent session/agent), repository tree/blob/commit/commits/commits-ref, clone/open/github.com
repo, project new/import/detail, session new/new with repo, mcp install, plugin install/marketplace add, air install.
Builders seen: `WW(projectId) => /repositories/{id}`, `GW(id, section='code')`, `KW(accountId, owner, repo) =>
/repositories/github/{accountId}/{owner}/{repo}`, `qW(..., section='pulls')`, `/my-copilot`, `/sessions/:id`,
`/cloud-projects/projects/:projectId`, `/project/:projectId`, `/session/new`, `/repo/:owner/:repo`, etc.

### Breadcrumbs (`breadcrumbs-*`)

- `Breadcrumbs`: `<nav aria-label="Breadcrumb">` with classes `flex items-center gap-2 whitespace-nowrap
  [&>:last-child]:font-semibold`; `variant="view-header"` adds `min-h-7 pl-2 text-body-ui` and sets
  `--breadcrumb-font-size: var(--text-body-ui)` (default `text-body-medium`).
- `BreadcrumbItem`: renders `span` (or custom `render`), class `cursor-default
  text-[length:var(--breadcrumb-font-size,var(--text-body-medium))]`; optional `trailingIcon` (`ml-1 size-4 text-muted`)
  forces `inline-flex items-center font-semibold`.
- `BreadcrumbSeparator`: `span aria-hidden="true"` default text `/`, class `text-muted`.

### F6 landmark navigation (`f6Nav-*`)

- Attributes: `data-f6-nav` marks focusable landmark targets; `data-f6-nav-order="before-parent"` moves child before
  its parent in the cycle; `data-f6-focus-target` is a selector for the inner focus target; `data-f6-nav-focused`
  marks the active target; `data-f6-nav-ring` is a fixed overlay drawn over non-tab-stop targets.
- `collectFocusNavElements` filters hidden (`data-f6-nav-hidden`, inert, `aria-hidden=true`, `:disabled`,
  zero-size) and reorders `before-parent` items.
- `moveFocusNav(direction)` skips when a focus trap/dialog is open, wraps around, focuses `focusTarget` or the
  element, and for `tabindex="-1"` elements draws a tracking focus ring via `requestAnimationFrame`.
- `focusNavAttributes({nativelyFocusable, focusTarget, order})` produces props for consumers.

### Keybindings store (`keybindingsStore-*`)

- State lives in the main store under `keybindings`; overrides are derived via `getOverrides()` (`o(rows)`).
- `set(commandId, bindings)`: diff against current overrides → `write('keybindings', {set, unset})` only when changed.
- `steal(commandId, bindings)` applies a11y override conflict resolution (`a11ySettingsStore`).
- `clear(commandId)` sets `[]`; `reset(commandId)` removes override; `resetAll()` writes `{replace:'application'}`;
  `replaceAll(map)` writes `{set: map, replace:'application'}`.
- Hook selectors return override arrays; `isShortcutActive(event)` checks if a command's bindings match a key event
  when screen-reader shortcut toggle is off.

### Shortcut dispatch (`useCommandShortcuts-*`)

- Command policy shape: `{section, contexts, defaultBindings, inFormFields, phase = 'bubble', keyArg,
  takesKeyWhileUnavailable, repeats, ignoreShortcutsToggle}`.
- Listener mounts `document` capture keydown and `window` bubble keydown; `phase` decides pass.
- Matching: menu shortcut claims first (`getMenuShortcutOrigin`); bindings parsed with `mod` → `meta` on Mac, `ctrl`
  elsewhere; hint glyphs: alt/option `⌥`, control `⌃`, shift `⇧`, meta `⌘`/`Win`, cmd/command/mod `⌘`/`Ctrl`; glyphs
  concatenated on Mac, `+`-joined elsewhere.
- Editable targets: `INPUT`, `TEXTAREA`, `SELECT`, roles `searchbox|slider|spinbutton|menuitem*|option|radio|textbox`,
  `contentEditable`; commands only fire there when `inFormFields` is true.
- Reserved OS shortcuts are excluded from single-letter/typing commands; repeat only honored when `repeats`.
- Dispatch runs command via `run(commandId, args, {source:'shortcut'})`; highlight `preventDefault`; capture phase
  stops propagation.

### Command registry & palette

- Command definitions (`store-BUnuLOjE.js`) describe commands with `label`, `description`, `keywords`, `weight`,
  `undo`, `telemetryKind`, `keyboard`. Navigation-relevant defaults observed:
  - `app.quick-open` "Command palette": `mod+k`, `mod+shift+p`, contexts `global`, `inFormFields: true`,
    description "Open the app-wide quick open dialog."
  - `navigation.history.back` `mod+[`, `navigation.history.forward` `mod+]` (repeats),
    `navigation.sidebar.toggle` `mod+b`, `navigation.landmark.next` `f6`, `navigation.landmark.previous` `shift+f6`,
    `navigation.session.previous` `mod+shift+BracketLeft`, `navigation.session.next` `mod+shift+BracketRight`
    (`useKeyCode`), `workspace.create` `mod+n`, `workspace.session.new` `mod+t`, `app.settings.open` `mod+,`,
    `app.shortcuts.help` `shift+?`, `app.workspace.jump` `mod+1..9`, `app.workspace.next-unread` `mod+u`.
- Palette (`command-palette-*`) props: `placeholder` default `Search or jump to…`, `items` groups, `open`,
  `onOpenChange`, `autoHighlight`, `priorityItems`, `chatContent`, `headerContent`, `keepListOpen`, `pageBody`,
  `emptyState`, `loading`, `contentReady`, `inputDisabled`, `deferEnter`, `mode: 'list'|'none'|'inline'`, pages stack
  with `pushPage/popPage/resetPages`, imperative `focusInput`, `markClosedViaSelect`.
- Filtering: direct case-insensitive substring matches first (limit per group), then typo-tolerant fuzzy fallback
  (`sct` with threshold `queryWithoutSpaces.length * 19`); groups sorted `rankLast` last, then priority; item values
  include label, registry label, detail and keywords; empty query shows all groups trimmed to `limit`.
- `paletteItems-*` builds rows from command registry states: `ready|choose` enabled, `unavailable` disabled with
  reason; `choose` commands open a dynamic page with options; `showsInQuickOpen` keeps palette open and runs command;
  otherwise run on select after close.
- `useCommand` returns `{run, available, reason, label, hintKeys, commandProps:{'data-command': id}}`.
- `useCommandState` subscribes to a command's state (`status`, `reason`, `label`).

### Other navigation helpers

- `quickOpenConnectedRepos`: input repositories with `githubOwner`/`githubRepo` → `{repos: ['owner/repo'],
  repoSet, repoToProjectId, installedByRepoKey}`; installed map keyed by owner/repo.
- `workflowNavigation`: `WORKFLOW_RUN_REASON_LABELS` for `session_pending|session_missing|workspace_loading|
  workspace_reused|session_deleted|workspace_deleted|workspace_worktree_missing|session_archived|workspace_archived`;
  `isArchivedRunReason`; resolution prefers session chat then workspace; `pickLatestRunForTarget` by `startedAt`.
- `workspaceFilePath`: `joinRoot(root, rel)` uses `\` when root has `\`; relative normalization strips `./`, rejects
  `.`/`..`/empty segments and drive-letter prefixes; `resolvePath(root, input)` handles drive/normalized separators,
  case-insensitive on Windows.
- `AppOutletContext`: context value is app services (session/workspace/PR/issue/workflow methods); optional hook falls
  back to the transport/store service object when all keys are functions, otherwise `null`; required hook throws
  "App services are required. Mount AppOutletContextProvider, or use an optional capability accessor in a read-only
  preview."
- `useActiveAgentWorkspaces`: collects workspaces with a non-side-chat active session (uncompleted shell task or
  running status), pending permission sessions, local/WSL hosts; returns sorted `{id, name}` summaries.
- `menuShortcutClaims`: scopes registered by root element + command routes; nested scope wins; reserved shortcuts
  `navigation.sidebar.toggle`, `undo`, `redo`.

## 3. Complete route table (source → rebuilt path contract)

The rebuilt `frontend/src/router/routes.tsx` keeps the SPEC page paths unchanged (`/`, `/onboarding`, `/new`, `/chats`,
`/chats/:chatId`, `/workspaces`, `/workspaces/:workspaceId`, `/spaces/:spaceId?`, `/recent`, `/pulls`, `/pulls/:number/*`,
`/issues`, `/issues/:number`, `/commits`, `/commits/:sha`, `/code/*`, `/mywork/*`, `/inbox/*`, `/extensions`, `/pulse`,
`/security`, `/activity`, `/grid`, `/health`, `/templates`, `/workflows`, `/workflows/:workflowId`,
`/cloud-projects/:repo?/:agent?`, `/cloud/:workflowId`, `/cloud/:workflowId/:runId`, `/software-factories`,
`/software-factories/factories`, `/software-factories/new`, `/software-factories/drafts/:draftId`,
`/software-factories/:automationId/*`, `/projects/:projectId`, `/takeoff/:projectId?`, `/dashboards/:dashboardTabId`,
`/dashboard`, `/dreaming/:accountId/:scope/:runId`, `/groups/:owner/:repo/:groupId`, `/preview-repositories/:name`,
`/search`, `/workflow-runs/:runId`, `/:owner/:repo` nested layout with `index`, `code/*`, `commits`, `commits/:sha`,
`pulls`, `pulls/:number/*`, `issues`, `issues/:number`, `security`, `pulse`, `groups/:groupId`, plus `*` NotFound and
`/settings`, `/settings/account` from the settings slice) because page components are owned by other slices and
imported by these exact filenames. Source-only routes whose pages do not exist in the rebuild (secondary windows,
diagnostics, `/my-copilot`, `/owners/github/:accountId/:owner`, `/repositories/*`) are represented by deep-link
builders in `features/navigation/paths.ts` and documented here as gaps.

## 4. State & persistence

| Key / store | Purpose |
|---|---|
| store `keybindings` rows | override map commandId → bindings; persisted via settings write channel `keybindings` (`set`, `unset`, `replace:'application'`) |
| `a11ySettingsStore` | disables/steals shortcuts for accessibility settings |
| `spaces.lastSpaceId` (inferred) | loader redirect for `/spaces` |
| `isNavigatingHistory` | suppresses space loader redirect during back/forward |
| `lastRoutePath` (`Wht='lastRoutePath'` in transport bundle) | restore last route |
| router history state | `pageViewTelemetry` route handles (`deferUntilReady`, `false`) |

Rebuilt persistence: keybinding overrides in `localStorage['copilot-rebuild.keybindings']` (JSON object), onboarding
flag in `localStorage['copilot-rebuild.onboarded']`, sidebar visibility in `copilot-rebuild.sidebarVisible`, recent
repositories in `copilot-rebuild.recentRepositories`.

## 5. RPC / native commands & events

- Command palette loads `sessions.list` (`{filter:{}}` → `{sessions}`) and best-effort `repositories.list` (tolerates
  `NOT_FOUND`).
- Navigation command handlers emit no RPC by themselves; workspace/space loaders in source use workspace/session
  stores. `app.quick-open` is command id; telemetry events `pageViewTelemetry` per route handle.
- Window routes in source are Tauri/webview windows, not RPC.

## 6. Data schemas / types

- `RouteHandle = { pageViewTelemetry?: false | { deferUntilReady?: boolean } }`.
- `CommandDefinition`: `{id, label, description, keywords[], weight, undo, telemetryKind?, keyboard?: {section,
  contexts[], defaultBindings: Binding[], inFormFields?, repeats?, phase?, keyArg?, takesKeyWhileUnavailable?}}`.
- `Binding = {keys, hintKeys, useKeyCode?, typedCharacter?}`.
- `PaletteItem`: `{id, label, description?, value, icon?, commandId?, hint?, page?, disabled?, disabledDescription?,
  keepOpenOnSelect?, onSelect, onSelectAfterClose?, unavailableReason}`.
- `BreadcrumbEntry = {label, to?, current?}`.
- Key chord grammar: modifiers `mod|cmd|command|ctrl|control|alt|option|shift|meta|win|super` + key token;
  canonical override string order `mod, ctrl, alt, shift, meta, key`.

## 7. Styling / classes

- Breadcrumb: `flex items-center gap-2 whitespace-nowrap [&>:last-child]:font-semibold`, variant `min-h-7 pl-2
  text-body-ui`, separator `text-muted`, trailing icon `ml-1 size-4 text-muted`.
- Palette uses dialog/tooltip primitives: item rows `group relative flex cursor-default items-center rounded-medium
  py-1.5 text-body-ui`, highlighted `data-highlighted:bg-control-transparent-active`, tone variants `danger |
  accent | default`, density `gap-3 pr-3 pl-3 | gap-2 pr-2 pl-2`, tile variant for canvas tiles, list items
  `content-visibility:auto; contain-intrinsic-size:auto 1.25rem`, `kbd-nav` underline indicator.
- Error state: centered title + description + action button.
- Rebuilt CSS: `features/navigation/navigation.css` (`nav-*` classes, tokens from `styles/tokens.css`).

## 8. Rename map (source → rebuilt)

| Source identifier | Rebuilt identifier |
|---|---|
| `Nn` (GuardedNavigate) | `GuardedNavigate` (+ `OnboardingGuard`) |
| `$a` / error route element | `NotFoundView` |
| `breadcrumbs` exports `s, c, l` | `Breadcrumbs`, `BreadcrumbItem`, `BreadcrumbSeparator`, `deriveBreadcrumbTrail`, `useBreadcrumbs` |
| `keybindingsStore` `y` object | `keybindingsStore.ts` named mutators (`setCommandBindings`, `resetCommandBindings`, `resetAllKeybindings`, `replaceAllKeybindings`) |
| `useCommandShortcuts` `N` | `useCommandShortcuts` |
| `command-palette` `z` | `CommandPalette` |
| `paletteItems` `m` | `CommandPalette` entry builder / `fuzzyMatchScore` |
| `f6Nav` `a, c, i, l, o, r, s, t` | `moveFocusNav`, `isMenuOpenFor`, `UTILITY_REGION_LABEL`, `isFocusTrapOpen`, `focusNavAttributes`, `FOCUSED_ATTRIBUTE`, `collectFocusNavElements`, `FOCUS_TRAP_SELECTOR` |
| `quickOpenConnectedRepos` `n, t` | `loadRecentRepositories` / `recordRecentRepository` / `extractGithubRepoFromPath` |
| `workspaceFilePath` `a, i, n, r, t` | `resolveWorkspaceRelativePath`, `joinWorkspaceFilePath`, `isAbsoluteWorkspacePath`, `resolveWorkspaceRelativePath` (shared normalizer) |
| `ownerPaths` `t, e` | `ownerProfilePath`, `OWNER_ROUTE_PATTERN` |
| `softwareFactoryPaths` `c, l, n, r` | `softwareFactoryPath`, `softwareFactoryBasePath`, `softwareFactoryDraftPath` |
| `appCanvasPaths` `Wn, Kn, Un, Gn` | `appCanvasPath`, `appCanvasBuiltinPath`, `isCanvasWindowPath`, `appCanvasHeadingId` |
| `AppOutletContextProvider` `u, c` | `AppOutletContextProvider`, `useAppOutletContext`, `useRequiredAppOutletContext` |
| `useActiveAgentWorkspaces` `t, n, r, e` | `getActiveAgentWorkspaces`, `hasActiveAgentWorkspaces`, `AgentWorkspaceSummary` |
| `workflowNavigation` labels `d` | `WORKFLOW_RUN_REASON_LABELS`, `describeWorkflowRunReason`, `resolveWorkflowRunPath` |
| `Qt` | `OWNER_ROUTE_PATTERN` |
| route constants `D`, `ke`, `te`, `se`, `Zt`, `Yt`, `ze`, `Xe`, `We` | `paths.ts` builders (`repositoryProjectPath`, `githubRepositoryPath`, `myCopilotPath`, `appCanvasPath`, diagnostics paths in docs) |

URL paths are preserved unchanged.

## 9. Proposed implementation tasks

- **T-02-1 Route table & guards** — `frontend/src/router/routes.tsx`: preserve every SPEC route and page filename
  import, add nested `/:owner/:repo` layout, `/settings`, onboarding guard layout, NotFound fallback, provider mount.
- **T-02-2 Navigation provider & outlet context** — `NavigationProvider`, `AppOutletContext`, command handlers for
  palette/history/sidebar/F6/session cycling/new session.
- **T-02-3 Command palette** — Ctrl/Cmd+K modal aggregating navigation sections, registered commands, sessions
  (`sessions.list`), repositories (recent + `repositories.list`), fuzzy ranking, keyboard navigation, ARIA.
- **T-02-4 Keybindings store & shortcut dispatcher** — persisted overrides, chord parser/matcher/formatter,
  capture+bubble listener, editable-target gate, repeat policy.
- **T-02-5 Breadcrumbs, F6 nav, deep links, path utilities** — `Breadcrumbs` + derived trail, `f6Nav`, `paths.ts`
  builders, `workspaceFilePath` resolver, `workflowNavigation`, `activeAgentWorkspaces`, `menuShortcutClaims`,
  `recentRepositories`, `navigationUiStore`, `NotFoundView`, `navigation.css`, READMEs.
- **T-02-6 Documentation** — `docs/research/02-routing.md`, `docs/subsystems/02-routing.md`.

Acceptance: frontend typecheck has no errors in owned files; all SPEC routes remain importable; Ctrl+K opens
palette; shortcut overrides survive reload; un-onboarded redirect goes to `/onboarding` without redirect loops.

## 10. Gaps & unknowns

- `docs/PLAN.md` / `docs/SPEC.md` were not on disk during implementation; baseline `routes.tsx` + brief were used as
  the route contract. Nine page files created by other slices (e.g. `OnboardingPage`, `WorkflowsPage`,
  `SoftwareFactoriesPage`) were still pending at typecheck time, so `routes.tsx` reports missing-module errors for
  them until those workers land their pages (page ownership was not in this slice).
- Hidden route path constants `D`, `ke`, `te`, `se`, `Zt`, `Yt`, `ze`, `Xe`, `We`, `l`, `c`, `Xt` are re-exported
  through a 4 MB shared bundle; only `Qt`, canvas paths, software factory paths and `/my-copilot` could be resolved
  directly. Repository layout paths are inferred as `/repositories/:projectId` (project) and
  `/repositories/github/:accountId/:owner/:repo` (GitHub) from builders in `useWebSocketTransport`.
- Exact spelling of `/process-diagnostics`, `/webview-diagnostics`, `/platform-data-diagnostics` is inferred from
  telemetry feature-bucket names; not user-visible in the rebuilt routes.
- Source onboarding is not a global redirect (path-based auth switch); the rebuilt app adds an explicit
  `OnboardingGuard` because the task brief requires it, defaulting to onboarded when neither localStorage nor
  bootstrap says otherwise (matches backend `app.bootstrap` default `onboarding.completed !== false`).
- Palette fuzzy fallback (`sct`) is typo-tolerant with a distance metric not fully reverse-engineered; rebuilt uses
  substring + subsequence scoring.
- `settings` deep links (`/settings/:section`, `?section=`) are handled by the settings slice; routes only mount
  `/settings` and `/settings/account`.
