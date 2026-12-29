# Composer Feature

Prompt input surface reconstructed from the Copilot desktop bundle (`composer-*`, `NewSessionComposer-*`,
`autocomplete-*`, `AutocompleteItem-*`, `autogrow-height-*`, `skill-mentions-*`, `attachment-staging-*`,
`composer-contract-*`, `useAutoTiersComposerAction-*`).

## Public API

`index.tsx` exports `MessageComposer` and its supporting types/helpers.

```tsx
<MessageComposer
  models={[{ id: 'gpt-5', name: 'GPT-5', description: 'Default reasoning model' }]}
  onSend={(text, attachments) => sendPrompt(text, attachments)}
  disabled={false}
  initialValue=""
/>
```

| Prop | Type | Notes |
|---|---|---|
| `onSend` | `(text: string, attachments?: ComposerAttachment[]) => void` | Text is trimmed; `attachments` is omitted when empty |
| `disabled` | `boolean` | Disables input, attachments, model picker and send |
| `models` | `ComposerModel[]` | Optional model catalog; selector hidden when empty |
| `initialValue` | `string` | Controlled prefill, applied whenever the prop changes |
| `placeholder` | `string` | Textarea placeholder |
| `skills` | `SkillOption[]` | Extra `@` skill mentions merged with the built-in list |
| `selectedModelId` / `onModelChange` | `string` / `(id) => void` | Optional controlled model selection |
| `isStreaming` / `onStop` | `boolean` / `() => void` | Swaps the send button for a stop button |

## Behavior

- Textarea auto-grows between 24px and 240px, then scrolls internally (`useAutoGrow`).
- `Enter` sends, `Shift+Enter` inserts a newline; IME composition (`isComposing`) is respected.
- `/` at the start of the prompt opens the slash-command menu (`BUILT_IN_SLASH_COMMANDS`); `@word` anywhere
  outside an email opens the skill mention menu. Arrow keys move the highlight, `Enter`/`Tab` apply, `Escape`
  dismisses until the query changes.
- Attachments: file picker, drag-and-drop, clipboard paste; images get object-URL thumbnails. Files over 50 MB
  or empty are rejected with an inline notice.
- Model selector is a listbox popover that closes on outside pointerdown or `Escape`.
