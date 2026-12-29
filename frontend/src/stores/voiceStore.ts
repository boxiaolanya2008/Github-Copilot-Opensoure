import { createStore, useStore } from '@/lib/store';
import { onServerEvent, wsInvoke } from '@/protocol/client';
import {
  VOICE_EVENTS,
  defaultVoiceSettings,
  isDictationLanguageSupported,
  isRecordingModeValue,
  type DispatchCoordinator,
  type DispatchDigest,
  type DispatchVoiceLease,
  type VoiceControlLine,
  type VoiceDownloadProgress,
  type VoiceHistoryEntry,
  type VoiceInputDevice,
  type VoiceModel,
  type VoiceRecordingMode,
  type VoiceSessionOwner,
  type VoiceSettingsSnapshot,
} from '@shared/domain/voice';
import {
  deleteVoiceModel as deleteVoiceModelRequest,
  downloadVoiceModel,
  fetchVoiceHistory,
  fetchVoiceLanguages,
  fetchVoiceModels,
  fetchVoiceSupported,
  getVoiceMicrophoneStatus,
  listVoiceInputDevices,
  saveVoiceSettings,
  type MicrophonePermissionState,
} from '@/features/voice/voiceService';

export type VoiceModelsStatus = 'idle' | 'loading' | 'ready' | 'error' | 'unsupported';
export type VoiceDevicesStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface DispatchMessageEntry {
  id: string;
  coordinatorId: string;
  text: string;
  sentAt: string;
}

export interface VoiceStoreState {
  supported: boolean | null;
  models: VoiceModel[];
  modelsStatus: VoiceModelsStatus;
  modelsError: string | null;
  activeDownload: VoiceDownloadProgress | null;
  switchingModelId: string | null;
  deletingModelId: string | null;
  settings: VoiceSettingsSnapshot;
  settingsError: string | null;
  microphoneStatus: MicrophonePermissionState;
  devices: VoiceInputDevice[];
  devicesStatus: VoiceDevicesStatus;
  devicesError: string | null;
  languages: string[];
  recording: boolean;
  recordingOwner: VoiceSessionOwner | null;
  activeSessionId: string | null;
  controlLine: VoiceControlLine;
  controlVisible: boolean;
  inputLevel: { rms: number; peak: number };
  transcript: string;
  history: VoiceHistoryEntry[];
  isCapturingShortcut: boolean;
  dispatchOpen: boolean;
  dispatchVoiceOpen: boolean;
  dispatchCoordinatorId: string | null;
  dispatchCoordinators: DispatchCoordinator[];
  dispatchDigests: Record<string, DispatchDigest>;
  dispatchMessages: DispatchMessageEntry[];
  dispatchLease: DispatchVoiceLease;
  hydrated: boolean;
  subscriptionsStarted: boolean;
}

const SETTINGS_STORAGE_KEY = 'copilot.voice.settings';

function readStoredSettings(): VoiceSettingsSnapshot {
  const defaults = defaultVoiceSettings();
  if (typeof localStorage === 'undefined') return defaults;
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<VoiceSettingsSnapshot> | null;
    if (!parsed || typeof parsed !== 'object') return defaults;
    return {
      recordingMode: isRecordingModeValue(parsed.recordingMode) ? (parsed.recordingMode as VoiceRecordingMode) : defaults.recordingMode,
      pauseMedia: typeof parsed.pauseMedia === 'boolean' ? parsed.pauseMedia : defaults.pauseMedia,
      dictationLanguage: isDictationLanguageSupported(String(parsed.dictationLanguage ?? ''))
        ? String(parsed.dictationLanguage)
        : defaults.dictationLanguage,
      model: typeof parsed.model === 'string' ? parsed.model : defaults.model,
      inputDevice: typeof parsed.inputDevice === 'string' ? parsed.inputDevice : defaults.inputDevice,
      shortcut:
        parsed.shortcut &&
        typeof parsed.shortcut === 'object' &&
        typeof parsed.shortcut.keys === 'string' &&
        Array.isArray(parsed.shortcut.hintKeys)
          ? {
              keys: parsed.shortcut.keys,
              hintKeys: parsed.shortcut.hintKeys.filter((key): key is string => typeof key === 'string'),
              useKeyCode: parsed.shortcut.useKeyCode !== false,
            }
          : defaults.shortcut,
    };
  } catch {
    return defaults;
  }
}

function writeStoredSettings(settings: VoiceSettingsSnapshot): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    return;
  }
}

