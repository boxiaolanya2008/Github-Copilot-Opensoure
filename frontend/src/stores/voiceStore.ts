import {
  DEFAULT_VOICE_MODEL_ALIAS,
  DEFAULT_VOICE_SETTINGS,
  DISPATCH_NO_MATCH_REASON,
  VOICE_MAX_DISPATCH_BYTES,
  VOICE_MODELS,
  VOICE_MODEL_CATALOG_ERROR,
  createSimulatedTranscript,
  findVoiceModel,
  isVoiceShortcutUsable,
  matchDispatchCommand,
  resolveSelectedVoiceModel,
  type DispatchAction,
  type DispatchRecord,
  type VoiceDevice,
  type VoiceHistoryEntry,
  type VoiceHistoryResult,
  type VoiceListModelsResult,
  type VoiceModel,
  type VoiceRecordingMode,
  type VoiceSessionStatus,
  type VoiceSettings,
  type VoiceShortcut,
  type VoiceStartSessionResult,
  type VoiceStateEvent,
  type VoiceTranscribeResult,
  type VoiceTranscriptionResult,
} from '@shared/domain/voice';
import { createStore, useStore } from '@/lib/store';
import { invoke, rpcErrorCode, subscribe, subscribeTransportStatus } from '@/lib/transport';
import { uid } from '@/lib/utils';
import {
  DEFAULT_VOICE_DEVICE,
  createBrowserSpeechRecognizer,
  detectSpeechRecognitionSupport,
  listInputDevices,
  type BrowserSpeechRecognizer,
} from '@/features/voice/browserSpeech';

export interface VoiceState {
  status: VoiceSessionStatus;
  sessionId: string | null;
  mode: VoiceRecordingMode;
  selectedModel: string;
  inputDeviceId: string;
  language: string;
  pauseMediaDuringDictation: boolean;
  soundEnabled: boolean;
  shortcut: VoiceShortcut;
  models: VoiceModel[];
  modelsLoading: boolean;
  catalogError: string | null;
  downloadingModel: string | null;
  devices: VoiceDevice[];
  browserSpeechSupported: boolean;
  partialText: string;
  result: VoiceTranscriptionResult | null;
  error: string | null;
  history: VoiceHistoryEntry[];
  historyLoading: boolean;
  dispatchRecords: DispatchRecord[];
  dispatchError: string | null;
}

const SETTINGS_KEY = 'copilot-rebuild.voice.settings';
const DISPATCH_KEY = 'copilot-rebuild.voice.dispatch';
const DOWNLOADED_KEY = 'copilot-rebuild.voice.downloadedModels';
const ZOOM_KEY = 'copilot-rebuild.voice.zoom';
const MAX_DISPATCH_RECORDS = 100;
const BROWSER_FINALIZE_TIMEOUT_MS = 2500;

function readStoredJson<T>(key: string, fallback: T): T {
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStoredJson(key: string, value: unknown): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be unavailable in private mode; in-memory state still works.
  }
}

function loadStoredSettings(): VoiceSettings {
  const stored = readStoredJson<Partial<VoiceSettings>>(SETTINGS_KEY, {});
  const shortcut = Array.isArray(stored.shortcut?.keys) && stored.shortcut.keys.length > 0 ? stored.shortcut : DEFAULT_VOICE_SETTINGS.shortcut;
  return {
    recordingMode: stored.recordingMode === 'toggle' ? 'toggle' : DEFAULT_VOICE_SETTINGS.recordingMode,
    modelAlias: typeof stored.modelAlias === 'string' ? stored.modelAlias : DEFAULT_VOICE_SETTINGS.modelAlias,
    inputDeviceId: typeof stored.inputDeviceId === 'string' ? stored.inputDeviceId : DEFAULT_VOICE_SETTINGS.inputDeviceId,
    language: typeof stored.language === 'string' ? stored.language : DEFAULT_VOICE_SETTINGS.language,
    shortcut,
    pauseMediaDuringDictation:
      typeof stored.pauseMediaDuringDictation === 'boolean'
        ? stored.pauseMediaDuringDictation
        : DEFAULT_VOICE_SETTINGS.pauseMediaDuringDictation,
    soundEnabled: typeof stored.soundEnabled === 'boolean' ? stored.soundEnabled : DEFAULT_VOICE_SETTINGS.soundEnabled,
  };
}

function loadDownloadedOverrides(): string[] {
  const aliases = readStoredJson<unknown>(DOWNLOADED_KEY, []);
  return Array.isArray(aliases) ? aliases.filter((alias): alias is string => typeof alias === 'string') : [];
}

