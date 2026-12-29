import { useEffect, useState } from 'react';
import { connectTransport } from '../../lib/transport';
import { loadBootstrap, useAppStore } from '../../stores/appStore';

const INITIAL_CONNECT_GRACE_MS = 400;

export function ConnectionBanner() {
  const connection = useAppStore((state) => state.connection);
  const bootstrapError = useAppStore((state) => state.error);
  const loading = useAppStore((state) => state.loading);
  const [hasConnected, setHasConnected] = useState(connection === 'online');
  const [settled, setSettled] = useState(connection !== 'offline');

  useEffect(() => {
    if (connection === 'online') setHasConnected(true);
    if (connection !== 'offline') {
      setSettled(true);
      return;
    }
    if (hasConnected) {
      setSettled(true);
      return;
    }
    const timer = window.setTimeout(() => setSettled(true), INITIAL_CONNECT_GRACE_MS);
    return () => window.clearTimeout(timer);
  }, [connection, hasConnected]);

  const disconnected = connection === 'offline' && settled;
  const retryingConnection = connection === 'connecting' && hasConnected;
  const bootstrapFailed = bootstrapError !== null && connection === 'online';

  if (!disconnected && !retryingConnection && !bootstrapFailed) return null;

  let message: string;
  let detail: string | null = null;
  let actionLabel = 'Retry';
  let action: () => void;

  if (disconnected) {
    message = hasConnected ? 'Connection to Copilot service lost.' : 'Unable to reach the Copilot service.';
    detail = bootstrapError;
    action = () => connectTransport();
  } else if (retryingConnection) {
    message = 'Reconnecting to Copilot service…';
    action = () => connectTransport();
  } else {
    message = 'Failed to load workspace data.';
    detail = bootstrapError;
    actionLabel = loading ? 'Loading…' : 'Retry';
    action = () => void loadBootstrap();
  }

  return (
    <div
      className={`shell-banner${disconnected ? ' is-danger' : ' is-warning'}`}
      data-app-shell-banner=""
      role="status"
      aria-live="polite"
    >
      <span className="shell-banner-dot" aria-hidden="true" />
      <span className="shell-banner-message">{message}</span>
      {detail ? <span className="shell-banner-detail">{detail}</span> : null}
      <button
        type="button"
        className="ui-btn ui-btn--sm shell-banner-action"
        onClick={action}
        disabled={loading && bootstrapFailed}
      >
        {actionLabel}
      </button>
    </div>
  );
}
