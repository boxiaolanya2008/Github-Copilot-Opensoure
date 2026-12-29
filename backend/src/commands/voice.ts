import { randomUUID } from 'node:crypto';
import type { CommandRegistry } from '../registry';
import { openDatabase, readKv, writeKv } from '../db';
import {
  VOICE_ALIAS_RPC,
  VOICE_DEFAULT_INPUT_DEVICES,
  VOICE_DEFAULT_MODELS,
  VOICE_EVENTS,
  VOICE_RPC,
  VOICE_DICTATION_LANGUAGES,
  defaultVoiceSettings,
  isDictationLanguageSupported,
  selectVoiceModel,
  type DispatchAction,
  type DispatchContext,
  type DispatchContextCoordinator,
  type DispatchVoiceLease,
  type DispatchVoiceSession,
  type VoiceControlDecideResult,
  type VoiceDeviceTestResult,
  type VoiceDownloadProgress,
  type VoiceHistoryEntry,
  type VoiceInputDevice,
  type VoiceModel,
  type VoiceRecordingMode,
  type VoiceSessionOwner,
  type VoiceSessionStartResult,
  type VoiceSettingsSnapshot,
  type VoiceShortcut,
  type VoiceStateReason,
  type VoiceStateSnapshot,
  type VoiceTranscribeResult,
} from '../../../shared/src/domain/voice';

type VoiceDb = ReturnType<typeof openDatabase>;

interface CommandDeps {
  db: VoiceDb;
  broadcast: (payload: unknown) => void;
}

interface LiveVoiceSession {
  sessionId: string;
  modelAlias: string;
  language: string;
  inputDeviceId: string;
  owner: VoiceSessionOwner;
  startedAt: string;
  startedAtMs: number;
}

interface TranscriptEntry {
  id: string;
  text: string;
  at: string;
}

interface DispatchMessage {
  id: string;
  coordinatorId: string;
  text: string;
  sentAt: string;
}

const KV_SETTINGS = 'voice.settings';
const KV_MODELS = 'voice.models';
const KV_HISTORY = 'voice.history';
const KV_TRACE = 'voice.trace';
const KV_MAIN_TRANSCRIPT = 'voice.main_transcript';
const KV_DISPATCH_MESSAGES = 'voice.dispatch_messages';
const MAX_DISPATCH_TEXT_BYTES = 4096;
const MAX_HISTORY_ENTRIES = 200;
const MAX_TRACE_LINES = 200;

const SESSION_OWNERS: VoiceSessionOwner[] = ['control', 'composer', 'shortcut', 'dispatch'];

function nowIso(): string {
  return new Date().toISOString();
}

function asRecord(params: Record<string, unknown>): Record<string, unknown> {
  return params ?? {};
}

function readString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function isRecordingMode(value: unknown): value is VoiceRecordingMode {
  return value === 'push_to_talk' || value === 'toggle';
}

function isSessionOwner(value: unknown): value is VoiceSessionOwner {
  return typeof value === 'string' && (SESSION_OWNERS as string[]).includes(value);
}

function sanitizeShortcut(value: unknown, fallback: VoiceShortcut): VoiceShortcut {
  if (!value || typeof value !== 'object') return fallback;
  const candidate = value as Partial<VoiceShortcut>;
  const keys = typeof candidate.keys === 'string' ? candidate.keys : fallback.keys;
  const hintKeys = Array.isArray(candidate.hintKeys)
    ? candidate.hintKeys.filter((key): key is string => typeof key === 'string')
    : fallback.hintKeys;
  return { keys, hintKeys, useKeyCode: candidate.useKeyCode !== false };
}

