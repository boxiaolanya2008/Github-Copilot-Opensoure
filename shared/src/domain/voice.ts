export const VOICE_RPC = {
  isSupported: 'is_voice_supported',
  listInputDevices: 'list_voice_input_devices',
  testInputDevice: 'test_voice_input_device',
  microphoneStatus: 'voice_microphone_status',
  requestMicrophoneAccess: 'request_voice_microphone_access',
  openMicrophonePreferences: 'open_voice_microphone_preferences',
  listModels: 'list_voice_transcription_models',
  downloadModel: 'download_voice_transcription_model',
  deleteModel: 'delete_voice_transcription_model',
  listLanguages: 'list_voice_keyboard_languages',
  startSession: 'start_voice_transcription_session',
  stopSession: 'stop_voice_transcription_session',
  controlDecide: 'voice_control_decide',
  controlWarmDecide: 'voice_control_warm_decide',
  controlAppendTrace: 'voice_control_append_trace',
  controlState: 'voice_control',
  dispatchDecide: 'dispatch_decide',
  dispatchSendToCoordinator: 'dispatch_send_to_coordinator',
  dispatchVoiceLeaseStatus: 'dispatch_voice_lease_status',
  dispatchVoiceClaim: 'dispatch_voice_claim_microphone',
  dispatchVoiceRelease: 'dispatch_voice_release_microphone',
  dispatchVoiceCreateSession: 'dispatch_voice_create_session',
  sessionDispatchState: 'session_dispatch_state',
  mainTranscript: 'get_main_session_transcript',
  mainTranscriptEvent: 'main_session_transcript',
  voiceDecision: 'voice_decision',
} as const;

export const VOICE_ALIAS_RPC = {
  startSession: 'voice_start_session',
  stopSession: 'voice_stop_session',
  transcribe: 'voice_transcribe',
  listModels: 'voice_list_models',
  history: 'voice_history',
} as const;

export const VOICE_EVENTS = {
  state: 'voice_state',
  transcription: 'voice-transcription-event',
  inputLevel: 'voice-input-level',
  dispatchState: 'dispatch_state',
} as const;

export const VOICE_SETTINGS_KEYS = {
  recordingMode: 'voice.recordingMode',
  pauseMedia: 'voice.pauseMedia',
  dictationLanguage: 'voice.dictationLanguage',
  model: 'voice.model',
  inputDevice: 'voice.inputDevice',
  shortcut: 'voice.shortcut',
  controlListen: 'voice.control.listen',
} as const;

export const VOICE_AUTO_LANGUAGE = 'auto';
export const VOICE_DEFAULT_INPUT_DEVICE_ID = 'default';

export const VOICE_UNSUPPORTED_COPY =
  "Voice dictation isn't supported in this browser. It needs the Web Speech API (SpeechRecognition), which is available in Chromium-based browsers such as Chrome and Edge.";

export const VOICE_NO_MODELS_COPY =
  "No speech-to-text models are configured. Voice dictation uses your browser's built-in speech recognition and does not download a model.";

export const VOICE_DISPATCH_NOT_ENABLED = 'Copilot Dispatch is not enabled.';

export type VoiceRecordingMode = 'push_to_talk' | 'toggle';

export function isRecordingModeValue(value: unknown): value is VoiceRecordingMode {
  return value === 'push_to_talk' || value === 'toggle';
}

export type VoiceSessionOwner = 'control' | 'composer' | 'shortcut' | 'dispatch';

export interface VoiceModel {
  id: string;
  alias: string;
  displayName: string;
  fileSizeMb: number | null;
  isDownloaded: boolean;
  isLoaded?: boolean;
  multilingual?: boolean;
  languages?: string[];
}

export interface VoiceInputDevice {
  id: string;
  label: string;
  isDefault?: boolean;
}

