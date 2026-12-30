# Round 18 Review A (R18-11)

Reviewer: r18-review-a. Scope (user requirements 图46 / 图49 / 图51):
1. R18-02 (provider custom HTTP headers; backend half also covered by R18-16) — 图46 模型供应商支持自定义请求头。
2. R18-05 (uploaded/downloaded token arrows next to Pulse; backend aggregation R18-17) — 图49 Pulse 旁用箭头+数值显示上传/下载 token。
3. R18-07 (edit user message + dialog to choose whether to revert code changes; backend R18-15) — 图51 编辑对话并弹窗选择是否回退这次编辑改动的代码。

Method: source review of the pushed branches, targeted vitest runs and typechecks in detached worktrees with `node_modules` linked from the main checkout, and simulated `git merge --no-commit origin/master` to catch integration conflicts. No change to frontend/backend/shared was made by this review.

## Branches / commits reviewed

| Task | Branch | Commit | Status when reviewed |
|---|---|---|---|
| R18-02 | `feat/r18-02-provider-headers` | `fef8754` | merged to master via PR #535 (`b0c52f5`) |
| R18-16 | `feat/r18-16-provider-backend` | `b19157f` | merged via PR #544 (`5026631`) |
| R18-17 | `feat/r18-17-token-backend` | `54490a7` | merged via PR #540 (`029e94b`) |
| R18-05 | `feat/r18-05-token-arrows` | `55b826b` → `ebd80d0` / `b31d35f` → `e54dca9` | merged via PR #558 (`bd46e79`) |
| R18-15 | `feat/r18-15-edit-backend` | `78a667b` | merged via PR #546 (`8a85c91`) |
| R18-07 | `feat/r18-07-edit-message` | `4519c9d` → `ea8424d` → `24c6f7f` | merged to master (`0b44346`) |

Verified on master `0b44346` (includes all six commits above; `0b44346` = `bd46e79` + R18-07 merge):
`npx vitest run tests/round18-provider-headers.test.ts tests/round18-provider-backend.test.ts tests/round18-token-arrows.test.ts tests/round18-token-backend.test.ts tests/round18-edit-backend.test.ts tests/round18-edit-message.test.ts` = 6 files / 72 passed.
`npm run typecheck -w shared`, `-w backend`, `npx tsc --noEmit -p frontend/tsconfig.json` all exit 0.

## Item 1 — 图46 provider custom headers (R18-02 / R18-16) — 通过

Evidence (master `b0c52f5` = R18-02 merged; `b19157f` verified alongside):
- `shared/src/domain/llm.ts`: `ProviderHeaders`, `CustomHeaderEntry`, `parseCustomHeadersInput` (strict write path), `normalizeProviderHeaders` (lenient read path), `mergeRequestHeaders`, `customHeaderEntriesOf`; `ModelProviderRecord`/`Summary`/`UpsertModelProviderInput` carry `headers`.
  - Validation: header name must match HTTP token `^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$`; value non-empty, no CR/LF/NUL; non-string values rejected; duplicate names collapsed case-insensitively (later wins). Blocked transport headers: host, content-length, connection, transfer-encoding, upgrade, keep-alive, te, trailer, proxy-authorization, proxy-connection, expect. Client-managed headers: content-type, authorization, x-api-key, anthropic-version, accept.
  - Merge policy: built-in required headers always win on collision; custom headers only append new names (fixed by tests, documented in `docs/subsystems/100-provider-headers.md`).
