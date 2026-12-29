import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { cx } from '@/lib/utils';
import { VOICE_UNSUPPORTED_COPY, type VoiceShortcut } from '@shared/domain/voice';
import {
  clearVoiceControlLine,
  hydrateVoiceStore,
  setVoiceControlLine,
  useVoiceStore,
  voiceStore,
} from '@/stores/voiceStore';
import {
  appendVoiceControlTrace,
  createSpeechRecognizer,
  createVoiceAudioLevelMonitor,
  isSpeechRecognitionSupported,
  startVoiceTranscriptionSession,
  stopVoiceTranscriptionSession,
  transcribeVoiceText,
  type VoiceAudioLevelMonitor,
  type VoiceSpeechRecognizer,
} from './voiceService';

const LISTEN_TIMEOUT_MS = 20000;
const CLOSING_TIMEOUT_MS = 20000;
const RESULT_VISIBLE_MS = 3500;
const TAP_THRESHOLD_MS = 300;

const RISKY_VERBS = new Set([
  'delete',
  'remove',
  'merge',
  'close',
  'send',
  'discard',
  'reset',
  'stop',
  'archive',
  'leave',
  'uninstall',
  'sign out',
  'allow',
  'deny',
]);

const INTERACTIVE_SELECTOR =
  'button, a[href], [role="button"], [role="menuitem"], [role="tab"], summary, input[type="checkbox"], input[type="radio"], select';

interface PendingConfirm {
  element: Element;
  label: string;
}

function matchesShortcut(event: KeyboardEvent, shortcut: VoiceShortcut): boolean {
  const tokens = shortcut.keys.split('+').filter(Boolean);
  if (tokens.length === 0) return false;
  const code = tokens[tokens.length - 1];
  const modifiers = new Set(tokens.slice(0, -1));
  const wantCtrl = modifiers.has('ctrl') || modifiers.has('control');
  const wantAlt = modifiers.has('alt');
  const wantMeta = modifiers.has('meta');
  const wantShift = modifiers.has('shift');
  if (event.ctrlKey !== wantCtrl) return false;
  if (event.altKey !== wantAlt) return false;
  if (event.metaKey !== wantMeta) return false;
  if (event.shiftKey !== wantShift) return false;
  if (shortcut.useKeyCode) return event.code === code;
  return event.key.toLowerCase() === code.toLowerCase();
}

function isVisibleElement(element: Element): boolean {
  if (!element.isConnected) return false;
  if (element.closest('[inert]') || element.closest('[hidden]')) return false;
  const rect = element.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;
  return getComputedStyle(element).visibility !== 'hidden';
}

function accessibleName(element: Element): string {
  const aria = element.getAttribute('aria-label');
  if (aria && aria.trim()) return aria.trim();
  const title = element.getAttribute('title');
  if (title && title.trim()) return title.trim();
  const text = element.textContent ?? '';
  return text.replace(/\s+/gu, ' ').trim();
}

interface Candidate {
  element: Element;
  label: string;
}

function findTarget(spoken: string): Candidate | null {
  const target = spoken.replace(/\s+/gu, ' ').trim();
  if (!target) return null;
  const root = document.querySelector('[data-voice-control-root]');
  const elements = [...document.querySelectorAll(INTERACTIVE_SELECTOR)].filter(
    (element) => !root || !root.contains(element),
  );
  const candidates: Candidate[] = [];
  for (const element of elements) {
    if (!isVisibleElement(element)) continue;
    const label = accessibleName(element);
    if (!label) continue;
    candidates.push({ element, label });
  }
  const lowerTarget = target.toLowerCase();
  const exact = candidates.filter((candidate) => candidate.label.toLowerCase() === lowerTarget);
  if (exact.length > 0) return exact[0];
  const starts = candidates.filter((candidate) => candidate.label.toLowerCase().startsWith(lowerTarget));
  if (starts.length > 0) return starts[0];
  const partial = candidates.filter((candidate) => {
    const label = candidate.label.toLowerCase();
    return label.includes(lowerTarget) || lowerTarget.includes(label);
  });
  if (partial.length > 0) return partial[0];
  return null;
}