export interface VoiceDeviceTestResult {
  inputDeviceId: string;
  inputDeviceLabel: string;
  sampleRate: number;
  channels: number;
  sampleFormat: string;
  samples: number;
  rms: number;
  peak: number;
  signalDetected: boolean;
  audioDataUrl: string;
}

export interface VoiceLanguage {
  value: string;
  label: string;
}

export interface VoiceShortcut {
  keys: string;
  hintKeys: string[];
  useKeyCode: boolean;
}

export interface VoiceSettingsSnapshot {
  recordingMode: VoiceRecordingMode;
  pauseMedia: boolean;
  dictationLanguage: string;
  model: string | null;
  inputDevice: string;
  shortcut: VoiceShortcut;
}

export interface VoiceDownloadProgress {
  modelId: string;
  percent: number;
}

export interface VoiceHistoryEntry {
  id: string;
  sessionId: string | null;
  text: string;
  modelAlias: string | null;
  language: string;
  startedAt: string;
  endedAt: string;
  durationMs: number;
}

export interface VoiceSessionStartParams {
  modelAlias?: string;
  language?: string;
  inputDeviceId?: string;
  sampleRate?: number;
  channels?: number;
  bitsPerSample?: number;
  pauseMedia?: boolean;
  owner?: VoiceSessionOwner;
}

export interface VoiceSessionStartResult {
  sessionId: string;
  modelAlias: string | null;
  language: string;
  inputDeviceId: string;
  owner: VoiceSessionOwner;
  startedAt: string;
}

export interface VoiceTranscribeParams {
  sessionId?: string | null;
  text?: string;
  durationMs?: number;
}

export interface VoiceTranscribeResult {
  text: string;
  isFinal: boolean;
  modelAlias: string | null;
  language: string;
}

export interface VoiceStateSnapshot {
  supported: boolean;
  available: boolean;
  recording: boolean;
  recordingMode: VoiceRecordingMode;
  sessionId: string | null;
  owner: VoiceSessionOwner | null;
  modelAlias: string | null;
  inputDeviceId: string;
  activeDownload: VoiceDownloadProgress | null;
  updatedAt: string;
}

export type VoiceStateReason =
  | 'snapshot'
  | 'session_started'
  | 'session_stopped'
  | 'model_download_started'
  | 'model_download_complete'
  | 'model_deleted'
  | 'settings_changed'
  | 'history_updated';

export interface VoiceStateEvent extends VoiceStateSnapshot {
  type: typeof VOICE_EVENTS.state;
  reason: VoiceStateReason;
}

export interface VoiceTranscriptionEvent {
  type: typeof VOICE_EVENTS.transcription;
  event: 'partial' | 'final' | 'error' | 'closed' | 'stopped';
  sessionId: string;
  text?: string;
  isFinal?: boolean;
  startTime?: number | null;
  endTime?: number | null;
  error?: string;
}

export interface VoiceInputLevelEvent {
  type: typeof VOICE_EVENTS.inputLevel;
  rms: number;
  peak: number;
}

export type VoiceControlStatusKind =
  | 'idle'
  | 'listening'
  | 'closing-soon'
  | 'pressed'
  | 'confirm'
  | 'countdown'
  | 'offer'
  | 'no-match'
  | 'dropped'
  | 'stopped'
  | 'refused'
  | 'session'
  | 'thinking';

export interface VoiceControlLine {
  kind: VoiceControlStatusKind;
  message: string;
  announce?: boolean;
  sequence?: number;
}

export interface VoiceControlRequestControl {
  id: string;
  role: string;
  name?: string;
  section?: string;
  weight?: number;
  refusal?: string;
}

export interface VoiceControlRequest {
  id: string;
  transcript: string;
  mode: string;
  controls: VoiceControlRequestControl[];
  commands: string[];
  prompts: string[];
}

export interface VoiceControlReply {
  kind: 'pressed' | 'ran' | 'refused' | 'offered' | 'confirmed' | 'none';
  ms: number;
  model?: string;
  failure?: string;
}

