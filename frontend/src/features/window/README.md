# Window feature

Minimal desktop window chrome for the browser-compatible reconstruction.

- `TitleBar` renders the custom window title bar (title, optional subtitle/badge, zoom controls).
- `ZoomControls` exposes zoom-out, current percentage/reset, and zoom-in buttons backed by `lib/native` zoom state.
- `WindowChrome` wraps page content with the title bar, syncs the document title via `setWindowTitle`, and installs
  Ctrl/Cmd `+` `-` `0` zoom hotkeys.

Styles live in `window.css` and consume the shared design tokens from `src/styles/tokens.css`.
