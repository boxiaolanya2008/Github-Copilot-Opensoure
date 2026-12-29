# backend/src/workspace

Local-filesystem and Git helpers backing the real workspace commands
(`backend/src/commands/workspaces.ts`, `backend/src/commands/files.ts`).

- `fs.ts` — workspace path sandbox (`resolveInside(root, rel)` rejects absolute paths, `..` traversal and symlink
  escapes), directory listing, text read/write/delete/mkdir/rename, recursive file search, directory size walk and
  the folder picker listing (`pickDirectory`, Windows drive roots + child directories). Skip lists omit `.git` and
  `node_modules`.
- `git.ts` — `git` CLI wrappers executed with `execFile` (never a shell): repository detection, branch detection,
  remote URL, porcelain `git status -z`, numstat merge, untracked file diffs, unified `git diff`, branch list /
  checkout / create / rename, commit (`git add` + `git commit`), discard (untracked delete or `checkout HEAD --`),
  token-authenticated `git clone` (token passed via `GIT_CONFIG_*` env, never on the command line) and repo
  `owner/name` parsing.

Errors carry a `code` (e.g. `path_outside_workspace`, `directory_not_found`, `workspace_path_missing`,
`not_a_git_repository`, `nothing_to_commit`, `clone_failed`) surfaced as the WebSocket `error_code`.
