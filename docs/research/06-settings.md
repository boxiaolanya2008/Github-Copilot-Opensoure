# Research 06 — Settings & Preferences

Source: `github-app-no-soure/files/github-exe-extracted/assets/` (read-only reference). This report records what was
observed in the minified desktop bundle for the settings slice and how it maps to the reconstruction.

## Source assets examined

| Asset | Bytes | Observed role |
|---|---:|---|
| `store-BUnuLOjE.js` (portion) | 421516 | Setting schema registry: key, zod-like schema, default, optional `scope: machine` |
| `settingsSections-BTvW3YLw.js` | 52531 | Section metadata (`id`, `title`, `description`, `keywords`, `gate`, `subsettings`) and access gating |
| `settingsCommit-B6o8NL34.js` | 2928 | Request-id based commit tracker (`send`, `confirm`, `revert`, `flush`) with a 5s shutdown timeout (`Settings changes could not be saved before shutdown.`) |
| `settingsDeepLinkFocus-BQlKVeRr.js` | 1174 | Focuses the first interactive control or heading in a section when a deep link opens it |
| `subscribeSetting-BsmnTLg5.js` | 3612 | Subscribes to a persisted store field and forwards changes |
| `useStoredString-kDEBbC4u.js`, `useControlled-Di_0QJ79.js` | small | Store string hook and controlled/uncontrolled state helper |
| `SettingsRow-BsoItE4M.js` | 4454 | Row component (`title`, `description`, `headingEnd`, `subSettingId`), plus settings search context (`query`, `showAll`) with highlight matching |
| `SettingsSection-Dag_ZP8J.js` | 1493 | Section wrapper honoring gate metadata and `data-section-id` |
| `settingsStyles-CbFUldaW.js` | 90 | Shared textarea class for settings inputs |
| `AppearanceSettingsView-BxoGD32M.js` | 39274 | Theme mode/palette/color vision/high contrast/graphics mode/zoom, theme preview swatches |
| `AccessibilitySettingsView-CiGqYv44.js` | 52583 | Display, motion, keyboard, announcements, toast durations, color filters, zoom, screen reader transcript |
| `AccessibilityPreferenceRows-CQR6G3KA.js` | ~17 kB | Zoom selector, reduce motion (`system`/`always`/`never`), pointer on hover, underlines, keyboard shortcuts |
| `NotificationsSettingsView-BmEJbpnV.js` | 3322 | Desktop notification reasons (9 reasons) with permission warning banners |
| `NetworkSettingsView-BAj3hZVe.js` | 30443 | Proxy route table, credential form, network diagnostics entries, request timing |
| `DevelopersSettingsView-CZ-7NERX.js` | 47350 | Debug tools (React Scan, instance banner, Leva, Mona, system prompt, early access, feature highlights, voice intro, Azure DevOps, disk space) |
| `ExperimentalSettingsView-CxmQoCzG.js` | 34144 | Experiment inspector with filters: staff only, all platforms, metadata, view as role/platform |
| `SettingsRow` / `Notifications` / `ThemeModeControl-BrayM4wY.js` | small | Mode options (`system`, `light`, `dark`) |
| `DiagnosticsSummaryCard-q4KY-_GX.js`, `ProcessDiagnosticsPanel-CJXR5D9D.js` | small | Diagnostics summary card and process debug table (CLI process, channel, database version, resource subscriptions, network debug) |
| `useEnvironmentSettingsPage-BzkzC4KB.js` | ~? | Environment list state machine (connected / connecting / reconnecting / failed / unavailable) |

### Settings stores (localStorage/UiT behavior)

| Store chunk | Persisted fields | Defaults |
|---|---|---|
| `a11ySettingsStore-DzNyYItr.js` | `accessibility.keyboardShortcuts`, `shiftTabCyclesModes`, `interactionHints`, `differentiateWithoutColor`, `reduceMotion`, `showUnderlines`, `screenReaderTranscriptMode`, `announcements`, `errorToastDurationMs`, `announcementToastDurationMs` | see schema table below |
| `agentMergeSettingsStore-C5PlQlYK.js` | `sessions.agentMerge.*` (reply byline, remembered actions, network/file permissions, four instruction texts) | `replyByline=true`, actions `addressReviews/fixCi/resolveConflicts=true`, `mergePr=false`, `allowFileAccessOutsidePr=true`, `limitNetworkAccess=false` |
| `branchPrefixSettingsStore-BHvFMn3j.js` | `branchPrefixTemplate` in localStorage `branch-prefix-settings` | `%username%-` with appended `my-feature` |
| `developerSettingsStore-BMahbADq.js` | `developer-settings` v2: `reactScanShowToolbar`, `showDevInstanceBanner`, `showMonaPanel`, `showLevaPanel`, `showSystemPrompt`, quota debug fields, `diffRowLruChunkBudget` | banner `true`, rest mostly `false` |
| `findInWorkspacePreferencesStore-BE5iCTu5.js` | `workspace.find.position` | `topRight` |
| `workflowUiPreferencesStore-6HJ5Sl4P.js` | `workflow-ui-preferences`: `sourceFilter`, `overviewView` | `all`, `automations` |
| `memorySettingsStore-CgPuccTx.js` | `memory-settings`: `memoryEnabled` | `true` |
| `terminalSettingsStore-Jy2pIzem.js` | `terminal.fontFamily`, `terminal.webgl` | `null` (auto), font stack `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace` |
| `notificationSoundStore-DTV_YM9O.js` | `notifications.sound.enabled`, `.volume`, `.selected`, `.needsInput` | `true`, `0.5`, `builtin:success`, `builtin:notification` |
| `keepAwakeStore-Dk1a5Sub.js` | `keep-awake-settings`: `enabled`, `includeAgentMerge`, `gracePeriodMinutes` | `false`, `false`, `10` (allowed 5/10/15/30) |
| `primaryInteractionSurfaceStore-Bo6oFHz6.js` | active interaction surface state | — |
| `windowOverlayStore-vm98mNk4.js` | overlay backdrop counter | `0` |

