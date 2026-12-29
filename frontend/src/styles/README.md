# frontend/src/styles

Global styles for the reconstructed app. The visual system is the original bundle's CSS (reformatted for readability, semantics
unchanged), not a new design system. All 30 stylesheet files carry readable domain names; the Vite-hashed source names are kept
only in the mapping table below and in `docs/CSS-REWRITE.md`.

## Directory layout

```
frontend/src/styles/
  README.md                          this file
  original/
    index.css                        the only stylesheet entry; imported from frontend/src/main.tsx
    app-base.part1..8.css            Tailwind utility sheet, split into 8 ordered parts (was App-qt0aIhk0.css)
    github-theme.part1..2.css        semantic token mapping sheet, split into 2 ordered parts (was main-DsiH8pLb.css)
    *.css                            the other 20 original module stylesheets, renamed to readable domain names
    README.md                        per-file inventory, sizes, load order, origin
```

The 22 original stylesheets live in `original/`; the two largest are split into ordered `partN.css` files so each part can be
read and reformatted on its own. **Every part is a self-contained, brace-balanced stylesheet** — Vite's `postcss-import` parses
each `@import`ed file independently, so an unbalanced part breaks the whole app (`Unclosed block`). The original single
`@layer utilities { ... }` block of `App-qt0aIhk0.css` is therefore repeated across the parts: `part1` holds the top-level
`@layer properties`/`theme`/`base`/`components` blocks plus the first complete `@layer utilities { ... }`; `part2`..`part7` are
each one complete `@layer utilities { ... }`; `part8` is one complete `@layer utilities { ... }` followed by top-level
`@font-face`, `@layer primer-css { ... }`, `:root`, `@property` and `@keyframes` blocks. Per the CSS cascade, same-name
`@layer` blocks append to the same layer in source order, so import order preserves the original cascade exactly. The original
unsplit copies (`App-qt0aIhk0.css`, `main-DsiH8pLb.css`, ...) are also kept verbatim in `frontend/public/assets/*.css` as static
files under their original hashed names; they are not loaded by the app.

## CSS rename map (hashed bundle name → readable domain name)

The 22 original sheets were renamed in place (T02) without touching content; split parts keep the same rename:

| Original bundle file | Current file in `original/` |
|---|---|
| `App-qt0aIhk0.css` | `app-base.part1.css` … `app-base.part8.css` |
| `main-DsiH8pLb.css` | `github-theme.part1.css`, `github-theme.part2.css` |
| `button-group-DiUIKMiU.css` | `button-group.css` |
| `katex-B-Q3nfDX.css` | `katex.css` |
| `run-CoxA8VCs.css` | `run.css` |
| `useWorkspaceRemoteHostPresentation-BkcnZlNn.css` | `workspace-remote-host.css` |
| `composer-extras-C8inzfFZ.css` | `composer-extras.css` |
| `composer-CoBxeWEg.css` | `composer.css` |
| `voiceIntroScript-QKHT4vGL.css` | `voice-intro.css` |
| `YearInReviewSnow-Cp-6J0zf.css` | `year-in-review-snow.css` |
| `comments-plugin-yirAY_9P.css` | `comments-plugin.css` |
| `App-DVxaXLQC.css` | `app-sidebar.css` |
| `DiffViewer-B4azO_hV.css` | `diff-viewer.css` |
| `StartupPermissionPrompt-t9wv_ozH.css` | `startup-permission-prompt.css` |
| `ActivityTicker-DW8PNh-p.css` | `activity-ticker.css` |
| `sidebar-section-C-jXQqG8.css` | `sidebar-section.css` |
| `MarkdownFileEditor-BzVRpXFy.css` | `markdown-file-editor.css` |
| `DiffSurfaceV4-BGsAOV3i.css` | `diff-surface.css` |
| `useConversationTaskOpener-Fs_o9AXK.css` | `conversation-task-opener.css` |
| `vendor-terminal-DkTCHfhq.css` | `vendor-terminal.css` |
| `UniverWorkbookCanvas-CloOBRRW.css` | `univer-workbook-canvas.css` |
| `launch-DhkZbs-q.css` | `launch.css` |

Only the file names changed; selectors, CSS Module hash class names (`_track_corq5_*`), custom properties, `url(...)` targets and
`@font-face`/`@layer` names are untouched. TypeScript/TSX imports reference `@/styles/original/index.css` only, so the rename is
contained in `original/index.css`.

## Import order

`original/index.css` is the single entry imported from `frontend/src/main.tsx`. It `@import`s, in order:

1. `app-base.part1.css` ... `app-base.part8.css` (in numeric order — together they reproduce the original `App-qt0aIhk0.css`,
   with the `@layer utilities` block split into 8 consecutive same-name layer blocks)
