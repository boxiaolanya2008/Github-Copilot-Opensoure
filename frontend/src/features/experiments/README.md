# features/experiments

Settings UI for the local feature flags that control app features on this device, plus the Home feature highlight campaigns.

## Files

- `ExperimentsSettings.tsx` — `ExperimentsSettings` settings view (section `experimental-experiments`): bundle
  description copy, search by name, description, id or group, grouped flag rows with switches, row attributes
  (`data-experiment-id`, `data-experiment-visibility`, `data-platform-supported`), restart notice for flags that need a
  restart, reset to defaults when an override exists, loading/error/empty states (`Clear filters` always offered).
- `FeatureHighlights.tsx` — feature highlight campaigns and local dismissal storage (`feature-highlights`,
  `feature-highlight-shown-today`). Campaigns read the real `voice_control` and `year_in_review` flags.
- `experimentRestartPrompt.ts` — bundle "Restart to apply" toast with a real page reload action and the bundle
  "Restart failed" / "Please restart the app manually." error toast fallback.
- `primitives.tsx`, `icons.tsx` — local Tailwind class recipes and icons used by the components above.

## Data flow

All reads and writes go through `@/stores/featureFlagStore`, which calls the backend `flags_evaluate` and `flags_set`
commands. Flag definitions and defaults live in `shared/src/domain/flags.ts` (`FEATURE_FLAGS`); the backend stores user
overrides in `records(collection='flags')`. Setting changes are tracked through `@/lib/telemetry` (`settings.changed`),
which the backend only persists when `telemetry.enabled` is on.

## Consumers

- `frontend/src/features/settings/**` mounts `<ExperimentsSettings />` in the `experimental-experiments` section.
- No other module imports this feature directly; `useIsFeatureEnabled` from `@/stores/featureFlagStore` is the public
  read API.
