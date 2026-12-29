import { Badge, type BadgeTone } from '@/components/ui';
import type { ComponentHealthStatus, HealthComponentState } from '@shared/domain/diagnostics';
import { cx } from '@/lib/utils';

const STATUS_LABELS: Record<ComponentHealthStatus, string> = {
  ok: 'Healthy',
  degraded: 'Degraded',
  error: 'Error',
  disabled: 'Disabled',
};

const STATUS_TONES: Record<ComponentHealthStatus, BadgeTone> = {
  ok: 'success',
  degraded: 'warning',
  error: 'danger',
  disabled: 'neutral',
};

export interface HealthComponentsGridProps {
  components: HealthComponentState[];
}

export function HealthComponentsGrid({ components }: HealthComponentsGridProps) {
  if (components.length === 0) {
    return <p className="diag-muted">No components reported.</p>;
  }
  return (
    <div className="diag-component-grid">
      {components.map((component) => (
        <article key={component.id} className={cx('diag-component-card', `is-${component.status}`)}>
          <header className="diag-component-header">
            <span className="diag-component-name">{component.name}</span>
            <Badge tone={STATUS_TONES[component.status]} dot>
              {STATUS_LABELS[component.status]}
            </Badge>
          </header>
          <p className="diag-component-detail">{component.detail}</p>
          {component.latencyMs !== undefined && (
            <p className="diag-component-meta">Responded in {component.latencyMs} ms</p>
          )}
        </article>
      ))}
    </div>
  );
}
