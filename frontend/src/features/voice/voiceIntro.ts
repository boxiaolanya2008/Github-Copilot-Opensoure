export const VOICE_CONTROL_INTRO_STEPS = [1, 2, 3] as const;
export const VOICE_CONTROL_INTRO_TRY_STEP = 3;

export interface VoiceControlIntroExample {
  label: string;
  phrases: string[];
}

export const VOICE_CONTROL_INTRO_EXAMPLES: VoiceControlIntroExample[] = [
  { label: 'Press a button', phrases: ['click Send', 'open Settings', 'the second one'] },
  { label: 'Run a command', phrases: ['dark theme', 'toggle sidebar', 'zoom in'] },
  { label: 'Answer the agent', phrases: ['allow once', 'deny', 'deny, use pnpm'] },
];

export const VOICE_CONTROL_INTRO_EXAMPLES_LEAD = 'Examples to try.';
export const VOICE_CONTROL_INTRO_EXAMPLES_REST = 'Name a button, run a command, or answer the agent.';
export const VOICE_CONTROL_INTRO_RISK_NOTICE =
  'Voice asks before risky actions like merge or delete. Send waits 1.5 seconds. Press Esc to cancel.';

export interface VoiceControlTrialExample {
  item: 'settings' | 'send' | 'delete';
  words: string;
  hint: string;
}

export const VOICE_CONTROL_TRIAL_EXAMPLES: VoiceControlTrialExample[] = [
  { item: 'settings', words: '“open Settings”', hint: 'Press a button by name.' },
  { item: 'send', words: '“send”', hint: 'Waits 1.5 seconds. Press Esc to cancel.' },
  { item: 'delete', words: '“delete draft”, then “yes”', hint: 'Risky actions ask first.' },
];

export const VOICE_CONTROL_DRAFT_SAMPLES = [
  'Add a test for the focus ring',
  'Update the changelog',
  'Check contrast in dark mode',
];

export const VOICE_CONTROL_INTRO_READY_COPY = 'Ready to try.';
export const VOICE_CONTROL_INTRO_CHECKING_COPY = 'Checking setup.';
export const VOICE_CONTROL_INTRO_UNSUPPORTED_COPY = "Voice control isn't available in this build.";
export const VOICE_CONTROL_INTRO_NEEDS_MODEL_COPY = 'Voice control needs a speech model. Download it to try.';
export const VOICE_CONTROL_INTRO_DOWNLOADING_COPY = 'Downloading speech model.';
export const VOICE_CONTROL_INTRO_NEEDS_MIC_COPY = 'Voice control needs access to your microphone.';
export const VOICE_CONTROL_INTRO_MIC_DENIED_COPY = 'Microphone access is off. Turn it on in System Settings.';
export const VOICE_CONTROL_INTRO_KEYS_OFF_COPY =
  "Keyboard shortcuts are off, so the voice key doesn't work. Turn them on in Settings.";
export const VOICE_CONTROL_LISTENING_COPY = 'Listening for commands';
export const VOICE_CONTROL_STOPPED_COPY = 'Stopped listening';
export const VOICE_CONTROL_NO_MATCH_COPY = 'No match. Hold the key and try again.';
