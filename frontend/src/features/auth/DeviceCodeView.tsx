import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DEVICE_CODE_ALPHABET } from '@shared/domain/accounts';
import { cx } from '@/lib/utils';
import './auth.css';

export interface DeviceCodeViewProps {
  userCode: string;
  loading?: boolean;
  verificationUri: string;
  hostLabel: string;
  expired?: boolean;
  busy?: boolean;
  onRetry: () => void;
  onOpenBrowser?: () => void;
  onConfirm?: () => void;
  confirmLabel?: string;
  children?: ReactNode;
}

function generateRandomUserCode(): string {
  const pick = (): string => DEVICE_CODE_ALPHABET[Math.floor(Math.random() * DEVICE_CODE_ALPHABET.length)] ?? 'A';
  return `${pick()}${pick()}${pick()}${pick()}-${pick()}${pick()}${pick()}${pick()}`;
}

function useScrambledUserCode(finalCode: string, loading: boolean): { display: string; settled: boolean } {
  const [display, setDisplay] = useState(() => (finalCode && !loading ? finalCode : generateRandomUserCode()));
  const [settled, setSettled] = useState(Boolean(finalCode && !loading));

  useEffect(() => {
    if (!finalCode || loading) {
      setDisplay(generateRandomUserCode());
      setSettled(false);
      return;
    }
    let step = 0;
    const interval = setInterval(() => {
      step += 1;
      if (step >= 8) {
        clearInterval(interval);
        setDisplay(finalCode);
        setSettled(true);
        return;
      }
      setDisplay(generateRandomUserCode());
    }, 50);
    return () => clearInterval(interval);
  }, [finalCode, loading]);

  return { display, settled };
}

export function DeviceCodeView({
  userCode,
  loading = false,
  verificationUri,
  hostLabel,
  expired = false,
  busy = false,
  onRetry,
  onOpenBrowser,
  onConfirm,
  confirmLabel = "I've authorized — continue",
  children,
}: DeviceCodeViewProps) {
  const { display, settled } = useScrambledUserCode(userCode, loading);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [opened, setOpened] = useState(false);
  const resetTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!userCode) setOpened(false);
  }, [userCode]);

  async function handleCopy(): Promise<void> {
    if (!userCode) return;
    try {
      await navigator.clipboard.writeText(userCode);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
    if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => setCopyState('idle'), 2000);
  }

  function handleOpenBrowser(): void {
    if (!verificationUri || busy || expired) return;
    window.open(verificationUri, '_blank', 'noopener,noreferrer');
    setOpened(true);
    onOpenBrowser?.();
  }

  const announcement = loading
    ? 'Generating device code'
    : expired
      ? 'Your sign-in code expired. Get a new code to keep going.'
      : settled
        ? `Device code: ${userCode}. Enter this code in your browser to authorize the app, then return here to continue.`
        : 'Generating device code';

  return (
    <div className="auth-device">
      <div className="auth-device-code-row">
        <code className={cx('auth-device-code', settled && 'is-settled')} aria-label={`Device code: ${userCode || 'loading'}`}>
          {display}
        </code>
        <button type="button" className="ui-btn ui-btn--sm" onClick={() => void handleCopy()} disabled={!userCode || loading}>
          {copyState === 'copied' ? 'Copied' : 'Copy'}
        </button>
      </div>
      <p className="auth-device-hint">Enter this code in your browser to authorize the app, then return here to continue.</p>

      {copyState === 'failed' && (
        <div className="auth-banner auth-banner--warning" role="status">
          Couldn&apos;t copy the code automatically. Select the code above and copy it manually.
        </div>
      )}

      {expired ? (
        <div className="auth-banner auth-banner--danger" role="alert">
          Your sign-in code expired. Get a new code to keep going.
        </div>
      ) : (
        <div className="auth-device-actions">
          <button type="button" className="ui-btn ui-btn--primary" onClick={handleOpenBrowser} disabled={busy || !userCode || loading}>
            {opened ? 'Open browser again' : 'Open browser'}
          </button>
          {onConfirm && (
            <button type="button" className="ui-btn" onClick={onConfirm} disabled={busy || !userCode || loading}>
              {confirmLabel}
            </button>
          )}
        </div>
      )}

      {busy && !expired && (
        <div className="auth-device-status" role="status">
          <span className="auth-device-status-dot" aria-hidden="true" />
          Waiting for authorization…
        </div>
      )}
      {opened && !busy && !expired && (
        <div className="auth-device-status" role="status">
          <span className="auth-device-status-dot" aria-hidden="true" />
          Opened {hostLabel} in your browser
        </div>
      )}

      {children}

      <button type="button" className="auth-link" onClick={onRetry} disabled={busy && !expired}>
        {expired ? 'Get a new code' : 'Issues with authorization? Try again'}
      </button>
      <span className="ui-visually-hidden" aria-live="polite">
        {announcement}
      </span>
    </div>
  );
}
