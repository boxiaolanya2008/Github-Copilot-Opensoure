import { Badge, type BadgeTone } from '@/components/ui';
import {
  FACTORY_STAGE_STATUS_LABELS,
  SOFTWARE_FACTORY_STATUS_LABELS,
  type FactoryStageStatus,
  type SoftwareFactoryStatus,
} from '@shared/domain/workflows';

const FACTORY_STATUS_TONES: Record<SoftwareFactoryStatus, BadgeTone> = {
  draft: 'warning',
  active: 'success',
  paused: 'neutral',
};

const STAGE_STATUS_TONES: Record<FactoryStageStatus, BadgeTone> = {
  pending: 'neutral',
  running: 'accent',
  succeeded: 'success',
  failed: 'danger',
  blocked: 'warning',
};

export function FactoryStatusBadge({ status }: { status: SoftwareFactoryStatus }) {
  return (
    <Badge tone={FACTORY_STATUS_TONES[status]} dot>
      {SOFTWARE_FACTORY_STATUS_LABELS[status]}
    </Badge>
  );
}

export function FactoryStageStatusBadge({ status }: { status: FactoryStageStatus }) {
  return (
    <Badge tone={STAGE_STATUS_TONES[status]} dot>
      {FACTORY_STAGE_STATUS_LABELS[status]}
    </Badge>
  );
}
