import { Link } from 'react-router-dom';
import { myWorkGroupLabel, myWorkItemRoutePath, type MyWorkItem } from '@shared/domain/inbox';
import { formatRelativeTime, labelColorName, normalizeWorkLabel, workItemStateLabel } from './format';

export interface MyWorkItemRowProps {
  item: MyWorkItem;
  onMarkRead?: (item: MyWorkItem) => void;
  markingRead?: boolean;
}

function IssueIcon({ state }: { state: MyWorkItem['state'] }) {
  if (state === 'closed') {
    return (
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
        <path fill="currentColor" d="M11.28 6.78a.75.75 0 0 0-1.06-1.06L7.25 8.69 5.78 7.22a.75.75 0 0 0-1.06 1.06l2 2a.75.75 0 0 0 1.06 0l3.5-3.5Z" />
        <path fill="currentColor" d="M16 8A8 8 0 1 1 0 8a8 8 0 0 1 16 0Zm-1.5 0a6.5 6.5 0 1 0-13 0 6.5 6.5 0 0 0 13 0Z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path fill="currentColor" d="M8 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" />
      <path fill="currentColor" d="M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Z" />
    </svg>
  );
}

function PullRequestIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path
        fill="currentColor"
        d="M1.5 3.25a2.25 2.25 0 1 1 3 2.122v5.256a2.251 2.251 0 1 1-1.5 0V5.372A2.25 2.25 0 0 1 1.5 3.25Zm5.677-.177L9.573.677A.25.25 0 0 1 10 .854V2.5h1A2.5 2.5 0 0 1 13.5 5v5.628a2.251 2.251 0 1 1-1.5 0V5a1 1 0 0 0-1-1h-1v1.646a.25.25 0 0 1-.427.177L7.177 3.427a.25.25 0 0 1 0-.354ZM3.75 2.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm0 9.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm8.25.75a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0Z"
      />
    </svg>
  );
}

function NotificationIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path
        fill="currentColor"
        d="M8 16a2 2 0 0 0 1.985-1.75c.017-.137-.097-.25-.235-.25h-3.5c-.138 0-.252.113-.235.25A2 2 0 0 0 8 16ZM3 5a5 5 0 0 1 10 0v2.947c0 .05.015.098.042.139l1.703 2.555A1.519 1.519 0 0 1 13.482 13H2.518a1.516 1.516 0 0 1-1.263-2.36l1.703-2.554A.255.255 0 0 0 3 7.947Zm5-3.5A3.5 3.5 0 0 0 4.5 5v2.947c0 .346-.102.683-.294.97l-1.703 2.556a.017.017 0 0 0-.003.01l.001.006c0 .002.002.004.004.006l.006.004.007.001h10.964l.007-.001.006-.004.004-.006.001-.007a.017.017 0 0 0-.003-.01l-1.703-2.554a1.745 1.745 0 0 1-.294-.97V5A3.5 3.5 0 0 0 8 1.5Z"
      />
    </svg>
  );
}

function stateColorClass(state: MyWorkItem['state']): string {
  if (state === 'open') return 'text-success';
  if (state === 'draft') return 'text-muted';
  if (state === 'merged') return 'text-done';
  return 'text-danger';
}

