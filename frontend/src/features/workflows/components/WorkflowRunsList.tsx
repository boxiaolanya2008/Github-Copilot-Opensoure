import { Link } from 'react-router-dom';
import type { WorkflowRun } from '@shared/domain/workflows';
import { cx, truncate } from '@/lib/utils';
import { formatDuration, formatTimestamp } from '../format';
import { RunStatusBadge, RunTriggerBadge } from './WorkflowBadges';

export interface WorkflowRunsListProps {
  runs: WorkflowRun[];
  emptyMessage?: string;
  showWorkflow?: boolean;
  activeRunId?: string | null;
  getHref?: (run: WorkflowRun) => string;
}

export function WorkflowRunsList({
  runs,
  emptyMessage = 'No runs yet.',
  showWorkflow = false,
  activeRunId = null,
  getHref,
}: WorkflowRunsListProps) {
  if (runs.length === 0) {
    return <p className="wf-muted">{emptyMessage}</p>;
  }
  return (
    <ul className="wf-run-list">
      {runs.map((run) => {
        const href = getHref ? getHref(run) : `/workflow-runs/${run.id}?workflowId=${encodeURIComponent(run.workflowId)}`;
        return (
          <li key={run.id} className={cx('wf-run-row', activeRunId === run.id && 'is-active')}>
            <Link to={href} className="wf-run-link">
              <span className="wf-run-main">
                <RunStatusBadge status={run.status} />
                {showWorkflow ? <span className="wf-run-workflow">{run.workflowName ?? run.workflowId}</span> : null}
                <RunTriggerBadge trigger={run.trigger} />
                {run.summary ? <span className="wf-run-summary">{truncate(run.summary, 96)}</span> : null}
              </span>
              <span className="wf-run-meta">
                <span>{formatTimestamp(run.startedAt)}</span>
                <span>{formatDuration(run.durationMs)}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
