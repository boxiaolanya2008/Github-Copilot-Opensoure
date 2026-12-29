# Subsystem 40 — Assets, themes and syntax catalogues

Owner: worker-40 (T40). Research notes: [research/40-assets-themes.md](../research/40-assets-themes.md).

## Modules

| Path | Responsibility |
|---|---|
| `shared/src/syntax/catalog.ts` | `LANGUAGES` (92 entries), `THEMES` (65 entries), lookup/detection helpers |
| `shared/src/syntax/tokenizer.ts` | `tokenize`, `tokenizeLines`, `getLanguageKeywords` |
| `shared/src/syntax/index.ts` | Public barrel for the syntax package |
| `frontend/src/assets/icons.tsx` | Inline SVG icon set (`Icon` map, `*Icon` components, `IconGlyph`, `IconProps`) |
| `frontend/src/assets/branding.ts` | Brand constants, font stacks/faces, source icon-name catalogues |
| `frontend/src/assets/Logo.tsx` | `CopilotMark`, `CopilotLogo`, `CopilotWordmark` |
| `frontend/src/assets/styles.css` | Font-face fallbacks, font utilities, `.icon`, syntax token CSS variables |
| `frontend/src/assets/manifest.json` | Original asset names per category and counts |
| `frontend/src/features/themes/index.tsx` | `ThemeProvider`, `useTheme`, `ThemePicker`, `ThemePreviewCard` |
| `frontend/src/features/themes/themes.css` | Picker, card and swatch styles |

## Contracts

### Syntax (`@shared/syntax` in the frontend, `@copilot-rebuild/shared/syntax` in packages)

```ts
interface SyntaxLanguage { id: string; name: string; aliases: readonly string[]; extensions: readonly string[] }
interface SyntaxTheme { id: string; name: string; type: 'light' | 'dark' | 'dimmed'; background: string; foreground: string }
type TokenType = 'comment' | 'string' | 'number' | 'keyword' | 'operator' | 'identifier' | 'punctuation' | 'whitespace';
interface Token { type: TokenType; text: string }

tokenize(code: string, language?: string): Token[]
tokenizeLines(code: string, language?: string): Token[][]
getLanguageKeywords(language: string): readonly string[]
resolveLanguage(identifier): SyntaxLanguage | undefined
detectLanguageFromPath(filePath): SyntaxLanguage | undefined
resolveTheme(id): SyntaxTheme | undefined
themesByTone(type): readonly SyntaxTheme[]
defaultThemeForTone('light' | 'dark'): SyntaxTheme
```

Token text concatenation always reproduces the original input. Unknown languages fall back to a generic C-like profile
(`//`, `#` comments; `/* */` blocks; `"`, `'`, `` ` `` strings). `whitespace` tokens are preserved so renderers can
reconstruct layout; `tokenizeLines` splits on `\n` and drops the newline characters.

### Icons

`IconProps { size?: number | string; className?: string; title?: string }` extends `SVGProps<SVGSVGElement>` (minus
`children`/`title`). With `title`, the SVG gets `role="img"` and `aria-label` plus a `<title>`; otherwise it is
`aria-hidden`. Default size 16, `viewBox="0 0 24 24"`, `stroke="currentColor"`, `fill="none"`, classes `icon` plus any
`className`. `Icon` is a `const` map of 89 kebab-case names (`'git-pull-request'`, `'chevron-down'`, `'sparkle'`, …) to
components; `IconGlyph` renders by name; `ICON_NAMES` lists all keys.

### Themes UI

- Storage: `localStorage['copilot-rebuild.theme']` holds `'light' | 'dark' | 'system'` (shared with `@/app/theme`);
  `localStorage['copilot-rebuild.theme-name']` holds the named editor theme id (default `github-light-default` /
  `github-dark-default` by resolved tone).
- DOM: `data-theme` and `data-theme-tone` set to resolved `'light' | 'dark'` by `@/app/theme`; `data-theme-name` and
  `--theme-editor-background` / `--theme-editor-foreground` set by the theme controller.
- `ThemeProvider` is optional: `useTheme()` falls back to a local controller if no provider is mounted.
- `ThemePicker`: `{ className?, showNamedThemes?, modes?, onModeChange? }`; Light/Dark/System segmented control with
  `role="radiogroup"`/`role="radio"`; named theme grid filtered to the resolved tone.
- `ThemePreviewCard`: `{ theme, selected?, onSelect?, className? }`; renders a button with `role="option"` when
  selectable, otherwise a static card.

### Branding and assets

`BRAND`, `FONT_STACKS`, `BRAND_FONT_FACES`, `CANVAS_ICON_NAMES`, `CONNECTOR_ICON_NAMES`, `UNIVERSE_CONNECTOR_NAMES`,
`MODEL_PROVIDER_IDS`, `modelIconName`, `MODEL_PROVIDER_LABELS`, `MCP_ICON_NAMES`, `APP_ICON_NAMES`,
`FEATURED_ASSET_NAMES`, `UNIVERSE_IMAGE_NAMES`, `TRAY_ICON_NAMES`, `toDisplayLabel`, `isModelProviderId`.

Import surface: `import { IconGlyph, SparkleIcon, FONT_STACKS } from '@/assets';` loads `styles.css` as a side effect.
`@/assets/index.ts` re-exports `icons`, `branding` and `Logo`.

## Verification

- `npx tsc --noEmit -p shared` — no errors in `shared/src/syntax/**`.
- `npx tsc --noEmit -p frontend` — no errors in `frontend/src/assets/**` or `frontend/src/features/themes/**`
  (remaining project errors belong to other in-progress slices).
- Tokenizer smoke test: `tokenize("// hi\nconst x: number = 42;", "ts")` yields comment/keyword/identifier/operator/number/punctuation
  tokens; `SELECT * FROM users -- c` (sql) marks `SELECT`, `FROM` as keywords; shell `# comment` after whitespace is a comment.

## Constraints and known limits

- No binary assets are copied; `manifest.json` records names and purposes.
- Named theme entries include only background/foreground colour and tone, not the full `colors`/`tokenColors` maps.
- The lexer is deliberately lightweight: no nested template interpolation, regex-literal detection, HTML tag internals or
  markdown structure; keyword tables cover the major languages and fall back to a shared literal set.
