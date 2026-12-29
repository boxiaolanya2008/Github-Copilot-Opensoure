import { Badge, type BadgeTone } from '@/components/ui';
import type { HealthCheckResult, HealthCheckStatus } from '@shared/domain/diagnostics';

const CHECK_STATUS_LABELS: Record<HealthCheckStatus, string> = {
  pass: 'Passed',
  warn: 'Needs attention',
  fail: 'Failed',
};

const CHECK_STATUS_TONES: Record<HealthCheckStatus, BadgeTone> = {
  pass: 'success',
  warn: 'warning',
  fail: 'danger',
};

export interface HealthChecksListProps {
  checks: HealthCheckResult[];
}

export function HealthChecksList({ checks }: HealthChecksListProps) {
  if (checks.length === 0) {
    return <p className="diag-muted">No health checks were run.</p>;
  }
  return (
    <ul className="diag-check-list">
      {checks.map((check) => (
        <li key={check.id} className={`diag-check-row is-${check.status}`}>
          <div className="diag-check-main">
            <span className="diag-check-label">{check.label}</span>
            <span className="diag-check-detail">{check.detail}</span>
            {check.hint && <span className="diag-check-hint">{check.hint}</span>}
          </div>
          <Badge tone={CHECK_STATUS_TONES[check.status]} dot>
            {CHECK_STATUS_LABELS[check.status]}
          </Badge>
        </li>
      ))}
    </ul>
  );
}
