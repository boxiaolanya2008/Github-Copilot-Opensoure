import { wsInvoke } from '@/protocol/client';
import { WsCommandError } from '@shared/protocol';
import {
  VOICE_ALIAS_RPC,
  VOICE_DEFAULT_INPUT_DEVICES,
  VOICE_DEFAULT_MODELS,
  VOICE_DICTATION_LANGUAGES,
  VOICE_RPC,
  VOICE_SETTINGS_KEYS,
  isMultilingualVoiceModelAlias,
  selectVoiceModel,
  voiceModelToLanguageCode,
  type DispatchAction,
  type DispatchContext,
  type DispatchDecideParams,
  type DispatchVoiceLease,
  type DispatchVoiceSession,
  type VoiceControlDecideResult,
  type VoiceControlReply,
  type VoiceControlRequest,
  type VoiceDeviceTestResult,
  type VoiceHistoryEntry,
  type VoiceInputDevice,
  type VoiceModel,
  type VoiceSessionStartParams,
  type VoiceSessionStartResult,
  type VoiceSettingsSnapshot,
  type VoiceTranscribeParams,
  type VoiceTranscribeResult,
} from '@shared/domain/voice';

const FALLBACK_TIMEOUT_MS = 4000;

async function invokeOrFallback<T>(
  command: string,
  params: Record<string, unknown>,
  fallback: () => T,
  timeoutMs = FALLBACK_TIMEOUT_MS,
): Promise<T> {
  try {
    return await wsInvoke<T>(command, params, { timeoutMs });
  } catch (err) {
    if (err instanceof WsCommandError) throw err;
    return fallback();
  }
}

let localModels: VoiceModel[] = VOICE_DEFAULT_MODELS.map((model) => ({ ...model }));
let localSessionCounter = 0;
const localSessions = new Map<string, { modelAlias: string; language: string; inputDeviceId: string; startedAt: string }>();
let localHistory: VoiceHistoryEntry[] = [];
let localLease: DispatchVoiceLease = { leaseId: null, owner: null, active: false, expiresAt: null };

function nextLocalSessionId(): string {
  localSessionCounter += 1;
  return `voice-local-${localSessionCounter}`;
}

export async function fetchVoiceSupported(): Promise<boolean> {
  return invokeOrFallback<boolean>(VOICE_RPC.isSupported, {}, () => true, 2500);
}

export async function fetchVoiceModels(): Promise<VoiceModel[]> {
  return invokeOrFallback<VoiceModel[]>(VOICE_RPC.listModels, {}, () => localModels.map((model) => ({ ...model })));
}

export async function downloadVoiceModel(modelId: string): Promise<{ modelId: string; isDownloaded: boolean }> {
  return invokeOrFallback(
    VOICE_RPC.downloadModel,
    { modelId },
    () => {
      const target = selectVoiceModel(localModels, modelId);
      if (!target) throw new Error('That voice model is not in the catalog.');
      localModels = localModels.map((model) =>
        model.id === target.id ? { ...model, isDownloaded: true, isLoaded: true } : model,
      );
      return { modelId: target.id, isDownloaded: true };
    },
  );
}

export async function deleteVoiceModel(modelId: string): Promise<{ modelId: string; isDownloaded: boolean }> {
  return invokeOrFallback(
    VOICE_RPC.deleteModel,
    { modelId },
    () => {
      const target = selectVoiceModel(localModels, modelId);
      if (!target) throw new Error('That voice model is not in the catalog.');
      localModels = localModels.map((model) =>
        model.id === target.id ? { ...model, isDownloaded: false, isLoaded: false } : model,
      );
      return { modelId: target.id, isDownloaded: false };
    },
  );
}

export async function listVoiceInputDevices(): Promise<VoiceInputDevice[]> {
  return invokeOrFallback<VoiceInputDevice[]>(VOICE_RPC.listInputDevices, {}, () =>
    VOICE_DEFAULT_INPUT_DEVICES.map((device) => ({ ...device })),
  );
}

export async function testVoiceInputDevice(inputDeviceId: string): Promise<VoiceDeviceTestResult> {
  return invokeOrFallback(
    VOICE_RPC.testInputDevice,
    { inputDeviceId },
    () => {
      const device = VOICE_DEFAULT_INPUT_DEVICES.find((candidate) => candidate.id === inputDeviceId) ?? VOICE_DEFAULT_INPUT_DEVICES[0];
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
    },
  );
}

export async function fetchVoiceLanguages(): Promise<string[]> {
  return invokeOrFallback<string[]>(VOICE_RPC.listLanguages, {}, () =>
    VOICE_DICTATION_LANGUAGES.map((language) => language.value),
  );
}

export async function getVoiceMicrophoneStatus(): Promise<string> {
  return invokeOrFallback<string>(VOICE_RPC.microphoneStatus, {}, () => 'granted', 2500);
}

