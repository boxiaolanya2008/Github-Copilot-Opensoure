import { Link } from 'react-router-dom';
import type { Issue } from '@shared/domain/workItems';
import { IssueStateBadge } from './IssueStateBadge';
import { LabelChip } from './LabelChip';
import { initials, timeAgo } from './format';

export interface IssueRowProps {
  issue: Issue;
  detailPath: string;
}

export function IssueRow({ issue, detailPath }: IssueRowProps) {
  return (
    <li className={`wi-row is-${issue.state}`}>
      <div className="wi-row-main">
        <IssueStateBadge state={issue.state} />
        <div className="wi-row-content">
          <div className="wi-row-title-line">
            <Link to={detailPath} className="wi-row-title">
              {issue.title}
            </Link>
            {issue.labels.length > 0 && (
              <span className="wi-row-labels">
                {issue.labels.map((label) => (
                  <LabelChip key={label} label={label} />
                ))}
              </span>
            )}
          </div>
          <div className="wi-row-meta">
            <span>#{issue.number}</span>
            <span aria-hidden="true">·</span>
            <span>{issue.repoId}</span>
            <span aria-hidden="true">·</span>
            <span>opened by {issue.author}</span>
            <span aria-hidden="true">·</span>
            <span>updated {timeAgo(issue.updatedAt)}</span>
          </div>
        </div>
        <div className="wi-row-side">
          {issue.assignees.length > 0 && (
            <span className="wi-avatar-stack" title={`Assigned to ${issue.assignees.join(', ')}`}>
              {issue.assignees.slice(0, 3).map((assignee) => (
                <span key={assignee} className="ui-avatar wi-avatar-sm" aria-hidden="true">
                  {initials(assignee)}
                </span>
              ))}
            </span>
          )}
          <span className="wi-comment-count" aria-label={`${issue.commentCount} comments`}>
            {issue.commentCount} {issue.commentCount === 1 ? 'comment' : 'comments'}
          </span>
        </div>
      </div>
    </li>
  );
}
