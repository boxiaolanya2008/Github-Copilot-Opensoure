# Settings feature

Settings and preferences UI for the reconstructed Copilot desktop app.

## Entry point

`index.tsx` exports `SettingsPage` (and `SettingsPageProps`). `SettingsPage` initializes the settings store, picks the
active section from `?section=<id>` / `#/settings/<id>` / `initialSection`, and renders the section inside
`SettingsLayout`.

The shared router (`src/router/routes.tsx`) does not include `/settings`; integrate it with:

```tsx
import { SettingsPage } from '../features/settings';

<Route path="/settings" element={<SettingsPage />} />
```

## Files

- `SettingsPage.tsx` — page shell, section selection, loading/error banners.
- `SettingsLayout.tsx` — sidebar navigation for the 8 sections plus search input.
- `SettingsRow.tsx` — `SettingsRow`, `SettingsGroup`, and `SettingsSearchContext` used for row filtering.
- `SettingsControls.tsx` — `ToggleSwitch`, `SelectField`, `TextField`, `SegmentedControl`, `RangeField`.
- `GeneralSettings.tsx`, `AppearanceSettings.tsx`, `AccessibilitySettings.tsx`, `NotificationsSettings.tsx`,
  `TerminalSettings.tsx`, `NetworkSettings.tsx`, `DevelopersSettings.tsx`, `ExperimentsSettings.tsx` — one view per
  section id in `@shared/domain/settings` (`SETTING_SECTIONS`).
- `settings.css` — `.settings-*` styles and root-level accessibility/zoom rules driven by `data-*` attributes set by
  the store.

State lives in [settingsStore.ts](../../stores/settingsStore.ts); keys, defaults and validation live in
`shared/src/domain/settings.ts`. See `docs/subsystems/06-settings.md` for contracts and limits.
