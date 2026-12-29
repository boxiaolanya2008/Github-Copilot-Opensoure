# Subsystem 28 — Flags / Experiments / Telemetry

Owner: redo-28. Research: [../research/28-flags-telemetry.md](../research/28-flags-telemetry.md).

## Files

| Path | Role |
|---|---|
| `shared/src/domain/flags.ts` | Pure domain model: audiences, access rules, experiment evaluation, snapshot builder, inspector rows, seed experiment catalog, telemetry/page-view types and command constants |
| `backend/src/commands/flags.ts` | Registers `flags_evaluate`, `flags_set`, `flags_list`, `telemetry_track`, `telemetry_recent` against SQLite `records` |
| `frontend/src/lib/telemetry.ts` | `track`, `trackSettingChanged`, `trackPageView`, `usePageViewTelemetry`, `loadRecentTelemetry`, route page-view helpers |
| `frontend/src/stores/featureFlagStore.ts` | `featureFlagStore` (`isEnabled`, `isOptedIn`, `enable/disable/toggle/toggleAndWait`, `setOverrideAndWait`, `applySnapshot`, `refresh`, inspector/temporary override actions, `resetExperiments`), React hooks, `evaluateExperimentPreview`, `initFeatureFlagStore` |
| `frontend/src/features/experiments/**` | `ExperimentsSettings`, `ExpFlagsSettings`, `ExperimentAudienceLabel`, `ExperimentAudienceBadge`, `FeatureHighlightBanner`, `HomeFeatureHighlight`, `useFeatureHighlightCampaigns`, `promptExperimentRestart` |

## Backend commands (flat WS envelope, snake_case)

All handlers follow `registerCommands(registry, { db, broadcast })` and store JSON documents in `records`.

### `flags_evaluate`

Params:

```ts
{
  accessLevel?: 'all_users' | 'staff' | 'github_staff' | 'microsoft_staff' | 'dev' | 'current' | 'staff_gh' | 'staff_msft';
  platform?: 'macos' | 'windows' | 'linux' | 'current' | null;
  includeInspector?: boolean;
}
```

Defaults: `accessLevel = 'dev'`, `platform = process.platform` mapped to mac/windows/linux.

Response: `{ snapshot: ExperimentSnapshot }` or `{ snapshot, inspector: ExpInspectorSnapshot }` when `includeInspector: true`.

`ExperimentSnapshot`:

```ts
{
  version: { backendInstanceId: string; revision: number };
  experiments: ExperimentState[];
  enabledExperimentIds: string[];
  access: ExperimentAccess;
  presentation: ExperimentPresentation;
  expResolution: null;
}
```

### `flags_list`

Params: `{ accessLevel?, platform? }`.

Response:

```ts
{
  accessLevel: ExperimentAudience;
  platform: ExperimentPlatform | null;
  experiments: ExperimentState[];
  enabledExperimentIds: string[];
  flags: Array<{ id: string; value: boolean }>;
  version: { backendInstanceId: string; revision: number };
}
```

### `flags_set`

Params (one of):

```ts
{ id: string; value: boolean | null; scope?: 'experiment' | 'feature' | 'temporary'; accessLevel?; platform? }
{ clearTemporary: true; accessLevel?; platform? }
```

- `scope: 'experiment'` → persists `experiment:<id>` in `records(collection='flags')`; `value: null` deletes the saved override.
- `scope: 'feature'` → persists `feature:<id>`; same delete semantics.
- `scope: 'temporary'` → in-memory dev override (cleared on restart / `clearTemporary`), mirrors original ExP inspector behavior.
- Scope defaults to `experiment` for known experiment ids, `feature` for known local feature flags, otherwise `experiment` (unknown id → `not_found`).
- `forceDisabledRemotely` → error code `flags_forced_off`; `disabledByPolicy` → `flags_policy_disabled`.

Response: `{ saved: boolean; id: string; value: boolean | null; snapshot: ExperimentSnapshot; inspector?: ExpInspectorSnapshot }`.

### `telemetry_track`

Params: `{ name: string; properties?: Record<string, unknown>; timestamp?: string }`.

Response: `{ accepted: true; id: string }`. Event persisted in `records(collection='events')`, newest 500 kept.

