# 94 — Settings sidebar row rhythm and icon grid

Subsystem registry entry for the R9-A-08 fix to the settings dialog's left navigation (`frontend/src/features/settings/`).

## Owned files

- `frontend/src/features/settings/SettingsSidebar.tsx` — settings tab navigation.
- `frontend/src/features/settings/SettingsIcons.tsx` — inline SVG icons and `SettingsTabIcon` mapping.
- `frontend/src/features/settings/README.md` — module notes.
- `docs/research/94-settings-sidebar.md` — research record.
- `tests/r9a-settings-sidebar.test.ts` — regression assertions.

## Behavior

- Every tab row uses the same layout string: `flex h-8 w-full items-center gap-2 rounded-medium px-2 text-left text-body-ui transition-colors`; active state adds `bg-control-transparent-selected text-default`, inactive adds `text-default hover:bg-control-transparent-hover`.
- Icon slot is a fixed `span` with `flex size-4 shrink-0 items-center justify-center`; the icon component receives `size={16}`.
- Label span uses `min-w-0 flex-1 truncate`; optional badge stays `shrink-0`.
- Tab list uses `space-y-0.5`; group boundaries are `mt-2` with `first:mt-0` on every item so the first visible row never gains extra top margin.
- `createIcon` renders a 16×16 grid SVG (`viewBox="0 0 16 16"`, `strokeWidth={1.4}`, `className="block shrink-0"`, default `size = 16`).
- All tab icon paths keep their coordinates within 1–15 and fill the grid consistently (longest side 13 units, centered on 8, 8). `SettingsTabIcon` covers every key in `SETTINGS_TABS`.
- `SettingsControls.tsx` and `settings/views/**` are not part of this change.

## Verification

- `npx vitest run tests/r9a-settings-sidebar.test.ts`
- `npx tsc --noEmit -p frontend/tsconfig.json`