2. `github-theme.part1.css`, `github-theme.part2.css` (split at top-level rule boundaries; both independently balanced)
3. the remaining 20 sheets in the original bundle's runtime `<link rel="stylesheet">` order:
   `button-group`, `katex`, `run`, `workspace-remote-host`, `composer-extras`, `composer`, `voice-intro`,
   `year-in-review-snow`, `comments-plugin`, `app-sidebar`, `diff-viewer`, `startup-permission-prompt`, `activity-ticker`,
   `sidebar-section`, `markdown-file-editor`, `diff-surface`, `conversation-task-opener`, `vendor-terminal`,
   `univer-workbook-canvas`, `launch`
   (original names in the same order: `button-group-DiUIKMiU`, `katex-B-Q3nfDX`, `run-CoxA8VCs`,
   `useWorkspaceRemoteHostPresentation-BkcnZlNn`, `composer-extras-C8inzfFZ`, `composer-CoBxeWEg`, `voiceIntroScript-QKHT4vGL`,
   `YearInReviewSnow-Cp-6J0zf`, `comments-plugin-yirAY_9P`, `App-DVxaXLQC`, `DiffViewer-B4azO_hV`,
   `StartupPermissionPrompt-t9wv_ozH`, `ActivityTicker-DW8PNh-p`, `sidebar-section-C-jXQqG8`, `MarkdownFileEditor-BzVRpXFy`,
   `DiffSurfaceV4-BGsAOV3i`, `useConversationTaskOpener-Fs_o9AXK`, `vendor-terminal-DkTCHfhq`, `UniverWorkbookCanvas-CloOBRRW`,
   `launch-DhkZbs-q`).

Rules:
- Keep the order equal to the original bundle (`__vite__mapDeps` + runtime link order). Do not reorder without evidence from the
  original bundle.
- Do not import these sheets anywhere else; `main.tsx` imports `index.css` only.
- Part files must stay in numeric import order; a new split part would need a matching `@import` line.
- Every file must be independently parseable CSS: braces balanced (net depth 0, never negative) within each file. Never split
  inside a top-level at-rule (`@layer`, `@media`, ...) without giving each part its own closed wrapper, or re-merge the parts
  instead. After any split/edit, run `node tools/css-verify.mjs` and a Vite build.

## Theme attributes and token mapping

The original CSS keys all theming off attributes on `document.documentElement`. They must be set together or text/background
tokens resolve to empty values.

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
`--first-paint-background` before first paint) and `/first-paint-theme.css`. Both first-paint files match the bundle's copies
byte-for-byte apart from line endings (LF in `frontend/public/`).

### `data-theme-source=github` and `github-theme` mapping

Token resolution chain:

1. `@layer primer-css` blocks in `app-base` (original `App-qt0aIhk0`) define Primer values for each
   `[data-color-mode][data-light|dark-theme]` variant (`--base-color-*`, `--bgColor-*`, `--fgColor-*`, `--borderColor-*`,
   `--shadow-*`, ...).
2. Unlayered `[data-visual-refresh][data-color-mode=...][data-light|dark-theme=...]` blocks in `github-theme` (original
   `main-DsiH8pLb`) override the base grays and shadows for the visual-refresh palette.
3. Unlayered `[data-theme-source=github]` in `github-theme` maps 463 app semantic tokens onto Primer tokens
   (`--text-color-default: var(--fgColor-default)`, `--background-color-default: var(--bgColor-default)`, ...). Because this
   block is unlayered and the defaults in `app-base` live inside `@layer theme`, the mapping wins regardless of import order
   — but `data-theme-source=github` must be present on `<html>` or none of the 463 mappings apply and the page loses its colors.
4. Component utility classes in `app-base` consume the semantic tokens (`bg-default`, `text-muted`, `border-default`, ...).

The `:root,:host` block in `app-base` (`--background-color-default: var(--n-0)` etc.) belongs to the external-theme path;
`--n-*`/`--b-*`/`--true-*` primitives are not defined anywhere in the extracted bundle. The app always runs on
`data-theme-source=github`.

## Adding styles

- Do not edit the values in `original/*.css`. Those files are the original bundle's CSS, renamed and reformatted only
  (whitespace/line breaks); any change to a selector, value, token or rule count is a fidelity bug.
- Do not add new colors, spacing, radii, shadows or fonts. New styles must consume existing semantic tokens
  (`var(--background-color-*)`, `var(--text-color-*)`, `var(--border-color-*)`, `var(--radius-*)`, `var(--shadow-*)`,
  `var(--spacing)`, ...). Defining new token names is forbidden.
- Prefer reusing the original compiled utility classes and CSS Module class names (see `docs/research/03-design-system.md` §7);
  component-local styles, when truly needed, belong next to the component (e.g. `src/features/<domain>/*.css`), not in
  `styles/original/`.
- Do not override an original global class from component CSS and do not create `*fix.css` override sheets.

## Formatting convention (readable rewrite)

The original CSS was shipped minified on one line. It was reformatted by a deterministic pretty-printer with no semantic change:

