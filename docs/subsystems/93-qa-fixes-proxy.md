# 93 — Dev proxy (Vite) — QA fix

Registry entry for the R8-25 fix covering Vite dev SSE proxying.

## Owned files

- `frontend/vite.config.ts` — dev server proxy entries.
- `tests/sse-dev-proxy.test.ts` — assertions on the proxy configuration.
- `docs/research/93-qa-fixes-proxy.md` — research notes.

## Behavior

- `/ws` → `ws://127.0.0.1:${BACKEND_PORT|7801}` with `ws: true`.
- `/events` and `/sse` → `http://127.0.0.1:${BACKEND_PORT|7801}`, with `accept-encoding: identity` on the request and `cache-control: no-cache, no-transform` / `x-accel-buffering: no` on the response so `text/event-stream` is not compressed or buffered.
- Desktop build behavior (`BUILD_TARGET=desktop` / `ELECTRON=true`) is unchanged.

## Verification

- `npx tsc --noEmit -p frontend/tsconfig.json`
- `npx vitest run tests/sse-dev-proxy.test.ts`
