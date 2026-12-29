import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  inboxNotificationRoutePath,
  type InboxNotification,
  type InboxReplyComment,
  type InboxRespondInput,
  type InboxRespondResult,
} from '@shared/domain/inbox';
import { errorText, formatRelativeTime } from './format';

export interface InboxNotificationCardProps {
  item: InboxNotification;
  onMarkRead: (id: string) => Promise<void>;
  onRespond: (input: InboxRespondInput) => Promise<InboxRespondResult>;
}

export function InboxNotificationCard({ item, onMarkRead, onRespond }: InboxNotificationCardProps) {
  const [reply, setReply] = useState('');
  const [replying, setReplying] = useState(false);
  const [marking, setMarking] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [markError, setMarkError] = useState<string | null>(null);
  const [postedReply, setPostedReply] = useState<InboxReplyComment | null>(null);

  const routePath = inboxNotificationRoutePath(item);
  const canReply =
    (item.kind === 'issue' || item.kind === 'pull_request') &&
    item.owner.length > 0 &&
    item.repo.length > 0 &&
    item.number !== null;

  const markRead = async () => {
    if (marking) return;
    setMarking(true);
    setMarkError(null);
    try {
      await onMarkRead(item.id);
    } catch (err) {
      setMarkError(errorText(err));
    } finally {
      setMarking(false);
    }
  };

  const submitReply = async () => {
    if (replying || !canReply || item.number === null) return;
    const body = reply.trim();
    if (!body) return;
    setReplying(true);
    setReplyError(null);
    try {
      const result = await onRespond({ id: item.id, repoFullName: item.repoFullName, number: item.number, body });
      setPostedReply(result.comment);
      setReply('');
    } catch (err) {
      setReplyError(errorText(err));
    } finally {
      setReplying(false);
    }
  };

  return (
    <article
      data-inbox-item-id={item.id}
      data-inbox-item-kind={item.kind}
      className={`flex flex-col gap-2 rounded-large border border-default p-3 ${item.unread ? '' : 'opacity-70'}`}
    >
      <div className="flex min-w-0 items-start gap-2">
        {item.unread ? (
          <span className="mt-1.5 size-2 shrink-0 rounded-full bg-accent-emphasis" aria-label="Unread" />
        ) : (
          <span className="mt-1.5 size-2 shrink-0" aria-hidden="true" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 text-caption text-muted">
            <span className="inline-flex shrink-0 items-center gap-1 rounded-small border border-muted px-1.5 py-0.5 text-caption text-muted">
              {item.kindLabel}
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-small border border-muted px-1.5 py-0.5 text-caption text-muted">
              {item.reasonLabel}
            </span>
            {item.repoFullName ? (
              <span className="shrink-0">
                {item.repoFullName}
                {item.number !== null ? `#${item.number}` : ''}
              </span>
            ) : null}
            <span className="shrink-0">{formatRelativeTime(item.updatedAt)}</span>
          </div>
          <h2 className="mt-1 text-body-medium font-medium text-default">
            {routePath ? (
              <Link to={routePath} className="hover:underline focus-visible:outline-2 focus-visible:outline-focus-default">
                {item.title}
              </Link>
            ) : (
              <a
                href={item.htmlUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="hover:underline focus-visible:outline-2 focus-visible:outline-focus-default"
              >
                {item.title}
              </a>
            )}
          </h2>
        </div>
        <a
          href={item.htmlUrl}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-medium px-2 text-caption text-muted hover:bg-control-transparent-hover hover:text-default"
          title="Open on GitHub"
          aria-label="Open on GitHub"
        >
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path
              fill="currentColor"
              d="m10.604 1h4.146a.25.25 0 0 1 .25.25v4.146a.25.25 0 0 1-.427.177L13.03 4.03 9.28 7.78a.75.75 0 0 1-1.06-1.06l3.75-3.75-1.543-1.543A.25.25 0 0 1 10.604 1ZM3.75 2.5a.25.25 0 0 0-.25.25v9.5c0 .138.112.25.25.25h9.5a.25.25 0 0 0 .25-.25v-2a.75.75 0 0 1 1.5 0v2A1.75 1.75 0 0 1 13.25 14h-9.5A1.75 1.75 0 0 1 2 12.25v-9.5C2 1.784 2.784 1 3.75 1h2a.75.75 0 0 1 0 1.5h-2Z"
            />
          </svg>
          Open on GitHub
        </a>
      </div>

      <div className="flex flex-col gap-2 pl-4">
        <div className="flex flex-wrap items-center gap-2">
          {item.unread ? (
            <button
              type="button"
              disabled={marking}
              className="inline-flex h-7 items-center rounded-medium border border-default bg-default px-2.5 text-body-ui font-medium text-default hover:bg-control-transparent-hover disabled:opacity-50"
              onClick={() => void markRead()}
            >
              {marking ? 'Marking…' : 'Mark as read'}
            </button>
          ) : null}
        </div>
        {markError ? (
          <p role="alert" className="text-body-small text-danger">
            {markError}
          </p>
        ) : null}

        {canReply ? (
          postedReply ? (
            <div className="flex items-center gap-2 text-body-small text-muted">
              <span>Reply posted</span>
              {postedReply.htmlUrl ? (
                <a
                  href={postedReply.htmlUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="text-default underline-offset-2 hover:underline"
                >
                  View comment
                </a>
              ) : null}
            </div>
          ) : (
            <div className="flex items-start gap-2">
              <textarea
                value={reply}
                rows={2}
                aria-label={`Reply to ${item.title}`}
                placeholder="Reply on GitHub"
                disabled={replying}
                onChange={(event) => setReply(event.target.value)}
                className="min-w-0 flex-1 rounded-medium border border-default bg-default px-2 py-1.5 text-body-ui text-default outline-2 -outline-offset-2 outline-focus-default placeholder:text-muted"
              />
              <button
                type="button"
                disabled={replying || reply.trim().length === 0}
                className="inline-flex h-7 shrink-0 items-center rounded-medium bg-accent-emphasis px-2.5 text-body-ui font-medium text-on-emphasis disabled:opacity-50"
                onClick={() => void submitReply()}
              >
                {replying ? 'Replying…' : 'Reply'}
              </button>
            </div>
          )
        ) : null}
        {replyError ? (
          <p role="alert" className="text-body-small text-danger">
            {replyError}
          </p>
        ) : null}
      </div>
    </article>
  );
}
