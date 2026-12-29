# Subsystem 28 — Feature Flags / Experiments / Telemetry

Owner: feat-28 (real-data rewrite; original research in [../research/28-flags-telemetry.md](../research/28-flags-telemetry.md)).

The fake experiment catalog, ExP inspector, audience/platform preview and auto-fabricated telemetry were removed.
Flags are local user settings for real app features, and telemetry is opt-in local event storage only.

## Files

| Path | Role |
|---|---|
| `shared/src/domain/flags.ts` | `FEATURE_FLAGS` definitions (id, name, description, group, defaultValue, requiresRestart), `resolveFeatureFlags` / `createFeatureFlagSnapshot`, flag command constants, telemetry/page-view types and helpers |
| `backend/src/commands/flags.ts` | Registers `flags_evaluate`, `flags_list`, `flags_set`, `telemetry_track`, `telemetry_recent` against SQLite `records` |
| `frontend/src/stores/featureFlagStore.ts` | `featureFlagStore` (flags, version, loaded/loading/pending/error, `isEnabled`, `refresh`, `setFlag`, `toggle`, `resetAll`, `applySnapshot`), hooks, `initFeatureFlagStore`, `window.featureFlags` debug API |
| `frontend/src/features/experiments/**` | `ExperimentsSettings` (real flag settings view), `FeatureHighlights`, `experimentRestartPrompt`, local `primitives.tsx` / `icons.tsx` |
| `frontend/src/lib/telemetry.ts` | Owned by clean-02; forwards `track` / `trackSettingChanged` / `trackPageView` to `telemetry_track`, `loadRecentTelemetry` to `telemetry_recent` |
| `frontend/src/i18n/**` | Curated verbatim English catalog (see subsystem 27) |

## Feature flags (`shared/src/domain/flags.ts`)

```ts
export const FEATURE_FLAGS: readonly FeatureFlagDefinition[] = [
  { id: 'voice_control', name: 'Voice control', description: 'Enable voice dictation and voice commands.', group: 'app', defaultValue: true },
  { id: 'year_in_review', name: 'Year in review', description: 'Show the Year in review highlight on Home.', group: 'app', defaultValue: true },
  { id: 'bundled_git', name: 'Git integration', description: 'Show workspace changes, diffs, and commit actions backed by local Git.', group: 'workspace', defaultValue: true },
  { id: 'visual_refresh', name: 'Visual refresh', description: 'Use the refreshed visual design across the app.', group: 'appearance', defaultValue: true },
];
```

`FeatureFlagRecord` = `{ id, name, description, group, value, defaultValue, requiresRestart, overridden, updatedAt? }`.
`FeatureFlagSnapshot` = `{ flags: FeatureFlagRecord[], version: { backendInstanceId, revision } }`.

There is no remote ExP service, no audience gating, no staff/dev visibility, no seeded experiment catalog and no
temporary inspector overrides. A flag's value is the user override stored in `records(collection='flags')` when present,
otherwise its `defaultValue`.

## Backend commands (flat WS envelope, snake_case)

### `flags_evaluate` / `flags_list`

Params: `{}`. Both return `FeatureFlagSnapshot`.

### `flags_set`

Params: `{ id: string; value: boolean | null }`.

- `value: null` deletes the user override (flag falls back to its `defaultValue`), `saved: false`.
- `value: boolean` upserts `{ id, value, updatedAt }` in `records(collection='flags')`, `saved: true`.
- Unknown id → error code `not_found`; bad id/value → `invalid_params`.
- Broadcasts `{ type: 'flags_changed', id, value, revision }`.

Response: `{ saved, id, value: FeatureFlagRecord['value'], snapshot: FeatureFlagSnapshot }`.

### `telemetry_track`

Params: `{ name: string; properties?: Record<string, unknown>; timestamp?: string }`.

Writes the event (`{ id, name, properties, timestamp }`) to `records(collection='events')` **only when** the settings
value `telemetry.enabled` (kv `settings:values`) is `true`. Otherwise nothing is stored and the response is
`{ accepted: false, id: '' }`. No network requests are made. Newest 500 events are kept.

### `telemetry_recent`

Params: `{ limit?: number; name?: string }` (limit clamped to 1..500, default 100).
Response: `{ events: TelemetryEvent[] }`, newest first, read from `records(collection='events')`.

## Storage

