import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { cx } from '@/lib/utils';
import {
  VOICE_AUTO_LANGUAGE,
  VOICE_DICTATION_LANGUAGES,
  VOICE_NO_MODELS_COPY,
  VOICE_UNSUPPORTED_COPY,
  dictationLanguageLabel,
  formatVoiceModelSize,
  voiceModelDisplayName,
  type VoiceDeviceTestResult,
  type VoiceModel,
} from '@shared/domain/voice';
import {
  deleteAndRefreshVoiceModel,
  downloadAndSelectVoiceModel,
  hydrateVoiceStore,
  refreshVoiceDevices,
  refreshVoiceMicrophoneStatus,
  refreshVoiceModels,
  setVoiceDictationLanguage,
  setVoiceInputDevice,
  setVoiceModelAlias,
  setVoicePauseMedia,
  setVoiceRecordingMode,
  useVoiceStore,
} from '@/stores/voiceStore';
import {
  microphoneErrorMessage,
  openVoiceMicrophonePreferences,
  requestVoiceMicrophoneAccess,
  testVoiceInputDevice,
} from './voiceService';
import { VoiceShortcutEditor } from './VoiceShortcutEditor';

const MICROPHONE_PERMISSIONS_TITLE = 'Microphone permissions';

interface VoiceSectionHeaderProps {
  title: string;
  description?: string;
  control?: ReactNode;
}

function VoiceSectionHeader({ title, description, control }: VoiceSectionHeaderProps) {
  return (
    <div className="flex flex-col gap-2 @md:flex-row @md:justify-between @md:gap-4">
      <div className="min-w-0 flex-1">
        <h2 className="text-body-ui leading-body-ui font-semibold text-default">{title}</h2>
        {description ? <p className="mt-0.5 text-body-ui text-muted">{description}</p> : null}
      </div>
      {control ? <div className="shrink-0">{control}</div> : null}
    </div>
  );
}

interface VoiceSettingsRowProps {
  title: string;
  description?: ReactNode;
  subSettingId: string;
  controlAlignment?: 'start' | 'center';
  children?: ReactNode;
}

function VoiceSettingsRow({ title, description, subSettingId, controlAlignment = 'center', children }: VoiceSettingsRowProps) {
  return (
    <div
      className={cx(
        'flex flex-col gap-2 @md:flex-row @md:justify-between @md:gap-4',
        controlAlignment === 'start' ? '@md:items-start' : '@md:items-center',
      )}
      data-settings-row="true"
      data-subsetting-id={subSettingId}
    >
      <div className="min-w-0 flex-1">
        <h3 className="text-body-ui text-default">{title}</h3>
        {description ? <p className="text-body-ui text-muted">{description}</p> : null}
      </div>
      {children ? <div className="shrink-0">{children}</div> : null}
    </div>
  );
}

function VoiceInputLevelMeter({ percent }: { percent: number }) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  const bars = Array.from({ length: 18 }, (_, index) => {
    const threshold = ((index + 1) / 18) * 100;
    const color = threshold <= 50 ? 'bg-success-emphasis' : threshold <= 83 ? 'bg-attention-emphasis' : 'bg-danger-emphasis';
    return (
      <span
        key={index}
        className={cx('h-2 w-1 rounded-full transition-colors', value >= threshold ? color : 'bg-neutral-muted')}
      />
    );
  });
  return (
    <div
      role="meter"
      aria-label="Input level"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      className="flex items-center gap-px"
    >
      {bars}
    </div>
  );
}

function languageSuggestions(languages: string[]): Set<string> {
  const suggested = new Set<string>();
  const navigatorLanguages = typeof navigator !== 'undefined' && Array.isArray(navigator.languages) ? navigator.languages : [];
  for (const raw of [...navigatorLanguages, ...languages]) {
    if (typeof raw !== 'string' || !raw) continue;
    const normalized = raw.replaceAll('_', '-').split('.')[0].toLowerCase();
    const exact = VOICE_DICTATION_LANGUAGES.find((language) => language.value.toLowerCase() === normalized);
    if (exact) {
      suggested.add(exact.value);
      continue;
    }
    const prefix = normalized.split('-')[0];
    const partial = VOICE_DICTATION_LANGUAGES.find((language) => language.value.toLowerCase().startsWith(`${prefix}-`));
    if (partial) suggested.add(partial.value);
  }
  return suggested;
}

