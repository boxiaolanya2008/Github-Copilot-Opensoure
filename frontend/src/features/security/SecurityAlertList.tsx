import { cx, formatDate, timeAgo } from '@/lib/utils';
import {
  SECURITY_SEVERITY_META,
  SECURITY_SOURCE_BY_ID,
  SECURITY_STATE_LABELS,
  type SecurityAlert,
  type SecurityAlertState,
} from './types';

export interface SecurityAlertListProps {
  alerts: SecurityAlert[];
  onStateChange: (alertId: string, state: SecurityAlertState) => void;
  hasActiveFilters: boolean;
}

function alertLocation(alert: SecurityAlert): string | null {
  if (alert.filePath) {
    return alert.line != null ? `${alert.filePath}:${alert.line}` : alert.filePath;
  }
  return null;
}

export function SecurityAlertList({ alerts, onStateChange, hasActiveFilters }: SecurityAlertListProps) {
  if (alerts.length === 0) {
    return (
      <div className="security-empty">
        <span className="security-empty-glyph" aria-hidden="true">
          ⛨
        </span>
        <h2>{hasActiveFilters ? 'No alerts match these filters' : 'No security alerts'}</h2>
        <p className="muted">
          {hasActiveFilters
            ? 'Try a different source, severity, state, or search term.'
            : 'Dependabot, code scanning, and secret scanning have not reported any alerts for this repository.'}
        </p>
      </div>
    );
  }

  return (
    <ul className="security-alert-list">
      {alerts.map((alert) => {
        const severityMeta = SECURITY_SEVERITY_META[alert.severity];
        const source = SECURITY_SOURCE_BY_ID[alert.source];
        const location = alertLocation(alert);
        return (
          <li className={cx('security-alert-row', `is-${alert.severity}`)} key={alert.id}>
            <span className={`security-severity-badge is-${alert.severity}`} title={severityMeta.label}>
              {severityMeta.label}
            </span>
            <div className="security-alert-body">
              <div className="security-alert-title-line">
                <span className="security-alert-title">{alert.title}</span>
                {alert.state !== 'open' ? (
                  <span className={cx('ui-badge', alert.state === 'fixed' ? 'ui-badge--success' : 'ui-badge--closed')}>
                    {SECURITY_STATE_LABELS[alert.state]}
                  </span>
                ) : null}
              </div>
              <p className="security-alert-description">{alert.description}</p>
              <div className="security-alert-meta">
                <span className="security-alert-source">{source.label}</span>
                {alert.packageName ? (
                  <span className="security-alert-chip mono">
                    {alert.packageName}
                    {alert.advisory ? ` · ${alert.advisory}` : ''}
                  </span>
                ) : null}
                {alert.secretType ? <span className="security-alert-chip">{alert.secretType}</span> : null}
                {location ? <span className="security-alert-chip mono">{location}</span> : null}
                <span className="security-alert-repo">{alert.repo}</span>
                <time dateTime={alert.createdAt} title={formatDate(alert.createdAt)}>
                  {timeAgo(alert.createdAt)}
                </time>
              </div>
            </div>
            <div className="security-alert-actions">
              {alert.state === 'open' ? (
                <button type="button" className="ui-btn ui-btn--sm" onClick={() => onStateChange(alert.id, 'dismissed')}>
                  Dismiss
                </button>
              ) : null}
              {alert.state === 'dismissed' ? (
                <button type="button" className="ui-btn ui-btn--sm" onClick={() => onStateChange(alert.id, 'open')}>
                  Reopen
                </button>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
