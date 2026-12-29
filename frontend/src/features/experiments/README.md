# features/experiments

Settings UI and helpers for Copilot experiments, the ExP flags inspector, and feature highlight campaigns.

## Files

- `ExperimentsSettings.tsx` — `ExperimentsSettings` settings view reconstructed from `ExperimentalSettingsView-*.js`
  (search, filter menu, role/platform preview, grouping with parent/child experiments, metadata, preview toggle, reset).
- `ExpFlagsSettings.tsx` — `ExpFlagsSettings` reconstructed from `ExpFlagsSettings-*.js` (ExP flags inspector and
  enterprise managed settings tab).
- `ExperimentAudienceLabel.tsx` — audience badges reconstructed from `ExperimentAudienceLabel-*.js` and `staffAudience-*.js`.
- `FeatureHighlights.tsx` — feature highlight campaigns reconstructed from `useAppFeatureHighlightCampaigns-*.js`.
- `experimentRestartPrompt.ts` — "Restart to apply" toast reconstructed from `experimentRestartPrompt-*.js`.
- `primitives.tsx`, `icons.tsx` — local copies of the original Tailwind class recipes used by the chunks above.

## Data flow

Reads and writes through `@/stores/featureFlagStore`, which calls the backend `flags_evaluate`, `flags_set` commands.
Telemetry goes through `@/lib/telemetry` (`settings.changed`, `app.page_viewed`).

## Consumers

- `frontend/src/features/settings/**` can mount `<ExperimentsSettings />` and `<ExpFlagsSettings />`.
- Home shell can mount `<HomeFeatureHighlight />`.
