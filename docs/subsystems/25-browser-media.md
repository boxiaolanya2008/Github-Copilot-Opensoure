# S25 — Browser preview & media (slice 25)

Registry note: suggested `docs/INDEX.md` row — `| S23 | Browser preview & media | implemented | [subsystems/25-browser-media.md](subsystems/25-browser-media.md) |`.

## Scope

| Layer | Path |
|---|---|
| Shared contract & model | `shared/src/domain/browser.ts` |
| Backend commands | `backend/src/commands/browser.ts` |
| Browser preview UI | `frontend/src/features/browserPreview/**` |
| Media UI | `frontend/src/features/media/**` |
| Research notes | `docs/research/25-browser-media.md` |

## Shared contract

`shared/src/domain/browser.ts` defines:

- URL rules: `normalizeBrowserUrl` (trims, infers `https://` for remote hosts and `http://` for local dev hosts
  such as `localhost`, `127.x`, `.localhost`, `[::1]`, accepts `//host/path`, rejects any scheme other than
  `http`/`https`), `isAllowedBrowserUrl`, `browserHostLabel`, `isSecureBrowserUrl`, `isLocalDevHost`.
- Tab model: `BrowserTab` (`id`, `url`, `title`, `faviconUrl`, `isLoading`, `history`, `historyIndex`,
  `createdAt`, `updatedAt`), `BrowserHistoryEntry` (`id`, `url`, `title`, `visitedAt`).
- Pure model functions shared by backend and frontend fallback: `createBrowserTab`, `navigateBrowserTab`
  (appends entry, reuses an existing matching entry, or jumps to an explicit `historyIndex`),
  `stepBrowserTabHistory`, `browserTabCanGoBack`, `browserTabCanGoForward`, `browserTabDisplayTitle`,
  `clampBrowserZoom` (0.5–2.0, step 0.1).
- RPC constants: `BROWSER_RPC` and `BROWSER_EVENT_NAMES.tabsChanged`.
- Media contract: `MediaItem`, `MediaKind`, `ThumbnailSize` + `THUMBNAIL_DIMENSIONS` (`small` 24, `medium` 40,
  `large` 64), `MediaPreviewBackground` + label/order tables, `mediaKindFromSrc`.

## Backend commands

`registerCommands(registry, deps)` in `backend/src/commands/browser.ts` auto-loads via `backend/src/index.ts`.
State is an in-memory `Map<string, BrowserTab>` plus insertion order; no network access and no database.

| RPC method | Params | Result | Notes |
|---|---|---|---|
| `browser.listTabs` | — | `{ tabs }` | Insertion order |
| `browser.openTab` | `{ url, title? }` | `{ tab }` | Normalizes URL, rejects invalid with `BAD_REQUEST` (`Only http and https URLs can open here.`), title defaults to host label |
| `browser.closeTab` | `{ id }` | `{ id, closed, tabs }` | `NOT_FOUND` for unknown id |
| `browser.navigate` | `{ id, url, historyIndex? }` | `{ tab }` | With `historyIndex` jumps to that entry; otherwise validates `url` and uses `navigateBrowserTab` |
| `browser.history` | `{ id? }` | `{ id, entries, index }` | Without `id` picks the most recently updated tab; `{ id: null, entries: [], index: -1 }` when empty |
| `browser.saveScreenshot` | `{ id }` | `{ id, dataUrl, width, height, capturedAt }` | Optional method; returns a locally generated 1280×800 SVG snapshot `data:` URL |

Every mutating call broadcasts `browser.tabsChanged` with `{ tabs }` through the command context.

## Frontend — browser preview

`frontend/src/features/browserPreview/index.tsx` exports `BrowserPanel({ initialUrl?, embedded?, className? })`,
`useBrowserController`, and the building blocks.

- **Tabs**: `BrowserTabStrip` (hidden when `embedded`), favicon/glyph, close button, `+` new tab.
- **Address bar**: `BrowserAddressBar` with Back/Forward (`browserTabCanGoBack` / `browserTabCanGoForward`),
  Reload, scheme badge (`https`/`http`), URL input (`Enter a URL`), History toggle, Share toggle. Submit
  normalizes the URL; invalid input shows `Only http and https URLs can open here.` in the error bar.