export interface VoiceControlDecideResult {
  kind: 'answered' | 'none' | 'failed';
  model: string;
  reply: VoiceControlReply;
  answer?: unknown;
  failure?: string;
}

export interface VoiceControlTraceLine {
  id: string;
  version: number;
  transcript: string;
  mode: string;
  endedBy: string;
  startedAt: number;
  durationMs: number;
  waitMs: number;
}

export type VoiceControlDecision = {
  'data-voice-decision'?: 'allow-once' | 'deny' | 'standing' | 'pick';
};

export const VOICE_DECISION_VALUES = ['allow-once', 'deny', 'standing', 'pick'] as const;
export type VoiceDecisionKind = (typeof VOICE_DECISION_VALUES)[number];

export interface DispatchCoordinator {
  id: string;
  label: string;
  project?: string;
}

export interface DispatchSessionSummary {
  id: string;
  label: string;
  status: string;
  pendingIds: string[];
  hasPermissionPrompt?: boolean;
}

export interface DispatchResultPreview {
  id: string;
  sessionId: string;
  text: string;
}

export interface DispatchAnswerable {
  id: string;
  choice: string;
  sessionId: string;
}

export interface DispatchDigest {
  sessions: DispatchSessionSummary[];
  latestCoordinatorReply?: string | null;
  newestResults?: DispatchResultPreview[];
  answerable?: DispatchAnswerable[];
}

export interface DispatchContextSession {
  id: string;
  label: string;
  status: string;
}

export interface DispatchContextAnswerable {
  id: string;
  choice: string;
  sessionId: string;
}

export interface DispatchContextCoordinator {
  id: string;
  label: string;
}

export interface DispatchContext {
  sessions: DispatchContextSession[];
  answerable: DispatchContextAnswerable[];
  coordinators: DispatchContextCoordinator[];
}

export interface DispatchOptionTarget {
  sessionId: string;
  choice: string;
  displayChoice: string;
  question: string;
}

export type DispatchAction =
  | { tool: 'send_to_coordinator'; text: string }
  | { tool: 'reply' }
  | { tool: 'navigate'; id: string; path: string; label: string }
  | { tool: 'retarget'; coordinator: string }
  | { tool: 'open'; id: string; label: string }
  | { tool: 'answer_pending'; option: DispatchOptionTarget; sessionId: string }
  | { tool: 'get_digest' }
  | { tool: 'stop' };

export interface DispatchNavigationTarget {
  id: string;
  label: string;
  path: string;
  aliases: string[];
}