function isRiskySpoken(spoken: string): boolean {
  const first = spoken.trim().toLowerCase().split(/\s+/u)[0] ?? '';
  return RISKY_VERBS.has(first);
}

function stripCommandVerb(spoken: string): string {
  return spoken
    .replace(/^(?:please\s+)?(?:click|press|tap|open|select|choose|hit|push)\s+/iu, '')
    .replace(/\s+(?:button|link|menu|tab|checkbox)$/iu, '')
    .trim();
}

function ControlDots({ active, level }: { active: boolean; level: number }) {
  const heights = active ? [level, Math.max(level, 0.55), level * 0.8] : [0.35, 0.35, 0.35];
  return (
    <span className="_dots_17rp4_118" data-silent={active ? undefined : ''}>
      {heights.map((value, index) => {
        const height = Math.max(3, Math.min(10, 3 + value * 7));
        return (
          <span
            key={index}
            className="_dot_17rp4_118"
            style={{ clipPath: `inset(${((10 - height) / 2).toFixed(2)}px 0 round 1.5px)` }}
          />
        );
      })}
    </span>
  );
}

export interface VoiceControlPanelProps {
  className?: string;
}

export function VoiceControlPanel({ className }: VoiceControlPanelProps) {
  const controlLine = useVoiceStore((state) => state.controlLine);
  const controlVisible = useVoiceStore((state) => state.controlVisible);
  const inputLevel = useVoiceStore((state) => state.inputLevel);
  const settings = useVoiceStore((state) => state.settings);

  const [listening, setListening] = useState(false);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const listeningRef = useRef(false);
  const latchedRef = useRef(false);
  const heldRef = useRef(false);
  const pressedAtRef = useRef<number | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const sessionStartedAtRef = useRef<number | null>(null);
  const recognizerRef = useRef<VoiceSpeechRecognizer | null>(null);
  const levelMonitorRef = useRef<VoiceAudioLevelMonitor | null>(null);
  const pendingConfirmRef = useRef<PendingConfirm | null>(null);
  const lastFinalTextRef = useRef('');
  const handledRef = useRef(false);
  const timersRef = useRef<{
    listen: ReturnType<typeof setTimeout> | null;
    closing: ReturnType<typeof setTimeout> | null;
    hide: ReturnType<typeof setTimeout> | null;
  }>({ listen: null, closing: null, hide: null });

  const clearTimer = (key: 'listen' | 'closing' | 'hide') => {
    const timer = timersRef.current[key];
    if (timer) clearTimeout(timer);
    timersRef.current[key] = null;
  };

  const scheduleHide = () => {
    clearTimer('hide');
    timersRef.current.hide = setTimeout(() => {
      timersRef.current.hide = null;
      if (!listeningRef.current && !pendingConfirmRef.current) clearVoiceControlLine();
    }, RESULT_VISIBLE_MS);
  };

  const stopTransport = () => {
    clearTimer('listen');
    clearTimer('closing');
    recognizerRef.current?.abort();
    recognizerRef.current = null;
    levelMonitorRef.current?.stop();
    levelMonitorRef.current = null;
    voiceStore.setState({ inputLevel: { rms: 0, peak: 0 } });
    const sessionId = sessionIdRef.current;
    sessionIdRef.current = null;
    if (sessionId) void stopVoiceTranscriptionSession(sessionId).catch(() => undefined);
  };

  const finishWithLine = (
    line: { kind: Parameters<typeof setVoiceControlLine>[0]['kind']; message: string; announce: boolean },
    trace?: { transcript: string; endedBy: string; waitMs: number },
  ) => {
    clearTimer('hide');
    listeningRef.current = false;
    setListening(false);
    latchedRef.current = false;
    pendingConfirmRef.current = null;
    stopTransport();
    setVoiceControlLine(line, { visible: true });
    scheduleHide();
    if (trace) {
      const startedAtMs = sessionStartedAtRef.current ?? Date.now();
      sessionStartedAtRef.current = null;
      void appendVoiceControlTrace({
        id: `voice-trace-${Date.now()}`,
        version: 5,
        transcript: trace.transcript,
        mode: settingsRef.current.recordingMode,
        endedBy: trace.endedBy,
        startedAt: startedAtMs,
        durationMs: Math.max(0, Date.now() - startedAtMs),
        waitMs: trace.waitMs,
      });
    }
  };

  const runTarget = (spoken: string) => {
    const target = findTarget(spoken) ?? findTarget(stripCommandVerb(spoken));
    const label = target?.label ?? spoken;
    if (!target) {
      finishWithLine({ kind: 'no-match', message: 'No match. Hold the key and try again.', announce: true }, {
        transcript: spoken,
        endedBy: 'dropped',
        waitMs: 0,
      });
      return;
    }
    if (isRiskySpoken(spoken)) {
      pendingConfirmRef.current = { element: target.element, label: target.label };
      setVoiceControlLine({ kind: 'confirm', message: `Waiting for a yes on ${target.label}`, announce: true }, { visible: true });
      return;
    }
    const element = target.element as HTMLElement;
    element.click();
    finishWithLine({ kind: 'pressed', message: `Pressed ${label}`, announce: true }, {
      transcript: spoken,
      endedBy: 'released',
      waitMs: 0,
    });
  };

  const recordTranscript = (text: string) => {
    const sessionId = sessionIdRef.current;
    const durationMs = sessionStartedAtRef.current ? Date.now() - sessionStartedAtRef.current : 0;
    void transcribeVoiceText({ sessionId, text, durationMs }).catch(() => undefined);
  };

  const handleTranscript = async (rawText: string) => {
    const text = rawText.replace(/\s+/gu, ' ').trim();
    if (!text) return;
    recordTranscript(text);
    const normalized = text.toLowerCase();
    const pending = pendingConfirmRef.current;
    if (pending) {
      if (/^(?:yes|confirm|do it|allow|ok|okay)\b/iu.test(normalized)) {
        pendingConfirmRef.current = null;
        const element = pending.element as HTMLElement;
        const connected = element.isConnected;
        if (connected) element.click();
        finishWithLine({ kind: 'pressed', message: `Pressed ${pending.label}`, announce: true }, {
          transcript: text,
          endedBy: 'released',
          waitMs: 0,
        });
      } else {
        finishWithLine({ kind: 'dropped', message: 'Stopped listening', announce: true }, {
          transcript: text,
          endedBy: 'dropped',
          waitMs: 0,
        });
      }
      return;
    }
    if (/^(?:stop|cancel|never mind|stop listening)[.!]?$/iu.test(text)) {
      finishWithLine({ kind: 'stopped', message: 'Stopped listening', announce: true }, {
        transcript: text,
        endedBy: 'stopped',
        waitMs: 0,
      });
      return;
    }
    if (/^(?:yes|no)\b/iu.test(normalized)) {
      finishWithLine({ kind: 'no-match', message: 'No match. Hold the key and try again.', announce: true }, {
        transcript: text,
        endedBy: 'dropped',
        waitMs: 0,
      });
      return;
    }
    runTarget(text);
  };

  const handleTranscriptRef = useRef(handleTranscript);
  handleTranscriptRef.current = handleTranscript;

  const beginListening = async () => {
    if (listeningRef.current) return;
    const current = settingsRef.current;
    clearTimer('hide');
    listeningRef.current = true;
    latchedRef.current = false;
    lastFinalTextRef.current = '';
    handledRef.current = false;
    pendingConfirmRef.current = null;
    setListening(true);
    sessionStartedAtRef.current = Date.now();
    setVoiceControlLine({ kind: 'listening', message: 'Listening for commands', announce: false }, { visible: true });

    if (!isSpeechRecognitionSupported()) {
      finishWithLine({ kind: 'refused', message: VOICE_UNSUPPORTED_COPY, announce: true }, {
        transcript: '',
        endedBy: 'refused',
        waitMs: 0,
      });
      return;
    }

    try {
      const session = await startVoiceTranscriptionSession({
        modelAlias: current.model ?? undefined,
        language: current.dictationLanguage,
        inputDeviceId: current.inputDevice,
        owner: 'control',
      });
      if (!listeningRef.current) {
        void stopVoiceTranscriptionSession(session.sessionId).catch(() => undefined);
        return;
      }
      sessionIdRef.current = session.sessionId;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Voice control needs the desktop app window.';
      finishWithLine({ kind: 'refused', message, announce: true }, {
        transcript: '',
        endedBy: 'refused',
        waitMs: 0,
      });
      return;
    }

    try {
      const monitor = await createVoiceAudioLevelMonitor(current.inputDevice, (rms, peak) => {
        if (!listeningRef.current) return;
        voiceStore.setState({ inputLevel: { rms, peak } });
      });
      if (!listeningRef.current) {
        monitor?.stop();
        return;
      }
      levelMonitorRef.current = monitor;
    } catch {
      levelMonitorRef.current = null;
    }

    const recognizer = createSpeechRecognizer(current.dictationLanguage);
    recognizerRef.current = recognizer;
    if (recognizer) {
      recognizer.onPartial = (text) => {
        if (!listeningRef.current || !text.trim()) return;
        setVoiceControlLine({ kind: 'listening', message: text.trim(), announce: false }, { visible: true });
      };
      recognizer.onFinal = (text) => {
        if (!listeningRef.current || handledRef.current) return;
        lastFinalTextRef.current = text;
        handledRef.current = true;
        void handleTranscriptRef.current(text);
      };
      recognizer.onError = (message) => {
        if (!listeningRef.current) return;
        finishWithLine({ kind: 'refused', message, announce: true }, {
          transcript: lastFinalTextRef.current,
          endedBy: 'refused',
          waitMs: 0,
        });
      };
      recognizer.start();
    }

    clearTimer('listen');
    timersRef.current.listen = setTimeout(() => {
      timersRef.current.listen = null;
      if (!listeningRef.current || pendingConfirmRef.current) return;
      setVoiceControlLine(
        {
          kind: 'closing-soon',
          message: `Stops listening in ${LISTEN_TIMEOUT_MS / 1000} seconds. Say a command to keep it open.`,
          announce: true,
        },
        { visible: true },
      );
      clearTimer('closing');
      timersRef.current.closing = setTimeout(() => {
        timersRef.current.closing = null;
        if (!listeningRef.current || pendingConfirmRef.current) return;
        finishWithLine({ kind: 'stopped', message: 'Stopped listening', announce: true }, {
          transcript: lastFinalTextRef.current,
          endedBy: 'timed-out',
          waitMs: 0,
        });
      }, CLOSING_TIMEOUT_MS);
    }, LISTEN_TIMEOUT_MS);
  };

  const beginListeningRef = useRef(beginListening);
  beginListeningRef.current = beginListening;

  const releaseAfterSpeech = () => {
    const finalText = lastFinalTextRef.current.trim();
    if (finalText && !handledRef.current) {
      handledRef.current = true;
      void handleTranscriptRef.current(finalText);
      return;
    }
    if (handledRef.current) return;
    if (!listeningRef.current) return;
    finishWithLine({ kind: 'stopped', message: 'Stopped listening', announce: true }, {
      transcript: '',
      endedBy: 'released',
      waitMs: 0,
    });
  };

  const releaseAfterSpeechRef = useRef(releaseAfterSpeech);
  releaseAfterSpeechRef.current = releaseAfterSpeech;

  const stopListening = () => {
    finishWithLine({ kind: 'stopped', message: 'Stopped listening', announce: true }, {
      transcript: lastFinalTextRef.current,
      endedBy: 'stop',
      waitMs: 0,
    });
  };
  const stopListeningRef = useRef(stopListening);
  stopListeningRef.current = stopListening;

  useEffect(() => {
    void hydrateVoiceStore();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.isComposing) return;
      if (voiceStore.getState().isCapturingShortcut) return;
      if (!matchesShortcut(event, settingsRef.current.shortcut)) return;
      event.preventDefault();
      event.stopPropagation();
      if (listeningRef.current) {
        if (latchedRef.current) {
          stopListeningRef.current();
          return;
        }
        if (heldRef.current) return;
        stopListeningRef.current();
        return;
      }
      heldRef.current = true;
      pressedAtRef.current = performance.now();
      void beginListeningRef.current();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (!heldRef.current) return;
      if (!matchesShortcut(event, settingsRef.current.shortcut)) return;
      heldRef.current = false;
      const startedAt = pressedAtRef.current;
      pressedAtRef.current = null;
      if (!listeningRef.current || latchedRef.current) return;
      if (startedAt !== null && performance.now() - startedAt < TAP_THRESHOLD_MS) {
        latchedRef.current = true;
        return;
      }
      releaseAfterSpeechRef.current();
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      clearTimer('listen');
      clearTimer('closing');
      clearTimer('hide');
      recognizerRef.current?.abort();
      recognizerRef.current = null;
      levelMonitorRef.current?.stop();
      levelMonitorRef.current = null;
      const sessionId = sessionIdRef.current;
      sessionIdRef.current = null;
      if (sessionId) void stopVoiceTranscriptionSession(sessionId).catch(() => undefined);
    };
  }, []);

  const phase = !controlVisible
    ? undefined
    : controlLine.kind === 'thinking'
      ? 'thinking'
      : controlLine.kind === 'closing-soon'
        ? 'closing'
        : controlLine.kind === 'listening' || controlLine.kind === 'session'
          ? 'listening'
          : 'result';
  const glow = !controlVisible
    ? 'off'
    : controlLine.kind === 'thinking'
      ? 'thinking'
      : controlLine.kind === 'closing-soon'
        ? 'closing'
        : controlLine.kind === 'listening' || controlLine.kind === 'session'
          ? 'listening'
          : 'off';
  const level = Math.min(1, Math.max(0, inputLevel.rms * 6));
  const rootStyle = {
    '--voice-closing-ms': `${CLOSING_TIMEOUT_MS}ms`,
    transform: 'translate(50vw, calc(100vh - 24px))',
  } as CSSProperties;

  return (
    <>
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {controlVisible && controlLine.message ? controlLine.message : ''}
      </div>
      <div
        data-voice-control-root=""
        aria-hidden="true"
        className={cx('pointer-events-none fixed top-0 left-0 z-landmark-ring', className)}
        style={rootStyle}
      >
        <div
          data-voice-pill=""
          data-shown={controlVisible ? '' : undefined}
          data-phase={phase}
          className={cx('_glass_17rp4_12', '_pill_17rp4_65')}
        >
          <div
            data-dots={phase === 'result' ? undefined : ''}
            className="_pillContent_17rp4_98"
            style={{ maxWidth: 460 }}
          >
            {phase === 'listening' || phase === 'thinking' ? <ControlDots active={listening} level={level} /> : null}
            {controlVisible && controlLine.message ? (
              <span
                data-voice-words=""
                className={cx(
                  'text-body-ui leading-body-ui font-medium break-words',
                  controlLine.kind === 'no-match' ||
                  controlLine.kind === 'dropped' ||
                  controlLine.kind === 'stopped' ||
                  controlLine.kind === 'refused'
                    ? 'text-muted'
                    : 'text-default',
                  controlLine.kind === 'thinking' && '_shimmer_17rp4_156',
                )}
              >
                {controlLine.message}
              </span>
            ) : null}
          </div>
          <div className="_glow_17rp4_169" data-mode={glow} />
        </div>
      </div>
    </>
  );
}

export default VoiceControlPanel;
