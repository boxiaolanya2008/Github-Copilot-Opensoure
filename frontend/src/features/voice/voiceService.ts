import { wsInvoke } from '@/protocol/client';
import {
  VOICE_ALIAS_RPC,
  VOICE_DEFAULT_INPUT_DEVICE_ID,
  VOICE_DICTATION_LANGUAGES,
  VOICE_RPC,
  VOICE_SETTINGS_KEYS,
  voiceModelToLanguageCode,
  type DispatchAction,
  type DispatchContext,
  type DispatchDecideParams,
  type DispatchVoiceLease,
  type DispatchVoiceSession,
  type VoiceControlDecideResult,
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

const VOICE_RPC_TIMEOUT_MS = 6000;
const MICROPHONE_TEST_DURATION_MS = 1500;

export type MicrophonePermissionState = 'granted' | 'denied' | 'prompt' | 'unknown' | 'unavailable';

export interface VoiceTestLevel {
  rms: number;
  peak: number;
  percent: number;
}

export interface VoiceDeviceTestOptions {
  durationMs?: number;
  onLevel?: (level: VoiceTestLevel) => void;
}

type AudioContextConstructor = new () => AudioContext;

function audioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') return null;
  const scope = window as unknown as {
    AudioContext?: AudioContextConstructor;
    webkitAudioContext?: AudioContextConstructor;
  };
  const ctor = scope.AudioContext ?? scope.webkitAudioContext;
  return typeof ctor === 'function' ? ctor : null;
}

function audioConstraintsFor(inputDeviceId: string): MediaTrackConstraints | boolean {
  if (!inputDeviceId || inputDeviceId === VOICE_DEFAULT_INPUT_DEVICE_ID) return true;
  return { deviceId: { exact: inputDeviceId } };
}

export function microphoneErrorMessage(error: unknown): string {
  if (typeof error === 'object' && error !== null) {
    const name = (error as { name?: string }).name;
    if (name === 'NotAllowedError' || name === 'SecurityError') {
      return 'Microphone access was denied. Allow microphone access for this site in your browser, then try again.';
    }
    if (name === 'NotFoundError' || name === 'OverconstrainedError') {
      return 'No microphone was found for the selected input device.';
    }
    if (name === 'NotReadableError') {
      return 'The microphone is busy or cannot be read by this browser.';
    }
    if (name === 'AbortError') {
      return 'The microphone request was aborted.';
    }
  }
  if (error instanceof Error && error.message) return error.message;
  return typeof error === 'string' && error ? error : 'Could not access the microphone.';
}

export async function fetchVoiceSupported(): Promise<boolean> {
  return isSpeechRecognitionSupported();
}

export async function fetchVoiceModels(): Promise<VoiceModel[]> {
  return wsInvoke<VoiceModel[]>(VOICE_RPC.listModels, {}, { timeoutMs: VOICE_RPC_TIMEOUT_MS });
}

export async function downloadVoiceModel(modelId: string): Promise<{ modelId: string; isDownloaded: boolean }> {
  return wsInvoke(VOICE_RPC.downloadModel, { modelId }, { timeoutMs: VOICE_RPC_TIMEOUT_MS });
}

export async function deleteVoiceModel(modelId: string): Promise<{ modelId: string; isDownloaded: boolean }> {
  return wsInvoke(VOICE_RPC.deleteModel, { modelId }, { timeoutMs: VOICE_RPC_TIMEOUT_MS });
}