- **History**: `BrowserHistoryMenu` lists the active tab's entries with current/forward styling; selecting an
  entry calls `browser.navigate` with `{ url, historyIndex }`.
- **Options**: `BrowserOptionsMenu` — Zoom in / Zoom out / Reset to 100%, `Page zoom: N%`, preview card toggle,
  `Open in browser` link.
- **Viewport**: `BrowserPreviewViewport` renders a sandboxed `<iframe>` for `http`/`https` tabs with CSS zoom.
  If the frame has not fired `load` within 2.5 s, or the user chooses the preview card, it shows a locally
  generated summary card (host initial, title, host, URL, secure badge, local-dev badge, `Open in browser`,
  `Try embedded preview`).
- **Controller**: `useBrowserController` calls `browser.*` RPCs; when the transport is offline or returns
  `NOT_FOUND` for a locally created tab it applies the shared pure model so the panel remains demonstrable.
- **Styling**: `browserPreview.css`, classes prefixed `browser-preview-`, colors/spacing from `styles/tokens.css`.

### Important behaviour

- `initialUrl` defaults to `https://github.com`; the initial tab is opened via the backend when it is online,
  otherwise locally.
- Active tab's `isLoading` is cleared by the viewport's `load` event.
- Reload bumps a per-tab nonce that remounts the iframe.
- Share state is local to the panel (`Shared` / `Shared with agent`); no agent RPC is wired in this slice.

## Frontend — media

`frontend/src/features/media/index.tsx` exports:

- `VideoPlayer({ src, poster?, ...videoAttributes })` — imperative `src` attribute sync; on unmount the element
  is added to a `WeakSet` and detached after a microtask unless remounted first (pause, remove `src`, `load()`).
  `controls` defaults to `true`.
- `Thumbnail({ src, alt, size?, title?, fill?, iconFallback?, className? })` — sized box, lazy image with
  fade-in, fallback glyph on missing/error source, `data-thumbnail-state="loading|ready|fallback"`.
- `ImagePreview({ src, alt, title?, className? })` — stage with zoom 25%–400% (step 25%, reset), background
  cycling `auto → light → dark → checkerboard`, error state (`This image could not be previewed.` + Reload),
  caption with `Open original` link.
- `MediaGrid({ items, columns?, selectedId?, emptyLabel?, className?, onSelect? })` — responsive grid of
  `MediaItem`; videos show poster or metadata frame with play badge, images reuse `Thumbnail`.
- **Styling**: `media.css`, classes prefixed `media-`, round overlay controls follow the source's 80 ms
  ease-out and respect `prefers-reduced-motion`.

## Verification

Commands run for this slice:

```bash
npx tsc -p shared/tsconfig.json --noEmit
npx tsc -p backend/tsconfig.json --noEmit   # filtered to commands/browser.ts: no errors
npx tsc -p frontend/tsconfig.json --noEmit  # filtered to features/browserPreview, features/media, domain/browser: no errors
```

A smoke script exercised `registerCommands` with a mock registry/context: URL normalization and rejection,
open → navigate → history-index jump → history → screenshot → close → `NOT_FOUND`. Results matched the table
above. Unrelated type errors from other slices (`flags.ts`, `workflows.ts`, `github/index.ts`) were left alone.

## Known limits

- No native Tauri webview: iframe embedding depends on the target site's `X-Frame-Options` / CSP; the preview
  card is the fallback. Native-only features (design inspector / Pick & Polish, region screenshot capture,
  native find bar, file-link handling from pages, proxied GitHub attachments) are not reconstructed.
- Backend state is in-memory only (tabs and history reset on restart) as agreed in the task contract.
- `browser.saveScreenshot` returns a synthetic SVG snapshot rather than a real page capture.
- Media proxying (`useProxiedImageSrc`) and Tauri image handles (`image-au0IH9JF`) are intentionally omitted;
  components accept direct URLs or data URLs.
