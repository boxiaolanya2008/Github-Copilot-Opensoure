# 03 — Design System, Theming & Shared UI Primitives

Research slice for task T03 (`worker-03`). Source material: `github-app-no-soure/files/github-exe-extracted/assets/`
(read-only data; all identifiers redesigned for the reconstruction).

## 1. Scope & examined files

| Source file | Size | Role / what was extracted |
|---|---:|---|
| `App-qt0aIhk0.css` | 828 KB | Tailwind v4.3.3 output for the desktop shell: `@layer properties` custom-property reset, `--spacing: .25rem`, radius scale, control tokens (`--control-*`), typography leading/font stacks, floating shadow tokens, base color ramps (`--base-color-*`), neutral scale `--base-color-neutral-0..13` in light and dark variants |
| `main-DsiH8pLb.css` | 96 KB | GitHub visual-refresh theme blocks (`[data-visual-refresh][data-theme-source=github][data-color-mode=light|dark]`), surface fill tokens (`--surface-fill-floating/overlay/nested/palette`), elevation ring colors, semantic Primer aliases (`--bgColor-*`, `--fgColor-*`, `--borderColor-*`, `--control-*`, `--text-color-*`, `--background-color-*`) |
| `App-DVxaXLQC.css` | 7.6 KB | Sidebar row radius rules (`[data-sidebar-row]{border-radius:6px}`), bulk-selection row radius joining |
| `composer-CoBxeWEg.css`, `composer-extras-C8inzfFZ.css` | 1.1 KB / 18 KB | Composer surface styling (owned by T09; referenced for radius/border conventions) |
| `DiffSurfaceV4-BGsAOV3i.css`, `DiffViewer-B4azO_hV.css` | 14.7 KB / 1.1 KB | Diff surface styling (owned by T12; uses danger/success soft tokens) |
| `button-group-DiUIKMiU.css`, `scroll-fade` consumers, `sidebar-section-*.css` | small | Segmented button group, ScrollFade mask, sidebar section |
| `katex-B-Q3nfDX.css`, `UniverWorkbookCanvas-*.css`, `vendor-terminal-*.css`, `run-*.css`, `launch-*.css`, `voiceIntroScript-*.css`, `comments-plugin-*.css`, `MarkdownFileEditor-*.css`, `YearInReviewSnow-*.css`, `StartupPermissionPrompt-*.css`, `ActivityTicker-*.css`, `useConversationTaskOpener-*.css`, `useWorkspaceRemoteHostPresentation-*.css` | 4 KB–85 KB | Feature/vendor CSS; scanned for tokens and conventions only |
| `firstPaintTheme-DCN5lDeJ.js`, `firstPaintThemeSync-B4gq1ivk.js` | small | Theme persistence key `copilot.first-paint-theme.v2`, validation, DOM attributes, `--first-paint-background` |
| `useColorMode-DnWLmBiW.js` | — | Resolves `system`/`light`/`dark`, injects external theme CSS, probes terminal palette tokens |
| `ThemeModeControl-BrayM4wY.js` | — | Segmented control with options `System`, `Light`, `Dark` |
| `ThemeColorSwatches-Cp6p3Leq.js` | — | Theme preview cards driven by `--theme-preview-*` variables |
| `themeColorResolver-BoguscR3.js` | — | sRGB parsing/lerp/mix helper for Invertocat palette derivation from CSS variables |
| `themeAppearanceChange-CElw14eC.js`, `themeStore-y4OabZ9G.js` | — | Theme store selectors; appearance change detection (`cssResolveTick`, `activeTone`, `previewingTheme`, `previewImage`) |
| `material-theme*.js` (4 chunks) | — | Bundled editor color themes (Material theme JSON) used by code editors |
| `icons-BkU4bVZY.js` | 124 KB | Lucide-derived icon registry; 308 named icons (`name: "kebab-case"` + SVG node tuples) re-exported through obfuscated letters |
| `button-KaFvIeLA.js`, `icon-button-*.js` | — | Button sizes `small/medium/large`, pending-reason tooltip, tooltip-driven keyboard hints; icon button sizes `xsmall/small/medium/large` (icon px 12/16/16/20) |
| `input-QySnxoao.js` | — | Input sizes: `small` h-7/px-2/body-small, `medium` h-8/px-3/body-ui, `large` h-10/px-3.5/body-medium |
| `field-*.js`, `select-*.js`, `select-panel-*.js`, `label-select-panel-*.js` | — | Field label/hint/validation wiring, native select + floating listbox panel |
| `dialog-CP2EMjCe.js`, `dialog-backdrop-bKv1Sglq.js` | — | Dialog widths: `small` 296px, `medium` 320px, `large` 480px, `xlarge` 640px, `xxlarge` 1024px; heights `small` 296, `medium` 420, `large` 480, `xlarge` 560, `auto`; positions `center`, `left` drawer, `right` drawer |
| `tooltip-C0RqIly-.js` | — | Floating-ui based tooltip/popover primitives (`z-dialog`), hover-intent delay ~100 ms |
| `toast-*.js`, `copyAndToast*.js` | — | Toast queue with `add/close/update/promise`, default timeout 5000 ms, max stack 8, enter/exit animation 1200/300 ms |
| `menu-*.js`, `context-menu-*.js`, `popover-*.js` | — | Dropdown menu, context menu and popover primitives |
| `avatar-*.js`, `spinner-*.js`, `skeleton-*.js`, `accordion-*.js` | — | Avatar initial/fallback, spinner, skeleton shimmer, accordion |
| `ScrollFade-*.js`, `button-group-*.js`, `checkbox-group-*.js`, `slider-*.js` | — | Scroll edge fade, segmented button group, checkbox group with mixed state, slider |
| `status-badge-*.js`, `inline-banner-*.js`, `empty-state-*.js`, `error-state-*.js`, `action-list-*.js`, `toolbar-trigger-*.js` | — | Status badge styles, inline banner tones `info/warning/error`, empty state sizes `small/medium` with border/rounded variants, error state (`title`, `description`, `actionLabel`, `onAction`), action-list anatomy |
| `first-paint-theme.*` | n/a | No standalone `first-paint-theme.css` exists in the extracted assets; first-paint background is set through `--first-paint-background` by the JS entry |