| Collection | Id | Data |
|---|---|---|
| `flags` | `<flag id>` | `{ id, value, updatedAt }` (user override only; absent = default) |
| `events` | `<uuid>` | `{ id, name, properties, timestamp }` (only while `telemetry.enabled` is true) |

`settings:values` (kv) `{ "telemetry.enabled": true }` enables local telemetry recording; default off.

## Frontend store (`frontend/src/stores/featureFlagStore.ts`)

- `isEnabled(id)`: value from loaded `flags`, else `FEATURE_FLAGS` defaultValue, else false.
- `refresh()` calls `flags_evaluate`; `applySnapshot` replaces flags/version and marks loaded.
- `setFlag(id, value)` loads the list first when empty, optimistically updates the row, calls `flags_set`, applies the
  returned snapshot; on failure restores the previous flags and exposes `error`.
- `toggle(id)` flips `isEnabled(id)`; `resetAll()` clears every overridden flag (returns count).
- Hooks: `useFeatureFlagStore(selector)`, `useIsFeatureEnabled(id)`.
- `initFeatureFlagStore()` loads the first snapshot and installs `window.featureFlags` (`enable/disable/toggle/list`).

## Frontend UI (`frontend/src/features/experiments`)

- `ExperimentsSettings` — section `experimental-experiments`: bundle description copy ("Early-access features that may
  change or be removed…"), search by name/description/id/group, grouped flag rows with `Switch` controls and
  `data-experiment-id` / `data-experiment-visibility="all_users"` / `data-platform-supported="true"` attributes,
  "Takes effect after restarting the app." for flags with `requiresRestart` (restart toast with a real page reload),
  reset-to-defaults button when any override exists, loading/error/empty states (`Clear filters` always offered).
  Setting changes emit `settings.changed` through `@/lib/telemetry`.
- `FeatureHighlights` — Home highlight campaigns; `voice_control` and `year_in_review` come from the real flag store.
- `experimentRestartPrompt` — bundle "Restart to apply" toast; the action reloads the page and shows the bundle
  "Restart failed" / "Please restart the app manually." error toast if the reload throws.
- `window.featureFlags` debug API mirrors the bundle console output (`✅/❌ Feature "<id>" enabled|disabled`,
  `list()` prints `{'(no flags set)': "Use enable('bundled_git') to enable a flag"}` when empty).
- `ExpFlagsSettings` (fake ExP inspector), `ExperimentAudienceLabel` (staff/audience badges), filters menu, metadata
  blocks and preview were deleted in the real-data rewrite and are not rebuilt here; see `docs/research/28-flags-telemetry.md` §8
  for the full bundle gap list.

## Page-view telemetry

`decorateRoutesWithPageViewTelemetry(routes, parentPath = '/', defaultDeferUntilReady = false)` derives each route's
`handle.pageViewTelemetry = { deferUntilReady, routePattern }` and propagates the default `deferUntilReady` to child
routes, matching `pageViewTelemetry-BWGkDEnf.js`. `handle.pageViewTelemetry = false` opt-out and
`pageViewReplacedPathname` state override are implemented in `shared/src/domain/flags.ts` and consumed by
`frontend/src/lib/telemetry.ts` (`usePageViewTelemetry`, `trackPageView`). Events only reach the local `events` store
when `telemetry.enabled` is on.

## Integration

- `frontend/src/features/settings/views/ExperimentalSettingsView.tsx` (feat-14) renders `<ExperimentsSettings />`.
- `useIsFeatureEnabled(id)` is the public read API for other features.
- Adding `telemetry.enabled: false` to settings defaults and a settings toggle is requested from feat-14; the backend
  gate works with the raw kv key regardless.

## Verification

- `npx tsc --noEmit -p shared` / `-p backend` / `-p frontend` (no errors in these files).
- Node smoke (`flags_evaluate` → 4 real flags, defaults; `flags_set` persist/override/broadcast/reset; unknown flag
  `not_found`; `telemetry_track` rejected with 0 stored events while disabled; stored newest-first and name-filtered via
  `telemetry_recent` once `settings:values['telemetry.enabled']=true`; dropped again after disabling).

## Known gaps

- `telemetry.enabled` has no UI toggle in this slice (owned by feat-14); the backend accepts the setting key directly.
- The frontend local telemetry buffer in `frontend/src/lib/telemetry.ts` is owned by clean-02 and was requested to be
  removed; the backend gate is authoritative either way.
