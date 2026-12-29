# 31 — Shared Domain Core, IDs, Errors, Pagination, Schemas & RPC Constants

Source slice: `github-app-no-soure/files/github-exe-extracted/assets/`
- `schemas-MgEdzpKQ.js` (97 KB)
- `stores-core-B9-ANKEp.js` (55 KB)
- `store-BUnuLOjE.js` (421 KB)
- `formatErrorMessage-BU3Y2D6e.js`

All source files are treated as read-only DATA. No minified identifiers were copied.

## 1. Scope & examined files

| Chunk | Size | What it actually is | What we reused |
|---|---|---|---|
| `schemas-MgEdzpKQ.js` | 97 KB | Bundled `zod` v4 runtime (`_zod` defs, `safeParse`, object pick/omit/extend/merge, partial/required helpers, loose/strict objects, error formatting). It is the runtime validator behind every setting and store payload in the desktop app. | Validation model: typed schemas built from primitives, objects, arrays, unions, optional/nullable/default wrappers, `safeParse` returning `{ success, data | issues }`, issue path/message/code. Reimplemented without the `zod` dependency. |
| `stores-core-B9-ANKEp.js` | 55 KB | Concatenated production `react`, `react-dom`, `scheduler` runtime plus tiny store helpers (`__vite__mapDeps`). Not domain logic. | Confirmed the app's state layer is plain external-store based; nothing domain-specific to port. |
| `store-BUnuLOjE.js` | 421 KB | Main settings/schema registry (`settings` map with per-key `schema.safeParse` + defaults, `write('settings', { set, unset })`, `acceptBrowserValue`, `subscribeSetting`, selector hooks). Contains the canonical enum-like string literals used by settings. | Settings registry pattern (`key -> schema.default`), settings command shape `{ set, unset }`, common enum domains (sessions, workspace, tabs, canvas kinds, MCP, connectors, colors, keybindings). |
| `formatErrorMessage-BU3Y2D6e.js` | 274 B | Base UI production error helper: builds `https://base-ui.com/production-error?code=<n>&args[]=...`. | Confirmed the original "error message" utility is third-party, not Copilot domain code. We provide our own `formatErrorMessage(error, fallback)` for uniform user/log text. |

Grep evidence:
- `store-BUnuLOjE.js` uses `safeParse(...)` + `default` per setting and throws `Invalid value for setting <key>.` on write — ported as "defaults live on the schema; parse yields validated values or structured issues".
- `store-BUnuLOjE.js` contains `toString(36)` for short id fragments; no domain id prefixes exist in the bundle (ids are generated ad hoc per feature), so `createId(prefix)` standardises them.
- RPC command names do not exist as a single table in the minified source; they come from the project SPEC §3 contracts agreed per domain worker. `RPC_METHODS` is the single registry for those names.

## 2. Architecture

```
shared/src/domain/core.ts     IDs, timestamps, pagination, Result/DomainError, base entity,
                              cross-domain enums, type guards/aliases, RPC_METHODS / RPC_EVENTS
shared/src/schema/index.ts    zero-dependency runtime schema validator + shared schemas
```

- Zero third-party dependencies. Pure TypeScript, ESM, `isolatedModules` safe.
- Domain enum ownership is single-source: enums that belong to a domain module are re-exported from
  `core.ts` (`SessionStatus`, `IssueState`, `WorkItemStatus`, `WorkItemPriority`, `NotificationKind`,
  `WorkspaceStatus`, `WORKSPACE_STATUSES`, `isWorkspaceStatus`, `isTerminalRunStatus`) so the barrel
  `shared/src/index.ts` has no ambiguous `export *` collisions.
- `core.ts` depends only on `./protocol` (type) and type-only re-exports from sibling domain modules;
  the value re-exports (`WORKSPACE_STATUSES`, `isWorkspaceStatus`, `isTerminalRunStatus`) point to modules
  that do not import `core.ts`, so there is no runtime cycle.

## 3. Error structure (`DomainError`)

Original third-party helper returned a URL string; the reconstruction needs a transport-friendly shape.

```ts
type DomainErrorCode = RpcErrorCode | 'VALIDATION_FAILED' | 'FORBIDDEN' | 'RATE_LIMITED' | 'CANCELLED';
// RpcErrorCode = 'UNAUTHORIZED' | 'BAD_REQUEST' | 'NOT_FOUND' | 'CONFLICT' | 'TIMEOUT' | 'INTERNAL' | 'UNSUPPORTED'
class DomainError extends Error { code; details?; toShape(): { code, message, details? }; static from(unknown) }
```

`formatErrorMessage(value, fallback)` normalises `Error`, string, `{ message }` records and anything else.

## 4. ID, timestamp, pagination & sorting conventions

