export type VoiceSessionStatus = 'idle' | 'listening' | 'transcribing' | 'result' | 'error';

export type VoiceRecordingMode = 'push_to_talk' | 'toggle';

export type VoiceTranscriptSource = 'browser' | 'simulated';

export type VoiceDecisionKind = 'allow-once' | 'deny' | 'standing' | 'pick';

export interface VoiceModel {
  id: string;
  alias: string;
  label: string;
  language: string;
  sizeMb: number | null;
  isDownloaded: boolean;
  description: string;
}

export interface VoiceDevice {
  id: string;
  label: string;
  isDefault: boolean;
}

export interface VoiceLanguage {
  code: string;
  label: string;
  nativeLabel: string;
}

export interface VoiceShortcut {
  keys: string[];
}

export interface VoiceSettings {
  recordingMode: VoiceRecordingMode;
  modelAlias: string;
  inputDeviceId: string;
  language: string;
  shortcut: VoiceShortcut;
  pauseMediaDuringDictation: boolean;
  soundEnabled: boolean;
}

export interface VoiceSession {
  sessionId: string;
  status: VoiceSessionStatus;
  mode: VoiceRecordingMode;
  modelAlias: string;
  startedAt: string;
  endedAt: string | null;
}

export interface VoiceTranscriptionResult {
  sessionId: string;
  text: string;
  confidence: number;
  modelAlias: string;
  durationMs: number;
  source: VoiceTranscriptSource;
}

export interface VoiceHistoryEntry {
  id: string;
  text: string;
  confidence: number;
  modelAlias: string;
  mode: VoiceRecordingMode;
  source: VoiceTranscriptSource;
  createdAt: string;
}

export interface VoiceStateEvent {
  status: VoiceSessionStatus;
  sessionId: string | null;
  text?: string;
}

export interface VoiceStartSessionParams {
  mode?: VoiceRecordingMode;
}

export interface VoiceStartSessionResult {
  sessionId: string;
  status: 'listening';
}

export interface VoiceStopSessionParams {
  sessionId: string;
}

export interface VoiceStopSessionResult {
  sessionId: string;
  status: 'idle';
}

export interface VoiceTranscribeParams {
  sessionId: string;
  audioHint?: string;
}

export interface VoiceTranscribeResult {
  text: string;
  confidence: number;
}

export interface VoiceListModelsResult {
  models: VoiceModel[];
  selectedModel: string;
  catalogError?: string;
}

export interface VoiceHistoryParams {
  limit?: number;
}

export interface VoiceHistoryResult {
  entries: VoiceHistoryEntry[];
}

export type DispatchActionKind = 'navigate' | 'toggle' | 'zoom' | 'theme' | 'search' | 'agent-answer' | 'command';

export type DispatchRunStatus = 'applied' | 'pending-confirmation' | 'denied' | 'unmatched';

export interface DispatchAction {
  kind: DispatchActionKind;
  label: string;
  target: string;
  detail: string;
  requiresConfirmation: boolean;
  decision: VoiceDecisionKind;
}

export interface DispatchMatch {
  matched: boolean;
  action: DispatchAction | null;
  reason: string | null;
}

export interface DispatchRecord {
  id: string;
  text: string;
  action: DispatchAction | null;
  status: DispatchRunStatus;
  source: VoiceTranscriptSource | 'typed';
  reason: string | null;
  createdAt: string;
}

export interface DispatchExample {
  phrase: string;
  description: string;
}

export const VOICE_STATUS_LABELS: Record<VoiceSessionStatus, string> = {
  idle: 'Idle',
  listening: 'Listening',
  transcribing: 'Transcribing',
  result: 'Transcription ready',
  error: 'Error',
};

export const VOICE_RECORDING_MODES: { value: VoiceRecordingMode; label: string; description: string }[] = [
  { value: 'push_to_talk', label: 'Push to talk', description: 'Hold the shortcut or microphone button while you speak.' },
  { value: 'toggle', label: 'Toggle', description: 'Press once to start listening and press again to stop.' },
];

export const VOICE_DECISIONS: { value: VoiceDecisionKind; label: string }[] = [
  { value: 'allow-once', label: 'Allow once' },
  { value: 'deny', label: 'Deny' },
  { value: 'standing', label: 'Always allow' },
  { value: 'pick', label: 'Pick from offer' },
];

export const VOICE_MODEL_CATALOG_ERROR =
  "Voice dictation couldn't access the transcription model catalog. If you're using a managed work computer, your organization's network or security settings may restrict this connection. Contact your internal IT or security team, then try again.";

