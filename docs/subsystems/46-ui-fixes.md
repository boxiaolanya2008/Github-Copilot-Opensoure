# Subsystem 46 — UI Fixes (Round 2)

Owner: wx-select-ui (R2-03)
Scope: `frontend/src/components/ui/Select.tsx`, `frontend/src/features/settings/SettingsControls.tsx`, `docs/research/46-ui-fixes.md`, `docs/subsystems/46-ui-fixes.md`.

## Purpose

Replace the native `<select>` popup used by settings with an accessible GitHub Primer-style custom select so the
dropdown is rendered in-app (portal + floating surface) instead of the OS gray menu, and is not clipped by the
settings dialog overflow.

## Modules

| File | Exports | Notes |
|---|---|---|
| `frontend/src/components/ui/Select.tsx` | `Select`, `SelectProps`, `SelectOption`, `SelectSize`, `findEnabledIndex`, `SelectKeyAction`, `resolveSelectKeyDown` | Trigger button (`role="combobox"`) + portal listbox (`role="listbox"`); barrel re-exports `Select`/types from `components/ui/index.tsx` |
| `frontend/src/features/settings/SettingsControls.tsx` | `SettingsSelect`, `SettingsSelectProps` | Thin compatibility wrapper over `Select`; keeps existing props (`label`, `value`, `options`, `onChange`, `describedBy`, `className`, `disabled`, `id`) |

## Select API

```ts
interface SelectProps<T extends string = string> {
  value?: T | null;
  onChange?: (value: T) => void;
  options: ReadonlyArray<SelectOption<T>>;
  placeholder?: string;
  size?: 'small' | 'medium' | 'large';
  disabled?: boolean;
  className?: string;
  id?: string;
  ariaLabel?: string;
  describedBy?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
  'aria-labelledby'?: string;
}
```

`SelectOption` fields: `value`, `label`, optional `description`, `disabled`, `leadingVisual`.

Pure helpers (exported for unit tests):

- `findEnabledIndex(options, from, step): number` — cyclic search for the first enabled option, `-1` if none.
- `resolveSelectKeyDown(options, state, key): SelectKeyAction` — key-to-action mapping for closed/open states
  (`open` / `close` / `move` / `commit` / `none`).

## Behavior contract

- Popup is rendered with `createPortal` into `document.body`, fixed positioned from the trigger rect, flipped above
  when there is not enough space below, clamped to the viewport, and repositioned on scroll/resize.
- Keyboard: ArrowDown/ArrowUp/Home/End move through enabled options (wrapping, skipping disabled), Enter/Space
  commit, Escape closes without propagating to enclosing dialogs, Tab closes and lets focus move on.
- Outside click closes; disabled trigger/options are non-interactive; focus stays on the trigger and
  `aria-activedescendant` tracks the active option.
- Only utility classes present in the precompiled original CSS are used (`surface-floating`, `rounded-large`,
  `z-context-menu`, `data-highlighted:*`, `data-[selected=true]:*`, `focus-visible:*`, ...).

## Consumers

- Settings views (`features/settings/views/*`, `features/modelProviders/index.tsx`) through `SettingsSelect`.
- `Select` directly: `features/canvas/CanvasEditors.tsx`, `features/widgets/WidgetBody.tsx`,
  `features/widgets/WidgetSourceInstallDialog.tsx`, and (R2-04) `features/modelProviders` Active model.

## Dependencies

React 18, `react-dom` (`createPortal`), `./cn`. No new design tokens or third-party packages.

## Acceptance

- `npx tsc --noEmit -p frontend/tsconfig.json` passes.
- `Select.tsx` renders no native `<select>`; `SettingsControls.tsx` `SettingsSelect` renders `Select`.
- Dropdown is not clipped by dialog overflow (portal to `document.body`) and never shows the OS native menu.
