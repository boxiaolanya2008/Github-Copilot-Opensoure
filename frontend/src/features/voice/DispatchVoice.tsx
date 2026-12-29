import { useEffect, useId, useRef, useState } from 'react';
import { VOICE_UNSUPPORTED_COPY } from '@shared/domain/voice';
import { useAnnounce } from '@/features/notifications/ariaLive';
import {
  claimDispatchVoiceMicrophone,
  createDispatchVoiceSession,
  createSpeechRecognizer,
  isSpeechRecognitionSupported,
  releaseDispatchVoiceMicrophone,
  transcribeVoiceText,
  type VoiceSpeechRecognizer,
} from './voiceService';

export interface DispatchVoiceProvider {
  id: string;
  name: string;
}

export interface DispatchVoiceProps {
  coordinatorId: string;
  providers?: DispatchVoiceProvider[];
  onAnnounce?: (message: string) => void;
}

type DispatchVoiceStatus = 'Connecting' | 'Listening' | 'Processing' | 'Speaking' | null;

const MAX_MODEL_ID_BYTES = 128;

export function DispatchVoice({ coordinatorId, providers = [], onAnnounce }: DispatchVoiceProps) {
  const [selectedProviderId, setSelectedProviderId] = useState<string | null>(providers[0]?.id ?? null);
  const [modelId, setModelId] = useState('');
  const [status, setStatus] = useState<DispatchVoiceStatus>(null);
  const [error, setError] = useState('');
  const [input, setInput] = useState('');
  const [output] = useState('');
  const [blocked, setBlocked] = useState(false);

  const descriptionId = useId();
  const providerLabelId = useId();
  const modelLabelId = useId();
  const hintId = useId();
  const modelErrorId = useId();

  const statusRef = useRef<DispatchVoiceStatus>(null);
  const activeRun = useRef(0);
  const recognizerRef = useRef<VoiceSpeechRecognizer | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const audioRef = useRef<HTMLButtonElement>(null);
  const leaseIdRef = useRef<string | null>(null);

  statusRef.current = status;
  void coordinatorId;

  const provider = providers.find((candidate) => candidate.id === selectedProviderId)?.id ?? null;
  const trimmedModel = modelId.trim();
  const modelInvalid =
    providers.length > 0 && new TextEncoder().encode(trimmedModel).length > MAX_MODEL_ID_BYTES
      ? `Use a GPT Live model ID of ${MAX_MODEL_ID_BYTES} bytes or fewer.`
      : null;
  const canConnect = Boolean(trimmedModel && provider && !modelInvalid);
  const isActive = status !== null;
  const disabledReason = !isActive && !canConnect
    ? modelInvalid ?? 'Choose an OpenAI provider and enter a GPT Live model ID.'
    : false;
  const disabled = Boolean(disabledReason);
  const describedBy = modelInvalid ? modelErrorId : disabledReason ? hintId : descriptionId;

  useAnnounce(
    status ? (status === 'Connecting' ? 'Connecting to Dispatch voice.' : 'Dispatch voice connected.') : null,
    {
      enabled: true,
      onceKey: status ?? undefined,
    },
  );
  useAnnounce(error || null, { assertive: true });
  useAnnounce(modelInvalid, { assertive: true });
  useAnnounce(blocked ? 'Playback is blocked. Use Enable audio to hear Dispatch.' : null);

  useEffect(() => {
    if (selectedProviderId && !providers.some((item) => item.id === selectedProviderId)) {
      setSelectedProviderId(providers[0]?.id ?? null);
    }
  }, [providers, selectedProviderId]);

  const stopVoice = (resumeTrigger = true) => {
    activeRun.current += 1;
    recognizerRef.current?.abort();
    recognizerRef.current = null;
    const leaseId = leaseIdRef.current;
    leaseIdRef.current = null;
    if (leaseId) void releaseDispatchVoiceMicrophone(leaseId).catch(() => undefined);
    const wasActive = statusRef.current !== null;
    setStatus(null);
    setBlocked(false);
    if (resumeTrigger && wasActive) triggerRef.current?.focus();
  };

  useEffect(() => {
    return () => {
      stopVoice(false);
    };
  }, []);

  const startVoice = async (selectedProvider: string, model: string) => {
    if (!isSpeechRecognitionSupported()) {
      setError(VOICE_UNSUPPORTED_COPY);
      return;
    }
    const run = (activeRun.current += 1);
    setError('');
    setInput('');
    setStatus('Connecting');
    try {
      const lease = await claimDispatchVoiceMicrophone();
      if (run !== activeRun.current) return;
      leaseIdRef.current = lease.leaseId;
      await createDispatchVoiceSession(selectedProvider, model);
      if (run !== activeRun.current) return;
      const recognizer = createSpeechRecognizer('auto');
      if (!recognizer) {
        setError(VOICE_UNSUPPORTED_COPY);
        stopVoice();
        return;
      }
      recognizerRef.current = recognizer;
      const startedAt = Date.now();
      recognizer.onPartial = (text) => {
        if (run === activeRun.current) setInput(text);
      };
      recognizer.onFinal = (text) => {
        if (run !== activeRun.current) return;
        setInput(text);
        void transcribeVoiceText({ sessionId: null, text, durationMs: Date.now() - startedAt }).catch(() => undefined);
        stopVoice();
      };
      recognizer.onError = (message) => {
        if (run !== activeRun.current) return;
        if (message) setError(message);
        stopVoice();
      };
      recognizer.onEnd = () => {
        if (run !== activeRun.current) return;
        stopVoice();
      };
      setStatus('Listening');
      recognizer.start();
    } catch (err) {
      if (run !== activeRun.current) return;
      setError(err instanceof Error ? err.message : 'Could not start Dispatch voice.');
      stopVoice();
    }
  };

  const handleToggle = () => {
    if (isActive) {
      if (blocked) audioRef.current?.focus();
      stopVoice();
      return;
    }
    if (provider && canConnect) void startVoice(provider, trimmedModel);
  };

  const resumePlayback = () => {
    setBlocked(false);
    onAnnounce?.('Dispatch voice connected.');
  };

  return (
    <div className="flex flex-col gap-2">
      <p id={descriptionId}>
        Dispatch sends mic audio to OpenAI using your API key. Voice sessions cannot run commands or respond to
        permission prompts.
      </p>
      {providers.length > 0 ? (
        <>
          <div className="flex flex-col gap-1">
            <label htmlFor={providerLabelId}>OpenAI provider</label>
            <select
              id={providerLabelId}
              aria-required="true"
              value={selectedProviderId ?? ''}
              disabled={isActive}
              onChange={(event) => {
                setSelectedProviderId(event.target.value || null);
              }}
              className="rounded-medium border border-muted bg-default px-2 py-1 text-body-ui text-default"
            >
              <option value="" disabled>
                Select a provider
              </option>
              {providers.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={modelLabelId}>GPT Live model ID</label>
            <input
              id={modelLabelId}
              value={modelId}
              onChange={(event) => setModelId(event.target.value)}
              spellCheck={false}
              autoComplete="off"
              required
              readOnly={isActive}
              aria-invalid={modelInvalid ? true : undefined}
              aria-describedby={modelInvalid ? modelErrorId : undefined}
              className="rounded-medium border border-muted bg-default px-2 py-1 text-body-ui text-default"
            />
            {modelInvalid ? (
              <p id={modelErrorId} className="text-danger">
                {modelInvalid}
              </p>
            ) : null}
          </div>
        </>
      ) : (
        <p>Add an OpenAI API key in Settings → Model providers to start voice.</p>
      )}
      {disabledReason && !modelInvalid ? (
        <span id={hintId} hidden>
          {disabledReason}
        </span>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <button
          ref={triggerRef}
          type="button"
          aria-pressed={isActive}
          aria-describedby={describedBy}
          disabled={disabled}
          className="inline-flex items-center rounded-small border border-muted px-2.5 py-1 text-body-small font-medium text-default hover:bg-control-transparent-hover disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
          onClick={handleToggle}
        >
          Dispatch voice
        </button>
        {status ? <span>{status}</span> : null}
        {blocked ? (
          <button
            ref={audioRef}
            type="button"
            className="inline-flex items-center rounded-small border border-muted px-2.5 py-1 text-body-small font-medium text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
            onClick={resumePlayback}
          >
            Enable audio
          </button>
        ) : null}
      </div>
      {error ? (
        <p className="text-danger" data-selectable="true">
          {error}
        </p>
      ) : null}
      {input ? (
        <p className="break-words" data-selectable="true">
          <strong>You:</strong> {input}
        </p>
      ) : null}
      {output ? (
        <p className="break-words" data-selectable="true">
          <strong>Dispatch:</strong> {output}
        </p>
      ) : null}
    </div>
  );
}

export default DispatchVoice;
