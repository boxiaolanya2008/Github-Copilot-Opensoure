# media

Reusable media components reconstructed from `Video-*`, `Thumbnail-*`, `imagePreviewButtonsClassName-*`,
`useProxiedImageSrc-*` and `mediaBackgroundClassName-*` source chunks.

## Public API

- `VideoPlayer({ src, poster?, ...videoAttributes })` — video element with imperative `src` synchronization and
  microtask-deferred detach on unmount (pause, drop `src`, `load()`), matching the original playback cleanup.
- `Thumbnail({ src, alt, size?, title?, fill?, iconFallback?, className? })` — lazy image thumbnail with a
  deterministic fallback glyph for missing or broken sources; sizes come from `THUMBNAIL_DIMENSIONS`.
- `ImagePreview({ src, alt, title?, className? })` — zoomable stage (25%–400%, reset to 100%) with cycling
  preview background (`auto` / `light` / `dark` / `checkerboard`) and an error state with reload.
- `MediaGrid({ items, columns?, selectedId?, emptyLabel?, className?, onSelect? })` — responsive card grid for
  mixed image/video `MediaItem` lists.

`MediaItem`, `ThumbnailSize`, `MediaPreviewBackground` and `mediaKindFromSrc` are exported from
`shared/src/domain/browser.ts`.

## Styling

`media.css` uses the shared design tokens; class names are prefixed with `media-`.