export async function listVoiceInputDevices(): Promise<VoiceInputDevice[]> {
  const mediaDevices = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
  if (!mediaDevices || typeof mediaDevices.enumerateDevices !== 'function') return [];
  const devices = await mediaDevices.enumerateDevices();
  const audioInputs = devices.filter((device) => device.kind === 'audioinput');
  const result: VoiceInputDevice[] = [{ id: VOICE_DEFAULT_INPUT_DEVICE_ID, label: 'System default', isDefault: true }];
  const seen = new Set<string>([VOICE_DEFAULT_INPUT_DEVICE_ID]);
  audioInputs.forEach((device, index) => {
    const id = device.deviceId || `microphone-${index + 1}`;
    if (seen.has(id)) return;
    seen.add(id);
    result.push({ id, label: device.label || `Microphone ${index + 1}`, isDefault: false });
  });
  return result;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('Could not read the recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

export async function testVoiceInputDevice(
  inputDeviceId: string,
  options: VoiceDeviceTestOptions = {},
): Promise<VoiceDeviceTestResult> {
  const mediaDevices = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
  if (!mediaDevices || typeof mediaDevices.getUserMedia !== 'function') {
    throw new Error('Recording from a microphone is not supported in this browser.');
  }
  let stream: MediaStream;
  try {
    stream = await mediaDevices.getUserMedia({ audio: audioConstraintsFor(inputDeviceId), video: false });
  } catch (err) {
    throw new Error(microphoneErrorMessage(err));
  }
  const track = stream.getAudioTracks()[0] ?? null;
  const resolvedDeviceId = track?.getSettings().deviceId || inputDeviceId || VOICE_DEFAULT_INPUT_DEVICE_ID;
  const resolvedLabel = track?.label || 'Microphone';
  const AudioContextCtor = audioContextConstructor();
  let context: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let source: MediaStreamAudioSourceNode | null = null;
  let chunks: Blob[] = [];
  let recorder: MediaRecorder | null = null;
  try {
    if (AudioContextCtor) {
      context = new AudioContextCtor();
      analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      source = context.createMediaStreamSource(stream);
      source.connect(analyser);
    }
    if (typeof MediaRecorder !== 'undefined') {
      try {
        recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) chunks.push(event.data);
        };
        recorder.start();
      } catch {
        recorder = null;
      }
    }
    let maxRms = 0;
    let maxPeak = 0;
    let samples = 0;
    const durationMs = options.durationMs ?? MICROPHONE_TEST_DURATION_MS;
    const startedAt = Date.now();
    const buffer = analyser ? new Float32Array(analyser.fftSize) : null;
    while (Date.now() - startedAt < durationMs) {
      if (analyser && buffer) {
        analyser.getFloatTimeDomainData(buffer);
        let sumSquares = 0;
        let localPeak = 0;
        for (let index = 0; index < buffer.length; index += 1) {
          const value = buffer[index];
          sumSquares += value * value;
          const magnitude = Math.abs(value);
          if (magnitude > localPeak) localPeak = magnitude;
        }
        const rms = Math.sqrt(sumSquares / buffer.length);
        samples += buffer.length;
        if (rms > maxRms) maxRms = rms;
        if (localPeak > maxPeak) maxPeak = localPeak;
        options.onLevel?.({ rms, peak: localPeak, percent: Math.min(100, Math.round(rms * 400)) });
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    let audioDataUrl = '';
    if (recorder && recorder.state !== 'inactive') {
      const activeRecorder = recorder;
      await new Promise<void>((resolve) => {
        activeRecorder.addEventListener('stop', () => resolve(), { once: true });
        activeRecorder.addEventListener('error', () => resolve(), { once: true });
        try {
          activeRecorder.stop();
        } catch {
          resolve();
        }
      });
      if (chunks.length > 0) {
        try {
          audioDataUrl = await blobToDataUrl(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }));
        } catch {
          audioDataUrl = '';
        }
      }
    }
    const settings = track?.getSettings();
    return {
      inputDeviceId: resolvedDeviceId,
      inputDeviceLabel: resolvedLabel,
      sampleRate: context?.sampleRate ?? 48000,
      channels: settings?.channelCount ?? 1,
      sampleFormat: 'f32',
      samples,
      rms: maxRms,
      peak: maxPeak,
      signalDetected: maxPeak > 0.01,
      audioDataUrl,
    };
  } finally {
    stream.getTracks().forEach((mediaTrack) => mediaTrack.stop());
    source?.disconnect();
    if (context && context.state !== 'closed') {
      await context.close().catch(() => undefined);
    }
    chunks = [];
    recorder = null;
  }
}

export async function fetchVoiceLanguages(): Promise<string[]> {
  try {
    const languages = await wsInvoke<string[]>(VOICE_RPC.listLanguages, {}, { timeoutMs: VOICE_RPC_TIMEOUT_MS });
    if (Array.isArray(languages) && languages.length > 0) return languages;
  } catch {
    // Backend unreachable: the language list is a static BCP-47 catalog used by the browser recognizer.
  }
  return VOICE_DICTATION_LANGUAGES.map((language) => language.value);
}