export const VOICE_MODELS: VoiceModel[] = [
  {
    id: 'voice-model-tiny',
    alias: 'tiny',
    label: 'Whisper Tiny',
    language: 'Multilingual',
    sizeMb: 75,
    isDownloaded: true,
    description: 'Fastest model for short commands and quick notes.',
  },
  {
    id: 'voice-model-base',
    alias: 'base',
    label: 'Whisper Base',
    language: 'Multilingual',
    sizeMb: 142,
    isDownloaded: true,
    description: 'Balanced accuracy and speed for everyday dictation.',
  },
  {
    id: 'voice-model-small',
    alias: 'small',
    label: 'Whisper Small',
    language: 'Multilingual',
    sizeMb: 466,
    isDownloaded: false,
    description: 'Better accuracy for longer sentences and technical terms.',
  },
  {
    id: 'voice-model-medium',
    alias: 'medium',
    label: 'Whisper Medium',
    language: 'Multilingual',
    sizeMb: 1500,
    isDownloaded: false,
    description: 'High accuracy at a slower transcription speed.',
  },
  {
    id: 'voice-model-large-turbo',
    alias: 'large-turbo',
    label: 'Whisper Large Turbo',
    language: 'Multilingual',
    sizeMb: 809,
    isDownloaded: false,
    description: 'Largest fast model, recommended for mixed-language speech.',
  },
];

export const DEFAULT_VOICE_MODEL_ALIAS = 'base';

export const VOICE_LANGUAGES: VoiceLanguage[] = [
  { code: 'en-US', label: 'English (United States)', nativeLabel: 'English' },
  { code: 'en-GB', label: 'English (United Kingdom)', nativeLabel: 'English' },
  { code: 'zh-CN', label: 'Chinese (Simplified)', nativeLabel: '简体中文' },
  { code: 'zh-TW', label: 'Chinese (Traditional)', nativeLabel: '繁體中文' },
  { code: 'ja-JP', label: 'Japanese', nativeLabel: '日本語' },
  { code: 'ko-KR', label: 'Korean', nativeLabel: '한국어' },
  { code: 'es-ES', label: 'Spanish', nativeLabel: 'Español' },
  { code: 'fr-FR', label: 'French', nativeLabel: 'Français' },
  { code: 'de-DE', label: 'German', nativeLabel: 'Deutsch' },
  { code: 'pt-BR', label: 'Portuguese (Brazil)', nativeLabel: 'Português' },
  { code: 'it-IT', label: 'Italian', nativeLabel: 'Italiano' },
  { code: 'ru-RU', label: 'Russian', nativeLabel: 'Русский' },
];

export const DEFAULT_VOICE_SHORTCUT: VoiceShortcut = { keys: ['Meta', 'Shift', 'Space'] };

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  recordingMode: 'push_to_talk',
  modelAlias: DEFAULT_VOICE_MODEL_ALIAS,
  inputDeviceId: 'default',
  language: 'en-US',
  shortcut: DEFAULT_VOICE_SHORTCUT,
  pauseMediaDuringDictation: true,
  soundEnabled: true,
};

export const VOICE_MAX_DISPATCH_BYTES = 4096;

export const DISPATCH_NO_MATCH_REASON = 'No action proposed. Try naming the action and its target.';

export const DISPATCH_EXAMPLES: DispatchExample[] = [
  { phrase: 'Open Settings', description: 'Jump to the Settings page.' },
  { phrase: 'Toggle sidebar', description: 'Show or hide the primary navigation.' },
  { phrase: 'Zoom in', description: 'Increase the interface zoom level.' },
  { phrase: 'Search for voice settings', description: 'Open search with that query.' },
  { phrase: 'Answer the agent: allow once', description: 'Respond to a pending agent prompt.' },
  { phrase: "What's running?", description: 'Inspect active sessions and workflows.' },
  { phrase: 'Switch to dark theme', description: 'Change the interface theme.' },
  { phrase: 'Delete draft', description: 'Asks for confirmation before removing a draft.' },
];

export const VOICE_HINT_KEYS = ['open', 'go to', 'show', 'toggle', 'zoom', 'search', 'answer', 'switch', 'delete', 'merge'];

export const SIMULATED_TRANSCRIPTS = [
  'open settings',
  'toggle sidebar',
  'zoom in',
  "what's running?",
  'answer the agent: allow once',
  'search for voice settings',
  'switch to dark theme',
  'go to pull requests',
];

export function formatVoiceModelSize(sizeMb: number | null): string | null {
  if (sizeMb === null) return null;
  if (sizeMb >= 1024) return `${(sizeMb / 1024).toFixed(sizeMb >= 10240 ? 0 : 1)} GB`;
  return `${sizeMb} MB`;
}

