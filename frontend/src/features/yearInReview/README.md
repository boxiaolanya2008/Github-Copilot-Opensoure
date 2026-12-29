# Year in review feature

Reconstruction of the GitHub Copilot desktop year-in-review recap (chapters dialog, inline recap view, snow overlay).

## Exports

- `YearInReviewDialog({ open, onOpenChange, year? })` — modal recap with chapter sidebar, Back/Next/Done footer,
  keyboard navigation (Left/Right/Escape), share summary / X / LinkedIn actions, snow overlay, and loading, error, and
  empty states.
- `YearInReviewView({ year?, onOpenRecap?, className? })` — inline recap section with stat tiles, a 12-month bar
  chart, top repositories and models, busiest day, favorite hour, and favorite weekday. Opens its own dialog unless
  `onOpenRecap` is provided.
- `YearInReviewSnow` — deterministic two-layer snow overlay, paused when off-screen or when reduced motion is enabled.
- `buildShareText(stats)` / `buildShareUrl(channel, stats)` — share helpers.

## Data

Calls `yearInReview.get({ year })` via `useRpcQuery` from `@/features/diagnostics`; the result shape is
`YearInReviewStats` in `shared/src/domain/diagnostics.ts`.

## Styles

`yearInReview.css` (`.yir-*` classes) and `YearInReviewSnow.css` (`.yir-snow*` classes).
