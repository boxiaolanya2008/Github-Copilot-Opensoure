# backend/src/cloud

Cloud OAuth and REST client for kcool.work (http by default; `CLOUD_API_BASE` overrides the base URL).

- `client.ts`: `resolveCloudBaseUrl(settingBase?, env?)` (env `CLOUD_API_BASE` > stored setting > `http://kcool.work`), `buildAuthUrl()` (`/index.php?return=myapp%3A%2F%2Fauth`), `exchangeTicket(ticket, options?)` (`POST /api/token.php` JSON `{ticket}`, accepts `{token}` or `{data:{token}}`), `fetchMe(token, options?)` (`GET /api/me.php` with `Authorization: Bearer <token>`, accepts `{data:...}` wrappers), `normalizeCloudUser()`. Errors are `CloudClientError` with `code` (`ticket_expired`, `ticket_invalid`, `unauthorized`, `not_authenticated`, `invalid_response`, `network_error`, `timeout`, `cloud_unavailable`, `invalid_base_url`), optional `status`, and preserve `cause`. `fetchImpl`, `timeoutMs`, `signal`, `baseUrl` are injectable.
- `store.ts`: SQLite persistence via `backend/src/db` kv table: key `cloud_session` stores `{token, account, expiresAt, baseUrl, updatedAt}`, key `cloud_api_base` stores the base URL setting. APIs: `readCloudSession`, `saveCloudSession`, `saveCloudSessionFromResult`, `clearCloudSession`, `getCloudStatus`, `readCloudBaseUrlSetting`, `saveCloudBaseUrl`, `resolveDbCloudBaseUrl`, `isCloudSessionExpired`.
- `browser.ts`: `buildBrowserLaunchCommand(url, platform)` and `openSystemBrowser(url, { platform, spawnImpl })`; Windows uses `cmd.exe /d /s /c start "" "<url>"` with `windowsVerbatimArguments`, macOS `open`, Linux `xdg-open`. Returns `{ opened, url, command?, error? }` and never rejects; callers should still return the auth URL for manual opening.
- `index.ts`: barrel re-exporting the above plus shared cloud types.

Handlers live in `backend/src/commands/cloud.ts`; shared contract lives in `shared/src/domain/cloud.ts`.