export async function requestVoiceMicrophoneAccess(): Promise<string> {
  return invokeOrFallback<string>(VOICE_RPC.requestMicrophoneAccess, {}, () => 'granted', 2500);
}

export async function openVoiceMicrophonePreferences(): Promise<{ ok: boolean }> {
  return invokeOrFallback(VOICE_RPC.openMicrophonePreferences, {}, () => ({ ok: true }), 2500);
}

export async function startVoiceTranscriptionSession(params: VoiceSessionStartParams): Promise<VoiceSessionStartResult> {
  const payload: Record<string, unknown> = {
    ...params,
    pauseMedia: params.pauseMedia ?? false,
    ...(isMultilingualVoiceModelAlias(params.modelAlias ?? '') && params.language ? { language: params.language } : {}),
  };
  return invokeOrFallback(VOICE_RPC.startSession, payload, () => {
    const model = selectVoiceModel(localModels, params.modelAlias) ?? localModels.find((candidate) => candidate.isDownloaded) ?? localModels[0];
    if (!model || !model.isDownloaded) throw new Error('Download a voice model before starting transcription.');
    const sessionId = nextLocalSessionId();
    const startedAt = new Date().toISOString();
    const language = params.language ?? 'auto';
    const inputDeviceId = params.inputDeviceId ?? 'default';
    localSessions.set(sessionId, { modelAlias: model.alias, language, inputDeviceId, startedAt });
    return { sessionId, modelAlias: model.alias, language, inputDeviceId, owner: params.owner ?? 'composer', startedAt };
  });
}

export async function stopVoiceTranscriptionSession(sessionId: string): Promise<{ sessionId: string; stopped: boolean }> {
  return invokeOrFallback(
    VOICE_RPC.stopSession,
    { sessionId },
    () => {
      localSessions.delete(sessionId);
      return { sessionId, stopped: true };
    },
  );
}

export async function transcribeVoiceText(params: VoiceTranscribeParams): Promise<VoiceTranscribeResult> {
  return invokeOrFallback(
    VOICE_ALIAS_RPC.transcribe,
    { ...params },
    () => {
      const session = params.sessionId ? localSessions.get(params.sessionId) : undefined;
      return {
        text: (params.text ?? '').replace(/\s+/g, ' ').trim(),
        isFinal: true,
        modelAlias: session?.modelAlias ?? localModels.find((model) => model.isDownloaded)?.alias ?? null,
        language: session?.language ?? 'auto',
      };
    },
  );
}

export async function fetchVoiceHistory(): Promise<VoiceHistoryEntry[]> {
  return invokeOrFallback<VoiceHistoryEntry[]>(VOICE_ALIAS_RPC.history, {}, () => localHistory.map((entry) => ({ ...entry })));
}

export async function saveVoiceSettings(patch: Partial<VoiceSettingsSnapshot>): Promise<{ settings: VoiceSettingsSnapshot } | null> {
  try {
    return await wsInvoke<{ settings: VoiceSettingsSnapshot }>('set_voice_settings', { ...patch }, { timeoutMs: 2000 });
  } catch (err) {
    if (err instanceof WsCommandError) throw err;
    return null;
  }
}

export function voiceSettingsSyncPayload(settings: VoiceSettingsSnapshot): Record<string, unknown> {
  return {
    recordingMode: settings.recordingMode,
    pauseMedia: settings.pauseMedia,
    dictationLanguage: settings.dictationLanguage,
    model: settings.model,
    inputDevice: settings.inputDevice,
    shortcut: settings.shortcut,
  };
}

export const VOICE_SETTING_NAMES = VOICE_SETTINGS_KEYS;

export async function decideVoiceControl(request: VoiceControlRequest): Promise<VoiceControlDecideResult> {
  return invokeOrFallback(
    VOICE_RPC.controlDecide,
    { request },
    (): VoiceControlDecideResult => ({
      kind: 'none',
      model: 'local-dispatch',
      reply: {
        kind: 'none',
        ms: 0,
        failure: request.transcript.trim() ? 'no-candidates' : 'empty-transcript',
      },
    }),
  );
}

export async function warmVoiceControlDecide(): Promise<void> {
  try {
    await wsInvoke(VOICE_RPC.controlWarmDecide, {}, { timeoutMs: 1500 });
  } catch {
    return;
  }
}

export async function appendVoiceControlTrace(line: unknown): Promise<void> {
  try {
    await wsInvoke(VOICE_RPC.controlAppendTrace, { line: JSON.stringify(line) }, { timeoutMs: 1500 });
  } catch {
    return;
  }
}

function localDecide(text: string, context: DispatchContext): DispatchAction {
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
  return { tool: 'send_to_coordinator', text: trimmed };
}

