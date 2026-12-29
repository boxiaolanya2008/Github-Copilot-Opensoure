# Subsystem 40 — Visual QA & Shared UI Primitives

Owner: redo-40
Scope: `frontend/src/components/ui/**`, `docs/research/40-visual-qa.md`, `docs/subsystems/40-visual-qa.md`.

## Purpose

Reconstruct the original bundled shared UI primitives with the original class strings and DOM structure so the
original CSS in `frontend/src/styles/original/*.css` applies verbatim, and maintain the screenshot-based visual
QA checklist that every page owner checks before reporting done.

## Module layout

| File | Exports | Source chunk |
|---|---|---|
| `components/ui/cn.ts` | `cn`, `ClassValue` | — (class join helper) |
| `components/ui/Button.tsx` | `Button`, `buttonClassName`, `BUTTON_VARIANT_CLASSES`, types | `button-KaFvIeLA.js`, `tooltip-C0RqIly-.js` |
| `components/ui/Spinner.tsx` | `Spinner`, `IconButton` | `icon-button-CHW5tZGH.js` |
| `components/ui/Input.tsx` | `Input`, `SearchInput`, `Textarea` | `input-QySnxoao.js`, `useWebSocketTransport-*.js` |
| `components/ui/Field.tsx` | `Field` | `field-CMWXmDG.js`, `field-requirement-BZJSaYP5.js` |
| `components/ui/Kbd.tsx` | `Kbd` | `tooltip-C0RqIly-.js` (`cs` cva) |
| `components/ui/Dialog.tsx` | `Dialog`, `ConfirmDialog` | `dialog-CP2EMjCe.js`, `dialog-backdrop-bKv1Sglq.js` |
| `components/ui/Tooltip.tsx` | `Tooltip` | `tooltip-C0RqIly-.js` (`Ss` cva) |
| `components/ui/Popover.tsx` | `Popover`, `Menu`, `MenuItem`, `MenuLabel`, `MenuSeparator` | `useWebSocketTransport-*.js` (`ict`), `button-group-C7CH_e9N.js` |
| `components/ui/Select.tsx` | `Select`, `SelectOption` | `select-Djt5DwYM.js` |
| `components/ui/Badge.tsx` | `Badge` (CounterLabel), `StatusBadge` | `counter-label-QAYCnKqq.js` |
| `components/ui/Avatar.tsx` | `Avatar` | `avatar-DOiFi7SU.js` |
| `components/ui/Skeleton.tsx` | `Skeleton`, `SkeletonCircle`, `SkeletonText` | `useWebSocketTransport-*.js` |
| `components/ui/Tabs.tsx` | `Tabs` | `tabs-nav-CB2fgydc.js` |
| `components/ui/Accordion.tsx` | `Accordion`, `AccordionItem` | `accordion-BKLkmnUX.js` |
| `components/ui/index.tsx` | barrel re-export | — |

Consumers import from `@/components/ui` (barrel) or a single submodule path such as `@/components/ui/Dialog`.
`components/feedback/**` (AlertDialog, ConfirmDialog, EmptyState, ErrorState) is owned by redo-22 and is not
duplicated here.

## Design constraints

- Never introduce new color/spacing/radius/shadow tokens. Every class is copied from the original chunk class
  composition (Tailwind v4 utility classes compiled into `app-base.part1..8.css`).
- Keep original DOM hooks: `data-component` values (`content`, `label`, `leadingVisual`, `trailingVisual`,
  `trailingAction`, `keyShortcut`, `Avatar`), `data-variant`, `data-size`, `data-window-backdrop`,
  `data-window-dialog-position`, `data-disabled`, `data-invalid`, `data-selected`, `data-popup-open`.
- No new English interface copy: `Loading`, `Close dialog`, `Close`, `Clear search`, `(optional)`, `Confirm`,
  `Cancel` are the original strings from the bundle.
- Dialogs render into `document.body` through `createPortal` (the original uses a `portal-root` container);
  Escape closes, backdrop click closes unless `closeOnBackdrop={false}`.
- Popover/Menu/Select are positioned relative to their trigger wrapper with `z-overlay` / `z-context-menu` so
  the original z-index scale (`20/40/50/60/80/1000`) is preserved.

## Theme wiring (not owned here)

`frontend/src/stores/appStore.ts` and `settingsStore.ts` write `data-visual-refresh`, `data-theme-source`,
`data-color-mode`, `data-light-theme`/`data-dark-theme`, `data-theme-tone` onto `html`; the original CSS
variables only resolve when these attributes are present. Shell removes `#startup-loader` on mount.

## Visual QA

See `docs/research/40-visual-qa.md` §5 for the per-surface checklist (shell, sidebar, home, conversation,
composer, pulls, issues, repositories, settings, extensions, terminal/diff, overlays) and §7 for recorded
deviations. QA runs with `scripts/serve-original.mjs` + `scripts/screenshot.mjs` against the rebuilt Vite app.

## Verification

- `npx tsc --noEmit -p frontend` reports no errors under `frontend/src/components/ui/`.
- Every class string in `components/ui/*.tsx` exists in the original chunk composition; custom utility classes
  (`text-body-ui`, `surface-floating`, `button-enabled:`, `rounded-large`, `z-context-menu`, `bg-skeleton`,
  `app-spinner-rotate`, ...) are verified present in `frontend/src/styles/original/app-base.part1..8.css`.

## T30 alignment (2026-12-29)

- Added `ButtonGroup.tsx` (`ButtonGroup`, `BUTTON_GROUP_CLASS` from `button-group-C7CH_e9N.js`) and `ContextMenu.tsx`
  (`ContextMenu`, `ContextMenuItem`, `ContextMenuSeparator`, `ContextMenuLabel` from `context-menu-8fv0nRoS.js`), both exported from the `components/ui` barrel.
- Added `CounterLabel` alias for `Badge`; aligned `Tooltip` motion per surface, `Select` popup/selected-item classes and `SearchInput` clear-button classes with the original chunks.
- `frontend/src/features/window/index.tsx` adds `SecondaryWindowChrome` per `SecondaryWindowChrome-8ZCdwuAa.js`.
- Details in `docs/research/40-visual-qa.md` §9.