const IDLE_CONTROL_LINE: VoiceControlLine = { kind: 'idle', message: '', announce: false, sequence: 0 };

export const voiceStore = createStore<VoiceStoreState>({
  supported: null,
  models: [],
  modelsStatus: 'idle',
  modelsError: null,
  activeDownload: null,
  switchingModelId: null,
  deletingModelId: null,
  settings: readStoredSettings(),
  settingsError: null,
  microphoneStatus: 'unknown',
  devices: [],
  devicesStatus: 'idle',
  devicesError: null,
  languages: [],
  recording: false,
  recordingOwner: null,
  activeSessionId: null,
  controlLine: IDLE_CONTROL_LINE,
  controlVisible: false,
  inputLevel: { rms: 0, peak: 0 },
  transcript: '',
  history: [],
  isCapturingShortcut: false,
  dispatchOpen: false,
  dispatchVoiceOpen: false,
  dispatchCoordinatorId: null,
  dispatchCoordinators: [],
  dispatchDigests: {},
  dispatchMessages: [],
  dispatchLease: { leaseId: null, owner: null, active: false, expiresAt: null },
  hydrated: false,
  subscriptionsStarted: false,
});

export function useVoiceStore<T>(selector: (state: VoiceStoreState) => T): T {
  return useStore(voiceStore, selector);
}

export function selectVoiceModelByAlias(state: VoiceStoreState, alias: string | null): VoiceModel | undefined {
  if (!alias) return undefined;
  return (
    state.models.find((model) => model.id === alias) ??
    state.models.find((model) => model.alias === alias && model.isDownloaded) ??
    state.models.find((model) => model.alias === alias)
  );
}

export function updateVoiceSettings(patch: Partial<VoiceSettingsSnapshot>): void {
  const next = { ...voiceStore.getState().settings, ...patch };
  writeStoredSettings(next);
  voiceStore.setState({ settings: next, settingsError: null });
  saveVoiceSettings(patch).catch((err) => {
    voiceStore.setState({ settingsError: err instanceof Error ? err.message : String(err) });
  });
}

export function setVoiceSettings(patch: Partial<VoiceSettingsSnapshot>): void {
  updateVoiceSettings(patch);
}

export function setVoiceRecordingMode(mode: VoiceRecordingMode): void {
  updateVoiceSettings({ recordingMode: mode });
}

export function setVoicePauseMedia(pauseMedia: boolean): void {
  updateVoiceSettings({ pauseMedia });
}

export function setVoiceDictationLanguage(dictationLanguage: string): void {
  if (!isDictationLanguageSupported(dictationLanguage)) return;
  updateVoiceSettings({ dictationLanguage });
}

export function setVoiceInputDevice(inputDevice: string): void {
  updateVoiceSettings({ inputDevice });
}

export function setVoiceModelAlias(alias: string): void {
  updateVoiceSettings({ model: alias });
}

export function setVoiceShortcut(shortcut: VoiceSettingsSnapshot['shortcut']): void {
  updateVoiceSettings({ shortcut });
}

export function setCapturingVoiceShortcut(isCapturingShortcut: boolean): void {
  voiceStore.setState({ isCapturingShortcut });
}

export function setVoiceControlLine(line: Omit<VoiceControlLine, 'sequence'>, options: { visible?: boolean } = {}): void {
  const previous = voiceStore.getState().controlLine;
  voiceStore.setState({
    controlLine: { ...line, sequence: (previous.sequence ?? 0) + 1 },
    controlVisible: options.visible ?? line.kind !== 'idle',
  });
}

export function clearVoiceControlLine(): void {
  const previous = voiceStore.getState().controlLine;
  voiceStore.setState({
    controlLine: { kind: 'idle', message: '', announce: false, sequence: (previous.sequence ?? 0) + 1 },
    controlVisible: false,
  });
}

export function setVoiceTranscript(transcript: string): void {
  voiceStore.setState({ transcript });
}

export function appendVoiceTranscript(text: string): void {
  const current = voiceStore.getState().transcript;
  const next = current && text ? `${current}${current.endsWith(' ') || /^[,.;:!?)\]'"]/.test(text) ? '' : ' '}${text}` : `${current}${text}`;
  voiceStore.setState({ transcript: next });
}

export function setVoiceDraftTranscript(transcript: string): void {
  voiceStore.setState({ transcript });
}

export function openDispatchPanel(): void {
  voiceStore.setState({ dispatchOpen: true });
}

