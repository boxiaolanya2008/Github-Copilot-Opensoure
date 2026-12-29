# features/voice

Voice dictation, voice control, Copilot Dispatch and Dispatch voice surfaces reconstructed from the original
bundle (`VoiceControlRuntime-*.js`, `VoiceModeSettingsView-*.js`, `DispatchPanel-*.js`, `DispatchVoice-*.js`,
`VoiceInspectorPanel-*.js`, `voiceShortcutEditor-*.js`, `voiceIntroScript-*`).

| File | Role |
|---|---|
| `VoiceControlPanel.tsx` | Control pill: global shortcut (push-to-talk / tap to latch), original pill classes (`_glass_17rp4_12`, `_pill_17rp4_65`, `_pillContent_17rp4_98`, `_dots_17rp4_118`, `_glow_17rp4_169`), status copy, 20s countdown, DOM target pressing and risky-action confirmation |
| `VoiceSettingsSection.tsx` | Settings sections `voice-mode-models/language/input-device/recording-behavior/pause-media/shortcut`: model list, dictation language, input device, microphone permissions, microphone test with playback, push to talk, pause media, shortcut |
| `VoiceShortcutEditor.tsx` | Shortcut capture (`Press shortcut…`, modifier validation, reset to default, Esc cancel) |
| `DispatchPanel.tsx` | Copilot Dispatch popover: coordinator select, dispatch message form, proposal confirmation (`Yes, confirm` / `Cancel`), live digest, latest coordinator reply preview, newest results |
| `DispatchVoice.tsx` | Dispatch voice section: OpenAI provider + GPT Live model ID, `Dispatch voice` toggle, status, `Enable audio`, `You:` / `Dispatch:` transcript lines |
| `VoiceInspectorPanel.tsx` | Voice inspector: command list, detail rows, partial transcripts, copy summary/record with toast |
| `voiceService.ts` | WS RPC calls (`@shared/domain/voice`) and browser microphone / Web Speech API adapters |
| `voiceDecision.ts` | `data-voice-decision` / `data-voice-request` attribute helpers |
| `voiceDock.ts` | Pill dock layout math for `data-voice-dock=pane/floor/footer/side` |
| `voiceIntro.ts` | Intro and trial example copy constants (verbatim from bundle) |
| `index.ts` | Module exports |

State lives in `frontend/src/stores/voiceStore.ts`; RPC commands live in `backend/src/commands/voice.ts`;
shared contracts live in `shared/src/domain/voice.ts`. Docs: `docs/research/21-voice.md`,
`docs/subsystems/21-voice.md`.
