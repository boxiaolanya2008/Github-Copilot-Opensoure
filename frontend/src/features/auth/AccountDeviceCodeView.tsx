import { useEffect, useId, useRef, useState } from 'react';
import { openExternalUrl } from './openExternalUrl';
import { ArrowUpRightIcon, CautionIcon, CheckIcon, CopyIcon, SpinnerIcon } from './icons';
import { Button } from './Button';
import { useDeviceLoginPolling } from './useDeviceLoginPolling';

export const AUTO_COPY_SYNC_EVENT = 'copilot:device-code-copy';
export const CODE_COPIED_MESSAGE = 'Code copied to clipboard';

type CopySourceState = 'pending' | 'copied' | 'failed';

interface CopySyncSnapshot {
  autoCopyStatus: CopySourceState;
  browserOpened: boolean;
}

interface CopySyncEntry {
  snapshot: CopySyncSnapshot;
  autoCopyStarted: boolean;
}

const copySyncEntries = new Map<string | undefined, CopySyncEntry>();
const DEFAULT_COPY_SNAPSHOT: CopySyncSnapshot = { autoCopyStatus: 'pending', browserOpened: false };

function ensureCopyEntry(code: string | undefined): CopySyncEntry {
  let entry = copySyncEntries.get(code);
  if (!entry) {
    entry = { snapshot: DEFAULT_COPY_SNAPSHOT, autoCopyStarted: false };
    copySyncEntries.set(code, entry);
  }
  return entry;
}

function updateCopyEntry(code: string | undefined, patch: Partial<CopySyncSnapshot>): void {
  const entry = ensureCopyEntry(code);
  entry.snapshot = { ...entry.snapshot, ...patch };
  window.dispatchEvent(new Event(AUTO_COPY_SYNC_EVENT));
}

async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand('copy');
  textarea.remove();
}

export function useAutoCopyStatus(code: string | null | undefined): CopySyncSnapshot {
  const [snapshot, setSnapshot] = useState<CopySyncSnapshot>(() =>
    code ? copySyncEntries.get(code)?.snapshot ?? DEFAULT_COPY_SNAPSHOT : DEFAULT_COPY_SNAPSHOT,
  );

  useEffect(() => {
    if (!code) return;
    const entry = ensureCopyEntry(code);
    if (!entry.autoCopyStarted) {
      entry.autoCopyStarted = true;
      copyText(code).then(
        () => updateCopyEntry(code, { autoCopyStatus: 'copied' }),
        () => updateCopyEntry(code, { autoCopyStatus: 'failed' }),
      );
    }
  }, [code]);

  useEffect(() => {
    const handler = () => {
      setSnapshot(code ? copySyncEntries.get(code)?.snapshot ?? DEFAULT_COPY_SNAPSHOT : DEFAULT_COPY_SNAPSHOT);
    };
    window.addEventListener(AUTO_COPY_SYNC_EVENT, handler);
    return () => window.removeEventListener(AUTO_COPY_SYNC_EVENT, handler);
  }, [code]);

  return code ? snapshot : DEFAULT_COPY_SNAPSHOT;
}

export function claimBrowserOpenedOnce(code: string | null | undefined): boolean {
  if (!code) return false;
  const entry = ensureCopyEntry(code);
  if (entry.snapshot.browserOpened) return false;
  updateCopyEntry(code, { browserOpened: true });
  return true;
}

export function useCopyFeedback(text: string | null | undefined): { copied: boolean; copyCount: number; handleCopy: () => Promise<boolean> } {
  const [copied, setCopied] = useState(false);
  const [copyCount, setCopyCount] = useState(0);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(resetTimer.current), []);

  const handleCopy = async (): Promise<boolean> => {
    if (!text) return false;
    try {
      await copyText(text);
    } catch {
      return false;
    }
    setCopied(true);
    setCopyCount((count) => count + 1);
    clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => setCopied(false), 2000);
    return true;
  };

  return { copied, copyCount, handleCopy };
}

const WAITING_TIMEOUT_MS = 120000;
const OPEN_DELAY_MS = 250;
const CODE_JITTER_MS = 50;
const CODE_JITTER_STEPS = 8;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789';

const DEVICE_CODE_DESCRIPTION =
  'Your default browser opens automatically. Enter this code to authorize the app, then return here to continue.';

type FlowStage = 'copying' | 'copied' | 'opening' | 'opened' | 'waiting';

export type DeviceCodeStepState = 'active' | 'done' | 'pending';

export const DEVICE_CODE_STEPS = [
  { id: 1, label: 'Copy code' },
  { id: 2, label: 'Open GitHub' },
  { id: 3, label: 'Authorize' },
] as const;

export function resolveStepStates(stage: FlowStage): DeviceCodeStepState[] {
  switch (stage) {
    case 'copying':
      return ['active', 'pending', 'pending'];
    case 'copied':
    case 'opening':
      return ['done', 'active', 'pending'];
    case 'opened':
    case 'waiting':
      return ['done', 'done', 'active'];
  }
}

