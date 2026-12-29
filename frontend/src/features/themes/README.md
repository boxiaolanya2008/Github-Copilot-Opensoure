# frontend/src/features/themes

Appearance controls for the rebuilt desktop UI.

- `ThemeProvider` / `useTheme()` — holds `mode` (`light` | `dark` | `system`), resolved tone, and the selected named editor
  theme; persists `mode` under `localStorage['copilot-rebuild.theme']` through `@/app/theme` and the named theme under
  `localStorage['copilot-rebuild.theme-name']`, setting `data-theme` / `data-theme-name` on `<html>`.
- `ThemePicker` — segmented Light/Dark/System control (optional `showNamedThemes` expands the 65-theme picker).
- `ThemePreviewCard` — swatch preview card for a `SyntaxTheme` from `@shared/syntax`.