## 2. Architecture & behavior

- **Styling engine**: the original bundle is Tailwind CSS v4 utility output plus a large set of semantic CSS
  custom properties. Our reconstruction replaces utilities with a small hand-authored system:
  `tokens.css` (variables) → `base.css` (reset, typography, focus, scrollbars, shell baseline) →
  `components.css` (`ui-*` component classes). Feature owners add `feat-*` classes in their own CSS and
  shell owners use `shell-*`.
- **Theme switching**: mode (`system` / `light` / `dark`) is resolved to a concrete tone; the root element
  receives `data-theme="light" | "dark"` and `color-scheme` follows it. The original additionally sets
  `data-theme-source`, `data-color-mode`, `data-light-theme` / `data-dark-theme`, `data-theme-tone`,
  `data-high-contrast`, `data-color-vision-profile`, `data-visual-refresh` and `data-visual-mode` for the
  GitHub visual refresh and external theme variants. Our app standardises on `data-theme` (baseline contract),
  with `copilot-rebuild.theme` in `localStorage`.
- **Appearance preview**: `ThemeColorSwatches` renders a miniature app mock (sidebar, content panel, gutter,
  ANSI lines) using `--theme-preview-bg`, `--theme-preview-fg`, `--theme-preview-contrast-fg`,
  `--theme-preview-{red,yellow,green,cyan,blue,magenta}`. Our token names keep the semantic equivalents
  (`--bg`, `--fg`, `--accent`, `success/warning/danger/purple`).
- **Terminal palette bridge**: `useColorMode` creates an off-screen probe to read resolved colors of
  `--terminal-palette-*` tokens so xterm can inherit the active theme. Out of scope for T03 (owned by T11).
- **Icons**: Lucide-style 24×24 stroke icons (`fill="none"`, `stroke="currentColor"`, `stroke-width="2"`),
  with a helper that converts PascalCase names to kebab-case. 308 icons appear in the asset (see §7).
- **Motion**: short transitions (100–240 ms) on hover/focus/background, `ease-out` for entrances and
  `ease-in-out` for toggles; dialogs fade + scale from 0.98; menus slide 4 px; toasts slide 8 px; shimmer
  for skeletons; reduced-motion media query disables all animation.

## 3. UI primitives catalog

