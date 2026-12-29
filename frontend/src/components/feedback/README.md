# Feedback Components

Reusable feedback and overlay primitives reconstructed from the desktop bundle.

- `AlertDialog.tsx` — accessible modal alert dialog with focus trap and sizes.
- `ConfirmDialog.tsx` — confirmation dialog with danger tone, async pending state, and "Don't ask again" checkbox.
- `ToastHost.tsx` — renders the toast queue from `stores/notificationStore` in polite/assertive live regions.
- `ErrorBoundary.tsx`, `ErrorState.tsx`, `EmptyState.tsx` — error and empty state surfaces.
- `announcer.ts`, `useAnnounce.ts` — screen-reader live region announcement queue.
- `feedback.css` — component styles built on the shared design tokens.
- `index.ts` — barrel export.
