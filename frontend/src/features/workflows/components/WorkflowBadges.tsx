import { Badge, type BadgeTone } from '@/components/ui';
import {
  AUTOMATION_STATUS_LABELS,
  DREAMING_RUN_STATUS_LABELS,
  DREAMING_RUN_STATUS_TONES,
  WORKFLOW_RUN_STATUS_LABELS,
  WORKFLOW_RUN_STATUS_TONES,
  WORKFLOW_RUN_TRIGGER_LABELS,
  describeWorkflowTrigger,
  describeWorkflowTriggerKind,
  type AutomationStatus,
  type DreamingRunStatus,
  type WorkflowRunStatus,
  type WorkflowRunTrigger,
  type WorkflowTrigger,
} from '@shared/domain/workflows';

export function RunStatusBadge({ status }: { status: WorkflowRunStatus }) {
  return (
    <Badge tone={WORKFLOW_RUN_STATUS_TONES[status]} dot>
      {WORKFLOW_RUN_STATUS_LABELS[status]}
    </Badge>
  );
}

export function TriggerBadge({ trigger, compact = false }: { trigger: WorkflowTrigger; compact?: boolean }) {
  const glyph = trigger.kind === 'manual' ? '▶' : trigger.kind === 'repository-event' ? '⇄' : '◷';
  return (
    <Badge tone="neutral" icon={<span aria-hidden="true">{glyph}</span>}>
      {compact ? describeWorkflowTriggerKind(trigger) : describeWorkflowTrigger(trigger)}
    </Badge>
  );
}

export function RunTriggerBadge({ trigger }: { trigger: WorkflowRunTrigger }) {
  return <Badge tone="neutral">{WORKFLOW_RUN_TRIGGER_LABELS[trigger]}</Badge>;
}

export function AutomationStatusBadge({ status }: { status: AutomationStatus }) {
  const tone: BadgeTone = status === 'active' ? 'success' : status === 'needs-input' ? 'warning' : 'neutral';
  return (
    <Badge tone={tone} dot>
      {AUTOMATION_STATUS_LABELS[status]}
    </Badge>
  );
}

export function DreamingStatusBadge({ status }: { status: DreamingRunStatus }) {
  return (
    <Badge tone={DREAMING_RUN_STATUS_TONES[status]} dot>
      {DREAMING_RUN_STATUS_LABELS[status]}
    </Badge>
  );
}