export async function getVoiceMicrophoneStatus(): Promise<MicrophonePermissionState> {
  if (typeof navigator === 'undefined') return 'unavailable';
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') return 'unavailable';
  if (!navigator.permissions || typeof navigator.permissions.query !== 'function') return 'unknown';
  try {
    const status = await navigator.permissions.query({ name: 'microphone' as PermissionName });
    if (status.state === 'granted' || status.state === 'denied' || status.state === 'prompt') return status.state;
    return 'unknown';
  } catch {
    return 'unknown';
  }
}

export async function requestVoiceMicrophoneAccess(): Promise<MicrophonePermissionState> {
  const mediaDevices = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
  if (!mediaDevices || typeof mediaDevices.getUserMedia !== 'function') {
    throw new Error('Microphone access is not supported in this browser.');
  }
  try {
    const stream = await mediaDevices.getUserMedia({ audio: true, video: false });
    stream.getTracks().forEach((track) => track.stop());
    return 'granted';
  } catch (err) {
    throw new Error(microphoneErrorMessage(err));
  }
}

export async function openVoiceMicrophonePreferences(): Promise<{ ok: boolean; message: string }> {
  return {
    ok: false,
    message:
      'Microphone permissions are managed by your browser. Use the site permissions icon in the address bar to change them.',
  };
}

export interface VoiceAudioLevelMonitor {
  stop: () => void;
}

export async function createVoiceAudioLevelMonitor(
  inputDeviceId: string,
  onLevel: (rms: number, peak: number) => void,
): Promise<VoiceAudioLevelMonitor | null> {
  const mediaDevices = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
  const AudioContextCtor = audioContextConstructor();
  if (!mediaDevices || typeof mediaDevices.getUserMedia !== 'function' || !AudioContextCtor) return null;
  let stream: MediaStream;
  try {
    stream = await mediaDevices.getUserMedia({ audio: audioConstraintsFor(inputDeviceId), video: false });
  } catch {
    return null;
  }
  const context = new AudioContextCtor();
  const source = context.createMediaStreamSource(stream);
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  source.connect(analyser);
  const buffer = new Float32Array(analyser.fftSize);
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const tick = () => {
    if (stopped) return;
    analyser.getFloatTimeDomainData(buffer);
    let sumSquares = 0;
    let peak = 0;
    for (let index = 0; index < buffer.length; index += 1) {
      const value = buffer[index];
      sumSquares += value * value;
      const magnitude = Math.abs(value);
      if (magnitude > peak) peak = magnitude;
    }
    onLevel(Math.sqrt(sumSquares / buffer.length), peak);
    timer = setTimeout(tick, 80);
  };
  tick();
  return {
    stop: () => {
      if (stopped) return;
      stopped = true;
      if (timer) clearTimeout(timer);
      source.disconnect();
      stream.getTracks().forEach((track) => track.stop());
      void context.close().catch(() => undefined);
    },
  };
}

export async function startVoiceTranscriptionSession(params: VoiceSessionStartParams): Promise<VoiceSessionStartResult> {
  const payload: Record<string, unknown> = { ...params };
  delete payload.pauseMedia;
  return wsInvoke(VOICE_RPC.startSession, payload, { timeoutMs: VOICE_RPC_TIMEOUT_MS });
}

export async function stopVoiceTranscriptionSession(sessionId: string): Promise<{ sessionId: string; stopped: boolean }> {
  return wsInvoke(VOICE_RPC.stopSession, { sessionId }, { timeoutMs: VOICE_RPC_TIMEOUT_MS });
}

export async function transcribeVoiceText(params: VoiceTranscribeParams): Promise<VoiceTranscribeResult> {
  return wsInvoke(VOICE_ALIAS_RPC.transcribe, { ...params }, { timeoutMs: VOICE_RPC_TIMEOUT_MS });
}

export async function fetchVoiceHistory(): Promise<VoiceHistoryEntry[]> {
  return wsInvoke<VoiceHistoryEntry[]>(VOICE_ALIAS_RPC.history, {}, { timeoutMs: VOICE_RPC_TIMEOUT_MS });
}

export async function saveVoiceSettings(patch: Partial<VoiceSettingsSnapshot>): Promise<{ settings: VoiceSettingsSnapshot }> {
  return wsInvoke<{ settings: VoiceSettingsSnapshot }>('set_voice_settings', { ...patch }, { timeoutMs: VOICE_RPC_TIMEOUT_MS });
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
  return wsInvoke<VoiceControlDecideResult>(VOICE_RPC.controlDecide, { request }, { timeoutMs: VOICE_RPC_TIMEOUT_MS });
}