function applyDownloadedOverrides(models: VoiceModel[]): VoiceModel[] {
  const overrides = new Set(loadDownloadedOverrides());
  return models.map((model) => (overrides.has(model.alias) ? { ...model, isDownloaded: true } : { ...model }));
}

function loadStoredDispatchRecords(): DispatchRecord[] {
  const records = readStoredJson<unknown>(DISPATCH_KEY, []);
  if (!Array.isArray(records)) return [];
  return records.filter(
    (record): record is DispatchRecord =>
      typeof record === 'object' && record !== null && typeof (record as DispatchRecord).id === 'string' && typeof (record as DispatchRecord).text === 'string',
  );
}

const settings = loadStoredSettings();
const initialModels = applyDownloadedOverrides(VOICE_MODELS);

const initialVoiceState: VoiceState = {
  status: 'idle',
  sessionId: null,
  mode: settings.recordingMode,
  selectedModel: settings.modelAlias,
  inputDeviceId: settings.inputDeviceId,
  language: settings.language,
  pauseMediaDuringDictation: settings.pauseMediaDuringDictation,
  soundEnabled: settings.soundEnabled,
  shortcut: settings.shortcut,
  models: initialModels,
  modelsLoading: false,
  catalogError: null,
  downloadingModel: null,
  devices: [DEFAULT_VOICE_DEVICE],
  browserSpeechSupported: detectSpeechRecognitionSupport(),
  partialText: '',
  result: null,
  error: null,
  history: [],
  historyLoading: false,
  dispatchRecords: loadStoredDispatchRecords(),
  dispatchError: null,
};

const store = createStore<VoiceState>(initialVoiceState);

export const voiceStore = store;

export function useVoiceStore<U>(selector: (state: VoiceState) => U): U {
  return useStore(store, selector);
}

let activeRecognizer: BrowserSpeechRecognizer | null = null;
let browserFinalReceived = false;
let finishingSessionId: string | null = null;
let sessionStartedAt: number | null = null;
let finishTimeout: ReturnType<typeof setTimeout> | null = null;
let simulatedSequence = 0;
let initialized = false;
let pendingStart = false;
let pendingStop = false;

function persistSettings(): void {
  const state = store.getState();
  const payload: VoiceSettings = {
    recordingMode: state.mode,
    modelAlias: state.selectedModel,
    inputDeviceId: state.inputDeviceId,
    language: state.language,
    shortcut: state.shortcut,
    pauseMediaDuringDictation: state.pauseMediaDuringDictation,
    soundEnabled: state.soundEnabled,
  };
  writeStoredJson(SETTINGS_KEY, payload);
}

function persistDispatchRecords(records: DispatchRecord[]): void {
  writeStoredJson(DISPATCH_KEY, records);
}

function clearFinishTimeout(): void {
  if (finishTimeout !== null) {
    clearTimeout(finishTimeout);
    finishTimeout = null;
  }
}

function handleVoiceStateEvent(payload: unknown): void {
  const event = payload as VoiceStateEvent | null;
  if (!event || typeof event.status !== 'string') return;
  const state = store.getState();
  if (event.sessionId && state.sessionId && event.sessionId !== state.sessionId) return;
  if (event.status === 'idle') {
    if (state.status === 'idle') return;
    store.setState({ status: 'idle', sessionId: null });
    return;
  }
  if (event.sessionId && !state.sessionId) return;
  if (state.status === 'transcribing' || state.status === 'result') return;
  store.setState({ status: event.status });
}

export function initVoiceStore(): void {
  if (initialized) return;
  initialized = true;
  subscribe('voice.state', handleVoiceStateEvent);
  subscribeTransportStatus((status) => {
    if (status !== 'online') return;
    if (store.getState().catalogError) void loadVoiceCatalog();
    void loadVoiceHistory();
  });
  void loadVoiceCatalog();
  void loadVoiceHistory();
  void refreshVoiceDevices();
}

export async function loadVoiceCatalog(): Promise<void> {
  if (store.getState().modelsLoading) return;
  store.setState({ modelsLoading: true, catalogError: null });
  try {
    const response = await invoke<VoiceListModelsResult>('voice.listModels');
    const models = applyDownloadedOverrides(response.models);
    const current = store.getState().selectedModel;
    const selectedModel = findVoiceModel(models, current) ? current : response.selectedModel ?? DEFAULT_VOICE_MODEL_ALIAS;
    store.setState({ models, selectedModel, modelsLoading: false, catalogError: response.catalogError ?? null });
  } catch {
    const models = applyDownloadedOverrides(VOICE_MODELS);
    const current = store.getState().selectedModel;
    const selectedModel = findVoiceModel(models, current) ? current : DEFAULT_VOICE_MODEL_ALIAS;
    store.setState({ models, selectedModel, modelsLoading: false, catalogError: VOICE_MODEL_CATALOG_ERROR });
  }
}

