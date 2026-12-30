# Composer feature (R10)

Reconstruction of the GitHub Copilot prompt composer (`assets/composer-DIv7Hazy.js`,
`assets/NewSessionComposer-1icX4weC.js`, `assets/attachment-staging-BqTZ_d2V.js`,
`assets/autogrow-height-C4GuVzLx.js`, `assets/autocomplete-DlcKLosG.js`) without the Lexical editor runtime,
wired to real backend commands for models and workspaces.

## Entry point

- [index.tsx](index.tsx) exports `MessageComposer(props: MessageComposerProps)`, the composer types, and the
  model/workspace hooks (`useComposerModels`, `useWorkspaceOptions`).
- Used by [ChatDetailPage.tsx](../../pages/ChatDetailPage.tsx), [NewSessionPage.tsx](../../pages/NewSessionPage.tsx)
  and [HomeView.tsx](../home/HomeView.tsx).

## Props

`MessageComposer` accepts:

| Prop | Meaning |
|---|---|
| `onSend(text, attachments?)` | Submitted prompt text and staged attachments |
| `disabled` | Disables input, add menu, drag/drop and send |
| `models` | Optional model options; when omitted the component loads real models (`list_session_models` / `list_models` + `get_active_model`) |
| `sessionId` | Session id used for `list_session_models` |
| `selectedModelId` / `onModelChange` | Controlled model selection |
| `onOpenSettings` | Opens Settings from the "No models configured" menu hint |
| `initialValue` | Initial textarea text (synced when changed) |
| `placeholder` | Override placeholder; otherwise the surface/mode map is used |
| `surface` | `home` (default), `chat`, `workspace`, `cloud-workspace`, `folder-workspace` |
| `mode` / `onModeChange` | Controlled or uncontrolled `interactive` / `plan` / `autopilot` mode |
| `busy` / `onStop` | Renders the stop button instead of send |
| `workspaceId` / `onWorkspaceChange` | Selected workspace (controlled or uncontrolled) |
| `workspacePicker` | Optional custom picker node; otherwise `@/features/workspacePicker` is loaded dynamically when present, else a built-in picker lists real workspaces via `list_workspaces` |
| `error` | Send/session error text rendered below the composer (`role="alert"`) |
| `mentionItems` | `@` / `#` / `&` mention candidates |
| `environments` / `selectedEnvironmentId` / `onEnvironmentChange` / `repositoryLabel` | Footer start controls; when `environments` is omitted the original local environment `Computer` (`DEFAULT_ENVIRONMENT_OPTIONS`) is offered |
| `footerStart` | Replaces the default footer start content |
| `showFooter`, `minRows`, `autoFocus`, `className`, `hintText` | Layout and behavior switches |

## Real data behavior

- No built-in default/fake model: when the backend returns no models the model button reads `No models configured`
  and the menu explains `Add an API key in Settings → Model providers.` (plus an `Open Settings` item when
  `onOpenSettings` is provided). Load errors show the error and a `Retry` item.
- Workspace picker loads `@/features/workspacePicker` (`WorkspacePicker({ value, onChange, className? })`) with
  `import.meta.glob` and falls back to a built-in dropdown backed by `list_workspaces` when that module is absent.
  The footer row is `overflow-visible` so the picker's `bottom-full` dropdown ("New session" trigger) is not clipped
  by the composer footer; the menu floats above the composer box.
  The fallback trigger reads `New session` when no workspace is selected, lists `New session`, the real workspaces,
  loading/error notes, an empty-state note and `Open folder…`, which opens the `WorkspacePickerDialog` exported by
  `@/features/workspacePicker` (loaded with `import.meta.glob`, which wires `Open folder` to the native
  `pick_local_folder` command) and falls back to the folder input when that dialog is absent.
- Send button turns into Stop while `busy` and `onStop` is provided.

## Behavior

