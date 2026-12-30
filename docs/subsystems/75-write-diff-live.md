# 75 — Write/edit/delete file cards with live line diff（R8-03）

Owned paths:
- `frontend/src/features/conversation/WriteFileTool.tsx`
- `frontend/src/features/conversation/EditFileTool.tsx`
- `frontend/src/features/conversation/DeleteFileTool.tsx`
- `docs/research/75-write-diff-live.md`
- `docs/subsystems/75-write-diff-live.md`

Research notes and bundle evidence: `docs/research/75-write-diff-live.md`.

## Behavior

- Create/Write (`WriteFileTool`): title `Create <basename>` + `<>` (`CodeIcon`) + green `+N`;
  body renders every content line as an `add` diff row (green `bg-diffBlob-addLine`, `+` sign, line number,
  syntax tokens `.tok-*`), header with file name and counts, footer `tool-call-meta` (Started / Duration /
  Lines / Output). `Show full diff` after 200 visible lines.
- Edit (`EditFileTool`): `old_string`/`new_string` (or `apply_patch` text) rendered as `del` (red) / `add`
  (green) / `context` rows with line numbers and syntax highlighting, stats `-D +I`; same folding and footer.
- Delete (`DeleteFileTool`): `Delete <basename>`, panel header `Deleting/Deleted <path>`, removed content
  rendered as `del` rows with line numbers/highlight, `-N` stats.
- Streaming: while `message.status` is `running`/`streaming` or `message.streaming === true`, arguments are
  read from `message.partialArguments` (accumulated partial JSON) → `message.arguments` → `argumentsDelta` →
  `content`. Incomplete JSON strings are decoded field by field (`extractPartialRecord`), so `path`,
  `content`, `old_string`, `new_string` grow token by token. The card expands automatically on first streamed
  content (unless the user toggled it manually), appends new rows without reordering existing ones, and keeps
  the diff scroller pinned to the newest line. On completion the final diff, stats and footer meta are shown.

## Exports

| Module | Export |
|---|---|
| `WriteFileTool.tsx` | `WRITE_FILE_TOOLS`, `WriteFileTool`, `MAX_VISIBLE_DIFF_LINES`, `WriteDiffLine`, `DiffStats`, `isMessageStreaming`, `readToolArguments`, `readArgumentString`, `readArgumentPath`, `readArgumentContent`, `baseName`, `splitLines`, `formatOutputBytes`, `detectLanguage`, `computeDiffRows`, `buildCreateRows`, `buildDeleteRows`, `extractToolError`, `DiffLines`, `ToolMetaFooter` |
| `EditFileTool.tsx` | `EDIT_FILE_TOOLS`, `EditFileTool` |
| `DeleteFileTool.tsx` | `DELETE_FILE_TOOLS`, `DeleteFileTool` |

`EditFileTool` and `DeleteFileTool` import the shared parser/diff renderer from `WriteFileTool.tsx` because
R8-10 `ToolCodeView.tsx` / R8-19 `lineDiff.ts` are not present on this branch.

## Contracts kept

- `data-testid="edit-tool-call"` (Create/Edit), `data-testid="delete-tool-call"` (Delete),
  `data-a11y-chat-announcement` `file-create` / `file-edit` / `file-delete`,
  `data-testid="tool-call-output"`, `data-testid="tool-call-error"`, `data-testid="tool-call-meta"`,
  `data-disclosure-row-button`, `aria-expanded`, `data-panel-open`.
- `tests/conversation-tools.test.ts` and `tests/conversation-components.test.ts` pass.

## Verification

```
npx tsc --noEmit -p frontend/tsconfig.json
npx vitest run tests/conversation-tools.test.ts tests/conversation-components.test.ts
```