function readSettings(db: VoiceDb): VoiceSettingsSnapshot {
  const defaults = defaultVoiceSettings();
  const stored = readKv<Partial<VoiceSettingsSnapshot> | null>(db, KV_SETTINGS, null);
  if (!stored || typeof stored !== 'object') return defaults;
  return {
    recordingMode: isRecordingMode(stored.recordingMode) ? stored.recordingMode : defaults.recordingMode,
    pauseMedia: typeof stored.pauseMedia === 'boolean' ? stored.pauseMedia : defaults.pauseMedia,
    dictationLanguage: isDictationLanguageSupported(readString(stored.dictationLanguage))
      ? readString(stored.dictationLanguage)
      : defaults.dictationLanguage,
    model: typeof stored.model === 'string' ? stored.model : defaults.model,
    inputDevice: typeof stored.inputDevice === 'string' ? stored.inputDevice : defaults.inputDevice,
    shortcut: sanitizeShortcut(stored.shortcut, defaults.shortcut),
  };
}

function writeSettings(db: VoiceDb, patch: Partial<VoiceSettingsSnapshot>): VoiceSettingsSnapshot {
  const next = { ...readSettings(db), ...patch };
  writeKv(db, KV_SETTINGS, next);
  return next;
}

function readModels(db: VoiceDb): VoiceModel[] {
  const stored = readKv<VoiceModel[] | null>(db, KV_MODELS, null);
  if (!Array.isArray(stored) || stored.length === 0) return VOICE_DEFAULT_MODELS.map((model) => ({ ...model }));
  return stored;
}

function writeModels(db: VoiceDb, models: VoiceModel[]): void {
  writeKv(db, KV_MODELS, models);
}

function readHistory(db: VoiceDb): VoiceHistoryEntry[] {
  const stored = readKv<VoiceHistoryEntry[] | null>(db, KV_HISTORY, null);
  return Array.isArray(stored) ? stored : [];
}

function appendHistory(db: VoiceDb, entry: VoiceHistoryEntry): void {
  const next = [...readHistory(db), entry].slice(-MAX_HISTORY_ENTRIES);
  writeKv(db, KV_HISTORY, next);
}

function readDispatchMessages(db: VoiceDb): DispatchMessage[] {
  const stored = readKv<DispatchMessage[] | null>(db, KV_DISPATCH_MESSAGES, null);
  return Array.isArray(stored) ? stored : [];
}

