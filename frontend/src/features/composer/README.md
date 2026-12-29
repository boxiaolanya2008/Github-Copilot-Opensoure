# Composer feature (R10)

Faithful reconstruction of the GitHub Copilot prompt composer (`assets/composer-DIv7Hazy.js`,
`assets/NewSessionComposer-1icX4weC.js`, `assets/attachment-staging-BqTZ_d2V.js`,
`assets/autogrow-height-C4GuVzLx.js`, `assets/autocomplete-DlcKLosG.js`) without the Lexical editor runtime.

## Entry point

- [index.tsx](index.tsx) exports `MessageComposer(props: MessageComposerProps)` and the composer types/helpers.
- Used by [NewSessionPage.tsx](../../pages/NewSessionPage.tsx) at route `/new`.

## Props

`MessageComposer` accepts:

| Prop | Meaning |
|---|---|
| `onSend(text, attachments?)` | Submitted prompt text and staged attachments |
| `disabled` | Disables input, add menu, drag/drop and send |
| `models` | Model picker options (`{ id, label, description?, isDefault? }`) |
| `initialValue` | Initial textarea text (synced when changed) |
| `placeholder` | Override placeholder; otherwise the original surface/mode map is used |
| `surface` | `home` (default), `chat`, `workspace`, `cloud-workspace`, `folder-workspace` |
| `mode` / `onModeChange` | Controlled or uncontrolled `interactive` / `plan` / `autopilot` mode |
| `busy` / `onStop` | Renders the stop button instead of send |
| `mentionItems` | `@` / `#` / `&` mention candidates |
| `environments` / `selectedEnvironmentId` / `onEnvironmentChange` / `repositoryLabel` | Footer start controls (`Computer`, `Chat`) |
| `footerStart` | Replaces the default footer start content |
| `showFooter`, `minRows`, `autoFocus`, `className`, `hintText` | Layout and behavior switches |

## Behavior

- Auto-growing textarea; `Enter` sends, `Shift+Enter` inserts a newline; IME composition is ignored.
- `/` opens the slash command listbox filtered from the original 59 commands (`slashCommands.ts`),
  `@` files/skills, `#` issues/PRs, `&` sessions; `ArrowUp`/`ArrowDown` navigate, `Enter`/`Tab` insert, `Esc` closes.
- `+` opens the original add menu (`Files…`, `Folder…`) wired to hidden file/folder inputs.
- Drag/drop and paste attach files; images become data URLs; files over 50 MB are ignored.
- Box border/outline colors follow the mode tokens (`interactive`, `plan`, `autopilot`) like `FQt`.

## Files

- [MessageComposer.tsx](MessageComposer.tsx) — main component and popups
- [ComposerMenu.tsx](ComposerMenu.tsx) — floating menu + menu item
- [composerStrings.ts](composerStrings.ts) — verbatim copy, placeholder map, mode tone classes
- [slashCommands.ts](slashCommands.ts) — command registry extracted from the bundle
- [mentions.ts](mentions.ts) — trigger token parsing and mention filtering
- [attachments.ts](attachments.ts) — file validation/reading rules
- [useAutoGrow.ts](useAutoGrow.ts) — textarea auto-grow hook
- [composerIcons.tsx](composerIcons.tsx) — inline icons
- [types.ts](types.ts) — shared types
