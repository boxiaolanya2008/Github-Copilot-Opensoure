# Subsystem 06 — Settings & Preferences (T06, worker-06)

Status: implemented. Registry note: `docs/INDEX.md` lists settings as S15 (`subsystems/15-settings.md`); this file is
the worker-06 slice document named by the T06 assignment. Both describe the same subsystem.

## Scope and files

| Layer | File | Purpose |
|---|---|---|
| Shared contract | `shared/src/domain/settings.ts` | Sections, option lists, `SETTING_SPECS` (key, section, kind, default, constraints), `SETTING_DEFAULTS`, validation `coerceSettingValue`, helpers (`resolveTheme`, `clampZoom`, `formatZoomPercent`, `parseNotificationSound`, `formatNotificationSound`, `buildTerminalCssFontStack`, `formatDurationMs`) |
| Backend RPC | `backend/src/commands/settings.ts` | Registers `settings.getAll`, `settings.update`, `settings.reset`, `settings.section`; persists to SQLite `settings(key, value)` |
| Frontend store | `frontend/src/stores/settingsStore.ts` | `createStore`/`useStore` state, RPC load/update/reset, optimistic writes with per-key rollback, `data-theme` sync, `localStorage` cache, live event sync |
| Feature UI | `frontend/src/features/settings/**` | `SettingsPage`, `SettingsLayout`, `SettingsRow`/`SettingsGroup`, controls, eight section views, `settings.css`, `README.md` |
| Research | `docs/research/06-settings.md` | Source asset inventory, recovered defaults and design decisions |

## Contracts

### Shared types

- `SettingSectionId`: `general | appearance | accessibility | notifications | terminal | network | developers | experiments`.
- `SettingSpec`: `{ key, section, kind, defaultValue, values?, min?, max? }`, `kind` in
  `boolean | number | string | enum | nullable-string | nullable-boolean | string-list | boolean-map | record`.
- `SETTING_SPECS` contains 70 keys; `SETTING_DEFAULTS` is the frozen default map derived from it.
- `coerceSettingValue(key, value)` validates + normalizes.
  - Known keys: type/range/enum checks; `accessibility.announcements` merges partial maps over the default map and rejects
    unknown keys; `notifications.github.reasons` keeps only valid reasons, dedupes and sorts;
    `experiments.overrides` trims flag names and requires boolean values; `accessibility.*ToastDurationMs` must be one of
    the allowed duration values.
  - Unknown keys: accepted when JSON-serializable, so other slices (e.g. `onboarding.completed`) can keep using
    `settings.update` without this slice rejecting them.

### RPC methods (`backend/src/commands/settings.ts`, `registerCommands(registry, deps)`)

`deps` is `{ db: DatabaseSync }` with the `settings(key TEXT PRIMARY KEY, value TEXT)` table from `backend/src/db.ts`.

