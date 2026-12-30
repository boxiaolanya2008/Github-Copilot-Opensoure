# Round 13 Review (R13-06)

Reviewer: r13-review. Scope: visual + behavioural verification of R13-01..R13-05 against the user's round-13 requirements (图35–38, r12-review #350, R13-05 image passthrough).

## How this was verified

- Source review of the worker branches `feat/r13-01-status-menu` (636ece6), `feat/r13-02-mode-menu` (39f2037), `feat/r13-03-composer-at` (a585ba9), `feat/r13-04-library-workspace` (867d0bd), `feat/r13-05-image-original` (35de9bf).
- Live capture: `node docs/qa/round13/capture-round13.mjs --repo D:/31702/_r13_verify --out docs/qa/round13` against the merged tree at `bc95461` (master after PR #507/#504/#505/#511/#509 + R14-01 #513 + R15-02 #515 merged), headless Edge 1600x1000, fake model catalog on :7954, backend :7948, vite :5480. Results in `report.json`, screenshots in `screens/`.
- Tests: `npx vitest run` on the merged tree; `npx tsc --noEmit -p frontend/tsconfig.json`, `npm run typecheck -w backend`, `npm run typecheck -w shared`.

## Item results

### 1. 图35 — status-bar level-1 menu (Model / Effort / Context) compact — 通过

- `conversation-status-model-menu` rect `(908.8,844)-(1188.8,958)`: width **280px** (was 430px), height 114px, border-radius 12px, gap to status bar top **6px** (within the 4–8px anchor rule).
- Rows `conversation-status-menu-model|effort|context`: each **32px** high (was 72px), font-size 13px / line-height 18px, border-radius 6px, padding 6px 8px.
- Submenus (Model / Effort / Context) 280px wide, rows same compact dp; no dead CSS classes (`conversation-css.test.ts` passes).

### 2. 图36 — model / mode buttons lose background and border — 通过

- `conversation-status-model-button` rect `(1062.8,966)-(1188.8,990)` and `conversation-status-mode` `(1196.8,966)-(1280,990)`:
  `backgroundColor: rgba(0,0,0,0)`, `backgroundImage: none`, `borderTopWidth: 0px`, `boxShadow: none`; class is the ghost variant (`hover:bg-control-transparent-hover`), no `bg-default`/`border-muted`.
- Both remain focusable buttons with `aria-haspopup="menu"`; ▾ chevron and focus-visible ring preserved in source. Context ring unchanged (`status-context-ring` 28x28 at `(1288,964)-(1316,992)`).

### 3. 图37 — Mode menu shrunk — 通过

- R13-02 branch head (39f2037): `MODE_MENU_WIDTH=320`, `MODE_MENU_RADIUS=12`, `MODE_MENU_PANEL_PADDING_X=10`, `MODE_MENU_TITLE_HEIGHT=28`, `MODE_MENU_ITEM_MIN_HEIGHT=58`, `MODE_MENU_FOOTER_HEIGHT=42` (was 430/16/36/74/52).
- Merged master at capture (`bc95461`, includes R15-02 #515 continuing the shrink): `conversation-status-mode-menu` rect `(1009.6,733)-(1280,958)` **270.4 x 225**, border-radius 12px, gap to status bar 6px; three `role="menuitemradio"` options each **48px** high; footer `mode-tool-permissions` present (36px).
- Content intact: `Mode`, Interactive / Plan / Autopilot with descriptions, ✓/`aria-checked`, `Tool permissions` + `Approve all ›`. Selecting Plan persisted and restored Interactive; menu closed after selection (`modeSelect.ok=true`).

### 4. r12-review #350 must-fix — level-1 menu no longer jumps when a submenu opens — 通过

- Hovering each of Model / Effort / Context opens its submenu (`conversation-status-model-submenu`, `conversation-status-effort-submenu`, `conversation-status-context-submenu`) while `conversation-status-model-menu` stays at exactly `(908.8,844)-(1188.8,958)` (`topDeltaFromMain=0`, `mainBottomGapToStatusBar=6` for all three; was 132px / 35px in r12).
- Submenu is `absolute top-0 right-full` on the left of the level-1 panel with 4px gap; hovering into the submenu keeps it open (`submenuStillOpenAfterMoveInto=true` for all three); Esc closes the menu (`escapeCloses=true`).
- Source: `MENU_CONTAINER_CLASS='absolute bottom-full right-0 z-overlay mb-2'`, `MENU_ANCHOR_CLASS='relative'`, `SUBMENU_POSITION_CLASS='absolute top-0 right-full z-overlay mr-1'` — the container no longer stretches to the submenu height.

### 5. 图38 — preset `@` button removed — 通过

- `composer-mention-button` is absent in both chat (`composerAtButton.mentionButtonPresent=false`) and home (`homeAtButton.mentionButtonPresent=false`); box-start only holds the `+ Add context & more` button.
- Source: `toggleLibraryMenu`, `libraryOpen`/`libraryQuery`, `replaceQueryTokenAtCaret` removed from `MessageComposer.tsx`; manual `@` still opens Library with query filtering and `@path ` insertion (covered by `round13-composer-at.test.ts`).
- Leftover: `MENTION_FILE_BUTTON_LABEL` constant remains in `composerStrings.ts` (not in R13-03's files_owned; unused). Non-blocking.

### 6. 图38 — Library "Workspace not found." / list all files of current workspace — 通过

- In chat deep-link, home, and a stale session (`workspaceId: ws_deleted` + valid `workspacePath`): typing `@` opens Library with **9 options** for the seeded workspace — `src`, `src/app.ts`, `src/components`, `src/components/Button.tsx`, `docs`, `docs/guides`, `docs/guides/setup.md`, `package.json`, `README.md`; `workspaceNotFound=false` in all three cases (screens: `chat-library.png`, `home-library.png`, `stale-chat-library.png`).
- Source: backend `findWorkspaceByReference` / `requireFilesRecord` resolves `list_files` by id, path, displayPath, name or repo name; `workspaceStore.resolveMentionWorkspaceId` skips stale ids and falls back to active/recent; `useMentionItems` waits for `loadWorkspaces()` and shows `Workspace not found.` only when nothing resolves, with reload/retry in `LibraryMenu`.
- Known follow-up (stated by r13-library-workspace, not in its files_owned): `NewSessionPage` does not pass the current `WorkspacePicker` value as `workspaceId` to `MessageComposer`; resolution relies on store/active/recent fallback. Followed up by R15-03 (`feat/r15-03-newsession-workspace`, merged via PR #517); not re-verified in this capture.

### 7. R13-05 — image attachments sent to the model with original base64/mime — 通过（源码+单测；在线模型端到端未实测）

- Source chain: `attachments.ts` reads the `File` via `FileReader.readAsDataURL` with no resize/re-encode → `ChatDetailPage` maps `{type,name,path,mime_type,data_url,size}` unchanged → `sessionStore.sendMessage` → backend `sessions.ts` persists attachments → `engine/index.ts buildTurnMessages` uses `collectModelAttachments` for history replay → `llmClient.ts` / `llm/client.ts`.
- Request bodies: OpenAI-compatible content is `[{type:'text',text}, ...{type:'image_url',image_url:{url: image.dataUrl}}]`; Anthropic uses `{type:'image',source:{type:'base64',media_type: imageMimeType(image), data: imageBase64Data(image)}}`; non-image attachments fall back to text; requests without images are unchanged.
- `tests/round13-image-original.test.ts` 13 passed (original bytes/mime passthrough, both providers' request bodies, history replay with images, non-image fallback).
- Gaps (recorded, not product defects in the round-13 requirement):
  - Home surface: `HomeView.handleSubmit(value)` ignores attachments, so images attached on the home screen are not sent.
  - `MessageComposer` `canSend` requires non-empty text (`value.trim().length > 0`), so an image-only message cannot be sent.
  - No live-provider end-to-end request capture; verification uses mocked fetch/unit tests. Dark theme, narrow viewport, the 150ms hover-close delay timing, submenu keyboard navigation, truncated large repos, and R13-04's retry button click are not covered by the capture script.

## Test status on merged master

On `bc95461` (capture base) `npx vitest run` gave 97 files — 1277 passed, 4 failed, 19 skipped. All 4 failures were stale source-text assertions after the R13-03/R13-04 merge, reported in board #388:

| Test | Cause | Resolution |
| --- | --- | --- |
| `tests/round13-composer-at.test.ts:88` | asserted `workspaceId: workspaceId ?? undefined`; R13-04 changed `MessageComposer.tsx:365-368` to `workspaceId: activeWorkspaceId ?? undefined` | fixed by r13-composer-at e8e2375 / PR #520, synced on master 08e703a |
| `tests/round10-composer-at.test.ts:69` | same assertion | same fix |
| `tests/r9b-integration.test.ts:259` | asserted an `@` button exists in `MessageComposer.tsx`; R13-03 removed it | same fix (asserts no preset button, manual `@` trigger kept, microphone kept) |
| `tests/round12-mode-menu.test.ts` | asserted R13-02 values (`MODE_MENU_WIDTH=320` etc.); R15-02 changed them | fixed on master 5415126 (r15-mode-menu) |

Re-verified on master `08e703a` (includes PR #520 and R15-01/R15-03): `npx vitest run` = **98 files, 1285 passed, 19 skipped, 0 failed**.

Typecheck: `frontend` (`tsc --noEmit`), `backend`, `shared` all pass.

Capture notes: no console errors (`consoleErrors.statusBar+library=[]`), `notes=[]`.

## Screenshots

`screens/status-bar.png`, `mode-menu.png`, `model-menu.png`, `model-menu-hover-model.png`, `model-menu-hover-effort.png`, `model-menu-hover-context.png`, `context-popover.png`, `chat-library.png`, `home-library.png`, `stale-chat-library.png`.
