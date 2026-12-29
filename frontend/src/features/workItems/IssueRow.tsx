import { Link } from 'react-router-dom';
import { githubAvatarUrl, type IssueSummary } from '@shared/domain/workItems';
import { IssueLabelChip } from './IssueLabelChip';
import { toIssueLabel } from './labelColors';
import { formatRelativeTime, issueStatusAria } from './format';

export interface IssueRowProps {
  issue: IssueSummary;
  detailPath: string;
  selected?: boolean;
  onSelectedChange?: (selected: boolean) => void;
}

export function IssueRow({ issue, detailPath, selected, onSelectedChange }: IssueRowProps) {
  const itemKey = `${issue.repoFullName}#${issue.number}`;
  const statusClass = issue.state === 'open' ? 'text-success' : 'text-danger';
  const labels = (Array.isArray(issue.labels) ? issue.labels : []).map(toIssueLabel).filter((label) => label.name.length > 0);

  return (
    <div
      data-inbox-item-row=""
      data-inbox-item-kind="issue"
      data-inbox-item-key={itemKey}
      data-github-read-tracking={issue.unread ? undefined : 'true'}
      className={`_listRow_cnftv_1 group/row relative flex items-start gap-3 rounded-[inherit] px-3 py-2.5 hover:bg-control-transparent-hover ${
        selected ? 'bg-muted' : ''
      }`}
    >
      {onSelectedChange ? (
        <input
          type="checkbox"
          role="checkbox"
          aria-label={`Select ${issue.title} #${issue.number}`}
          checked={selected === true}
          className="mt-1 size-4 shrink-0"
          onChange={(event) => onSelectedChange(event.target.checked)}
        />
      ) : null}
      <span role="img" aria-label={issueStatusAria(issue)} className={`mt-0.5 shrink-0 ${statusClass}`} title={issue.state === 'open' ? 'Open' : 'Closed'}>
        {issue.state === 'open' ? (
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path
              fill="currentColor"
              d="M8 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z"
            />
            <path
              fill="currentColor"
              d="M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Z"
            />
          </svg>
        ) : (
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path
              fill="currentColor"
              d="M11.28 6.78a.75.75 0 0 0-1.06-1.06L7.25 8.69 5.78 7.22a.75.75 0 0 0-1.06 1.06l2 2a.75.75 0 0 0 1.06 0l3.5-3.5Z"
            />
            <path
              fill="currentColor"
              d="M16 8A8 8 0 1 1 0 8a8 8 0 0 1 16 0Zm-1.5 0a6.5 6.5 0 1 0-13 0 6.5 6.5 0 0 0 13 0Z"
            />
          </svg>
        )}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-caption text-muted">
          <span className="min-w-0 wrap-anywhere">{issue.repoFullName}</span>
          <span className="shrink-0">#{issue.number}</span>
          <span className="shrink-0" aria-hidden="true">
            ·
          </span>
          <span className="shrink-0">{formatRelativeTime(issue.updatedAt)}</span>
          {issue.unread ? <span className="ml-1 inline-flex items-center gap-1 text-attention">Unread</span> : null}
        </div>
        <Link
          to={detailPath}
          data-primary-link=""
          className="block min-w-0 truncate text-body-medium leading-body-ui text-default hover:underline focus-visible:outline-2 focus-visible:outline-focus-default"
        >
          {issue.title}
        </Link>
        {labels.length > 0 ? (
          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1.5">
            {labels.map((label, index) => (
              <IssueLabelChip key={`${label.name}-${index}`} label={label} />
            ))}
          </div>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-2 pt-0.5 text-caption text-muted">
        {issue.commentCount > 0 ? (
          <span className="inline-flex items-center gap-1" aria-label={`${issue.commentCount} comments`}>
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
              <path fill="currentColor" d="M1.75 1h12.5c.966 0 1.75.784 1.75 1.75v9.5A1.75 1.75 0 0 1 14.25 14H8.061l-2.574 2.573A1.458 1.458 0 0 1 3 15.543V14H1.75A1.75 1.75 0 0 1 0 12.25v-9.5C0 1.784.784 1 1.75 1Z" />
            </svg>
            {issue.commentCount}
          </span>
        ) : null}
        <img
          src={issue.authorAvatarUrl ?? githubAvatarUrl(issue.authorLogin, 40)}
          alt=""
          className="size-5 rounded-full bg-neutral-muted"
        />
      </div>
    </div>
  );
}
