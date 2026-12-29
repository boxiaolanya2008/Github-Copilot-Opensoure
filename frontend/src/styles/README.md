# frontend/src/styles

Global styles entry for the reconstructed app. The visual system is the original bundle's CSS, not a new design system.

- `original/index.css` — only entry imported from `frontend/src/main.tsx`; imports the 22 original CSS sheets via `@import`.
  Only R03 (redo-03) edits this file, and only to keep the order equal to the original bundle.
- `original/*.css` — verbatim copies of `github-exe-extracted/assets/*.css`. Do not edit style values.
- `original/README.md` — per-file inventory and load order.

## Theme attributes on `<html>`

The original CSS keys all theming off attributes on `document.documentElement`. They must all be set together or text/background
tokens collapse to empty values.

| Attribute | Values | Set by (original) |
|---|---|---|
| `data-theme-source` | `github` \| `external` | `useColorMode` / `firstPaintTheme` bootstrap |
| `data-theme-tone` | `light` \| `dark` | `first-paint-theme.js`, `useColorMode` |
| `data-color-mode` | `light` \| `dark` | `useColorMode` (`theme-source=github` only) |
| `data-light-theme` / `data-dark-theme` | only the active tone's attribute is present: `light`, `dark`, `dark_dimmed`, `*_high_contrast` | `useColorMode` |
| `data-high-contrast` | boolean attribute | `useColorMode` (`variant.endsWith('_high_contrast')`) |
| `data-color-vision-profile` | `protanopia` \| `deuteranopia` \| `tritanopia` \| `legacy` | `useColorMode` |
| `data-visual-refresh` | boolean attribute, present for GitHub light/dark/dark_dimmed default themes | `featureFlagStore` visual-refresh flag |
| `style.color-scheme` | `light` \| `dark` | `first-paint-theme.js`, `useColorMode` |

Reconstruction status: `frontend/src/stores/appStore.ts` (`applyThemeToDocument`) and `frontend/src/stores/settingsStore.ts`
(`applyThemeToDocument`) set these attributes; `frontend/index.html` loads `/first-paint-theme.js` (sets `data-theme-tone` and
`--first-paint-background` before first paint) and `/first-paint-theme.css`.

## Token resolution chain

1. `@layer primer-css` blocks in `App-qt0aIhk0.css` define Primer values for each `[data-color-mode][data-light|dark-theme]`
   variant (`--base-color-*`, `--bgColor-*`, `--fgColor-*`, `--borderColor-*`, `--shadow-*`, ...).
2. `[data-visual-refresh][data-color-mode=...][data-light|dark-theme=...]` blocks in `main-DsiH8pLb.css` override the base grays and
   shadows for the visual-refresh palette.
3. Unlayered `[data-theme-source=github]` in `main-DsiH8pLb.css` maps 463 app semantic tokens onto Primer tokens
   (`--text-color-default: var(--fgColor-default)`, `--background-color-default: var(--bgColor-default)`, ...).
4. Component utility classes in `App-qt0aIhk0.css` consume the semantic tokens (`bg-default`, `text-muted`, `border-default`, ...).

The `:root,:host` block in `App-qt0aIhk0.css` (`--background-color-default: var(--n-0)` etc.) belongs to the external-theme path;
`--n-*`/`--b-*`/`--true-*` primitives are never defined in the extracted bundle. With `data-theme-source=github` the unlayered
mapping in `main-DsiH8pLb.css` takes precedence, which is how the original desktop app resolves colors.

See `docs/research/03-design-system.md` for the token summary and class naming conventions.
