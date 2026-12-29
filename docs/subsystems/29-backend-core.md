# Backend Core & SQLite Persistence (T29)

Subsystem owner: worker-29 (T29). Related: T04 transport (`backend/src/server.ts`, `backend/src/protocol/`),
T05 state, feature command modules under `backend/src/commands/`.

## Files

| File | Responsibility |
|---|---|
| `backend/src/index.ts` | Runtime bootstrap: reads `PORT` / `WS_TOKEN` / `DB_PATH`, opens and migrates the database, seeds base data, loads every `commands/*.ts`, starts the WS server, logs startup info, handles `SIGINT`/`SIGTERM` for graceful shutdown. |
| `backend/src/db.ts` | SQLite connection (`node:sqlite`), versioned migrations, `meta` table helpers, JSON helpers, transaction helper, row-count helpers, and the in-memory fallback database. |
| `backend/src/registry.ts` | `CommandRegistry`: method registration, optional parameter validation hook, error normalization into `RpcError`. |
| `backend/src/events.ts` | `EventBus`: per-client event senders, broadcast, targeted send, client count. |
| `backend/src/seed.ts` | Idempotent base demo data (`INSERT OR IGNORE`). |
| `backend/src/commands/app.ts` | `app.bootstrap`, `app.info`, `app.health`, `app.ping`. |

## Runtime flow

```mermaid
flowchart LR
  A[index.ts bootstrap] --> B[openDatabase]
  B --> C[applyMigrations]
  C --> D[seedDatabase]
  D --> E[load commands/*.ts]
  E --> F[CommandRegistry]
  F --> G[startServer WS]
  G --> H[app.bootstrap / app.health]
```

1. `resolvePort(process.env.PORT)` validates `1..65535`; invalid values warn and fall back to `DEFAULT_WS_PORT` (7801).
2. `openDatabase(path)` loads `node:sqlite` via `createRequire`; on failure it constructs `MemoryDatabase`
   and casts it to the `DatabaseSync` shape so command modules keep working. `DB_PATH=':memory:'` is
   supported for throwaway runs.
3. Migrations run in one transaction per version and record `schema_version`, `migration.<n>` and
   `storage_engine` in `meta`. Current schema version: **2** (v1 baseline tables, v2 query indexes).
4. `seedDatabase(db)` inserts base rows using `INSERT OR IGNORE`.
5. Command modules are imported in sorted filename order; each module's `registerCommands(registry, deps)`
   receives `{ db, bus }`.
6. `startServer({ port, token, registry, bus })` (T04) binds the WebSocket endpoint and validates tokens.
7. Startup log line:
   `[backend] ws://127.0.0.1:<port>/ws token=<token> storage=<engine> schema=v<n> db=<path> methods=<count>`.
8. `close()` closes the WS server and the database once; the main-module entry installs `SIGINT` and
   `SIGTERM` handlers that log, close and exit `0`.

## Database schema (v2)

Tables created in migration v1:

