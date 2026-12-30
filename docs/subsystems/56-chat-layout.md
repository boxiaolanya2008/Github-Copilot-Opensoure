# Subsystem 56 — Chat Detail Layout (Composer Overlay & Bottom Inset)

Owner: w5-chat-layout (R5-09), w5-fix-chat-scroll (R5-23), w6-chat-layout (R6-14)
Scope: `frontend/src/pages/ChatDetailPage.tsx`, `frontend/src/features/conversation/ConversationTimeline.tsx`, `docs/research/56-chat-layout.md`, `docs/subsystems/56-chat-layout.md`.

## Purpose

Keep the conversation transcript fully scrollable above the floating composer on `/chats/:id`, matching the original
bundle layout: the composer is an absolute overlay and the transcript reserves its measured height plus 64px at the
bottom so the last message and tool card are never covered.

## Owned files and contracts

| File | Role |
|---|---|
| `frontend/src/pages/ChatDetailPage.tsx` | Measures `[data-testid="conversation-composer-area"]` with `ResizeObserver`; sets `conversation-bottom-spacer` height and `conversation-body` `scrollPaddingBottom` to `composerHeight + 64`; `MutationObserver` + `ResizeObserver` on the transcript wrapper keep it pinned to bottom while following when content height changes (e.g. expanding a tool card), with `overflow-anchor: none`; re-pins to bottom when the composer height changes while at bottom; positions the scroll-to-bottom button centered above the composer (`bottom = composerHeight + 16`); since R6-14 measures `[data-testid="conversation-header-actions"]` with `ResizeObserver` and pads the header right by that width so the title truncates before the anchored actions, uses the original `--conversation-surface` scroll background and composer status-area classes (`@container`, scrollbar-inset right padding) |
| `frontend/src/features/conversation/ConversationTimeline.tsx` | Transcript rows wrapped per row in `pr-6 pl-5 [data-conversation-row-layout]` inside `flex flex-col gap-2 [data-conversation-recent-activity]` (original grid column max 45.25rem centered); tool-list container cancels the fixed trailing 8px margin of the last tool item (`-mb-2`) so inter-row spacing matches the original; unchanged props/behavior (`ConversationTimelineProps` preserved) |

Original reference: `Conversation-DTjFx5aJ.js` (`yg`, `bottom/spacer` `M+64`, `scrollPaddingBottom: M+64`, scroll button
`bottom-4 left-1/2`, per-row `pr-6 pl-5 [data-conversation-row-layout]`, tool item `marginBottom` 8/0),
`useConversationTaskOpener-Bff7rtj7.js` (`$de` composer overlay, `conversation-status-area ... @container`),
`chatTitleStyles-Cwhb2dch.js` / `useChatSessionTitleMenu-C8P4-H4-.js` (header title + measured
`--chat-header-actions-width` padding). Details in `docs/research/56-chat-layout.md` §1–7.

## Behavior

- Bottom spacer and scroll padding track the actual composer height (multi-line input, provider notice, send error, status row).
- Scroll-to-bottom button sits horizontally centered just above the composer, not in the bottom-right corner.
- The composer input keeps its opaque `bg-default` surface above content; the overlay wrapper stays transparent as in the original.
- When `composerHeight`, `messages`, or transcript content height/DOM changes and the viewport is at bottom, the transcript re-pins to the bottom.
- Expanding a tool card while at bottom auto-scrolls so the expanded card stays above the composer; while scrolled up, expansion does not force scroll, and the dynamic spacer still lets the full card scroll above the composer.
- Transcript content column is max 45.25rem (724px) and horizontally centered; every row carries its own `pr-6 pl-5 [data-conversation-row-layout]` wrapper as in the original.
- Header title truncates before the absolutely positioned action buttons (title container gets the measured actions width as right padding).
- Composer status area is max 800px centered, an `@container`, and reserves the original scrollbar-inset right padding.

## Verification

- `npx tsc --noEmit -p frontend/tsconfig.json` (0 errors).
- `npx vitest run tests/conversation-components.test.ts tests/conversation-css.test.ts` (21 passed, 2 skipped at R6-14).
- R5-23 QA re-run (`docs/qa/round5/capture-round5.mjs`): expanded `Create index.html` at bottom has 0px overlap with the composer area (previously 127px), `scrollTop` auto-follows; scrolled-up expansion does not jump. Details in `docs/research/56-chat-layout.md` §5–6.
- R6-14 details and original-bundle evidence in `docs/research/56-chat-layout.md` §7.