### `telemetry_recent`

Params: `{ limit?: number; name?: string }` (limit clamped to 1..500, default 100).

Response: `{ events: Array<{ id, name, properties, timestamp }> }`, newest first.

## Shared evaluation rules (`shared/src/domain/flags.ts`)

- `resolveAccessLevel({hasStaffAccess, hasDevAccess})` → `dev | staff | all_users`.
- `canAudienceAccess(visibility, level)` matches original `B(visibility, level)`.
- `defaultOptedIn(defaultOn, level)` matches original `xe`.
- `evaluateExperiments(definitions, params)`:
  - per experiment: `canAccess`, `canConfigure` (`userConfigurable !== 'none'`),
    `localDefaultOn`, `explicitOverride`, effective input via `userConfigurable`:
    `Override` replaces, `EnableOnly` cannot disable a default-on, `DisableOnly` cannot enable a default-off;
    `setAtLaunch` forces on; `forceDisabledRemotely`/`disabledByPolicy` force off and lock;
    temporary dev overrides act as an ExP input replacing the saved value for evaluation;
  - parent chain: child is disabled when any ancestor is disabled;
  - `enabledExperimentIds` = `displayed && enabled`;
  - per-experiment `resolutionMetadata.exp` (`key: copilot.<id>`, `behavior`, `source`, `value`) for metadata UI;
  - `inspector.rows`: `{ experiment, baseline:{key,value,source,behavior}, temporaryOverride, explanation, applicability, savedChoiceWins }`.
- `selectExperimentRows(experiments, { accessLevel, includeUnsupportedPlatforms, platform })` mirrors original `Te`:
  `displayed && id !== 'dispatch' && (setAtLaunch || canConfigure && canAccess)`, platform filter, sorted by visibility weight descending.

## Frontend store (`frontend/src/stores/featureFlagStore.ts`)

- `featureFlagStore.getState().isEnabled(id)`: experiment state first, implicit IDs (`platform_store`, `repo_metadata_cache_*`,
  `official_office_plugins`) false, otherwise `flags[id] ?? false`.
- `isOptedIn(id)`: `setAtLaunch` → true; else `experiment.optedIn`; fallback `isEnabled`.
- `enable/disable/toggle` are optimistic and fire `flags_set`; `setOverrideAndWait` reverts local state and sets `error` on failure.
- `applySnapshot(snapshot)` replaces experiments, enabled ids, overrides-derived `flags`, access/presentation, version.
- `refresh()` calls `flags_evaluate` using the store access level; `loadInspector()` calls `flags_evaluate` with `includeInspector: true`.
- `setTemporaryOverride(id, value|null)` / `clearTemporaryOverrides()` call `flags_set` with `scope: 'temporary'` / `clearTemporary: true`.
- `resetExperiments()` clears every saved `explicitOverride` sequentially via `flags_set`.
- `evaluateExperimentPreview({ role, platform })` returns a read-only snapshot for settings preview.
- Hooks: `useFeatureFlagStore(selector)`, `useIsFeatureEnabled(id)`, `useIsExperimentOptedIn(id)`.
- `initFeatureFlagStore()` loads the first snapshot and installs `window.featureFlags` debug API
  (`enable/disable/toggle/list` with the original console output format).

## Frontend telemetry (`frontend/src/lib/telemetry.ts`)

- `track({ name, properties })` appends to a 200-entry local buffer and sends `telemetry_track` fire-and-forget
  (never throws, 5s timeout, queued when disconnected).
- `trackSettingChanged(settingKey, valueState, extra?)` emits `settings.changed` with `{setting_key, value_state, ...extra}`.
- `trackPageView(routePattern)` emits `app.page_viewed` with `{route_pattern}`.
- `usePageViewTelemetry({ enabled? })` reads `useLocation`/`useMatches`, honours `handle.pageViewTelemetry`
  (`false` disables; `deferUntilReady` defers tracking until the returned callback is invoked) and
  `location.state.pageViewReplacedPathname`; deduplicates per resolved pathname.
- Re-exports route helpers: `decorateRoutesWithPageViewTelemetry`, `readPageViewTelemetry`, `resolvePageViewTelemetry`,
  `createReplacedPathnameState`, `readReplacedPathname`.