function randomDeviceCode(): string {
  const char = () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  return `${char()}${char()}${char()}${char()}-${char()}${char()}${char()}${char()}`;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function useSettledFlag(active: boolean, delayMs: number): boolean {
  const [flag, setFlag] = useState(false);
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => setFlag(true), delayMs);
    return () => clearTimeout(timer);
  }, [active, delayMs]);
  return active && flag;
}

function useDeviceCodeJitter(finalCode: string | undefined, loadingCode: string | undefined): { display: string; settled: boolean } {
  const [display, setDisplay] = useState(() => (finalCode ? randomDeviceCode() : loadingCode ?? randomDeviceCode()));
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    if (!finalCode) {
      setDisplay(loadingCode ?? randomDeviceCode());
      setSettled(false);
      return;
    }
    if (prefersReducedMotion()) {
      setDisplay(finalCode);
      setSettled(true);
      return;
    }
    let steps = 0;
    const interval = setInterval(() => {
      steps += 1;
      if (steps >= CODE_JITTER_STEPS) {
        clearInterval(interval);
        setDisplay(finalCode);
        setSettled(true);
        return;
      }
      setDisplay(randomDeviceCode());
    }, CODE_JITTER_MS);
    return () => clearInterval(interval);
  }, [finalCode, loadingCode]);

  return { display, settled };
}

function openVerificationUri(verificationUri: string | undefined): void {
  if (!verificationUri) return;
  void openExternalUrl(verificationUri).catch(() => {
    window.open(verificationUri, '_blank', 'noopener,noreferrer');
  });
}

export interface AccountDeviceCodeViewProps {
  deviceCode: string | undefined;
  verificationUri: string | undefined;
  hostLabel: string;
  loadingCode?: string;
  onRetry?: () => void;
}