export function closeDispatchPanel(): void {
  voiceStore.setState({ dispatchOpen: false, dispatchVoiceOpen: false });
}

export function toggleDispatchVoice(open?: boolean): void {
  const next = open ?? !voiceStore.getState().dispatchVoiceOpen;
  voiceStore.setState({ dispatchVoiceOpen: next });
}

export function selectDispatchCoordinator(coordinatorId: string): void {
  voiceStore.setState({ dispatchCoordinatorId: coordinatorId });
}

export function setDispatchDigest(coordinatorId: string, digest: DispatchDigest): void {
  const current = voiceStore.getState().dispatchDigests;
  voiceStore.setState({ dispatchDigests: { ...current, [coordinatorId]: digest } });
}

export function upsertDispatchMessage(entry: DispatchMessageEntry): void {
  const existing = voiceStore.getState().dispatchMessages.filter((message) => message.id !== entry.id);
  voiceStore.setState({ dispatchMessages: [...existing, entry].slice(-50) });
}

export async function refreshVoiceModels(): Promise<VoiceModel[]> {
  voiceStore.setState({ modelsStatus: 'loading', modelsError: null });
  try {
    const models = await fetchVoiceModels();
    voiceStore.setState({ models, modelsStatus: 'ready' });
    return models;
  } catch (err) {
    voiceStore.setState({
      models: [],
      modelsStatus: 'error',
      modelsError: err instanceof Error ? err.message : String(err),
    });
    return [];
  }
}

