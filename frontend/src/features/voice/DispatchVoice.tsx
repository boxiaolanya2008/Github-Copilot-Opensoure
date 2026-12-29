import { useEffect, useId, useRef, useState } from 'react';
import {
  claimDispatchVoiceMicrophone,
  createSpeechRecognizer,
  createDispatchVoiceSession,
  releaseDispatchVoiceMicrophone,
  isSpeechRecognitionSupported,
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
  const [output, setOutput] = useState('');
  const [blocked, setBlocked] = useState(false);

  const descriptionId = useId();
  const providerLabelId = useId();
  const modelLabelId = useId();
  const hintId = useId();
  const modelErrorId = useId();

  const statusRef = useRef<DispatchVoiceStatus>(null);
  const activeRun = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const recognizerRef = useRef<VoiceSpeechRecognizer | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const enableAudioRef = useRef<HTMLButtonElement>(null);
  const leaseIdRef = useRef<string | null>(null);
  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  statusRef.current = status;

  useEffect(() => {
    if (selectedProviderId && !providers.some((provider) => provider.id === selectedProviderId)) {
      setSelectedProviderId(providers[0]?.id ?? null);
    }
  }, [providers, selectedProviderId]);

  useEffect(() => {
    if (status) {
      onAnnounce?.(status === 'Connecting' ? 'Connecting to Dispatch voice.' : 'Dispatch voice connected.');
    }
  }, [status, onAnnounce]);

  useEffect(() => {
    if (error) onAnnounce?.(error);
  }, [error, onAnnounce]);

  useEffect(() => {
    if (blocked) onAnnounce?.('Playback is blocked. Use Enable audio to hear Dispatch.');
  }, [blocked, onAnnounce]);

  const clearTimers = () => {
    for (const timer of timersRef.current) clearTimeout(timer);
    timersRef.current = [];
  };

  const stopVoice = (resumeTrigger = true) => {
    activeRun.current += 1;
    clearTimers();
    abortRef.current?.abort();
    abortRef.current = null;
    recognizerRef.current?.abort();
    recognizerRef.current = null;
    const leaseId = leaseIdRef.current;
    leaseIdRef.current = null;
    if (leaseId) void releaseDispatchVoiceMicrophone(leaseId).catch(() => undefined);
    const wasActive = statusRef.current !== null;
    setStatus(null);
    if (resumeTrigger && wasActive) triggerRef.current?.focus();
  };

  useEffect(() => {
    return () => {
      stopVoice(false);
    };
  }, []);

  const provider = providers.find((candidate) => candidate.id === selectedProviderId) ?? null;
  const trimmedModel = modelId.trim();
  const modelInvalid =
    providers.length > 0 && new TextEncoder().encode(trimmedModel).length > MAX_MODEL_ID_BYTES
      ? `Use a GPT Live model ID of ${MAX_MODEL_ID_BYTES} bytes or fewer.`
      : null;
  const canConnect = Boolean(trimmedModel && provider && !modelInvalid);
  const isActive = status !== null;
  const disabled = !isActive && !canConnect;
  const disabledReason = disabled ? modelInvalid ?? 'Choose an OpenAI provider and enter a GPT Live model ID.' : false;
  const describedBy = modelInvalid ? modelErrorId : disabledReason ? hintId : undefined;

  const startVoice = async () => {
    if (!provider || !canConnect) return;
    const run = (activeRun.current += 1);
    abortRef.current = new AbortController();
    setError('');
    setInput('');
    setOutput('');
    setBlocked(false);
    setStatus('Connecting');
    try {
      const lease = await claimDispatchVoiceMicrophone();
      if (run !== activeRun.current) return;
      leaseIdRef.current = lease.leaseId;
      await createDispatchVoiceSession(provider.id, trimmedModel);
      if (run !== activeRun.current) return;
      setStatus('Listening');
      if (isSpeechRecognitionSupported()) {
        const recognizer = createSpeechRecognizer('auto');
        recognizerRef.current = recognizer;
        if (recognizer) {
          recognizer.onPartial = (text) => {
            if (run === activeRun.current) setInput(text);
          };
          recognizer.onFinal = (text) => {
            if (run !== activeRun.current) return;
            setInput(text);
            setStatus('Processing');
            const timer = setTimeout(() => {
              if (run !== activeRun.current) return;
              setStatus('Speaking');
              onAnnounce?.(`Dispatch received: ${text}`);
            }, 600);
            timersRef.current.push(timer);
          };
          recognizer.onError = (message) => {
            if (run === activeRun.current && message) setError(message);
          };
          recognizer.start();
        }
      }
      void coordinatorId;
    } catch (err) {
      if (run !== activeRun.current) return;
      setError(err instanceof Error ? err.message : 'Could not start Dispatch voice.');
      stopVoice();
    }
  };

  const resumePlayback = () => {
    setBlocked(false);
  };

  const handleToggle = () => {
    if (isActive) {
      stopVoice();
      return;
    }
    if (canConnect) void startVoice();
  };

  return (
    <div className="flex flex-col gap-2">
      <p id={descriptionId}>
        Dispatch sends mic audio to OpenAI using your API key. Voice sessions cannot run commands or respond to permission
        prompts.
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
          aria-describedby={describedBy ?? descriptionId}
          disabled={disabled}
          className="inline-flex items-center rounded-small border border-muted px-2.5 py-1 text-body-small font-medium text-default hover:bg-control-transparent-hover disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
          onClick={handleToggle}
        >
          Dispatch voice
        </button>
        {status ? <span>{status}</span> : null}
        {blocked ? (
          <button
            ref={enableAudioRef}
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
