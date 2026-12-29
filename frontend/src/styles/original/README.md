# frontend/src/styles/original

Verbatim copies of the 22 CSS files from `github-app-no-soure/files/github-exe-extracted/assets/*.css`, renamed from their Vite
hashed filenames to readable domain names (the original hashed names are kept in `docs/CSS-REWRITE.md`). Do not edit the values in
these files; `index.css` is the single entry point imported from `frontend/src/main.tsx` and its `@import` order mirrors the original
bundle's stylesheet order.

| Order | File | Size | Role |
|---:|---|---:|---|
| 1 | `app-base.part1.css` … `app-base.part8.css` | 828,309 B | Main Tailwind v4 utility sheet + `@layer theme` app tokens + `@layer primer-css` Primer themes (light/dark/dimmed/high-contrast) + `@font-face` (Monaspace Neon, Mona Sans, KaTeX) + keyframes |
| 2 | `github-theme.part1.css`, `github-theme.part2.css` | 95,522 B | Unlayered `[data-theme-source=github]` mapping of app semantic tokens onto Primer `--bgColor-*`/`--fgColor-*` (463 declarations), visual-refresh base color overrides, markdown/prose overrides |
| 3 | `button-group.css` | 1,030 B | `ButtonGroup` module styles (`_track_corq5_*` etc.) |
| 4 | `katex.css` | 29,736 B | KaTeX typography and layout |
| 5 | `run.css` | 5,848 B | Workflow run / automation indicator module styles |
| 6 | `workspace-remote-host.css` | 601 B | Remote-host status dot / read dot module styles |
| 7 | `composer-extras.css` | 17,872 B | Composer rendered markdown / source line modules |
| 8 | `composer.css` | 1,135 B | Composer box / row modules |
| 9 | `voice-intro.css` | 8,193 B | Voice intro glass / callout / target styles |
| 10 | `year-in-review-snow.css` | 996 B | Year-in-review snow animation |
| 11 | `comments-plugin.css` | 585 B | Comment editor plugin styles |
| 12 | `app-sidebar.css` | 7,596 B | App shell attribute-driven styles (`[data-sidebar-row]`, titlebar, window chrome) |
| 13 | `diff-viewer.css` | 1,109 B | Diff viewer shell |
| 14 | `startup-permission-prompt.css` | 677 B | Startup permission prompt / coordinator event typography |
| 15 | `activity-ticker.css` | 1,506 B | Activity ticker rows / board cards |
| 16 | `sidebar-section.css` | 108 B | Sidebar section rich-composer tweak |
| 17 | `markdown-file-editor.css` | 1,341 B | Markdown file editor layout modules |
| 18 | `diff-surface.css` | 14,747 B | Diff surface v4 (hunks, line numbers, tokens) |
| 19 | `conversation-task-opener.css` | 1,461 B | Conversation task opener band / sweep modules |
| 20 | `vendor-terminal.css` | 4,623 B | xterm.js vendor styles (`.xterm`, `.xterm-viewport`, `.xterm-screen`) |
| 21 | `univer-workbook-canvas.css` | 85,189 B | Univer spreadsheet canvas styles |
| 22 | `launch.css` | 6,345 B | Launch / onboarding message blocks |

Order source: `__vite__mapDeps` in `github-exe-extracted/assets/index-B8EZvXZE.js` and the runtime `<link rel="stylesheet">` order
observed in the original DOM dump. The remaining lazy sheets follow the runtime order observed on the onboarding route; lazy sheets
only style their own modules.

`github-theme.part*.css` has no `@layer`, while the token defaults in `app-base.part*.css` live inside `@layer theme`; unlayered rules
therefore win regardless of import position, but the order above is kept identical to the original bundle.
