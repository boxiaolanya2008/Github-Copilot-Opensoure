# .github

Automation for the Copilot Desktop repository.

| Path | Purpose |
|---|---|
| `workflows/traffic.yml` | Hourly (and manual) GitHub Actions job: runs `scripts/update-traffic.mjs`, refreshes the traffic table in `README.md` and `docs/stats/traffic.svg`, then commits the result. |

## Traffic stats

- `scripts/update-traffic.mjs` fetches GitHub repository traffic via the `traffic/views` and `traffic/clones` APIs.
- It rewrites the `<!-- TRAFFIC:START --> ... <!-- TRAFFIC:END -->` block in `README.md` and renders the daily trend chart to `docs/stats/traffic.svg` (follows light/dark via `prefers-color-scheme`).
- Locally run it with `node scripts/update-traffic.mjs` (uses `GITHUB_TOKEN` or `gh auth token`).