- Auto-growing textarea; `Enter` sends, `Shift+Enter` inserts a newline; IME composition is ignored.
- `/` opens the slash command listbox filtered from the original 59 commands (`slashCommands.ts`).
  `@`, `#` and `&` list `mentionItems` when the caller supplies real candidates (no fabricated defaults);
  `ArrowUp`/`ArrowDown` navigate, `Enter`/`Tab` insert, `Esc` closes.
- `+` opens the original add menu (`Files…`, `Folder…`) wired to hidden file/folder inputs.
- Drag/drop and paste attach files; images become data URLs; files over 50 MB are ignored.
- Box border/outline colors follow the mode tokens (`interactive`, `plan`, `autopilot`).
- The home glass shell (`home-glass-composer` + grey `bg-muted` layer) is rendered only for `surface === 'home'`;
  the home box also carries the `data-invertocat-anchor` span used by the home invertocat.

## Files

- [MessageComposer.tsx](MessageComposer.tsx) — main component and popups
- [useComposerModels.ts](useComposerModels.ts) — real model catalog loading (`list_session_models`/`list_models`/`get_active_model`)
- [useWorkspaces.ts](useWorkspaces.ts) — real workspace list loading (`list_workspaces`)
- [workspacePickerLoader.ts](workspacePickerLoader.ts) — optional dynamic loader for `@/features/workspacePicker`
- [ComposerMenu.tsx](ComposerMenu.tsx) — floating menu + menu item; the menu is rendered through a portal on `document.body` and positioned `fixed` (z-index 80) from an in-place anchor marker, so it opens above the trigger without being clipped by the composer bar or its overflow/stacking contexts. The portal container carries fallback inline background/border/radius/shadow/min-width/max-height styles on top of the original `surface-floating` / `z-context-menu` classes, so it stays opaque and scrollable even if the utility classes are unavailable
- [composerStrings.ts](composerStrings.ts) — verbatim copy, placeholder map, mode tone classes
- [slashCommands.ts](slashCommands.ts) — command registry extracted from the bundle
- [mentions.ts](mentions.ts) — trigger token parsing and mention filtering
- [attachments.ts](attachments.ts) — file validation/reading rules
- [useAutoGrow.ts](useAutoGrow.ts) — textarea auto-grow hook
- [composerIcons.tsx](composerIcons.tsx) — inline icons
- [types.ts](types.ts) — shared types

## Round 9 additions (S95)

- [fileTypeIcons.tsx](fileTypeIcons.tsx) — `resolveFileTypeIcon(name)` mapping file names/extensions to 16px icons
  with `data-file-icon-kind` (image, json, html, css, js, ts, md, py, rs, go, java, kt, c, cpp, cs, rb, php, sh,
  yml, toml, xml, sql, txt, csv, lock, env, dat, exe, zip, pdf, folder, default).
- [useMentionItems.ts](useMentionItems.ts) — loads workspace files/folders (read-only `listWorkspaceDirectory`) into
  `ComposerMentionItem[]` with loading/error/reload and a depth limit; consumed by `MessageComposer`.
- [LibraryMenu.tsx](LibraryMenu.tsx) — `Library` picker portal with file type icons, secondary paths, highlighted
  option (`role=option` / `aria-selected`), ↑↓ Enter/Tab Esc keyboard navigation and a custom scrollbar
  (`custom-scrollbar-thumb`).
- [MessageComposer.tsx](MessageComposer.tsx) — `@` mention integration with `useMentionItems` + `LibraryMenu`,
  `@` / `+` buttons, Background and Artifacts `<count>` chips, `Steer this session…` placeholder only when empty,
  microphone and black circular send button, `ComposerFooter` model · mode status row.
- [mentions.ts](mentions.ts) — `findComposerTrigger` / `applyTriggerSelection` fixed for `@` / `#` / `&` after
  line start, whitespace, newline or selection replacement.
- `ComposerContextMenu.tsx` and `useComposerModels.ts` are owned by round-9 A domain (S94) and unchanged here.

See `docs/research/95-r9b-conversation-composer.md` and `docs/subsystems/95-r9b-conversation-composer.md`.
