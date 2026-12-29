# S09 — Composer & Conversation Rendering

Frontend-only subsystem: the prompt composer and the conversation timeline. No backend RPC is owned here;
data arrives through props from the chat/session page (`ChatDetailPage`, worker-08).

## Modules

### `frontend/src/features/composer/`

| File | Purpose |
|---|---|
| `index.tsx` | Public barrel: `MessageComposer` plus command/skill/attachment helpers and types |
| `MessageComposer.tsx` | Input surface: auto-grow textarea, slash/mention popups, attachments, toolbar, send/stop |
| `AutocompleteMenu.tsx` | Listbox popover for slash commands and skill mentions |
| `ModelSelector.tsx` | Model picker popover (listbox, outside-click + Escape close) |
| `slashCommands.ts` | Built-in slash commands, `detectSlashTrigger`, `detectMentionTrigger`, `filterSlashCommands` |
| `skillMentions.ts` | `DEFAULT_SKILLS`, `filterSkills`, `mergeSkillOptions` |
| `attachments.ts` | MIME/extension classification, 50 MB limit, drop/paste collection, object-URL revoke |
| `useAutoGrow.ts` | `useLayoutEffect` textarea sizing (24px–240px) |
| `types.ts` | `ComposerAttachment`, `ComposerModel`, `SkillOption`, `MessageComposerProps` |
| `composer.css` | Composition styles using global theme tokens |

### `frontend/src/features/conversation/`

| File | Purpose |
|---|---|
| `index.tsx` | Public barrel: `ConversationTimeline` and renderers |
| `ConversationTimeline.tsx` | Scrollable log of `MessageCard`s, empty state, pending streaming row |
| `MessageCard.tsx` | Role dispatch: user bubble, assistant markdown, tool card, system pill, reasoning, error/retry |
| `ToolCallCard.tsx` | Collapsible tool call with arguments JSON and markdown result |
| `ReasoningBlock.tsx` | Collapsible thought-process block (collapsed by default) |
| `CodeBlock.tsx` | Fenced code block with language label and copy action |
| `CopyButton.tsx` | Clipboard copy with `execCommand` fallback and "Copied" feedback |
| `markdown.tsx` | Dependency-free React markdown renderer (safe links, escaped text) |
| `types.ts` | `TimelineMessage`, `TimelineAttachment`, `ConversationTimelineProps` open-unioned types |
| `conversation.css` | Transcript, markdown, tool, reasoning and streaming-dot styles |

## Contracts

```ts
MessageComposer(props: {
  onSend: (text: string, attachments?: ComposerAttachment[]) => void;
  disabled?: boolean;
  models?: ComposerModel[];
  initialValue?: string;
  placeholder?: string;
  skills?: SkillOption[];
  selectedModelId?: string;
  onModelChange?: (modelId: string) => void;
  isStreaming?: boolean;
  onStop?: () => void;
})

ConversationTimeline(props: {
  messages: ReadonlyArray<TimelineMessage>;
  streaming?: boolean;
  emptyState?: ReactNode;
  onRetry?: (message: TimelineMessage) => void;
})
```

`TimelineMessage` is `{ id, role, content, kind?, toolName?, createdAt?, status?, toolArguments?, toolResult?,
reasoning?, attachments?, isStreaming? }`; `role`, `kind` and `status` accept arbitrary strings so shared domain
records from `shared/src/domain/sessions.ts` can be passed directly when their fields line up.

## Behavior contracts

- `Enter` sends, `Shift+Enter` newlines, IME composition ignored; while a slash/mention popup is open,
  `ArrowUp`/`ArrowDown` move selection, `Enter`/`Tab` apply, `Escape` dismisses until the query changes.
- `onSend` receives trimmed text; `attachments` is `undefined` when no files are staged.
- Attachments: picker, drag-and-drop, clipboard paste. >50 MB or 0-byte files rejected with a notice.
  Image attachments get `blob:` preview URLs, revoked on removal.
- Slash menu triggers only when the prompt begins with `/` followed by `[A-Za-z0-9_-]*`; mention menu triggers
  on `@query` at start or after whitespace.
- Timeline renders streaming dots for the last message when `streaming` is true, or a pending row when the last
  message is not itself streaming. Failed messages show an error banner and call `onRetry(message)`.
- Markdown never injects raw HTML; links only render hrefs matching `https?://`, `mailto:`, `/`, `#`.

## Verification

- `npm run typecheck -w frontend` (or `npx tsc --noEmit -p frontend/tsconfig.json`) covers
  `frontend/src/features/composer/**` and `frontend/src/features/conversation/**`.
- Manual check: render `ConversationTimeline` with sample user/assistant/tool/system messages and
  `MessageComposer` in a chat page; verify keyboard, popup, attachment and model behaviors listed above.

## Integration notes

- Styling relies on global CSS variables from `frontend/src/styles/tokens.css` (`--bg*`, `--fg*`,
  `--border*`, `--accent*`, `--danger*`, `--success*`, `--radius-*`, `--space-*`, `--text-*`, `--font-*`).
- No `@/components/ui` imports are used so the feature does not break if those primitives change; buttons and
  inputs are local styled elements with `composer-*` / `conv-*` class names.
- `docs/INDEX.md` row S09 still points at `subsystems/09-composer.md`; this document is that target.
