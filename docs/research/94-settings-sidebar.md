# 94 — Settings sidebar icon spacing and row rhythm

Source: round-9 A-domain visual QA (user screenshot 6: settings sidebar icon-to-label distances look uneven; some icons sit farther from their label than others).

## Findings

- `SettingsSidebar.tsx` rendered each tab as `flex w-full items-center gap-2 rounded-medium px-2 py-1.5` — the row height depended on the line box, and the icon wrapper was `flex shrink-0 items-center` with no fixed width. Icons with different intrinsic aspect ratios therefore shifted the label start, and the SVG (default `display: inline`) added baseline space inside the wrapper.
- Group separators only applied `mt-2` to non-first items; the first item of a group carried no `first:mt-0` guard when the list starts with a mid-group tab.
- `SettingsIcons.tsx` `createIcon` accepted a `viewBox` parameter and emitted `<svg>` without a layout class. Path data had drifted from the 16×16 grid: the General gear closed at y=0.5 (clipped top, asymmetric), and several tab icons (Notifications bell, Voice, Cloud Projects, Account, Sessions, Companion devices, ExP flags, Environments, Plugins) filled noticeably less or more of the grid than the rest (bounding boxes from 8.0 to 13.3 units).

## Fix

- Tab row: `flex h-8 w-full items-center gap-2 rounded-medium px-2 text-left text-body-ui transition-colors` (no `py-1.5`).
- Icon slot: `flex size-4 shrink-0 items-center justify-center`; the icon renders at `size={16}`.
- Label: `min-w-0 flex-1 truncate`; list keeps `space-y-0.5`; each `li` gets `first:mt-0` and `mt-2` when it starts a new group.
- `createIcon`: fixed `viewBox="0 0 16 16"`, `width/height={size}` (default 16), `strokeWidth={1.4}`, `className="block shrink-0"`.
- Icon paths: General gear rebuilt symmetrically on the grid (1.5–14.5); every tab icon uniformly scaled about (8, 8) so its longest side is 13 units, and all coordinates lie inside 1–15. Utility icons (`SearchIcon`, `CloseIcon`, `FolderIcon`, `CheckIcon`, `ChevronDownIcon`) stay on the same grid.
- Every `SETTINGS_TABS` key has an entry in `SettingsTabIcon`.