export function formatVoiceShortcut(shortcut: VoiceShortcut): string {
  return shortcut.keys.join('+');
}

const IGNORED_SHORTCUT_KEYS = new Set(['Meta', 'Control', 'Alt', 'Shift', 'CapsLock', 'Tab', 'Fn']);

export interface ShortcutKeyEvent {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

export function voiceShortcutFromKeyEvent(event: ShortcutKeyEvent): VoiceShortcut | null {
  if (event.key === 'Escape') return null;
  const modifiers: string[] = [];
  if (event.metaKey) modifiers.push('Meta');
  if (event.ctrlKey) modifiers.push('Ctrl');
  if (event.altKey) modifiers.push('Alt');
  if (event.shiftKey) modifiers.push('Shift');
  let key = event.key;
  if (key === ' ') key = 'Space';
  else if (key.length === 1) key = key.toUpperCase();
  if (IGNORED_SHORTCUT_KEYS.has(key) || modifiers.length === 0) return null;
  return { keys: [...modifiers, key] };
}

export function isVoiceShortcutUsable(shortcut: VoiceShortcut): boolean {
  return shortcut.keys.length >= 2 && shortcut.keys.some((key) => ['Meta', 'Ctrl', 'Alt', 'Shift'].includes(key));
}

export function findVoiceModel(models: VoiceModel[], alias: string): VoiceModel | undefined {
  return models.find((model) => model.alias === alias);
}

export function resolveSelectedVoiceModel(models: VoiceModel[], alias: string): VoiceModel | undefined {
  const preferred = findVoiceModel(models, alias);
  if (preferred) return preferred;
  return models.find((model) => model.isDownloaded) ?? models[0];
}

export function joinVoiceTranscript(committed: string, pending: string): string {
  const trimmedPending = pending.trimStart();
  if (!trimmedPending) return committed;
  if (!committed) return trimmedPending;
  return `${committed} ${trimmedPending}`;
}

export function stripVoiceLanguageTags(text: string): string {
  const cleaned = text
    .replace(/[ \t]*<[a-z]{2,3}-[a-z]{2,3}>[ \t]*/gi, (match, offset: number, source: string) => {
      const before = source.slice(0, offset);
      const after = source.slice(offset + match.length);
      const needsSpace = before.length > 0 && after.length > 0 && !/[\s([{]$/.test(before) && !/^\s|^[,.;:!?)}\]'"]/.test(after);
      return needsSpace ? ' ' : '';
    })
    .replace(/[ \t]{2,}/g, ' ');
  const trailing = /[ \t]*<[a-z]{0,3}(?:-[a-z]{0,3})?$/i.exec(cleaned);
  return (trailing ? cleaned.slice(0, trailing.index) : cleaned).trim();
}

export function createSimulatedTranscript(audioHint?: string, sequence = 0): { text: string; confidence: number } {
  const hint = audioHint?.trim();
  const text = hint ? hint : SIMULATED_TRANSCRIPTS[Math.abs(sequence) % SIMULATED_TRANSCRIPTS.length];
  const spread = (sequence * 37 + text.length * 11) % 89;
  const confidence = Number((0.91 + spread / 1000).toFixed(3));
  return { text, confidence };
}

const DISPATCH_ROUTES: Record<string, string> = {
  settings: '/settings',
  'pull requests': '/pulls',
  pulls: '/pulls',
  issues: '/issues',
  commits: '/commits',
  chats: '/chats',
  workspaces: '/workspaces',
  spaces: '/spaces',
  recent: '/recent',
  inbox: '/inbox',
  mywork: '/mywork',
  'my work': '/mywork',
  extensions: '/extensions',
  workflows: '/workflows',
  pulse: '/pulse',
  security: '/security',
  activity: '/activity',
  health: '/health',
  home: '/',
  templates: '/templates',
};

const RISKY_DISPATCH_PATTERN = /\b(delete|remove|merge|discard|drop|close pull request|send)\b/;

function normalizeDispatchText(text: string): string {
  return text.trim().replace(/\s+/g, ' ').replace(/[.!?]+$/g, '');
}

function makeAction(action: Omit<DispatchAction, 'requiresConfirmation' | 'decision'>, risky: boolean): DispatchAction {
  return {
    ...action,
    requiresConfirmation: risky,
    decision: risky ? 'allow-once' : 'standing',
  };
}

export function matchDispatchCommand(rawText: string): DispatchMatch {
  const text = normalizeDispatchText(rawText);
  if (!text) return { matched: false, action: null, reason: DISPATCH_NO_MATCH_REASON };
  const lower = text.toLowerCase();

  const navigateMatch = /^(?:open|go to|show|switch to)\s+(?:the\s+)?(.+)$/.exec(lower);
  if (navigateMatch) {
    const destination = navigateMatch[1].trim();
    const route = DISPATCH_ROUTES[destination];
    if (route) {
      return {
        matched: true,
        action: makeAction(
          { kind: 'navigate', label: `Open ${destination}`, target: route, detail: `Navigate to ${route}` },
          false,
        ),
        reason: null,
      };
    }
    if (destination === 'dark theme' || destination === 'light theme') {
      const theme = destination.startsWith('dark') ? 'dark' : 'light';
      return {
        matched: true,
        action: makeAction({ kind: 'theme', label: `Switch to ${theme} theme`, target: theme, detail: `Set the interface theme to ${theme}` }, false),
        reason: null,
      };
    }
  }

  if (/^(?:toggle|open|close|hide|show)\s+(?:the\s+)?sidebar$/.test(lower) || /^toggle\s+(?:the\s+)?navigation$/.test(lower)) {
    return {
      matched: true,
      action: makeAction({ kind: 'toggle', label: 'Toggle sidebar', target: 'sidebar', detail: 'Show or hide the primary navigation' }, false),
      reason: null,
    };
  }

  if (/^zoom in$/.test(lower) || /^zoom out$/.test(lower) || /^reset zoom$/.test(lower)) {
    const target = lower === 'zoom in' ? 'in' : lower === 'zoom out' ? 'out' : 'reset';
    return {
      matched: true,
      action: makeAction({ kind: 'zoom', label: `Zoom ${target === 'reset' ? 'reset' : target}`, target, detail: `Adjust interface zoom (${target})` }, false),
      reason: null,
    };
  }

  const searchMatch = /^search(?:\s+for)?\s+(.+)$/.exec(lower);
  if (searchMatch) {
    const query = searchMatch[1].trim();
    return {
      matched: true,
      action: makeAction({ kind: 'search', label: `Search for ${query}`, target: query, detail: `Open search with query "${query}"` }, false),
      reason: null,
    };
  }

  const answerMatch = /^(?:answer(?:\s+the)?\s+agent|respond(?:\s+with)?|allow|deny)(?:[:\s]+(.+))?$/.exec(lower);
  if (answerMatch) {
    const response = (answerMatch[1] ?? (lower.startsWith('allow') ? 'allow once' : lower.startsWith('deny') ? 'deny' : '')).trim();
    if (!response) {
      return { matched: false, action: null, reason: 'Say what to answer, for example "Answer the agent: allow once".' };
    }
    const decision: VoiceDecisionKind = response.includes('deny') || response === 'no' ? 'deny' : response.includes('always') ? 'standing' : response.includes('pick') ? 'pick' : 'allow-once';
    return {
      matched: true,
      action: makeAction(
        { kind: 'agent-answer', label: `Answer the agent: ${response}`, target: response, detail: `Reply to the pending agent prompt with "${response}"` },
        false,
      ),
      reason: null,
    };
  }

  if (/^what(?:'s| is) running\??$/.test(lower) || /^what(?:'s| is) happening\??$/.test(lower)) {
    return {
      matched: true,
      action: makeAction({ kind: 'command', label: "What's running?", target: 'dispatch-status', detail: 'List active sessions and workflows' }, false),
      reason: null,
    };
  }

  const runMatch = /^(?:run|start)\s+(.+)$/.exec(lower);
  if (runMatch) {
    const task = runMatch[1].trim();
    const risky = RISKY_DISPATCH_PATTERN.test(task);
    return {
      matched: true,
      action: makeAction({ kind: 'command', label: `Run ${task}`, target: task, detail: `Run "${task}" through Dispatch` }, risky),
      reason: null,
    };
  }

  const riskyMatch = /^(delete|remove|merge|discard|drop|close|send)\s+(.+)$/.exec(lower);
  if (riskyMatch) {
    const verb = riskyMatch[1];
    const target = riskyMatch[2].trim();
    return {
      matched: true,
      action: makeAction({ kind: 'command', label: `${verb[0].toUpperCase()}${verb.slice(1)} ${target}`, target, detail: `Dispatch will ask before it ${verb}s "${target}"` }, true),
      reason: null,
    };
  }

  const newMatch = /^new\s+(chat|session|workspace)$/.exec(lower);
  if (newMatch) {
    const target = newMatch[1] === 'workspace' ? '/workspaces' : '/new';
    return {
      matched: true,
      action: makeAction({ kind: 'navigate', label: `New ${newMatch[1]}`, target, detail: `Open ${target}` }, false),
      reason: null,
    };
  }

  return { matched: false, action: null, reason: DISPATCH_NO_MATCH_REASON };
}
