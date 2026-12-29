import type { VoiceDevice } from '@shared/domain/voice';

export const DEFAULT_VOICE_DEVICE: VoiceDevice = { id: 'default', label: 'System default', isDefault: true };

export interface BrowserSpeechCallbacks {
  onPartial: (text: string) => void;
  onFinal: (text: string, confidence: number) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}

export interface BrowserSpeechRecognizer {
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string; message?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const scope = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

export function detectSpeechRecognitionSupport(): boolean {
  return getSpeechRecognitionConstructor() !== null;
}

function describeRecognitionError(code: string | undefined): string | null {
  switch (code) {
    case 'aborted':
      return null;
    case 'no-speech':
      return 'No match. Hold the key and try again.';
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone access is off. Turn it on in System Settings.';
    case 'audio-capture':
      return 'The microphone could not be opened.';
    case 'network':
      return 'Transcription stopped unexpectedly.';
    default:
      return 'Voice could not finish that.';
  }
}

export function createBrowserSpeechRecognizer(
  language: string,
  callbacks: BrowserSpeechCallbacks,
): BrowserSpeechRecognizer | null {
  const Recognizer = getSpeechRecognitionConstructor();
  if (!Recognizer) return null;

  const recognition = new Recognizer();
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.lang = language;
  recognition.maxAlternatives = 1;

  let committed = '';
  let stopped = false;
  let ended = false;

  const finishOnce = () => {
    if (ended) return;
    ended = true;
    callbacks.onEnd();
  };

  recognition.onresult = (event) => {
    let interim = '';
    let finalText = '';
    let finalConfidence = 0;
    for (let index = event.resultIndex; index < event.results.length; index += 1) {
      const result = event.results[index];
      const alternative = result[0];
      if (!alternative) continue;
      if (result.isFinal) {
        finalText += alternative.transcript;
        finalConfidence = alternative.confidence || 0.92;
      } else {
        interim += alternative.transcript;
      }
    }
    if (finalText.trim()) {
      committed = finalText.trim();
      callbacks.onPartial(committed);
      callbacks.onFinal(committed, finalConfidence);
    } else if (interim.trim()) {
      callbacks.onPartial(interim.trim());
    }
  };

  recognition.onerror = (event) => {
    const message = describeRecognitionError(event.error);
    if (message) callbacks.onError(message);
    finishOnce();
  };

  recognition.onend = () => {
    if (stopped && !committed) {
      finishOnce();
      return;
    }
    finishOnce();
  };

  return {
    start: () => {
      recognition.start();
    },
    stop: () => {
      stopped = true;
      recognition.stop();
    },
    abort: () => {
      stopped = true;
      recognition.abort();
    },
  };
}

export async function listInputDevices(): Promise<VoiceDevice[]> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return [DEFAULT_VOICE_DEVICE];
  }
  try {
    const all = await navigator.mediaDevices.enumerateDevices();
    const inputs = all.filter((device) => device.kind === 'audioinput');
    if (inputs.length === 0) return [DEFAULT_VOICE_DEVICE];
    return [
      DEFAULT_VOICE_DEVICE,
      ...inputs.map((device, index) => ({
        id: device.deviceId || `microphone-${index + 1}`,
        label: device.label || `Microphone ${index + 1}`,
        isDefault: false,
      })),
    ];
  } catch {
    return [DEFAULT_VOICE_DEVICE];
  }
}

export async function requestMicrophoneStream(deviceId?: string): Promise<MediaStream> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('Voice dictation needs access to your microphone.');
  }
  const audio: MediaTrackConstraints | boolean =
    deviceId && deviceId !== 'default' ? { deviceId: { exact: deviceId } } : true;
  try {
    return await navigator.mediaDevices.getUserMedia({ audio });
  } catch (error) {
    const name = error instanceof DOMException ? error.name : '';
    if (name === 'NotAllowedError' || name === 'SecurityError') {
      throw new Error('Microphone access is off. Turn it on in System Settings.');
    }
    throw new Error('The microphone could not be opened.');
  }
}

export interface MicrophoneLevelMeter {
  stop: () => void;
}

export function startMicrophoneLevelMeter(stream: MediaStream, onLevel: (level: number) => void): MicrophoneLevelMeter {
  const AudioContextCtor =
    typeof window !== 'undefined'
      ? (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : undefined;
  if (!AudioContextCtor) {
    return { stop: () => undefined };
  }
  const context = new AudioContextCtor();
  const source = context.createMediaStreamSource(stream);
  const analyser = context.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser);
  const samples = new Uint8Array(analyser.fftSize);
  let frame = 0;

  const tick = () => {
    analyser.getByteTimeDomainData(samples);
    let sum = 0;
    for (const sample of samples) {
      const centered = (sample - 128) / 128;
      sum += centered * centered;
    }
    const rms = Math.sqrt(sum / samples.length);
    onLevel(Math.min(100, Math.round(rms * 260)));
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);

  return {
    stop: () => {
      cancelAnimationFrame(frame);
      source.disconnect();
      analyser.disconnect();
      void context.close().catch(() => undefined);
    },
  };
}
