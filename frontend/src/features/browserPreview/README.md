# browserPreview

Browser preview panel reconstructed from `BrowserPanel-*`, `browserPreview-*`, `BrowserTabIcon-*`,
`browserPreviewPage-*` and `browserPreviewCleanup-*` source chunks.

## Public API

- `BrowserPanel({ initialUrl?, embedded?, className? })` — tab strip, address bar, back/forward/reload,
  history dropdown, zoom options, share toggle and a sandboxed iframe viewport with a local preview card
  fallback when the page refuses framing or does not respond within 2.5 s.
- `useBrowserController({ initialUrl? })` — tab state and backend synchronization for `browser.*` RPCs. When the
  transport is offline the controller falls back to the shared pure tab model, so the panel is demonstrable
  without a backend.
- Building blocks: `BrowserTabStrip`, `BrowserAddressBar`, `BrowserHistoryMenu`, `BrowserOptionsMenu`,
  `BrowserPreviewViewport`.

## Backend contract

Uses `browser.listTabs`, `browser.openTab`, `browser.closeTab`, `browser.navigate` (optional `historyIndex`) and
`browser.history` from `backend/src/commands/browser.ts`. URL validation (`http`/`https` only, scheme inference,
`localhost` defaults to `http`) lives in `shared/src/domain/browser.ts`.

## Styling

`browserPreview.css` uses the shared design tokens; class names are prefixed with `browser-preview-`.