| Primitive | Source chunk(s) | Variants / props observed | States & a11y |
|---|---|---|---|
| Button | `button-KaFvIeLA.js` | sizes small/medium/large; leading/trailing icons; pending/loading state with tooltip reason; block; keyboard hint | disabled, hover, active, focus-visible; native `<button>` |
| IconButton | `icon-button-*.js` | sizes xsmall/small/medium/large; ghost/solid; active toggle | requires accessible label (`aria-label`), `aria-pressed` when toggled |
| Input / Textarea | `input-QySnxoao.js` | sizes small (28px) / medium (32px) / large (40px); invalid; leading icon; textarea autogrow in composer | `aria-invalid`, focus ring, disabled, placeholder contrast |
| Field | `field-*.js`, `field-requirement-*.js` | label, requirement marker (`*`), description/hint, validation error, optional marker | `label[for]`, `aria-describedby`, error `role="alert"` |
| Select / SelectPanel | `select-*.js`, `select-panel-*.js` | native select + custom listbox panel with search | listbox roles in original; reconstruction uses native `<select>` for reliability |
| Switch | `switch` styles in App CSS | on/off, small, labelled | `role="switch"`, `aria-checked` |
| Badge / StatusBadge | `status-badge-*.js` | neutral, accent, success, warning, danger, purple; dot; outline | decorative text, optional dot |
| Avatar | `avatar-*.js` | image or initials fallback, square/round, sizes xs–xl | `role="img"`, `aria-label`; `img` alt |
| Spinner | `spinner-*.js` | inline, small/medium/large, with label | `role="status"`, visually hidden label |
| Skeleton | `skeleton-*.js` | line, circle, custom width/height, shimmer | `aria-hidden` |
| Card | layout pattern in `App-*.css` | padding none/sm/md/lg, interactive, selected, header with title/subtitle/actions | interactive cards become keyboard-activatable |
| PageHeader / SectionTitle | page shells | title, subtitle/description, breadcrumb, icon, actions | single `h1` per page header |
| EmptyState | `empty-state-Dikz8teJ.js` | size small/medium, border, roundedTop/Bottom, centered | non-interactive container, optional action |
| ErrorState | `error-state-C1TrJJCN.js` | title, description, action label + callback, custom children | `role="alert"` |
| Banner | `inline-banner-Cc-JoiX_.js` | tones info/warning/error(+success), title, icon, actions, dismissible | `role="status"` / `role="alert"` for danger |
| Dialog | `dialog-CP2EMjCe.js`, `dialog-backdrop-bKv1Sglq.js` | widths sm/md/lg/xl (296/320/480/640/1024 desktop, capped to viewport in reconstruction), trigger variants, footer actions | `role="dialog"`, `aria-modal`, labelled by title, Escape + backdrop close, scroll lock |
| Tabs | tab patterns in App CSS | underline / pills, icon, count, disabled | `role="tablist"`, `role="tab"`, `aria-selected` |
| Accordion | `accordion-BKLkmnUX.js` | single/multiple open, subtitle, chevron rotation | `aria-expanded`, `aria-controls`, region labelled by trigger |
| DataTable | table surfaces across pages | columns (header, render, width, align, sort), loading, empty message/state, row click, selected row, dense | `aria-sort` on sortable headers |
| Tooltip | `tooltip-C0RqIly-.js` | sides top/bottom/left/right, delay (default 150 ms), disabled | appears on hover/focus, `role="tooltip"` |
| Menu | `menu-*.js`, `context-menu-*.js` | items with icon, shortcut, danger, disabled, divider, label; align start/end | `aria-haspopup="menu"`, `aria-expanded`, `role="menu"/"menuitem"`, Escape/outside click |
| Toast / ToastStack | `toast-*.js` | tones info/success/warning/error, title, message, action, close, duration (default 5000 ms) | `role="status"` / `alert`, live region on stack |
| ScrollFade | `ScrollFade-Ce9dcuJd.js` | top/bottom/start/end fade with adjustable ramp | CSS mask utility `.ui-scroll-fade` |
| ButtonGroup | `button-group-*.js` | segmented controls (reused by theme mode control) | reconstructed through `Tabs` pills variant / button styles |
| Slider, CheckboxGroup | `slider-TDcdq1-v.js`, `checkbox-group-CyVZZZ3t.js` | range input, checkbox group with mixed state | native inputs when needed; not in required export list |
| ActionList | `action-list-CgTfXmlt.js` | Root, Item, Group, GroupHeading, Divider, Label, Description, LeadingVisual, TrailingVisual, LeadingAction, TrailingAction, LinkItem | rendered with `Menu` items or custom lists |