export async function loadVoiceHistory(): Promise<void> {
  if (store.getState().historyLoading) return;
  store.setState({ historyLoading: true });
  try {
    const response = await invoke<VoiceHistoryResult>('voice.history', { limit: 30 });
    store.setState({ history: response.entries, historyLoading: false });
  } catch {
    store.setState({ historyLoading: false });
  }
}

export async function refreshVoiceDevices(): Promise<void> {
  const devices = await listInputDevices();
  store.setState({ devices });
}

export function setVoiceMode(mode: VoiceRecordingMode): void {
  store.setState({ mode });
  persistSettings();
}

export function setVoiceModel(alias: string): void {
  const model = findVoiceModel(store.getState().models, alias);
  if (!model?.isDownloaded) {
    store.setState({ error: 'Voice control needs a speech model. Download it to try.' });
    return;
  }
  store.setState({ selectedModel: alias, error: null });
  persistSettings();
}

export function setVoiceLanguage(language: string): void {
  store.setState({ language });
  persistSettings();
}

export function setVoiceInputDevice(inputDeviceId: string): void {
  store.setState({ inputDeviceId });
  persistSettings();
}

export function setVoicePauseMedia(pauseMediaDuringDictation: boolean): void {
  store.setState({ pauseMediaDuringDictation });
  persistSettings();
}

export function setVoiceSoundEnabled(soundEnabled: boolean): void {
  store.setState({ soundEnabled });
  persistSettings();
}

export function setVoiceShortcut(shortcut: VoiceShortcut): void {
  if (!isVoiceShortcutUsable(shortcut)) {
    store.setState({ error: 'Use at least one modifier key with the shortcut.' });
    return;
  }
  store.setState({ shortcut, error: null });
  persistSettings();
}

export function resetVoiceShortcut(): void {
  store.setState({ shortcut: DEFAULT_VOICE_SETTINGS.shortcut, error: null });
  persistSettings();
}

export async function downloadVoiceModel(alias: string): Promise<void> {
  if (store.getState().downloadingModel) return;
  const target = findVoiceModel(store.getState().models, alias);
  if (!target || target.isDownloaded) return;
  store.setState({ downloadingModel: alias, error: null });
  await new Promise((resolve) => setTimeout(resolve, 700));
  const overrides = new Set(loadDownloadedOverrides());
  overrides.add(alias);
  writeStoredJson(DOWNLOADED_KEY, [...overrides]);
  const models = store.getState().models.map((model) => (model.alias === alias ? { ...model, isDownloaded: true } : model));
  store.setState({ models, downloadingModel: null, selectedModel: alias, error: null });
  persistSettings();
}

function startBrowserRecognition(sessionId: string, language: string): void {
  const recognizer = createBrowserSpeechRecognizer(language, {
    onPartial: (text) => {
      if (store.getState().sessionId !== sessionId) return;
      store.setState({ partialText: text });
    },
    onFinal: (text, confidence) => {
      if (store.getState().sessionId !== sessionId) return;
      browserFinalReceived = true;
      store.setState({ partialText: text });
      void finishTranscription(sessionId, text, confidence, 'browser');
    },
    onError: (message) => {
      if (store.getState().sessionId !== sessionId) return;
      activeRecognizer = null;
      store.setState({ error: message });
      if (message === 'No match. Hold the key and try again.') {
        void finishTranscription(sessionId);
        return;
      }
      store.setState({ status: 'error' });
    },
    onEnd: () => {
      if (activeRecognizer === recognizer) activeRecognizer = null;
      const current = store.getState();
      if (current.sessionId !== sessionId) return;
      if (browserFinalReceived) return;
      if (current.status !== 'listening' && current.status !== 'transcribing') return;
      const heard = current.partialText.trim();
      if (heard) void finishTranscription(sessionId, heard, 0.93, 'browser');
      else void finishTranscription(sessionId);
    },
  });
  if (!recognizer) return;
  activeRecognizer = recognizer;
  browserFinalReceived = false;
  try {
    recognizer.start();
  } catch {
    activeRecognizer = null;
  }
}