export async function refreshVoiceDevices(): Promise<void> {
  voiceStore.setState({ devicesStatus: 'loading', devicesError: null });
  try {
    const devices = await listVoiceInputDevices();
    voiceStore.setState({ devices, devicesStatus: 'ready' });
  } catch (err) {
    voiceStore.setState({
      devices: [],
      devicesStatus: 'error',
      devicesError: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function refreshVoiceMicrophoneStatus(): Promise<MicrophonePermissionState> {
  const status = await getVoiceMicrophoneStatus();
  voiceStore.setState({ microphoneStatus: status });
  return status;
}

export async function refreshVoiceLanguages(): Promise<void> {
  try {
    const languages = await fetchVoiceLanguages();
    voiceStore.setState({ languages });
  } catch {
    voiceStore.setState({ languages: [] });
  }
}

export async function refreshVoiceHistory(): Promise<void> {
  try {
    const history = await fetchVoiceHistory();
    voiceStore.setState({ history });
  } catch {
    voiceStore.setState({ history: [] });
  }
}

export async function downloadAndSelectVoiceModel(modelId: string): Promise<string | null> {
  const state = voiceStore.getState();
  if (state.switchingModelId || state.activeDownload) return 'Another voice model change is already in progress.';
  const target = state.models.find((model) => model.id === modelId);
  if (!target) return 'That voice model is not configured.';
  if (target.isDownloaded) {
    setVoiceModelAlias(target.alias);
    return null;
  }
  voiceStore.setState({ switchingModelId: target.id, activeDownload: { modelId: target.id, percent: 0 } });
  try {
    await downloadVoiceModel(target.id);
    const models = voiceStore.getState().models.map((model) =>
      model.id === target.id ? { ...model, isDownloaded: true, isLoaded: true } : model,
    );
    voiceStore.setState({ models });
    setVoiceModelAlias(target.alias);
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  } finally {
    voiceStore.setState({ switchingModelId: null, activeDownload: null });
  }
}

export async function deleteAndRefreshVoiceModel(modelId: string): Promise<string | null> {
  const state = voiceStore.getState();
  if (state.recording) return 'Stop Voice dictation before deleting a model.';
  if (state.deletingModelId || state.switchingModelId || state.activeDownload) {
    return 'Another voice model change is already in progress.';
  }
  voiceStore.setState({ deletingModelId: modelId });
  try {
    await deleteVoiceModelRequest(modelId);
    const models = voiceStore.getState().models.map((model) =>
      model.id === modelId ? { ...model, isDownloaded: false, isLoaded: false } : model,
    );
    voiceStore.setState({ models });
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  } finally {
    voiceStore.setState({ deletingModelId: null });
  }
}

export async function refreshVoiceState(): Promise<void> {
  const supported = await fetchVoiceSupported();
  voiceStore.setState({ supported });
  if (supported) {
    await Promise.all([
      refreshVoiceModels(),
      refreshVoiceDevices(),
      refreshVoiceLanguages(),
      refreshVoiceHistory(),
      refreshVoiceMicrophoneStatus(),
    ]);
  } else {
    voiceStore.setState({ modelsStatus: 'unsupported', models: [] });
    await Promise.all([refreshVoiceDevices(), refreshVoiceLanguages(), refreshVoiceMicrophoneStatus()]);
  }
  try {
    const response = await wsInvoke<{ settings?: Partial<VoiceSettingsSnapshot> }>('get_voice_settings', {}, { timeoutMs: 2500 });
    const remote = response?.settings;
    if (remote) {
      const local = voiceStore.getState().settings;
      const merged: VoiceSettingsSnapshot = {
        recordingMode: isRecordingModeValue(remote.recordingMode) ? (remote.recordingMode as VoiceRecordingMode) : local.recordingMode,
        pauseMedia: typeof remote.pauseMedia === 'boolean' ? remote.pauseMedia : local.pauseMedia,
        dictationLanguage: isDictationLanguageSupported(String(remote.dictationLanguage ?? ''))
          ? String(remote.dictationLanguage)
          : local.dictationLanguage,
        model: typeof remote.model === 'string' || remote.model === null ? remote.model : local.model,
        inputDevice: typeof remote.inputDevice === 'string' ? remote.inputDevice : local.inputDevice,
        shortcut: remote.shortcut ?? local.shortcut,
      };
      writeStoredSettings(merged);
      voiceStore.setState({ settings: merged });
    }
  } catch {
    void 0;
  }
  voiceStore.setState({ hydrated: true });
}

export function ensureVoiceSubscriptions(): void {
  if (voiceStore.getState().subscriptionsStarted) return;
  voiceStore.setState({ subscriptionsStarted: true });
  onServerEvent((event) => {
    switch (event.type) {
      case VOICE_EVENTS.state: {
        const payload = event as unknown as {
          recording?: boolean;
          owner?: VoiceSessionOwner | null;
          sessionId?: string | null;
          recordingMode?: VoiceRecordingMode;
          activeDownload?: VoiceDownloadProgress | null;
          inputDeviceId?: string;
          modelAlias?: string | null;
        };
        const patch: Partial<VoiceStoreState> = {};
        if (typeof payload.recording === 'boolean') patch.recording = payload.recording;
        if (payload.owner !== undefined) patch.recordingOwner = payload.owner;
        if (payload.sessionId !== undefined) patch.activeSessionId = payload.sessionId;
        if (payload.activeDownload !== undefined) patch.activeDownload = payload.activeDownload;
        if (isRecordingModeValue(payload.recordingMode)) {
          voiceStore.setState({ settings: { ...voiceStore.getState().settings, recordingMode: payload.recordingMode as VoiceRecordingMode } });
        }
        if (payload.modelAlias) {
          const current = voiceStore.getState().settings;
          if (current.model !== payload.modelAlias) {
            voiceStore.setState({ settings: { ...current, model: payload.modelAlias } });
          }
        }
        voiceStore.setState(patch);
        break;
      }
      case VOICE_EVENTS.transcription: {
        const payload = event as unknown as { sessionId?: string; text?: string; isFinal?: boolean; event?: string };
        const state = voiceStore.getState();
        if (payload.sessionId && state.activeSessionId && payload.sessionId !== state.activeSessionId) break;
        if (payload.event === 'partial' && typeof payload.text === 'string') {
          setVoiceDraftTranscript(payload.text);
        } else if (payload.event === 'final' && typeof payload.text === 'string') {
          setVoiceTranscript(payload.text);
        }
        break;
      }
      case VOICE_EVENTS.inputLevel: {
        const payload = event as unknown as { rms?: number; peak?: number };
        voiceStore.setState({
          inputLevel: {
            rms: typeof payload.rms === 'number' ? payload.rms : 0,
            peak: typeof payload.peak === 'number' ? payload.peak : 0,
          },
        });
        break;
      }
      case VOICE_EVENTS.dispatchState: {
        const payload = event as unknown as { messages?: DispatchMessageEntry[]; lease?: DispatchVoiceLease };
        if (Array.isArray(payload.messages)) voiceStore.setState({ dispatchMessages: payload.messages });
        if (payload.lease) voiceStore.setState({ dispatchLease: payload.lease });
        break;
      }
      default:
        break;
    }
  });
}

export async function hydrateVoiceStore(): Promise<void> {
  ensureVoiceSubscriptions();
  if (voiceStore.getState().hydrated) return;
  await refreshVoiceState();
}
