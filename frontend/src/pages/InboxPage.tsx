import { useState } from 'react';
import type { InboxRespondInput, InboxRespondResult } from '@shared/domain/inbox';
import { GitHubSignInPrompt } from '@/features/myWork/GitHubSignInPrompt';
import { InboxNotificationCard } from '@/features/myWork/InboxNotificationCard';
import { errorText } from '@/features/myWork/format';
import { useInbox } from '@/features/myWork/useInbox';

interface ReplyNotice {
  text: string;
  htmlUrl: string | null;
}

export default function InboxPage() {
  const { status, signedIn, items, unread, total, all, message, error, reload, setFilter, markRead, markAllRead, respond } = useInbox();
  const [markingAll, setMarkingAll] = useState(false);
  const [markAllError, setMarkAllError] = useState<string | null>(null);
  const [notice, setNotice] = useState<ReplyNotice | null>(null);

  const handleMarkAll = async () => {
    if (markingAll) return;
    setMarkingAll(true);
    setMarkAllError(null);
    try {
      await markAllRead();
    } catch (err) {
      setMarkAllError(errorText(err));
    } finally {
      setMarkingAll(false);
    }
  };

  const handleMarkRead = async (id: string) => {
    await markRead(id);
  };

  const handleRespond = async (input: InboxRespondInput): Promise<InboxRespondResult> => {
    const result = await respond(input);
    setNotice({
      text: `Reply posted on ${input.repoFullName ?? ''}${input.number ? `#${input.number}` : ''}`,
      htmlUrl: result.comment.htmlUrl,
    });
    return result;
  };

  const loading = status === 'loading' && items.length === 0;
  const filterButtonClass = (active: boolean) =>
    `inline-flex h-7 items-center rounded-medium px-2.5 text-body-ui ${
      active ? 'bg-muted font-medium text-default' : 'text-muted hover:bg-control-transparent-hover hover:text-default'
    }`;

  return (
    <div className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-2 px-3 py-1">
        <h1 className="min-w-0 flex-1 truncate text-body-ui font-medium text-default">
          Needs you
          {status === 'ready' && signedIn && total > 0 ? (
            <span className="ml-1.5 text-caption font-normal text-muted">{unread} unread</span>
          ) : null}
        </h1>
        <div className="flex shrink-0 items-center justify-end gap-1">
          <div role="group" aria-label="Notification filter" className="inline-flex items-center gap-0.5 rounded-medium border border-default p-0.5">
            <button type="button" aria-pressed={!all} className={filterButtonClass(!all)} onClick={() => void setFilter(false)}>
              Unread
            </button>
            <button type="button" aria-pressed={all} className={filterButtonClass(all)} onClick={() => void setFilter(true)}>
              All
            </button>
          </div>
          <button
            type="button"
            disabled={status === 'loading'}
            className="inline-flex h-7 shrink-0 items-center rounded-medium border border-default bg-default px-2.5 text-body-ui font-medium text-default hover:bg-control-transparent-hover disabled:opacity-50"
            onClick={() => void reload()}
          >
            Refresh
          </button>
          <button
            type="button"
            disabled={markingAll || unread === 0 || !signedIn}
            className="inline-flex h-7 shrink-0 items-center rounded-medium border border-default bg-default px-2.5 text-body-ui font-medium text-default hover:bg-control-transparent-hover disabled:opacity-50"
            onClick={() => void handleMarkAll()}
          >
            {markingAll ? 'Marking…' : 'Mark all as read'}
          </button>
        </div>
      </div>

      {markAllError ? (
        <p role="alert" className="mx-3 mt-2 text-body-small text-danger">
          {markAllError}
        </p>
      ) : null}

      {notice ? (
        <div
          role="status"
          className="mx-3 mt-2 flex items-center gap-2 rounded-medium border border-default bg-default px-2.5 py-1.5 text-body-small text-muted"
        >
          <span className="min-w-0 flex-1 truncate">{notice.text}</span>
          {notice.htmlUrl ? (
            <a
              href={notice.htmlUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="shrink-0 text-default underline-offset-2 hover:underline"
            >
              View comment
            </a>
          ) : null}
          <button
            type="button"
            className="shrink-0 rounded-small px-1.5 text-muted hover:bg-control-transparent-hover hover:text-default"
            onClick={() => setNotice(null)}
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {loading ? (
        <div className="flex flex-1 items-center justify-center py-8 text-body-ui text-muted" role="status">
          Loading…
        </div>
      ) : status === 'error' ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 py-10 text-center">
          <p className="text-body-ui font-medium text-default">Couldn&apos;t load items</p>
          {error ? <p className="max-w-md text-body-small text-muted">{error}</p> : null}
          <button
            type="button"
            className="mt-1 inline-flex h-7 items-center rounded-medium border border-default bg-default px-2.5 text-body-ui font-medium text-default hover:bg-control-transparent-hover"
            onClick={() => void reload()}
          >
            Try again
          </button>
        </div>
      ) : !signedIn ? (
        <GitHubSignInPrompt message={message} />
      ) : items.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-1 px-4 py-10 text-center">
          <p className="text-body-ui font-medium text-default">Nothing here</p>
          <p className="text-body-small text-muted">
            {all ? 'No GitHub notifications for this account.' : 'No notifications need your attention.'}
          </p>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4" role="region" aria-label="Needs you">
          <div className="flex flex-col gap-2 pt-2">
            {items.map((item) => (
              <InboxNotificationCard key={item.id} item={item} onMarkRead={handleMarkRead} onRespond={handleRespond} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
