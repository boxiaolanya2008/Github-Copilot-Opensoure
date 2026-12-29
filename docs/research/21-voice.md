# Research 21 — Voice Dictation, Voice Control & Dispatch

Source slice: `github-app-no-soure/files/github-exe-extracted/assets/` (read-only, treated as data). This report records
what the minified chunks contain, what was reconstructed, and what was intentionally left out.

## Source assets

| Asset | Bytes | Role |
|---|---:|---|
| `VoiceControlRuntime-BzMeiMRA.js` | 60,130 | Voice control "press-and-speak" runtime: button-name commands, prompts, confirmations, state machine and UI overlay |
| `VoiceInspectorPanel-B4rqYsoz.js` | 43,132 | Debug/trace inspector for voice command matching (choices sent to the model, why a target was chosen, timing) |
| `VoiceModeSettingsView-BEJDcmUZ.js` | 24,354 | Voice dictation settings view: speech models (download/select/delete), microphone picker + test meter, language search, recording mode, shortcut |
| `DispatchPanel-NFHYYaM_.js` | 31,480 | Dispatch floating panel: coordinator picker, digest of running sessions, permission prompt answering, free-form message composer (4 KiB limit) |
| `DispatchVoice-CNeqr2mJ.js` | 7,442 | Dispatch voice (GPT Live) settings block: OpenAI provider picker, model ID input (128-byte limit), live status/transcripts |
| `voiceIntroScript-qkpO3xVM.js` | 19,076 | Voice control demo/intro script (glow animation, sample phrases, setup steps) |
| `voiceIntroScript-QKHT4vGL.css` | — | Glass/callout/pill/dot/shimmer/glow styles for the intro |
| `voiceShortcutEditor-DTkuPfEk.js` | 5,191 | Shortcut capture surface: modifier requirement, Escape cancel, reset to default, aria-live announcements |
| `voiceTranscriptionSession-D7wGTW1_.js` | 4,118 | Transcription session controller: mutual exclusion claims, start/stop/cancel, segment buffer, language-tag stripping, sound cues |
| `voiceSessionStore-D1K5rZzB.js` | 2,065 | Microphone ownership store: owners `control` / `dispatch` / `composer` / `shortcut`, handover + drain promises, held drafts |
| `voiceState-DW7wQTTt.js` | 1,306 | Global dictation availability snapshot: `{ available, recording, recordingMode }` derived from settings and active target |
| `voiceStatus-D25wYDcs.js` | 1,107 | Small status store (`idle`/`pressed`/`confirm`/`countdown`/`offer`/`no-match`/`dropped`/`stopped`/`refused`) with announce flags |
| `useVoiceInputDevices-CPmpWdNP.js` | 1,385 | Audio input device hook: `default` sentinel (`System default`), loading/ready/error state, refresh |
| `useVoiceDictationLanguageAvailable-CQVXk1R2.js` | 412 | Checks whether the selected dictation model is downloaded and supports the language |
| `voiceDecision-CaJ6rEpy.js` | 293 | DOM data attributes for voice decisions (`data-voice-decision`: `allow-once`, `deny`, `standing`, `pick`) and `data-voice-request` |
| `voiceDock-DrjYBdmt.js` | 1,811 | Dock positioning math for the voice control pill inside a pane (floors, footer, max width 460, clamp) |
| `voiceModeStore-DiYSWE9P.js` | 166 | Tiny `VoiceModeStore` with `isCapturingShortcut` flag |
| `voiceModeFormatters-D78Qt_VS.js` | 107 | Model size formatter: `< 1024 → "N MB"`, else GB with 0 or 1 decimal |
| `voiceToastActions-BQbgaStT.js` | 548 | Toast shortcuts: "Open Voice settings", "Open System Settings" with error fallback |
| `voiceModelCatalogError-DXSyqRud.js` | 267 | Managed-computer catalog access error message (network/security restrictions) |

## Extracted behavior

### Voice dictation state and session lifecycle

- Recording modes are `push_to_talk` and `toggle`; the default in the extracted state snapshot is `push_to_talk`.
- A dictation session moves through start → recording → stopping → ended. Stopping is bounded by an 8 s grace timer
  (`d = 8000` in `voiceTranscriptionSession`) while the native streaming stop completes, and `stop()` waits for at
  most 10 s (`c = 1e4` in `voiceSessionStore`) before forcing handover.
- One microphone owner at a time. Claims are keyed by `Symbol(owner)`; `dispatch` may take the microphone from
  `control`/`dispatch`/`composer`/`shortcut` owners, while a `dispatch` owner yields to `composer` and `shortcut`.
- Final segments are deduplicated by `startTime:endTime` key (or `untimed:<order>`), sorted by start time, joined with
  punctuation-aware spacing, and trimmed.
- Transcripts strip inline language tags such as `<en-US>…</en-US>` and trailing partial tags before display.
- Sound cues use notification sound settings (`builtin:voice-open`, `voice-done`, `voice-failed`, `voice-close`) and
  map `pressed` → done, `refused` or announced `no-match` → failed.
- Audio format requested from the native layer: 16 kHz (`u = 16e3`), mono, 16-bit PCM, using the configured input device.
- An active session can be driven by local live updates (`onLive`) or a stream of segments (`partial`/`final`).

