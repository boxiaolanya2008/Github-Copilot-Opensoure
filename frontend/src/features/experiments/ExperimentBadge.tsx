import { FLAG_AUDIENCE_LABELS, type FlagAudience } from '@shared/domain/flags';

interface AudienceBadgeSpec {
  label: string;
  modifier: string;
}

const AUDIENCE_BADGES: Partial<Record<FlagAudience, AudienceBadgeSpec>> = {
  dev: { label: 'Dev', modifier: 'exp-badge--accent' },
  staff: { label: FLAG_AUDIENCE_LABELS.staff, modifier: 'exp-badge--rainbow' },
  github_staff: { label: 'Staff', modifier: 'exp-badge--rainbow' },
  microsoft_staff: { label: FLAG_AUDIENCE_LABELS.microsoft_staff, modifier: 'exp-badge--rainbow' },
};

export interface ExperimentBadgeProps {
  audience: FlagAudience;
}

export function ExperimentBadge({ audience }: ExperimentBadgeProps) {
  const spec = AUDIENCE_BADGES[audience];
  if (!spec) return null;
  const accessibleLabel = FLAG_AUDIENCE_LABELS[audience];
  return (
    <span
      className={`exp-badge ${spec.modifier}`}
      title={`Audience: ${accessibleLabel}`}
      aria-label={`Audience: ${accessibleLabel}`}
    >
      {spec.label}
    </span>
  );
}