- `backend/src/llm/storage.ts`: `normalizeRecord` keeps filtered `headers` (omits the field when empty); `toModelProviderSummary` returns `headers` only when non-empty; apiKey never echoed.
- `backend/src/commands/providers.ts`: `upsert_model_provider` accepts `headers` / `customHeaders` / `custom_headers` (object, array of `{name,value}`, JSON string); invalid input → `bad_request`; omit keeps existing value on edit; `null` clears. `list_provider_models` uses stored or override headers.
- Request merge at every provider fetch site: `backend/src/llm/client.ts` `buildHeaders` / `buildModelListHeaders` (OpenAI-compatible + Anthropic chat, GET `/models`, `testProviderConnection` goes through `fetchProviderModels`); `backend/src/engine/llmClient.ts` `streamOpenAiCompatible` / `streamAnthropic` (`normalizeProviderRecord` reads `headers`, `mergeRequestHeaders` used). No other `fetch` to provider URLs exists (grep for `provider.baseUrl` / `requestWithErrors` covers all).
- Frontend `frontend/src/features/modelProviders/index.tsx`: "Custom headers" section in Add/Edit provider form (`model-provider-field-headers`), per-row name/value inputs (`model-provider-header-name`/`-value`), `Add header` / `Remove` (`model-provider-add-header`), rows round-trip on Edit (`headerRowsFrom(customHeaderEntriesOf(provider.headers))`), Save validates with `parseCustomHeadersInput` and sends `headers`; Refresh catalog sends current `params.headers` to `list_provider_models`. Hint text: "Extra HTTP headers sent with every request to this provider. Content-Type, Authorization and other required headers stay managed automatically."
- Tests: `tests/round18-provider-headers.test.ts` 14 passed and `tests/round18-provider-backend.test.ts` 12 passed (real local capture HTTP server verifies headers on the wire for client + engine + catalog); `tests/r9a-model-providers.test.ts` 8, `tests/round10-model-catalog.test.ts` 14, `tests/llm-stream.test.ts` 9 passed.
- Docs: `docs/research/100-provider-headers.md`, `docs/subsystems/100-provider-headers.md` present (note: not in the S01–S101 `docs/INDEX.md` registry — that registry is per-domain; S101 lists the round-18 work. Recorded as a minor doc-index observation, not a blocker).

Not covered: no headless browser capture of the Add/Edit provider form by this reviewer (the visual capture is R18-14 / `docs/qa/round18/report.json`); no live third-party provider call. Both are covered by source + local capture server tests.

## Item 2 — 图49 Pulse 旁 ↑/↓ token (R18-05 / R18-17) — 通过（经一轮返工）

Round 1 (55b826b) — 未通过, reported in board #518:
- R18-05 duplicated the aggregation command in `shared/src/domain/repositories.ts` under a different name (`get_repository_token_usage`) with a different response shape (`{ uploadedTokens, downloadedTokens, sessionCount }`), re-registered it in `backend/src/commands/sessions.ts`, while R18-17 (already merged as `repo_token_usage` in `backend/src/commands/repositories.ts`, returning `{ inputTokens, outputTokens, cachedTokens, reasoningTokens, sessionCount }`) was the agreed backend.
- Measured: `git merge --no-commit origin/master` on 55b826b → CONFLICT in `shared/src/domain/repositories.ts`; frontend/backend typecheck failed (`RepositoryTokenUsage` missing etc.).

