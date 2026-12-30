# 93 — Vite dev proxy for SSE (/events, /sse)

Source: R8-15 visual QA leftover item (dev-mode SSE never connected because only `/ws` was proxied) and `backend/test/sse.test.ts` (`SSE_PATHS = ['/events', '/sse']` in `backend/src/sse.ts`).

## Problem

`frontend/vite.config.ts` proxied only `/ws` (websocket). In `vite dev` on port 5173, requests to `/events` or `/sse` fell through to the SPA fallback and returned `index.html`, so any same-origin SSE fetch failed with a non-`text/event-stream` content type.

## Fix

- Added a shared `sseProxy` (`ProxyOptions`) targeting `http://127.0.0.1:${backendPort}` (`BACKEND_PORT` or 7801).
- Registered it for both `/events` and `/sse`.
- Request side sets `accept-encoding: identity`; response side sets `cache-control: no-cache, no-transform` and `x-accel-buffering: no` so streams are not compressed or buffered by proxies.
- `/ws` websocket proxy is unchanged.

## Client note (`frontend/src/protocol/sseClient.ts`, read-only for this task)

`resolveSseUrl` keeps the direct `http://127.0.0.1:${port}` fallback when the page is on port 5173, and uses `window.location.origin` on other http(s) ports. With the new proxy, a same-origin `/events?token=...&ws_port=...` request on 5173 would now work; the client currently still calls the backend port directly there. Not changed here because the file is outside this task's ownership set.