User-visible copy sampled from these chunks: `System`, `Light`, `Dark`; error-state default action label passed
by callers; banner and toast text are caller-provided. Our defaults: `Loading…`, `No data yet`,
`Something went wrong`, `Try again`, `Optional`, `On`/`Off`, `Close dialog`, `Dismiss notification`.

## 4. State & persistence

| Key / store | Shape | Notes |
|---|---|---|
| `localStorage['copilot.first-paint-theme.v2']` | `{ themeName: string, imageThemeBackground?: '#rrggbb', mode: 'light'\|'dark'\|'system', backgrounds: Record<tone, string>, appearance: { source: 'github', variants: { light, dark }, colorVisionProfile? } \| { source: 'external', visualMode, colorVisionProfile? } }` | Validated on read (`mode`, hex color regex, variant regex `light(_high_contrast)?` / `dark(_dimmed)?(_high_contrast)?`); applied before React paints |
| `localStorage['copilot-rebuild.theme']` | `'system' \| 'light' \| 'dark'` | Reconstruction baseline key used by `App.tsx`; mirrored by settings (T06) |
| React theme store (`themeStore`, `useThemeStore`) | active tone, preview theme, preview image, css resolve tick | Selectors exposed through `store-BUnuLOjE.js`; reconstruction state lives in `stores/appStore.ts` / `settingsStore` |
| CSS variable `--first-paint-background` | hex color | Inline on `<html>` to prevent white flash |

## 5. RPC / native commands

No design-system component calls the WebSocket directly. Theme preference persistence is local; the settings
surface (`T06`) may sync `appearance.theme` through `settings.update`. External theme CSS injection used a
native capability in the original; not required for the reconstruction.

## 6. Data schemas & types

```ts
type ThemeMode = 'system' | 'light' | 'dark';
type ResolvedTheme = 'light' | 'dark';
interface StoredThemePreference {
  themeName: string;
  mode: ThemeMode;
  imageThemeBackground?: string;
  backgrounds: Partial<Record<ResolvedTheme, string>>;
  appearance: { source: 'github'; variants: { light: string; dark: string }; colorVisionProfile?: string | null }
    | { source: 'external'; visualMode?: string | null; colorVisionProfile?: string | null };
}
```

Component prop types are exported from `frontend/src/components/ui/index.tsx` (`ButtonProps`, `DialogProps`,
`DataTableColumn<T>`, etc.).

## 7. Design tokens & CSS architecture

### Extracted values

- **Neutral scale** (`--base-color-neutral-0..13`), light: `#ffffff, #f6f8fa, #eff2f5, #e6eaef, #e0e6eb,
  #dae0e7, #d1d9e0, #c8d1da, #818b98, #59636e, #454c54, #393f46, #25292e, #1f2328`; dark: `#0d1117, #151b23,
  #212830, #262c36, #2a313c, #2f3742, #3d444d, #656c76, #9198a1, #b7bdc8, #d1d7e0, #e6edf3, #f0f6fc, #ffffff`.
- **Radii**: tiny `.125rem` (2px), small `.25rem` (4px), compact `.375rem` (6px), medium `.5rem` (8px),
  large `.75rem` (12px), full `624.938rem` (pill). Reconstruction keeps these plus `--radius-xl: 16px`.
- **Spacing unit**: `--spacing: .25rem` → 4px grid (`--space-1` 4px … `--space-8` 48px).
- **Typography**: sans `-apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif`;
  display `"Mona Sans"`; mono `"Monaspace Neon", ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace`.
  Weights 400/500/600. Leading tokens: body-ui `1.25rem`, body-small `1.6666`, caption `1.3333`, title-small `1.5`.
  Sizes in baseline scale: 11/12/13/14/16/20/26/32 px.
- **Controls**: small 28px (h-7), medium 32px (h-8), large 40px (h-10); icon buttons 24/28/32px.
- **Shadows**: `--shadow-floating-small: 0 0 0 1px ring, 0 6px 12px -3px depth, 0 6px 18px 0 depth`;
  `--shadow-floating-medium: 0 0 0 1px ring, 0 8px 16px -4px, 0 4px 32px -4px, 0 24px 48px -12px, 0 48px 96px -24px`;
  large: `0 0 0 1px #454c54, 0 40px 80px 0 #25292e3d` (light) / `#3d444d, #010409` (dark).
