# Repository feature components

UI building blocks for the repository and code browsing subsystem (S16). The domain contract lives in
`shared/src/domain/repositories.ts`, RPC handlers in `backend/src/commands/repositories.ts`, and cached state in
`frontend/src/stores/repositoryStore.ts`.

- `RepoCodeExplorer.tsx` — split file tree + file/README viewer used by `RepoCodePage` and `CodePage`.
- `RepositoryHeader.tsx` — repository switcher, title/meta, section tabs and branch bar used by `RepoLayoutPage`.
- `FileTree.tsx`, `CodeViewer.tsx`, `DiffView.tsx`, `CommitList.tsx`, `CommitDetailPanel.tsx`, `BranchPicker.tsx`
- `RepositoryDialogs.tsx` — create/add repository dialogs with the visibility selector.
- `markdown.tsx` — minimal safe Markdown renderer for README previews.
- `preview.ts`, `groups.ts` — deterministic preview repository and automation group builders.
- `StateViews.tsx` — loading / empty / error states shared across repository pages.
- `paths.ts`, `format.ts`, `treeUtils.ts` — route builders and formatting helpers.
- `repositories.css` — `.repo-*` styles built on the shared tokens and `ui-*` primitives.

See `docs/subsystems/16-repositories.md` for the full contract.
