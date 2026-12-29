import type { IssueState } from '@shared/domain/workItems';
import { ISSUE_STATE_LABELS } from '@shared/domain/workItems';

export function IssueStateBadge({ state }: { state: IssueState }) {
  return (
    <span className={`wi-state-badge is-${state}`}>
      <span className="wi-state-badge-dot" aria-hidden="true" />
      {ISSUE_STATE_LABELS[state]}
    </span>
  );
}