export const DISPATCH_NAVIGATION_TARGETS: readonly DispatchNavigationTarget[] = [
  { id: 'home', label: 'Home', path: '/', aliases: ['home', 'home page'] },
  {
    id: 'new-session',
    label: 'New session',
    path: '/new',
    aliases: ['new session', 'new chat', 'start a new session', 'create a new session', 'start new session', 'new'],
  },
  { id: 'settings', label: 'Settings', path: '/settings', aliases: ['settings', 'setting', 'preferences'] },
  { id: 'pulls', label: 'Pull requests', path: '/pulls', aliases: ['pulls', 'pull requests', 'pull request', 'prs', 'pr'] },
  { id: 'issues', label: 'Issues', path: '/issues', aliases: ['issues', 'issue list'] },
  { id: 'my-work', label: 'My Work', path: '/mywork', aliases: ['my work', 'mywork'] },
  { id: 'inbox', label: 'Inbox', path: '/inbox', aliases: ['inbox', 'notifications'] },
  { id: 'chats', label: 'Chats', path: '/chats', aliases: ['chats', 'conversations', 'sessions', 'all chats'] },
  { id: 'my-copilot', label: 'My Copilot', path: '/my-copilot', aliases: ['my copilot'] },
  { id: 'workspaces', label: 'Workspaces', path: '/workspaces', aliases: ['workspaces', 'workspace'] },
  { id: 'code', label: 'Code', path: '/code', aliases: ['code', 'repositories', 'repos'] },
  { id: 'recent', label: 'Recent', path: '/recent', aliases: ['recent', 'recent items'] },
  { id: 'search', label: 'Search', path: '/search', aliases: ['search'] },
  {
    id: 'extensions',
    label: 'Customize',
    path: '/extensions',
    aliases: ['extensions', 'customize', 'integrations', 'mcp', 'plugins'],
  },
  { id: 'workflows', label: 'Automations', path: '/workflows', aliases: ['workflows', 'automations', 'automation'] },
  { id: 'security', label: 'Security', path: '/security', aliases: ['security', 'security alerts'] },
  { id: 'activity', label: 'Activity', path: '/activity', aliases: ['activity'] },
  { id: 'pulse', label: 'Pulse', path: '/pulse', aliases: ['pulse'] },
  { id: 'health', label: 'Health', path: '/health', aliases: ['health'] },
  { id: 'dashboards', label: 'Dashboards', path: '/spaces', aliases: ['dashboards', 'dashboard', 'spaces'] },
  { id: 'templates', label: 'Templates', path: '/templates', aliases: ['templates', 'template'] },
  {
    id: 'cloud-projects',
    label: 'Cloud projects',
    path: '/cloud-projects',
    aliases: ['cloud projects', 'cloud project'],
  },
  {
    id: 'software-factories',
    label: 'Software factories',
    path: '/software-factories',
    aliases: ['software factories', 'software factory'],
  },
  { id: 'commits', label: 'Commits', path: '/commits', aliases: ['commits', 'commit history'] },
];