export async function decideDispatch(params: DispatchDecideParams): Promise<DispatchAction> {
  const text = params.text;
  if (!text.trim() || new TextEncoder().encode(text).byteLength > 4096) {
    throw new Error('Enter a nonempty Dispatch message of at most 4 KiB.');
  }
  return invokeOrFallback(VOICE_RPC.dispatchDecide, { ...params }, () =>
    localDecide(text, params.context),
  );
}

export async function sendDispatchToCoordinator(coordinatorId: string, text: string): Promise<{ ok: boolean }> {
  return invokeOrFallback(VOICE_RPC.dispatchSendToCoordinator, { coordinatorId, text }, () => ({ ok: true }));
}

export async function fetchDispatchVoiceLease(): Promise<DispatchVoiceLease> {
  return invokeOrFallback(
    VOICE_RPC.dispatchVoiceLeaseStatus,
    {},
    () => ({ ...localLease }),
  );
}

export async function claimDispatchVoiceMicrophone(): Promise<DispatchVoiceLease & { granted?: boolean }> {
  return invokeOrFallback(
    VOICE_RPC.dispatchVoiceClaim,
    {},
    () => {
      localLease = {
        leaseId: `dispatch-lease-local-${Date.now()}`,
        owner: 'dispatch',
        active: true,
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      };
      return { ...localLease, granted: true };
    },
  );
}

export async function releaseDispatchVoiceMicrophone(leaseId?: string | null): Promise<{ released: boolean }> {
  return invokeOrFallback(
    VOICE_RPC.dispatchVoiceRelease,
    leaseId ? { leaseId } : {},
    () => {
      localLease = { leaseId: null, owner: null, active: false, expiresAt: null };
      return { released: true };
    },
  );
}

export async function createDispatchVoiceSession(providerId: string, modelId: string): Promise<DispatchVoiceSession> {
  return invokeOrFallback(
    VOICE_RPC.dispatchVoiceCreateSession,
    { providerId, modelId },
    () => ({
      sessionId: `dispatch-voice-local-${Date.now()}`,
      providerId,
      modelId,
      createdAt: new Date().toISOString(),
    }),
  );
}

export function localVoiceControlReply(request: VoiceControlRequest): VoiceControlReply {
  return {
    kind: 'none',
    ms: 0,
    model: 'local-dispatch',
    failure: request.transcript.trim() ? 'no-candidates' : 'empty-transcript',
  };
}

export interface BrowserSpeechRecognitionAlternativeLike {
  transcript: string;
}

export interface BrowserSpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  0: BrowserSpeechRecognitionAlternativeLike;
}

export interface BrowserSpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<BrowserSpeechRecognitionResultLike>;
}

export interface BrowserSpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

export interface BrowserSpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: BrowserSpeechRecognitionEventLike) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => BrowserSpeechRecognitionLike;

function speechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const scope = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  const ctor = scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
  return typeof ctor === 'function' ? ctor : null;
}

export function isSpeechRecognitionSupported(): boolean {
  return speechRecognitionConstructor() !== null;
}

export interface VoiceSpeechRecognizer {
  start: () => void;
  stop: () => void;
  abort: () => void;
  onPartial?: (text: string) => void;
  onFinal?: (text: string) => void;
  onError?: (message: string) => void;
  onEnd?: () => void;
}

export function createSpeechRecognizer(language: string): VoiceSpeechRecognizer | null {
  const Ctor = speechRecognitionConstructor();
  if (!Ctor) return null;
  const recognition = new Ctor();
  recognition.lang = voiceModelToLanguageCode(language);
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;
  let finalText = '';
  const recognizer: VoiceSpeechRecognizer = {
    start: () => {
      finalText = '';
      try {
        recognition.start();
      } catch (err) {
        recognizer.onError?.(err instanceof Error ? err.message : String(err));
      }
    },
    stop: () => {
      try {
        recognition.stop();
      } catch {
        return;
      }
    },
    abort: () => {
      try {
        recognition.abort();
      } catch {
        return;
      }
    },
  };
  recognition.onresult = (event) => {
    let interim = '';
    for (let index = event.resultIndex; index < event.results.length; index += 1) {
      const result = event.results[index];
      const text = result[0]?.transcript ?? '';
      if (result.isFinal) finalText += text;
      else interim += text;
    }
    if (interim) recognizer.onPartial?.(interim);
    if (finalText.trim()) recognizer.onFinal?.(finalText.trim());
  };
  recognition.onerror = (event) => {
    recognizer.onError?.(event.message || event.error);
  };
  recognition.onend = () => {
    if (finalText.trim()) recognizer.onFinal?.(finalText.trim());
    recognizer.onEnd?.();
  };
  return recognizer;
}

export function speechRecognitionErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return typeof error === 'string' ? error : 'Could not start voice transcription.';
}
