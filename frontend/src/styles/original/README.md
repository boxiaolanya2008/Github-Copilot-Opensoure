# frontend/src/styles/original

Verbatim copies of the 22 CSS files from `github-app-no-soure/files/github-exe-extracted/assets/*.css`. Do not edit the values in
these files; `index.css` is the single entry point imported from `frontend/src/main.tsx` and its `@import` order mirrors the original
bundle's stylesheet order.

| Order | File | Size | Role |
|---:|---|---:|---|
| 1 | `App-qt0aIhk0.css` | 828,309 B | Main Tailwind v4 utility sheet + `@layer theme` app tokens + `@layer primer-css` Primer themes (light/dark/dimmed/high-contrast) + `@font-face` (Monaspace Neon, Mona Sans, KaTeX) + keyframes |
| 2 | `main-DsiH8pLb.css` | 95,522 B | Unlayered `[data-theme-source=github]` mapping of app semantic tokens onto Primer `--bgColor-*`/`--fgColor-*` (463 declarations), visual-refresh base color overrides, markdown/prose overrides |
| 3 | `button-group-DiUIKMiU.css` | 1,030 B | `ButtonGroup` module styles (`_track_corq5_*` etc.) |
| 4 | `katex-B-Q3nfDX.css` | 29,736 B | KaTeX typography and layout |
| 5 | `run-CoxA8VCs.css` | 5,848 B | Workflow run / automation indicator module styles |
| 6 | `useWorkspaceRemoteHostPresentation-BkcnZlNn.css` | 601 B | Remote-host status dot / read dot module styles |
| 7 | `composer-extras-C8inzfFZ.css` | 17,872 B | Composer rendered markdown / source line modules |
| 8 | `composer-CoBxeWEg.css` | 1,135 B | Composer box / row modules |
| 9 | `voiceIntroScript-QKHT4vGL.css` | 8,193 B | Voice intro glass / callout / target styles |
| 10 | `YearInReviewSnow-Cp-6J0zf.css` | 996 B | Year-in-review snow animation |
| 11 | `comments-plugin-yirAY_9P.css` | 585 B | Comment editor plugin styles |
| 12 | `App-DVxaXLQC.css` | 7,596 B | App shell attribute-driven styles (`[data-sidebar-row]`, titlebar, window chrome) |
| 13 | `DiffViewer-B4azO_hV.css` | 1,109 B | Diff viewer shell |
| 14 | `StartupPermissionPrompt-t9wv_ozH.css` | 677 B | Startup permission prompt / coordinator event typography |
| 15 | `ActivityTicker-DW8PNh-p.css` | 1,506 B | Activity ticker rows / board cards |
| 16 | `sidebar-section-C-jXQqG8.css` | 108 B | Sidebar section rich-composer tweak |
| 17 | `MarkdownFileEditor-BzVRpXFy.css` | 1,341 B | Markdown file editor layout modules |
| 18 | `DiffSurfaceV4-BGsAOV3i.css` | 14,747 B | Diff surface v4 (hunks, line numbers, tokens) |
| 19 | `useConversationTaskOpener-Fs_o9AXK.css` | 1,461 B | Conversation task opener band / sweep modules |
| 20 | `vendor-terminal-DkTCHfhq.css` | 4,623 B | xterm.js vendor styles (`.xterm`, `.xterm-viewport`, `.xterm-screen`) |
| 21 | `UniverWorkbookCanvas-CloOBRRW.css` | 85,189 B | Univer spreadsheet canvas styles |
| 22 | `launch-DhkZbs-q.css` | 6,345 B | Launch / onboarding message blocks |

Order source: `__vite__mapDeps` in `github-exe-extracted/assets/index-B8EZvXZE.js` (`App-qt0aIhk0.css` before `main-DsiH8pLb.css`) and
the runtime `<link rel="stylesheet">` order observed in the original DOM dump. The remaining lazy sheets follow the runtime order
observed on the onboarding route; lazy sheets only style their own modules.

`main-DsiH8pLb.css` has no `@layer`, while the token defaults in `App-qt0aIhk0.css` live inside `@layer theme`; unlayered rules
therefore win regardless of import position, but the order above is kept identical to the original bundle.
