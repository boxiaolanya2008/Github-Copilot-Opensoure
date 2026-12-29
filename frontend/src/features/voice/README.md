# Voice & Dispatch feature

React components and browser helpers for voice dictation and Dispatch command handling. Reconstructed from the
`Voice*`, `voice*`, `Dispatch*` and `useVoice*` chunks in `github-app-no-soure/`.

## Files

- `index.tsx` — public exports: `VoiceControlPanel` (default), `DispatchPanel`, `VoiceSettingsSection`, plus the
  `voiceStore` re-export. Imports `voice.css`.
- `VoiceControlPanel.tsx` — embeddable dictation widget. Drives the `idle → listening → transcribing → result`
  state machine, mode switch (push to talk / toggle), model and language selectors, live transcript, result
  metadata, and recent dictation history.
- `DispatchPanel.tsx` — Dispatch command surface: free-form message input (4 KiB limit) with live match preview,
  example phrases, persisted dispatch history, and confirm/deny actions for risky proposals.
- `VoiceSettingsSection.tsx` — settings form: recording mode, speech models with simulated download, microphone
  picker and live level test, searchable dictation language, shortcut capture, and media/sound preferences.
- `browserSpeech.ts` — capability detection for `SpeechRecognition` / `webkitSpeechRecognition`, recognizer
  wrapper, `navigator.mediaDevices` device enumeration, microphone stream request, and RMS level meter.
- `transcriptBuffer.ts` — final-segment buffer that orders segments by timestamp and strips `<xx-xx>` language tags.

## State & backend

- State lives in `frontend/src/stores/voiceStore.ts`; settings and Dispatch records persist to `localStorage`.
- RPC commands (`backend/src/commands/voice.ts`): `voice.startSession`, `voice.stopSession`, `voice.transcribe`,
  `voice.listModels`, `voice.history`. The backend also broadcasts `voice.state` events.
- When browser speech recognition is available it is used first and the final transcript is sent as `audioHint`;
  otherwise the backend (or the offline fallback in the store) produces a simulated transcript.

## Embedding

```tsx
import { VoiceControlPanel, DispatchPanel, VoiceSettingsSection } from '@/features/voice';

<VoiceControlPanel onUseTranscript={(text) => insertIntoComposer(text)} />
```

Dispatcher actions also emit a `copilot:voice-dispatch` window `CustomEvent` and handle navigation, theme, and zoom
directly. See `docs/subsystems/21-voice.md`.
