# backend/src/agent

Real tool execution for the agent engine (`backend/src/engine/index.ts`). Every tool runs against a workspace directory resolved from `records` collection `workspaces` (or an explicit `workspacePath`) and every filesystem path is confined to that root.

## Exports

| Export | Description |
|---|---|
| `executeTool(name, args, context)` | Async dispatcher returning `{ ok, output, error?, metadata? }` |
| `TOOL_DEFINITIONS` | OpenAI function-calling tool schema (`{ type: 'function', function: { name, description, parameters } }[]`) |
| `ANTHROPIC_TOOL_DEFINITIONS` / `toAnthropicTools()` | Anthropic tool schema (`{ name, description, input_schema }[]`) |
| `TOOL_NAMES` | Names of the seven tools |
| `formatToolResultForModel(result)` | Renders a tool result as the text returned to the model |
| `resolveWorkspaceRoot(context)` | Resolves `workspacePath` or looks up `workspaceId` in `records` (`workspaces`) |
| `RUN_COMMAND_TIMEOUT_MS`, `MAX_TOOL_OUTPUT_CHARS` | 60s timeout, 20000-character command/search/diff output cap |

## Context

```ts
interface ToolExecutionContext {
  workspacePath?: string;
  workspaceId?: string;
  db?: DatabaseSync;
  signal?: AbortSignal;
  timeoutMs?: number;
}
```

Resolution order: `workspacePath` → `workspaces` record fields `path` / `displayPath` / `workspacePath` / `rootPath` for `workspaceId`. Missing or non-directory workspace returns `{ ok: false, error }`.

## Tools

| Tool | Arguments | Behavior |
|---|---|---|
| `read_file` | `path`, optional `offset`, `limit` | UTF-8 text read, rejects binary files, 60000-character cap |
| `write_file` | `path`, `content` | Creates parent directories inside the workspace and overwrites |
| `list_dir` | optional `path` | Directories first (trailing `/`), then files, 500-entry cap |
| `search_files` | `pattern`, optional `path` | Regex (case-insensitive, literal fallback), skips `.git`/`node_modules`/build dirs, 200 matches |
| `run_command` | `command`, optional `cwd` | Shell via `child_process.spawn`, 60s timeout, combined stdout/stderr, 20000-character cap |
| `git_status` | — | `git status --short --branch` |
| `git_diff` | optional `path` | `git diff HEAD` (falls back to working tree diff without `HEAD`), 20000-character cap |

Path containment checks normalize both root and target (`resolve`, case-insensitive on Windows) and also verify the nearest existing real path (`realpath`) stays inside the workspace, so `..` traversal and symlink escapes are rejected with `ok: false`.
