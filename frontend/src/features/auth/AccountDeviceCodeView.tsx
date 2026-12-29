import { useEffect, useId, useRef, useState } from 'react';
import { openExternalUrl } from './openExternalUrl';
import { CautionIcon, CheckIcon, CopyIcon, ArrowUpRightIcon, SpinnerIcon } from './icons';
import { Button } from './Button';
import { useAccountStore } from '@/stores/accountStore';
import { useDeviceLoginPolling } from './useDeviceLoginPolling';

export const AUTO_COPY_SYNC_EVENT = 'copilot:device-code-copy';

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

export function useAutoCopyStatus(code: string | null | undefined): CopySyncSnapshot {
  const [, forceUpdate] = useState(0);

  useEffect(() => {
    if (!code) return;
    const entry = ensureCopyEntry(code);
    if (entry.autoCopyStarted) return;
    entry.autoCopyStarted = true;
    copyText(code).then(
      () => updateCopyEntry(code, { autoCopyStatus: 'copied' }),
      () => updateCopyEntry(code, { autoCopyStatus: 'failed' }),
    );
  }, [code]);

  useEffect(() => {
    const handler = () => forceUpdate((value) => value + 1);
    window.addEventListener(AUTO_COPY_SYNC_EVENT, handler);
    return () => window.removeEventListener(AUTO_COPY_SYNC_EVENT, handler);
  }, []);

  return code ? copySyncEntries.get(code)?.snapshot ?? DEFAULT_COPY_SNAPSHOT : DEFAULT_COPY_SNAPSHOT;
}

export function claimBrowserOpenedOnce(code: string | null | undefined): boolean {
  if (!code) return false;
  const entry = ensureCopyEntry(code);
  if (entry.snapshot.browserOpened) return false;
  updateCopyEntry(code, { browserOpened: true });
  return true;
}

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

export function useCopyFeedback(text: string | null | undefined): { copied: boolean; handleCopy: () => void } {
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(resetTimer.current), []);

  function handleCopy(): void {
    if (!text) return;
    void copyText(text).then(() => {
      setCopied(true);
      clearTimeout(resetTimer.current);
      resetTimer.current = setTimeout(() => setCopied(false), 2000);
    });
  }

  return { copied, handleCopy };
}

const WAITING_TIMEOUT_MS = 120000;
const OPEN_DELAY_MS = 250;

const DEVICE_CODE_DESCRIPTION =
  'Your default browser opens automatically. Enter this code to authorize the app, then return here to continue.';

type FlowStage = 'copying' | 'copied' | 'opening' | 'opened' | 'waiting';

function announce(message: string): void {
  const region = document.getElementById('account-device-code-announcer');
  if (region) region.textContent = message;
}

