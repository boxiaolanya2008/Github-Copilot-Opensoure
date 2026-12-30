# Round 9 global regression — baseline run on master

Task: R9-D-02. Branch: `feat/r9d-02-regression`. Verified commit: `70296d9` (`docs: record round-8 merged PRs and regenerate coverage index`, current `master` tip at run time). Date: 2026-12-30.

Round-9 feature branches (`feat/r9a-*`, `feat/r9b-*`, `feat/r9c-*`, `feat/r9d-01-provider`) had not been committed/merged into `master` when this run was taken, so all results below describe the pre-round-9 master state. The worktree had no `node_modules`; `npm ci --no-audit --no-fund` was run first (132 packages installed, exit 0).

## Command results

| Command | Result | Notes |
|---|---|---|
| `npm run typecheck` | PASS (exit 0) | shared, backend, frontend all clean |
| `npm run build` | PASS (exit 0) | vite build 5.34s; warnings only: `workspacePicker/api.ts` dynamically and statically imported, `index-*.js` chunk > 500 kB |
| `npx vitest run` (key suites) | PASS (exit 0) | 15 files, 196 passed, 18 skipped (214 total), 4.28s |
| `node tools/css-verify.mjs` | PASS (exit 0) | 23/23 original CSS identical, 0 different |
| `node tools/audit-coverage.mjs` (read-only) | PASS (exit 0) | entries=1854 assigned=1852 metadata=2 unclassified=0, hashChunks=56 unresolved=0; `--write-index` was NOT run because it rewrites `docs/INDEX.md` and docs are owned by r9a-11/i18n workers |
| `npx vitest run tests/r9d-regression.test.ts` | PASS | new contract inventory guard (see below) |

Key vitest suites executed:

- `tests/conversation-components.test.ts` (17 tests, 2 skipped)
- `tests/conversation-css.test.ts` (6 tests)
- `tests/conversation-tools.test.ts` (33 tests, 15 skipped)
- `tests/login-gate-flow.test.ts` (16 tests)
- `tests/github-oauth-flow.test.ts` (11 tests)
- `tests/auth-pages.test.ts` (11 tests, 1 skipped)
- `tests/tool-disclosure.test.ts` (12 tests)
- `tests/r8-conventions.test.ts` (7 tests)
- `tests/r8-sse-smooth.test.ts` (9 tests)
- `tests/r8-streaming-diff.test.ts` (16 tests)
- `tests/r8-tool-stream-ingest.test.ts` (14 tests)
- `tests/line-diff.test.ts` (19 tests)
- `tests/composer-menu.test.ts` (14 tests)
- `tests/composer-menu-v3.test.ts` (12 tests)
- `tests/slash-menu.test.ts` (17 tests)