export async function warmVoiceControlDecide(): Promise<void> {
  await wsInvoke(VOICE_RPC.controlWarmDecide, {}, { timeoutMs: VOICE_RPC_TIMEOUT_MS }).catch(() => undefined);
}

export async function appendVoiceControlTrace(line: unknown): Promise<void> {
  await wsInvoke(VOICE_RPC.controlAppendTrace, { line: JSON.stringify(line) }, { timeoutMs: 1500 }).catch(() => undefined);
}

export async function decideDispatch(params: DispatchDecideParams): Promise<DispatchAction> {
  const text = params.text;
  if (!text.trim() || new TextEncoder().encode(text).byteLength > 4096) {
    throw new Error('Enter a nonempty Dispatch message of at most 4 KiB.');
  }
  return wsInvoke<DispatchAction>(VOICE_RPC.dispatchDecide, { ...params }, { timeoutMs: VOICE_RPC_TIMEOUT_MS });
}

export async function sendDispatchToCoordinator(coordinatorId: string, text: string): Promise<void> {
  await wsInvoke(VOICE_RPC.dispatchSendToCoordinator, { coordinatorId, text }, { timeoutMs: VOICE_RPC_TIMEOUT_MS });
}

export async function fetchDispatchVoiceLease(): Promise<DispatchVoiceLease> {
  return wsInvoke<DispatchVoiceLease>(VOICE_RPC.dispatchVoiceLeaseStatus, {}, { timeoutMs: VOICE_RPC_TIMEOUT_MS });
}

export async function claimDispatchVoiceMicrophone(): Promise<DispatchVoiceLease & { granted?: boolean }> {
  return wsInvoke<DispatchVoiceLease & { granted?: boolean }>(VOICE_RPC.dispatchVoiceClaim, {}, { timeoutMs: VOICE_RPC_TIMEOUT_MS });
}

export async function releaseDispatchVoiceMicrophone(leaseId?: string | null): Promise<{ released: boolean }> {
  return wsInvoke<{ released: boolean }>(
    VOICE_RPC.dispatchVoiceRelease,
    leaseId ? { leaseId } : {},
    { timeoutMs: VOICE_RPC_TIMEOUT_MS },
  );
}

export async function createDispatchVoiceSession(providerId: string, modelId: string): Promise<DispatchVoiceSession> {
  return wsInvoke<DispatchVoiceSession>(
    VOICE_RPC.dispatchVoiceCreateSession,
    { providerId, modelId },
    { timeoutMs: VOICE_RPC_TIMEOUT_MS },
  );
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
  let reportedFinal = false;
  const recognizer: VoiceSpeechRecognizer = {
    start: () => {
      finalText = '';
      reportedFinal = false;
      try {
        recognition.start();
      } catch (err) {
        recognizer.onError?.(speechRecognitionErrorMessage(err));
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
    if (finalText.trim()) {
      reportedFinal = true;
      recognizer.onFinal?.(finalText.trim());
    }
  };
  recognition.onerror = (event) => {
    recognizer.onError?.(speechRecognitionErrorMessage({ error: event.error, message: event.message }));
  };
  recognition.onend = () => {
    if (finalText.trim() && !reportedFinal) recognizer.onFinal?.(finalText.trim());
    recognizer.onEnd?.();
  };
  return recognizer;
}

export function speechRecognitionErrorMessage(error: unknown): string {
  const record = typeof error === 'object' && error !== null ? (error as Record<string, unknown>) : null;
  const code =
    typeof error === 'string'
      ? error
      : record && typeof record.error === 'string'
        ? record.error
        : '';
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone access was denied. Allow microphone access for this site in your browser, then try again.';
    case 'no-speech':
      return 'No speech was detected. Try speaking again.';
    case 'audio-capture':
      return 'No microphone was found. Connect a microphone and try again.';
    case 'network':
      return 'The speech recognition service could not be reached. Check your network connection.';
    case 'language-not-supported':
      return 'The selected dictation language is not supported by this browser.';
    case 'aborted':
      return 'Speech recognition was stopped.';
    default:
      break;
  }
  if (record && typeof record.message === 'string' && record.message) return record.message;
  if (error instanceof Error && error.message) return error.message;
  return typeof error === 'string' && error ? error : 'Could not start voice transcription.';
}