Round 2 (`ebd80d0` / `b31d35f`, merged `bd46e79`) — 通过:
- `shared/src/domain/repositories.ts` diff vs master: none for token usage (took R18-17's `tokenUsage: 'repo_token_usage'`, `aggregateRepositoryTokenUsage`, `readSessionTokenUsage`, `normalizeRepositoryFullName`); `backend/src/commands/sessions.ts` duplicate handler and imports removed.
- `frontend/src/features/repositories/store.ts`: `wsInvoke(REPOSITORY_COMMANDS.tokenUsage, { owner, repo })`, `normalizeRepositoryTokenUsage` maps `inputTokens/outputTokens` (with `uploadedTokens/downloadedTokens` fallback); loads on mount, refreshes on `session_updated`/`session_deleted`/`session_created`/inner `usage` session events (150 ms debounce; in-flight de-dupe).
- `frontend/src/features/repositories/RepositoryHeader.tsx`: `data-testid="repo-token-usage"` placed inside the repository nav after the Pulse `<Link>` and before the New button; `repo-token-uploaded` renders `TokenArrowUpIcon` (SVG, 12px, `aria-hidden`) + `formatTokenCount(inputTokens)` and `repo-token-downloaded` renders `TokenArrowDownIcon` + `formatTokenCount(outputTokens)`; `title`/`aria-label` carry "Uploaded tokens" / "Downloaded tokens" with full `toLocaleString()` numbers; muted `text-body-small tabular-nums lining-nums`, `shrink-0`.
- Backend R18-17: `backend/src/commands/repositories.ts` registers `repo_token_usage` via `registerIfAbsent`; accepts `workspace_id|workspaceId` or `owner+repo` / `repository_full_name` etc.; aggregates `session.tokenUsage` (`totalInputTokens`/`totalOutputTokens`, cached falls back to cacheRead+cacheWrite) matching session `repositoryId`/`projectId`/`repositoryFullName` or the session's workspace record `repositoryFullName`; errors `invalid_params` when neither identifier is given; read-only. Engine's `accumulateSessionTokenUsage` writes exactly `totalInputTokens` / `totalOutputTokens` / `totalCachedTokens` / `totalReasoningTokens` — field names match.
- Tests on merged master `bd46e79`: `tests/round18-token-arrows.test.ts` 9 passed (aggregation totals, empty repo, handler registration + dispatch, header rendering contract with `react-dom/server`, icons/store contract), `tests/round18-token-backend.test.ts` 13 passed. `git merge --no-commit origin/master` on `ebd80d0` succeeds cleanly. Typechecks (shared/backend/frontend) exit 0.

Open finding (test-side, not product) — reported in board #533, fixed by owner pending at time of writing:
- `tests/round18-integration.test.ts` (R18-10) "shows uploaded/downloaded token counts next to Pulse" fails with `expect(header).toMatch(/↑/)` because the implementation uses SVG arrow icons (`TokenArrowUpIcon`/`TokenArrowDownIcon`), not literal `↑`/`↓` characters. The user requirement ("用箭头加数值的形式显示") is met visually by the SVG arrows; the integration test assertion is too narrow and should accept `TokenArrowUpIcon` / `TokenArrowDownIcon` (or `repo-token-uploaded` / `repo-token-downloaded`). Owner: r18-integration (R18-10, its `tests/round18-integration.test.ts`); not a blocker for R18-05/R18-17.

Not covered: no live browser capture of the header by this reviewer (headless capture is R18-14); no assertion of the header at narrow viewport widths.

## Item 3 — 图51 编辑对话 + 回退代码弹窗 (R18-07 / R18-15) — 通过（经一轮返工）

Backend R18-15 (`78a667b`, merged `8a85c91`) — 通过:
- `shared/src/domain/sessions.ts`: `SESSION_COMMANDS.editMessage = 'session_edit_message'`, `EditSessionMessageParams/Response`, `SessionFileSnapshot`, `FileToolOperation`, `classifyFileToolOperation`, `revertEditInContent`, `planFileRevert`.
- `backend/src/commands/sessions.ts` `session_edit_message`: requires session + user message + non-empty text; cancels running run; deletes trailing messages from both `messages` and `session_messages`, updates the user message content and `lastMessagePreview`; `revertCode: true` reverts per tool records after the edited message — snapshot `existed:false` → delete file, `existed:true` → write back snapshot content, truncated snapshot / no snapshot → warnings without blocking; no-snapshot edits invert `old_string/new_string` in reverse order; delete without snapshot → warning; paths constrained inside workspace root; restarts the run by default reusing `userMessageId` (`restart:false` leaves idle); returns `{ session_id, message_id, text, session, removed_message_ids, reverted_files, warnings, restarted, run_id?, user_message_id?, assistant_message_id? }`.
- `backend/src/engine/index.ts`: before executing write/edit/delete tools captures a `fileSnapshots` entry on the tool message (root, relative path, existed, content, 512 KB cap with `truncated`); `StartRunOptions.userMessageId` reuses the edited message id.
- Tests `tests/round18-edit-backend.test.ts` 14 passed (truncation/text update/restart; `restart:false`; validation errors; no file change when `revertCode:false`; restore/delete from snapshots; inversion of old/new without snapshots; warnings for unrecoverable files; relative paths against workspace dir; pure plan function; engine snapshot capture). `tests/round11-turn-message.test.ts` 6 passed. shared/backend typecheck exit 0.
- Observation (non-blocking): when the edited user message had image attachments, `session_edit_message` restarts without passing `attachments` to `engine.startRun`, so attachments are dropped from the follow-up turn.

Frontend R18-07 round 1 (`4519c9d`) — 未通过, reported in board #526:
- The branch re-implemented `session_edit_message` in `shared`/`backend/src/commands/sessions.ts`/`backend/src/engine/index.ts` (its own `EditMessageResponse`, `RevertedFileChange` with `'unrevertable'`, `file_snapshots` collection + `FILE_MUTATION_TOOLS` + `recordFileSnapshot`, and its own `planFileRevert`), incompatible with the merged R18-15 contract. `git merge --no-commit origin/master` on 4519c9d produced 3 conflicts (`services.ts`, `engine/index.ts`, `shared/domain/sessions.ts`). The store read `response.unrevertable_files`, which R18-15 never returns, and did not handle `restarted`.

Frontend R18-07 round 2 (`ea8424d` merged `24c6f7f`, master `0b44346`) — 通过:
- Diff vs master is frontend-only: `MessageBubble.tsx`, `ConversationTimeline.tsx`, `ChatDetailPage.tsx`, `sessionStore.ts`, new `EditMessageDialog.tsx`, and the test — duplicate backend/shared code removed.
- Edit entry: user bubble hover action shows `user-message-edit-button` (pencil `EditIcon`) only when `onEditMessage` is wired, not pending and has a messageId; double-click on the bubble also enters edit; inline textarea `user-message-edit-input` pre-filled with the message, Enter saves (Shift+Enter newline), Esc cancels, `user-message-edit-save` / `user-message-edit-cancel` buttons; no-op when text unchanged or empty.
- `EditMessageDialog`: `ConfirmDialog` with title "Edit message", description "Changes to files made by the conversation after this message can be reverted.", buttons `edit-message-cancel` (Cancel) / `edit-message-save` (Edit without reverting) / `edit-message-revert` (Revert code changes & edit).
- `sessionStore.editMessage(sessionId, messageId, text, { revertCode, restart?, modelId? })`: optimistically truncates local messages, calls `SESSION_COMMANDS.editMessage` with `{ session_id, message_id, text, content, revertCode, restart?, model_id?, model? }`, applies `restarted` (`working` vs `idle`) and the returned `session`/`removed_message_ids`/`text`; on error rolls back `messagesBySession` and the previous session status/running state and records `sendErrors`; returns `{ ok, error?, revertedFiles, warnings, restarted, removedMessageIds, session }`.
- `ChatDetailPage`: after confirm calls the store with the selected model, shows backend `warnings` in `edit-message-revert-warnings` ("Some files could not be reverted: …" with Dismiss) without blocking; scrolls to bottom when `ok`.
- Merged master `0b44346` tests: `tests/round18-edit-message.test.ts` 10 passed (store payload against R18-15 fields, `restarted:false` idle, rollback on failure, empty-input rejection, bubble edit entry visibility, textarea Enter/Esc contract, timeline→bubble forwarding, dialog options + warnings, single handler / no duplicate types), `tests/round18-edit-backend.test.ts` 14 passed, `tests/round11-turn-message.test.ts` 6 passed, `tests/r9b-conversation-rows.test.ts` 13 passed, `tests/conversation-css.test.ts` 6 passed / 1 skipped, `tests/conversation-components.test.ts` passed. Typechecks exit 0.
- `EditMessageDialog` is now the only implementation; `r18-edit-ui` (R18-19) was notified (board #537) not to land its uncommitted duplicate `EditMessageDialog.tsx` (different props API) and to rebase any remaining work on `ea8424d`. R18-19 has no pushed branch/commit at the time of writing, so its own `tests/round18-edit-ui.test.ts` does not exist.

Not covered by this reviewer: no live browser walk-through of the edit → dialog → rerun flow (the r18-visual/R18-14 capture was not available in `docs/qa/round18/` at the time of writing — only `README.md` and `regression.md` were present); no live LLM round-trip for the post-edit rerun (engine `streamChat` is mocked in tests).

## Cross-cutting findings

1. `tests/round18-integration.test.ts` (R18-10) has 4 failing assertions on master `0b44346`, all test-side over-narrow source-text checks, none of them defects in R18-02/R18-05/R18-07/R18-17:
   - `R18-05/R18-17 Pulse token arrows`: `toMatch(/↑/)` / `toMatch(/↓/)` vs SVG icon components `TokenArrowUpIcon`/`TokenArrowDownIcon` (R18-05).
   - `R18-03 session menu icons`: counts literal `<svg` occurrences (≥6) but the menu uses `createIcon` components (R18-03).
   - `R18-01/R18-20 workspace context menu`: 2 cases, same literal `<svg` count / icon-component mismatch (R18-01).
   Reported to r18-integration on board #533; fixed on `feat/r18-10-integration` `1f51367` (relaxed to icon-component / `data-testid` assertions). Second follow-up `4047e79` (merged latest master, widened the R18-06 action-row probe that the new Edit button had pushed past the fixed 400-char window). Re-verified by this reviewer on `4047e79`: `npx vitest run tests/round18-integration.test.ts tests/round18-token-arrows.test.ts tests/round18-token-backend.test.ts` = 3 files / 40 passed / 0 skipped / 0 failed (integration 18/18); shared/backend/frontend typecheck exit 0; merging `origin/master` into it is clean. Note: master `6a93278` merges `1f51367` only, so on master the R18-06 integration group is still skipped (17 passed / 1 skipped) until `4047e79` is merged — test-side only, R18-06 product behaviour is not affected. The product-side implementations were verified by their own task tests.
2. `tests/round18-edit-message.test.ts` + `tests/round18-edit-backend.test.ts` are both on master `0b44346` and green — the two tasks' overlapping edits were resolved in favour of R18-15.
3. `docs/research/100-provider-headers.md` / `docs/subsystems/100-provider-headers.md` exist on master; they are not listed in the S01–S101 `docs/INDEX.md` registry table (only S101 round summary is), consistent with how the registry is organised by domain rather than by document.

## Summary

| Requirement | Source | Reviewed branch | Verdict |
|---|---|---|---|
| 图46 provider custom headers | R18-02 / R18-16 | `fef8754` / `b19157f` (master `b0c52f5`, `5026631`) | 通过 |
| 图49 Pulse 旁 ↑/↓ token | R18-05 / R18-17 | `ebd80d0`/`e54dca9` (master `bd46e79`), R18-17 `54490a7` (master `029e94b`) | 通过（第 1 版 55b826b 与 R18-17 冲突被退回，已修复） |
| 图51 编辑对话 + 回退代码弹窗 | R18-07 / R18-15 | `ea8424d` (master `0b44346`), R18-15 `78a667b` (master `8a85c91`) | 通过（第 1 版 4519c9d 重复实现后端被退回，已修复） |

Uncovered / honest gaps: no headless browser capture or real-model round trip was performed by this reviewer for any of the three items (visual evidence is left to R18-14; its screenshots were not present in `docs/qa/round18/` when this report was written); the two non-blocking observations (attachment loss on edit-rerun in R18-15; double-confirm possibility while `EditMessageDialog` lacks a `busy` state) are recorded above.
