import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_VOICE_SHORTCUT,
  VOICE_LANGUAGES,
  VOICE_RECORDING_MODES,
  formatVoiceModelSize,
  formatVoiceShortcut,
  voiceShortcutFromKeyEvent,
  type VoiceModel,
} from '@shared/domain/voice';
import { cx } from '@/lib/utils';
import {
  downloadVoiceModel,
  initVoiceStore,
  loadVoiceCatalog,
  refreshVoiceDevices,
  resetVoiceShortcut,
  setVoiceInputDevice,
  setVoiceLanguage,
  setVoiceMode,
  setVoiceModel,
  setVoicePauseMedia,
  setVoiceShortcut,
  setVoiceSoundEnabled,
  useVoiceStore,
} from '@/stores/voiceStore';
import { requestMicrophoneStream, startMicrophoneLevelMeter, type MicrophoneLevelMeter } from './browserSpeech';

export interface VoiceSettingsSectionProps {
  className?: string;
}

type MicTestState = 'idle' | 'starting' | 'running' | 'error';

const SHORTCUT_CAPTURE_HINT =
  'Recording voice dictation shortcut. Press a key combination including at least one modifier, or Escape to cancel.';

function formatLevelStatus(level: number): string {
  return level >= 18 ? 'Microphone detected. Your input level looks good.' : 'Listening to your microphone…';
}