| Table | Columns |
|---|---|
| `settings` | `key` PK, `value` (JSON text) |
| `accounts` | `id` PK, `login`, `name`, `host`, `avatar_url`, `is_default`, `created_at` |
| `repositories` | `id` PK, `owner`, `name`, `description`, `private`, `default_branch`, `language`, `stars`, `updated_at` |
| `sessions` | `id` PK, `title`, `model`, `status`, `workspace_id`, `repo_id`, `created_at`, `updated_at` |
| `messages` | `id` PK, `session_id`, `role`, `content`, `kind`, `tool_name`, `created_at` |
| `workspaces` | `id` PK, `repo_id`, `name`, `branch`, `path`, `status`, `layout`, `created_at` |
| `terminals` | `id` PK, `workspace_id`, `cwd`, `cols`, `rows`, `created_at` |
| `pull_requests` | `id` PK, `repo_id`, `number`, `title`, `body`, `author`, `state`, `draft`, `head_ref`, `base_ref`, `additions`, `deletions`, `created_at`, `updated_at` |
| `pr_checks` | `id` PK, `pr_id`, `name`, `status` |
| `pr_comments` | `id` PK, `pr_id`, `path`, `line`, `author`, `body`, `resolved`, `created_at` |
| `issues` | `id` PK, `repo_id`, `number`, `title`, `body`, `author`, `state`, `labels`, `assignees`, `created_at`, `updated_at` |
| `work_items` | `id` PK, `kind`, `title`, `subtitle`, `repo_id`, `status`, `priority`, `due_at`, `updated_at` |
| `spaces` | `id` PK, `name`, `layout`, `widgets` |
| `canvases` | `id` PK, `space_id`, `kind`, `title`, `state` |
| `extensions` | `id` PK, `slug`, `name`, `description`, `publisher`, `kind`, `installed`, `enabled`, `config` |
| `workflows` | `id` PK, `name`, `description`, `trigger`, `steps`, `enabled`, `last_run_at` |
| `workflow_runs` | `id` PK, `workflow_id`, `status`, `started_at`, `finished_at`, `log` |
| `cloud_projects` | `id` PK, `repo`, `agent`, `goals`, `settings` |
| `notifications` | `id` PK, `kind`, `title`, `body`, `read`, `created_at` |
| `inbox_items` | `id` PK, `kind`, `title`, `source`, `read`, `created_at` |
| `flags` | `key` PK, `value`, `rollout` |
| `events` | `id` AUTOINCREMENT, `name`, `props`, `created_at` |

Migration v2 adds indexes on messages (`session_id`, `created_at`), sessions (`updated_at`),
workspaces (`repo_id`), pr_comments (`pr_id`), work_items (`status`), inbox_items (`read`),
notifications (`read`), workflow_runs (`workflow_id`) and events (`created_at`).

`meta` (created before migrations): `key` PK, `value`. Keys used: `schema_version`, `migration.<n>`,
`storage_engine`, `storage_path`.

### db.ts helpers

- `openDatabase(path?)` — returns a `DatabaseSync`-compatible handle (SQLite or fallback).
- `parseJson<T>(raw, fallback)` / `stringifyJson(value)` — JSON column helpers.
- `withTransaction(db, work)` — `BEGIN` / `COMMIT` / `ROLLBACK` wrapper.
- `getMeta`, `setMeta` — `meta` table access.
- `countRows(db, table)`, `tableIsEmpty(db, table)` — guarded by a table-name pattern check.
- `getDatabaseInfo(db)` — `{ engine, schemaVersion, tables }` (the table list is empty under the memory fallback).
- `SCHEMA_VERSION` — current migration version constant.

### Memory fallback

`MemoryDatabase` implements `exec`, `prepare(...).run/get/all` and `close` over in-memory maps. Supported
SQL subset: `CREATE TABLE [IF NOT EXISTS]`, `CREATE INDEX`/`PRAGMA`/transaction statements (ignored),
`INSERT [OR IGNORE|REPLACE]`, `SELECT` with `WHERE` equality/comparison conditions, `ORDER BY`, `LIMIT`,
`OFFSET`, `COUNT(*)`, `UPDATE`, `DELETE`. Subqueries and joins are not supported; any unsupported statement
throws a descriptive error. Under Node 24 `node:sqlite` is always present, so the fallback is a safety net.

## Seed data (`seed.ts`)

All inserts use `INSERT OR IGNORE` with fixed IDs, so seeding is idempotent and never overwrites edits.

