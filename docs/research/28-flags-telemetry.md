# Research 28 — Feature flags, experiments, and telemetry

Source slice examined under `github-app-no-soure/files/github-exe-extracted/assets/` (read-only data). The bundle is
minified React 18 with the React Compiler runtime (`Bt` / `Vt` helpers, `c(n)` memo caches) and shared
`rolldown-runtime` wrappers; behavior below was recovered by reading the minified logic, not by trusting identifiers.

## Files in scope

| Source asset | Raw bytes | What it contains |
|---|---:|---|
| `featureFlagStore-Bfx7NE1N.js` | 25,277 | `FeatureFlagStore` (Zustand), audience resolution, experiment toggle/override logic, snapshot apply, flag key catalog, devtools `window.featureFlags` |
| `ExpFlagsSettings-BgS49i_W.js` | 28,325 | Settings UI for experiment/flag overrides plus adjacent enterprise managed-policy snapshot views |
| `ExperimentAudienceLabel-B-7rogtA.js` | 1,291 | Audience badge component (`Dev`, staff icons, rainbow label) |
| `staffAudience-C6CDtzGu.js` | 200 | Audience label map and `isStaffAudience` |
| `enabledExperimentsRegistry-Cl2juhGs.js` | 229 | Tiny external registry: provider getter/setter, listeners, subscribe, emit |
| `useAppFeatureHighlightCampaigns-DGc67UNh.js` | 30,126 | Home-page feature highlight campaigns with per-day "shown today" persistence and completion tracking |
| `pageViewTelemetry-BWGkDEnf.js` | 874 | Route-handle metadata normalization (`pageViewTelemetry` handle key) and deepest-route resolution |
| `pageViewTelemetryReady-DLBN5alE.js` | 345 | React context + hook that signals "page view ready" to a provider |
| `newSessionModelDefaultTelemetry-DNJPnsUu.js` | 1,591 | Telemetry wrappers for `settings.changed` and `session.preferred_model_resolved` |
| `perf-timeline-BrntT81x.js` | 9,452 | Perf timeline spans, interaction/WS/invoke/React profiler instrumentation, sensitive-key redaction |
| `perf-timeline-CFn6t__q.js` | 584 | Re-export barrel for perf timeline |
| `logger-eUZBk5EM.js` | 4,310 | Console capture ring buffer + perf log buffer with batched sender |
| `logger-DHcTwU12.js` | 61 | Logger re-export |
| `logfmt-CXQ5ggsX.js` | 454 | logfmt escaping and `perf_span` line formatting |
| `useSessionModelInfo-kHb-btYL.js` | 1,015 | Session model / reasoning label resolution, sensitive details hidden |

## Recovered semantics

### Feature flag store (`featureFlagStore`)

State fields: `flags` (record of booleans), `experiments` (`Map<id, Experiment>`), `enabledExperimentIds`,
`access { hasStaffAccess, hasDevAccess, streaming }`, `presentation { sensitiveDetailsVisible,
developerToolsAllowed, sideQuestionsAllowed }`, snapshot version fields (`backendInstanceId`,
`requiresVersionedSnapshots`, `snapshotVersion`, `awaitingBackendSnapshot`), `unconfirmedOverrides`,
`repoMetadataServeGeneration`, `experimentAccessVersion`.

Key behaviors:

- `isEnabled(key)` resolves experiment state first: an experiment entry wins over the boolean flag map; forced-off
  and policy-disabled experiments throw when toggled. Remotely gated keys (`J` set: `platform_store`,
  `repo_metadata_cache_warm`, `repo_metadata_cache_serve`) stay off while awaiting a backend snapshot.
- Audience gating: `all_users: 0, staff: 1, github_staff: 1, microsoft_staff: 1, dev: 2`. A viewer resolves to
  `dev` (dev access), `staff` (staff access), else `all_users`. `all_users` visibility is always visible; `dev`
  viewers see everything; `staff` viewers see `staff`/`github_staff`/`microsoft_staff` but not `dev`.
- Experiment `defaultOn` is an audience gate (`none` disables by default); device overrides take precedence.
- Toggling an experiment updates `experiments`, `enabledExperimentIds` (only displayed experiments), cascades a
  disable to child experiments, requires parent chains to be enabled, and pairs mutually exclusive experiments
  (`office_canvas` ↔ `official_office_plugins`).
- `set_experiment_override` is an async RPC when timestamped/revision sync is requested; older paths queue overrides
  in a `unconfirmedOverrides` map until the backend snapshot confirms them.
- A fixed catalog of ~160 bundled flag keys (dot/underscore names such as `visual_refresh`, `multi_window`,
  `mcp_apps`, `canvas_*`, `agent_merge_*`) is exported for the settings filter.
- `window.featureFlags.{enable,disable,toggle,list}` console helper prints enabled/disabled state.
- `visual_refresh` syncs a `data-visual-refresh` attribute on `<html>` via a `MutationObserver` watching theme
  dataset attributes.

### Experiment settings UI (`ExpFlagsSettings`)

- Lists experiments grouped by section, sorted by audience rank, filtered to displayed/accessible/configurable
  experiments unless `setAtLaunch`.
- Override control is tri-state: `Use ExP/default`, `Force on`, `Force off`. Attribution values for ExP inputs:
  `response` (ExP assignment), `environment`, `unresolved_safety`, `expired_safety`.
- Input semantics text: Override, EnableOnly, DisableOnly, plus saved-preference precedence for default inputs.
- Flags inspector (`get_exp_inspector` / `set_exp_dev_override` / `clear_exp_dev_overrides`) exists only for staff
  with `canInspectExpFlags` and a live backend instance; errors are shown as banner text.

### Audience badge (`ExperimentAudienceLabel` / `staffAudience`)

