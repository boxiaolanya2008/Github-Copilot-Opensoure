# Research 40 — Icons, fonts, themes and syntax catalogues

Source slice: `github-app-no-soure/files/github-exe-extracted/` (read-only data). All counts below were measured from
`_report.json` and directory listings at research time.

## 1. Source inventory

| Category | Location | Count | Notes |
|---|---|---:|---|
| Asset directory total | `assets/` | 1687 | 1567 JS chunks, 22 CSS, fonts, media, HTML entry files |
| Language grammar chunks | `assets/` | 22 with `displayName` | Loaded by `syntax.worker-CJ3ma3Xm.js`; 23rd reference is `shikiTheme` |
| Theme chunks | `assets/` | 65 | Shiki/TextMate themes carrying `colors` + `tokenColors` JSON |
| Brand fonts | `assets/` | 17 | Mona Sans 500, Monaspace Neon 400/400i/500/600/700 (woff2 + woff + latin subsets) |
| KaTeX fonts | `assets/` | 59 | Math rendering fonts used by the markdown/KaTeX pipeline |
| Tray icons | `icons/` | 2 | `tray-icon.png`, `tray-icon-light.png` |
| Canvas icons | `canvas-icons/` | 7 | browser, editor, excel, gists, powerpoint, terminal, word |
| Featured assets | `featured-assets/` | 17 | Azure / Figma / Playwright / Security / WorkIQ cards and icons |
| Connector icons | `connector-icons/` | 8 | atlassian, google-docs/drive/sheets/slides, linear, onedrive, vercel |
| Model icons | `model-icons/` | 26 | 13 providers × light/dark SVG variants |
| MCP icons | `mcp-icons/` | 37 | MCP server logos (png/svg) |
| Universe connectors | `universe-connectors/` | 20 | airtable … slack |
| App icons | `app-icons/` | 34 | external terminal/IDE icons (vscode, cursor, zed, iterm, …) |
| Images | `images/universe/` | 8 | colour variants and MONA artwork |
| Root | `/` | 3 | `favicon.png` (32×32), `vite.svg`, `first-paint-theme.{css,js}` |

### Grammar chunks

`angular-html`, `c`, `cpp`, `css`, `glsl`, `graphql`, `haml`, `html`, `java`, `javascript`, `json`, `jsx`, `lua`, `r`,
`regexp`, `scss`, `shellscript`, `sql`, `tsx`, `typescript`, `xml`, `yaml`. Additional alias re-exports without a
`displayName` also import the worker (`jsx`, `tsx`, `lua`, `r`, `sql`, `css`, `javascript` duplicates).

Export shape: `import { t as wrapper } from "./syntax.worker-*.js"; var t = wrapper({ default: () => n }); n = [
Object.freeze(JSON.parse('{"displayName":"TypeScript","name":"typescript","patterns":..., "scopeName":"source.ts",
"aliases":["ts","cts","mts"]}')) ]`. Grammars are TextMate JSON, lazily wrapped for the worker.

### Theme chunks

Export shape: `var e = Object.freeze(JSON.parse('{"colors":{ "activityBar.background":..., "editor.background":... },
"tokenColors":[...], "name":"github-light", "type":"light" }'))`. Example values: `github-light` `#ffffff` / `#24292e`;
`github-light-default` `#ffffff` / `#1f2328`; `github-dark-default` `#0d1117` / `#e6edf3`; `github-dark-dimmed`
`#22272e` / `#adbac7`; `catppuccin-mocha` `#1e1e2e` / `#cdd6f4`; `gruvbox-dark-medium` `#282828` / `#ebdbb2`; `nord`
`#2e3440` / `#d8dee9`; `one-dark-pro` `#282c34` / `#abb2bf`; `dracula` `#282A36` / `#F8F8F2`; `tokyo-night` `#1a1b26` /
`#a9b1d6`; `solarized-dark` `#002B36` / `#839496`. Source type for `horizon-bright` is `dark` although its background
is `#FDF0ED`; the rebuild classifies it as `light`. `github-dark-dimmed` is classified as `dimmed`.

### Fonts