- `accounts`: `acc-1` (octocat, default).
- `settings`: general/appearance/editor/notifications/telemetry/terminal defaults plus `onboarding.completed`.
- `repositories`: `repo-1` octocat/copilot-desktop (matches the PR module's default repo id) and
  `repo-2` octocat/hello-world.
- `workspaces`: `ws-1` (main, ready) and `ws-2` (feature/streaming-diff, ready).
- `terminals`: `term-1` attached to `ws-1`.
- `sessions` + `messages`: three sessions (`completed` / `idle` / `paused`) with user, tool-call, plan and
  assistant messages.
- `canvases`: document, chart and browser demos (no space binding).
- `workflows` + `workflow_runs`: two workflows with shared-domain-compatible trigger/step JSON and three runs
  (`succeeded`, `running`, `failed`) with structured log entries.
- `flags`: `chat.streaming`, `canvas.extensions`, `voice.mode` enabled; `experiments.v2` disabled.

Feature-owned tables are intentionally not seeded here: `pull_requests`/`pr_checks`/`pr_comments`
(`commands/pullRequests.ts`), `issues`/`work_items`/`inbox_items` (`commands/workItems.ts`),
`notifications` (`commands/notifications.ts`), `extensions` (`commands/extensions.ts`),
`cloud_projects` (`commands/cloudProjects.ts`) and `spaces` (`commands/spaces.ts`) each insert richer demo
rows including companion tables when their table is empty. Seeding them from `seed.ts` would suppress those
seeders and leave companion tables (PR files/reviews, issue comments, space widgets) empty.

## Command registry (`registry.ts`)

- `register(method, handler, { validate? })` — duplicate methods throw; empty names throw.
- `validate(params, method)` — optional hook run before the handler. It may normalize parameters or throw;
  thrown `RpcError`s pass through, any other error becomes `BAD_REQUEST` with an `Invalid params for <method>`
  prefix.
- `dispatch(method, params, ctx)` — unknown method → `RpcError('NOT_FOUND')`; handler errors are wrapped by
  `toRpcError` (`RpcError` passes through; anything else becomes `INTERNAL` with `Command <method> failed: <msg>`).
- `has(method)`, `list()` (sorted).

## Event bus (`events.ts`)

`addClient(clientId, sender)`, `removeClient(clientId)`, `broadcast(method, params)`,
`sendTo(clientId, method, params)`, `clientCount()`. Send failures are swallowed because the transport
removes closed sockets on close.

## App commands (`commands/app.ts`)

| Method | Result |
|---|---|
| `app.bootstrap` | `BootstrapData`: `account` (default), `accounts`, `settings` map (JSON-decoded), `featureFlags` (`Record<string, boolean>` derived from `flags` value + rollout > 0), `recentItems` (up to 8 entries merged from sessions, workspaces, pull requests, issues, repositories sorted by `updatedAt`; each has `id, kind, title, subtitle, href, updatedAt`), `onboarding: { completed }`. Validator rejects non-object params with `BAD_REQUEST`. |
| `app.ping` | `{ pong: true, timestamp }`. |
| `app.info` | `{ name, version, environment, platform, nodeVersion, uptimeSec, database: { engine, schemaVersion, tables }, rpcMethodCount }`. |
| `app.health` | `{ status: 'ok'|'degraded', version, uptimeSec, timestamp, components: [{id,name,status,detail}], database: { ok, engine, schemaVersion, tables } }`; runs `SELECT 1` to probe storage. |

## HTTP `/health`

Not added: `backend/src/server.ts` (owned by T04) binds the WebSocketServer to the port itself, and T29's
write scope excludes that file. Health is available over RPC as `app.health`; a future transport change can
attach an HTTP server and upgrade handler for `/health` without touching T29 files.

## Verification

- `npx tsc --noEmit -p backend` — no diagnostics in T29 files (remaining diagnostics belong to other slices).
- Smoke: `PORT=7811 WS_TOKEN=smoke DB_PATH=<tmp> npx tsx backend/src/index.ts` starts with
  `storage=sqlite schema=v2 methods=148`; `app.ping`, `app.info`, `app.health`, `app.bootstrap`,
  `sessions.list` answer over WS; unknown method returns `NOT_FOUND`.
- Memory fallback exercised directly: `INSERT OR IGNORE` dedupe, `SELECT COUNT(*)`, filtered select,
  `UPDATE`, `DELETE`.