`tests/r9*.test.ts` (other than this task's `tests/r9d-regression.test.ts`) did not exist on master at run time, so the `r9*.test.ts` portion of the requested glob matched nothing and is marked pending merge.

## Round-9 source contract inventory

Each contract is checked by `tests/r9d-regression.test.ts` (file existence + required exported identifiers / markup markers). A contract is **covered** when the file exists and all expected markers are found; otherwise it is **pending merge** and must stay listed in the table below (the test enforces this). When a round-9 branch merges, the marker check turns strict automatically; if a merged file lacks an expected marker the test fails so the gap is reported.

| Contract | File | Expected markers | Baseline status |
|---|---|---|---|
| C01-scroll-hook | `frontend/src/features/conversation/useConversationScroll.ts` | `computeConversationScrollState`, `canAutoFollow`, `useConversationScroll` | pending merge (R9-B-01) |
| C02-chat-detail-scroll | `frontend/src/pages/ChatDetailPage.tsx` | `useConversationScroll` | pending merge (R9-B-01) |
| C03-directory-tree | `frontend/src/features/conversation/DirectoryTree.tsx` | `buildDirectoryTree`, `DirectoryTree`, `directory-tree` | pending merge (R9-B-03) |
| C04-view-tool-directory | `frontend/src/features/conversation/ViewTool.tsx` | `DirectoryTree` | pending merge (R9-B-03) |
| C05-library-menu | `frontend/src/features/composer/LibraryMenu.tsx` | `LibraryMenu` | pending merge (R9-B-05) |
| C06-file-type-icons | `frontend/src/features/composer/fileTypeIcons.tsx` | `resolveFileTypeIcon` | pending merge (R9-B-05) |
| C07-mention-items | `frontend/src/features/composer/useMentionItems.ts` | `useMentionItems` | pending merge (R9-B-05) |
| C08-mentions-trigger | `frontend/src/features/composer/mentions.ts` | `findComposerTrigger`, `applyTriggerSelection` | covered |
| C09-auth-brand-shell | `frontend/src/features/auth/AuthBrandShell.tsx` | `AuthBrandShell`, `auth-shell` | pending merge (R9-A-04) |
| C10-auth-wave-backdrop | `frontend/src/features/auth/AuthWaveBackdrop.tsx` | `AuthWaveBackdrop` | pending merge (R9-A-04) |
| C11-octocat-mark | `frontend/src/features/auth/authBrandIcons.tsx` | `OctocatMark` | pending merge (R9-A-04) |
| C12-device-code-view | `frontend/src/features/auth/AccountDeviceCodeView.tsx` | `device-code-card` | pending merge (R9-A-04) |
| C13-model-catalog-dialog | `frontend/src/features/modelProviders/ModelCatalogDialog.tsx` | `ModelCatalogDialog`, `model-catalog-dialog` | pending merge (R9-A-07) |
| C14-catalog-selection | `frontend/src/features/modelProviders/catalogSelection.ts` | `filterCatalogModels`, `selectAllModels`, `applyCatalogSelection`, `toggleModelSelection` | pending merge (R9-A-07) |
| C15-status-bar-context | `frontend/src/features/conversation/ConversationStatusBar.tsx` | `status-context-ring`, `status-context-popover`, `conversation-status-model-button`, `conversation-status-model-menu` | pending merge (R9-A-09) |
| C16-status-bar-models | `frontend/src/features/composer/useComposerModels.ts` | `resolveModelOption`, `describeModelLabel` | pending merge (R9-A-09) |
| C17-titlebar-dblclick | `frontend/src/features/window/index.tsx` | `useCustomTitlebarDoubleClick`, `addEventListener('dblclick'`, `toggleCustomTitlebarMaximize` | covered (R9-C-02 final wiring) |
| C18-titlebar-dblclick-preload | `desktop/preload.cjs` | `toggleMaximize`, `copilot:window-toggle-maximize` | covered (R9-C-02 final wiring) |
| C18-titlebar-dblclick-main | `desktop/main.cjs` | `ipcMain.on('copilot:window-toggle-maximize'` | covered |
| C19-pr-tabs-structure | `frontend/src/features/pullRequests/PullRequestListView.tsx` | `role="tablist"`, `Search pull requests` | covered (layout overlap fix pending merge, R9-C-01) |
| C20-i18n-round9-copy | `frontend/src/i18n/catalog.ts` | `Library`, `Copy assistant message`, `Steer this session` | pending merge (R9-A-10) |

Summary on baseline master (70296d9): 4 covered, 16 pending merge. The titlebar `dblclick` → `copilot:window-toggle-maximize` wiring existed in `desktop/preload.cjs` on the baseline (R5-14); R9-C-02 later moved the `dblclick` listener to `frontend/src/features/window/index.tsx` (`useCustomTitlebarDoubleClick`) and kept only `toggleMaximize` in the preload bridge.

## Post-merge update (master 56667b5)

After the round-9 branches were merged into master, `tests/r9d-regression.test.ts` failed on the old C17 assertion (`desktop/preload.cjs` no longer binds `dblclick`). Updated the contract and the hard assertion to the R9-C-02 final wiring: `window.addEventListener('dblclick', ..., true)` + `useCustomTitlebarDoubleClick` in `frontend/src/features/window/index.tsx`, `window.toggleMaximize` → IPC `copilot:window-toggle-maximize` in `desktop/preload.cjs`, and `ipcMain.on('copilot:window-toggle-maximize')` in `desktop/main.cjs`. `npx vitest run tests/r9d-regression.test.ts` passes after the fix. The baseline results above are kept as-is; other round-9 test failures reported on master (r9b-i18n, r9b-integration) belong to their owners.

## Gaps / follow-ups

- Run this verification again after all round-9 branches (A/B/C/D) are merged into master. At that point `tests/r9*.test.ts` should exist and `node tools/audit-coverage.mjs --write-index` should be run by the docs owner (R9-A-11 / R9-D-03).
- `docs/PLAN.md` and `docs/SPEC.md` in the repository do not contain the round-9 plan/spec text (they stop at v3 T01–T30, 2026-12-29); the round-9 contracts used here were derived from the orchestrator task briefs on the shared board.
- No failing regression was observed on the baseline master state.
