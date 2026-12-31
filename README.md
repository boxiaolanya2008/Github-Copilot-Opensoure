# Copilot Desktop

A runnable desktop reconstruction of the GitHub Copilot desktop app: React + Vite frontend, Node.js WebSocket backend with SQLite storage, and an Electron shell.

## Install & run

Download the installer from the [Releases](https://github.com/boxiaolanya2008/github-app-opensoure/releases) page (Windows `.exe` / `.msi`, macOS, Linux) and run it. On first launch sign in with GitHub (device code), then add a model provider in Settings → Model providers.

From source:

```bash
npm install
npm start        # desktop app (builds frontend if needed, starts backend + Electron)
npm run dev      # development mode with Vite HMR
```

## Screenshots

### Home
![Home](docs/screenshots/home.png)

### Conversation & tools
![Chat](docs/screenshots/chat.png)

### Composer, models and context
![Status bar menu](docs/screenshots/status-bar-menu.png)
![Context usage](docs/screenshots/context-popover.png)
![Mode menu](docs/screenshots/mode-menu.png)

### Sign in, model providers and settings
![Sign in](docs/screenshots/signin.png)
![Model catalog](docs/screenshots/model-catalog.png)
![Settings](docs/screenshots/settings.png)

### Sidebar menu and pull requests
![Session menu](docs/screenshots/session-menu.png)
![Pull requests](docs/screenshots/pulls.png)

<!-- TRAFFIC:START -->
## Repo traffic

| Metric | Last 14 days | Unique |
|---|---:|---:|
| Clones | 601 | 195 |
| Views | 103 | 33 |

Daily trend (GitHub only exposes the last 14 days):

![Traffic trend](docs/stats/traffic.svg)

_Updated 2026-12-31 via `scripts/update-traffic.mjs`._
<!-- TRAFFIC:END -->
