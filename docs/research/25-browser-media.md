# Slice 25 research — Browser preview & media

Source root: `github-app-no-soure/files/github-exe-extracted/assets/` (read-only data). This report maps the
extracted chunks for the browser preview panel and media components to the reconstructed modules.

## Source inventory

| Chunk | Size | Role | Reconstructed in |
|---|---|---|---|
| `BrowserPanel-D_GV3D68.js` | 274 015 B | Full browser preview panel: toolbar, address bar, native webview host, design inspector ("Pick & Polish"), screenshot capture, PDF/image preview, find bar | `frontend/src/features/browserPreview/` (toolbar, tabs, history, viewport, options) |
| `browserPreview-B_Oc9nsP.js` | 136 689 B | Native preview bridge: create/close preview, navigate, history, reload, zoom, screenshot, page read, URL policy (`Only http, https, and file URLs can open here.`); mixed with unrelated PR/checks cache code | `shared/src/domain/browser.ts`, `backend/src/commands/browser.ts` |
| `browserPreview-C_-BVOxC.js` | 131 B | Re-export of `getBrowserIdFromPreviewLabel`, `syncBrowserPreviewAppZoom` | Zoom clipping in `shared/src/domain/browser.ts` (`clampBrowserZoom`) |
| `browserPreviewPage-C-49zHip.js` | 1 100 B | Page observation subscription per browser id; ignores stale revisions; snapshot `{browserId, revision, available, url, title, faviconUrl, faviconPng, error}` | Preview card data derived from the active `BrowserTab` (`BrowserPreviewViewport`) |
| `browserPreviewCleanup-Dg8FwCql.js` | 1 209 B | Cleans orphaned previews 250 ms / 1 s after boot and on `pagehide` / `beforeunload` when running on the `main` webview | Not needed: tabs live in backend memory and are not native webviews |
| `browserPreviewFileLinks-CliEq3Zr.js` | 12 950 B | Handles links clicked inside a preview page: only files under `<session-state>/<session>/files/` open; `.html` opens as tab, others as artifact; folder view + save-to-repo UI | Out of slice scope; noted in limits |
| `BrowserTabIcon-B6XaEyNK.js` | 769 B | Favicon: `data:image/png;base64,` or proxied favicon URL, `onError` falls back to caller icon, `size-4 rounded-[2px] object-contain`, `referrerPolicy=no-referrer` | `BrowserTabStrip` favicon slot (`browser-preview-tab-favicon`) |
| `Thumbnail-BrH5VqpY.js` | 40 006 B | File thumbnail pipeline: image/video variants, loading/fallback states, fit/scale, renderer registry, lazy loading, cache key | `frontend/src/features/media/Thumbnail.tsx` |
| `Video-BBnajs58.js` | 1 020 B | `<video>` wrapper: imperative `src` attribute sync; unmount pauses, removes `src` and calls `load()` after a microtask unless remounted | `frontend/src/features/media/VideoPlayer.tsx` |
| `imagePreviewButtonsClassName-BBMsMBvG.js` | 345 B | Class string for image preview overlay buttons: rounded-full, no shadow, 80 ms `cubic-bezier(0.16,1,0.3,1)`, reduced-motion off | `media-preview-control` rules in `media.css` |
| `useProxiedImageSrc-CZHddhH8.js` | 8 323 B | Proxies GitHub attachments/avatars and local files through backend (`resolve_user_attachment`), caches results, retries on `local_file`, exposes `{src, mediaType, localFilePath, loading, onError}` | Not needed offline; documented as limit |
| `image-au0IH9JF.js` | 613 B | Tauri `plugin:image` handle (`new`, `fromBytes`, `fromPath`, `rgba`, `size`) | Out of scope: native image handle, not web media |
| `nativeWebviewOcclusion-DneiV7h7.js` | 1 934 B | Detects overlays/menus covering a native webview and emits `copilot:native-webview-occlusion-change` | Not applicable: reconstruction uses HTML iframe |
| `webviewNetworkRouting-B5oT622r.js` | 659 B | `runtime_network_stack` feature flag → `{viaBackend, dotcom}` routing decision | Out of scope: no backend network proxy |
| `useBrowserPreviewLayoutSignal-DDCg_dZP.js` | 10 435 B | Reports preview rects/overlay/focus to the native layer via ResizeObserver + MutationObserver | Not applicable to HTML iframe; CSS layout only |
| `mediaBackgroundClassName-C_Eu_K0L.js` | 3 584 B | Media preview background map `{auto:'', light, dark, checkerboard}` plus text-selection range helpers | Background cycling in `ImagePreview` (`data-background`) |
| `browser-mSo3F_VA.js`, `browser-BoI1BzKi.js` | ~103 KB each | **Not browser preview code**: bundled `js-yaml` (`parse`, `stringify`, `YAMLMap`, `Document` …) | Ignored |

