# Subsystem 63 — Full Audit (Original Bundle JS/CSS/HTML vs Rebuilt UI)

Owner: w6-full-audit (R6-15)
Scope: `docs/research/63-full-audit.md`, `docs/subsystems/63-full-audit.md`.
No source code under `frontend/`, `backend/`, `shared/` is owned or modified by this subsystem.

## Purpose

Satisfy the user's request to account for every code-type file in the original reverse-engineered bundle
(`github-app-no-soure/files/github-exe-extracted/`): inventory all 1567 JS chunks, 22 CSS files and the root
`index.html` / `first-paint-theme.*`, state honestly how many were read in depth, map each core original chunk to the
rebuilt module, and produce a concrete gap list — including the six items from user screenshots #13 / #14 / #15
(redundant tool-card JSON, SSE, sidebar workspace grouping, new session in a chosen workspace, switching mode inside a
conversation, where context usage is shown).

## Artifacts

| Path | Content |
|---|---|
| `docs/research/63-full-audit.md` | File inventory and classification counts, read-depth accounting, per-chunk findings (strings, commands, routes, classes), original → rebuilt mapping table, restored-vs-original comparison table, prioritized gap list G1–G17, screenshot #13/#14/#15 breakdown, SSE finding |
| `docs/subsystems/63-full-audit.md` | This registry entry |

## Key conclusions (baseline `6bffc2f`)

- Original code-type files: 1567 `assets/*.js` (60.0 MB), 22 `assets/*.css` (1.2 MB), root `index.html`,
  `first-paint-theme.js/.css`, `blank.html`; no HTML under `assets/`.
- 1175 JS chunks are app code; 235 Shiki grammars, 65 Shiki themes, 57 hyphenation dictionaries, 11 workers, 23 vendor
  chunks and 1 wasm glue were classified only, not read.
- Many small chunks (e.g. `sidebarStore`, `permissionModeStore`, `chatFacts`, `conversationIngest`,
  `ChatSessionSlot`, `themeAppearanceChange`) are re-export shells of `useWebSocketTransport-B_zITPWP.js`; that 3.9 MB
  chunk was only targeted-read, not read line by line.
- SSE is **not** in the original bundle: `EventSource` / `text/event-stream` / `Last-Event-ID` have zero hits; the
  original transport is WebSocket. SSE is a user-requested addition (R6-05/R6-06).
- Original `Get started` is an onboarding checklist section inside `HomeView-ChwOEFyF.js`, not a standalone route;
  the rebuilt `/get-started` page is an intentional extra (T04).
- Original mode vocabulary: session modes `interactive` / `plan` / `autopilot` (plus slash-command modes) with
  command `prompt-composer.mode.set`; permission modes `manual` (`Always ask`), `assisted` (`Assisted`), `allow-all`
  (`Approve all`). Context UI lives in the composer footer: `Context`, `Context usage breakdown`, `Tokens`,
  `Compact conversation` (`session.compact`), `/context` → `session.context.show`.
- CSS: all 22 original sheets are preserved verbatim under `frontend/src/styles/original/` (renamed, with mapping in
  `frontend/src/styles/original/README.md` and `docs/CSS-REWRITE.md`); `index.html` startup shell and first-paint
  theme match the original.

## Gap list ownership pointers

| Gap | Module | Round-6 task |
|---|---|---|
| G1 tool cards render raw JSON / `Show input` | `frontend/src/features/conversation/*Tool*.tsx`, `ToolCallRow.tsx`, `ToolCardShell.tsx` | R6-01..R6-04 |
| G2 sidebar sessions not grouped by workspace | `frontend/src/shell/Sidebar*.tsx`, `features/chats/sessionPresentation.ts`, `stores/{sessionStore,workspaceStore}.ts` | R6-07 / R6-08 |
| G3 no new-session-in-workspace from composer | `frontend/src/features/composer/MessageComposer.tsx`, `features/workspacePicker/*` | R6-09 / R6-20 |
| G4 mode switch not persisted in conversation | `frontend/src/features/composer/*`, `pages/ChatDetailPage.tsx` | R6-10 |
| G5 no context usage UI / commands | `frontend/src/features/conversation/UsageSummary.tsx`, `features/composer/*`, `backend/src/commands/*`, `shared/src/domain/*` | R6-11 / R6-12 / R6-13 |
| G6 SSE missing | `backend/src/server.ts`, `frontend/src/protocol/client.ts` | R6-05 / R6-06 |
| G7 sidebar `home` label `New` vs original `Home` | `frontend/src/router/navConfig.ts` | follow-up |
| G8–G17 (see research §6) | various | follow-up / R6-13 / R6-14 |

## Verification

- Both files exist and are registered by `tools/audit-coverage.mjs` as domain S63 (R6-19).
- All repository paths referenced in `docs/research/63-full-audit.md` were checked to exist in this worktree at
  commit time; original bundle paths refer to the read-only extraction directory.
- No code, test or asset files were changed by this subsystem; `git diff --stat` for this task lists only the two
  documents.
