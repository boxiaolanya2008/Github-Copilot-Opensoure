# Subsystem 21 — Voice Dictation & Dispatch

Owner: worker-21 (T21).

## Files

| Layer | File | Responsibility |
|---|---|---|
| Shared | `shared/src/domain/voice.ts` | Types, catalogs (`VOICE_MODELS`, `VOICE_LANGUAGES`, `DISPATCH_EXAMPLES`), settings defaults, shortcut parsing, transcript helpers, `matchDispatchCommand` |
| Backend | `backend/src/commands/voice.ts` | `registerCommands(registry, deps)`: sessions in memory, transcription simulation, `voice_history` SQLite table, `voice.state` broadcasts |
| Frontend store | `frontend/src/stores/voiceStore.ts` | `createStore`/`useStore` state, settings + Dispatch record persistence, browser speech orchestration, RPC calls and offline fallback, dispatch execution |
| Frontend feature | `frontend/src/features/voice/index.tsx` | Public exports: `VoiceControlPanel` (default), `DispatchPanel`, `VoiceSettingsSection`, store re-exports; imports `voice.css` |
| Frontend feature | `frontend/src/features/voice/VoiceControlPanel.tsx` | Embeddable dictation widget with state machine, mode switch, model/language selectors, result and history |
| Frontend feature | `frontend/src/features/voice/DispatchPanel.tsx` | Dispatch command input, live match preview, examples, history list with confirm/deny |
| Frontend feature | `frontend/src/features/voice/VoiceSettingsSection.tsx` | Settings form: recording mode, model catalog + simulated download, microphone test, language search, shortcut capture, toggles |
| Frontend feature | `frontend/src/features/voice/browserSpeech.ts` | `SpeechRecognition` detection/wrapper, device enumeration, `getUserMedia` request, RMS level meter |
| Frontend feature | `frontend/src/features/voice/transcriptBuffer.ts` | Final segment buffer with timestamp ordering and transcript spacing |
| Frontend feature | `frontend/src/features/voice/voice.css` | `voice-*` and `dispatch-*` styles on design tokens |
| Frontend feature | `frontend/src/features/voice/README.md` | Module README |

## Data model

- `VoiceSessionStatus`: `idle | listening | transcribing | result | error`.
- `VoiceRecordingMode`: `push_to_talk | toggle`.
- `VoiceDecisionKind`: `allow-once | deny | standing | pick`.
- `VoiceModel`: `{ id, alias, label, language, sizeMb, isDownloaded, description }`. Catalog: Tiny (75 MB, installed),
  Base (142 MB, installed, default), Small (466 MB), Medium (1500 MB), Large Turbo (809 MB).
- `VoiceDevice`: `{ id, label, isDefault }` with a `default` sentinel labelled `System default`.
- `VoiceSettings`: `{ recordingMode, modelAlias, inputDeviceId, language, shortcut, pauseMediaDuringDictation, soundEnabled }`.
- `VoiceHistoryEntry`: `{ id, text, confidence, modelAlias, mode, source, createdAt }` where `source` is `browser | simulated`.
- `DispatchAction`: `{ kind, label, target, detail, requiresConfirmation, decision }` with
  `kind: navigate | toggle | zoom | theme | search | agent-answer | command`.
- `DispatchRecord`: `{ id, text, action, status, source, reason, createdAt }` with
  `status: applied | pending-confirmation | denied | unmatched`, `source: typed | browser | simulated`.

Persistence:

- SQLite `voice_history` (`id, session_id, text, confidence, model_alias, mode, source, created_at`), created lazily by
  `backend/src/commands/voice.ts`; in-memory fallback when `deps.db` is absent.
- `localStorage`: `copilot-rebuild.voice.settings`, `copilot-rebuild.voice.dispatch`,
  `copilot-rebuild.voice.downloadedModels`, `copilot-rebuild.voice.zoom`.

## RPC contract

| Method | Params | Result |
|---|---|---|
| `voice.startSession` | `{ mode?: 'push_to_talk' \| 'toggle' }` | `{ sessionId, status: 'listening' }` |
| `voice.stopSession` | `{ sessionId }` | `{ sessionId, status: 'idle' }` |
| `voice.transcribe` | `{ sessionId, audioHint? }` | `{ text, confidence }` — simulated transcript; `audioHint` (e.g. browser speech text) is used as the text when given |
| `voice.listModels` | — | `{ models: VoiceModel[], selectedModel }` |
| `voice.history` | `{ limit?: 1..100 }` | `{ entries: VoiceHistoryEntry[] }` (default 25, newest first) |

Errors: missing/blank `sessionId` or invalid mode → `BAD_REQUEST`; unknown session on transcribe → `NOT_FOUND`;
transcribe on a session not in `listening` → `CONFLICT`.

Events: `ctx.broadcast('voice.state', { status, sessionId, text? })` on `listening`, `transcribing`, `result`, `idle`.
`stopSession` for an unknown session still broadcasts `idle` so stale clients reset.

## Frontend store

State: `status`, `sessionId`, `mode`, `selectedModel`, `inputDeviceId`, `language`, `pauseMediaDuringDictation`,
`soundEnabled`, `shortcut`, `models`, `modelsLoading`, `catalogError`, `downloadingModel`, `devices`,
`browserSpeechSupported`, `partialText`, `result`, `error`, `history`, `historyLoading`, `dispatchRecords`, `dispatchError`.

Key actions:

- `initVoiceStore()` — idempotent: subscribes to `voice.state`, loads catalog, history, devices.
- `loadVoiceCatalog()` / `loadVoiceHistory()` / `refreshVoiceDevices()` — RPC with offline fallbacks; catalog failure sets
  `VOICE_MODEL_CATALOG_ERROR`.
