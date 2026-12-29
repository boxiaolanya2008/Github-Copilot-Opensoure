# Research 09 — Composer & Conversation Rendering

Source slice under `github-app-no-soure/files/github-exe-extracted/assets/` (read-only data):

| Module | Bytes | Role |
|---|---:|---|
| `composer-DIv7Hazy.js` | 270,600 | Main prompt composer: Lexical-based rich editor, slash commands, agent/model controls, attachments, submit logic |
| `composer-CoBxeWEg.css` | 1,135 | Fit-row helpers (`data-fit`, `data-fit-hide`) and a small padding/row box |
| `composer-extras-D4rKYh1Y.js` | 410,943 | Shared rich-text/markdown editor package (Lexical nodes, transformers, code-block copy controls) |
| `composer-extras-C8inzfFZ.css` | 17,872 | Rich editor + rendered markdown styles (`.rich-composer-*`, `code-block-toolbar`, `code-block-copy-action`, `language-*`) |
| `NewSessionComposer-1icX4weC.js` | 3,618 | Thin wrapper mounting the composer for the new-session surface with repository/environment pickers |
| `composer-contract-BQqdvh05.js` | 1,166 | Shared class contracts for the composer frame (`border-overlay … rounded-large bg-default`) and textarea/placeholder styling |
| `composerMarkdownEscapes-jtlU8eLA.js` | 88 | `/\\([*_`~])/g` unescape of markdown punctuation |
| `autocomplete-DlcKLosG.js` | 3,387 | Combobox/popover primitives (input, popup, list, item, empty state, side offset 4px, max height `min(23rem, var(--available-height))`) |
| `AutocompleteItem-CEEZz2ss.js` | 1,137 | Select-list item wrapper |
| `autogrow-height-C4GuVzLx.js` | 95,517 | Auto-growing text editor height bundle |
| `skill-mentions-DTq9Cg5z.js` | 53,529 | `@` skill mention tokens with match positions (`kind: 'skill'`, `nameMatchPositions`) |
| `attachment-staging-BqTZ_d2V.js` | 3,159 | Attachment pipeline: MIME classification, staging, clipboard image, dropped file, pasted text |
| `useAutoTiersComposerAction-DiKlATef.js` | 1,864 | Registry of mounted composers; picks the last mounted composer as target for "auto tiers" model highlight |
| `AgentDescriptionTooltip-DXLUsCfr.js` | 104,211 | Agent description tooltip bundle |
| `reasoningVisibilityStore-B0G3N629.js` | 778 | Persisted store (`reasoning-visibility`, v4): `isVisible` always true, `hasExpandedReasoning` marks first manual expand |
| `reasoningVisibilityStore-CdvfuiZ8.js` | 105 | Re-export shim (`installReasoningExpandedTracking`) |
| `charterGoal-BnUiRCF7.js` | 7,302 | Charter document goal section parser/editor (not prompt composer despite the name) |
| `Conversation-DTjFx5aJ.js` | 269,263 | Virtualized transcript: user/assistant rows, reasoning blocks, tool-call groups (`tool-group`, `standalone-tool`, `child-tools`), streaming status, notifications |
| `chatFacts-DSDVVmI0.js` | 663 | Re-export barrel of chat fact selectors (`useChatFacts`, `hasActiveWork`, `isPending`, `turnWorking`, `settled`, …) |
| `ConversationLoadingIndicator-*.js` / `ConversationLoadingRow-*.js` | small | Transcript loading placeholders |

## Extracted behaviors

### Composer
- Frame classes from `composer-contract-*`: rounded large container, overlay border, accent border on focus-within,
  default background, placeholder color `control-placeholder`, disabled text/controls.
- Task input: `Task input required.`; slash command hint: `Add a question after /ask.`; attachments rejected for
  commands that do not accept them: `${command} cannot use attachments yet`, `Fleet cannot use attachments yet`.
- Actions: `Send`, `Send message`, `Queue`, `Queue message`, `Add files`, `Add folder`, `Add context & more`,
  `Attached`, `Attaching`, keyboard hint `Enter steers the active turn. mod+enter queues the message.`
- Slash commands observed: `/ask`, `/agent`, `/fleet`, `/model`, `/skills`, `/mcp`; command matching normalizes
  the first-line text (newlines collapsed, leading `/` stripped, trimmed, lowercased) and completes via
  `command.startsWith(query)`.
- Skill mentions use `@` trigger tokens with match-position highlighting (`skill-mentions`).
- Attachment module constants: supported images `image/png|jpeg|gif|webp`, max dropped file 50 MB
  (`52428800` bytes), pasted text payload cap `100000` chars, short-attachment threshold `8000` chars,
  "long" description heuristic `> 280` chars or `> 3` lines.
- Clipboard paste reads data URLs, supports `save_clipboard_image`, `read_clipboard_image_attachment`,
  `delete_clipboard_image_attachment`, `save_dropped_file`, `save_pasted_text`, `read_pasted_text`.
- Model selector action reports `Model selection is unavailable` when the target composer is gone; agent
  switching errors: `Couldn't change the agent`, `No agent matching "${query}"`, `Using the default agent`.
