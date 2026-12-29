# Product updates feature

What's-new slide deck reconstructed from `ProductUpdateSlides-*.js` and the feature highlight campaigns.

## Exports

- `ProductUpdateSlides({ open, onOpenChange, slides?, onComplete? })` — modal deck with Back/Next/Done, dot
  navigation, keyboard navigation (Left/Right/Escape), per-slide artwork, a primary action that navigates to the
  slide's `actionRoute`, and loading, error, and empty ("You're all caught up") states.

When `slides` is omitted the component loads `productUpdates.list` from the backend; the default content is also
exported as `PRODUCT_UPDATE_SLIDES` from `shared/src/domain/diagnostics.ts`.

## Styles

`productUpdates.css` (`.pup-*` classes), with per-tone artwork backgrounds.
