import { cx } from '@/lib/utils';
import { SECURITY_SEVERITY_ORDER, type SecurityAlert, type SecuritySeverity, type SecuritySourceDefinition } from './types';
import { severityCounts } from './securityData';

export interface SecuritySourceCardProps {
  definition: SecuritySourceDefinition;
  enabled: boolean;
  onToggle: (enabled: boolean) => void;
  alerts: SecurityAlert[];
}

export function SecuritySourceCard({ definition, enabled, onToggle, alerts }: SecuritySourceCardProps) {
  const openAlerts = alerts.filter((alert) => alert.state === 'open');
  const counts = severityCounts(openAlerts);
  const visibleSeverities = SECURITY_SEVERITY_ORDER.filter((severity) => counts[severity] > 0);

  return (
    <article className={cx('security-source-card', !enabled && 'is-disabled')} aria-label={`${definition.label} scanning`}>
      <div className="security-source-head">
        <span className="security-source-glyph" aria-hidden="true">
          {definition.glyph}
        </span>
        <div className="grow">
          <h2 className="security-source-title">{definition.label}</h2>
          <p className="security-source-description">{definition.description}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label={`${enabled ? 'Disable' : 'Enable'} ${definition.label}`}
          className={cx('security-switch', enabled && 'is-on')}
          onClick={() => onToggle(!enabled)}
        >
          <span className="security-switch-thumb" aria-hidden="true" />
        </button>
      </div>

      <div className="security-source-footer">
        {enabled ? (
          <>
            <span className={cx('security-source-total', openAlerts.length === 0 && 'is-clear')}>
              {openAlerts.length === 0 ? 'No open alerts' : `${openAlerts.length} open ${openAlerts.length === 1 ? 'alert' : 'alerts'}`}
            </span>
            <span className="security-source-severities">
              {visibleSeverities.map((severity: SecuritySeverity) => (
                <span key={severity} className={`security-severity-pill is-${severity}`}>
                  {counts[severity]} {severity}
                </span>
              ))}
            </span>
          </>
        ) : (
          <span className="security-source-off-note">Scanning is disabled for this source.</span>
        )}
      </div>
    </article>
  );
}