export function AccountDeviceCodeView({ deviceCode, verificationUri, hostLabel, loadingCode, onRetry }: AccountDeviceCodeViewProps) {
  const descriptionId = useId();
  const { display, settled } = useDeviceCodeJitter(deviceCode, loadingCode);
  const { copied, copyCount, handleCopy } = useCopyFeedback(deviceCode);
  const { copyCount: linkCopyCount, handleCopy: handleCopyLink } = useCopyFeedback(verificationUri);
  const { autoCopyStatus } = useAutoCopyStatus(deviceCode);

  useDeviceLoginPolling(Boolean(deviceCode));

  const [stage, setStage] = useState<FlowStage>('copying');
  const [browserReadyCode, setBrowserReadyCode] = useState<string | undefined>(undefined);
  const [stageCode, setStageCode] = useState<string | undefined>(deviceCode);

  if (stageCode !== deviceCode) {
    setStageCode(deviceCode);
    if (!deviceCode) setStage('copying');
  }

  useEffect(() => {
    if (!deviceCode) return;
    setStage('copying');
    setBrowserReadyCode(undefined);
    const toCopied = setTimeout(() => setStage('copied'), 800);
    const toOpening = setTimeout(() => setStage('opening'), 1600);
    const markBrowserReady = setTimeout(() => setBrowserReadyCode(deviceCode), 2500);
    return () => {
      clearTimeout(toCopied);
      clearTimeout(toOpening);
      clearTimeout(markBrowserReady);
    };
  }, [deviceCode]);

  useEffect(() => {
    if (stage !== 'opening' || browserReadyCode !== deviceCode || autoCopyStatus === 'pending') return;
    const timer = setTimeout(() => {
      setStage('opened');
      if (claimBrowserOpenedOnce(deviceCode)) openVerificationUri(verificationUri);
    }, OPEN_DELAY_MS);
    return () => clearTimeout(timer);
  }, [autoCopyStatus, browserReadyCode, deviceCode, verificationUri, stage]);

  useEffect(() => {
    if (stage !== 'opened' || !deviceCode) return;
    const timer = setTimeout(() => setStage('waiting'), 400);
    return () => clearTimeout(timer);
  }, [deviceCode, stage]);

  const waitingTooLong = useSettledFlag(stage === 'waiting', WAITING_TIMEOUT_MS);

  const codeLabel = deviceCode ? `${deviceCode}. Copy device code to clipboard` : 'Generating device code';
  const copyIcon =
    stage === 'copying' || autoCopyStatus === 'pending' ? (
      <SpinnerIcon size={16} className="shrink-0" aria-hidden="true" />
    ) : autoCopyStatus === 'failed' ? (
      <CautionIcon size={16} className="shrink-0" />
    ) : (
      <CheckIcon size={16} className="text-muted shrink-0" />
    );
  const copyTextMessage =
    stage === 'copying' || autoCopyStatus === 'pending'
      ? 'Copying code to clipboard…'
      : autoCopyStatus === 'failed'
        ? "Couldn't copy the code automatically"
        : CODE_COPIED_MESSAGE;

  const stepStates = resolveStepStates(stage);
  const liveMessage =
    autoCopyStatus === 'failed'
      ? "Couldn't copy the code automatically"
      : copied
        ? `${CODE_COPIED_MESSAGE}${'\u00A0'.repeat(copyCount % 2)}`
        : '';

  return (
    <div
      className="flex flex-col gap-5 animate-fade-in motion-reduce:animate-none"
      data-testid="account-device-code-view"
    >
      <div
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
        data-testid="account-device-code-live-region"
      >
        {liveMessage}
      </div>
      <p id={descriptionId} className="text-body-small text-muted">
        {DEVICE_CODE_DESCRIPTION}
      </p>
      <ol aria-hidden="true" className="flex flex-col gap-4">
        {DEVICE_CODE_STEPS.map((step, index) => {
          const stepState = stepStates[index];
          return (
            <li
              key={step.id}
              data-testid={`device-code-step-${step.id}`}
              data-state={stepState}
              data-active={stepState === 'active' ? 'true' : 'false'}
              className={`flex items-start gap-3 ${stepState === 'pending' ? 'text-muted' : 'text-default'}`}
            >
              <span
                className={`flex size-6 shrink-0 items-center justify-center rounded-full border text-body-small ${
                  stepState === 'active'
                    ? 'border-accent bg-accent-muted text-default'
                    : stepState === 'done'
                      ? 'border-muted bg-muted text-default'
                      : 'border-muted text-muted'
                }`}
              >
                {stepState === 'done' ? (
                  <CheckIcon size={14} />
                ) : stepState === 'active' ? (
                  <SpinnerIcon size={14} aria-hidden="true" />
                ) : (
                  step.id
                )}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <h2
                  className={`text-body-ui leading-body-ui font-semibold ${
                    stepState === 'pending' ? 'text-muted' : 'text-default'
                  }`}
                >
                  {step.label}
                </h2>
                {step.id === 1 && (
                  <div
                    data-testid="device-code-card"
                    className="flex flex-wrap items-center gap-2 self-start rounded-medium border border-muted bg-muted p-4"
                  >
                    <button
                      type="button"
                      onClick={() => void handleCopy()}
                      disabled={!deviceCode}
                      aria-describedby={descriptionId}
                      aria-label={codeLabel}
                      title={copied ? 'Copied!' : 'Copy to clipboard'}
                      className="group inline-flex items-center gap-2 cursor-pointer rounded-medium px-3 py-2 -mx-3 -my-2 transition-colors hover:bg-button-invisible-hover active:bg-button-invisible-active disabled:cursor-default disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                    >
                      <span
                        aria-hidden="true"
                        className={`font-mono text-[20px] leading-none font-medium tracking-[0.12em] transition-colors duration-300 ${
                          settled ? 'text-default' : 'text-muted'
                        }`}
                      >
                        {display}
                      </span>
                      <span className="relative w-4 h-4">
                        <CheckIcon size={16} className={`absolute inset-0 text-default transition-opacity duration-200 ${copied ? 'opacity-100' : 'opacity-0'}`} />
                        <CopyIcon size={16} className={`absolute inset-0 text-muted transition-opacity duration-200 ${copied ? 'opacity-0' : 'opacity-100'}`} />
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-col gap-2 text-body-small" aria-live="polite" data-testid="device-code-status">
        <div className="flex items-center gap-2 text-muted" data-testid="device-code-copy-status">
          {copyIcon}
          <span>{copyTextMessage}</span>
        </div>
        {stage !== 'copying' && (
          <div className="flex items-center gap-2 text-muted">
            {(stage === 'copied' || stage === 'opening') && <SpinnerIcon size={16} className="shrink-0" aria-hidden="true" />}
            <span>{stage === 'copied' || stage === 'opening' ? `Opening ${hostLabel} in your browser…` : `Opened ${hostLabel} in your browser`}</span>
            {(stage === 'opened' || stage === 'waiting') && <ArrowUpRightIcon size={16} className="shrink-0" />}
          </div>
        )}
        {(stage === 'waiting' || stage === 'opened') && (
          <div className="flex items-center gap-2 text-muted">
            {waitingTooLong ? <CautionIcon size={16} className="shrink-0" /> : <SpinnerIcon size={16} className="shrink-0" aria-hidden="true" />}
            <span>
              {waitingTooLong && onRetry ? (
                <>
                  Issues with authorization?{' '}
                  <button
                    type="button"
                    onClick={onRetry}
                    className="show-underlines-target cursor-pointer bg-transparent border-none p-0 text-body-small text-muted transition-colors hover:text-default hover:underline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                  >
                    Try again
                  </button>
                </>
              ) : (
                'Waiting for authorization…'
              )}
            </span>
          </div>
        )}
      </div>
      {stage === 'waiting' && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            size="small"
            data-testid="device-code-open"
            onClick={() => openVerificationUri(verificationUri)}
            disabled={!verificationUri}
            aria-label="Open browser. Opens in a new browser tab."
            aria-describedby={descriptionId}
            leadingVisual={<ArrowUpRightIcon size={16} />}
          >
            Open browser
          </Button>
          {verificationUri && (
            <Button
              variant="default"
              size="small"
              data-testid="device-code-copy-link"
              onClick={() => void handleCopyLink()}
              leadingVisual={linkCopyCount > 0 ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
            >
              <span className="flex items-center gap-1.5">
                Copy link
                {linkCopyCount > 0 ? <span className="sr-only">{CODE_COPIED_MESSAGE}</span> : null}
              </span>
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