- **Motion**: `--ease-in: cubic-bezier(.4,0,1,1)`, `--ease-out: cubic-bezier(0,0,.2,1)`,
  `--ease-in-out: cubic-bezier(.4,0,.2,1)`; transitions 100/160/240 ms in reconstruction.
- **Elevation surfaces**: `--surface-fill-floating` `#fff` / `#191a1c`; `--surface-fill-nested` `#fff` / `#1f2122`;
  `--surface-fill-palette` `#f7f8f8`.
- **Dialog sizes**: 296 / 320 / 480 / 640 / 1024 px widths; 296 / 420 / 480 / 560 / auto heights.

### Reconstruction token architecture (`frontend/src/styles/`)

| File | Contents |
|---|---|
| `tokens.css` | Font stacks/weights, type scale, spacing grid, radii, control sizes, z-index layers, motion, neutral scale, light/dark semantic tokens (`--bg*`, `--border*`, `--fg*`, `--accent*`, `--success*`, `--warning*`, `--danger*`, `--purple*`, `--info*`, `--skeleton*`, `--focus-ring`, `--shadow-*`, selection) |
| `base.css` | Reset, body typography, selection, focus-visible, KBD, scrollbars, `.ui-visually-hidden`, `.ui-scroll-fade`, reduced-motion, plus baseline `shell-*` / page utility classes |
| `components.css` | All `ui-*` component styles: buttons, icon buttons, inputs/textarea/select/field/switch, badge/avatar/spinner/skeleton, card, page/section headers, banner, empty/error states, dialog, tabs, accordion, table, tooltip, menu, toast |
| `index.css` | Imports the three sheets in cascade order |

Class naming convention: `ui-<block>`, `ui-<block>--<variant|size>`, `ui-<block>-<element>`, state modifiers
`is-active`, `is-open`, `is-selected`, `is-invalid`, `is-loading`. Shell uses `shell-*`, feature slices use `feat-*`.

### Icon inventory (308 lucide icons in `icons-BkU4bVZY.js`)

Full list grouped by domain:

- **Navigation/chevrons**: `arrow-down`, `arrow-down-a-z`, `arrow-down-to-line`, `arrow-down-wide-narrow`,
  `arrow-left`, `arrow-left-to-line`, `arrow-right`, `arrow-right-left`, `arrow-right-to-line`, `arrow-up`,
  `arrow-up-right`, `arrow-up-to-line`, `arrow-up-wide-narrow`, `arrow-up-z-a`, `chevron-down`, `chevron-left`,
  `chevron-right`, `chevron-up`, `chevrons-down-up`, `chevrons-up-down`, `fold-vertical`, `unfold-vertical`,
  `forward`, `redo-2`, `undo-2`, `rotate-ccw`, `rotate-cw`, `rotate-ccw-clock`, `refresh-ccw`, `refresh-cw`,
  `external-link`, `square-arrow-out-up-right`, `maximize`, `maximize-2`, `minimize`, `minimize-2`, `expand`, `shrink`-like `fold`
- **Git/VCS**: `git-branch`, `git-branch-plus`, `git-commit-horizontal`, `git-fork`, `git-merge`,
  `git-merge-conflict`, `git-pull-request`, `git-pull-request-closed`, `git-pull-request-create`,
  `git-pull-request-draft`, `diff`, `folder-git`, `folder-git-2`
- **Files/folders**: `file`, `file-code`, `file-minus`, `file-plus`, `file-symlink`, `file-text`, `folder`,
  `folder-bookmark`, `folder-dot`, `folder-open`, `folder-open-dot`, `folder-plus`, `folder-search`,
  `folder-tree`, `folder-up`, `folders`, `book`, `book-open`, `book-search`, `book-up`, `notebook-text`,
  `bookmark`, `clipboard`, `clipboard-check`, `paperclip`, `archive`, `archive-restore`
- **Communication/AI**: `bot`, `message-circle`, `message-circle-check`, `message-circle-dashed`,
  `message-circle-heart`, `message-circle-off`, `message-circle-plus`, `message-circle-question-mark`,
  `message-circle-reply`, `message-square-code`, `message-square-quote`, `message-square-share`,
  `message-square-text`, `messages-square`, `sparkles`, `wand`, `wand-sparkles`, `zap`, `flame`, `mic`,
  `volume-2`, `video`, `screen-share`, `send`, `reply`, `inbox`, `mail`, `bell`, `bell-dot`
