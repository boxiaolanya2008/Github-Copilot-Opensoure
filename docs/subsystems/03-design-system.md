# S03 — Design System & UI Primitives

Status: implemented (T03) · Owner: `worker-03` · Research: [../research/03-design-system.md](../research/03-design-system.md)

## Purpose

Provides the visual language and reusable presentational components for the reconstructed Copilot desktop
frontend: CSS variables for light/dark themes, base typography and layout primitives, `ui-*` component styles,
and the `@/components/ui` component library used by every feature slice.

## Files

| Path | Responsibility |
|---|---|
| `frontend/src/styles/index.css` | Cascade entry importing tokens → base → components |
| `frontend/src/styles/tokens.css` | Fonts, type scale, spacing, radii, control heights, z-index, motion, neutral scale, light/dark semantic colors, shadows |
| `frontend/src/styles/base.css` | Reset, body typography, focus-visible, selection, scrollbars, utilities (`.ui-visually-hidden`, `.ui-scroll-fade`), reduced motion, baseline `shell-*` / page utilities |
| `frontend/src/styles/components.css` | Styles for all `ui-*` components |
| `frontend/src/components/ui/index.tsx` | Barrel exporting every primitive and its prop types |
| `frontend/src/components/ui/Button.tsx` | `Button`, `IconButton` |
| `frontend/src/components/ui/Form.tsx` | `Input`, `Textarea`, `Select`, `Field`, `Switch` |
| `frontend/src/components/ui/Display.tsx` | `Badge`, `Avatar`, `Spinner`, `Skeleton`, `Tooltip`, `Card` |
| `frontend/src/components/ui/Layout.tsx` | `PageHeader`, `SectionTitle` |
| `frontend/src/components/ui/Feedback.tsx` | `Banner`, `EmptyState`, `ErrorState` |
| `frontend/src/components/ui/Dialog.tsx` | `Dialog` |
| `frontend/src/components/ui/Tabs.tsx` | `Tabs` |
| `frontend/src/components/ui/Accordion.tsx` | `Accordion` |
| `frontend/src/components/ui/DataTable.tsx` | Generic `DataTable<T>` |
| `frontend/src/components/ui/Menu.tsx` | `Menu` |
| `frontend/src/components/ui/Toast.tsx` | `Toast`, `ToastStack` |
| `frontend/src/components/ui/README.md` | Module overview and export table |

## Contracts

### Tokens

- Theme selector: `[data-theme='light']` (default on `:root`) and `[data-theme='dark']`. Color scheme is
  switched by `App.tsx` writing `data-theme` from `localStorage['copilot-rebuild.theme']`.
- Stable variable groups consumed by other workers: `--bg*`, `--border*`, `--fg*`, `--accent*`, `--success*`,
  `--warning*`, `--danger*`, `--purple*`, `--info*`, `--space-1..8`, `--radius-sm/md/lg/full`, `--text-xs..3xl`,
  `--font-sans/mono`, `--shadow-sm/md/lg`, `--sidebar-width`, `--topbar-height`.
- Class prefixes: `ui-` (shared primitives, defined here), `shell-` (app shell), `feat-` (feature slices).

### Component exports (names are stable API)

`Button`, `IconButton`, `Input`, `Textarea`, `Select`, `Field`, `Switch`, `Badge`, `Avatar`, `Spinner`,
`Skeleton`, `Card`, `PageHeader`, `EmptyState`, `ErrorState`, `Banner`, `Dialog`, `Tabs`, `Accordion`,
`DataTable`, `Tooltip`, `Menu`, `Toast`, `ToastStack`, `SectionTitle`.

### Key prop conventions

- Every component accepts `className` and forwards standard HTML attributes where applicable.
- `Button`: `variant` (`default|primary|danger|danger-solid|ghost|outline|invisible`), `size` (`sm|md|lg`),
  `loading`, `leadingIcon`, `trailingIcon`, `block`.
- `IconButton`: `label` is required (becomes `aria-label`), `variant` (`ghost|default|primary|danger`),
  `size`, `active` (`aria-pressed`).
- `Input`/`Select`: `size` (`sm|md|lg`), `invalid` (`aria-invalid` + `.is-invalid`); `Select` accepts `options`
  or `<option>` children; `Input` accepts `leadingIcon`.
- `Field`: `label`, `htmlFor`, `hint`, `error`, `required`, `optional`; error renders `role="alert"`.
- `Switch`: controlled `checked` + `onChange(checked)`; optional `label` wraps control with `<label>`.
- `Badge`: `tone` (`neutral|accent|info|success|warning|danger|error|purple|open|closed|merged`), `variant`
  (`default|outline`), `dot`.
- `Dialog`: controlled `open`/`onClose`; `title`, `description`, `footer` or `actions`, `size` (`sm|md|lg|xl`);
  closes on Escape and backdrop click; locks body scroll while open.
- `Tabs`: `items: TabItem[]`, `value`, `onChange(id)`, `variant` (`underline|pills`).
- `Accordion`: `items: AccordionItemData[]`, `defaultOpenIds`, `allowMultiple`, optional controlled `value`/`onChange`.
- `DataTable<T>`: `columns` (`key`, `header`, `render`/`cell`, `sortable`/`sortValue`, `width`, `align`), `rows`,
  `rowKey`, `loading`, `emptyMessage`/`emptyState`, `onRowClick`, `selectedKey`, `dense`.
- `Menu`: `trigger`, `items` (`id`, `label`, `icon`, `shortcut`, `danger`, `disabled`, `dividerBefore`, `onSelect`),
  `align` (`start|end`), optional header `label`.
- `Toast`: `tone`, `title`, `message`, `action`, `onClose`, `duration` (ms, `0` disables auto-dismiss);
  `ToastStack`: `toasts: ToastItem[]`, `onDismiss(id)`.

## Accessibility

Interactive primitives use native elements with ARIA state: `aria-expanded`/`aria-controls` (Accordion, Menu),
`aria-selected` (Tabs), `aria-modal` + `aria-labelledby` (Dialog), `aria-sort` (DataTable), `aria-invalid`
(form controls), `role="switch"` (Switch), `role="status"`/`role="alert"` (Spinner, Banner, ErrorState, Toast).
Focus rings use `--focus-ring`; `prefers-reduced-motion` disables animations.

## Verification

- Type check: `npx tsc --noEmit -p frontend` (requires root `npm install`). All UI modules use only React 18
  types and `@/lib/utils` (`cx`).
- Visual smoke: render each primitive from `frontend/src/components/ui/index.tsx` under both `data-theme`
  values; verify all `ui-*` classes referenced by TSX exist in `components.css`.

## Known gaps

- No unit tests for primitives in this slice (no test runner installed at hand-off time); behavior is verified
  by typecheck and integration in pages owned by other workers.
- Icons are inline SVG per component rather than a shared 308-icon registry (see research §10).
- Theme mode control / color swatches components from the source are not exported here; app-shell (T01) and
  settings (T06) map them onto `Tabs` pills + `Button`/theme tokens.
