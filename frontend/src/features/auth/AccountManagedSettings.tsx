import type { Account } from '@shared/domain/accounts';
import { EMPTY_MANAGED_SETTINGS, type ManagedSettingsSnapshot } from './managedSettings';
import './auth.css';

export interface AccountManagedSettingsProps {
  account: Account;
  snapshot?: ManagedSettingsSnapshot;
}

function downloadDiagnostic(login: string, snapshot: ManagedSettingsSnapshot): void {
  const payload = {
    exportedAt: new Date().toISOString(),
    login,
    effectiveSettings: snapshot.rows,
    sources: snapshot.sources ?? [],
    diagnostic: snapshot.diagnostic ?? null,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `managed-settings-${login}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function AccountManagedSettings({ account, snapshot = EMPTY_MANAGED_SETTINGS }: AccountManagedSettingsProps) {
  const { status, rows, sources = [], notice, diagnostic } = snapshot;
  const hasDiagnostic = diagnostic !== undefined;

  return (
    <section className="auth-managed" aria-label={`Managed settings for ${account.login}`}>
      <div className="auth-managed-header">
        <span className="auth-managed-title">Managed settings for {account.login}</span>
        <span className="auth-badge">Read-only account and device policy</span>
      </div>

      {status === 'loading' && <p className="auth-managed-note">Collecting managed settings…</p>}
      {status === 'unsupported' && <p className="auth-managed-note">Managed settings are not supported</p>}
      {status === 'error' && (
        <p className="auth-managed-note">
          Managed settings could not be collected. Check your connection and account authorization, then reopen this
          page.
        </p>
      )}
      {status === 'empty' && (
        <>
          <p className="auth-managed-note">No managed settings apply</p>
          <p className="auth-managed-note">No organization or device policies currently restrict this account.</p>
        </>
      )}
      {status === 'ready' &&
        (rows.length > 0 ? (
          <dl className="auth-managed-rows">
            {rows.map((row) => (
              <div className="auth-managed-row" key={row.key}>
                <dt>{row.label}</dt>
                <dd>
                  {row.value}
                  {row.note && <span className="auth-managed-row-note">{row.note}</span>}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="auth-managed-note">No managed settings apply</p>
        ))}
      {notice && <p className="auth-managed-note">{notice}</p>}

      {sources.length > 0 && (
        <p className="auth-managed-note">
          Sources:{' '}
          {sources.map((source, index) => (
            <span key={source.label}>
              {index > 0 && ', '}
              {source.url ? (
                <a href={source.url} target="_blank" rel="noreferrer">
                  {source.label}
                </a>
              ) : (
                source.label
              )}
            </span>
          ))}
        </p>
      )}

      <div className="auth-account-row-actions">
        {(rows.length > 0 || hasDiagnostic) && (
          <details className="auth-managed-details">
            <summary>See configuration details</summary>
            <pre>{JSON.stringify({ effectiveSettings: rows, sources, diagnostic: diagnostic ?? null }, null, 2)}</pre>
          </details>
        )}
        {hasDiagnostic && (
          <button type="button" className="ui-btn ui-btn--sm" onClick={() => downloadDiagnostic(account.login, snapshot)}>
            Export managed settings diagnostics
          </button>
        )}
      </div>
      {hasDiagnostic && (
        <p className="auth-managed-note">
          Review before sharing. Organization configuration may contain unrecognized secrets.
        </p>
      )}
    </section>
  );
}
