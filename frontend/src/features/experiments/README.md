# Experiments feature (`frontend/src/features/experiments`)

UI for inspecting and overriding experiments, feature flags, and recent telemetry events.

| File | Purpose |
|---|---|
| `index.tsx` | `ExperimentsSettings` page section (experiment groups, flags, telemetry events) and public re-exports |
| `ExperimentBadge.tsx` | Audience badge (`Dev`, `Staff`, `GH+MSFT`, `MSFT`); renders nothing for public audiences |
| `ExperimentRow.tsx` | One experiment with audience badge, default state, effective state, and tri-state override select |
| `FlagRow.tsx` | One feature flag with boolean switch or text/number value input plus rollout control |
| `TelemetryRecentEvents.tsx` | Latest backend-recorded events with live updates over the `telemetry.event` broadcast |
| `experiments.css` | `exp-*` styles layered on the global design tokens and `ui-*` primitives |

## Data flow

- `featureFlagStore` loads flags (`flags.evaluate`, `flags.list`) and experiments (`experiments.list`) when the
  transport comes online.
- Experiment overrides call `experiments.setOverride`; flag edits call `flags.set`. Both commands broadcast change
  events so every open window stays in sync.
- `TelemetryRecentEvents` reads `telemetry.recent` and prepends each `telemetry.event` broadcast it receives.
  "Send test event" calls `track()` from `@/lib/telemetry`.

## Mounting

`ExperimentsSettings` is a self-contained page body that expects the router to supply the route (suggested path
`/settings/experiments`). `ExperimentBadge` is stateless and can be embedded next to any experiment title elsewhere.