- one declaration per line, 2-space indent per nesting level;
- opening `{` ends the selector line (`selector {`), closing `}` on its own line aligned with the rule;
- one blank line between sibling rules/blocks;
- nested at-rules (`@media`, `@supports`, `@layer`, `@keyframes`, ...) indent their inner rules recursively;
- `@keyframes` frames (`0%`, `to`, `from`) are treated the same way: `{` on the frame line, declarations indented;
- selectors keep their original text (no selector rewriting, no splitting of comma lists that were on one line, no added spaces
  inside attribute selectors or `:not(...)`); only line breaks and indentation are added;
- declarations are written as `prop: value` with one space after the colon (uniform across all files); the two source-mandated
  exceptions are left untouched: empty custom properties `--lightningcss-dark:;` and `--univer-tw-pan-x: ;`;
- property/value text is otherwise preserved character for character, including escapes (`.\!h-4`, `.size-\[76px\]`),
  `!important`, `url(...)`, strings, data URIs, comments and their order; long values (e.g. KaTeX `src:` data URIs) stay on one
  line;
- CSS Modules hash class names (`_track_corq5_*`), custom properties and `@font-face`/`@layer` names stay exactly as in the
  source; no identifier is renamed for CSS;
- the `@layer utilities {` / `}` wrapper lines added when making the App parts self-balanced sit at column 0 and the wrapped
  rules keep their existing indentation; `part1` has `}@layer utilities {` on one line where the `@layer components` block closes.

Semantic verification: strip comments and all whitespace outside strings from before and after; the token streams must be
identical. For the split App parts the verifier first performs a layer-aware normalization: consecutive top-level
`@layer utilities { ... }` blocks are merged back into one before comparing with the original `App-qt0aIhk0.css` from git HEAD.
The verifier and the full rule list live in `docs/CSS-REWRITE.md` and `tools/css-verify.mjs` (maintained by the CSS
verification member). In addition, every file must stay brace-balanced on its own: scan each file's brace depth (net 0, never
negative) and confirm with a Vite build, because `tools/css-verify.mjs` compares concatenated logical stylesheets and does not
by itself prove each part parses standalone.

## Fonts and icon assets (`frontend/public`)

All static assets are copied from the extracted bundle at their original paths; CSS `url(...)` references resolve against
`frontend/public/`.

| Path | Contents |
|---|---|
| `frontend/public/assets/` | fonts referenced by CSS (Monaspace Neon latin/full 400-700 woff2+woff, Mona Sans 500 woff2+woff, KaTeX_* woff2/woff/ttf; KaTeX_Size3 is an inline data URI), 19 images/SVG (agent-*, cloud*, codespaces-*, corner-down-left-*, mona-cooking, invitation-*, overview-artwork-*, custom-sidebar-sections, 128x128), `invertocat-wave-DMKmGklN.glb` (onboarding wave canvas) and the verbatim original CSS copies under their original hashed names |
| `frontend/public/app-icons/` | 34 app icons (`cursor.png`, `vscode.svg`, `zed.png`, ...) |
| `frontend/public/canvas-icons/` | 7 canvas icons (`browser.png`, `editor.png`, `excel.svg`, `gists.png`, `powerpoint.svg`, `terminal.png`, `word.svg`) |
| `frontend/public/connector-icons/` | 8 connector SVGs (`atlassian`, `google-docs`, `linear`, `vercel`, ...) |
| `frontend/public/mcp-icons/` | 37 MCP icons (35 png + `foundry`/`power-bi` svg) |
| `frontend/public/model-icons/` | 26 provider icons (13 providers x light/dark svg) |
| `frontend/public/universe-connectors/` | 20 universe connector icons (17 svg + 3 png) |
| `frontend/public/featured-assets/` | 17 featured card/icon assets |
| `frontend/public/images/universe/` | universe artwork (`green.png`, ...) |
| `frontend/public/icons/` | tray icons (`tray-icon.png`, `tray-icon-light.png`) |
| `frontend/public/favicon.png`, `first-paint-theme.js`, `first-paint-theme.css` | favicon and first-paint theme bootstrap |

The `@font-face` rules themselves are in `original/app-base.part*.css` (Monaspace Neon, Mona Sans) and `original/katex.css`
(KaTeX). Typed access helpers (icon components, URL builders, font stacks) are in `frontend/src/assets/` (`@/assets`), documented
in `frontend/src/assets/README.md`.

Audit (T07, 2026-12-29): all 80 distinct non-`data:` `url(...)` targets across `original/*.css` exist under `frontend/public/`,
all 162 URLs produced by `frontend/src/assets/publicAssets.ts` resolve, and `frontend/index.html` references only local files
that exist (`/favicon.png`, `/first-paint-theme.js`, `/first-paint-theme.css`, `/src/main.tsx`).

## References

- `frontend/src/styles/original/README.md` — per-file inventory and load order
- `docs/subsystems/03-css-formatting.md` — subsystem registry for the CSS readable rewrite
- `docs/research/03-design-system.md` — token summary, theme attributes, class naming conventions, asset audit
- `docs/CSS-REWRITE.md` — rewrite rules and verification workflow
- `tools/css-verify.mjs` — semantic equivalence checker
