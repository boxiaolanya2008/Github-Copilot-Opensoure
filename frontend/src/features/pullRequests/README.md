# Pull Requests Feature Module

Pull request list and detail functionality for the reconstructed Copilot desktop app.

- `pullRequestsApi.ts` — WebSocket RPC wrappers for `pulls.*` commands, `pulls.updated` event subscription, and route base path helper.
- `usePullRequests.ts` — `usePullRequestList` and `usePullRequestDetail` data hooks with loading/error state and stale-request guards.
- `PullRequestStatus.tsx` — state badges, checks rollup pill, review decision badge, check glyphs, diff stat, avatar.
- `CreatePullRequestDialog.tsx` — modal form for creating a pull request with inline validation.
- `ReviewThreads.tsx` — groups inline comments by `path:line`; renders resolve/unresolve and reply controls.
- `PullRequestConversation.tsx` — description editor, timeline, comment composer, review threads, review submission form.
- `PullRequestFiles.tsx` — changed files list, diff stat bar and inline line comment form.
- `PullRequestChecksPanel.tsx` — checks summary and per-check status rows.
- `pullRequests.css` — styles prefixed with `pr-`, built on the shared design tokens and `.ui-*` primitives.

Pages consuming this module live in `frontend/src/pages/PullsPage.tsx` and `frontend/src/pages/PullDetailPage.tsx`.
Shared types and merge/check evaluation rules live in `shared/src/domain/pullRequests.ts`; backend commands live in
`backend/src/commands/pullRequests.ts`. See `docs/subsystems/14-pulls.md` for the full contract.