## Behaviour notes extracted from the source

### Browser panel

- Toolbar controls found in `BrowserPanel`: Back, Forward, Reload (`Reload preview page`), address input
  (`Enter a URL`), History, `Browser options` popover (Zoom in / Zoom out / Reset to 100%, preview color scheme,
  preview background, find in page, screenshot capture), `Share browser tab with agent` / `Unshare browser tab
  from agent` (`Shared`, `The agent can read and interact with this tab. Click to unshare.`), `Open in browser`.
- Empty/error states: `Browse the web`, `Enter a URL in the address bar.`, `This page needs a dev server`,
  `Couldn't capture selected region`, `Only http, https, and file URLs can open here.`,
  `Browser preview is only available in the desktop app.`
- Native-only features (design inspector / Pick & Polish layers, screenshot region capture, native find,
  file-link handling) depend on Tauri commands that do not exist in a web build; the reconstruction keeps the
  toolbar surface and implements screenshot capture as a locally generated SVG snapshot in the backend.

### Browser bridge (`browserPreview-*`)

- URL policy rejects everything except `http`, `https` (and `file` in desktop); reconstruction restricts to
  `http`/`https` because an iframe cannot safely load arbitrary `file:` paths in a browser tab.
- Page zoom is applied to the preview webview; zoom is clamped and surfaced as `Page zoom: N%`.
- History navigation supports back, forward and reload; reconstruction stores per-tab history entries with an
  index and allows jumping via the history dropdown.

### Media

- `Video-*` defers teardown with a `WeakSet` + `queueMicrotask` so an element remounted before the microtask is
  not detached; reproduced verbatim in `VideoPlayer`.
- `Thumbnail-*` always renders a sized box with a fallback icon when no preview is available; reconstructed with
  `loading="lazy"`, `decoding="async"`, `referrerPolicy="no-referrer"` and a deterministic fallback glyph.
- `imagePreviewButtonsClassName-*` defines round, borderless overlay controls with an 80 ms ease-out transition;
  translated into design-token CSS rather than Tailwind class strings.
- `mediaBackgroundClassName-*` defines the four preview backdrops (`auto`, `light`, `dark`, `checkerboard`);
  reproduced as `data-background` variants on the image preview stage.

## Naming decisions

All minified identifiers are discarded. Domain names used in the reconstruction:

- Shared: `BrowserTab`, `BrowserHistoryEntry`, `BrowserRpcMethod`, `normalizeBrowserUrl`,
  `isAllowedBrowserUrl`, `createBrowserTab`, `navigateBrowserTab`, `stepBrowserTabHistory`, `clampBrowserZoom`,
  `MediaItem`, `MediaKind`, `ThumbnailSize`, `MediaPreviewBackground`, `mediaKindFromSrc`.
- Backend: `BROWSER_RPC` methods (`browser.listTabs`, `browser.openTab`, `browser.closeTab`, `browser.navigate`,
  `browser.history`, `browser.saveScreenshot`) and event `browser.tabsChanged`.
- Frontend: `BrowserPanel`, `BrowserTabStrip`, `BrowserAddressBar`, `BrowserHistoryMenu`, `BrowserOptionsMenu`,
  `BrowserPreviewViewport`, `useBrowserController`, `VideoPlayer`, `Thumbnail`, `ImagePreview`, `MediaGrid`.