### Default values recovered from `store-BUnuLOjE.js`

- Appearance: `appearance.theme.name="GitHub"`, `appearance.theme.image=null`, `appearance.theme.mode="system"`,
  `appearance.theme.colorMode="default"`, `appearance.theme.highContrast=false`,
  `appearance.theme.colorVisionProfile="none"`, `appearance.terminal.mode="system"`, `appearance.zoom=1` (0.75–2;
  steps `0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2`), `appearance.graphicsMode="default"` (`default|gpu|compatibility`),
  `appearance.wallpaper.matchTheme=true`, `appearance.wallpaper.customImagePaths=[]`.
- Accessibility: `keyboardShortcuts=true`, `shiftTabCyclesModes=false`, `interactionHints=true`,
  `differentiateWithoutColor="system"` (`system|on|off`), `reduceMotion="system"` (`system|always|never`),
  `showUnderlines=false`, `screenReaderTranscriptMode=false`,
  `announcements={reasoning:true,toolCalls:true,codeSearch:false,fileRead:false,fileCreate:false,fileEdit:false,cliCommand:false,cliExit:true,modelChange:false,compaction:true}`,
  `errorToastDurationMs=10000`, `announcementToastDurationMs=5000` (options 5s, 10s, 30s, 1m, 5m, 10m, 30m, indefinite),
  `hideNavigationHint=false`, `pointerOnHover=false`.
- Notifications: `notifications.sound.enabled=true`, `notifications.sound.volume=0.5`,
  `notifications.sound.selected="builtin:success"`, `notifications.sound.needsInput="builtin:notification"`,
  `notifications.github.reasons=["assign","mention","review_requested"]` (valid reasons: assign, author, comment,
  manual, mention, review_requested, state_change, subscribed, team_mention), `notifications.cloudProjects.needsYou=true`.
- General/window: `updates.autoUpdate=true`, `updates.channel="stable"` (`stable|prerelease|nightly`),
  `workspace.find.position="topRight"`, `window.closeToTray=true`, `window.trayMenu=true`,
  `privacy.streamerMode=false`, `workspace.storageLocation=""`,
  confirmations `skipArchiveSession/skipDeleteSession/skipDeleteChat/skipDeleteView/skipDeleteMarkdownComment/skipCloseTerminal/skipEditMessage/skipRetryResponse=false`,
  `conversation.verbosity="balanced"` (`minimal|balanced|detailed`), `conversation.reasoning.collapsed=true`.
- Terminal: `terminal.fontFamily=null`, `terminal.webgl=null`.
- Sessions: `sessions.defaultAgent=null`, `sessions.imageWatermark=false`.

## Observations and reconstruction decisions

1. **No backend settings table in the original.** Desktop settings are persisted client-side (localStorage/Store) plus
   machine-scoped scopes. The reconstruction already created `settings(key, value)` in `backend/src/db.ts`, so the
   settings slice persists every value server-side as JSON through RPC and mirrors it into `localStorage` as a cache.
2. **Schema is centralized.** Rather than duplicating keys in every view, the original has one registry with
   schema + default + scope. `shared/src/domain/settings.ts` recreates that registry as `SETTING_SPECS`, with a
   validator (`coerceSettingValue`) shared by backend and frontend.
3. **Machine-scoped settings** (theme, zoom, graphics mode, terminal font/WebGL, notification sounds, storage location,
   Streamer Mode) only affect the local device in the original; in this single-user web reconstruction they live in the
   same settings table.
4. **Deep links** focus the first interactive control or heading of a section. The reconstructed page reads
   `?section=<id>` or `#/settings/<id>` to choose the initial section; keyboard focus management is simplified to
   native focus order.
5. **Commit tracker / revert semantics** in `settingsCommit-*.js` handle an async persistence layer with request IDs
   and shutdown flushing. The reconstructed store keeps optimistic updates and reverts the single key when the RPC
   fails; no shutdown flush is required because the backend writes synchronously through `node:sqlite`.
6. **Gated settings** (staff, platform, flags, prerelease) are not gated in the open reconstruction; all fields are
   visible in their sections. Experiment audience filters plus persisted flag overrides are exposed instead, where the
   original has an inspector that shows flags but holds no local override store.
7. **Out-of-scope assets in the same family**: `AccountSettingsView`, `McpSettingsView`, `ModelProvidersSettingsView`,
   `EnvironmentsSettingsView`, `VoiceModeSettingsView`, `ComputerUseSettingsView`, `CloudProject(s)SettingsView`,
   `RepositorySettingsView`, `ProjectSettingsView`, `ManagedSettingsView`, `AgencySettingsView`,
   `CompanionDevicesSettingsView`, `SessionsSettingsView` (agent merge/memory/branch prefix/worktree) belong to other
   slices (auth, extensions, voice, sessions, cloud workflows) and are documented there; keys shared with this slice
   (`sessions.defaultAgent`, `sessions.imageWatermark`, `terminal.*`, `privacy.streamerMode`) are in `SETTING_SPECS`.
8. **Not reconstructed as UI**: system font enumeration, proxy credential keychain, desktop notification permission
   state, process diagnostics tables, and the keep-awake OS handle. The settings surface keeps their persisted
   preferences (`terminal.fontFamily`, `terminal.webgl`, `network.proxy*`, `notifications.*`) and reports honest
   runtime status through the RPC connection.