- `MonaspaceNeon-{Regular,Italic,Medium,SemiBold,Bold}-*.woff2` (full family) plus `monaspace-neon-latin-*{400,500,600,700}-{normal,italic}.{woff2,woff}`.
- `mona-sans-latin-500-normal-*.{woff2,woff}` used for display/title text.
- `mona-sans-latin-500-normal-SULcqczF.js` is a JS-wrapped font loader chunk, not a font binary.

### vendor-* vs dist-*

`vendor-*` chunks (e.g. `vendor-react`, `vendor-markdown`, `vendor-mermaid`, `vendor-terminal`, `vendor-elk`) are
third-party libraries bundled as chunks; `dist-*` chunks are lazily loaded ESM bundles from the embedded terminal/editor
integrations (xterm addons, editor workers). Neither belongs to the icon/theme/syntax slice; they are recorded here only
to disambiguate them from the asset catalogue.

### First-paint theme

`first-paint-theme.js` is a parser-blocking script reading `localStorage['copilot.first-paint-theme.v2']` with
`{ themeName, mode: 'light'|'dark'|'system', appearance: { source: 'github'|'external' }, backgrounds: { light, dark } }`
and setting `color-scheme`, `data-theme-tone`, `--first-paint-background`. The existing `frontend/src/app/theme.ts`
already models this contract with `copilot-rebuild.theme` storage + `copilot.first-paint-theme.v2` snapshot.

## 2. Rebuild decisions

- **No binary copying**: woff/ttf/glb/mp4/large PNG are not copied. Fonts use `@font-face` with `local()` lookups and a
  system stack fallback. All original names are recorded in `frontend/src/assets/manifest.json`.
- **Languages**: `shared/src/syntax/catalog.ts` exposes 92 `LANGUAGES` entries (`{ id, name, aliases, extensions }`):
  the 22 grammar ids from the bundle plus common languages referenced by the editor/autocomplete surfaces (python,
  rust, go, ruby, php, csharp, markdown, dockerfile, toml, …). Helpers: `resolveLanguage`, `detectLanguageFromPath`.
- **Themes**: `THEMES` contains all 65 bundle themes as `{ id, name, type, background, foreground }` with
  `themesByTone`, `isDarkTheme`, `defaultThemeForTone`, `resolveTheme`.
- **Tokenizer**: dependency-free lexer in `shared/src/syntax/tokenizer.ts` with per-language profiles (comments, block
  comments, string delimiters, keywords, case-insensitivity, doubled-quote and raw-string handling). Emits
  `Token { type, text }` where type is `comment | string | number | keyword | operator | identifier | punctuation | whitespace`,
  plus `tokenizeLines` for line-oriented renderers and `getLanguageKeywords`.
- **Icons**: 89 inline SVG components in `frontend/src/assets/icons.tsx` with shared `IconProps { size?, className?, title? }`,
  kebab-case `Icon` map, `IconGlyph` by name; Lucide-style 24px grid, 1.75 stroke, currentColor.
- **Branding**: font stacks, brand font metadata, icon-name catalogues for connector/universe/model/MCP/app/featured/
  universe/tray groups, plus `CopilotMark`, `CopilotLogo`, `CopilotWordmark`.
- **Themes UI**: `frontend/src/features/themes/index.tsx` provides `ThemeProvider`, `useTheme`, `ThemePicker`
  (light/dark/system + optional named theme grid) and `ThemePreviewCard`, wired to `copilot-rebuild.theme` (mode),
  `copilot-rebuild.theme-name` (named theme), `data-theme`, `data-theme-name`.

## 3. Gaps and follow-ups

- The tokenizer does not parse nested template expressions, regex literals, HTML tag internals or markdown structure;
  it is intended for lightweight highlighting where full TextMate grammars are unavailable without the source worker.
- Theme entries carry background/foreground only; full `colors`/`tokenColors` maps from the 65 chunks are not
  reproduced. Syntax token colours come from the CSS variables in `frontend/src/assets/styles.css` (light/dark).
- Model/MCP/connector/app icon bitmaps are catalogued by name only; the UI falls back to text labels or inline glyphs.