| Method | Params | Result | Notes |
|---|---|---|---|
| `settings.getAll` | — | `Record<string, unknown>` | `{ ...SETTING_DEFAULTS, ...storedRows }`; JSON-decodes stored values, falls back to raw string |
| `settings.update` | `{ key: string, value: unknown }` | `{ key, value }` (normalized) | Upsert; broadcasts `settings.updated { key, value }` to all clients; invalid key/value → `BAD_REQUEST` |
| `settings.reset` | `{ key?: string }` | `{ key, value }` or `{ settings }` | With key: deletes row, returns the default (or `null` for unknown keys), broadcasts `settings.updated`. Without key: deletes only keys declared in `SETTING_SPECS` (other slices' rows are preserved) and broadcasts `settings.reloaded { settings }` |
| `settings.section` | `{ section: SettingSectionId }` | `Record<string, unknown>` | Returns defaults + stored values for the keys of that section; unknown section → `BAD_REQUEST` |

### Frontend store (`settingsStore.ts`)

- State: `{ values, loaded, loading, error, pending }`.
- `initSettings()` (idempotent): loads `localStorage['copilot-rebuild.settings']` cache, applies theme, subscribes to
  `prefers-color-scheme` changes, subscribes to `settings.updated` / `settings.reloaded` events, then calls
  `loadSettings()` (`invoke('settings.getAll')`).
- `updateSetting(key, value)`: optimistic write, `invoke('settings.update', { key, value })`, reconciles the returned
  normalized value, reverts only that key on failure, sets `error`.
- `resetSetting(key)` / `resetAllSettings()` call `settings.reset`.
- Every committed change calls `applyThemeSettings(values)`:
  - `document.documentElement.dataset.theme` = `light | dark` resolved from `appearance.theme.mode` + system preference;
  - also sets `data-theme-palette`, `data-theme-color-mode`, `data-high-contrast`, `data-color-vision-profile`,
    `data-reduce-motion`, `data-show-underlines`, `data-pointer-on-hover`, `data-terminal-theme`, CSS var `--zoom-level`;
  - writes `localStorage['copilot-rebuild.theme']` and the full JSON cache `localStorage['copilot-rebuild.settings']`.
- Hooks: `useSettingsStore(selector)`, `useSetting<T>(key)`, `useSettingPending(key)`.

## UI

- `SettingsPage` (`features/settings/SettingsPage.tsx`, exported from `features/settings/index.tsx`): reads initial
  section from `?section=<id>` or `#/settings/<id>`, otherwise the `initialSection` prop (default `general`); calls
  `initSettings()` on mount; renders loading and error banners.
- `SettingsLayout`: sidebar with the 8 sections from `SETTING_SECTIONS`, content header, per-section search input.
  Search filters `SettingsRow`s by title/description via `SettingsSearchContext`.
- Sections:
  - `GeneralSettings`: auto-update + channel, storage location, find position, tray/close-to-tray, default agent,
    verbosity, reasoning collapse, image watermark, 8 confirmation skips, reset-all button.
  - `AppearanceSettings`: theme mode (segmented), palette, color mode, high contrast, color vision profile, background
    image, zoom, graphics mode, live theme preview.
  - `AccessibilitySettings`: reduce motion, differentiate without color, underlines, pointer on hover, keyboard
    shortcuts, Shift+Tab mode cycling, navigation hint, interaction hints, toast durations, 10 announcement categories,
    screen reader transcript mode.
  - `NotificationsSettings`: sound toggle, volume slider, session-complete/needs-input sounds, 9 GitHub notification
    reasons, cloud project notify toggle.
  - `TerminalSettings`: terminal appearance mode, font family, WebGL auto/on/off, live terminal preview.
  - `NetworkSettings`: proxy mode, proxy URL, diagnostics recording, Streamer Mode, telemetry toggle.
  - `DevelopersSettings`: 11 debug tool toggles from `DEVELOPER_DEBUG_TOOLS`, settings snapshot copy-to-clipboard.
  - `ExperimentsSettings`: inspector toggles (ExP flags inspector, staff only, all platforms, metadata), view-as role
    and platform, flag overrides editor (add/remove/clear persisted in `experiments.overrides`).
- Each spec key is edited by exactly one control in its section. Option labels for role/platform/storage are derived
  from the shared constants; all UI labels are kept in English to match the original product strings.
- Styling: `settings.css` uses existing tokens (`--bg`, `--bg-subtle`, `--border`, `--fg`, `--accent`, …) and the
  existing `.ui-btn`, `.ui-input`, `.ui-select`, `.ui-banner`, `.ui-switch`, `.ui-badge` classes; introduces
  `.settings-*` classes only. Global effects: `#root { zoom: var(--zoom-level, 1); }` and accessibility root data
  attributes (`data-reduce-motion`, `data-show-underlines`, `data-pointer-on-hover`, `data-high-contrast`).

## Routing integration (worker-02)

`frontend/src/router/routes.tsx` has no `/settings` route. To expose the page, add:

```tsx
import { SettingsPage } from '../features/settings';

<Route path="/settings" element={<SettingsPage />} />
```

`SettingsPage` also accepts `initialSection` and `onSectionChange` props if the shell wants to control the section
(e.g. `/settings/:section`). Deep links `?section=appearance` and `#/settings/appearance` work without a route param.

## Naming map (source → reconstruction)

| Source asset | Reconstruction |
|---|---|
| `settingsSections-*.js` metadata + gates | `SETTING_SECTIONS`, `SETTING_SPECS` in `shared/src/domain/settings.ts` |
| `a11ySettingsStore-*.js`, `notificationSoundStore-*.js`, `terminalSettingsStore-*.js`, `findInWorkspacePreferencesStore-*.js`, `developerSettingsStore-*.js` | `SETTING_SPECS` keys + `frontend/src/stores/settingsStore.ts` |
| `settingsCommit-*.js` | optimistic `updateSetting` with per-key rollback in `settingsStore.ts` |
| `settingsDeepLinkFocus-*.js` | `readDeepLinkedSection()` in `SettingsPage.tsx` |
| `SettingsRow-*.js` | `SettingsRow.tsx` (`SettingsRow`, `SettingsGroup`, search context) |
| `SettingsSection-*.js` | `SettingsGroup` |
| `AppearanceSettingsView-*.js` | `AppearanceSettings.tsx` |
| `AccessibilitySettingsView-*.js`, `AccessibilityPreferenceRows-*.js` | `AccessibilitySettings.tsx` |
| `NotificationsSettingsView-*.js` | `NotificationsSettings.tsx` |
| `NetworkSettingsView-*.js` | `NetworkSettings.tsx` |
| `DevelopersSettingsView-*.js` | `DevelopersSettings.tsx` |
| `ExperimentalSettingsView-*.js` | `ExperimentsSettings.tsx` |
| `useStoredString`, `useControlled`, `subscribeSetting` | `useSetting`, `TextField` draft state, `subscribe('settings.updated')` |

## Verification

- `./node_modules/.bin/tsc -p shared/tsconfig.json --noEmit` — clean.
- `./node_modules/.bin/tsc -p frontend/tsconfig.json --noEmit` — no diagnostics in `shared/src/domain/settings.ts`,
  `frontend/src/stores/settingsStore.ts` or `frontend/src/features/settings/**` (remaining errors come from other
  slices in progress).
- `./node_modules/.bin/tsc -p backend/tsconfig.json --noEmit` — no diagnostics in `backend/src/commands/settings.ts`.
- RPC smoke test against an in-memory `openDatabase(':memory:')`: `getAll` returns 70 defaults; `update` validates
  and persists (`notifications.sound.volume=5` rejected with `BAD_REQUEST`); partial `accessibility.announcements`
  merge works; unknown keys such as `onboarding.completed` are accepted; `section` filters and rejects unknown names;
  `reset({key})` returns the default; `reset({})` restores defaults while keeping non-spec rows.

## Limitations

- No desktop OS integration (system fonts, keychain proxy credentials, notification permission prompts, keep-awake).
- Machine scope is not separated from application scope; all values live in one settings table.
- `canvasOverrides` (appearance) and agent-merge/memory/branch-prefix stores belong to other slices or are persisted via
  their own stores; not duplicated here.
