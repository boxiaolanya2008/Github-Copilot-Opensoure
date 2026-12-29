import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import {
  VOICE_LANGUAGES,
  VOICE_MODELS,
  VOICE_RECORDING_MODES,
  VOICE_STATUS_LABELS,
  resolveSelectedVoiceModel,
  type VoiceSessionStatus,
} from '@shared/domain/voice';
import { cx, timeAgo } from '@/lib/utils';
import {
  dismissVoiceError,
  initVoiceStore,
  setVoiceLanguage,
  setVoiceMode,
  setVoiceModel,
  startVoiceListening,
  stopVoiceListening,
  useVoiceStore,
} from '@/stores/voiceStore';

export interface VoiceControlPanelProps {
  compact?: boolean;
  className?: string;
  onUseTranscript?: (text: string) => void;
}

const STATE_MACHINE_STEPS: VoiceSessionStatus[] = ['idle', 'listening', 'transcribing', 'result'];

const STATE_STEP_LABELS: Record<VoiceSessionStatus, string> = {
  idle: 'Idle',
  listening: 'Listening',
  transcribing: 'Transcribing',
  result: 'Result',
  error: 'Error',
};

const MIC_GLYPH: Record<VoiceSessionStatus, string> = {
  idle: '●',
  listening: '■',
  transcribing: '…',
  result: '●',
  error: '●',
};