export function VoiceSettingsSection({ className }: VoiceSettingsSectionProps) {
  useEffect(() => {
    initVoiceStore();
  }, []);

  const status = useVoiceStore((s) => s.status);
  const mode = useVoiceStore((s) => s.mode);
  const selectedModel = useVoiceStore((s) => s.selectedModel);
  const models = useVoiceStore((s) => s.models);
  const modelsLoading = useVoiceStore((s) => s.modelsLoading);
  const catalogError = useVoiceStore((s) => s.catalogError);
  const downloadingModel = useVoiceStore((s) => s.downloadingModel);
  const devices = useVoiceStore((s) => s.devices);
  const inputDeviceId = useVoiceStore((s) => s.inputDeviceId);
  const language = useVoiceStore((s) => s.language);
  const pauseMedia = useVoiceStore((s) => s.pauseMediaDuringDictation);
  const soundEnabled = useVoiceStore((s) => s.soundEnabled);
  const shortcut = useVoiceStore((s) => s.shortcut);

  const [downloadPercent, setDownloadPercent] = useState(0);
  const [languageQuery, setLanguageQuery] = useState('');
  const [capturingShortcut, setCapturingShortcut] = useState(false);
  const [shortcutMessage, setShortcutMessage] = useState<string | null>(null);
  const [micTestState, setMicTestState] = useState<MicTestState>('idle');
  const [micLevel, setMicLevel] = useState(0);
  const [micTestError, setMicTestError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const meterRef = useRef<MicrophoneLevelMeter | null>(null);

  const dictationActive = status === 'listening' || status === 'transcribing';
  const shortcutIsDefault = formatVoiceShortcut(shortcut) === formatVoiceShortcut(DEFAULT_VOICE_SHORTCUT);

  useEffect(() => {
    if (!downloadingModel) {
      setDownloadPercent(0);
      return;
    }
    setDownloadPercent(4);
    const timer = setInterval(() => {
      setDownloadPercent((percent) => (percent >= 96 ? 96 : percent + 6));
    }, 80);
    return () => clearInterval(timer);
  }, [downloadingModel]);

  useEffect(() => {
    if (!capturingShortcut) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'Escape') {
        setCapturingShortcut(false);
        setShortcutMessage(null);
        return;
      }
      const candidate = voiceShortcutFromKeyEvent(event);
      if (!candidate) {
        if (!['Meta', 'Control', 'Alt', 'Shift'].includes(event.key)) {
          setShortcutMessage('Use at least one modifier key with the shortcut.');
        }
        return;
      }
      setVoiceShortcut(candidate);
      setShortcutMessage(`Voice dictation shortcut set to ${formatVoiceShortcut(candidate)}.`);
      setCapturingShortcut(false);
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [capturingShortcut]);

  useEffect(() => {
    return () => {
      meterRef.current?.stop();
      meterRef.current = null;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, []);

  const filteredLanguages = useMemo(() => {
    const query = languageQuery.trim().toLowerCase();
    if (!query) return VOICE_LANGUAGES;
    return VOICE_LANGUAGES.filter(
      (option) =>
        option.label.toLowerCase().includes(query) ||
        option.nativeLabel.toLowerCase().includes(query) ||
        option.code.toLowerCase().includes(query),
    );
  }, [languageQuery]);

  const stopMicTest = () => {
    meterRef.current?.stop();
    meterRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setMicLevel(0);
    setMicTestState('idle');
  };

  const runMicTest = async () => {
    if (micTestState === 'starting') return;
    if (micTestState === 'running') {
      stopMicTest();
      return;
    }
    setMicTestState('starting');
    setMicTestError(null);
    setMicLevel(0);
    try {
      const stream = await requestMicrophoneStream(inputDeviceId);
      streamRef.current = stream;
      meterRef.current = startMicrophoneLevelMeter(stream, setMicLevel);
      setMicTestState('running');
      void refreshVoiceDevices();
    } catch (error) {
      stopMicTest();
      setMicTestState('error');
      setMicTestError(error instanceof Error ? error.message : 'The selected microphone could not be tested.');
    }
  };

  const handleDownload = (model: VoiceModel) => {
    if (model.isDownloaded || downloadingModel) return;
    void downloadVoiceModel(model.alias);
  };

  const handleShortcutButton = () => {
    if (capturingShortcut) {
      setCapturingShortcut(false);
      setShortcutMessage(null);
      return;
    }
    setShortcutMessage(null);
    setCapturingShortcut(true);
  };

  return (
    <section className={cx('voice-settings', className)} aria-label="Voice dictation settings">
      <header className="voice-settings-header">
        <h2 className="voice-settings-title">Voice dictation</h2>
        <p className="voice-settings-subtitle">Choose how you speak to Copilot, which model transcribes your speech, and where the audio comes from.</p>
      </header>

      <div className="voice-settings-group">
        <div className="voice-settings-group-title">Recording</div>
        <div className="voice-mode-cards" role="radiogroup" aria-label="Recording mode">
          {VOICE_RECORDING_MODES.map((option) => (
            <label key={option.value} className={cx('voice-mode-card', mode === option.value && 'is-selected')}>
              <input
                type="radio"
                name="voice-recording-mode"
                value={option.value}
                checked={mode === option.value}
                onChange={() => setVoiceMode(option.value)}
              />
              <span className="voice-mode-card-body">
                <span className="voice-mode-card-label">{option.label}</span>
                <span className="voice-mode-card-description muted">{option.description}</span>
              </span>
            </label>
          ))}
        </div>

        <label className="voice-toggle-row">
          <input type="checkbox" checked={pauseMedia} onChange={(event) => setVoicePauseMedia(event.target.checked)} />
          <span>
            <span className="voice-toggle-label">Pause media during voice dictation</span>
            <span className="voice-toggle-description muted">Stops music and videos while the microphone is open.</span>
          </span>
        </label>
        <label className="voice-toggle-row">
          <input type="checkbox" checked={soundEnabled} onChange={(event) => setVoiceSoundEnabled(event.target.checked)} />
          <span>
            <span className="voice-toggle-label">Play sound cues</span>
            <span className="voice-toggle-description muted">Play a short tone when dictation finishes.</span>
          </span>
        </label>
      </div>

      <div className="voice-settings-group">
        <div className="voice-settings-group-header">
          <div>
            <div className="voice-settings-group-title">Speech model</div>
            <p className="voice-settings-group-subtitle muted">Speech models run on this computer. Download a model before selecting it.</p>
          </div>
          <button type="button" className="ui-btn ui-btn--sm" onClick={() => void loadVoiceCatalog()} disabled={modelsLoading}>
            {modelsLoading ? 'Loading…' : 'Refresh catalog'}
          </button>
        </div>

        {catalogError && (
          <div className="ui-banner ui-banner--warning voice-catalog-error" role="alert">
            <div className="voice-catalog-error-body">
              <strong>Speech model catalog unavailable</strong>
              <span>{catalogError}</span>
            </div>
            <button type="button" className="ui-btn ui-btn--sm" onClick={() => void loadVoiceCatalog()}>
              Try again
            </button>
          </div>
        )}

        {dictationActive && <p className="voice-settings-hint muted">Stop Voice dictation before changing models.</p>}
        {downloadingModel && <p className="voice-settings-hint muted">A voice model is downloading or switching.</p>}

        <ul className="voice-model-list">
          {models.map((model) => {
            const sizeLabel = formatVoiceModelSize(model.sizeMb);
            const isDownloading = downloadingModel === model.alias;
            const selected = selectedModel === model.alias;
            return (
              <li key={model.alias} className={cx('voice-model-row', selected && 'is-selected')}>
                <label className="voice-model-choice">
                  <input
                    type="radio"
                    name="voice-speech-model"
                    value={model.alias}
                    checked={selected}
                    disabled={!model.isDownloaded || dictationActive || Boolean(downloadingModel && !isDownloading)}
                    onChange={() => setVoiceModel(model.alias)}
                  />
                  <span className="voice-model-info">
                    <span className="voice-model-name">
                      {model.label}
                      {sizeLabel && <span className="voice-model-size muted"> · {sizeLabel}</span>}
                    </span>
                    <span className="voice-model-description muted">{model.description}</span>
                    {isDownloading && (
                      <span
                        className="voice-model-progress"
                        role="progressbar"
                        aria-valuenow={downloadPercent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        Downloading {downloadPercent}%
                      </span>
                    )}
                  </span>
                </label>
                <div className="voice-model-status">
                  {model.isDownloaded ? (
                    <span className="ui-badge ui-badge--success">Installed</span>
                  ) : (
                    <>
                      <span className="ui-badge">Not installed</span>
                      <button
                        type="button"
                        className="ui-btn ui-btn--sm"
                        disabled={Boolean(downloadingModel)}
                        onClick={() => handleDownload(model)}
                      >
                        {isDownloading ? `Downloading ${downloadPercent}%` : 'Download'}
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="voice-settings-group">
        <div className="voice-settings-group-title">Microphone</div>
        <div className="voice-mic-row">
          <label className="ui-field voice-mic-field">
            <span className="ui-field-label">Input device</span>
            <select
              className="ui-select"
              value={inputDeviceId}
              onChange={(event) => setVoiceInputDevice(event.target.value)}
              disabled={micTestState === 'starting'}
            >
              {devices.map((device) => (
                <option key={device.id} value={device.id}>
                  {device.label}
                </option>
              ))}
            </select>
          </label>
          <div className="voice-mic-actions">
            <button type="button" className="ui-btn" onClick={() => void refreshVoiceDevices()}>
              Refresh devices
            </button>
            <button
              type="button"
              className="ui-btn ui-btn--primary"
              onClick={() => void runMicTest()}
              disabled={micTestState === 'starting'}
            >
              {micTestState === 'starting' ? 'Starting…' : micTestState === 'running' ? 'Stop test' : 'Test mic'}
            </button>
          </div>
        </div>

        {micTestState === 'running' && (
          <div className="voice-mic-test">
            <div className="voice-mic-meter" role="meter" aria-label="Input level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={micLevel}>
              <div className="voice-mic-meter-fill" style={{ width: `${micLevel}%` }} />
            </div>
            <span className="voice-mic-test-status muted">{formatLevelStatus(micLevel)}</span>
          </div>
        )}
        {micTestState === 'error' && (
          <div className="ui-banner ui-banner--danger voice-mic-error" role="alert">
            <span>{micTestError ?? 'The selected microphone could not be tested.'}</span>
          </div>
        )}
      </div>

      <div className="voice-settings-group">
        <div className="voice-settings-group-title">Dictation language</div>
        <div className="voice-language-controls">
          <label className="ui-field voice-language-search">
            <span className="ui-field-label">Search languages</span>
            <input
              className="ui-input"
              type="search"
              placeholder="Search languages..."
              value={languageQuery}
              onChange={(event) => setLanguageQuery(event.target.value)}
            />
          </label>
          <label className="ui-field voice-language-select">
            <span className="ui-field-label">Language</span>
            <select
              className="ui-select"
              value={filteredLanguages.some((option) => option.code === language) ? language : ''}
              onChange={(event) => setVoiceLanguage(event.target.value)}
              disabled={filteredLanguages.length === 0}
            >
              {filteredLanguages.length === 0 && <option value="">No matching languages</option>}
              {filteredLanguages.length > 0 && !filteredLanguages.some((option) => option.code === language) && (
                <option value="" disabled>
                  Select a language
                </option>
              )}
              {filteredLanguages.map((option) => (
                <option key={option.code} value={option.code}>
                  {option.label} — {option.nativeLabel}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="voice-settings-group">
        <div className="voice-settings-group-title">Keyboard shortcut</div>
        <p className="voice-settings-hint muted">
          {capturingShortcut ? SHORTCUT_CAPTURE_HINT : 'Hold this shortcut anywhere in the app while you speak.'}
        </p>
        <div className="voice-shortcut-row">
          <kbd className={cx('voice-shortcut-chord', capturingShortcut && 'is-capturing')} aria-label="Voice dictation shortcut">
            {capturingShortcut ? 'Press keys…' : formatVoiceShortcut(shortcut)}
          </kbd>
          <button type="button" className={cx('ui-btn', capturingShortcut && 'ui-btn--primary')} onClick={handleShortcutButton}>
            {capturingShortcut ? 'Cancel capture' : 'Change shortcut'}
          </button>
          <button type="button" className="ui-btn ui-btn--ghost" onClick={resetVoiceShortcut} disabled={shortcutIsDefault}>
            Reset shortcut to default
          </button>
        </div>
        {shortcutMessage && (
          <p className="voice-shortcut-message" aria-live="polite">
            {shortcutMessage}
          </p>
        )}
      </div>
    </section>
  );
}

export default VoiceSettingsSection;
