import { useEffect, useState } from 'react';
import {
  describePermissionRequest,
  type PermissionPromptDecision,
  type PermissionPromptRequest,
  type PermissionPromptResponse,
} from './permissionPrompt';
import './auth.css';

export interface StartupPermissionPromptProps {
  request: PermissionPromptRequest;
  pending?: boolean;
  error?: string | null;
  onRespond: (response: PermissionPromptResponse) => void | Promise<void>;
  onViewDetails?: () => void;
}

const PATH_LIST_KINDS = new Set(['write-file', 'read-file', 'extension-access', 'extension-run']);

export function StartupPermissionPrompt({
  request,
  pending = false,
  error = null,
  onRespond,
  onViewDetails,
}: StartupPermissionPromptProps) {
  const [remember, setRemember] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setRemember(false);
    setSubmitting(false);
    setLocalError(null);
  }, [request.id]);

  const copy = describePermissionRequest(request);
  const busy = pending || submitting;
  const titleId = `permission-prompt-${request.id}-title`;
  const displayError = localError ?? error;

  async function respond(decision: PermissionPromptDecision): Promise<void> {
    if (busy) return;
    setSubmitting(true);
    setLocalError(null);
    try {
      await onRespond({ requestId: request.id, decision });
    } catch (err) {
      setLocalError(
        err instanceof Error && err.message
          ? err.message
          : "Couldn't send your response. Check your connection and try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="auth-permission" role="alertdialog" aria-labelledby={titleId}>
      <div>
        <div className="auth-permission-eyebrow">{copy.eyebrow}</div>
        <h3 id={titleId} className="auth-permission-title">
          {copy.title}
        </h3>
      </div>

      {copy.detailLines.length > 0 && (
        <div className="auth-permission-details">
          {copy.detailLines.length > 1 && PATH_LIST_KINDS.has(request.kind) ? (
            <ul className="auth-permission-paths">
              {copy.detailLines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : (
            <pre className="auth-permission-code">{copy.detailLines.join('\n')}</pre>
          )}
        </div>
      )}

      {copy.warning && <div className="auth-permission-warning">{copy.warning}</div>}
      {copy.reviewText && <p className="auth-permission-review">{copy.reviewText}</p>}
      {copy.riskText && (
        <div className="auth-permission-risk">
          <span className="auth-badge">{copy.riskText}</span>
        </div>
      )}

      {onViewDetails && (
        <button type="button" className="auth-link" onClick={onViewDetails}>
          View more details
        </button>
      )}

      <label className="auth-permission-remember">
        <input
          type="checkbox"
          checked={remember}
          disabled={busy}
          onChange={(event) => setRemember(event.target.checked)}
        />
        <span>{copy.alwaysAllowLabel}</span>
      </label>

      {displayError && (
        <div className="auth-banner auth-banner--danger" role="alert">
          {localError ?? "Couldn't send your response. Check your connection and try again."}
        </div>
      )}

      <div className="auth-permission-actions">
        <span className="auth-permission-status" role="status">
          {busy
            ? submitting
              ? 'Sending your response…'
              : 'Waiting for Copilot to continue…'
            : `Copilot wants to ${copy.actionLabel}.`}
        </span>
        <button type="button" className="ui-btn" disabled={busy} onClick={() => void respond('deny')}>
          Deny
        </button>
        <button
          type="button"
          className="ui-btn ui-btn--primary"
          disabled={busy}
          onClick={() => void respond(remember ? 'always-allow' : 'allow-once')}
        >
          {remember ? 'Allow always' : 'Allow once'}
        </button>
      </div>
    </section>
  );
}