function normalizeDispatchPhrase(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^[\s"']+/u, '')
    .replace(/[.!?\s"']+$/u, '')
    .replace(/^(?:please\s+)?/u, '')
    .replace(/^(?:open|go to|go|goto|show|launch|navigate to|switch to|take me to)\s+/u, '')
    .replace(/^the\s+/u, '')
    .replace(/\s+(?:page|view|screen|tab|panel)$/u, '')
    .replace(/\s+/gu, ' ')
    .trim();
}

export function matchDispatchNavigation(raw: string): { id: string; path: string; label: string } | null {
  const normalized = normalizeDispatchPhrase(raw);
  if (!normalized) return null;
  for (const target of DISPATCH_NAVIGATION_TARGETS) {
    if (normalized === target.label.toLowerCase() || target.aliases.includes(normalized)) {
      return { id: target.id, path: target.path, label: target.label };
    }
  }
  return null;
}

export interface DispatchDecideParams {
  coordinatorId: string;
  text: string;
  context: DispatchContext;
}

export interface DispatchVoiceLease {
  leaseId: string | null;
  owner: 'dispatch' | null;
  active: boolean;
  expiresAt: string | null;
}

export interface DispatchVoiceSession {
  sessionId: string;
  providerId: string;
  modelId: string;
  createdAt: string;
}

export interface DispatchStateEvent {
  type: typeof VOICE_EVENTS.dispatchState;
  messages?: Array<{ id: string; coordinatorId: string; text: string; sentAt: string }>;
  lease?: DispatchVoiceLease;
}

export const VOICE_DICTATION_LANGUAGES: VoiceLanguage[] = [
  { value: 'ar-AR', label: 'Arabic' },
  { value: 'bg-BG', label: 'Bulgarian' },
  { value: 'zh-CN', label: 'Chinese (Mandarin)' },
  { value: 'hr-HR', label: 'Croatian' },
  { value: 'cs-CZ', label: 'Czech' },
  { value: 'da-DK', label: 'Danish' },
  { value: 'nl-NL', label: 'Dutch' },
  { value: 'en-GB', label: 'English (United Kingdom)' },
  { value: 'en-US', label: 'English (United States)' },
  { value: 'et-EE', label: 'Estonian' },
  { value: 'fi-FI', label: 'Finnish' },
  { value: 'fr-CA', label: 'French (Canada)' },
  { value: 'fr-FR', label: 'French (France)' },
  { value: 'de-DE', label: 'German' },
  { value: 'hi-IN', label: 'Hindi' },
  { value: 'hu-HU', label: 'Hungarian' },
  { value: 'it-IT', label: 'Italian' },
  { value: 'ja-JP', label: 'Japanese' },
  { value: 'ko-KR', label: 'Korean' },
  { value: 'nb-NO', label: 'Norwegian (Bokmal)' },
  { value: 'pl-PL', label: 'Polish' },
  { value: 'pt-BR', label: 'Portuguese (Brazil)' },
  { value: 'pt-PT', label: 'Portuguese (Portugal)' },
  { value: 'ro-RO', label: 'Romanian' },
  { value: 'ru-RU', label: 'Russian' },
  { value: 'sk-SK', label: 'Slovak' },
  { value: 'es-ES', label: 'Spanish (Spain)' },
  { value: 'es-US', label: 'Spanish (United States)' },
  { value: 'sv-SE', label: 'Swedish' },
  { value: 'tr-TR', label: 'Turkish' },
  { value: 'uk-UA', label: 'Ukrainian' },
  { value: 'vi-VN', label: 'Vietnamese' },
];

export function isMacPlatform(): boolean {
  return typeof navigator !== 'undefined' && /mac|ipod|iphone|ipad/i.test(navigator.userAgent);
}

export function defaultVoiceShortcut(mac = isMacPlatform()): VoiceShortcut {
  return mac
    ? { keys: 'alt+Space', hintKeys: ['alt', 'space'], useKeyCode: true }
    : { keys: 'ctrl+Space', hintKeys: ['control', 'space'], useKeyCode: true };
}

export function defaultVoiceSettings(): VoiceSettingsSnapshot {
  return {
    recordingMode: 'push_to_talk',
    pauseMedia: false,
    dictationLanguage: VOICE_AUTO_LANGUAGE,
    model: null,
    inputDevice: VOICE_DEFAULT_INPUT_DEVICE_ID,
    shortcut: defaultVoiceShortcut(),
  };
}

export function voiceModelDisplayName(model: Pick<VoiceModel, 'alias' | 'displayName'>): string {
  return model.displayName.trim() || model.alias;
}

export function formatVoiceModelSize(sizeMb: number | null | undefined): string | null {
  if (sizeMb === null || sizeMb === undefined) return null;
  if (sizeMb >= 1024) return `${(sizeMb / 1024).toFixed(sizeMb >= 10240 ? 0 : 1)} GB`;
  return `${sizeMb} MB`;
}

export function isDictationLanguageSupported(value: string): boolean {
  return value === VOICE_AUTO_LANGUAGE || VOICE_DICTATION_LANGUAGES.some((language) => language.value === value);
}

export function dictationLanguageLabel(value: string): string {
  if (value === VOICE_AUTO_LANGUAGE) return 'Auto';
  return VOICE_DICTATION_LANGUAGES.find((language) => language.value === value)?.label ?? 'Auto';
}

export function selectVoiceModel(models: VoiceModel[], modelIdOrAlias: string | null | undefined): VoiceModel | undefined {
  if (!modelIdOrAlias) return undefined;
  return (
    models.find((model) => model.id === modelIdOrAlias) ??
    models.find((model) => model.alias === modelIdOrAlias && model.isDownloaded) ??
    models.find((model) => model.alias === modelIdOrAlias)
  );
}

export function voiceModelToLanguageCode(language: string): string {
  if (language !== VOICE_AUTO_LANGUAGE) return language;
  if (typeof navigator !== 'undefined' && navigator.language) return navigator.language;
  return 'en-US';
}