export function MyWorkItemRow({ item, onMarkRead, markingRead }: MyWorkItemRowProps) {
  const routePath = myWorkItemRoutePath(item);
  const labels = item.labels.map(normalizeWorkLabel).filter((label) => label.name.length > 0);
  const stateLabel = workItemStateLabel(item.state);
  const statusDescription = `${item.title}${item.number !== null ? ` #${item.number}` : ''}, ${stateLabel} ${item.kindLabel.toLowerCase()}.`;
  const titleClassName =
    'block min-w-0 truncate text-body-medium leading-body-ui text-default hover:underline focus-visible:outline-2 focus-visible:outline-focus-default';

  return (
    <div
      data-inbox-item-row=""
      data-inbox-item-kind={item.kind}
      data-inbox-item-key={item.number !== null ? `${item.repoFullName}#${item.number}` : item.id}
      data-github-read-tracking={item.unread ? undefined : 'true'}
      className="_listRow_cnftv_1 group/row relative flex items-start gap-3 rounded-[inherit] px-3 py-2.5 hover:bg-control-transparent-hover"
    >
      {item.unread ? (
        <span className="mt-1.5 size-2 shrink-0 rounded-full bg-accent-emphasis" aria-label="Unread" />
      ) : (
        <span className="mt-1.5 size-2 shrink-0" aria-hidden="true" />
      )}
      <span role="img" aria-label={statusDescription} className={`mt-0.5 shrink-0 ${stateColorClass(item.state)}`} title={stateLabel}>
        {item.kind === 'pull_request' ? <PullRequestIcon /> : item.kind === 'issue' ? <IssueIcon state={item.state} /> : <NotificationIcon />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-caption text-muted">
          {item.repoFullName ? <span className="min-w-0 wrap-anywhere">{item.repoFullName}</span> : null}
          {item.number !== null ? <span className="shrink-0">#{item.number}</span> : null}
          <span className="shrink-0" aria-hidden="true">
            ·
          </span>
          <span className="shrink-0">{item.kindLabel}</span>
          <span className="shrink-0" aria-hidden="true">
            ·
          </span>
          <span className="shrink-0">{myWorkGroupLabel(item.group)}</span>
          {item.reasonLabel ? (
            <>
              <span className="shrink-0" aria-hidden="true">
                ·
              </span>
              <span className="shrink-0">{item.reasonLabel}</span>
            </>
          ) : null}
          <span className="shrink-0" aria-hidden="true">
            ·
          </span>
          <span className="shrink-0">{formatRelativeTime(item.updatedAt)}</span>
          {item.unread ? <span className="ml-1 inline-flex items-center gap-1 text-attention">Unread</span> : null}
        </div>
        {routePath ? (
          <Link to={routePath} data-primary-link="" className={titleClassName}>
            {item.title}
          </Link>
        ) : (
          <a href={item.htmlUrl} target="_blank" rel="noreferrer noopener" data-primary-link="" className={titleClassName}>
            {item.title}
          </a>
        )}
        {labels.length > 0 ? (
          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1.5">
            {labels.map((label, index) => {
              const color = labelColorName(label.color);
              return (
                <span
                  key={`${label.name}-${index}`}
                  className={`inline-flex min-h-5 items-center rounded-full px-2 py-0 whitespace-nowrap align-middle text-body-small font-semibold bg-label-${color}-rest text-label-${color}-rest`}
                >
                  {label.name}
                </span>
              );
            })}
          </div>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-2 pt-0.5 text-caption text-muted">
        {item.commentCount > 0 ? (
          <span className="inline-flex items-center gap-1" aria-label={`${item.commentCount} comments`}>
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
              <path
                fill="currentColor"
                d="M1.75 1h12.5c.966 0 1.75.784 1.75 1.75v9.5A1.75 1.75 0 0 1 14.25 14H8.061l-2.574 2.573A1.458 1.458 0 0 1 3 15.543V14H1.75A1.75 1.75 0 0 1 0 12.25v-9.5C0 1.784.784 1 1.75 1Z"
              />
            </svg>
            {item.commentCount}
          </span>
        ) : null}
        {item.authorLogin ? (
          item.authorAvatarUrl ? (
            <img src={item.authorAvatarUrl} alt="" className="size-5 rounded-full bg-neutral-muted" />
          ) : (
            <span className="inline-flex size-5 items-center justify-center rounded-full bg-neutral-muted text-caption uppercase text-muted">
              {item.authorLogin.slice(0, 1)}
            </span>
          )
        ) : null}
        {item.notificationId && item.unread && onMarkRead ? (
          <button
            type="button"
            disabled={markingRead}
            className="inline-flex h-6 items-center rounded-medium border border-default bg-default px-2 text-caption text-default hover:bg-control-transparent-hover disabled:opacity-50"
            onClick={() => onMarkRead(item)}
          >
            Mark as read
          </button>
        ) : null}
        <a
          href={item.htmlUrl}
          target="_blank"
          rel="noreferrer noopener"
          aria-label={`Open ${item.repoFullName}${item.number !== null ? ` #${item.number}` : ''} on GitHub`}
          title="Open on GitHub"
          className="inline-flex size-6 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default"
        >
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path
              fill="currentColor"
              d="m10.604 1h4.146a.25.25 0 0 1 .25.25v4.146a.25.25 0 0 1-.427.177L13.03 4.03 9.28 7.78a.75.75 0 0 1-1.06-1.06l3.75-3.75-1.543-1.543A.25.25 0 0 1 10.604 1ZM3.75 2.5a.25.25 0 0 0-.25.25v9.5c0 .138.112.25.25.25h9.5a.25.25 0 0 0 .25-.25v-2a.75.75 0 0 1 1.5 0v2A1.75 1.75 0 0 1 13.25 14h-9.5A1.75 1.75 0 0 1 2 12.25v-9.5C2 1.784 2.784 1 3.75 1h2a.75.75 0 0 1 0 1.5h-2Z"
            />
          </svg>
        </a>
      </div>
    </div>
  );
}