- **Status/feedback**: `circle`, `circle-alert`, `circle-check`, `circle-dashed`, `circle-dot`,
  `circle-minus`, `circle-pause`, `circle-play`, `circle-plus`, `circle-question-mark`, `circle-slash`,
  `circle-x`, `octagon-alert`, `octagon-minus`, `triangle-alert`, `info`, `ban`, `loader-circle`, `hourglass`,
  `signal`, `signal-high`, `signal-low`, `signal-medium`, `signal-zero`, `wifi-off`, `shield`,
  `shield-check`, `shield-lock`, `shield-off`, `thumbs-up`, `thumbs-down`, `face-angry`, `face-grinning`,
  `face-neutral`, `face-slightly-frowning`, `face-slightly-smiling`, `face-slightly-smiling-plus`
- **Editing/code**: `bold`, `italic`, `underline`, `strikethrough`, `code`, `code-xml`, `terminal`, `hash`,
  `heading`, `pilcrow`, `quote`, `baseline`, `remove-formatting`, `subscript`, `superscript`, `list`,
  `list-checks`, `list-ordered`, `list-todo`, `list-plus`, `list-tree`, `list-indent-increase`,
  `list-indent-decrease`, `text-align-start`, `text-align-center`, `text-align-end`, `text-align-justify`,
  `copy`, `type`, `case-sensitive`, `pencil`, `pencil-line`, `square-pen`, `scissors`-like `split`, `trash`,
  `plus`, `minus`, `x`, `check`, `search`, `search-code`, `funnel`, `pin`, `pin-off`, `tag`, `link`, `unlink`
- **Actions/system**: `play`, `pause`, `square`, `square-check`, `square-dashed-mouse-pointer`, `square-dot`,
  `square-kanban`, `square-minus`, `square-plus`, `download`, `upload`, `share`-like `forward`, `save`-like
  `clipboard-check`, `settings`, `settings-2`, `sliders-horizontal`, `wrench`, `hammer`, `bug`, `cpu`,
  `memory-stick`, `hard-drive`, `server`, `database`, `cloud`, `globe`, `monitor`, `laptop`,
  `tablet-smartphone`, `smartphone`, `app-window-mac`, `keyboard`, `mouse-pointer-click`, `crosshair`,
  `move-horizontal`, `grip-vertical`, `dot`, `ellipsis`, `panel-left-open`, `panel-left-close`, `panel-right`,
  `columns-2`, `columns-3`, `rows-2`, `layout-grid`, `layout-grid-circles`, `layout-list`, `layout-dashboard`,
  `grid-2x2`, `table-2`, `table-properties`, `chart-no-axes-combined`, `chart-pie`, `chart-spline`, `blocks`,
  `component`, `shapes`, `layers`, `layers-2`, `package`, `store`, `briefcase`-like `building-complex`,
  `house`, `calendar`, `calendar-check-2`, `calendar-plus`, `clock`, `clock-3`, `timer`, `map-pin`,
  `rocket`, `lightbulb`, `flask-conical`, `microscope`, `infinity`, `lollipop`, `dice-5`, `gamepad-2`,
  `heart`, `star`, `life-buoy`, `key`-like `lock`, `lock-open`, `log-out`, `logs`, `activity`, `workflow`,
  `construction`, `bring-to-front`, `send-to-back`, `picture-in-picture-2`, `zoom-in`, `zoom-out`,
  `paint-bucket`, `palette`, `swatch-book`, `image`, `image-off`, `sun`, `moon`, `monitor`, `eye`, `eye-off`,
  `user-round`, `user-round-plus`, `users-round`, `person-standing`, `plug`, `wifi-off`, `signal`,
  `swords`, `crosshair`, `milestone`, `columns`, `align-*` (6 alignment icons), `between-*` (2),
  `arrow-*-wide-narrow` (4), `badge`-like `shield`, `ban`, `bookmark`, `camera`-less set.
- Our reconstruction does not ship the icon chunk; components use inline SVG (stroke 2, 24×24 viewBox,
  `currentColor`) matching the same Lucide geometry for icons they need.

## 8. Rename map (source → reconstruction)

