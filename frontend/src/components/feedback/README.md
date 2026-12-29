# components/feedback

Global feedback primitives reconstructed from the original bundle:

- `AlertDialog.tsx` — alert dialog popup (`fixed pixel-center z-dialog`, widths `w-[384px]` … `w-[1024px]`, `p-5 flex flex-col gap-2`).
- `ConfirmDialog.tsx` — confirmation dialog (`role="alertdialog"`, `w-[400px] max-w-[calc(100vw-3rem)] p-5`, footer `mt-4 flex justify-end`).
- `ErrorState.tsx` / `ErrorBoundary.tsx` — `role="alert"` error state layout from `error-state-*.js` plus a React error boundary.
- `EmptyState.tsx` — empty-state layout with `data-size`, border, rounded corners and heading/description/actions subcomponents.
- `DialogShell.tsx` — portal (`#portal-root`), backdrop (`data-window-backdrop`), Escape/focus handling shared by dialogs.
- `Button.tsx`, `buttonClasses.ts` — original button class sets (`bg-button-*-rest`, sizes `h-7 px-2` / `h-8 px-3` / `h-10 px-4`).

Original CSS classes are kept verbatim so `frontend/src/styles/original/*.css` applies without changes.
