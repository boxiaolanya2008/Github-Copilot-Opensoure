import {
  workspaceStatusLabel,
  workspaceStatusTone,
  type WorkspaceStatus,
  type WorkspaceStatusTone,
} from '@shared/domain/workspaces';

const TONE_CLASS: Record<WorkspaceStatusTone, string> = {
  neutral: '',
  success: 'ui-badge--success',
  warning: 'ui-badge--warning',
  danger: 'ui-badge--danger',
  accent: 'ui-badge--accent',
};

export interface WorkspaceStatusBadgeProps {
  status: WorkspaceStatus;
}

export function WorkspaceStatusBadge({ status }: WorkspaceStatusBadgeProps) {
  const toneClass = TONE_CLASS[workspaceStatusTone(status)];
  return (
    <span className={`ui-badge ws-status-badge${toneClass ? ` ${toneClass}` : ''}`} data-status={status}>
      <span className="ws-status-dot" aria-hidden="true" />
      {workspaceStatusLabel(status)}
    </span>
  );
}
