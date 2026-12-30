# Subsystem 56 — Chat Detail Layout (Composer Overlay & Bottom Inset)

Owner: w5-chat-layout (R5-09), w5-fix-chat-scroll (R5-23)
Scope: `frontend/src/pages/ChatDetailPage.tsx`, `frontend/src/features/conversation/ConversationTimeline.tsx`, `docs/research/56-chat-layout.md`, `docs/subsystems/56-chat-layout.md`.

## Purpose

Keep the conversation transcript fully scrollable above the floating composer on `/chats/:id`, matching the original
bundle layout: the composer is an absolute overlay and the transcript reserves its measured height plus 64px at the
bottom so the last message and tool card are never covered.

## Owned files and contracts

| File | Role |
|---|---|
| `frontend/src/pages/ChatDetailPage.tsx` | Measures `[data-testid="conversation-composer-area"]` with `ResizeObserver`; sets `conversation-bottom-spacer` height and `conversation-body` `scrollPaddingBottom` to `composerHeight + 64`; `MutationObserver` + `ResizeObserver` on the transcript wrapper keep it pinned to bottom while following when content height changes (e.g. expanding a tool card), with `overflow-anchor: none`; re-pins to bottom when the composer height changes while at bottom; positions the scroll-to-bottom button centered above the composer (`bottom = composerHeight + 16`) |
| `frontend/src/features/conversation/ConversationTimeline.tsx` | Transcript rows; unchanged props/behavior (`ConversationTimelineProps` preserved) |

Original reference: `Conversation-DTjFx5aJ.js` (`yg`, `bottom/spacer` `M+64`, `scrollPaddingBottom: M+64`, scroll button
`bottom-4 left-1/2`), `useConversationTaskOpener-Bff7rtj7.js` (`$de` composer overlay). Details in
`docs/research/56-chat-layout.md`.

## Behavior

- Bottom spacer and scroll padding track the actual composer height (multi-line input, provider notice, send error, status row).
- Scroll-to-bottom button sits horizontally centered just above the composer, not in the bottom-right corner.
- The composer input keeps its opaque `bg-default` surface above content; the overlay wrapper stays transparent as in the original.
- When `composerHeight`, `messages`, or transcript content height/DOM changes and the viewport is at bottom, the transcript re-pins to the bottom.
- Expanding a tool card while at bottom auto-scrolls so the expanded card stays above the composer; while scrolled up, expansion does not force scroll, and the dynamic spacer still lets the full card scroll above the composer.

## Verification

- `npx tsc --noEmit -p frontend/tsconfig.json` (0 errors).
- `npx vitest run tests/conversation-components.test.ts` (pre-existing `ConversationEmptyState` failures unrelated to this task).
- R5-23 QA re-run (`docs/qa/round5/capture-round5.mjs`): expanded `Create index.html` at bottom has 0px overlap with the composer area (previously 127px), `scrollTop` auto-follows; scrolled-up expansion does not jump. Details in `docs/research/56-chat-layout.md` §5–6.