export async function startVoiceListening(): Promise<void> {
  const state = store.getState();
  if (state.status === 'listening' || state.status === 'transcribing' || pendingStart) return;
  const model = resolveSelectedVoiceModel(state.models, state.selectedModel);
  if (state.models.length > 0 && !model?.isDownloaded) {
    store.setState({ status: 'error', error: 'Voice control needs a speech model. Download it to try.' });
    return;
  }

  pendingStart = true;
  pendingStop = false;
  let sessionId: string;
  try {
    const response = await invoke<VoiceStartSessionResult>('voice.startSession', { mode: state.mode });
    sessionId = response.sessionId;
  } catch {
    sessionId = `local-${uid('voice')}`;
  }
  pendingStart = false;
  sessionStartedAt = Date.now();
  finishingSessionId = null;
  store.setState({ status: 'listening', sessionId, partialText: '', result: null, error: null });

  if (pendingStop) {
    pendingStop = false;
    stopVoiceListening();
    return;
  }

  if (store.getState().browserSpeechSupported) {
    startBrowserRecognition(sessionId, state.language);
  }
}

export function stopVoiceListening(): void {
  const state = store.getState();
  if (state.status !== 'listening' || !state.sessionId) {
    if (pendingStart) pendingStop = true;
    return;
  }
  if (activeRecognizer) {
    const recognizer = activeRecognizer;
    store.setState({ status: 'transcribing' });
    try {
      recognizer.stop();
    } catch {
      activeRecognizer = null;
      void finishTranscription(state.sessionId, state.partialText.trim() || undefined, undefined, state.partialText.trim() ? 'browser' : 'simulated');
      return;
    }
    clearFinishTimeout();
    const sessionId = state.sessionId;
    finishTimeout = setTimeout(() => {
      finishTimeout = null;
      const current = store.getState();
      if (current.sessionId !== sessionId || finishingSessionId === sessionId) return;
      activeRecognizer?.abort();
      activeRecognizer = null;
      const heard = current.partialText.trim();
      void finishTranscription(sessionId, heard || undefined, undefined, heard ? 'browser' : 'simulated');
    }, BROWSER_FINALIZE_TIMEOUT_MS);
    return;
  }
  void finishTranscription(state.sessionId);
}

async function finishTranscription(
  sessionId: string,
  browserText?: string,
  browserConfidence?: number,
  source?: VoiceTranscriptionResult['source'],
): Promise<void> {
  if (finishingSessionId === sessionId) return;
  finishingSessionId = sessionId;
  clearFinishTimeout();
  const state = store.getState();
  const model = resolveSelectedVoiceModel(state.models, state.selectedModel);
  const modelAlias = model?.alias ?? state.selectedModel ?? DEFAULT_VOICE_MODEL_ALIAS;
  store.setState({ status: 'transcribing', error: null });

  let text: string;
  let confidence: number;
  let persistedRemotely = false;
  try {
    const response = await invoke<VoiceTranscribeResult>('voice.transcribe', { sessionId, audioHint: browserText });
    text = response.text;
    confidence = browserConfidence ?? response.confidence;
    persistedRemotely = true;
  } catch (error) {
    const code = rpcErrorCode(error);
    if (code === 'BAD_REQUEST') {
      finishingSessionId = null;
      store.setState({ status: 'error', error: 'Voice could not finish that.' });
      return;
    }
    const simulated = createSimulatedTranscript(browserText, simulatedSequence++);
    text = simulated.text;
    confidence = browserConfidence ?? simulated.confidence;
  }

  const durationMs = sessionStartedAt ? Math.max(1, Date.now() - sessionStartedAt) : 1;
  sessionStartedAt = null;
  finishingSessionId = null;
  const resolvedSource = source ?? (browserText ? 'browser' : 'simulated');
  const result: VoiceTranscriptionResult = {
    sessionId,
    text,
    confidence,
    modelAlias,
    durationMs,
    source: resolvedSource,
  };
  const entry: VoiceHistoryEntry = {
    id: uid('dictation'),
    text,
    confidence,
    modelAlias,
    mode: store.getState().mode,
    source: resolvedSource,
    createdAt: new Date().toISOString(),
  };
  store.setState({
    status: 'result',
    sessionId: null,
    partialText: '',
    result,
    error: null,
    history: persistedRemotely ? store.getState().history : [entry, ...store.getState().history].slice(0, 30),
  });
  if (persistedRemotely) void loadVoiceHistory();
  if (store.getState().soundEnabled) playVoiceCue('done');
}

export function resetVoiceSession(): void {
  clearFinishTimeout();
  finishingSessionId = null;
  sessionStartedAt = null;
  pendingStart = false;
  pendingStop = false;
  store.setState({ status: 'idle', sessionId: null, partialText: '', error: null });
}

