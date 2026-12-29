import type { ComponentType } from 'react';
import { AUDIENCE_LABELS, isStaffAudience, type ExperimentAudience } from '@shared/domain/flags';
import { Label } from './primitives';
import { MicrosoftAudienceIcon, StaffAudienceIcon } from './icons';

interface AudienceLabelConfig {
  icon?: ComponentType<{ size?: number; className?: string }>;
  text: string;
}

const AUDIENCE_LABEL_CONFIG: Partial<Record<ExperimentAudience, AudienceLabelConfig>> = {
  github_staff: { icon: StaffAudienceIcon, text: 'Staff' },
  microsoft_staff: { icon: MicrosoftAudienceIcon, text: AUDIENCE_LABELS.microsoft_staff },
  staff: { text: AUDIENCE_LABELS.staff },
};

export interface ExperimentAudienceLabelProps {
  audience: ExperimentAudience;
  id?: string;
}

export function ExperimentAudienceLabel({ audience, id }: ExperimentAudienceLabelProps) {
  const config = AUDIENCE_LABEL_CONFIG[audience];
  if (!config) return null;
  if (!config.icon) {
    return (
      <Label variant="rainbow" id={id}>
        {config.text}
      </Label>
    );
  }
  const Icon = config.icon;
  return (
    <Label variant="rainbow" icon={Icon} className="will-change-transform">
      <span id={id} className="sr-only">
        {AUDIENCE_LABELS[audience]}
      </span>
      <span aria-hidden="true">{config.text}</span>
    </Label>
  );
}

export function ExperimentAudienceBadge({ audience, id }: ExperimentAudienceLabelProps) {
  if (audience === 'dev') {
    return (
      <Label variant="accent" id={id}>
        {AUDIENCE_LABELS.dev}
      </Label>
    );
  }
  if (isStaffAudience(audience)) {
    return <ExperimentAudienceLabel audience={audience} id={id} />;
  }
  return null;
}