export function registerCommands(registry: CommandRegistry, deps: CommandDeps): void {
  const { db } = deps;
  const sessions = new Map<string, LiveVoiceSession>();
  let activeDownload: VoiceDownloadProgress | null = null;
  let lease: DispatchVoiceLease = { leaseId: null, owner: null, active: false, expiresAt: null };

  const activeSession = (): LiveVoiceSession | null => sessions.values().next().value ?? null;

  const snapshot = (): VoiceStateSnapshot => {
    const settings = readSettings(db);
    const current = activeSession();
    const models = readModels(db);
    const selected = selectVoiceModel(models, settings.model);
    return {
      supported: true,
      available: true,
      recording: current !== null,
      recordingMode: settings.recordingMode,
      sessionId: current?.sessionId ?? null,
      owner: current?.owner ?? null,
      modelAlias: current?.modelAlias ?? selected?.alias ?? null,
      inputDeviceId: settings.inputDevice,
      activeDownload,
      updatedAt: nowIso(),
    };
  };

  const emitState = (reason: VoiceStateReason): VoiceStateSnapshot => {
    const state = snapshot();
    deps.broadcast({ type: VOICE_EVENTS.state, reason, ...state });
    return state;
  };

  const emitDispatchState = (reason: string): void => {
    deps.broadcast({
      type: VOICE_EVENTS.dispatchState,
      reason,
      messages: readDispatchMessages(db).slice(-20),
      lease,
    });
  };

  const findSession = (params: Record<string, unknown>): LiveVoiceSession => {
    const sessionId = readString(asRecord(params).sessionId);
    if (sessionId) {
      const found = sessions.get(sessionId);
      if (!found) {
        const error = new Error('That voice transcription session is no longer running.') as Error & { code?: string };
        error.code = 'voice_session_not_found';
        throw error;
      }
      return found;
    }
    const current = activeSession();
    if (!current) {
      const error = new Error('No voice transcription session is running.') as Error & { code?: string };
      error.code = 'voice_session_not_running';
      throw error;
    }
    return current;
  };

  const startSession = (params: Record<string, unknown>): VoiceSessionStartResult => {
    const input = asRecord(params);
    const settings = readSettings(db);
    const models = readModels(db);
    const requestedModel = readString(input.modelAlias, settings.model ?? '');
    const model = selectVoiceModel(models, requestedModel);
    if (!model || !model.isDownloaded) {
      const error = new Error('Download a voice model before starting transcription.') as Error & { code?: string };
      error.code = 'voice_model_unavailable';
      throw error;
    }
    const existing = [...sessions.values()].find((session) => session.owner === 'control' || session.owner === 'dispatch');
    const owner = isSessionOwner(input.owner) ? input.owner : 'composer';
    if (existing && existing.owner !== owner) {
      const error = new Error('Another voice recording is already running.') as Error & { code?: string };
      error.code = 'voice_session_busy';
      throw error;
    }
    const sessionId = `voice-${randomUUID()}`;
    const startedAt = nowIso();
    const language = isDictationLanguageSupported(readString(input.language, settings.dictationLanguage))
      ? readString(input.language, settings.dictationLanguage)
      : settings.dictationLanguage;
    const inputDeviceId = readString(input.inputDeviceId, settings.inputDevice);
    const session: LiveVoiceSession = {
      sessionId,
      modelAlias: model.alias,
      language,
      inputDeviceId,
      owner,
      startedAt,
      startedAtMs: Date.now(),
    };
    sessions.set(sessionId, session);
    if (inputDeviceId !== settings.inputDevice) writeSettings(db, { inputDevice: inputDeviceId });
    emitState('session_started');
    return {
      sessionId,
      modelAlias: model.alias,
      language,
      inputDeviceId,
      owner,
      startedAt,
    };
  };

  const stopSession = (params: Record<string, unknown>): { sessionId: string; stopped: true } => {
    const session = findSession(params);
    sessions.delete(session.sessionId);
    emitState('session_stopped');
    return { sessionId: session.sessionId, stopped: true };
  };

  const transcribe = (params: Record<string, unknown>): VoiceTranscribeResult => {
    const input = asRecord(params);
    const settings = readSettings(db);
    const models = readModels(db);
    const current = input.sessionId ? sessions.get(readString(input.sessionId)) ?? null : activeSession();
    const modelAlias = current?.modelAlias ?? selectVoiceModel(models, settings.model)?.alias ?? null;
    const language = current?.language ?? settings.dictationLanguage;
    const text = readString(input.text).replace(/\s+/g, ' ').trim();
    const endedAt = nowIso();
    if (text) {
      appendHistory(db, {
        id: `voice-history-${randomUUID()}`,
        sessionId: current?.sessionId ?? null,
        text,
        modelAlias,
        language,
        startedAt: current?.startedAt ?? endedAt,
        endedAt,
        durationMs: typeof input.durationMs === 'number' && Number.isFinite(input.durationMs) ? Math.max(0, input.durationMs) : 0,
      });
      emitState('history_updated');
    }
    return { text, isFinal: true, modelAlias, language };
  };

  const listModels = (): VoiceModel[] => readModels(db);

  const downloadModel = (params: Record<string, unknown>): { modelId: string; isDownloaded: true } => {
    const modelId = readString(asRecord(params).modelId);
    const models = readModels(db);
    const target = selectVoiceModel(models, modelId);
    if (!target) {
      const error = new Error('That voice model is not in the catalog.') as Error & { code?: string };
      error.code = 'voice_model_not_found';
      throw error;
    }
    if (activeDownload) {
      const error = new Error('A voice model is downloading or switching.') as Error & { code?: string };
      error.code = 'voice_download_busy';
      throw error;
    }
    activeDownload = { modelId: target.id, percent: 0 };
    emitState('model_download_started');
    const updated = models.map((model) => (model.id === target.id ? { ...model, isDownloaded: true, isLoaded: true } : model));
    writeModels(db, updated);
    activeDownload = null;
    emitState('model_download_complete');
    return { modelId: target.id, isDownloaded: true };
  };

  const deleteModel = (params: Record<string, unknown>): { modelId: string; isDownloaded: false } => {
    const modelId = readString(asRecord(params).modelId);
    const models = readModels(db);
    const target = selectVoiceModel(models, modelId);
    if (!target) {
      const error = new Error('That voice model is not in the catalog.') as Error & { code?: string };
      error.code = 'voice_model_not_found';
      throw error;
    }
    if ([...sessions.values()].some((session) => session.modelAlias === target.alias)) {
      const error = new Error('Stop Voice dictation before changing models.') as Error & { code?: string };
      error.code = 'voice_model_in_use';
      throw error;
    }
    writeModels(
      db,
      models.map((model) => (model.id === target.id ? { ...model, isDownloaded: false, isLoaded: false } : model)),
    );
    emitState('model_deleted');
    return { modelId: target.id, isDownloaded: false };
  };

  const testInputDevice = (params: Record<string, unknown>): VoiceDeviceTestResult => {
    const inputDeviceId = readString(asRecord(params).inputDeviceId, 'default') || 'default';
    const device: VoiceInputDevice =
      VOICE_DEFAULT_INPUT_DEVICES.find((candidate) => candidate.id === inputDeviceId) ?? VOICE_DEFAULT_INPUT_DEVICES[0];
    return {
      inputDeviceId: device.id,
      inputDeviceLabel: device.label,
      sampleRate: 16000,
      channels: 1,
      sampleFormat: 's16le',
      samples: 16000,
      rms: 0.112,
      peak: 0.418,
      signalDetected: true,
      audioDataUrl: '',
    };
  };

  const decideAction = (coordinatorId: string, text: string, context: DispatchContext): DispatchAction => {
    const trimmed = text.trim();
    if (/^(?:please\s+)?(?:stop|stop dispatch)[.!]?$/iu.test(trimmed)) return { tool: 'stop' };
    if (/^(?:what(?:'s| is| s)?\s+running|digest|live digest)[?.!]?$/iu.test(trimmed)) return { tool: 'get_digest' };
    const retarget = /^(?:please\s+)?(?:switch|retarget)\s+to\s+(.+?)[.!]?$/iu.exec(trimmed);
    if (retarget) {
      const label = retarget[1].trim().toLowerCase();
      const matches = context.coordinators.filter((coordinator) => coordinator.label.trim().toLowerCase() === label);
      if (matches.length === 1) return { tool: 'retarget', coordinator: matches[0].id };
    }
    const open = /^open\s+(.+?)[.!]?$/iu.exec(trimmed);
    if (open) {
      const label = open[1].trim().toLowerCase();
      const session = context.sessions.find((candidate) => candidate.label.trim().toLowerCase() === label);
      if (session) return { tool: 'open', id: session.id, label: session.label };
    }
    const answer = /^choose\s+(.+?)(?:\s+for\s+(.+?))?[.!]?$/iu.exec(trimmed);
    if (answer) {
      const choice = answer[1].trim().toLowerCase().replace(/^["'\u201c\u201d]+|["'\u201c\u201d]+$/g, '');
      const option = context.answerable.find((candidate) => candidate.choice.trim().toLowerCase() === choice);
      if (option) {
        return {
          tool: 'answer_pending',
          sessionId: option.sessionId,
          option: { sessionId: option.sessionId, choice: option.choice, displayChoice: option.choice, question: '' },
        };
      }
    }
    void coordinatorId;
    return { tool: 'send_to_coordinator', text: trimmed };
  };

  const normalizeContext = (value: unknown): DispatchContext => {
    const input = (value && typeof value === 'object' ? value : {}) as Partial<DispatchContext>;
    const sessions = Array.isArray(input.sessions)
      ? input.sessions
          .filter((entry): entry is DispatchContext['sessions'][number] => !!entry && typeof entry === 'object')
          .map((entry) => ({
            id: readString(entry.id),
            label: readString(entry.label),
            status: readString(entry.status),
          }))
      : [];
    const answerable = Array.isArray(input.answerable)
      ? input.answerable
          .filter((entry): entry is DispatchContext['answerable'][number] => !!entry && typeof entry === 'object')
          .map((entry) => ({
            id: readString(entry.id),
            choice: readString(entry.choice),
            sessionId: readString(entry.sessionId),
          }))
      : [];
    const coordinators = Array.isArray(input.coordinators)
      ? input.coordinators
          .filter((entry): entry is DispatchContextCoordinator => !!entry && typeof entry === 'object')
          .map((entry) => ({ id: readString(entry.id), label: readString(entry.label) }))
      : [];
    return { sessions, answerable, coordinators };
  };

  const decideDispatch = (params: Record<string, unknown>): DispatchAction => {
    const input = asRecord(params);
    const text = readString(input.text);
    if (!text.trim() || new TextEncoder().encode(text).byteLength > MAX_DISPATCH_TEXT_BYTES) {
      throw new Error('Enter a nonempty Dispatch message of at most 4 KiB.');
    }
    const coordinatorId = readString(input.coordinatorId);
    const context = normalizeContext(input.context);
    return decideAction(coordinatorId, text, context);
  };

  const sendToCoordinator = (params: Record<string, unknown>): DispatchMessage => {
    const input = asRecord(params);
    const text = readString(input.text).trim();
    if (!text) throw new Error('Enter a Dispatch message first.');
    const message: DispatchMessage = {
      id: `dispatch-message-${randomUUID()}`,
      coordinatorId: readString(input.coordinatorId),
      text,
      sentAt: nowIso(),
    };
    writeKv(db, KV_DISPATCH_MESSAGES, [...readDispatchMessages(db), message].slice(-200));
    emitDispatchState('message_sent');
    return message;
  };

  const voiceSupported = (): boolean => true;

  const handleControlDecide = (params: Record<string, unknown>): VoiceControlDecideResult => {
    const request = asRecord((asRecord(params).request ?? {}) as Record<string, unknown>);
    const transcript = readString(request.transcript);
    if (!transcript.trim()) {
      return { kind: 'none', model: 'local-dispatch', reply: { kind: 'none', ms: 0, failure: 'empty-transcript' } };
    }
    return { kind: 'none', model: 'local-dispatch', reply: { kind: 'none', ms: 0, failure: 'no-candidates' } };
  };

  registry.register(VOICE_RPC.isSupported, () => voiceSupported());
  registry.register(VOICE_RPC.listInputDevices, () => VOICE_DEFAULT_INPUT_DEVICES.map((device) => ({ ...device })));
  registry.register(VOICE_RPC.testInputDevice, (params) => testInputDevice(params));
  registry.register(VOICE_RPC.microphoneStatus, () => 'granted');
  registry.register(VOICE_RPC.requestMicrophoneAccess, () => 'granted');
  registry.register(VOICE_RPC.openMicrophonePreferences, () => ({ ok: true }));
  registry.register(VOICE_RPC.listModels, () => listModels());
  registry.register(VOICE_RPC.downloadModel, (params) => downloadModel(params));
  registry.register(VOICE_RPC.deleteModel, (params) => deleteModel(params));
  registry.register(VOICE_RPC.listLanguages, () => VOICE_DICTATION_LANGUAGES.map((language) => language.value));
  registry.register(VOICE_RPC.startSession, (params) => startSession(params));
  registry.register(VOICE_RPC.stopSession, (params) => stopSession(params));
  registry.register(VOICE_RPC.controlDecide, (params) => handleControlDecide(params));
  registry.register(VOICE_RPC.controlWarmDecide, () => ({ warmed: true }));
  registry.register(VOICE_RPC.controlAppendTrace, (params) => {
    const line = readString(asRecord(params).line);
    if (!line) return { ok: false };
    const lines = readKv<string[]>(db, KV_TRACE, []);
    writeKv(db, KV_TRACE, [...lines, line].slice(-MAX_TRACE_LINES));
    return { ok: true };
  });
  registry.register(VOICE_RPC.controlState, () => emitState('snapshot'));
  registry.register(VOICE_RPC.dispatchDecide, (params) => decideDispatch(params));
  registry.register(VOICE_RPC.dispatchSendToCoordinator, (params) => sendToCoordinator(params));
  registry.register(VOICE_RPC.dispatchVoiceLeaseStatus, () => lease);
  registry.register(VOICE_RPC.dispatchVoiceClaim, () => {
    if (lease.active && lease.owner === 'dispatch') return { ...lease, granted: true };
    lease = {
      leaseId: `dispatch-lease-${randomUUID()}`,
      owner: 'dispatch',
      active: true,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    };
    emitDispatchState('lease_claimed');
    return { ...lease, granted: true };
  });
  registry.register(VOICE_RPC.dispatchVoiceRelease, (params) => {
    const leaseId = readString(asRecord(params).leaseId);
    if (!leaseId || lease.leaseId === leaseId) {
      lease = { leaseId: null, owner: null, active: false, expiresAt: null };
      emitDispatchState('lease_released');
    }
    return { released: true };
  });
  registry.register(VOICE_RPC.dispatchVoiceCreateSession, (params): DispatchVoiceSession => {
    const input = asRecord(params);
    return {
      sessionId: `dispatch-voice-${randomUUID()}`,
      providerId: readString(input.providerId),
      modelId: readString(input.modelId),
      createdAt: nowIso(),
    };
  });
  registry.register(VOICE_RPC.sessionDispatchState, (params) => {
    deps.broadcast({ type: 'session_dispatch_state', ...asRecord(params) });
    return { ok: true };
  });
  registry.register(VOICE_RPC.mainTranscript, () => readKv<TranscriptEntry[]>(db, KV_MAIN_TRANSCRIPT, []));
  registry.register(VOICE_RPC.mainTranscriptEvent, () => readKv<TranscriptEntry[]>(db, KV_MAIN_TRANSCRIPT, []));
  registry.register(VOICE_RPC.voiceDecision, (params) => decideDispatch(params));

  registry.register(VOICE_ALIAS_RPC.startSession, (params) => startSession(params));
  registry.register(VOICE_ALIAS_RPC.stopSession, (params) => stopSession(params));
  registry.register(VOICE_ALIAS_RPC.transcribe, (params) => transcribe(params));
  registry.register(VOICE_ALIAS_RPC.listModels, () => listModels());
  registry.register(VOICE_ALIAS_RPC.history, () => readHistory(db));

  const settingsCommands = ['get_voice_settings', 'set_voice_settings'];
  registry.register(settingsCommands[0], () => {
    const settings = readSettings(db);
    return { settings, models: readModels(db), state: snapshot() };
  });
  registry.register(settingsCommands[1], (params) => {
    const input = asRecord(params);
    const patch: Partial<VoiceSettingsSnapshot> = {};
    if (isRecordingMode(input.recordingMode)) patch.recordingMode = input.recordingMode;
    if (typeof input.pauseMedia === 'boolean') patch.pauseMedia = input.pauseMedia;
    if (typeof input.dictationLanguage === 'string' && isDictationLanguageSupported(input.dictationLanguage)) {
      patch.dictationLanguage = input.dictationLanguage;
    }
    if (typeof input.model === 'string') {
      const model = selectVoiceModel(readModels(db), input.model);
      if (!model) throw new Error('That voice model is not in the catalog.');
      if (!model.isDownloaded) throw new Error('Download that voice model before switching to it.');
      patch.model = model.alias;
    }
    if (typeof input.inputDevice === 'string') patch.inputDevice = input.inputDevice;
    if (input.shortcut !== undefined) patch.shortcut = sanitizeShortcut(input.shortcut, readSettings(db).shortcut);
    const settings = writeSettings(db, patch);
    emitState('settings_changed');
    return { settings };
  });
}