- IDs: `createId(prefix)` -> `<prefix>_<uuid>` (`crypto.randomUUID` when available, base36 fallback).
  `EntityId` is a plain string alias; entities use semantic prefixes (`sess_`, `ws_`, `pr_`, `iss_`, `repo_`, ...).
- Timestamps: ISO-8601 UTC strings via `nowIso()` / `toIsoString()`; `isIsoTimestamp()` guard;
  `Timestamped { createdAt, updatedAt }`, `BaseEntity extends { id }`.
- Pagination: `PaginationParams { page?, pageSize?, cursor? }`, `normalizePagination()` clamps
  `page >= 1`, `pageSize` to `1..100` (defaults `1`, `20`), `buildPaginated(items, params, total)` returns
  `Paginated<T> { items, total, page, pageSize, hasMore, nextCursor? }`.
- Sorting: `SortDirection = 'asc' | 'desc'`, `SortParams<TField>`.
- Result style: `Result<T, E = DomainError>` plus `ok`, `err`, `isOk`, `isErr`, `unwrapOr`.

## 5. RPC constants

`RPC_METHODS` is a nested `as const` table grouped by domain (`app`, `accounts`, `settings`, `sessions`,
`workspaces`, `terminal`, `git`, `canvases`, `pulls`, `issues`, `mywork`, `inbox`, `repos`, `cloudProjects`,
`workflows`, `templates`, `automations`, `factories`, `dreaming`, `extensions`, `mcp`, `connectors`, `skills`,
`voice`, `notifications`, `diagnostics`, `updates`, `yearInReview`, `productUpdates`, `browser`, `flags`,
`telemetry`, `spaces`, `widgets`, `window`, `clipboard`). `RPC_METHOD_NAMES` is the flat list of all
`domain.action` strings; `isRpcMethodName()` narrows unknown strings. `RPC_EVENTS` lists server→client event
names used by the contracts (`sessions.message`, `sessions.delta`, `sessions.updated`, `sessions.deleted`,
`sessions.status`, `terminal.output`, `terminal.exit`, `notifications.created`, `voice.state`,
`workflows.runUpdated`, `canvases.changed`).

## 6. Schema engine (replacement for bundled zod)

`schema/index.ts` implements `Schema<T>` with `safeParse`, `parse`, `optional`, `nullable`, `default`, `refine`.
Builders via `s`: `string`, `number`, `boolean`, `literal`, `enum`, `unknown`, `object`, `array`, `record`,
`union`, `optional`, `nullable`. Helper functions: `defineSchema`, `safeParse`, `validate` (issue list),
`isValid`, `parseWith`, `SchemaValidationError` (carries `issues`).

Shared schemas: `IdSchema`, `NameSchema`, `TimestampSchema`, `SortDirectionSchema`, `PaginationSchema`,
`EntityBaseSchema`, `IdParamsSchema`, `SettingsUpdateSchema`, `SettingsResetSchema`, `SettingsSectionSchema`,
`SearchQuerySchema`, `JsonValueSchema`, `DeleteResultSchema`, `HealthStatusSchema`.

## 7. Rename map (source → reconstruction)

| Source concept | Reconstruction name |
|---|---|
| `schemas-MgEdzpKQ.js` (`_zod.def`, `safeParse`, `ZodError`) | `Schema<T>`, `safeParse`, `SchemaIssue`, `SchemaValidationError` |
| `stores-core` settings registry (`xf(e).schema.safeParse`) | `defineSchema` + `Schema.default()` |
| `write('settings', { set, unset })` | `SettingsUpdateSchema`, `SettingsResetSchema` |
| `formatErrorMessage-*` (Base UI URL helper) | `formatErrorMessage(error, fallback)` |
| ad-hoc `toString(36)` ids | `createId(prefix)` |
| implicit settings enums | `PullState`, `RunStatus`, domain re-exports (`SessionStatus`, `IssueState`, `WorkspaceStatus`, `NotificationKind`, ...) |
| scattered RPC strings | `RPC_METHODS`, `RPC_METHOD_NAMES`, `RPC_EVENTS` |

## 8. Gaps & unknowns

- `shared/package.json` `exports` currently exposes `.`, `./protocol`, `./domain/*`, `./mock/*` but not
  `./schema`. Consumers inside `shared` use relative imports; external consumers need the subpath added by
  the shared package owner (out of this slice's write scope).
- Peer domain modules `settings.ts` / `terminal.ts` / `notifications.ts` currently have their own export
  collisions (`buildTerminalFontStack`, `NotificationReason`) surfaced by `tsc -p shared`; they are owned by
  other workers and not modified here.
- No runtime test runner config exists yet at the time of writing (worker-37 owns `vitest.config.ts`), so
  schema tests were not added.