export function VoiceControlPanel({ compact = false, className, onUseTranscript }: VoiceControlPanelProps) {
  useEffect(() => {
    initVoiceStore();
  }, []);

  const status = useVoiceStore((s) => s.status);
  const mode = useVoiceStore((s) => s.mode);
  const selectedModel = useVoiceStore((s) => s.selectedModel);
  const language = useVoiceStore((s) => s.language);
  const models = useVoiceStore((s) => s.models);
  const partialText = useVoiceStore((s) => s.partialText);
  const result = useVoiceStore((s) => s.result);
  const error = useVoiceStore((s) => s.error);
  const history = useVoiceStore((s) => s.history);
  const browserSpeechSupported = useVoiceStore((s) => s.browserSpeechSupported);

  const [holding, setHolding] = useState(false);
  const [copied, setCopied] = useState(false);
  const holdingRef = useRef(false);

  const activeModel = resolveSelectedVoiceModel(models, selectedModel);
  const stepIndex = STATE_MACHINE_STEPS.indexOf(status === 'error' ? 'idle' : status);
  const isBusy = status === 'transcribing';
  const isRecording = status === 'listening';

  const start = () => {
    if (isBusy || isRecording) return;
    void startVoiceListening();
  };

  const stop = () => {
    if (!isRecording) return;
    stopVoiceListening();
  };

  const handlePointerDown = () => {
    if (mode !== 'push_to_talk') return;
    holdingRef.current = true;
    setHolding(true);
    start();
  };

  const handlePointerUp = () => {
    if (mode !== 'push_to_talk' || !holdingRef.current) return;
    holdingRef.current = false;
    setHolding(false);
    stop();
  };

  const handleClick = () => {
    if (mode !== 'toggle') return;
    if (isRecording) stop();
    else start();
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (mode !== 'push_to_talk') return;
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    if (event.repeat) return;
    holdingRef.current = true;
    setHolding(true);
    start();
  };

  const handleKeyUp = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (mode !== 'push_to_talk') return;
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    handlePointerUp();
  };

  const copyResult = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  const downloadedModels = models.length > 0 ? models : VOICE_MODELS;
  const recentHistory = history.slice(0, compact ? 2 : 5);

  return (
    <section className={cx('voice-panel', compact && 'voice-panel--compact', className)} aria-label="Voice dictation">
      <header className="voice-panel-header">
        <div className="voice-panel-heading">
          <h3 className="voice-panel-title">Voice dictation</h3>
          <p className="voice-panel-subtitle">
            {activeModel ? `${activeModel.label} · ${browserSpeechSupported ? 'Browser speech recognition' : 'Simulated transcription'}` : 'No speech model selected'}
          </p>
        </div>
        <span className={cx('ui-badge', 'voice-status-badge', `voice-status-badge--${status}`)} role="status">
          {VOICE_STATUS_LABELS[status]}
        </span>
      </header>

      <ol className="voice-steps" aria-label="Voice state machine">
        {STATE_MACHINE_STEPS.map((step, index) => (
          <li
            key={step}
            className={cx('voice-step', index === stepIndex && 'is-active', index < stepIndex && 'is-done')}
            aria-current={index === stepIndex ? 'step' : undefined}
          >
            <span className="voice-step-dot" aria-hidden="true" />
            <span>{STATE_STEP_LABELS[step]}</span>
          </li>
        ))}
      </ol>

      <div className="voice-controls">
        <button
          type="button"
          className={cx('voice-mic-button', isRecording && 'is-recording', holding && 'is-held')}
          aria-label={isRecording ? 'Stop dictation' : isBusy ? 'Transcribing' : 'Start dictation'}
          aria-pressed={isRecording}
          disabled={isBusy}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onClick={handleClick}
          onKeyDown={handleKeyDown}
          onKeyUp={handleKeyUp}
        >
          <span className="voice-mic-glyph" aria-hidden="true">
            {MIC_GLYPH[status]}
          </span>
          <span className="voice-mic-label">
            {isRecording ? (mode === 'push_to_talk' ? 'Release to transcribe' : 'Stop') : isBusy ? 'Transcribing…' : status === 'result' ? 'Dictate again' : 'Hold to talk'}
          </span>
        </button>

        <div className="voice-mode-switch" role="group" aria-label="Recording mode">
          {VOICE_RECORDING_MODES.map((option) => (
            <button
              key={option.value}
              type="button"
              className={cx('voice-mode-option', mode === option.value && 'is-active')}
              aria-pressed={mode === option.value}
              title={option.description}
              onClick={() => setVoiceMode(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {!compact && (
        <div className="voice-selectors">
          <label className="ui-field voice-selector">
            <span className="ui-field-label">Speech model</span>
            <select
              className="ui-select"
              value={selectedModel}
              onChange={(event) => setVoiceModel(event.target.value)}
            >
              {downloadedModels.map((model) => (
                <option key={model.alias} value={model.alias} disabled={!model.isDownloaded}>
                  {model.label}
                  {model.isDownloaded ? '' : ' (Not installed)'}
                </option>
              ))}
            </select>
          </label>
          <label className="ui-field voice-selector">
            <span className="ui-field-label">Dictation language</span>
            <select className="ui-select" value={language} onChange={(event) => setVoiceLanguage(event.target.value)}>
              {VOICE_LANGUAGES.map((option) => (
                <option key={option.code} value={option.code}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      <div className="voice-output" aria-live="polite">
        {status === 'idle' && (
          <p className="voice-output-hint">
            {mode === 'push_to_talk' ? 'Hold the microphone button while you speak.' : 'Press the microphone button to start listening.'}
          </p>
        )}
        {status === 'listening' && (
          <div className="voice-listening">
            <span className="voice-listening-pulse" aria-hidden="true" />
            <p className="voice-output-text">{partialText || 'Listening…'}</p>
          </div>
        )}
        {status === 'transcribing' && (
          <div className="voice-transcribing">
            <span className="ui-spinner" aria-hidden="true" />
            <p className="voice-output-text">{partialText || 'Transcribing your speech…'}</p>
          </div>
        )}
        {status === 'result' && result && (
          <div className="voice-result">
            <p className="voice-output-text" data-selectable="true">
              {result.text}
            </p>
            <div className="voice-result-meta">
              <span className="ui-badge ui-badge--success">{Math.round(result.confidence * 100)}% confidence</span>
              <span className="muted">{result.modelAlias}</span>
              <span className="muted">{result.durationMs} ms</span>
              <span className="muted">{result.source === 'browser' ? 'Browser speech' : 'Simulated'}</span>
            </div>
            <div className="voice-result-actions">
              <button type="button" className="ui-btn ui-btn--sm" onClick={() => void copyResult()}>
                {copied ? 'Copied' : 'Copy text'}
              </button>
              {onUseTranscript && (
                <button type="button" className="ui-btn ui-btn--sm ui-btn--primary" onClick={() => onUseTranscript(result.text)}>
                  Use transcript
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="ui-banner ui-banner--danger voice-error" role="alert">
          <span>{error}</span>
          <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={dismissVoiceError}>
            Dismiss
          </button>
        </div>
      )}

      {!compact && recentHistory.length > 0 && (
        <div className="voice-history">
          <div className="voice-history-title">Recent dictations</div>
          <ul className="voice-history-list">
            {recentHistory.map((entry) => (
              <li key={entry.id} className="voice-history-item">
                <span className="voice-history-text">{entry.text}</span>
                <span className="voice-history-meta muted">
                  {Math.round(entry.confidence * 100)}% · {timeAgo(entry.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export default VoiceControlPanel;