export function cancelVoiceSession(): void {
  clearFinishTimeout();
  pendingStart = false;
  pendingStop = false;
  const { sessionId, status } = store.getState();
  if (activeRecognizer) {
    try {
      activeRecognizer.abort();
    } catch {
      // The recognizer may already be finished.
    }
    activeRecognizer = null;
  }
  if (sessionId && status !== 'result' && status !== 'idle') {
    void invoke('voice.stopSession', { sessionId }).catch(() => undefined);
  }
  finishingSessionId = null;
  sessionStartedAt = null;
  store.setState({ status: 'idle', sessionId: null, partialText: '', error: null });
}

export function dismissVoiceError(): void {
  store.setState({ error: null, status: store.getState().status === 'error' ? 'idle' : store.getState().status });
}

function playVoiceCue(kind: 'open' | 'done'): void {
  if (typeof AudioContext === 'undefined') return;
  try {
    const context = new AudioContext();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = kind === 'open' ? 660 : 520;
    gain.gain.value = 0.04;
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.09);
    oscillator.onended = () => void context.close().catch(() => undefined);
  } catch {
    // Audio cues are best-effort.
  }
}

function applyTheme(theme: string): void {
  const resolved = theme === 'dark' || theme === 'light' ? theme : 'light';
  document.documentElement.dataset.theme = resolved;
  try {
    localStorage.setItem('copilot-rebuild.theme', resolved);
  } catch {
    // Ignore storage failures.
  }
}

function applyZoom(direction: string): void {
  const current = Number(readStoredJson<number>(ZOOM_KEY, 1)) || 1;
  const next = direction === 'reset' ? 1 : Math.min(1.4, Math.max(0.8, current + (direction === 'in' ? 0.1 : -0.1)));
  writeStoredJson(ZOOM_KEY, Number(next.toFixed(2)));
  (document.documentElement.style as CSSStyleDeclaration & { zoom?: string }).zoom = String(next);
}

export function executeDispatchAction(action: DispatchAction): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('copilot:voice-dispatch', { detail: action }));
  if (action.kind === 'navigate') {
    if (window.location.pathname !== action.target) {
      window.history.pushState({}, '', action.target);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
    return;
  }
  if (action.kind === 'theme') {
    applyTheme(action.target);
    return;
  }
  if (action.kind === 'zoom') {
    applyZoom(action.target);
    return;
  }
}

export function submitDispatchCommand(rawText: string, source: DispatchRecord['source'] = 'typed'): DispatchRecord | null {
  const text = rawText.trim();
  const bytes = new TextEncoder().encode(text).length;
  if (!text || bytes > VOICE_MAX_DISPATCH_BYTES) {
    store.setState({ dispatchError: 'Enter a nonempty Dispatch message of at most 4 KiB.' });
    return null;
  }
  const match = matchDispatchCommand(text);
  const action = match.action;
  const record: DispatchRecord = {
    id: uid('dispatch'),
    text,
    action,
    status: !match.matched ? 'unmatched' : action?.requiresConfirmation ? 'pending-confirmation' : 'applied',
    source,
    reason: match.reason ?? (match.matched ? null : DISPATCH_NO_MATCH_REASON),
    createdAt: new Date().toISOString(),
  };
  if (record.status === 'applied' && action) executeDispatchAction(action);
  const records = [record, ...store.getState().dispatchRecords].slice(0, MAX_DISPATCH_RECORDS);
  store.setState({ dispatchRecords: records, dispatchError: null });
  persistDispatchRecords(records);
  return record;
}

export function confirmDispatchRecord(id: string): void {
  const state = store.getState();
  const target = state.dispatchRecords.find((record) => record.id === id && record.status === 'pending-confirmation');
  if (!target) return;
  const records = state.dispatchRecords.map((record) => (record.id === id ? { ...record, status: 'applied' as const } : record));
  store.setState({ dispatchRecords: records });
  persistDispatchRecords(records);
  if (target.action) executeDispatchAction(target.action);
}

export function denyDispatchRecord(id: string): void {
  const records = store.getState().dispatchRecords.map((record) =>
    record.id === id && record.status === 'pending-confirmation' ? { ...record, status: 'denied' as const } : record,
  );
  store.setState({ dispatchRecords: records });
  persistDispatchRecords(records);
}

export function clearDispatchRecords(): void {
  store.setState({ dispatchRecords: [], dispatchError: null });
  persistDispatchRecords([]);
}

export function dismissDispatchError(): void {
  store.setState({ dispatchError: null });
}
