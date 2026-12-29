# backend/test

Backend-only verification suites, picked up by `vitest.config.ts` (`backend/test/**/*.test.ts`).

- `protocol.test.ts` — WS transport/registry protocol checks.
- `llm-client.test.ts` — LLM client against local fake SSE servers.
- `providers-smoke.ts` — tsx smoke script for provider storage and commands (`npx tsx backend/test/providers-smoke.ts`).

End-to-end checks that need real SQLite live in `scripts/smoke-backend.mjs` and `scripts/verify-backend.mjs`.
