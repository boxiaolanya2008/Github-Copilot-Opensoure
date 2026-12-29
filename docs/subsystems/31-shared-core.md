# S31 — Shared Domain Core & Schema Engine

Status: implemented (T31, worker-31)

## Modules

| File | Responsibility |
|---|---|
| `shared/src/domain/core.ts` | IDs, timestamps, pagination/sorting, `Result`, `DomainError`, base entity, cross-domain enums, type guards/aliases, `RPC_METHODS` / `RPC_METHOD_NAMES` / `RPC_EVENTS` |
| `shared/src/schema/index.ts` | Zero-dependency runtime schema validator, shared schemas |

Both are re-exported through `shared/src/index.ts` for core (`export * from './domain/core'`). The schema
module is imported via relative path (`../schema`) inside `shared` until `./schema` is added to
`shared/package.json` exports.

## Public API — `shared/src/domain/core.ts`

### Types & guards
- `JsonPrimitive`, `JsonValue`, `JsonObject`, `JsonArray`, `Nullable<T>`, `Maybe<T>`, `Dict<T>`,
  `Awaitable<T>`, `ValueOf<T>`, `DeepPartial<T>`, `DeepReadonly<T>`
- `isRecord`, `isString`, `isNonEmptyString`, `isNumber`, `isBoolean`, `isDefined`, `isNullish`, `isJsonValue`

### IDs & time
- `EntityId`, `createId(prefix = 'id')` → `<prefix>_<uuid>`
- `nowMs()`, `nowIso()`, `toIsoString(value)`, `isIsoTimestamp(value)`
- `Timestamped`, `Identifiable`, `BaseEntity`, `SoftDeletable`

### Pagination & sorting
- `SortDirection`, `SortParams<TField>`, `DEFAULT_PAGE`, `DEFAULT_PAGE_SIZE`, `MAX_PAGE_SIZE`
- `PaginationParams`, `NormalizedPagination`, `Paginated<T>`
- `normalizePagination(params)`, `buildPaginated(items, params?, total?)`

### Result & errors
- `DomainErrorCode`, `DomainErrorShape`, `DomainError` (`code`, `details`, `toShape()`, `DomainError.from`)
- `Result<T, E = DomainError>`, `ok`, `err`, `isOk`, `isErr`, `unwrapOr`, `formatErrorMessage`

### Enums
- Owned here: `PullState` / `PULL_STATES` / `isPullState`, `RunStatus` / `RUN_STATUSES` / `isRunStatus`
- Re-exported from their domain owners: `SessionStatus`, `IssueState`, `WorkItemStatus`, `WorkItemPriority`,
  `NotificationKind`, `WorkspaceStatus`, `WORKSPACE_STATUSES`, `isWorkspaceStatus`, `isTerminalRunStatus`

### RPC constants
- `RPC_METHODS` — nested `as const` map of every `domain.action` from SPEC §3
- `RPC_METHOD_NAMES` / `RpcMethodName` / `isRpcMethodName`
- `RPC_EVENTS` / `RpcEventName` — server→client event names

## Public API — `shared/src/schema/index.ts`

- `Schema<T>`, `SchemaIssue`, `SchemaIssueCode`, `SafeParseResult<T>`, `SchemaValidationError`
- Builders `s`: `string(options)`, `number(options)`, `boolean()`, `literal(value)`, `enum(values)`,
  `unknown()`, `object(shape)`, `array(item, options?)`, `record(valueSchema)`, `union([...])`,
  `optional(schema)`, `nullable(schema)`
- Wrappers: `.optional()`, `.nullable()`, `.default(value)`, `.refine(predicate, message?)`
- Functions: `defineSchema(schema)` (identity typed), `safeParse(schema, input)`,
  `validate(schema, input)` (issue array), `isValid(schema, input)`, `parseWith(schema, input)`
- Shared schemas: `IdSchema`, `NameSchema`, `TimestampSchema`, `ISO_TIMESTAMP_PATTERN`,
  `SortDirectionSchema`, `PaginationSchema` (+ `PaginationInput`), `EntityBaseSchema`, `IdParamsSchema`,
  `SettingsUpdateSchema`, `SettingsResetSchema`, `SettingsSectionSchema`, `SearchQuerySchema`,
  `JsonValueSchema`, `DeleteResultSchema`, `HealthStatusSchema`

## Design rules

- Zero external dependencies (`zod` is not installed; the validator mirrors the subset of zod behavior the
  bundle uses).
- Object parsing strips unknown keys and reports nested issue paths `[key, ...path]`.
- Missing object keys are passed as `undefined` into field schemas so `.default()` and `.optional()` behave
  like the source settings registry.
- `parse()` throws `SchemaValidationError`; `safeParse()` never throws.

## Verification

- `npx tsc --noEmit -p shared` — no errors from `domain/core.ts` or `schema/index.ts`.
  (At time of writing, pre-existing export collisions in peer files `settings.ts` vs `terminal.ts` /
  `notifications.ts` — `buildTerminalFontStack`, `NotificationReason` — are reported by tsc; owned by other
  workers.)
- No vitest config existed yet (worker-37 owns `vitest.config.ts`), so no unit test file was added.

## Consumers

- Backend command modules import `RpcError` and domain types from `@copilot-rebuild/shared`.
- Any module needing id generation should call `createId('<semantic-prefix>')`.
- New RPC commands must be added to `RPC_METHODS` in `core.ts` and registered in `backend/src/commands/*`.