export interface VoiceSettingsSectionProps {
  onAnnounce?: (message: string) => void;
}

export function VoiceSettingsSection({ onAnnounce }: VoiceSettingsSectionProps) {
  const supported = useVoiceStore((state) => state.supported);
  const hydrated = useVoiceStore((state) => state.hydrated);
  const models = useVoiceStore((state) => state.models);
  const modelsStatus = useVoiceStore((state) => state.modelsStatus);
  const modelsError = useVoiceStore((state) => state.modelsError);
  const activeDownload = useVoiceStore((state) => state.activeDownload);
  const switchingModelId = useVoiceStore((state) => state.switchingModelId);
  const deletingModelId = useVoiceStore((state) => state.deletingModelId);
  const settings = useVoiceStore((state) => state.settings);
  const devices = useVoiceStore((state) => state.devices);
  const devicesStatus = useVoiceStore((state) => state.devicesStatus);
  const devicesError = useVoiceStore((state) => state.devicesError);
  const languages = useVoiceStore((state) => state.languages);
  const recording = useVoiceStore((state) => state.recording);
  const microphoneStatus = useVoiceStore((state) => state.microphoneStatus);
  const settingsError = useVoiceStore((state) => state.settingsError);

  const [testState, setTestState] = useState<'idle' | 'testing' | 'complete' | 'error'>('idle');
  const [testResult, setTestResult] = useState<VoiceDeviceTestResult | null>(null);
  const [testError, setTestError] = useState<string | null>(null);
  const [testingStartedAt, setTestingStartedAt] = useState<number | null>(null);
  const [testElapsed, setTestElapsed] = useState(0);
  const [liveTestPercent, setLiveTestPercent] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [testMessage, setTestMessage] = useState<string | null>(null);
  const [permissionMessage, setPermissionMessage] = useState<string | null>(null);
  const [modelActionError, setModelActionError] = useState<string | null>(null);
  const playbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const testRunId = useRef(0);

  useEffect(() => {
    void hydrateVoiceStore();
    void refreshVoiceDevices();
  }, []);

  useEffect(() => {
    if (testState !== 'testing') return;
    const startedAt = testingStartedAt ?? Date.now();
    const tick = setInterval(() => {
      setTestElapsed(Math.max(0, (Date.now() - startedAt) / 1000));
    }, 100);
    return () => clearInterval(tick);
  }, [testState, testingStartedAt]);

  useEffect(() => {
    return () => {
      if (playbackTimer.current) clearTimeout(playbackTimer.current);
    };
  }, []);

  const modelList = useMemo(() => models.filter((model) => model.alias), [models]);
  const prioritizedModels = useMemo(() => {
    return [...modelList].sort((a, b) => {
      if (a.isDownloaded !== b.isDownloaded) return a.isDownloaded ? -1 : 1;
      return a.displayName.localeCompare(b.displayName);
    });
  }, [modelList]);

  const suggestedLanguages = useMemo(() => languageSuggestions(languages), [languages]);
  const otherLanguages = VOICE_DICTATION_LANGUAGES.filter((language) => !suggestedLanguages.has(language.value));
  const suggestedList = VOICE_DICTATION_LANGUAGES.filter((language) => suggestedLanguages.has(language.value));
  const currentLanguage = settings.dictationLanguage;
  const currentLanguageLabel = dictationLanguageLabel(currentLanguage);

  const currentDevice = devices.find((device) => device.id === settings.inputDevice) ?? devices[0];
  const currentDeviceLabel = currentDevice?.label ?? 'System default';

  const activeModel =
    modelList.find((model) => model.alias === settings.model && model.isDownloaded) ??
    modelList.find((model) => model.alias === settings.model);

  const modelsDisabledReason = deletingModelId
    ? 'A voice model is being deleted.'
    : activeDownload || switchingModelId
      ? 'A voice model is downloading or switching.'
      : recording
        ? 'Stop Voice dictation before changing models.'
        : undefined;

  const selectModel = (model: VoiceModel) => {
    if (modelsDisabledReason) return;
    setModelActionError(null);
    if (model.isDownloaded) {
      setVoiceModelAlias(model.alias);
      return;
    }
    void downloadAndSelectVoiceModel(model.id).then((error) => {
      if (error) setModelActionError(error);
      else onAnnounce?.(`${voiceModelDisplayName(model)} is ready for dictation.`);
    });
  };

  const removeModel = (model: VoiceModel) => {
    if (modelsDisabledReason) return;
    setModelActionError(null);
    void deleteAndRefreshVoiceModel(model.id).then((error) => {
      if (error) setModelActionError(error);
      else onAnnounce?.(`${voiceModelDisplayName(model)} deleted.`);
    });
  };

  const runMicrophoneTest = async () => {
    if (testState === 'testing') {
      setTestMessage('A microphone test is already running.');
      return;
    }
    setTestMessage(null);
    setTestError(null);
    setTestResult(null);
    setLiveTestPercent(0);
    setTestState('testing');
    setTestElapsed(0);
    setTestingStartedAt(Date.now());
    const runId = (testRunId.current += 1);
    try {
      const result = await testVoiceInputDevice(settings.inputDevice, {
        onLevel: (level) => {
          if (testRunId.current === runId) setLiveTestPercent(level.percent);
        },
      });
      if (testRunId.current !== runId) return;
      setTestResult(result);
      setTestState('complete');
    } catch (err) {
      if (testRunId.current !== runId) return;
      setTestError(microphoneErrorMessage(err));
      setTestState('error');
    }
  };

  const requestPermission = async () => {
    setPermissionMessage(null);
    try {
      await requestVoiceMicrophoneAccess();
    } catch (err) {
      setPermissionMessage(microphoneErrorMessage(err));
    }
    await refreshVoiceMicrophoneStatus();
    await refreshVoiceDevices();
  };

  const togglePlayback = () => {
    if (!testResult?.audioDataUrl) return;
    if (playing) {
      if (playbackTimer.current) clearTimeout(playbackTimer.current);
      playbackTimer.current = null;
      setPlaying(false);
      return;
    }
    setPlaying(true);
    const playbackFailed = () => {
      setPlaying(false);
      const message = 'Recording playback unavailable. The recording could not be played.';
      setTestMessage(message);
      onAnnounce?.(message);
    };
    try {
      const audio = new Audio(testResult.audioDataUrl);
      audio.onended = () => setPlaying(false);
      audio.onerror = playbackFailed;
      void audio.play().catch(playbackFailed);
    } catch {
      playbackFailed();
    }
  };

  const openPreferences = async () => {
    setPermissionMessage(null);
    try {
      const result = await openVoiceMicrophonePreferences();
      setPermissionMessage(result.message);
    } catch (err) {
      setPermissionMessage(err instanceof Error ? err.message : String(err));
    }
  };

  if (!hydrated && supported === null) {
    return (
      <section data-section-id="voice-mode-unsupported">
        <h2 data-section-heading="true" className="text-body-ui leading-body-ui font-semibold text-default">
          Voice dictation
        </h2>
        <p className="mt-2 text-body-ui text-muted">Checking model availability...</p>
      </section>
    );
  }

  if (supported === false) {
    return (
      <section data-section-id="voice-mode-unsupported">
        <h2 data-section-heading="true" className="text-body-ui leading-body-ui font-semibold text-default">
          Voice dictation
        </h2>
        <div className="mt-2 rounded-medium bg-muted px-3 py-3 text-body-ui text-muted">{VOICE_UNSUPPORTED_COPY}</div>
      </section>
    );
  }

  const testPercent =
    testState === 'testing'
      ? liveTestPercent
      : testState === 'complete' && testResult
        ? Math.min(100, Math.round(testResult.rms * 400))
        : 0;

  const permissionDescription = (() => {
    switch (microphoneStatus) {
      case 'granted':
        return 'Microphone access is granted for this browser session.';
      case 'denied':
        return 'Microphone access is blocked. Allow microphone access for this site in your browser settings, then try again.';
      case 'prompt':
        return 'This browser will ask for microphone access the first time you record.';
      case 'unavailable':
        return 'This browser does not expose microphone capture (navigator.mediaDevices).';
      default:
        return 'Microphone access is controlled by your browser.';
    }
  })();

  const testDescription = (() => {
    if (testState === 'testing') return 'Listening to your microphone…';
    if (testState === 'error') {
      return `The selected microphone could not be tested.${testError ? ` ${testError}` : ''}`;
    }
    if (testState === 'complete' && testResult) {
      if (testResult.signalDetected) return 'Microphone detected. Your input level looks good.';
      if (testResult.samples === 0) return `No samples received from ${testResult.inputDeviceLabel}. Try another input device.`;
      return 'No microphone signal detected. Check your selected microphone or permissions.';
    }
    return 'Record a short local sample to check whether Voice dictation can hear the selected input.';
  })();

  const playbackUnavailable = testState === 'complete' && testResult && !testResult.audioDataUrl;
  const modelDeleting = (model: VoiceModel) => deletingModelId === model.id;

  return (
    <div className="mt-2 flex flex-col gap-5">
      <section data-section-id="voice-mode-models">
        <div className="flex flex-col gap-2 @md:flex-row @md:justify-between @md:gap-4">
          <div className="min-w-0 flex-1">
            <h2 data-section-heading="true" className="text-body-ui leading-body-ui font-semibold text-default">
              Transcription models
            </h2>
            <p className="mt-0.5 text-body-ui text-muted">
              Choose an English-only or multilingual model for private, on-device transcription.
            </p>
          </div>
        </div>
        {modelsStatus === 'loading' ? (
          <p className="mt-2 text-body-ui text-muted">Checking model availability...</p>
        ) : null}
        {modelsStatus === 'error' ? (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <p className="text-body-small text-danger">{modelsError ?? 'Voice models could not be loaded.'}</p>
            <button
              type="button"
              className="inline-flex items-center rounded-small border border-muted px-2.5 py-1 text-body-small font-medium text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
              onClick={() => void refreshVoiceModels()}
            >
              Retry
            </button>
          </div>
        ) : null}
        {modelsStatus === 'ready' && prioritizedModels.length === 0 ? (
          <p className="mt-2 text-body-ui text-muted">{VOICE_NO_MODELS_COPY}</p>
        ) : null}
        {modelActionError ? (
          <p className="mt-2 text-body-small text-danger" role="alert">
            {modelActionError}
          </p>
        ) : null}
        {prioritizedModels.length > 0 ? (
          <div className="mt-5">
            <div
              role="radiogroup"
              aria-label="Transcription models"
              className="overflow-hidden rounded-medium border border-muted divide-y divide-muted"
            >
              {prioritizedModels.map((model) => {
                const name = voiceModelDisplayName(model);
                const downloading = activeDownload?.modelId === model.id;
                const details = [
                  downloading ? `Downloading ${Math.round(activeDownload?.percent ?? 0)}%` : model.isDownloaded ? 'Installed' : 'Not installed',
                  formatVoiceModelSize(model.fileSizeMb),
                ]
                  .filter(Boolean)
                  .join(' · ');
                const selected = activeModel?.id === model.id;
                const itemDisabled = !!modelsDisabledReason || modelDeleting(model);
                return (
                  <div
                    key={model.id}
                    className="flex flex-col gap-2 px-3 py-2 hover:bg-control-transparent-hover @md:flex-row @md:items-center @md:justify-between @md:gap-4"
                  >
                    <label className="flex min-w-0 flex-1 items-center gap-3">
                      <input
                        type="radio"
                        name="voice-transcription-model"
                        value={model.id}
                        checked={selected}
                        disabled={itemDisabled}
                        onChange={() => selectModel(model)}
                        className="size-4 shrink-0"
                      />
                      <span className="min-w-0 truncate text-body-ui text-default">{name}</span>
                    </label>
                    <div className="flex flex-wrap items-center justify-between gap-3 @md:shrink-0">
                      <span className="text-caption tabular-nums text-muted">{details}</span>
                      {model.isDownloaded ? (
                        <button
                          type="button"
                          aria-label={`Delete ${name}`}
                          data-model-action={model.id}
                          disabled={itemDisabled}
                          className={cx(
                            'inline-flex items-center rounded-small px-2 py-1 text-caption font-medium text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default',
                            recording && 'invisible',
                          )}
                          onClick={() => removeModel(model)}
                        >
                          Delete
                        </button>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Download ${name}`}
                          data-model-action={model.id}
                          disabled={itemDisabled}
                          className="inline-flex items-center rounded-small px-2 py-1 text-caption font-medium text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                          onClick={() => selectModel(model)}
                        >
                          Download
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
        {modelsDisabledReason ? <p className="mt-2 text-body-ui text-muted">{modelsDisabledReason}</p> : null}
      </section>

      <section data-section-id="voice-mode-language">
        <VoiceSectionHeader
          title="Dictation language"
          description="Choose a language or use Auto to detect it. Applies to your next recording."
        />
        <div className="mt-3 flex flex-col gap-2 @md:flex-row @md:items-center @md:justify-end">
          <select
            aria-label={`${currentLanguageLabel}, dictation language`}
            value={currentLanguage}
            onChange={(event) => setVoiceDictationLanguage(event.target.value)}
            className="max-w-full rounded-medium border border-muted bg-default px-2.5 py-1 text-body-ui text-default @md:max-w-64"
          >
            <option value={VOICE_AUTO_LANGUAGE}>Auto</option>
            {suggestedList.length > 0 ? (
              <optgroup label="Suggested">
                {suggestedList.map((language) => (
                  <option key={language.value} value={language.value}>
                    {language.label}
                  </option>
                ))}
              </optgroup>
            ) : null}
            <optgroup label="Other languages">
              {otherLanguages.map((language) => (
                <option key={language.value} value={language.value}>
                  {language.label}
                </option>
              ))}
            </optgroup>
          </select>
        </div>
      </section>

      <section data-section-id="voice-mode-input-device">
        <VoiceSectionHeader
          title="Input device"
          description="Choose which microphone Voice dictation should use when recording."
          control={
            <select
              aria-label={`Input device, ${currentDeviceLabel}`}
              value={currentDevice?.id ?? settings.inputDevice}
              disabled={devicesStatus === 'loading' || devices.length === 0}
              onChange={(event) => setVoiceInputDevice(event.target.value)}
              className="flex max-w-48 items-center gap-1.5 truncate rounded-medium border border-muted bg-default px-2.5 py-1 text-caption font-medium text-default transition-colors hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
            >
              {devices.map((device) => (
                <option key={device.id} value={device.id}>
                  {device.label}
                </option>
              ))}
            </select>
          }
        />
        {devicesStatus === 'loading' ? (
          <p className="mt-2 text-body-small text-muted">Detecting input devices…</p>
        ) : null}
        {devicesStatus === 'error' ? (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <p className="text-body-small text-danger">{devicesError ?? 'Audio input devices could not be loaded.'}</p>
            <button
              type="button"
              className="inline-flex items-center rounded-small border border-muted px-2.5 py-1 text-body-small font-medium text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
              onClick={() => void refreshVoiceDevices()}
            >
              Retry
            </button>
          </div>
        ) : null}
        {devicesStatus === 'ready' && devices.length === 0 ? (
          <p className="mt-2 text-body-small text-muted">No microphones were found in this browser.</p>
        ) : null}
        {devicesStatus === 'ready' && devices.length === 1 ? (
          <p className="mt-2 text-body-small text-muted">Voice dictation will use the system default microphone.</p>
        ) : null}
        {settingsError ? (
          <p className="mt-2 text-body-small text-danger" role="alert">
            {settingsError}
          </p>
        ) : null}
        <div className="mt-2 flex flex-col gap-5">
          <VoiceSettingsRow
            subSettingId="microphone-permissions"
            title={MICROPHONE_PERMISSIONS_TITLE}
            description={
              <>
                <span>{permissionDescription}</span>
                {permissionMessage ? <span className="mt-0.5 block text-muted">{permissionMessage}</span> : null}
              </>
            }
          >
            <div className="flex flex-wrap items-center justify-end gap-2">
              {microphoneStatus !== 'granted' ? (
                <button
                  type="button"
                  className="inline-flex items-center rounded-small border border-muted px-2.5 py-1 text-body-small font-medium text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                  onClick={() => void requestPermission()}
                >
                  Request access
                </button>
              ) : null}
              <button
                type="button"
                aria-label={`Open preferences, ${MICROPHONE_PERMISSIONS_TITLE.toLowerCase()}`}
                className="inline-flex items-center rounded-small border border-muted px-2.5 py-1 text-body-small font-medium text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                onClick={() => void openPreferences()}
              >
                Open preferences
              </button>
            </div>
          </VoiceSettingsRow>

          <VoiceSettingsRow
            subSettingId="test-microphone"
            title="Test microphone"
            description={testDescription}
            controlAlignment="start"
          >
            <div className="flex flex-col items-end gap-2">
              <div className="flex flex-wrap items-center justify-end gap-2">
                <VoiceInputLevelMeter percent={testPercent} />
                <button
                  type="button"
                  disabled={testState === 'testing' || devicesStatus === 'loading'}
                  title={
                    devicesStatus === 'loading'
                      ? 'Input devices are still loading.'
                      : testState === 'testing'
                        ? 'A microphone test is already running.'
                        : undefined
                  }
                  className="inline-flex items-center rounded-small border border-muted px-2.5 py-1 text-body-small font-medium text-default hover:bg-control-transparent-hover disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                  onClick={() => void runMicrophoneTest()}
                >
                  {testState === 'testing'
                    ? `Recording… ${testElapsed.toFixed(1)}s`
                    : testState === 'complete' || testState === 'error'
                      ? 'Test again'
                      : 'Test mic'}
                </button>
                {testState === 'complete' ? (
                  <button
                    type="button"
                    disabled={!testResult?.audioDataUrl}
                    title={playbackUnavailable ? 'Recording playback unavailable' : undefined}
                    className="inline-flex items-center rounded-small border border-muted px-2.5 py-1 text-body-small font-medium text-default hover:bg-control-transparent-hover disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                    onClick={togglePlayback}
                  >
                    {playing ? 'Stop playback' : 'Play recording'}
                  </button>
                ) : null}
              </div>
              {testMessage ? <p className="mt-0.5 text-body-small text-danger">{testMessage}</p> : null}
            </div>
          </VoiceSettingsRow>
        </div>
      </section>

      <section data-section-id="voice-mode-recording-behavior">
        <VoiceSectionHeader
          title="Push to talk"
          description="Hold the shortcut to record. Release to stop and transcribe."
          control={
            <label className="flex items-center gap-2 text-body-ui text-default">
              <input
                type="checkbox"
                checked={settings.recordingMode === 'push_to_talk'}
                onChange={(event) => setVoiceRecordingMode(event.target.checked ? 'push_to_talk' : 'toggle')}
                className="size-4"
              />
              <span>Push to talk</span>
            </label>
          }
        />
      </section>

      <section data-section-id="voice-mode-pause-media">
        <VoiceSectionHeader
          title="Pause media during voice dictation"
          description="Pause playing media while voice dictation records and resume it afterward."
          control={
            <input
              type="checkbox"
              aria-label="Pause media during voice dictation"
              checked={settings.pauseMedia}
              onChange={(event) => setVoicePauseMedia(event.target.checked)}
              className="size-4"
            />
          }
        />
      </section>

      <section data-section-id="voice-mode-shortcut">
        <VoiceSectionHeader
          title="Shortcut"
          description="Keyboard shortcut to activate voice transcription."
          control={<VoiceShortcutEditor onAnnounce={onAnnounce} />}
        />
      </section>
    </div>
  );
}

export default VoiceSettingsSection;