- Drop handling: `dragenter`/`dragover`/`dragleave`/`drop` with `DataTransfer.files` or `items`.
- Paste interception registers a window-level `keydown` (meta/ctrl+V) and `paste` handler; IME composition
  (`isComposing`) is checked before submit keys.

### Autocomplete
- Popup anchored with 4px side offset, collision padding, sticky option; list max height
  `min(23rem, var(--available-height))`; empty state default string `No results found.`
- Inline/autoComplete modes fill the input on item press; mouse highlight (`reason`) does not overwrite typed
  inline query; filter defaults to locale `contains`.

### Conversation
- Transcript row kinds: `message`, `reasoning`, `tool-group`, `turn-segment`, `system-prompt`,
  `session-notification`, `inject_prompt`.
- Tool groups split into `standalone-tool`, `child-tools`, `ordinary-tools`; header supports expansion
  (`ToolCallGroupPanel`), counts rendered as `${count} other tool call${s}`.
- Reasoning UI classes: `assistant-reasoning-body`, `assistant-reasoning-progress`, `assistant-reasoning-toggle`.
- Streaming state keyed by `status === 'streaming'` / `'running'`, `streaming: n.status === 'running'`.
- Row attributes used for virtualization/styling: `data-row-id`, `data-conversation-row-layout`,
  `data-follows-tool-activity`, `data-selectable`, `data-selection-boundary`, `data-transcript-session-id`.
- Error strings `Failed`, `Failed to start ${name}`; retry/recovery actions via `recoveryAction`.
- Markdown code blocks expose `code-block`, `code-block-toolbar`, `code-block-copy-action`, `code-language`.
- Reasoning visibility store persists only `hasExpandedReasoning`; `isVisible` is forced true on every
  rehydrate/migrate (v4).

## Reconstruction decisions

- The original uses Lexical rich-text editing with staged Tauri attachments. The reconstruction keeps the
  observable surface (auto-growing textarea, slash/mention popups, drag/drop/paste attachments with previews,
  model popover, Enter/Shift+Enter, stop button) in plain React with local CSS variables, avoiding external
  packages and Tauri-only RPC.
- Slash commands and skills are exposed as data lists (`BUILT_IN_SLASH_COMMANDS`, `DEFAULT_SKILLS`) that can be
  extended via props, since the original fetched them from the host.
- Conversation rendering is a plain scroll list (no virtualizer) with structural message types so records from
  `shared/src/domain/sessions.ts` remain assignable.
- Markdown rendering is a small React-element parser: no HTML injection, hrefs restricted to safe schemes,
  backslash unescape limited to `\*_`~` like `composerMarkdownEscapes`.