- `startVoiceListening()` / `stopVoiceListening()` / `cancelVoiceSession()` / `resetVoiceSession()`.
- `setVoiceMode`, `setVoiceModel`, `setVoiceLanguage`, `setVoiceInputDevice`, `setVoicePauseMedia`,
  `setVoiceSoundEnabled`, `setVoiceShortcut`, `resetVoiceShortcut`, `downloadVoiceModel(alias)` (simulated download, persisted).
- `submitDispatchCommand(text, source)`, `confirmDispatchRecord(id)`, `denyDispatchRecord(id)`, `clearDispatchRecords()`.
- `executeDispatchAction(action)` — emits `copilot:voice-dispatch` `CustomEvent`; additionally performs navigation via
  History API (`pushState` + `popstate`), theme switching (`data-theme` + `copilot-rebuild.theme`), and zoom
  (`document.documentElement.style.zoom`, 0.8–1.4).

### Dictation flow

1. `startVoiceListening` starts a backend session (or a `local-*` session when offline). If `SpeechRecognition` /
   `webkitSpeechRecognition` exists, a browser recognizer starts in the chosen language; partials update `partialText`.
2. `stopVoiceListening` stops the recognizer (or directly calls `transcribe` in simulated mode). A 2.5 s safety timer
   forces completion if the recognizer never emits `end`.
3. `voice.transcribe` is called with the browser transcript as `audioHint`; on RPC failure the store falls back to
   `createSimulatedTranscript`. Result sets `status: 'result'` with confidence, model alias, duration, source, and
   refreshes history; a short WebAudio cue plays when sound cues are enabled.
4. Events from `voice.state` mirror state for other clients; stale session events are ignored.

## Components

- `VoiceControlPanel({ compact?, className?, onUseTranscript? })` — state-machine stepper (Idle → Listening →
  Transcribing → Result), microphone button respecting `push_to_talk` (pointer down/up, Space/Enter hold) and `toggle`
  modes, model/language selectors (hidden in compact), live/result output with confidence and Copy/Use transcript,
  error banner, recent dictation history. Calls `initVoiceStore()` on mount, so it can be embedded standalone.
- `DispatchPanel({ className? })` — embeds a compact `VoiceControlPanel` whose transcript is sent to Dispatch; form
  input with 4 KiB byte validation and live `matchDispatchCommand` preview; example phrase buttons; persisted history
  list with status filters (All / Pending / Applied / No match) and Allow once / Deny actions for pending records;
  Clear records. `unmatched` records show `DISPATCH_NO_MATCH_REASON`.
- `VoiceSettingsSection({ className? })` — recording mode radio cards, pause-media and sound-cue toggles; model list
  with Installed / Not installed badges, simulated Download progress (`Downloading N%`), catalog error banner with
  Try again and Refresh catalog; input device select with refresh, Test mic with live RMS meter and status text;
  searchable dictation language select; shortcut capture (requires a modifier, Escape cancels, reset to default).

## Dispatch command grammar

`matchDispatchCommand(text)` recognizes (case-insensitive, trailing punctuation stripped):

- `open|go to|show|switch to <page>` → `navigate` (`settings`, `pull requests`, `issues`, `commits`, `chats`,
  `workspaces`, `spaces`, `recent`, `inbox`, `mywork`, `extensions`, `workflows`, `pulse`, `security`, `activity`,
  `health`, `templates`, `home`; `dark|light theme` → `theme`).
- `toggle|open|close|hide|show [the] sidebar` → `toggle`.
- `zoom in|out|reset` → `zoom`.
- `search [for] <query>` → `search`.
- `answer [the] agent: <response>` / `allow` / `deny` → `agent-answer` (decision derived: deny, standing, pick, allow-once).
- `what's running?` / `what is happening?` → `command` (`dispatch-status`).
- `run|start <task>` → `command`; `<delete|remove|merge|discard|drop|close|send> <target>` → `command` requiring
  confirmation (`pending-confirmation`, decision `allow-once`).
- `new chat|session|workspace` → `navigate`.
- Anything else → `unmatched` with `DISPATCH_NO_MATCH_REASON`.

## Integration

Other pages embed `VoiceControlPanel` or `DispatchPanel` from `@/features/voice`; the host controls layout and can
pass `onUseTranscript` to insert results into a composer. The app shell may listen for `copilot:voice-dispatch` to
react to `toggle`/`agent-answer`/`search`/`command` actions.

## Verification

- `npx tsc --noEmit -p shared/tsconfig.json`, `-p backend/tsconfig.json`, `-p frontend/tsconfig.json` report no errors
  in voice files (remaining errors at time of writing come from other workers' slices).
- Backend smoke test (in-memory SQLite): `voice.startSession` → `listening`; `voice.transcribe` returns
  `{ text, confidence }`, broadcasts `transcribing`/`result`, persists history; second transcribe returns `CONFLICT`;
  `voice.stopSession` → `idle`; `voice.listModels` returns 5 models; `voice.history` returns the saved entry.
- `matchDispatchCommand` verified for `open settings`, `delete draft`, and unmatched input; size formatter returns
  `1.5 GB` for 1500 MB and `142 MB` for 142 MB.

## Known limitations

- Native on-device Whisper models and audio capture are simulated; browser `SpeechRecognition` is optional and not
  available in every browser (falls back to simulated transcription).
- Voice control's DOM target matching / inspector trace UI and GPT Live Dispatch voice transport are not ported.
- Backend transcription always records `source: 'simulated'`; browser-sourced history entries are labeled accurately
  only in the frontend until the next history reload from the backend.