function formatRemaining(ms: number): string {
  const totalSeconds = Math.max(1, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export interface AccountDeviceCodeViewProps {
  deviceCode: string | undefined;
  verificationUri: string | undefined;
  hostLabel: string;
  loadingCode?: string;
  onRetry?: () => void;
}

export function AccountDeviceCodeView({ deviceCode, verificationUri, hostLabel, onRetry }: AccountDeviceCodeViewProps) {
  const descriptionId = useId();
  const isAuthenticating = useAccountStore((state) => state.isAuthenticating);
  const loginExpiresAt = useAccountStore((state) => state.loginExpiresAt);
  const { copied, handleCopy } = useCopyFeedback(deviceCode);
  const { autoCopyStatus } = useAutoCopyStatus(deviceCode);
  const [stage, setStage] = useState<FlowStage>('copying');
  const [now, setNow] = useState(() => Date.now());

  useDeviceLoginPolling(Boolean(deviceCode) && isAuthenticating);

  useEffect(() => {
    if (!loginExpiresAt) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [loginExpiresAt]);

  const expired = Boolean(loginExpiresAt) && now >= (loginExpiresAt ?? 0);
  const remainingMs = loginExpiresAt ? loginExpiresAt - now : null;

  useEffect(() => {
    setStage('copying');
  }, [deviceCode]);

  useEffect(() => {
    if (!deviceCode || expired) return;
    const toCopied = setTimeout(() => setStage('copied'), 800);
    const toOpening = setTimeout(() => setStage('opening'), 1600);
    const toWaitingCheck = setTimeout(() => setStage((current) => (current === 'copying' || current === 'copied' ? 'opening' : current)), 2500);
    return () => {
      clearTimeout(toCopied);
      clearTimeout(toOpening);
      clearTimeout(toWaitingCheck);
    };
  }, [deviceCode, expired]);

  useEffect(() => {
    if (stage !== 'opening' || !deviceCode || expired || autoCopyStatus === 'pending') return;
    const timer = setTimeout(() => {
      setStage('opened');
      if (claimBrowserOpenedOnce(deviceCode) && verificationUri) {
        void openExternalUrl(verificationUri).catch(() => {
          window.open(verificationUri, '_blank', 'noopener,noreferrer');
        });
      }
    }, OPEN_DELAY_MS);
    return () => clearTimeout(timer);
  }, [autoCopyStatus, deviceCode, verificationUri, stage, expired]);

  useEffect(() => {
    if (stage !== 'opened' || !deviceCode) return;
    const timer = setTimeout(() => setStage('waiting'), 400);
    return () => clearTimeout(timer);
  }, [deviceCode, stage]);

  const waitingTooLong = useTimedFlag(stage === 'waiting', WAITING_TIMEOUT_MS);

  useEffect(() => {
    if (deviceCode) {
      announce(`Device code: ${deviceCode}. ${DEVICE_CODE_DESCRIPTION}`);
    } else {
      announce('Requesting device code from GitHub');
    }
  }, [deviceCode]);

  const openBrowser = () => {
    if (!verificationUri) return;
    void openExternalUrl(verificationUri).catch(() => {
      window.open(verificationUri, '_blank', 'noopener,noreferrer');
    });
  };

  const linkCopy = useCopyFeedback(verificationUri);

  const codeLabel = deviceCode ? `${deviceCode}. Copy device code to clipboard` : 'Requesting device code from GitHub';

  const statusIcon =
    !deviceCode || stage === 'copying' || autoCopyStatus === 'pending' ? (
      <SpinnerIcon size={16} className="shrink-0" />
    ) : autoCopyStatus === 'failed' ? (
      <CautionIcon size={16} className="shrink-0" />
    ) : (
      <CheckIcon size={16} className="text-muted shrink-0" />
    );

  const statusText = !deviceCode
    ? 'Requesting device code from GitHub…'
    : stage === 'copying' || autoCopyStatus === 'pending'
      ? 'Copying code to clipboard…'
      : autoCopyStatus === 'failed'
        ? "Couldn't copy the code automatically"
        : 'Code copied to clipboard';

  return (
    <div className="flex flex-col gap-5 animate-fade-in">
      <div
        aria-live="polite"
        className="sr-only"
        data-testid="account-device-code-live-region"
        id="account-device-code-announcer"
      />
      <p id={descriptionId} className="text-body-small text-muted">
        {DEVICE_CODE_DESCRIPTION}
      </p>
      {deviceCode ? (
        <div className="self-start">
          <span className="relative inline-flex">
            <button
              type="button"
              onClick={() => void handleCopy()}
              aria-describedby={descriptionId}
              aria-label={codeLabel}
              title={copied ? 'Copied!' : 'Copy to clipboard'}
              className="group inline-flex items-center gap-2 cursor-pointer rounded-medium px-3 py-2 -mx-3 -my-2 transition-colors hover:bg-button-invisible-hover active:bg-button-invisible-active focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
            >
              <span
                aria-hidden="true"
                className="font-mono text-[20px] leading-none font-medium tracking-[0.12em] text-default select-all"
              >
                {deviceCode}
              </span>
              <span className="relative w-4 h-4">
                <CheckIcon size={16} className={`absolute inset-0 text-default transition-opacity duration-200 ${copied ? 'opacity-100' : 'opacity-0'}`} />
                <CopyIcon size={16} className={`absolute inset-0 text-muted transition-opacity duration-200 ${copied ? 'opacity-0' : 'opacity-100'}`} />
              </span>
            </button>
          </span>
        </div>
      ) : (
        <div className="flex items-center gap-2 text-body-small text-muted" role="status">
          <SpinnerIcon size={16} className="shrink-0" />
          <span>Requesting device code from GitHub…</span>
        </div>
      )}
      {verificationUri && (
        <div className="flex flex-wrap items-center gap-2 text-body-small">
          <span className="text-muted">Verification URL:</span>
          <button
            type="button"
            onClick={openBrowser}
            className="show-underlines-target cursor-pointer bg-transparent border-none p-0 text-body-small text-default underline underline-offset-2 hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default [overflow-wrap:anywhere] text-left"
          >
            {verificationUri}
          </button>
          <Button
            variant="default"
            size="small"
            onClick={linkCopy.handleCopy}
            leadingVisual={linkCopy.copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
          >
            {linkCopy.copied ? 'Copied link' : 'Copy link'}
          </Button>
        </div>
      )}
      <div className="flex flex-col gap-2 text-body-small" aria-live="polite">
        {deviceCode && (
          <div className="flex items-center gap-2 text-muted">
            {statusIcon}
            <span>{statusText}</span>
          </div>
        )}
        {deviceCode && expired ? (
          <div className="flex items-center gap-2 text-danger" role="alert">
            <CautionIcon size={16} className="shrink-0" />
            <span>
              This device code has expired.{' '}
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="show-underlines-target cursor-pointer bg-transparent border-none p-0 text-body-small text-danger underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                >
                  Try again
                </button>
              )}
            </span>
          </div>
        ) : (
          deviceCode && (
            <>
              {stage !== 'copying' && (
                <div className="flex items-center gap-2 text-muted">
                  {(stage === 'copied' || stage === 'opening') && <SpinnerIcon size={16} className="shrink-0" />}
                  <span>
                    {stage === 'copied' || stage === 'opening'
                      ? `Opening ${hostLabel} in your browser…`
                      : `Opened ${hostLabel} in your browser`}
                  </span>
                  {(stage === 'opened' || stage === 'waiting') && <ArrowUpRightIcon size={16} className="shrink-0" />}
                </div>
              )}
              {(stage === 'waiting' || stage === 'opened') && (
                <div className="flex items-center gap-2 text-muted">
                  {waitingTooLong ? <CautionIcon size={16} className="shrink-0" /> : <SpinnerIcon size={16} className="shrink-0" />}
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
            </>
          )
        )}
        {deviceCode && !expired && remainingMs !== null && remainingMs > 0 && (
          <div className="text-body-small text-muted">Code expires in {formatRemaining(remainingMs)}</div>
        )}
      </div>
      {deviceCode && !expired && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            size="small"
            onClick={openBrowser}
            disabled={!verificationUri}
            aria-label="Open browser. Opens in a new browser tab."
            aria-describedby={descriptionId}
            leadingVisual={<ArrowUpRightIcon size={16} />}
          >
            Open browser
          </Button>
          <Button
            variant="default"
            size="small"
            onClick={() => void handleCopy()}
            leadingVisual={copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
          >
            {copied ? 'Copied code' : 'Copy code'}
          </Button>
        </div>
      )}
    </div>
  );
}

function useTimedFlag(active: boolean, delayMs: number): boolean {
  const [flag, setFlag] = useState(false);
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => setFlag(true), delayMs);
    return () => clearTimeout(timer);
  }, [active, delayMs]);
  return active && flag;
}
