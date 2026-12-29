# S28 — Experiments, feature flags, and telemetry

Reconstructed slice for feature flags, experiments, audience gating, page-view/event telemetry, and recent-event
inspection. Research backing this document: [research/28-flags-telemetry.md](../research/28-flags-telemetry.md).

## Architecture

```mermaid
flowchart LR
  UI["ExperimentsSettings / ExperimentBadge"] --> Store["featureFlagStore"]
  UI --> Telemetry["lib/telemetry.ts"]
  Telemetry -->|"telemetry.track"| RPC
  Store -->|"flags.evaluate / flags.list / flags.set"| RPC["WebSocket RPC"]
  Store -->|"experiments.list / experiments.setOverride"| RPC
  RPC --> Cmd["backend commands/flags.ts"]
  Cmd --> DB[("SQLite flags / settings / events")]
  Cmd -.->|"flags.changed / experiments.changed / telemetry.event"| Store
  Cmd -.->|"telemetry.event"| Telemetry
```

## Files

| Path | Responsibility |
|---|---|
| `shared/src/domain/flags.ts` | Types, audience rules, flag/experiment catalogs, evaluation helpers, ownership-safe telemetry sanitizer, RPC + event name constants |
| `backend/src/commands/flags.ts` | RPC handlers for `flags.*`, `experiments.*`, `telemetry.*`; seeds demo flags on an empty table |
| `frontend/src/lib/telemetry.ts` | `track`, `TelemetryProvider`, `useTelemetry`, `usePageViewTelemetry`, recent-event helpers |
| `frontend/src/stores/featureFlagStore.ts` | `featureFlagStore`, `useFeatureFlagStore`, `useFeatureFlag`, `isEnabled`, load/set actions, live event sync |
| `frontend/src/features/experiments/**` | `ExperimentsSettings`, `ExperimentBadge`, `ExperimentRow`, `FlagRow`, `TelemetryRecentEvents`, CSS, README |

## Persistence

- `flags(key TEXT PRIMARY KEY, value TEXT, rollout INTEGER DEFAULT 100)` — `value` is JSON (`true`, `"fast"`, `42`),
  `rollout` is an integer 0–100. When the table is empty on startup the backend inserts the demo flags from
  `DEFAULT_FEATURE_FLAGS`: `chat.streaming` (true, 100), `canvas.extensions` (true, 100), `voice.mode` (false, 50),
  `experiments.v2` (true, 100).
- `settings` key `experiments.deviceOverrides` — JSON object `{ [experimentId]: boolean }` holding only explicit
  device experiment overrides. Absent key means "use default". (Distinct from the settings subsystem's
  `experiments.overrides` flag-override editor so the two maps never clobber each other.)
- `events(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, props TEXT, created_at TEXT)` — telemetry log; `props` is
  sanitized JSON, `created_at` is an ISO-8601 timestamp.

## RPC contract

| Method | Params | Result | Notes |
|---|---|---|---|
| `flags.list` | — | `{ flags: FeatureFlagRecord[] }` | Ordered by key; values parsed from JSON |
| `flags.evaluate` | `{ userId?: string; keys?: string[] }` | `Record<string, boolean \| string \| number>` | All rows when `keys` omitted; unknown requested keys evaluate to `false` |
| `flags.set` | `{ key: string; value: boolean \| number \| string; rollout?: number }` | `{ flag: FeatureFlagRecord }` | Upsert; `BAD_REQUEST` for invalid key, value, or rollout outside 0–100; keeps the previous rollout when omitted; broadcasts `flags.changed` |
| `experiments.list` | — | `{ experiments: ExperimentView[] }` | Catalog entries resolved with stored overrides and public access, sorted by audience rank |
| `experiments.setOverride` | `{ id: string; value: boolean \| null }` | `{ experiment: ExperimentView }` | `null` clears the override; `NOT_FOUND` for unknown ids; broadcasts `experiments.changed` |
| `telemetry.track` | `{ event: string; props?: Record<string, unknown> }` | `{ event: TelemetryEventRecord }` | Event name required, max 120 chars; props sanitized; broadcasts `telemetry.event` |
| `telemetry.recent` | `{ limit?: number }` | `{ events: TelemetryEventRecord[] }` | Newest first; default 50, clamped 1–200 |

### Events