| Source class / token / identifier | Reconstruction name |
|---|---|
| `--background-color-default` | `--bg` |
| `--background-color-muted` | `--bg-subtle` / `--bg-muted` |
| `--background-color-control-rest/hover/active` | `--bg-subtle`, `--bg-hover`, `--bg-active` |
| `--background-color-accent-emphasis` | `--accent` |
| `--background-color-accent-muted` | `--accent-soft` |
| `--text-color-default` | `--fg` |
| `--text-color-muted` | `--fg-muted` |
| `--text-color-icon-muted` | `--fg-subtle` |
| `--border-color-default` / `-muted` | `--border` / `--border-muted` |
| `--outline-color-focus-default` | `--border-focus` + `--focus-ring` |
| `--radius-small/medium/large/full` | `--radius-sm` (4px), `--radius-compact` (6px) / `--radius-md` (8px), `--radius-lg` (12px), `--radius-full` |
| `--shadow-floating-small/medium/large` | `--shadow-floating-small` / `--shadow-floating-medium` / `--shadow-md` + `--shadow-lg` |
| `--ease-in/out/in-out`, `--duration-*` | same names in `tokens.css` |
| `--surface-fill-floating/overlay/nested` | `--bg-elevated` |
| `--shadow-border-ring` | `--shadow-floating-*` ring component |
| `status-badge-ORzj-SsT` | `Badge` (`ui-badge`) |
| `inline-banner-Cc-JoiX_` | `Banner` (`ui-banner`) |
| `empty-state-Dikz8teJ` | `EmptyState` (`ui-empty-state`) |
| `error-state-C1TrJJCN` | `ErrorState` (`ui-error-state`) |
| `button-KaFvIeLA` | `Button` (`ui-btn`) |
| `icon-button-CHW5tZGH` | `IconButton` (`ui-icon-btn`) |
| `dialog-CP2EMjCe` + `dialog-backdrop-bKv1Sglq` | `Dialog` (`ui-dialog` / `ui-dialog-backdrop`) |
| `toast-BBWLHTGc` | `Toast` / `ToastStack` (`ui-toast` / `ui-toast-stack`) |
| `menu-AenifGWc` / `context-menu-8fv0nRoS` | `Menu` (`ui-menu`) |
| `tooltip-C0RqIly-` | `Tooltip` (`ui-tooltip`) |
| `button-group-DiUIKMiU` | `ui-tabs--pills` segmented style (theme mode control) |
| `ScrollFade-Ce9dcuJd` | `.ui-scroll-fade` utility |
| `z-dialog` | `--z-dialog` |
| `firstPaintTheme` (`i`, `a`, `l`, `u`, `d`) | `resolveFirstPaintTone`, `applyThemeAttributes`, `readStoredThemePreference`, `writeStoredThemePreference`, `applyStoredFirstPaintTheme` (documented contract; runtime in T01/T06) |
| `ThemeModeControl` options | `System` / `Light` / `Dark` (unchanged user-visible copy) |
| `useThemeStore` | `useAppStore` / settings appearance slice |

## 9. Proposed implementation tasks

- **T-03-1 Tokens & CSS sheets**: rewrite `frontend/src/styles/tokens.css`, `base.css`, `components.css`,
  `index.css` with light/dark semantic variables and `ui-*` classes. (delivered)
- **T-03-2 Component library**: `frontend/src/components/ui/{Button,Form,Display,Layout,Feedback,Dialog,Tabs,Accordion,DataTable,Menu,Toast}.tsx`
  + barrel `index.tsx` exporting the 25 required names. (delivered)
- **T-03-3 Documentation & registry**: this report, `docs/subsystems/03-design-system.md`, package README,
  update `docs/INDEX.md` status. (report + subsystem + README delivered; INDEX entry owned by coordinator)

## 10. Gaps & unknowns

- `first-paint-theme.css` named in the task brief does not exist in the extracted assets; first-paint styling
  is split between `index.html` inline styles and the JS module.
- The 22 CSS files include vendor sheets (KaTeX, Univer, terminal) whose font/size tokens are feature-local
  and intentionally not absorbed into global tokens.
- `icons-BkU4bVZY.js` exports via mangled aliases, so the 308 names are extracted from `name:` literals rather
  than export bindings; individual icon geometry is Lucide-derived and only partially inspected.
- `button-KaFvIeLA.js` variant objects are heavily memoized/minified; the variant matrix (appearance keys such
  as primary/danger/ghost) is inferred from class fragments and Primer button conventions, marked as inferred.
- `material-theme*.js` are editor themes for code panes; the Shiki/terminal theme palette belongs to T11/T17/T40.