- `loadRecentTelemetry(params)` wraps `telemetry_recent`.

## Frontend UI (`frontend/src/features/experiments`)

- `ExperimentsSettings` — original `ExperimentalSettingsView` markup/classes/copy: sticky header, search, filter menu
  (roles/platforms/metadata/staff-only), role/platform read-only preview, grouped experiment list, metadata `<dl>`,
  preview toggle, reset button, empty/loading/error states, context menu `Copy flag name`, telemetry on toggle,
  restart toast via `promptExperimentRestart`.
- `ExpFlagsSettings` — original `ExpFlagsSettings` markup/classes/copy: `ExP flags` inspector tab (search, clear overrides,
  per-row select `Use ExP/default` / `Force on` / `Force off`, `Details` collapsible with explanation/applicability/technical
  details), optional `Enterprise managed settings` tab (read-only state text and `Check again`).
- `ExperimentAudienceLabel` / `ExperimentAudienceBadge` — original rainbow/accent labels and sr-only full names.
- `FeatureHighlights` — `feature-highlights` / `feature-highlight-shown-today` storage helpers, campaign table
  (`customize-launch-v1`, `year-in-review-2026-v1`, `auto-tiers-launch-v1`, `voice-control-intro-v1`),
  `useFeatureHighlightCampaigns`, `FeatureHighlightBanner`, `HomeFeatureHighlight`.
- `experimentRestartPrompt.ts` — `Restart to apply` / `Restart now` / `Restart failed` toast through `notificationStore`.

Local UI primitives (`primitives.tsx`, `icons.tsx`) reproduce the original Tailwind recipes used by the source chunks
(`SettingsRow`, `SettingsSection`, `Switch` with `_track_corq5_1`/`_thumb_corq5_2`/`_onIndicator_corq5_22`/`_offIndicator_corq5_23`/`_stateLabel_corq5_24`,
`Label` including `label-rainbow`, `EmptyState`, `SegmentedControl`, `Collapsible`, `PopoverMenu`) so the original CSS
(`styles/original/App-qt0aIhk0.css`, `button-group-DiUIKMiU.css`) applies without cross-owner dependencies.

## Integration

- Settings page (redo-06) can mount `<ExperimentsSettings />` inside its `experimental-experiments` section and
  `<ExpFlagsSettings />` inside `exp-flags-inspector`; both render their own section meta with `renderHeader={false}`.
- Home shell (redo-01/23) can mount `<HomeFeatureHighlight />`.
- Call `initFeatureFlagStore()` once after the socket connects (or let `ExperimentsSettings` refresh on mount).
- `useIsFeatureEnabled(id)` is the public read API for other features.

## Storage

| Collection | Id | Data |
|---|---|---|
| `flags` | `experiment:<id>` | `{ id, kind: 'experiment', value: boolean, updatedAt }` |
| `flags` | `feature:<id>` | `{ id, kind: 'feature', value: boolean, updatedAt }` |
| `events` | `<uuid>` | `{ id, name, properties, timestamp }` |

Temporary dev overrides live in process memory only.

## Verification

- `npx tsc --noEmit -p shared`
- `npx tsc --noEmit -p backend` (filter `flags.ts`)
- `npx tsc --noEmit -p frontend` (filter `experiments|telemetry|featureFlagStore|domain/flags`)
- Backend command smoke (in-memory DB + `CommandRegistry`): `flags_evaluate` (26 experiments, inspector rows),
  `flags_set` experiment/temporary/clearTemporary, `flags_list`, `telemetry_track`, `telemetry_recent` (name filter).

## Known gaps

- Enterprise managed settings tab is a read-only placeholder (no `get_account_managed_settings` command in this scope).
- Seed experiment descriptions are partly authored (only `session_groups` and selected labels exist verbatim in the bundle).
- Voice control highlight glyph sequence and artwork components are simplified; campaign title/description/action strings are from the bundle.
- Preview mp4 is not copied into `frontend/public/assets`; the `<video preload="none" poster=...>` renders the poster only.
- `perf-timeline` DevTools instrumentation and `logger` console interception are not ported (diagnostic-only).