| Event | Payload | Consumers |
|---|---|---|
| `flags.changed` | `{ flag: FeatureFlagRecord }` | `featureFlagStore` updates records and re-evaluates `values` |
| `experiments.changed` | `{ id: string; value: boolean \| null }` | `featureFlagStore` re-resolves the experiment catalog with parent chains |
| `telemetry.event` | `{ event: TelemetryEventRecord }` | `TelemetryRecentEvents` prepends the record; `onTelemetryEvent` helper |

## Evaluation semantics

- Boolean flags: `value === false` or `rollout <= 0` → `false`; `rollout >= 100` → `true`; otherwise a stable
  FNV-1a bucket of `"<userId|anonymous>:<key>"` modulo 100 must be below `rollout`.
- String/number flags are returned as-is (rollout gates boolean flags only).
- Experiments: `enabled = override ?? defaultEnabled`. `defaultEnabled` is `false` for `defaultOn: 'none'`, otherwise
  `audienceAllows(defaultOn, viewer)`. A child experiment with `parentId` is disabled whenever its parent is disabled
  (`canvas_extensions → mcp_apps`, `official_office_plugins → office_canvas`).
- Audience mapping: `all_users` → Public; `staff` → GH+MSFT; `github_staff` → Staff (GH); `microsoft_staff` → MSFT;
  `dev` → Dev. Viewer resolution: dev access → `dev`, staff access → `staff`, otherwise `all_users`.

## Telemetry sanitization

`telemetry.track` runs `sanitizeTelemetryProps` before writing:

- Keys in `TELEMETRY_REDACTED_KEYS` (authorization, token, cookie, headers, env, password, secret, credentials,
  api_key, mcp_servers, system prompts, page tokens, image answers, …) are replaced with `[redacted]`, at any depth.
- Strings longer than 512 characters are truncated with `…`.
- Non-finite numbers become `null`; nesting deeper than 4 levels becomes `[truncated]`; `undefined` entries are
  dropped; non-plain values are stringified.
- The frontend applies the same sanitizer before sending so payloads are bounded on the wire too.
- Client `track()` is best effort: invoke failures (offline transport, RPC errors) are swallowed and never disrupt
  the UI.

## Frontend store API (`frontend/src/stores/featureFlagStore.ts`)

State: `{ values, records, experiments, access, loading, loaded, error }`.

Exports: `featureFlagStore` (with attached `isEnabled`, `getValue`, `load`, `setFlag`, `setExperimentOverride`),
`useFeatureFlagStore(selector)`, `useFeatureFlag(key)`, `isEnabled(key)`, `getFeatureValue(key)`,
`loadFeatureFlags()`, `loadExperiments()`, `refreshFeatureFlags()`, `setFeatureFlag(key, value, rollout?)`,
`setExperimentOverride(id, value)`.

The store subscribes to `flags.changed`, `experiments.changed`, and transport status transitions. It loads flags and
experiments when the transport comes online, and `ExperimentsSettings` triggers a refresh on mount when not yet
loaded.

## UI (`frontend/src/features/experiments`)

- `ExperimentsSettings` — page body with experiment groups (sorted catalog, audience badges, private preview /
  restart / read-only badges, default and effective state, tri-state override select), the feature flag list
  (boolean switch or value editor plus rollout input), and the recent telemetry events panel. Calls
  `usePageViewTelemetry('settings_experiments')` on mount.
- `ExperimentBadge` — audience badge; renders `null` for `all_users`.
- `TelemetryRecentEvents` — 25 most recent events, live-updated from `telemetry.event`, with Refresh and
  "Send test event" (`settings.experiments.test_event`).

Route mounting is owned by the routing subsystem; suggested route `/settings/experiments`.

## Verification

- Typecheck: `npm run typecheck -w shared`, `npm run typecheck -w backend`, `npm run typecheck -w frontend` (filter
  to the files above; sibling modules are being written concurrently).
- Manual RPC smoke test with the backend running: call `flags.list`, `flags.evaluate`, `flags.set`, then
  `telemetry.track` and `telemetry.recent`; confirm `events` rows and `flags.changed` / `telemetry.event` broadcasts.
- Manual UI check: open the experiments page, toggle an experiment override, toggle a flag, click "Send test event"
  and confirm the event appears at the top of the recent events table.