Labels: `dev → Dev`, `github_staff → Staff`, `microsoft_staff → MSFT`, `staff → GH+MSFT`, `all_users → Public`.
Badges render for `dev` (accent) and staff audiences (rainbow + icon); non-staff audiences render nothing.
`isStaffAudience` matches `staff | github_staff | microsoft_staff`.

### Experiment registry (`enabledExperimentsRegistry`)

A module-level registry (`() => []` ids, `() => null` provider, `Set` of listeners) with `setProvider(ids,
provider)`, `subscribe(listener)`, and `emit(current)`. Used to notify non-React consumers when the enabled experiment
list changes.

### Page-view telemetry (`pageViewTelemetry`, `pageViewTelemetryReady`)

Route `handle.pageViewTelemetry` defaults to `{ deferUntilReady: inherit, routePattern: joinedFullPath }`; `false`
opts a route out. A resolver walks matched routes from deepest to shallowest and returns the first active pattern or
`null`. A React context exposes a `ready` callback; `usePageViewTelemetryReady(condition)` invokes it once the page
signals readiness, which gates deferred page views.

### Telemetry event examples

- `settings.changed` with `{ setting_key: 'new_session_model_default.mode', value_state, source: 'sessions_settings' }`.
- `session.preferred_model_resolved` with `{ outcome }`.
- Bundle-wide survey found event names such as `settings.page_viewed`, `settings.category_viewed`,
  `workspace.run_script_completed`, `terminal.started`, `session.time_to_first_token`,
  `repository_picker.opened`, `quick_chat.opened`.

### Performance logging (`perf-timeline`, `logger`, `logfmt`)

- Logger captures `console.*` into a 500-entry ring buffer and perf entries into a 2000-entry ring buffer, pushes a
  batch at 50 entries, flushes every 5000 ms, drops below a forwarded level unless the message matches a known perf
  prefix, and serializes errors safely (stack truncated to 8000 chars, circular refs replaced).
- `logfmt` formats `perf_span name="…" cat=frontend track="…" dur_ms=… ts_start=… trace_id="…" detail="…"`.
- Perf timeline redacts sensitive keys: `headers`, `authorization`, `token`, `cookie`, `env`, `mcp_servers`,
  `system_prompt`, `system_message`, `password`, `phrase`, `secret`, `credentials`, `credential`, `api_key`,
  `mutations`, `page_token`, `next_page_token`, `display_text`, `steering_messages`, `user_feedback`,
  `image_answers`, and truncates string values to 512 chars.

### Feature highlight campaigns (`useAppFeatureHighlightCampaigns`)

Persists `feature-highlights` (`{ completed: string[] }`) and `feature-highlight-shown-today`
(`{ campaignId, campaignIds?, shownAt }`) in app storage. `shownToday` is day-scoped via `isSameDay`; dismissed
banners are recorded in `completed` and can be restored. The companion UI is an animated voice-command highlight
banner on Home.

## Redesign mapping (source → reconstructed)

| Source symbol / pattern | Reconstructed identifier |
|---|---|
| `FeatureFlagStore`, `isEnabled`, `toggle`, `setOverrideAndWait` | `frontend/src/stores/featureFlagStore.ts`: `featureFlagStore`, `isEnabled`, `setFeatureFlag`, `setExperimentOverride` |
| Audience helpers `B`, `R`, `fe`, `xe`, labe map `e` | `shared/src/domain/flags.ts`: `audienceAllows`, `resolveViewerAudience`, `audienceAllowsAccess`, `isExperimentDefaultEnabled`, `FLAG_AUDIENCE_LABELS` |
| `ExperimentAudienceLabel`, `l` badge map | `frontend/src/features/experiments/ExperimentBadge.tsx` (`ExperimentBadge`) |
| `ExpFlagsSettings` | `frontend/src/features/experiments/index.tsx` (`ExperimentsSettings`), `ExperimentRow`, `FlagRow` |
| `set_experiment_override`, `resolve_experiments_snapshot` | RPC `experiments.setOverride` / `experiments.list` backed by settings key `experiments.deviceOverrides` |
| `flags`, `set_exp_dev_override` | SQLite table `flags(key, value, rollout)` + RPC `flags.list`, `flags.evaluate`, `flags.set` |
| `pageViewTelemetry`, `pageViewTelemetryReady` | `frontend/src/lib/telemetry.ts`: `usePageViewTelemetry`, `TelemetryProvider`, `track` |
| `logger`, `logfmt`, `perf-timeline` sensitive-key set | `TELEMETRY_REDACTED_KEYS`, `sanitizeTelemetryProps`, `TELEMETRY_VALUE_MAX_LENGTH` in shared domain; `telemetry.track` / `telemetry.recent` RPC |
| `enabledExperimentsRegistry` | Store-level change broadcast `flags.changed` / `experiments.changed` (no separate mutable registry) |

## Deliberate scope limits

- The ExP backend inspector (`get_exp_inspector`, revisioned snapshots, `unconfirmedOverrides` queueing) is not
  reproduced; overrides are stored as a single JSON map in the `settings` table and resolved locally.
- Enterprise managed policies shown in the same settings module belong to the settings/policy subsystem and are
  out of scope here.
- `perf-timeline` instrumentation (DevTools `performance.measure` entries, React Profiler hooks) is not ported; its
  redaction policy and perf-span contract are preserved in the telemetry sanitizer and documented here.
- Feature highlight campaigns are Home-page presentation and belong to the home/onboarding subsystem; only the
  storage and day-scoping semantics are recorded here.
- Locally recorded telemetry ignores the seeded `telemetry.enabled` setting because all events stay inside the local
  SQLite database and the experiments UI needs them for verification.