### Voice model settings

- Model rows show label, size (`0 GB`/`1.5 GB`/`N MB`), download state (`Not installed`, `Downloading N%`), and
  actions `Download`, `Download <name>`, delete; a model being deleted or downloading/switching blocks switching.
- "Stop Voice dictation before changing models." is shown when dictation is active.
- Model catalog failures (managed computers) show the catalog error message with a retry path.
- Microphone testing: `Test mic` / `Test again` / `Stop playback` / `Play recording`; progress `aria-valuenow`,
  status strings "Listening to your microphone…", "Microphone detected. Your input level looks good.",
  "The selected microphone could not be tested.", "A microphone test is already running.",
  "Input devices are still loading.", "Audio playback could not start. Check your output device and try again."
- Language picker supports search `Search languages...`, empty state `No matching languages`, and an `Other languages` group.
- Shortcut capture: "Recording voice dictation shortcut. Press a key combination including at least one modifier, or
  Escape to cancel."; rejection "Use at least one modifier key with the shortcut."; "Reset shortcut to default".
- Toggles/preferences: "Push to talk", "Pause media during voice dictation", "Input level".

### Voice control runtime and inspector

- Voice control answers a spoken sentence by matching a control on screen (button name, role, label), a command, or a
  prompt option; the inspector lists "Controls on the screen", "Commands listed", "What the fast path found",
  "Choices sent to the model", and failure causes (no words heard, nothing matched, tied targets, missing verb, etc.).
- Risky controls (danger-styled or weighty verbs like merge/delete) ask before acting; decisions use
  `allow-once | deny | standing | pick`.
- Setup states: checking setup, speech model missing/not downloaded/downloading, microphone permission off,
  keyboard shortcuts disabled, unsupported build.
- Sample phrases: "open Settings", "toggle sidebar", "zoom in", "Answer the agent", "deny, use pnpm",
  "Name a button, run a command, or answer the agent."
- Demo intro script is purely illustrative ("Nothing you do here changes your real work.").

### Dispatch panel and Dispatch voice

- Dispatch panel lists coordinators, shows a digest of running/blocked/failed sessions (`N running · M blocked · K failed`),
  allows answering a coordinator's permission prompt on screen (freshness-checked: "The prompt changed or is no longer
  visible. Nothing was answered."), and sending a free-form message.
- Message rules: "Enter a nonempty Dispatch message of at most 4 KiB."; oversized context shows "The Dispatch context is too large."
- Dispatch actions are dispatched as RPC events: `app.dispatch.ask`, `app.dispatch.cancel`, `app.dispatch.close`,
  `app.dispatch.confirm`, `app.dispatch.open-permission`, with telemetry `dispatch_decide`, `dispatch_send_to_coordinator`.
- Dispatch voice (GPT Live) requires an OpenAI provider and model ID (≤ 128 bytes), reports states
  `Connecting | Listening | Processing | Speaking`, shows `You:` / `Dispatch:` transcripts, and handles blocked playback
  with an `Enable audio` button. Voice sessions cannot run commands or respond to permission prompts.
- Strings: "Answer the agent", "What's running?", "Dispatch is working…", "No action proposed. Try naming the action and its target."

## Reconstruction mapping

| Source concept | Reconstructed identifier |
|---|---|
| `voiceSessionStore` owners/handover | Single serialized store flow in `voiceStore` with session id + abortable recognizer |
| `voiceStatus` kinds | `VoiceSessionStatus = idle \| listening \| transcribing \| result \| error` |
| `voiceDecision` attribute values | `VoiceDecisionKind = allow-once \| deny \| standing \| pick` |
| `voiceModeFormatters` size format | `formatVoiceModelSize` in `shared/src/domain/voice.ts` |
| `voiceModelCatalogError` message | `VOICE_MODEL_CATALOG_ERROR` |
| `voiceShortcutEditor` capture logic | `voiceShortcutFromKeyEvent` + shortcut section in `VoiceSettingsSection` |
| `VoiceModeSettingsView` | `VoiceSettingsSection` |
| `voiceTranscriptionSession` segment buffer + tag stripping | `TranscriptSegmentBuffer` + `stripVoiceLanguageTags` |
| `VoiceControlRuntime` overlay | `VoiceControlPanel` (state machine, mic button, transcript, history) |
| `DispatchPanel` permission/message flow | `DispatchPanel` + `matchDispatchCommand` + persisted `DispatchRecord` history |
| `DispatchVoice` | Dispatch voice intro hint inside Dispatch panel copy; GPT Live transport itself is not reconstructed |

## Intentionally left out

- Native audio capture, on-device Whisper inference, and streaming STT transport are replaced by browser
  `SpeechRecognition` when available and backend-simulated transcription otherwise.
- Voice control's screen-target matching over the live DOM (`data-voice-control`, inspector traces, dock positioning)
  is not ported; the reconstructed Dispatch uses explicit command grammar covering navigation, toggles, zoom, theme,
  search, agent answers, and confirmation-gated risky verbs.
- GPT Live real-time transport, audio playback unlock, and provider key management belong to model-provider settings
  (owned by other slices); only the UI copy and constraints are recorded here.
- Native sound effect playback (`play_sound`) is approximated with a short WebAudio tone when sound cues are enabled.
